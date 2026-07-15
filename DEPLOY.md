# DEPLOY.md — ContentPilot production deploy (Vercel + Supabase)

Follow top to bottom; every step is required the first time. Later deploys are
just `git push` (step 5) — Vercel builds `main` automatically.

## 0. Prerequisites

- Supabase project (create at database.new) — the MVP uses ONE project.
- Vercel account + `vercel` CLI or the dashboard.
- An Anthropic API key with billing enabled.

## 1. Supabase: schema + auth

```bash
npx supabase login                     # opens browser
npx supabase link                      # pick the project
npx supabase db push                   # applies /supabase/migrations
npx supabase migration list --linked   # verify: 20260714120000 + 20260715100000 both listed
```

Auth configuration (Dashboard → Authentication → URL Configuration):
- **Site URL**: `https://<your-domain>` (the Vercel production URL)
- **Redirect URLs**: add `https://<your-domain>/auth/callback`
  (magic links break without this — the email link must land on the deployed
  callback route, not localhost).

## 2. Environment variables (Vercel → Project → Settings → Environment Variables)

Copy each from `.env.example`, values from the Supabase dashboard (Settings →
API) and Anthropic console:

| Var | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key (browser-safe) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server-only**, used by /api/cron/* only (§4.2) |
| `CRON_SECRET` | long random string — `openssl rand -hex 32`. Vercel automatically sends it as `Authorization: Bearer …` on cron invocations when this env var exists |
| `ANTHROPIC_API_KEY` | server-only |

Set all five for the **Production** environment (Preview too if you want
working previews — consider a second Supabase project for that later; out of
MVP scope).

## 3. Crons

`vercel.json` (committed) defines both jobs — no dashboard setup needed:
- `GET /api/cron/poll` daily 06:00 UTC (feeds + extraction + summaries)
- `GET /api/cron/generate` daily 06:30 UTC (drafts; runs after poll)

Notes:
- Vercel Hobby allows daily crons only and clamps function duration (the
  routes declare `maxDuration = 300`, which needs Pro/Fluid; on Hobby the
  per-run caps — 10 items/source, 50 summaries — keep runs short, but very
  first runs on many feeds may hit the limit and simply resume next day, by
  design (crons are resumable, §6.4)).

## 4. Deploy

```bash
vercel link          # first time only
vercel deploy --prod # or: git push (Vercel auto-builds main)
```

## 5. Post-deploy verification (5 minutes)

1. **Crons respond and are protected**:
   ```bash
   curl -i https://<domain>/api/cron/poll            # → 401 (no bearer)
   curl -i -H "Authorization: Bearer $CRON_SECRET" \
        https://<domain>/api/cron/poll               # → 200 {"data":{poll,summarize}}
   ```
2. **Auth round-trip**: sign in with a real email → magic link lands on
   `/auth/callback` → you're routed to `/onboarding`.
3. **First user flow**: complete onboarding → add a feed (or catalog
   one-click) → trigger the poll curl above → source detail shows items with
   "Summarized" → "Generate draft" → review, edit, copy in `/drafts`.
4. Watch logs: Vercel → Deployment → Functions. Every server error is one
   structured JSON line (§10.2); LLM spend is queryable in the
   `generation_log` table.

## Rollback

Vercel → Deployments → promote the previous deployment. Schema rollbacks are
new forward migrations (never edit an applied migration, §5.1).
