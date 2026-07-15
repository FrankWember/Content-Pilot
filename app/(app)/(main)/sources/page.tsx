import Link from "next/link";
import { Rss } from "lucide-react";

import { MAX_SOURCES } from "@/lib/constants";
import { createServerClient } from "@/lib/supabase/server";
import type { SourceRow } from "@/lib/types";
import { AddSourceForm } from "@/components/sources/add-source-form";
import { DeleteSourceButton } from "@/components/sources/delete-source-button";
import { SourceCatalog } from "@/components/sources/source-catalog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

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
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Rss className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="font-medium">No feeds yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add your first RSS feed above, or pick a few from the starter
            catalog below to start receiving daily drafts.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((source) => {
            const count = itemCounts.get(source.id) ?? 0;
            return (
              <Card
                key={source.id}
                className="flex min-w-0 items-start justify-between gap-4 p-4 transition-shadow hover:shadow-md"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Rss className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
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
                    <p className="text-xs text-muted-foreground">
                      {count} {count === 1 ? "article" : "articles"}
                    </p>
                  </div>
                </div>
                <DeleteSourceButton
                  sourceId={source.id}
                  sourceTitle={source.title ?? source.url}
                />
              </Card>
            );
          })}
        </div>
      )}

      <SourceCatalog existingUrls={list.map((s) => s.url)} atCap={atCap} />
    </section>
  );
}
