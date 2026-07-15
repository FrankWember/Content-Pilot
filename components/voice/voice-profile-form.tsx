"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import {
  VoiceProfileUpsertSchema,
  type Goal,
  type VoiceProfileUpsert,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TagInput } from "@/components/voice/tag-input";

const GOALS: { value: Goal; label: string; description: string }[] = [
  {
    value: "engagement",
    label: "Engagement",
    description: "Spark conversation and reactions from your network.",
  },
  {
    value: "conversion",
    label: "Conversion",
    description: "Nudge readers toward your product or service.",
  },
  {
    value: "thought-leadership",
    label: "Thought leadership",
    description: "Build authority with informed perspective.",
  },
];

const EMPTY_DEFAULTS: VoiceProfileUpsert = {
  profile: {
    brandName: "",
    description: "",
    tone: [],
    audience: "",
    bannedTopics: [],
    hashtagPolicy: { count: 3, placement: "end" },
  },
  goal: "engagement",
};

export function VoiceProfileForm({
  defaultValues,
  onSaved,
  submitLabel = "Save and continue",
}: {
  defaultValues: VoiceProfileUpsert | null;
  /**
   * Called after a successful save. Defaults to a full navigation to
   * /sources so the (main) layout gate re-evaluates with the new profile
   * instead of serving a cached redirect — the onboarding flow. Settings
   * passes its own handler to save in place instead of navigating away.
   */
  onSaved?: () => void;
  submitLabel?: string;
}) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<VoiceProfileUpsert>({
    resolver: zodResolver(VoiceProfileUpsertSchema),
    defaultValues: defaultValues ?? EMPTY_DEFAULTS,
  });

  async function onSubmit(values: VoiceProfileUpsert) {
    const res = await fetch("/api/voice-profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error?.message ?? "We couldn't save your profile — try again.");
      return;
    }
    if (onSaved) {
      onSaved();
    } else {
      window.location.assign("/sources");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Brand basics</CardTitle>
          <CardDescription>
            Who is posting, and what are they about?
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="brandName">Brand name</Label>
            <Input
              id="brandName"
              placeholder="Acme Analytics"
              aria-invalid={!!errors.profile?.brandName}
              {...register("profile.brandName")}
            />
            {errors.profile?.brandName && (
              <p className="text-sm text-destructive">
                {errors.profile.brandName.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">What you do</Label>
            <Textarea
              id="description"
              rows={3}
              placeholder="We help mid-size retailers understand their sales data…"
              {...register("profile.description")}
            />
            {errors.profile?.description && (
              <p className="text-sm text-destructive">
                {errors.profile.description.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tone">Tone of voice</Label>
            <Controller
              control={control}
              name="profile.tone"
              render={({ field }) => (
                <TagInput
                  id="tone"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="e.g. friendly, direct, data-driven — press Enter to add"
                />
              )}
            />
            {errors.profile?.tone && (
              <p className="text-sm text-destructive">
                Up to 10 short tone words.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audience &amp; boundaries</CardTitle>
          <CardDescription>
            Who reads your posts — and what should we never write about?
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="audience">Target audience</Label>
            <Textarea
              id="audience"
              rows={2}
              placeholder="Operations leads at mid-size e-commerce companies…"
              {...register("profile.audience")}
            />
            {errors.profile?.audience && (
              <p className="text-sm text-destructive">
                {errors.profile.audience.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bannedTopics">Banned topics</Label>
            <Controller
              control={control}
              name="profile.bannedTopics"
              render={({ field }) => (
                <TagInput
                  id="bannedTopics"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="e.g. politics, competitor names — press Enter to add"
                />
              )}
            />
            <p className="text-xs text-muted-foreground">
              Articles touching these topics are skipped, never drafted.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Style &amp; goal</CardTitle>
          <CardDescription>
            How posts should be finished, and what they should achieve.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-6">
            <div className="space-y-1.5">
              <Label htmlFor="hashtagCount">Hashtags per post</Label>
              <Input
                id="hashtagCount"
                type="number"
                min={0}
                max={10}
                className="w-24"
                {...register("profile.hashtagPolicy.count", {
                  valueAsNumber: true,
                })}
              />
              {errors.profile?.hashtagPolicy?.count && (
                <p className="text-sm text-destructive">
                  Enter a number from 0 to 10.
                </p>
              )}
            </div>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Placement</legend>
              <div className="flex gap-4 pt-1">
                {(["end", "inline"] as const).map((placement) => (
                  <label
                    key={placement}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      value={placement}
                      {...register("profile.hashtagPolicy.placement")}
                    />
                    {placement === "end" ? "At the end" : "Inline"}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Content goal</legend>
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              {GOALS.map((goal) => (
                <label
                  key={goal.value}
                  className="cursor-pointer rounded-lg border p-4 text-sm transition-colors hover:border-primary/50 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:ring-1 has-[:checked]:ring-primary"
                >
                  <input
                    type="radio"
                    value={goal.value}
                    className="sr-only"
                    {...register("goal")}
                  />
                  <span className="block font-medium">{goal.label}</span>
                  <span className="mt-1 block text-muted-foreground">
                    {goal.description}
                  </span>
                </label>
              ))}
            </div>
            {errors.goal && (
              <p className="text-sm text-destructive">Pick a content goal.</p>
            )}
          </fieldset>
        </CardContent>
      </Card>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
