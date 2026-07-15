import { createServerClient } from "@/lib/supabase/server";
import {
  GoalSchema,
  VoiceProfileSchema,
  type VoiceProfileUpsert,
} from "@/lib/types";
import { SettingsForm } from "@/components/voice/settings-form";

export default async function SettingsPage() {
  const supabase = await createServerClient();
  const { data: row } = await supabase
    .from("voice_profiles")
    .select("profile, goal")
    .maybeSingle();

  // The (main) layout already gates on a profile existing, so this should
  // always parse — a malformed row falls back to a blank form rather than
  // crashing the page.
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
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-muted-foreground">
          Edit your brand voice profile and content goal. Changes apply to
          every draft generated from now on.
        </p>
      </div>
      <SettingsForm defaultValues={defaultValues} />
    </section>
  );
}
