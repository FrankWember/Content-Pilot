import type { SupabaseClient } from "@supabase/supabase-js";

import { checkCap } from "@/lib/llm/caps";
import { runStructured } from "@/lib/llm/parse-structured";
import { log } from "@/lib/log";
import { summarizeArticle } from "@/lib/prompts/summarize-article";
import { SummaryResultSchema, type SourceItemRow } from "@/lib/types";

/**
 * Article summarization (MVP-8): status='new' items → summarize-article@v1 →
 * summary + 3 tags + status='summarized'. Runs inside the poll cron. Per-item
 * try/catch; parse failure falls back to a truncation of the stored content
 * (the feed description when extraction failed); API failures leave the item
 * 'new' so the next run retries.
 */

/** Bound each cron run's LLM spend regardless of backlog size. */
export const MAX_SUMMARIES_PER_RUN = 50;

/** Fallback "summary" when the model can't produce valid JSON twice (§8.4). */
export function fallbackSummary(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length <= 280 ? flat : `${flat.slice(0, 279).trimEnd()}…`;
}

export type SummarizeRunSummary = {
  processed: number;
  succeeded: number;
  failed: { itemId: string; error: string }[];
  fellBack: number;
  skippedForCaps: number;
};

export type SummarizeDeps = {
  db: SupabaseClient;
  runStructuredFn?: typeof runStructured;
};

export async function runSummarize({
  db,
  runStructuredFn = runStructured,
}: SummarizeDeps): Promise<SummarizeRunSummary> {
  const summary: SummarizeRunSummary = {
    processed: 0,
    succeeded: 0,
    failed: [],
    fellBack: 0,
    skippedForCaps: 0,
  };

  const { data: items, error } = await db
    .from("source_items")
    .select("*")
    .eq("status", "new")
    .not("content", "is", null)
    .order("created_at", { ascending: false })
    .limit(MAX_SUMMARIES_PER_RUN);
  if (error) throw new Error(`Failed to list new items: ${error.message}`);

  // §6.5: check each user's remaining budget before spending tokens.
  const budget = new Map<string, number>();

  for (const item of (items ?? []) as SourceItemRow[]) {
    summary.processed += 1;
    try {
      if (!budget.has(item.user_id)) {
        const cap = await checkCap(db, item.user_id, "summary");
        budget.set(item.user_id, cap.remaining);
      }
      const remaining = budget.get(item.user_id) ?? 0;
      if (remaining <= 0) {
        summary.skippedForCaps += 1;
        continue;
      }
      budget.set(item.user_id, remaining - 1);

      const result = await runStructuredFn({
        db,
        template: summarizeArticle,
        vars: { title: item.title, content: item.content ?? "" },
        userId: item.user_id,
        kind: "summary",
        sourceItemId: item.id,
        schema: SummaryResultSchema,
      });

      const patch = result.ok
        ? {
            summary: result.data.summary,
            tags: result.data.tags.slice(0, 3),
            status: "summarized",
          }
        : {
            summary: fallbackSummary(item.content ?? ""),
            tags: [],
            status: "summarized",
          };
      if (!result.ok) summary.fellBack += 1;

      const { error: updateError } = await db
        .from("source_items")
        .update(patch)
        .eq("id", item.id);
      if (updateError) throw new Error(updateError.message);

      summary.succeeded += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.failed.push({ itemId: item.id, error: message });
      log.warn({
        scope: "cron.summarize",
        userId: item.user_id,
        entityId: item.id,
        message: `summarization failed, item stays 'new': ${message}`,
      });
    }
  }

  return summary;
}
