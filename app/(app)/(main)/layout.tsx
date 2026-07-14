import { redirect } from "next/navigation";

import { createServerClient } from "@/lib/supabase/server";

/**
 * Everything under (main) requires a completed brand-voice profile; new users
 * are routed to /onboarding first (plan.md MVP-3). Onboarding itself lives
 * outside this group so the gate never loops.
 */
export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("voice_profiles")
    .select("id")
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  return <>{children}</>;
}
