import type { PromptTemplate } from "@/lib/prompts/types";

export type SummarizeArticleVars = {
  title: string;
  content: string;
};

/** Keep prompt cost bounded on very long articles (~3k tokens of input). */
const MAX_CONTENT_CHARS = 12_000;

/**
 * summarize-article@v1 (§8.2): article text → 2-sentence summary + 3 topic
 * tags, raw JSON only. Parsed via §8.4 (fence-strip, retry once, fallback).
 */
export const summarizeArticle: PromptTemplate<SummarizeArticleVars> = {
  id: "summarize-article",
  version: "v1",
  model: "claude-haiku-4-5-20251001",
  maxTokens: 300,
  system: [
    "You summarize articles for a B2B content-marketing tool. The summary is",
    "later used to write an original LinkedIn post, so capture the article's",
    "core claim and why it matters to a business reader — not just what it",
    "describes.",
    "",
    "Respond with RAW JSON ONLY — no markdown fences, no preamble, no trailing",
    "commentary — exactly this shape:",
    '{"summary": "<exactly two sentences>", "tags": ["<tag>", "<tag>", "<tag>"]}',
    "",
    "Rules:",
    "- summary: exactly 2 sentences, plain language, no hype.",
    "- tags: exactly 3 short lowercase topic tags (1-3 words each).",
  ].join("\n"),
  buildUser: ({ title, content }) =>
    [
      `Article title: ${title}`,
      "",
      "Article text:",
      content.slice(0, MAX_CONTENT_CHARS),
    ].join("\n"),
};
