# plan.md — ContentPilot MVP scope

> This file is the **definition of scope** (CLAUDE.md §1, §13). Work is exactly
> stories MVP-1..12 below. Anything not here is out of scope until it is added
> here first. Authored in MVP-1 from CLAUDE.md (there was no prior plan.md);
> the schema in §4 matches `/supabase/migrations/20260714120000_init.sql`.

## Hypothesis

"Source-grounded drafts are good enough that businesses actually post them."
A business user adds RSS feeds, defines a brand voice + content goal, and each
day receives LinkedIn post drafts generated from fresh source articles, which
they edit and copy to LinkedIn manually.

---

## §4 Data model (five tables)

All tables carry `id uuid pk`, `created_at timestamptz`, a `user_id` owner
column, an index on their main FK, and full RLS keyed to `auth.uid() = user_id`.

1. **voice_profiles** — one brand-voice profile per user.
   `profile jsonb` (VoiceProfileSchema), `goal` (engagement | conversion |
   thought-leadership), `unique(user_id)`.
2. **sources** — RSS feeds. `url`, `title`, `is_active`, `consecutive_failures`,
   `last_polled_at`, `unique(user_id, url)`.
3. **source_items** — fetched articles. `source_id`, `guid`, `url`, `title`,
   `content`, `summary`, `tags text[]`, `status` (new | summarized | skipped |
   used), `published_at`, `unique(source_id, guid)` (dedupe key), plus
   `content_hash` (sha256 of url+title+feed content) with a partial unique
   index `(source_id, content_hash)` to catch guid-churning re-posts.
4. **drafts** — generated LinkedIn drafts. `source_item_id`, `goal`, `body`,
   `status` (pending | approved | rejected | copied), `flagged`, `flag_reason`,
   `history jsonb` (DraftHistorySchema).
5. **generation_log** — token accounting for every LLM call. `kind` (summary |
   generation | regeneration), `template_id`, `template_version`, `tokens_in`,
   `tokens_out`, `source_item_id`, `draft_id`.

---

## Stories

### MVP-1 — Scaffold + Auth + Schema
Next.js 14 App Router + TS strict, Tailwind + shadcn/ui per §3 layout; Supabase
magic-link auth (login, callback, middleware gate, sign-out); the §4 migration
with RLS in-file; the RLS cross-user isolation test suite; `.env.example`,
`DECISIONS.log.md`, npm scripts (§14).
**Done when:** signed-out users are redirected to `/login`; a magic link signs a
user in and lands them in the app; migration applies clean; RLS suite proves A
cannot read/mutate B on all five tables; lint + typecheck clean.

### MVP-2 — Source management
`/sources`: add a feed (validated URL, SSRF guard per §4.6), list feeds with
active/paused badges, delete a feed, and list that source's `source_items`.
Max 10 sources per user (friendly 429 beyond). Includes a hardcoded starter
catalog — 5 industries × 3–4 feeds each — with one-click add that goes through
the same validation path as manual entry.
**Done when:** CRUD works under RLS; loading/empty/error states exist; invalid
or unreachable URLs show human errors; the cap and catalog work.

### MVP-3 — Brand voice onboarding wizard
`/onboarding`: capture VoiceProfileSchema fields + a goal, write `voice_profiles`.
**Done when:** a new user is routed through onboarding; profile persists; re-entry
pre-fills existing values.

### MVP-4 — Settings (edit voice + goal)
`/settings`: edit the voice profile and goal.
**Done when:** edits persist and validate; changes reflected in later generation.

### MVP-5 — Feed polling cron
`/api/cron/poll`: Bearer-secret protected, fetch each active feed (rss-parser),
insert new `source_items` deduped by `(source_id, guid)` AND by
`(source_id, content_hash)`, at most 10 new items per source per run,
per-item try/catch, failure counter → auto-pause at 5 (§10.4), return run
summary (§6.4).
**Done when:** both dedupe keys proven in tests; one bad feed never aborts the run.

### MVP-6 — Article text extraction
Extract readable article text (@mozilla/readability + jsdom) into
`source_items.content`, with graceful fallback to feed description.
**Done when:** extraction populates content; failures fall back, never crash.

### MVP-7 — LLM client + prompt infra
`/lib/llm/client.ts` (template id + vars → text + token counts, logs to
`generation_log`), `/lib/prompts/*` versioned templates, structured-output
parse/retry/fallback (§8.4), per-user daily caps (§8.6), `gen-test` script.
**Done when:** a call logs tokens; fence-strip + invalid-JSON retry + fallback
tested; caps return friendly 429.

### MVP-8 — Article summarization
`summarize-article@v1`: article text → 2-sentence summary + 3 tags → set
`source_items.summary/tags/status=summarized`.
**Done when:** summaries persist; parse failure falls back to feed description.

### MVP-9 — Daily generation cron + manual generate
`/api/cron/generate`: per user, target 3 drafts/day from the newest summarized
unused items, run `generate-linkedin@v1` (voice + goal module + summary) →
insert `drafts` (provenance via `source_item_id`, item marked `used`); SKIP on
banned topics marks the item skipped (§8.3). Plus a user-triggered "Generate
draft" action on the source detail page using the same generation path,
cap-checked per §8.6.
**Done when:** drafts produced under caps; SKIP path works; run summary
returned; manual generation works from the UI.

### MVP-10 — Drafts review queue
`/drafts`: the core screen — inline edit with 800ms debounced autosave,
one-click copy with confirmation, linked source article, goal badge,
approve/reject/copy optimistic flips (§7.4/§7.7).
**Done when:** the review loop is fully usable; loading/empty/error states exist.

### MVP-11 — Regenerate draft
`regenerate-draft@v1`: previous draft + user note → revised draft, previous
version preserved in `drafts.history`, with one-click revert to the prior
version.
**Done when:** regeneration persists history; revert restores the previous
body; counts against caps.

### MVP-12 — Post-generation safety check + deploy readiness
Verbatim-overlap check (plain code, not an LLM call): any 12+ consecutive words
shared with the source sets `flagged=true` + reason; UI shows a warning badge.
Plus production readiness: `vercel.json` cron definitions, `DEPLOY.md` with
exact deploy steps and the full env var list, and a §7.2/§7.3/§10.3 polish
audit of every list, form, and error message.
**Done when:** overlapping/non-overlapping fixtures pass; badge renders; the
app deploys to Vercel following DEPLOY.md alone.
