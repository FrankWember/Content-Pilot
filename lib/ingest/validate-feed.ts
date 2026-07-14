import Parser from "rss-parser";

/**
 * Server-side feed URL validation (CLAUDE.md §4.6 SSRF guard):
 * http(s) only, blocked private/loopback hosts, max 2 redirects (re-checked
 * per hop), 10s total timeout, 2MB response cap, and the body must parse as
 * RSS/Atom. Every failure carries a human-readable message (§10.3) that API
 * routes can return directly.
 */

export const MAX_REDIRECTS = 2;
export const FETCH_TIMEOUT_MS = 10_000;
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export type FeedValidationErrorCode =
  | "invalid_url"
  | "blocked_url"
  | "unreachable"
  | "timeout"
  | "too_many_redirects"
  | "too_large"
  | "not_a_feed";

export type FeedValidationResult =
  | { ok: true; title: string | null }
  | { ok: false; code: FeedValidationErrorCode; message: string };

function fail(
  code: FeedValidationErrorCode,
  message: string
): FeedValidationResult {
  return { ok: false, code, message };
}

/**
 * Hosts we refuse to fetch: loopback, RFC-1918 private ranges, link-local and
 * unspecified addresses. The WHATWG URL parser canonicalises exotic IPv4 forms
 * (hex/octal/decimal like `0x7f000001`) into dotted-quad first, so checking the
 * parsed hostname covers those too.
 */
export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (host === "localhost" || host.endsWith(".localhost")) return true;

  // IPv6: loopback/unspecified, unique-local (fc00::/7), link-local (fe80::/10).
  if (host.includes(":")) {
    if (host === "::1" || host === "::") return true;
    if (/^f[cd]/.test(host)) return true;
    if (/^fe[89ab]/.test(host)) return true;
    return false;
  }

  const octets = host.split(".");
  if (octets.length === 4 && octets.every((o) => /^\d{1,3}$/.test(o))) {
    const [a, b] = octets.map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }

  return false;
}

/** Parse + policy-check one URL; returns a Result error or the parsed URL. */
function checkUrl(raw: string): URL | FeedValidationResult {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail(
      "invalid_url",
      "That doesn't look like a valid URL — check for typos."
    );
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return fail(
      "invalid_url",
      "Feed URLs must start with http:// or https://."
    );
  }
  if (isBlockedHost(url.hostname)) {
    return fail(
      "blocked_url",
      "We can't fetch from that address — use a public feed URL."
    );
  }
  return url;
}

/** Read a response body, aborting past MAX_RESPONSE_BYTES. Null = too large. */
async function readBodyCapped(res: Response): Promise<string | null> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

/**
 * Fetch a candidate feed URL under the §4.6 guards and confirm it parses as
 * RSS/Atom. Returns the feed's own title on success (used for sources.title).
 */
export async function validateFeedUrl(
  rawUrl: string
): Promise<FeedValidationResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let current = rawUrl;
    let response: Response | null = null;

    // One extra iteration beyond MAX_REDIRECTS so the final hop can fetch.
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const checked = checkUrl(current);
      if (!(checked instanceof URL)) return checked;

      let res: Response;
      try {
        res = await fetch(checked, {
          redirect: "manual",
          signal: controller.signal,
          headers: {
            accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
            "user-agent": "ContentPilot/0.1 (+feed validation)",
          },
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return fail(
            "timeout",
            "That feed took too long to respond — try again in a bit."
          );
        }
        return fail(
          "unreachable",
          "We couldn't reach that feed — check the URL."
        );
      }

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location || hop === MAX_REDIRECTS) {
          return fail(
            "too_many_redirects",
            "That URL redirects too many times — link to the feed directly."
          );
        }
        current = new URL(location, checked).toString();
        continue;
      }

      if (!res.ok) {
        return fail(
          "unreachable",
          `We couldn't reach that feed (HTTP ${res.status}) — check the URL.`
        );
      }

      response = res;
      break;
    }

    if (!response) {
      return fail(
        "too_many_redirects",
        "That URL redirects too many times — link to the feed directly."
      );
    }

    let body: string | null;
    try {
      body = await readBodyCapped(response);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return fail(
          "timeout",
          "That feed took too long to respond — try again in a bit."
        );
      }
      throw err;
    }
    if (body === null) {
      return fail(
        "too_large",
        "That feed is too large for us to process (over 2 MB)."
      );
    }

    try {
      const parser = new Parser();
      const feed = await parser.parseString(body);
      return { ok: true, title: feed.title?.trim() || null };
    } catch {
      return fail(
        "not_a_feed",
        "That URL doesn't look like an RSS or Atom feed."
      );
    }
  } finally {
    clearTimeout(timer);
  }
}
