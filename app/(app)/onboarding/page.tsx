import { createServerClient } from "@/lib/supabase/server";
import {
  GoalSchema,
  VoiceProfileSchema,
  type VoiceProfileUpsert,
} from "@/lib/types";
import { VoiceProfileForm } from "@/components/voice/voice-profile-form";

export default async function OnboardingPage() {
  const supabase = await createServerClient();
  const { data: row } = await supabase
    .from("voice_profiles")
    .select("profile, goal")
    .maybeSingle();

  // Re-entry pre-fills existing values (plan.md MVP-3). Validate the jsonb on
  // the way out of the DB (§5.4); a malformed row falls back to a blank form.
  let defaultValues: VoiceProfileUpsert | null = null;
  if (row) {
    const profile = VoiceProfileSchema.safeParse(row.profile);
    const goal = GoalSchema.safeParse(row.goal);
    if (profile.success && goal.success) {
      defaultValues = { profile: profile.data, goal: goal.data };
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">
          {defaultValues ? "Your brand voice" : "Set up your brand voice"}
        </h1>
        <p className="text-muted-foreground">
          Every draft is written in this voice, for this audience, toward this
          goal. You can change it any time.
        </p>
      </div>
      <VoiceProfileForm defaultValues={defaultValues} />
    </section>
  );
}
