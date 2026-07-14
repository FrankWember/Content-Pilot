import { createBrowserClient as createSSRBrowserClient } from "@supabase/ssr";

/**
 * Browser (client component) Supabase client. Uses the anon key and the user's
 * session cookie, so it is fully constrained by RLS.
 */
export function createBrowserClient() {
  return createSSRBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
