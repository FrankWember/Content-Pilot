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
