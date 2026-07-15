import type { DraftHistory, DraftRevision } from "@/lib/types";

/**
 * Draft revision history (MVP-11). History is ordered oldest-first. Revert
 * SWAPS the current body with the newest history entry, so reverting twice
 * round-trips and history never grows on revert.
 */

export function pushRevision(
  history: DraftHistory,
  revision: DraftRevision
): DraftHistory {
  return [...history, revision];
}

export function revertLast(
  history: DraftHistory,
  currentBody: string,
  at: string
): { body: string; history: DraftHistory } | null {
  const previous = history[history.length - 1];
  if (!previous) return null;
  return {
    body: previous.body,
    history: [
      ...history.slice(0, -1),
      { body: currentBody, note: previous.note, at },
    ],
  };
}
