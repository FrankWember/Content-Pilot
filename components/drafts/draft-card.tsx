"use client";

import { useEffect, useRef, useState } from "react";

import type { DraftRow, DraftStatus, Goal } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

export type DraftWithItem = DraftRow & {
  source_item: { title: string; url: string } | null;
};

const GOAL_LABEL: Record<Goal, string> = {
  engagement: "Engagement",
  conversion: "Conversion",
  "thought-leadership": "Thought leadership",
};

const STATUS_LABEL: Record<DraftStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  copied: "Copied",
};

const AUTOSAVE_MS = 800;

/**
 * The review queue card (§7.4 — the product). Inline edit with debounced
 * autosave; one-click copy with confirmation; approve/reject/copy status
 * flips are optimistic (§7.7); regenerate + revert are not.
 */
export function DraftCard({
  draft,
  onReject,
}: {
  draft: DraftWithItem;
  onReject: (id: string) => Promise<boolean>;
}) {
  const [body, setBody] = useState(draft.body);
  const [status, setStatus] = useState<DraftStatus>(draft.status);
  const [historyLength, setHistoryLength] = useState(draft.history.length);
  const [flagged, setFlagged] = useState(draft.flagged);
  const [flagReason, setFlagReason] = useState(draft.flag_reason);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"regenerate" | "revert" | null>(null);

  // Skip autosave for the initial render and for programmatic body swaps
  // (regenerate/revert already persisted server-side).
  const skipAutosave = useRef(true);

  useEffect(() => {
    if (skipAutosave.current) {
      skipAutosave.current = false;
      return;
    }
    setSaveState("saving");
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/drafts/${draft.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      setSaveState(res.ok ? "saved" : "error");
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [body, draft.id]);

  function applyServerDraft(updated: DraftRow) {
    skipAutosave.current = true;
    setBody(updated.body);
    setHistoryLength(updated.history.length);
    setFlagged(updated.flagged);
    setFlagReason(updated.flag_reason);
  }

  async function patchStatus(next: DraftStatus): Promise<boolean> {
    const res = await fetch(`/api/drafts/${draft.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    return res.ok;
  }

  async function copy() {
    setActionError(null);
    try {
      await navigator.clipboard.writeText(body);
    } catch {
      setActionError("We couldn't access your clipboard — copy manually.");
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    const previous = status;
    setStatus("copied"); // optimistic (§7.7)
    if (!(await patchStatus("copied"))) {
      setStatus(previous);
      setActionError("Copied to clipboard, but we couldn't save the status — try again.");
    }
  }

  async function approve() {
    setActionError(null);
    const previous = status;
    setStatus("approved"); // optimistic (§7.7)
    if (!(await patchStatus("approved"))) {
      setStatus(previous);
      setActionError("We couldn't approve that draft — try again.");
    }
  }

  async function regenerate() {
    setActionError(null);
    setBusy("regenerate");
    const res = await fetch(`/api/drafts/${draft.id}/regenerate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ note: note.trim() || undefined }),
    });
    setBusy(null);
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      setActionError(errBody?.error?.message ?? "We couldn't regenerate that draft — try again.");
      return;
    }
    const { data } = await res.json();
    applyServerDraft(data as DraftRow);
    setNote("");
    setNoteOpen(false);
  }

  async function revert() {
    setActionError(null);
    setBusy("revert");
    const res = await fetch(`/api/drafts/${draft.id}/revert`, { method: "POST" });
    setBusy(null);
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      setActionError(errBody?.error?.message ?? "We couldn't revert that draft — try again.");
      return;
    }
    const { data } = await res.json();
    applyServerDraft(data as DraftRow);
  }

  return (
    <Card>
      <CardHeader className="space-y-2 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{GOAL_LABEL[draft.goal]}</Badge>
          <Badge variant="outline">{STATUS_LABEL[status]}</Badge>
          {flagged && (
            <Badge variant="destructive" title={flagReason ?? undefined}>
              ⚠ Overlaps source
            </Badge>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            {new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(
              new Date(draft.created_at)
            )}
          </span>
        </div>
        {draft.source_item && (
          <a
            href={draft.source_item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate text-sm text-muted-foreground hover:text-foreground hover:underline"
          >
            Source: {draft.source_item.title} ↗
          </a>
        )}
        {flagged && flagReason && (
          <p className="text-xs text-destructive">{flagReason}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={10}
          className="font-normal leading-relaxed"
          aria-label="Draft body"
        />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{body.length} characters (target 900–1300)</span>
          <span aria-live="polite">
            {saveState === "saving" && "Saving…"}
            {saveState === "saved" && "Saved"}
            {saveState === "error" && (
              <span className="text-destructive">Couldn&apos;t save — keep typing to retry</span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={copy}>
            {copied ? "Copied ✓" : "Copy for LinkedIn"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={approve}
            disabled={status === "approved"}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => onReject(draft.id)}
          >
            Reject
          </Button>
          <div className="ml-auto flex items-center gap-2">
            {historyLength > 0 && (
              <Button size="sm" variant="ghost" onClick={revert} disabled={busy !== null}>
                {busy === "revert" ? "Reverting…" : "Revert"}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setNoteOpen((open) => !open)}
              disabled={busy !== null}
            >
              Regenerate
            </Button>
          </div>
        </div>

        {noteOpen && (
          <div className="space-y-2 rounded-md border p-3">
            <label htmlFor={`note-${draft.id}`} className="text-sm font-medium">
              What should change? <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id={`note-${draft.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="e.g. punchier hook, drop the second paragraph, more concrete example"
            />
            <Button size="sm" onClick={regenerate} disabled={busy !== null}>
              {busy === "regenerate" ? "Regenerating…" : "Regenerate draft"}
            </Button>
          </div>
        )}

        {actionError && <p className="text-sm text-destructive">{actionError}</p>}
      </CardContent>
    </Card>
  );
}
