import { jsonData, jsonError } from "@/lib/api";
import { MAX_SOURCES } from "@/lib/constants";
import { validateFeedUrl } from "@/lib/ingest/validate-feed";
import { log } from "@/lib/log";
import { createServerClient } from "@/lib/supabase/server";
import { AddSourceBodySchema } from "@/lib/types";

/** POST /api/sources — add a feed (MVP-2). zod → auth → cap → SSRF-guarded
 *  validation → insert. Duplicate URLs and validation failures return 400
 *  with human copy; the 10-feed cap returns 429 (§6.2). */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid_body", "Send a JSON body with a url field.");
  }

  const parsed = AddSourceBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "invalid_url",
      parsed.error.issues[0]?.message ?? "Enter a valid URL."
    );
  }
  const { url } = parsed.data;

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to add feeds.");
  }

  const { count, error: countError } = await supabase
    .from("sources")
    .select("id", { count: "exact", head: true });
  if (countError) {
    log.error({ scope: "api.sources.post", userId: user.id, message: "count failed", error: countError });
    return jsonError(500, "internal", "Something went wrong on our end — try again.");
  }
  if ((count ?? 0) >= MAX_SOURCES) {
    return jsonError(
      429,
      "source_cap",
      `You've reached the ${MAX_SOURCES}-feed limit — remove a feed to add another.`
    );
  }

  const result = await validateFeedUrl(url);
  if (!result.ok) {
    return jsonError(400, result.code, result.message);
  }

  const { data: source, error: insertError } = await supabase
    .from("sources")
    .insert({ user_id: user.id, url, title: result.title })
    .select()
    .single();
  if (insertError) {
    if (insertError.code === "23505") {
      return jsonError(400, "duplicate", "You've already added this feed.");
    }
    log.error({ scope: "api.sources.post", userId: user.id, message: "insert failed", error: insertError });
    return jsonError(500, "internal", "Something went wrong on our end — try again.");
  }

  return jsonData(source);
}
