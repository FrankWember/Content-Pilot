import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft, FileText } from "lucide-react";

import { createServerClient } from "@/lib/supabase/server";
import type { SourceItemRow, SourceRow } from "@/lib/types";
import { GenerateDraftButton } from "@/components/sources/generate-draft-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const STATUS_LABEL: Record<SourceItemRow["status"], string> = {
  new: "New",
  summarized: "Summarized",
  skipped: "Skipped",
  used: "Used in a draft",
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
});

export default async function SourceDetailPage({
  params,
}: {
  params: { id: string };
}) {
  // A malformed id would make the uuid cast throw; treat it as missing.
  if (!z.string().uuid().safeParse(params.id).success) notFound();

  const supabase = await createServerClient();
  const { data: source, error } = await supabase
    .from("sources")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (error) throw new Error(`Failed to load source: ${error.message}`);
  if (!source) notFound();

  const { data: items, error: itemsError } = await supabase
    .from("source_items")
    .select("*")
    .eq("source_id", params.id)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(100);
  if (itemsError) {
    throw new Error(`Failed to load articles: ${itemsError.message}`);
  }

  const typedSource = source as SourceRow;
  const list = (items ?? []) as SourceItemRow[];

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/sources"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All sources
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">
            {typedSource.title ?? typedSource.url}
          </h1>
          {typedSource.is_active ? (
            <Badge variant="secondary">Active</Badge>
          ) : (
            <Badge variant="destructive">Paused — repeated errors</Badge>
          )}
        </div>
        <p className="break-all text-sm text-muted-foreground">
          {typedSource.url}
        </p>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <FileText className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="font-medium">No articles yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Articles from this feed will appear here after the next poll.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((item) => (
            <Card
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0 space-y-1">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate font-medium hover:underline"
                >
                  {item.title}
                </a>
                {item.published_at && (
                  <p className="text-sm text-muted-foreground">
                    {dateFormat.format(new Date(item.published_at))}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Badge variant="outline">{STATUS_LABEL[item.status]}</Badge>
                <GenerateDraftButton itemId={item.id} status={item.status} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
