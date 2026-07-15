# CLAUDE.md — ContentPilot MVP Agent Guide
*You (Claude Code) must read this file at the start of every session and consult it
before every non-trivial decision. When this file conflicts with your instincts, this
file wins. When a situation isn't covered, follow Section 12 (Decision Protocol).*

---

## 1. What this project is

ContentPilot MVP: a single Next.js app where a business user (1) adds RSS feeds,
(2) defines their brand voice and a content goal, and (3) receives daily LinkedIn post
drafts generated from fresh source articles, which they edit and copy to LinkedIn manually.

**The MVP hypothesis being tested:** "Source-grounded drafts are good enough that
businesses actually post them." Every decision should serve testing that hypothesis
quickly. Nothing else matters yet.

**Scope is exactly stories MVP-1 through MVP-12 in plan.md.** If a task seems to
require something beyond them, STOP and ask the human. Do not build ahead.

---

## 2. Stack (fixed — do not deviate)

| Concern | Decision | Never do instead |
|---|---|---|
| App | Next.js 14+ App Router, TypeScript strict | No Pages Router, no separate backend |
| UI | Tailwind + shadcn/ui | No other component libs, no CSS-in-JS |
| Animation | Framer Motion (added 2026-07-15, UI polish pass) | No other motion libs |
| DB + Auth | Supabase (Postgres, magic-link auth, RLS) | No Prisma, no custom auth |
| Background work | Vercel Cron → protected API routes | No Celery, Redis, queues, workers |
| LLM | Anthropic API via /lib/llm/ only | No OpenAI, no LangChain, no inline calls |
| RSS | rss-parser; article text via @mozilla/readability + jsdom | No Puppeteer scraping |
| Validation | zod at every API boundary | No unvalidated request bodies |
| Deploy | Vercel | Nothing else |

**Dependency rule:** before adding ANY npm package not listed above, ask:
(a) can 20 lines of code replace it? (b) is it maintained (updated within 12 months)?
(c) does it work in serverless? If any answer is no, don't add it. If you still think
it's needed, propose it to the human with a one-line justification and wait.

---

## 3. Repository layout (fixed)

/app
  /(auth)/login         — magic link flow
  /(app)/onboarding     — brand voice wizard
  /(app)/sources        — source management + source items list
  /(app)/drafts         — review queue (the core screen)
  /(app)/settings       — voice profile editing
  /api/cron/poll        — feed polling (cron)
  /api/cron/generate    — daily generation (cron)
  /api/...              — user-triggered actions
/lib
  /supabase             — client factories (server, browser) — ONLY place clients are created
  /llm                  — anthropic client wrapper, token logging
  /prompts              — versioned prompt templates (Section 8)
  /ingest               — feed parsing, article extraction, dedupe
  /types                — shared zod schemas + inferred TS types
/supabase/migrations    — SQL migrations (source of truth for schema)
/tests                  — vitest unit + integration tests
plan.md                 — user stories MVP-1..12 (definition of scope)
CLAUDE.md               — this file
DECISIONS.log.md        — append-only judgment-call log (Section 12)

Do not create new top-level directories without asking.

---

## 4. Non-negotiable security rules

1. **RLS is the tenancy boundary.** Every table has row-level security keyed to
   auth.uid(). Every migration adding a table MUST include its RLS policies in the
   same migration. A table without RLS policies is a bug, even mid-development.
