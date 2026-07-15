import type { SupabaseClient } from "@supabase/supabase-js";

import { runTemplate } from "@/lib/llm/client";
import { log } from "@/lib/log";
import { generateLinkedIn } from "@/lib/prompts/generate-linkedin";
import { GOAL_MODULES } from "@/lib/prompts/goals/index";
import { overlapFlag } from "@/lib/safety/overlap";
import type { DraftRow, Goal, SourceItemRow, VoiceProfile } from "@/lib/types";

/**
 * THE generation path (MVP-9): daily cron, the manual "Generate draft" button,
 * and gen-test all come through here so behaviour never diverges. Callers
 * check caps BEFORE calling (§6.5/§8.6). The overlap safety check (MVP-12)
 * runs on every draft this function creates.
 */

export type GenerateDraftArgs = {
  db: SupabaseClient;
  userId: string;
  item: SourceItemRow;
  profile: VoiceProfile;
  goal: Goal;
  runTemplateFn?: typeof runTemplate;
};

export type GenerateDraftResult =
  | { outcome: "drafted"; draft: DraftRow }
  | { outcome: "skipped" };

export async function generateDraft({
  db,
  userId,
  item,
  profile,
  goal,
  runTemplateFn = runTemplate,
}: GenerateDraftArgs): Promise<GenerateDraftResult> {
  const result = await runTemplateFn({
    db,
    template: generateLinkedIn,
    vars: {
      profile,
      goalFragment: GOAL_MODULES[goal].fragment,
      summary: item.summary ?? "",
      tags: item.tags,
      articleTitle: item.title,
      articleUrl: item.url,
    },
    userId,
    kind: "generation",
    sourceItemId: item.id,
  });

  const text = result.text.trim();

  // §8.3: the literal SKIP token marks a banned-topic source.
  if (text === "SKIP") {
    const { error } = await db
      .from("source_items")
      .update({ status: "skipped" })
      .eq("id", item.id);
    if (error) throw new Error(`Failed to mark item skipped: ${error.message}`);
    return { outcome: "skipped" };
  }

  // MVP-12: verbatim-overlap safety check on every generated body (§8.5).
  const flag = overlapFlag(text, item.content ?? item.summary ?? "");

  const { data: draft, error: insertError } = await db
    .from("drafts")
    .insert({
      user_id: userId,
      source_item_id: item.id,
      goal,
      body: text,
      status: "pending",
      history: [],
      ...flag,
    })
    .select()
    .single();
  if (insertError) throw new Error(`Failed to insert draft: ${insertError.message}`);

  const { error: usedError } = await db
    .from("source_items")
    .update({ status: "used" })
    .eq("id", item.id);
  if (usedError) throw new Error(`Failed to mark item used: ${usedError.message}`);

  // Provenance: tie the token spend to the draft it produced.
  if (result.logId) {
    const { error: linkError } = await db
      .from("generation_log")
      .update({ draft_id: draft.id })
      .eq("id", result.logId);
    if (linkError) {
      log.warn({
        scope: "generation",
        userId,
        entityId: draft.id,
        message: `could not backfill draft_id onto generation_log: ${linkError.message}`,
      });
    }
  }

  return { outcome: "drafted", draft: draft as DraftRow };
}
