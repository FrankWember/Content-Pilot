import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";

import { createServerClient } from "@/lib/supabase/server";
import { AppNavLinks } from "@/components/nav/app-nav-links";
import { UserMenu } from "@/components/nav/user-menu";
import { signOut } from "./actions";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Defence in depth: middleware already gates /(app)/*, but never render app
  // chrome without a verified user.
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <Link
              href="/drafts"
              className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="hidden sm:inline">ContentPilot</span>
            </Link>
            <AppNavLinks />
          </div>
          <UserMenu email={user.email ?? ""} onSignOut={signOut} />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
