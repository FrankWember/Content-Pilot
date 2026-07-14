import { describe, expect, it } from "vitest";

import { runPoll, MAX_ITEMS_PER_SOURCE } from "@/lib/ingest/poll";
import type { GuardedFetchResult } from "@/lib/ingest/fetch-url";

/**
 * MVP-5/6 cron core tests (§9.3): dedupe (both keys), guid fallback,
 * per-source failure isolation, auto-pause at 5, run-summary shape, and the
 * extraction→description fallback. Everything injected, no network, no DB.
 */

type FeedItem = {
  guid?: string;
  link?: string;
  title?: string;
  description?: string;
};

function rssFeed(items: FeedItem[]): string {
  const itemXml = items
    .map(
      (i) =>
        "<item>" +
        (i.guid ? `<guid>${i.guid}</guid>` : "") +
        (i.link ? `<link>${i.link}</link>` : "") +
        `<title>${i.title ?? "A Title"}</title>` +
        (i.description ? `<description>${i.description}</description>` : "") +
        "</item>"
    )
    .join("");
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${itemXml}</channel></rss>`;
}

function makeSource(overrides: Record<string, unknown> = {}) {
  return {
    id: "src-1",
    user_id: "user-1",
    url: "https://example.com/feed",
    title: "Feed",
    is_active: true,
    consecutive_failures: 0,
    last_polled_at: null,
    created_at: "2026-07-15T00:00:00Z",
    ...overrides,
  };
}

/** Stateful in-memory stand-in honouring both unique keys like Postgres. */
function makeDb(sources: ReturnType<typeof makeSource>[]) {
  const inserted: Record<string, unknown>[] = [];
  const sourceUpdates: { id: string; patch: Record<string, unknown> }[] = [];
  const guidKeys = new Set<string>();
  const hashKeys = new Set<string>();

  const db = {
    from(table: string) {
      if (table === "sources") {
        return {
          select: () => ({
            eq: async () => ({ data: sources, error: null }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: async (_col: string, id: string) => {
              sourceUpdates.push({ id, patch });
              return { error: null };
            },
          }),
        };
      }
      if (table === "source_items") {
        return {
          insert: (row: Record<string, unknown>) => ({
            select: () => ({
              single: async () => {
                const guidKey = `${row.source_id}|${row.guid}`;
                const hashKey = `${row.source_id}#${row.content_hash}`;
                if (guidKeys.has(guidKey) || hashKeys.has(hashKey)) {
                  return { data: null, error: { code: "23505", message: "duplicate" } };
                }
                guidKeys.add(guidKey);
                hashKeys.add(hashKey);
                const stored = { id: `item-${inserted.length}`, ...row };
                inserted.push(stored);
                return { data: stored, error: null };
              },
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: async (_col: string, id: string) => {
              const row = inserted.find((r) => r.id === id);
              if (row) Object.assign(row, patch);
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };

  return { db: db as never, inserted, sourceUpdates };
}

const feedOk = (xml: string) => async (): Promise<GuardedFetchResult> => ({
  ok: true,
  body: xml,
});
const noExtract = async () => null;

