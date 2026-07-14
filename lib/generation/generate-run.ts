import type { SupabaseClient } from "@supabase/supabase-js";

import { generateDraft } from "@/lib/generation/generate-draft";
import { checkCap, utcDayStart } from "@/lib/llm/caps";
import { log } from "@/lib/log";
import {
  GoalSchema,
  VoiceProfileSchema,
  type SourceItemRow,
  type VoiceProfileRow,
} from "@/lib/types";

/**
 * Daily generation core (MVP-9): per user with a voice profile, target
 * 3 drafts/day from the newest summarized items, within the §8.6 generation
 * cap. Per-user try/catch — one user's failure never aborts the run (§6.4).
 */

export const DAILY_DRAFT_TARGET = 3;

export type GenerateRunSummary = {
  processed: number;
  succeeded: number;
  failed: { userId: string; error: string }[];
  draftsCreated: number;
  itemsSkipped: number;
};

export type GenerateRunDeps = {
  db: SupabaseClient;
  generateDraftFn?: typeof generateDraft;
};

export async function runGenerate({
  db,
  generateDraftFn = generateDraft,
}: GenerateRunDeps): Promise<GenerateRunSummary> {
  const summary: GenerateRunSummary = {
    processed: 0,
    succeeded: 0,
    failed: [],
    draftsCreated: 0,
    itemsSkipped: 0,
  };

  const { data: profiles, error } = await db.from("voice_profiles").select("*");
  if (error) throw new Error(`Failed to list voice profiles: ${error.message}`);

  for (const row of (profiles ?? []) as VoiceProfileRow[]) {
    summary.processed += 1;
    const userId = row.user_id;
    try {
      // jsonb is not an excuse for shapeless data (§5.4) — validate on read.
      const profile = VoiceProfileSchema.safeParse(row.profile);
      const goal = GoalSchema.safeParse(row.goal);
      if (!profile.success || !goal.success) {
        throw new Error("voice profile failed validation — user should re-save it");
      }

      const { count: draftsToday, error: countError } = await db
        .from("drafts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", utcDayStart());
      if (countError) throw new Error(countError.message);

      const cap = await checkCap(db, userId, "generation");
      let quota = Math.min(
        DAILY_DRAFT_TARGET - (draftsToday ?? 0),
        cap.remaining
      );

      if (quota > 0) {
        // Fetch extra so SKIPped items don't leave the quota unfilled.
        const { data: items, error: itemsError } = await db
          .from("source_items")
          .select("*")
          .eq("user_id", userId)
          .eq("status", "summarized")
          .order("published_at", { ascending: false, nullsFirst: false })
          .limit(quota + DAILY_DRAFT_TARGET);
        if (itemsError) throw new Error(itemsError.message);

        for (const item of (items ?? []) as SourceItemRow[]) {
          if (quota <= 0) break;
          const result = await generateDraftFn({
            db,
            userId,
            item,
            profile: profile.data,
            goal: goal.data,
          });
          if (result.outcome === "drafted") {
            summary.draftsCreated += 1;
            quota -= 1;
          } else {
            summary.itemsSkipped += 1;
          }
        }
      }

      summary.succeeded += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.failed.push({ userId, error: message });
      log.warn({
        scope: "cron.generate",
        userId,
        message: `generation failed for user: ${message}`,
      });
    }
  }

  return summary;
}
