import type { SupabaseClient } from "@supabase/supabase-js";

import type { GenerationKind } from "@/lib/types";

/**
 * Per-user daily caps (CLAUDE.md §8.6): 20 generations, 60 summaries.
 * Regenerations spend from the generation budget. Days roll over at UTC
 * midnight. Every route calling the LLM checks BEFORE spending tokens (§6.5).
 */
export const DAILY_CAPS: Record<"summary" | "generation", number> = {
  summary: 60,
  generation: 20,
};

/** Which generation_log kinds count against a given call's budget. */
const BUDGET_KINDS: Record<GenerationKind, GenerationKind[]> = {
  summary: ["summary"],
  generation: ["generation", "regeneration"],
  regeneration: ["generation", "regeneration"],
};

export function utcDayStart(now: Date = new Date()): string {
  const day = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  return day.toISOString();
}

export type CapCheck = {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
};

export async function checkCap(
  db: SupabaseClient,
  userId: string,
  kind: GenerationKind
): Promise<CapCheck> {
  const limit = kind === "summary" ? DAILY_CAPS.summary : DAILY_CAPS.generation;
  const { count, error } = await db
    .from("generation_log")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("kind", BUDGET_KINDS[kind])
    .gte("created_at", utcDayStart());
  if (error) throw new Error(`Cap check failed: ${error.message}`);

  const used = count ?? 0;
  return {
    allowed: used < limit,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

/** Friendly copy for the 429 (§8.6 "friendly 429 beyond"). */
export function capMessage(kind: GenerationKind, limit: number): string {
  return kind === "summary"
    ? `You've hit today's limit of ${limit} article summaries — more become available tomorrow.`
    : `You've hit today's limit of ${limit} generated drafts — more become available tomorrow.`;
}
