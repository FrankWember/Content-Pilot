"use client";

import { toast } from "sonner";

import type { VoiceProfileUpsert } from "@/lib/types";
import { VoiceProfileForm } from "@/components/voice/voice-profile-form";

/**
 * Settings saves in place — unlike onboarding, there's no "continue" step,
 * so this confirms with a toast instead of navigating away.
 */
export function SettingsForm({
  defaultValues,
}: {
  defaultValues: VoiceProfileUpsert | null;
}) {
  return (
    <VoiceProfileForm
      defaultValues={defaultValues}
      submitLabel="Save changes"
      onSaved={() => toast.success("Voice profile saved")}
    />
  );
}
