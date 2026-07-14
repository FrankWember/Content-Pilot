# Tests

## RLS suite (`rls.test.ts`)

Proves cross-user isolation on every table (CLAUDE.md §9.3). It runs against a
**real local Supabase**, because RLS is a database feature — it cannot be
meaningfully mocked.

### Run it

1. Start local Supabase (requires Docker):

   ```bash
   npx supabase start
   ```

2. Copy the printed keys into `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from `supabase start`>
   SUPABASE_SERVICE_ROLE_KEY=<service_role key from `supabase start`>
   ```

3. Apply migrations and run the suite:

   ```bash
   npm run db:push
   npm test
   ```

If the env vars are absent, the suite **skips loudly** (a warning is printed)
rather than passing silently — so a green run without Supabase never masks
missing coverage.