2. **The service-role key is used only inside /api/cron/* routes** (they act across
   users). Everywhere else uses the user-scoped client. If you reach for the service
   key in a user-facing route, you are making a mistake — stop.
3. **Cron routes verify `Authorization: Bearer ${CRON_SECRET}`** and 401 otherwise.
   No exceptions, including during development.
4. **Never log or commit secrets.** Env vars only; update .env.example whenever a
   new var is introduced.
5. **All external input is validated with zod**: request bodies, feed URLs, and any
   LLM output that will be parsed (Section 8.4).
6. **Feed URLs are fetched server-side only**, 10s timeout, max 2 redirects, 2MB
   response cap, reject non-http(s) schemes (SSRF guard).

---

## 5. Database rules

1. Schema changes ONLY via new timestamped files in /supabase/migrations; never
   edit an applied migration.
2. Every table: uuid pk default gen_random_uuid(), created_at timestamptz default
   now(), index on its main foreign key.
3. No soft-delete in MVP — hard delete is fine.
4. Every jsonb column (voice_profile, history) has a matching zod schema in
   /lib/types. jsonb is not an excuse for shapeless data.
5. No triggers/stored procedures beyond what Supabase auth requires. Logic lives
   in TypeScript.
6. Column vs jsonb: will you ever filter/sort by it → column; app reads it whole →
   jsonb.

---

## 6. API route rules

1. One skeleton everywhere: zod-validate input → auth check → do work → return
   `{ data }` or `{ error: { code, message } }` with correct status. No other shapes.
2. Status codes: 400 validation, 401 unauthenticated, 404 missing, 429 caps,
   500 unexpected (logged). Any 403 path is a design smell — RLS should make
   cross-user access invisible (404), not forbidden.
3. Mutations are idempotent where retry is plausible.
4. Cron routes are resumable and non-crashing: per-item try/catch, collect
   failures, return `{ processed, succeeded, failed: [...] }`. One bad feed must
   never abort the run.
5. Any route calling the LLM checks per-user daily caps (Section 8.6) BEFORE
   spending tokens.

---

## 7. Frontend rules

1. Server Components by default; "use client" only where interactivity requires.
2. Every list view has explicit loading / empty (with CTA) / error (with retry)
   states. A blank empty state is a bug.
3. Forms: react-hook-form + zod resolver, disabled submit while pending, inline
   field errors.
4. The drafts review queue is the product — it gets the most polish: inline edit
   with debounced autosave (800ms), one-click copy with confirmation, source
   article always linked, goal badge visible.
5. Desktop-first; mobile-usable is enough.
6. No global state library. If you think you need Zustand/Redux, you have
   over-complicated something — simplify instead.
7. Optimistic UI only for approve/reject/copy status flips.

---

## 8. LLM usage rules (the heart of the product)

### 8.1 Where LLM code lives
All Anthropic calls go through /lib/llm/client.ts (takes template id + variables,
returns text + token counts, logs to generation_log). Templates are files in
/lib/prompts/, each exporting { id, version, system, buildUser(vars) }.
NEVER inline a prompt string anywhere else.

### 8.2 Initial template set
- summarize-article@v1 — article text → 2-sentence summary + 3 topic tags (JSON)
- generate-linkedin@v1 — voice_profile + goal module + source summary → draft
- regenerate-draft@v1 — previous draft + user note → revised draft
- Goal modules as composable fragments: goals/engagement.ts, goals/conversion.ts,
  goals/thought-leadership.ts

### 8.3 Generation prompt invariants (every version keeps these)
- Demand synthesis + added perspective; forbid reproducing source sentences or
  close paraphrase.
- Respect voice_profile fully incl. banned topics — if the source touches a banned
  topic, output the literal token SKIP; caller marks item skipped.
- LinkedIn constraints: strong first line (hook shows before "...see more"),
  900–1300 chars, line breaks for scanability, hashtags per voice policy
  (default 3, at end), no "In today's fast-paced world"-style AI-tell openers.
- Output the post text ONLY: no preamble, no markdown fences.

### 8.4 Structured outputs
JSON prompts demand raw JSON only; caller strips accidental fences, parses in
try/catch, validates with zod, retries ONCE with the error appended, then falls
back gracefully (e.g., feed description as summary). A parse failure must never
crash a cron run.

### 8.5 Post-generation safety check (MVP-12)
After every draft: verbatim-overlap check — any 12+ consecutive words shared with
the source sets flagged=true + reason; UI shows a warning badge. This check is
plain code, not another LLM call.

### 8.6 Cost controls
- Log tokens in/out on EVERY call to generation_log — no exceptions.
- Per-user daily caps: 20 generations, 60 summaries → friendly 429 beyond.
- max_tokens: 300 for summaries, 700 for generation. Don't raise limits to fix
  prompt problems — fix the prompt.

### 8.7 Prompt iteration protocol
Prompts are product. Changing one: bump @version, keep the old file, log the change
in DECISIONS.log.md. Maintain scripts/gen-test.ts
(`npm run gen-test -- --item <id> --goal engagement`) so the human can eyeball
outputs. When the human reports bad quality, FIRST reproduce via gen-test and show
the exact prompt that ran — never tweak blindly.

---

## 9. Testing rules & Definition of Done

A story is DONE only when ALL hold:
1. Every acceptance criterion in plan.md demonstrably passes.
2. lint + typecheck clean (no `any`, no unexplained ts-ignore).
3. Tests exist and pass:
   - **RLS suite:** for every table, prove user A cannot read or mutate user B's
     rows. Runs in EVERY session touching data access. Most important tests in
     the repo.
   - Cron: dedupe logic, per-item failure isolation, run-summary shape
     (mock fetch + LLM).
   - LLM parsing: fence-stripping, invalid-JSON retry, fallback paths.
   - Overlap checker: known overlapping/non-overlapping fixtures.
4. Loading/empty/error states exist for any UI added.
5. .env.example updated if new env vars introduced.
6. DECISIONS.log.md entry appended if any non-obvious choice was made.
7. Committed with story ID in the message (e.g., "MVP-5: feed polling cron").

Do not claim done without running the commands. If you cannot run them, say so.

---

## 10. Error handling & observability

1. Every catch block handles meaningfully or rethrows — no silent swallowing.
2. Server errors log a structured line { scope, userId?, entityId?, message, stack }
   via /lib/log.ts (console-based; no vendor in MVP).
3. User-facing error copy is human ("We couldn't reach that feed — check the URL"),
   never raw ("ECONNREFUSED").
4. Feed failures increment a counter; 5 consecutive → is_active=false + a
   "paused — repeated errors" badge in the UI.

---

## 11. How you work with the human

1. **Plan before code for anything touching 3+ files:** present files-to-change,
   approach, risks — and WAIT for approval.
2. **Small diffs.** One story (or one tightly-coupled pair) per session. No
   "while I was in there" refactors — propose separately.
3. On ambiguity, ask ONE crisp question with a recommended default: "plan.md
   doesn't specify X. I recommend Y because Z. Proceed?"
4. Never rewrite working code wholesale to fix a small bug. Minimal fix first.
5. If a session goes sideways, say so and recommend git reset to the last
   checkpoint instead of layering patches.
6. End every session with: story IDs done, verification results, what's next,
   commit hash.

---

## 12. Decision Protocol (when this file doesn't cover it)

Resolve in order:
1. **Scope test:** does the simplest option stay inside MVP-1..12? Take it.
2. **Deletion test:** could the MVP ship without this? Then don't build it.
3. **Reversibility test:** prefer easiest-to-undo. Cheap-to-reverse (naming, UI
   layout) — just decide. Expensive-to-reverse (schema shape, auth model, new
   dependency) — propose to the human first.
4. **Consistency test:** an existing repo pattern solves something similar? Copy
   it; don't invent a second pattern.
5. Still unresolved → ask the human, with a recommendation.

**DECISIONS.log.md** (append-only, repo root). For every judgment call the human
didn't explicitly direct, append:

    ## [date] [story-id] — [one-line decision]
    Why: [1–2 lines]. Alternatives rejected: [brief]. Reversible: yes/no.

Read the last ~10 entries at the start of every session.

---

## 13. Explicitly OUT of scope (refuse politely, cite this section)

Auto-publishing / social APIs / Ayrshare · Instagram, Facebook, X, blog content ·
scheduling calendars · teams/roles/invites · multiple brands · billing/Stripe ·
analytics dashboards · image generation · embeddings/pgvector · email
notifications · admin panels · i18n · dark mode · Docker · any second service.

If the human asks for one of these, remind them it's Phase 2 per plan.md and
confirm they want to expand scope. If yes, plan.md gets updated FIRST — scope
changes happen in plan.md, not in chat.

## 14. Commands

npm run dev / build / lint / typecheck / test
npm run gen-test        # prompt eyeball tool (8.7)
npx supabase db push    # apply migrations locally