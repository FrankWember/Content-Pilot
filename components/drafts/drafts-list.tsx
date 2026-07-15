"use client";

import { useState } from "react";
import Link from "next/link";

import { DraftCard, type DraftWithItem } from "@/components/drafts/draft-card";

export function DraftsList({ initialDrafts }: { initialDrafts: DraftWithItem[] }) {
  const [drafts, setDrafts] = useState(initialDrafts);
  const [listError, setListError] = useState<string | null>(null);

  // Reject hides the draft immediately (§7.7 optimistic), restores on failure.
  async function reject(id: string): Promise<boolean> {
    setListError(null);
    const previous = drafts;
    setDrafts((current) => current.filter((d) => d.id !== id));
    const res = await fetch(`/api/drafts/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "rejected" }),
    });
    if (!res.ok) {
      setDrafts(previous);
      setListError("We couldn't reject that draft — try again.");
      return false;
    }
    return true;
  }

  if (drafts.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center">
        <h2 className="font-medium">No drafts waiting</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Drafts arrive with the daily generation run, or you can create one
          now from any summarized article in{" "}
          <Link href="/sources" className="text-primary hover:underline">
            your sources
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {listError && <p className="text-sm text-destructive">{listError}</p>}
      {drafts.map((draft) => (
        <DraftCard key={draft.id} draft={draft} onReject={reject} />
      ))}
    </div>
  );
}
