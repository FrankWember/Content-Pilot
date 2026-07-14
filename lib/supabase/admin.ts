import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client. BYPASSES RLS — it can read and write across all users.
 *
 * CLAUDE.md §4.2: this may ONLY be constructed inside /api/cron/* routes, which
 * legitimately act across users. If you are importing this from a user-facing
 * route, stop — use the user-scoped client from ./server instead.
 */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
