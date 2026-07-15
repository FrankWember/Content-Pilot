import { z } from "zod";

import { jsonData, jsonError } from "@/lib/api";
import { revertLast } from "@/lib/drafts/history";
import { log } from "@/lib/log";
import { overlapFlag } from "@/lib/safety/overlap";
import { createServerClient } from "@/lib/supabase/server";
import { DraftHistorySchema, type DraftRow } from "@/lib/types";

/**
 * POST /api/drafts/[id]/revert (MVP-11): swap the current body with the most
 * recent history entry. Reverting twice round-trips (see lib/drafts/history).
 */
export async function POST(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!z.string().uuid().safeParse(params.id).success) {
    return jsonError(404, "not_found", "We couldn't find that draft.");
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to edit drafts.");
  }

  const { data: draftRow, error: draftError } = await supabase
    .from("drafts")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (draftError) {
    log.error({ scope: "api.drafts.revert", userId: user.id, entityId: params.id, message: "draft load failed", error: draftError });
    return jsonError(500, "internal", "Something went wrong on our end — try again.");
  }
  if (!draftRow) {
    return jsonError(404, "not_found", "We couldn't find that draft.");
  }
  const draft = draftRow as DraftRow;

  const history = DraftHistorySchema.catch([]).parse(draft.history);
  const reverted = revertLast(history, draft.body, new Date().toISOString());
  if (!reverted) {
    return jsonError(400, "no_history", "There's no earlier version to revert to.");
  }

  // MVP-12: the flag must describe the body being restored, not the one
  // being abandoned — re-check against the source (§8.5).
  let sourceText = "";
  if (draft.source_item_id) {
    const { data: item } = await supabase
      .from("source_items")
      .select("summary, content")
      .eq("id", draft.source_item_id)
      .maybeSingle();
    sourceText = item?.content ?? item?.summary ?? "";
  }

  const { data: updated, error: updateError } = await supabase
    .from("drafts")
    .update({
      body: reverted.body,
      history: reverted.history,
      ...overlapFlag(reverted.body, sourceText),
    })
    .eq("id", draft.id)
    .select()
    .single();
  if (updateError) {
    log.error({ scope: "api.drafts.revert", userId: user.id, entityId: params.id, message: "revert failed", error: updateError });
    return jsonError(500, "internal", "We couldn't revert that draft — try again.");
  }

  return jsonData(updated);
}
