import { z } from "zod";

import { jsonData, jsonError } from "@/lib/api";
import { pushRevision } from "@/lib/drafts/history";
import { capMessage, checkCap } from "@/lib/llm/caps";
import { runTemplate } from "@/lib/llm/client";
import { log } from "@/lib/log";
import { GOAL_MODULES } from "@/lib/prompts/goals/index";
import { regenerateDraft } from "@/lib/prompts/regenerate-draft";
import { overlapFlag } from "@/lib/safety/overlap";
import { createServerClient } from "@/lib/supabase/server";
import {
  DraftHistorySchema,
  GoalSchema,
  RegenerateBodySchema,
  VoiceProfileSchema,
  type DraftRow,
} from "@/lib/types";

/**
 * POST /api/drafts/[id]/regenerate (MVP-11): previous draft + optional note →
 * regenerate-draft@v1 → new body; the outgoing version is preserved in
 * drafts.history. Counts against the shared generation cap (§8.6).
 */
export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  if (!z.string().uuid().safeParse(params.id).success) {
    return jsonError(404, "not_found", "We couldn't find that draft.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = RegenerateBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "invalid_note", "That note is too long — keep it under 1000 characters.");
  }
  const note = parsed.data.note?.trim() || null;

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to regenerate drafts.");
  }

  const { data: draftRow, error: draftError } = await supabase
    .from("drafts")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (draftError) {
    log.error({ scope: "api.drafts.regenerate", userId: user.id, entityId: params.id, message: "draft load failed", error: draftError });
    return jsonError(500, "internal", "Something went wrong on our end — try again.");
  }
  if (!draftRow) {
    return jsonError(404, "not_found", "We couldn't find that draft.");
  }
  const draft = draftRow as DraftRow;

  const { data: profileRow } = await supabase
    .from("voice_profiles")
    .select("profile, goal")
    .maybeSingle();
  const profile = VoiceProfileSchema.safeParse(profileRow?.profile);
  if (!profileRow || !profile.success) {
    return jsonError(400, "no_voice_profile", "Set up your brand voice first — it drives every draft.");
  }
  const goal = GoalSchema.safeParse(draft.goal).success
    ? draft.goal
    : GoalSchema.parse(profileRow.goal);

  const cap = await checkCap(supabase, user.id, "regeneration");
  if (!cap.allowed) {
    return jsonError(429, "cap_reached", capMessage("regeneration", cap.limit));
  }

  // The source summary grounds the revision; a deleted item degrades to "".
  // Content is kept for the MVP-12 overlap re-check on the revised body.
  let summary = "";
  let sourceText = "";
  if (draft.source_item_id) {
    const { data: item } = await supabase
      .from("source_items")
      .select("summary, content")
      .eq("id", draft.source_item_id)
      .maybeSingle();
    summary = item?.summary ?? "";
    sourceText = item?.content ?? summary;
  }

  try {
    const result = await runTemplate({
      db: supabase,
      template: regenerateDraft,
      vars: {
        profile: profile.data,
        goalFragment: GOAL_MODULES[goal].fragment,
        summary,
        previousDraft: draft.body,
        note,
      },
      userId: user.id,
      kind: "regeneration",
      sourceItemId: draft.source_item_id,
      draftId: draft.id,
    });

    const text = result.text.trim();
    if (!text || text === "SKIP") {
      return jsonError(500, "regeneration_failed", "We couldn't revise this draft — try a different note.");
    }

    const history = DraftHistorySchema.catch([]).parse(draft.history);
    const { data: updated, error: updateError } = await supabase
      .from("drafts")
      .update({
        body: text,
        history: pushRevision(history, {
          body: draft.body,
          note,
          at: new Date().toISOString(),
        }),
        // MVP-12: re-check the revised body against the source (§8.5).
        ...overlapFlag(text, sourceText),
      })
      .eq("id", draft.id)
      .select()
      .single();
    if (updateError) throw new Error(updateError.message);

    return jsonData(updated);
  } catch (err) {
    log.error({ scope: "api.drafts.regenerate", userId: user.id, entityId: params.id, message: "regeneration failed", error: err });
    return jsonError(500, "internal", "We couldn't regenerate that draft — try again.");
  }
}
