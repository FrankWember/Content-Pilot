import { cookies } from "next/headers";
import {
  createServerClient as createSSRClient,
  type CookieOptions,
} from "@supabase/ssr";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * User-scoped server client. Reads the session from cookies so every query runs
 * under the caller's `auth.uid()` and is constrained by RLS. Use this everywhere
 * except /api/cron/* (which needs the service-role admin client — see admin.ts).
 */
export async function createServerClient() {
  const cookieStore = await cookies();

  return createSSRClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // `setAll` was called from a Server Component. Safe to ignore when
            // middleware is refreshing the session (see lib/supabase/middleware.ts).
          }
        },
      },
    }
  );
}
