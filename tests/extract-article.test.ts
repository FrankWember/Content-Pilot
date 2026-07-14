import { describe, expect, it } from "vitest";

import { extractArticle } from "@/lib/ingest/extract-article";

const PARAGRAPH =
  "Retail analytics teams spent the last decade building dashboards nobody " +
  "reads, and the pattern is repeating with AI copilots. The difference this " +
  "time is that the cost of a wrong answer is invisible until a quarter closes.";

const ARTICLE_HTML = `<!DOCTYPE html>
<html><head><title>Dashboards Nobody Reads</title></head>
<body>
  <nav><a href="/">Home</a><a href="/about">About</a></nav>
  <article>
    <h1>Dashboards Nobody Reads</h1>
    <p>${PARAGRAPH}</p>
    <p>${PARAGRAPH} Vendors respond by shipping more visualisations, which compounds the problem rather than solving it.</p>
    <p>${PARAGRAPH} The teams that win treat every metric as a decision with an owner attached.</p>
  </article>
  <footer>© 2026</footer>
</body></html>`;

describe("extractArticle (MVP-6)", () => {
  it("extracts readable article text from real-looking HTML", () => {
    const text = extractArticle(ARTICLE_HTML, "https://example.com/post");
    expect(text).toBeTruthy();
    expect(text).toContain("dashboards nobody reads");
    expect(text).not.toContain("<p>");
  });

  it("returns null for content-free pages instead of nav soup", () => {
    expect(
      extractArticle("<html><body><div>hi</div></body></html>", "https://example.com/x")
    ).toBeNull();
  });

  it("returns null for unparseable garbage without throwing", () => {
    expect(extractArticle("%%%not html at all", "https://example.com/x")).toBeNull();
  });
});
