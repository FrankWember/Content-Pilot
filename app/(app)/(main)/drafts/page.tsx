import { createServerClient } from "@/lib/supabase/server";
import { DraftsList } from "@/components/drafts/drafts-list";
import type { DraftWithItem } from "@/components/drafts/draft-card";

/**
 * The review queue (MVP-10) — the product's core screen (§7.4). Rejected
 * drafts are hidden; newest first; each card links its source article.
 */
export default async function DraftsPage() {
  const supabase = await createServerClient();
  const { data: drafts, error } = await supabase
    .from("drafts")
    .select("*, source_item:source_items(title, url)")
    .neq("status", "rejected")
    .order("created_at", { ascending: false });
  // Throwing reaches drafts/error.tsx, which offers a retry (§7.2).
  if (error) throw new Error(`Failed to load drafts: ${error.message}`);

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Drafts</h1>
        <p className="text-muted-foreground">
          Review, edit, and copy today&apos;s drafts. Edits save automatically.
        </p>
      </div>
      <DraftsList initialDrafts={(drafts ?? []) as unknown as DraftWithItem[]} />
    </section>
  );
}
