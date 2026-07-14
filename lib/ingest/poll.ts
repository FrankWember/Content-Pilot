import Parser from "rss-parser";
import type { SupabaseClient } from "@supabase/supabase-js";

import { contentHash } from "@/lib/ingest/content-hash";
import { fetchAndExtract } from "@/lib/ingest/extract-article";
import { guardedFetch } from "@/lib/ingest/fetch-url";
import { log } from "@/lib/log";
import type { SourceRow } from "@/lib/types";

/**
 * Feed polling core (MVP-5) + article extraction (MVP-6). Pure orchestration
 * with injectable fetch/extract so tests never touch the network. The cron
 * route provides the service-role client (§4.2) and handles auth (§4.3).
 *
 * Failure isolation (§6.4): one bad feed — or one bad item — never aborts the
 * run. Feed-level failures increment consecutive_failures and auto-pause the
 * source at 5 (§10.4).
 */

/** Bound each run: newest N items per source, so first polls stay fast. */
export const MAX_ITEMS_PER_SOURCE = 10;
const AUTO_PAUSE_AFTER = 5;

export type PollRunSummary = {
  processed: number;
  succeeded: number;
  failed: { sourceId: string; url: string; error: string }[];
  itemsInserted: number;
};

export type PollDeps = {
  db: SupabaseClient;
  fetchUrl?: typeof guardedFetch;
  extract?: (url: string) => Promise<string | null>;
};

export async function runPoll({
  db,
  fetchUrl = guardedFetch,
  extract = fetchAndExtract,
}: PollDeps): Promise<PollRunSummary> {
  const summary: PollRunSummary = {
    processed: 0,
    succeeded: 0,
    failed: [],
    itemsInserted: 0,
  };

  const { data: sources, error } = await db
    .from("sources")
    .select("*")
    .eq("is_active", true);
  if (error) throw new Error(`Failed to list active sources: ${error.message}`);

  for (const source of (sources ?? []) as SourceRow[]) {
    summary.processed += 1;
    try {
      const inserted = await pollOneSource({ db, fetchUrl, extract, source });
      summary.itemsInserted += inserted;

      const { error: okError } = await db
        .from("sources")
        .update({
          last_polled_at: new Date().toISOString(),
          consecutive_failures: 0,
        })
        .eq("id", source.id);
      if (okError) throw new Error(okError.message);

      summary.succeeded += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.failed.push({ sourceId: source.id, url: source.url, error: message });

      const failures = (source.consecutive_failures ?? 0) + 1;
      const { error: failError } = await db
        .from("sources")
        .update({
          consecutive_failures: failures,
          ...(failures >= AUTO_PAUSE_AFTER ? { is_active: false } : {}),
        })
        .eq("id", source.id);
      if (failError) {
        log.error({
          scope: "cron.poll",
          entityId: source.id,
          message: "failed to record source failure",
          error: failError,
        });
      }
      log.warn({
        scope: "cron.poll",
        userId: source.user_id,
        entityId: source.id,
        message: `feed failed (${failures} consecutive): ${message}`,
      });
    }
  }

  return summary;
}

async function pollOneSource({
  db,
  fetchUrl,
  extract,
  source,
}: Required<PollDeps> & { source: SourceRow }): Promise<number> {
  const fetched = await fetchUrl(source.url);
  if (!fetched.ok) throw new Error(fetched.message);

  const feed = await new Parser().parseString(fetched.body);
  // rss-parser surfaces Atom entry ids as `id` but doesn't declare it.
  const items = ((feed.items ?? []) as (Parser.Item & { id?: string })[]).slice(
    0,
    MAX_ITEMS_PER_SOURCE
  );

  let inserted = 0;
  for (const item of items) {
    // One bad item must not sink the rest of the feed.
    try {
      const link = item.link?.trim() || null;
      const guid = item.guid?.trim() || item.id?.trim() || link;
      if (!guid) continue; // nothing stable to dedupe on

      const title = item.title?.trim() || "(untitled)";
      const feedContent = (item.contentSnippet ?? item.content ?? "").trim();
      const url = link ?? guid;

      const { data: row, error: insertError } = await db
        .from("source_items")
        .insert({
          user_id: source.user_id,
          source_id: source.id,
          guid,
          url,
          title,
          content: null,
          status: "new",
          published_at: item.isoDate ?? null,
          content_hash: contentHash(url, title, feedContent),
        })
        .select("id")
        .single();
      if (insertError) {
        if (insertError.code === "23505") continue; // duplicate (either key)
        throw new Error(insertError.message);
      }
      inserted += 1;

      // MVP-6: readable article text, feed description as graceful fallback.
      const content = (link ? await extract(link) : null) ?? (feedContent || null);
      if (content) {
        const { error: updateError } = await db
          .from("source_items")
          .update({ content })
          .eq("id", row.id);
        if (updateError) throw new Error(updateError.message);
      }
    } catch (err) {
      log.warn({
        scope: "cron.poll",
        userId: source.user_id,
        entityId: source.id,
        message: `item failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return inserted;
}
