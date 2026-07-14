import { z } from "zod";

import { jsonData, jsonError } from "@/lib/api";
import { log } from "@/lib/log";
import { createServerClient } from "@/lib/supabase/server";

/** DELETE /api/sources/[id] — hard delete a feed (cascade removes its items).
 *  RLS scopes the delete to the owner, so someone else's id is simply not
 *  found (404, never 403 — §6.2). Repeat deletes also 404, safe to retry. */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  // A malformed id can't be anyone's feed — same 404 as a missing row
  // (and it would make Postgres throw on the uuid cast).
  if (!z.string().uuid().safeParse(params.id).success) {
    return jsonError(404, "not_found", "We couldn't find that feed.");
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to manage feeds.");
  }

  const { data: deleted, error } = await supabase
    .from("sources")
    .delete()
    .eq("id", params.id)
    .select("id");
  if (error) {
    log.error({ scope: "api.sources.delete", userId: user.id, entityId: params.id, message: "delete failed", error });
    return jsonError(500, "internal", "Something went wrong on our end — try again.");
  }
  if (!deleted || deleted.length === 0) {
    return jsonError(404, "not_found", "We couldn't find that feed.");
  }

  return jsonData({ id: params.id });
}
