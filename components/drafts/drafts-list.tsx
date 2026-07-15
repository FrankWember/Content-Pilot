"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Inbox } from "lucide-react";

import { DraftCard, type DraftWithItem } from "@/components/drafts/draft-card";

export function DraftsList({ initialDrafts }: { initialDrafts: DraftWithItem[] }) {
  const [drafts, setDrafts] = useState(initialDrafts);

  // Reject hides the draft immediately (§7.7 optimistic), restores on failure.
  async function reject(id: string): Promise<boolean> {
    const previous = drafts;
    setDrafts((current) => current.filter((d) => d.id !== id));
    const res = await fetch(`/api/drafts/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "rejected" }),
    });
    if (!res.ok) {
      setDrafts(previous);
      return false;
    }
    return true;
  }

  if (drafts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Inbox className="h-6 w-6 text-muted-foreground" />
        </div>
        <h2 className="font-medium">No drafts waiting</h2>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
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
      <AnimatePresence initial={false}>
        {drafts.map((draft, i) => (
          <motion.div
            key={draft.id}
            layout
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}
            exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
          >
            <DraftCard draft={draft} onReject={reject} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
