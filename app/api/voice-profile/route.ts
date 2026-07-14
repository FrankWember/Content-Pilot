import { jsonData, jsonError } from "@/lib/api";
import { log } from "@/lib/log";
import { createServerClient } from "@/lib/supabase/server";
import { VoiceProfileUpsertSchema } from "@/lib/types";

/** PUT /api/voice-profile — create-or-replace the caller's brand voice +
 *  goal (MVP-3 onboarding; MVP-4 settings reuses this). Upsert on the
 *  unique(user_id) row makes retries idempotent (§6.3). */
export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid_body", "Send a JSON body with profile and goal.");
  }

  const parsed = VoiceProfileUpsertSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return jsonError(
      400,
      "invalid_profile",
      issue ? `${issue.path.join(".")}: ${issue.message}` : "Check the form for errors."
    );
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError(401, "unauthenticated", "Sign in to save your brand voice.");
  }

  const { data: row, error } = await supabase
    .from("voice_profiles")
    .upsert(
      { user_id: user.id, profile: parsed.data.profile, goal: parsed.data.goal },
      { onConflict: "user_id" }
    )
    .select()
    .single();
  if (error) {
    log.error({ scope: "api.voice-profile.put", userId: user.id, message: "upsert failed", error });
    return jsonError(500, "internal", "We couldn't save your profile — try again.");
  }

  return jsonData(row);
}
