import { z } from "zod";

import { jsonData, jsonError } from "@/lib/api";
import { log } from "@/lib/log";
import { createServerClient } from "@/lib/supabase/server";
import { DraftUpdateSchema } from "@/lib/types";

/**
 * PATCH /api/drafts/[id] (MVP-10): debounced-autosave body edits and
 * approve/reject/copied status flips. Idempotent — replaying a patch lands on
 * the same state (§6.3). RLS makes other users' drafts a 404, never 403.
 */
export async function PATCH(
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
    return jsonError(400, "invalid_body", "Send a JSON body.");
  }
  const parsed = DraftUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "invalid_update",
      parsed.error.issues[0]?.message ?? "Check the update and try again."
    );
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to edit drafts.");
  }

  const { data: draft, error } = await supabase
    .from("drafts")
    .update(parsed.data)
    .eq("id", params.id)
    .select()
    .maybeSingle();
  if (error) {
    log.error({ scope: "api.drafts.patch", userId: user.id, entityId: params.id, message: "update failed", error });
    return jsonError(500, "internal", "We couldn't save that change — try again.");
  }
  if (!draft) {
    return jsonError(404, "not_found", "We couldn't find that draft.");
  }

  return jsonData(draft);
}
