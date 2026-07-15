import { z } from "zod";

/**
 * Shared zod schemas + inferred TS types for the five MVP tables.
 *
 * Rules this file enforces (CLAUDE.md §5.4): every jsonb column has a matching
 * zod schema. The two jsonb columns are `voice_profiles.profile` and
 * `drafts.history`; both are defined here and re-used at every boundary.
 */

/* ------------------------------------------------------------------ enums */

/** Content goal — selects a composable goal module in generation (§8.2). */
export const GoalSchema = z.enum([
  "engagement",
  "conversion",
  "thought-leadership",
]);
export type Goal = z.infer<typeof GoalSchema>;

/** Lifecycle of a fetched article as it moves through the pipeline. */
export const SourceItemStatusSchema = z.enum([
  "new", // fetched, not yet summarized
  "summarized", // has summary + tags
  "skipped", // touched a banned topic → SKIP (§8.3)
  "used", // a draft was generated from it
]);
export type SourceItemStatus = z.infer<typeof SourceItemStatusSchema>;

/** Review-queue state of a draft (§7.7 approve/reject/copy flips). */
export const DraftStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "copied",
]);
export type DraftStatus = z.infer<typeof DraftStatusSchema>;

/** What an LLM call produced — drives per-user daily caps (§8.6). */
export const GenerationKindSchema = z.enum([
  "summary",
  "generation",
  "regeneration",
]);
export type GenerationKind = z.infer<typeof GenerationKindSchema>;

/* ---------------------------------------------------- jsonb: voice_profile */

/**
 * `voice_profiles.profile` jsonb. The brand voice the user defines in
 * onboarding and edits in settings. Kept whole (app reads it as a unit), so it
 * is jsonb rather than columns (§5.6).
 */
export const VoiceProfileSchema = z.object({
  brandName: z.string().min(1, "Enter your brand name.").max(120),
  description: z.string().max(2000).default(""),
  tone: z.array(z.string().max(40)).max(10).default([]),
  audience: z.string().max(500).default(""),
  bannedTopics: z.array(z.string().max(80)).max(50).default([]),
  hashtagPolicy: z
    .object({
      count: z.number().int().min(0).max(10).default(3),
      placement: z.enum(["end", "inline"]).default("end"),
    })
    .default({ count: 3, placement: "end" }),
});
export type VoiceProfile = z.infer<typeof VoiceProfileSchema>;

/* --------------------------------------------------------- API boundaries */

/** PUT /api/voice-profile body (onboarding now, settings in MVP-4). */
export const VoiceProfileUpsertSchema = z.object({
  profile: VoiceProfileSchema,
  goal: GoalSchema,
});
export type VoiceProfileUpsert = z.infer<typeof VoiceProfileUpsertSchema>;

/** POST /api/sources body. Full reachability checks live in /lib/ingest. */
export const AddSourceBodySchema = z.object({
  url: z.string().trim().url("Enter a valid URL.").max(2048),
});
export type AddSourceBody = z.infer<typeof AddSourceBodySchema>;

/** PATCH /api/drafts/[id] body — inline edits and status flips (MVP-10). */
export const DraftUpdateSchema = z
  .object({
    body: z.string().min(1, "A draft can't be empty.").max(3000).optional(),
    status: DraftStatusSchema.optional(),
  })
  .refine((patch) => patch.body !== undefined || patch.status !== undefined, {
    message: "Provide a body or a status to update.",
  });
export type DraftUpdate = z.infer<typeof DraftUpdateSchema>;

/** POST /api/drafts/[id]/regenerate body (MVP-11). */
export const RegenerateBodySchema = z.object({
  note: z.string().trim().max(1000).optional(),
});
export type RegenerateBody = z.infer<typeof RegenerateBodySchema>;

/** summarize-article@v1 output (§8.4 validates every parsed LLM response). */
export const SummaryResultSchema = z.object({
  summary: z.string().min(1).max(600),
  // The prompt demands exactly 3 tags; tolerate near-misses (callers slice to 3)
  // rather than burning a retry on a 2- or 4-tag response.
  tags: z.array(z.string().min(1).max(60)).min(1).max(6),
});
export type SummaryResult = z.infer<typeof SummaryResultSchema>;

/* ----------------------------------------------------- jsonb: draft history */

/** One regeneration turn kept on a draft (§8.2 regenerate-draft). */
export const DraftRevisionSchema = z.object({
  body: z.string(),
  note: z.string().max(1000).nullable().default(null),
  at: z.string(), // ISO timestamp
});
export type DraftRevision = z.infer<typeof DraftRevisionSchema>;

/** `drafts.history` jsonb — ordered list of prior revisions (oldest first). */
export const DraftHistorySchema = z.array(DraftRevisionSchema);
export type DraftHistory = z.infer<typeof DraftHistorySchema>;

/* ------------------------------------------------------------- table rows */

export const VoiceProfileRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  profile: VoiceProfileSchema,
  goal: GoalSchema,
  created_at: z.string(),
});
export type VoiceProfileRow = z.infer<typeof VoiceProfileRowSchema>;

export const SourceRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  url: z.string().url(),
  title: z.string().nullable(),
  is_active: z.boolean(),
  consecutive_failures: z.number().int(),
  last_polled_at: z.string().nullable(),
  created_at: z.string(),
});
export type SourceRow = z.infer<typeof SourceRowSchema>;

export const SourceItemRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  source_id: z.string().uuid(),
  guid: z.string(),
  url: z.string().url(),
  title: z.string(),
  content: z.string().nullable(),
  summary: z.string().nullable(),
  tags: z.array(z.string()),
  status: SourceItemStatusSchema,
  published_at: z.string().nullable(),
  created_at: z.string(),
});
export type SourceItemRow = z.infer<typeof SourceItemRowSchema>;

export const DraftRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  source_item_id: z.string().uuid().nullable(),
  goal: GoalSchema,
  body: z.string(),
  status: DraftStatusSchema,
  flagged: z.boolean(),
  flag_reason: z.string().nullable(),
  history: DraftHistorySchema,
  created_at: z.string(),
});
export type DraftRow = z.infer<typeof DraftRowSchema>;

export const GenerationLogRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  kind: GenerationKindSchema,
  template_id: z.string(),
  template_version: z.string(),
  tokens_in: z.number().int(),
  tokens_out: z.number().int(),
  source_item_id: z.string().uuid().nullable(),
  draft_id: z.string().uuid().nullable(),
  created_at: z.string(),
});
export type GenerationLogRow = z.infer<typeof GenerationLogRowSchema>;
