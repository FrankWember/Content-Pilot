# DECISIONS.log.md

Append-only log of judgment calls the human didn't explicitly direct
(CLAUDE.md §12). Newest at the bottom.

## 2026-07-14 MVP-1 — Authored plan.md from CLAUDE.md
Why: no plan.md existed in the repo, but CLAUDE.md treats it as the source of
truth for scope and the §4 schema. Wrote MVP-1..12 and the five-table data model
to match this session's migration. Alternatives rejected: proceeding without a
written scope doc (violates §1/§13). Reversible: yes (human approved schema).

## 2026-07-14 MVP-1 — Denormalized user_id onto every table
Why: lets every RLS policy be a direct `auth.uid() = user_id` check with no
subquery joins, which is simpler, faster, and less error-prone than resolving
ownership through FK chains (e.g. source_items → sources → user). Alternatives
rejected: deriving ownership via joins in policies (slower, easy to get subtly
wrong). Reversible: no (schema shape) — human approved.

## 2026-07-14 MVP-1 — Four explicit RLS policies per table (select/insert/update/delete)
Why: separate per-command policies make the tenancy boundary auditable and make
the insert `with check` (anti-forgery of user_id) explicit, rather than a single
`for all` policy. Alternatives rejected: one `for all using/with check` policy
(less legible, harder to test each verb). Reversible: yes.

## 2026-07-14 MVP-1 — Placeholder pages for later-story routes
Why: §3 asks to scaffold the full route layout, but §1 forbids building ahead.
Compromise: onboarding/sources/drafts/settings exist as protected placeholders
that only prove the auth boundary; no feature logic. `gen-test` is a wired stub
that exits non-zero. Alternatives rejected: fully omitting the folders (loses the
§3 structure) or building the features (violates §1). Reversible: yes.

## 2026-07-14 MVP-1 — RLS suite runs against real local Supabase, skips loudly if absent
Why: RLS is a database feature and cannot be meaningfully mocked; the suite uses
service-role seeding + two authenticated clients. When env vars are missing it
prints a warning and skips rather than passing silently. Alternatives rejected:
mocking the DB (would not test RLS at all). Reversible: yes.

## 2026-07-14 MVP-2 — Feed fetch also blocks private/loopback/link-local hosts
Why: §4.6 literally requires only scheme/timeout/redirect/size guards, but
allowing http://169.254.169.254 or 10.x targets defeats the SSRF guard's
purpose; hostname checks re-run on every redirect hop. DNS rebinding remains
out of MVP scope. Alternatives rejected: literal-spec-only (weaker), resolved-IP
pinning (complexity). Reversible: yes.

## 2026-07-14 MVP-2 — Source cap (10) returns 429; duplicates return 400
Why: §6.2 assigns 429 to caps; a duplicate URL is bad input, not a cap, and
§6.2 offers no 409, so 400 with "You've already added this feed." Cap is
checked before the feed fetch so capped users cost nothing. Reversible: yes.

## 2026-07-14 MVP-2 — Starter catalog picks + shared { data }/{ error } helpers
Why: catalog is 16 mainstream feeds (Tech/Marketing/Finance/Healthcare/HR),
each curl-verified on 2026-07-14; CMI, HBR, Fierce Healthcare and TLNT
candidates failed verification and were dropped. One-click add reuses
POST /api/sources so rot degrades to the normal human error. lib/api.ts
(jsonData/jsonError) keeps every route on the §6.1 shape. Reversible: yes.

## 2026-07-14 MVP-3 — Onboarding gate via app/(app)/(main) route group
Why: drafts/sources/settings moved into a (main) group whose layout redirects
to /onboarding when no voice profile exists; onboarding sits outside the group
so the gate cannot loop, with no path-sniffing or per-request middleware DB
query. Onboarding submits with a full-page navigation so the gate re-evaluates
fresh. URLs are unchanged. Alternatives rejected: middleware DB check (every
request), per-page checks (repetitive). Reversible: yes.

