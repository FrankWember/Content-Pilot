import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MAX_RESPONSE_BYTES,
  isBlockedHost,
  validateFeedUrl,
} from "@/lib/ingest/validate-feed";

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Example Feed</title>
  <link>https://example.com</link>
  <item><title>Post</title><link>https://example.com/post</link></item>
</channel></rss>`;

function rssResponse(body = RSS_FIXTURE) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/rss+xml" },
  });
}

function redirectResponse(location: string, status = 301) {
  return new Response(null, { status, headers: { location } });
}

/** Response whose body streams `chunks` × `chunkSize` bytes. */
function streamingResponse(chunks: number, chunkSize: number) {
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= chunks) {
        controller.close();
        return;
      }
      sent += 1;
      controller.enqueue(new Uint8Array(chunkSize));
    },
  });
  return new Response(stream, { status: 200 });
}

function mockFetch(...responses: (Response | Error)[]) {
  const fn = vi.fn();
  for (const r of responses) {
    if (r instanceof Error) fn.mockRejectedValueOnce(r);
    else fn.mockResolvedValueOnce(r);
  }
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isBlockedHost", () => {
  it.each([
    "localhost",
    "sub.localhost",
    "127.0.0.1",
    "127.1.2.3",
    "0.0.0.0",
    "10.0.0.5",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "::1",
    "::",
    "fc00::1",
    "fd12::1",
    "fe80::1",
  ])("blocks %s", (host) => {
    expect(isBlockedHost(host)).toBe(true);
  });

  it.each(["example.com", "8.8.8.8", "172.32.0.1", "192.169.0.1", "2606:4700::1111"])(
    "allows %s",
    (host) => {
      expect(isBlockedHost(host)).toBe(false);
    }
  );
});

describe("validateFeedUrl", () => {
  it("rejects non-http(s) schemes without fetching", async () => {
    const fetchMock = mockFetch();
    for (const url of ["ftp://example.com/feed", "javascript:alert(1)", "file:///etc/passwd"]) {
      const result = await validateFeedUrl(url);
      expect(result).toMatchObject({ ok: false, code: "invalid_url" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unparseable URLs", async () => {
    mockFetch();
    expect(await validateFeedUrl("not a url")).toMatchObject({
      ok: false,
      code: "invalid_url",
    });
  });

  it("rejects private and loopback hosts without fetching", async () => {
    const fetchMock = mockFetch();
    for (const url of [
      "http://localhost/feed",
      "http://127.0.0.1/feed",
      "http://192.168.1.10/feed",
      "http://[::1]/feed",
      // WHATWG URL canonicalises the decimal form to 127.0.0.1.
      "http://2130706433/feed",
    ]) {
      expect(await validateFeedUrl(url)).toMatchObject({
        ok: false,
        code: "blocked_url",
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("follows up to 2 redirects and succeeds", async () => {
    const fetchMock = mockFetch(
      redirectResponse("https://example.com/hop1"),
      redirectResponse("https://example.com/hop2"),
      rssResponse()
    );
    const result = await validateFeedUrl("https://example.com/feed");
    expect(result).toEqual({ ok: true, title: "Example Feed" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("fails on the third redirect", async () => {
    mockFetch(
      redirectResponse("https://example.com/hop1"),
      redirectResponse("https://example.com/hop2"),
      redirectResponse("https://example.com/hop3")
    );
    expect(await validateFeedUrl("https://example.com/feed")).toMatchObject({
      ok: false,
      code: "too_many_redirects",
    });
  });

  it("re-checks the host on every redirect hop", async () => {
    const fetchMock = mockFetch(
      redirectResponse("http://169.254.169.254/latest/meta-data")
    );
    expect(await validateFeedUrl("https://example.com/feed")).toMatchObject({
      ok: false,
      code: "blocked_url",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps HTTP error statuses to a human unreachable message", async () => {
    mockFetch(new Response("nope", { status: 404 }));
    const result = await validateFeedUrl("https://example.com/feed");
    expect(result).toMatchObject({ ok: false, code: "unreachable" });
    if (!result.ok) expect(result.message).toContain("404");
  });

  it("maps network failures to unreachable", async () => {
    mockFetch(new TypeError("fetch failed"));
    expect(await validateFeedUrl("https://example.com/feed")).toMatchObject({
      ok: false,
      code: "unreachable",
    });
  });

  it("maps aborts to a timeout error", async () => {
    const abort = new Error("This operation was aborted");
    abort.name = "AbortError";
    mockFetch(abort);
    expect(await validateFeedUrl("https://example.com/feed")).toMatchObject({
      ok: false,
      code: "timeout",
    });
  });

  it("rejects bodies over the 2MB cap", async () => {
    const chunk = 1024 * 1024;
    mockFetch(streamingResponse(Math.ceil(MAX_RESPONSE_BYTES / chunk) + 1, chunk));
    expect(await validateFeedUrl("https://example.com/feed")).toMatchObject({
      ok: false,
      code: "too_large",
    });
  });

  it("rejects non-feed bodies", async () => {
    mockFetch(
      new Response("<!DOCTYPE html><html><body>hi</body></html>", { status: 200 })
    );
    expect(await validateFeedUrl("https://example.com/feed")).toMatchObject({
      ok: false,
      code: "not_a_feed",
    });
  });

  it("returns a null title when the feed has none", async () => {
    mockFetch(
      rssResponse(
        `<?xml version="1.0"?><rss version="2.0"><channel><item><title>x</title></item></channel></rss>`
      )
    );
    expect(await validateFeedUrl("https://example.com/feed")).toEqual({
      ok: true,
      title: null,
    });
  });
});
