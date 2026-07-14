import { createHash } from "node:crypto";

/**
 * Second dedupe key for source_items (plan.md §4): a feed that rewrites its
 * guids re-presents the same url+title+content, so the hash still collides
 * with the earlier row and the partial unique index rejects the re-insert.
 */
export function contentHash(
  url: string,
  title: string,
  feedContent: string
): string {
  return createHash("sha256")
    .update(`${url}\n${title}\n${feedContent}`)
    .digest("hex");
}