describe("runPoll", () => {
  it("inserts new items and dedupes by guid on the next run", async () => {
    const xml = rssFeed([
      { guid: "g1", link: "https://ex.com/a", description: "Alpha" },
      { guid: "g2", link: "https://ex.com/b", description: "Beta" },
    ]);
    const { db, inserted } = makeDb([makeSource()]);

    const run1 = await runPoll({ db, fetchUrl: feedOk(xml), extract: noExtract });
    expect(run1.itemsInserted).toBe(2);

    const run2 = await runPoll({ db, fetchUrl: feedOk(xml), extract: noExtract });
    expect(run2.itemsInserted).toBe(0);
    expect(run2.succeeded).toBe(1); // duplicates are not failures
    expect(inserted).toHaveLength(2);
  });

  it("dedupes by content hash when the guid churns", async () => {
    const item = { link: "https://ex.com/a", title: "Same", description: "Same body" };
    const { db, inserted } = makeDb([makeSource()]);

    await runPoll({
      db,
      fetchUrl: feedOk(rssFeed([{ ...item, guid: "guid-v1" }])),
      extract: noExtract,
    });
    const run2 = await runPoll({
      db,
      fetchUrl: feedOk(rssFeed([{ ...item, guid: "guid-v2" }])),
      extract: noExtract,
    });

    expect(run2.itemsInserted).toBe(0);
    expect(inserted).toHaveLength(1);
  });

  it("falls back to the link as guid, and skips items with neither", async () => {
    const xml = rssFeed([
      { link: "https://ex.com/only-link", description: "x" },
      { title: "no guid no link" },
    ]);
    const { db, inserted } = makeDb([makeSource()]);

    const run = await runPoll({ db, fetchUrl: feedOk(xml), extract: noExtract });

    expect(run.itemsInserted).toBe(1);
    expect(inserted[0].guid).toBe("https://ex.com/only-link");
  });

  it("isolates a failing feed and reports it in the summary", async () => {
    const good = makeSource({ id: "src-good", url: "https://good.com/feed" });
    const bad = makeSource({ id: "src-bad", url: "https://bad.com/feed" });
    const { db, inserted } = makeDb([bad, good]);

    const fetchUrl = async (url: string): Promise<GuardedFetchResult> =>
      url.includes("bad.com")
        ? { ok: false, code: "unreachable", message: "We couldn't reach that URL — check it." }
        : { ok: true, body: rssFeed([{ guid: "g1", link: "https://good.com/a" }]) };

    const run = await runPoll({ db, fetchUrl, extract: noExtract });

    expect(run).toMatchObject({ processed: 2, succeeded: 1, itemsInserted: 1 });
    expect(run.failed).toHaveLength(1);
    expect(run.failed[0]).toMatchObject({ sourceId: "src-bad", url: "https://bad.com/feed" });
    expect(run.failed[0].error).toBeTruthy();
    expect(inserted).toHaveLength(1);
  });

  it("auto-pauses a source on its 5th consecutive failure (§10.4)", async () => {
    const source = makeSource({ consecutive_failures: 4 });
    const { db, sourceUpdates } = makeDb([source]);
    const fetchUrl = async (): Promise<GuardedFetchResult> => ({
      ok: false,
      code: "timeout",
      message: "took too long",
    });

    await runPoll({ db, fetchUrl, extract: noExtract });

    expect(sourceUpdates).toContainEqual({
      id: "src-1",
      patch: { consecutive_failures: 5, is_active: false },
    });
  });

  it("keeps counting failures without pausing before the 5th", async () => {
    const { db, sourceUpdates } = makeDb([makeSource({ consecutive_failures: 1 })]);
    await runPoll({
      db,
      fetchUrl: async () => ({ ok: false, code: "unreachable", message: "nope" }),
      extract: noExtract,
    });
    expect(sourceUpdates).toContainEqual({ id: "src-1", patch: { consecutive_failures: 2 } });
  });

  it("resets the failure counter after a successful poll", async () => {
    const { db, sourceUpdates } = makeDb([makeSource({ consecutive_failures: 3 })]);
    await runPoll({ db, fetchUrl: feedOk(rssFeed([])), extract: noExtract });
    const patch = sourceUpdates.find((u) => u.patch.consecutive_failures === 0);
    expect(patch).toBeTruthy();
    expect(patch?.patch.last_polled_at).toBeTruthy();
  });

  it("stores extracted article text, falling back to the feed description", async () => {
    const xml = rssFeed([
      { guid: "g1", link: "https://ex.com/extractable", description: "Desc one" },
      { guid: "g2", link: "https://ex.com/unextractable", description: "Desc two" },
    ]);
    const { db, inserted } = makeDb([makeSource()]);
    const extract = async (url: string) =>
      url.includes("extractable") && !url.includes("unextractable")
        ? "Full readable article text."
        : null;

    await runPoll({ db, fetchUrl: feedOk(xml), extract });

    expect(inserted.find((r) => r.guid === "g1")?.content).toBe(
      "Full readable article text."
    );
    expect(inserted.find((r) => r.guid === "g2")?.content).toBe("Desc two");
  });

  it("caps items per source per run", async () => {
    const many = Array.from({ length: MAX_ITEMS_PER_SOURCE + 5 }, (_, i) => ({
      guid: `g${i}`,
      link: `https://ex.com/${i}`,
    }));
    const { db } = makeDb([makeSource()]);

    const run = await runPoll({ db, fetchUrl: feedOk(rssFeed(many)), extract: noExtract });

    expect(run.itemsInserted).toBe(MAX_ITEMS_PER_SOURCE);
  });
});