## 2026-07-14 MVP-3 — Single sectioned form instead of a multi-step wizard
Why: plan.md says "wizard" but a one-page form with three card sections
(basics / audience & boundaries / style & goal) captures the same fields with
less state and satisfies the acceptance criteria; pre-fill on re-entry works
the same. Reversible: yes (UI-only).

## 2026-07-15 MVP-5 — content_hash = sha256(url \n title \n feed content); per-item inserts
Why: human directed "URL + content hash" dedupe; hashing url+title+content
catches guid churn without false-positive collisions on repeated descriptions.
Two unique keys can't share one upsert onConflict, so items insert one-by-one
treating 23505 as "duplicate, skip" — per-item isolation was required anyway.
Capped at 10 new items/source/run to bound first-poll duration. Reversible: yes.

## 2026-07-15 MVP-8 — summarization runs inside /api/cron/poll; fallback = truncated content
Why: §3's fixed layout has only two crons; summarizing right after ingestion
keeps generate lean. ≤50 LLM calls/run and per-user remaining-budget checks
bound spend. plan.md's "feed description" fallback maps to truncating the
stored content (which IS the description when extraction failed) since the
description isn't stored separately. Cap days roll at UTC midnight.
Reversible: yes.

## 2026-07-15 MVP-7 — model tiers per template; gen-test logs tokens but skips caps
Why: summaries are high-volume/low-stakes (claude-haiku-4-5), generation is
the product (claude-sonnet-5); model is a field on each versioned template.
gen-test is the human's §8.7 eyeball loop: it logs tokens (§8.6 no exceptions)
but doesn't enforce per-user caps and never mutates item/draft state.
Reversible: yes.

## 2026-07-15 MVP-9 — cron routes are GET; generation fetches quota+3 items
Why: Vercel Cron invokes with GET and auto-sends `Authorization: Bearer
$CRON_SECRET` when that env var exists — exactly §4.3's scheme. The 3/day
target fetches a few extra summarized items so banned-topic SKIPs don't leave
the quota unfilled. Reversible: yes.

## 2026-07-15 MVP-11 — revert swaps current body with newest revision
Why: swapping (rather than popping) makes revert itself revertible and keeps
history length constant — no unbounded growth from toggling. The swapped-in
entry keeps the revision's note. Reversible: yes.

## 2026-07-15 MVP-12 — overlap re-checked on regenerate and revert; not on manual edits
Why: the flag must always describe the CURRENT body, so every server-side body
write (generate, regenerate, revert) recomputes it. Manual textarea edits are
the user's own words — checking them would nag users about their own writing.
Reversible: yes.

## 2026-07-15 UI/UX polish pass — Framer Motion added; Settings (MVP-4) wired up
Why: human explicitly requested a full visual/UX pass with animation across
the app, including the landing page. §2's stack table is fixed against "other
component libs," but Framer Motion is an animation library, not a component
library, and CSS-only alternatives (tailwindcss-animate + IntersectionObserver)
couldn't deliver the requested motion quality — human was asked and chose to
add it explicitly, so §2 now has an Animation row. Every other new UI piece
(dialog, dropdown-menu, tabs, tooltip, avatar, separator, select, switch,
scroll-area, progress, alert, alert-dialog, skeleton, sonner) is a shadcn/ui
component backed by @radix-ui/*, i.e. more of the already-approved stack, not
a new library. next-themes was generated by the shadcn CLI's sonner
scaffold but immediately removed — this app has no dark mode (§13) so it was
dead weight.
Separately, /settings was a dead stub even though nav already linked to it —
MVP-4 (edit voice profile + goal from Settings) had never been wired up. Human
chose to finish it during this pass since the fix is zero new logic: the
existing VoiceProfileForm (built for onboarding) and its query are reused
as-is, with a new optional `onSaved`/`submitLabel` prop pair so Settings saves
in place (toast) instead of redirecting to /sources like onboarding does.
Alternatives rejected: CSS/tailwindcss-animate-only animation (rejected by
the human in favor of Framer Motion); leaving /settings as a reskinned stub
(rejected by the human in favor of finishing MVP-4 now). Reversible: yes
(UI-only; Framer Motion and next-themes can be uninstalled cleanly, and
/settings could be reverted to a stub without touching any other route).
