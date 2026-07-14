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
