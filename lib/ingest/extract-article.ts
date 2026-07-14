import { Readability } from "@mozilla/readability";
import { JSDOM, VirtualConsole } from "jsdom";

import { guardedFetch } from "@/lib/ingest/fetch-url";

/**
 * Article text extraction (MVP-6): readable body text via Readability.
 * Returns null on ANY failure — callers fall back to the feed description,
 * extraction must never crash a poll run.
 */

// Below this, Readability usually grabbed nav/boilerplate, not an article.
const MIN_ARTICLE_CHARS = 200;

export function extractArticle(html: string, url: string): string | null {
  try {
    // VirtualConsole swallows jsdom's CSS-parse noise from real-world pages.
    const virtualConsole = new VirtualConsole();
    const dom = new JSDOM(html, { url, virtualConsole });
    const article = new Readability(dom.window.document).parse();
    const text = article?.textContent?.replace(/[ \t]*\n[ \t]*/g, "\n").trim();
    if (!text || text.length < MIN_ARTICLE_CHARS) return null;
    return text;
  } catch {
    return null;
  }
}

/** Guarded fetch (§4.6) + extraction; null means "use the feed description". */
export async function fetchAndExtract(url: string): Promise<string | null> {
  const fetched = await guardedFetch(url);
  if (!fetched.ok) return null;
  return extractArticle(fetched.body, url);
}
