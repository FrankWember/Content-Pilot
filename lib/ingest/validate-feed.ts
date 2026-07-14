import Parser from "rss-parser";

import {
  guardedFetch,
  type GuardedFetchErrorCode,
} from "@/lib/ingest/fetch-url";

/**
 * Server-side feed URL validation (MVP-2): the §4.6 guarded fetch (see
 * fetch-url.ts) plus "does it actually parse as RSS/Atom". API routes return
 * the human-readable messages directly (§10.3).
 */

// Re-exported so callers/tests treat validate-feed as the feed-facing surface.
export {
  MAX_REDIRECTS,
  FETCH_TIMEOUT_MS,
  MAX_RESPONSE_BYTES,
  isBlockedHost,
} from "@/lib/ingest/fetch-url";

export type FeedValidationErrorCode = GuardedFetchErrorCode | "not_a_feed";

export type FeedValidationResult =
  | { ok: true; title: string | null }
  | { ok: false; code: FeedValidationErrorCode; message: string };

/** Feed-specific wording for the shared fetch error codes. */
const FEED_MESSAGES: Partial<Record<GuardedFetchErrorCode, string>> = {
  invalid_url: "That doesn't look like a valid URL — check for typos.",
  blocked_url: "We can't fetch from that address — use a public feed URL.",
  unreachable: "We couldn't reach that feed — check the URL.",
  timeout: "That feed took too long to respond — try again in a bit.",
  too_many_redirects:
    "That URL redirects too many times — link to the feed directly.",
  too_large: "That feed is too large for us to process (over 2 MB).",
};

/**
 * Fetch a candidate feed URL under the §4.6 guards and confirm it parses as
 * RSS/Atom. Returns the feed's own title on success (used for sources.title).
 */
export async function validateFeedUrl(
  rawUrl: string
): Promise<FeedValidationResult> {
  const fetched = await guardedFetch(rawUrl);
  if (!fetched.ok) {
    // Preserve the HTTP status detail the generic message may carry.
    const message =
      fetched.code === "unreachable" && /HTTP \d{3}/.test(fetched.message)
        ? fetched.message.replace("that URL", "that feed").replace("check it", "check the URL")
        : (FEED_MESSAGES[fetched.code] ?? fetched.message);
    return { ok: false, code: fetched.code, message };
  }

  try {
    const parser = new Parser();
    const feed = await parser.parseString(fetched.body);
    return { ok: true, title: feed.title?.trim() || null };
  } catch {
    return {
      ok: false,
      code: "not_a_feed",
      message: "That URL doesn't look like an RSS or Atom feed.",
    };
  }
}
