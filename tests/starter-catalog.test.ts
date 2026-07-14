import { describe, expect, it } from "vitest";

import { STARTER_CATALOG } from "@/lib/ingest/starter-catalog";

describe("starter catalog (plan.md MVP-2)", () => {
  it("has exactly 5 industries", () => {
    expect(STARTER_CATALOG).toHaveLength(5);
  });

  it("has 3–4 feeds per industry", () => {
    for (const { industry, feeds } of STARTER_CATALOG) {
      expect(feeds.length, industry).toBeGreaterThanOrEqual(3);
      expect(feeds.length, industry).toBeLessThanOrEqual(4);
    }
  });

  it("only lists https URLs that parse", () => {
    for (const { feeds } of STARTER_CATALOG) {
      for (const feed of feeds) {
        expect(feed.title.trim()).not.toBe("");
        expect(new URL(feed.url).protocol).toBe("https:");
      }
    }
  });

  it("has no duplicate URLs across industries", () => {
    const urls = STARTER_CATALOG.flatMap((i) => i.feeds.map((f) => f.url));
    expect(new Set(urls).size).toBe(urls.length);
  });
});
