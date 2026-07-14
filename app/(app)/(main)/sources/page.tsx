import Link from "next/link";

import { MAX_SOURCES } from "@/lib/constants";
import { createServerClient } from "@/lib/supabase/server";
import type { SourceRow } from "@/lib/types";
import { AddSourceForm } from "@/components/sources/add-source-form";
import { DeleteSourceButton } from "@/components/sources/delete-source-button";
import { SourceCatalog } from "@/components/sources/source-catalog";
import { Badge } from "@/components/ui/badge";

export default async function SourcesPage() {
  const supabase = await createServerClient();

  const [{ data: sources, error }, { data: itemRows }] = await Promise.all([
    supabase
      .from("sources")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase.from("source_items").select("source_id"),
  ]);
  // Throwing reaches sources/error.tsx, which offers a retry (§7.2).
  if (error) throw new Error(`Failed to load sources: ${error.message}`);

  const list = (sources ?? []) as SourceRow[];
  const itemCounts = new Map<string, number>();
  for (const row of itemRows ?? []) {
    itemCounts.set(row.source_id, (itemCounts.get(row.source_id) ?? 0) + 1);
  }
  const atCap = list.length >= MAX_SOURCES;

  return (
    <section className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Sources</h1>
        <p className="text-muted-foreground">
          ContentPilot drafts LinkedIn posts from fresh articles in these
          feeds.
        </p>
      </div>

      <AddSourceForm sourceCount={list.length} />

      {list.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <h2 className="font-medium">No feeds yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add your first RSS feed above, or pick a few from the starter
            catalog below to start receiving daily drafts.
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border">
          {list.map((source) => {
            const count = itemCounts.get(source.id) ?? 0;
            return (
              <li
                key={source.id}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/sources/${source.id}`}
                      className="truncate font-medium hover:underline"
                    >
                      {source.title ?? source.url}
                    </Link>
                    {source.is_active ? (
                      <Badge variant="secondary">Active</Badge>
                    ) : (
                      <Badge variant="destructive">
                        Paused — repeated errors
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">
                    {source.url}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <span className="text-sm text-muted-foreground">
                    {count} {count === 1 ? "article" : "articles"}
                  </span>
                  <DeleteSourceButton
                    sourceId={source.id}
                    sourceTitle={source.title ?? source.url}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <SourceCatalog existingUrls={list.map((s) => s.url)} atCap={atCap} />
    </section>
  );
}
