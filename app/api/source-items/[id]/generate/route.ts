import { z } from "zod";

import { jsonData, jsonError } from "@/lib/api";
import { generateDraft } from "@/lib/generation/generate-draft";
import { capMessage, checkCap } from "@/lib/llm/caps";
import { log } from "@/lib/log";
import { createServerClient } from "@/lib/supabase/server";
import {
  GoalSchema,
  VoiceProfileSchema,
  type SourceItemRow,
} from "@/lib/types";

/**
 * Manual "Generate draft from this article" (plan.md MVP-9). Same generation
 * path as the cron, user-scoped client, cap-checked BEFORE spending tokens
 * (§8.6). LLM latency makes this a long request; keep the route warm.
 */
export const maxDuration = 60;

const NOT_READY: Record<string, string> = {
  new: "This article hasn't been summarized yet — it'll be ready after the next feed poll.",
  used: "You already have a draft from this article — find it in Drafts.",
  skipped: "This article touches one of your banned topics, so we won't draft from it.",
};

export async function POST(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!z.string().uuid().safeParse(params.id).success) {
    return jsonError(404, "not_found", "We couldn't find that article.");
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to generate drafts.");
  }

  const { data: item, error: itemError } = await supabase
    .from("source_items")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (itemError) {
    log.error({ scope: "api.generate", userId: user.id, entityId: params.id, message: "item load failed", error: itemError });
    return jsonError(500, "internal", "Something went wrong on our end — try again.");
  }
  if (!item) {
    return jsonError(404, "not_found", "We couldn't find that article.");
  }
  const sourceItem = item as SourceItemRow;
  if (sourceItem.status !== "summarized") {
    return jsonError(400, "not_ready", NOT_READY[sourceItem.status] ?? "This article isn't ready yet.");
  }

  const { data: profileRow } = await supabase
    .from("voice_profiles")
    .select("profile, goal")
    .maybeSingle();
  const profile = VoiceProfileSchema.safeParse(profileRow?.profile);
  const goal = GoalSchema.safeParse(profileRow?.goal);
  if (!profileRow || !profile.success || !goal.success) {
    return jsonError(400, "no_voice_profile", "Set up your brand voice first — it drives every draft.");
  }

  const cap = await checkCap(supabase, user.id, "generation");
  if (!cap.allowed) {
    return jsonError(429, "cap_reached", capMessage("generation", cap.limit));
  }

  try {
    const result = await generateDraft({
      db: supabase,
      userId: user.id,
      item: sourceItem,
      profile: profile.data,
      goal: goal.data,
    });
    if (result.outcome === "skipped") {
      return jsonData({ skipped: true as const });
    }
    return jsonData({ skipped: false as const, draft: result.draft });
  } catch (err) {
    log.error({ scope: "api.generate", userId: user.id, entityId: params.id, message: "generation failed", error: err });
    return jsonError(500, "internal", "We couldn't generate that draft — try again.");
  }
}
