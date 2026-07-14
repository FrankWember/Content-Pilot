import type { PromptTemplate } from "@/lib/prompts/types";
import type { VoiceProfile } from "@/lib/types";

export type GenerateLinkedInVars = {
  profile: VoiceProfile;
  goalFragment: string;
  summary: string;
  tags: string[];
  articleTitle: string;
  articleUrl: string;
};

/** Serialize the voice profile for the prompt — nothing implicit. */
export function describeVoice(profile: VoiceProfile): string {
  const lines = [
    `Brand: ${profile.brandName}`,
    profile.description && `What they do: ${profile.description}`,
    profile.tone.length > 0 && `Tone: ${profile.tone.join(", ")}`,
    profile.audience && `Audience: ${profile.audience}`,
    `Hashtags: ${
      profile.hashtagPolicy.count === 0
        ? "none"
        : `exactly ${profile.hashtagPolicy.count}, ${
            profile.hashtagPolicy.placement === "end"
              ? "all at the very end"
              : "woven inline"
          }`
    }`,
    profile.bannedTopics.length > 0 &&
      `BANNED TOPICS (never write about these): ${profile.bannedTopics.join(", ")}`,
  ];
  return lines.filter(Boolean).join("\n");
}

/**
 * generate-linkedin@v1 — the product's core prompt. Every invariant here is
 * required by CLAUDE.md §8.3 and must survive into every future version.
 */
export const generateLinkedIn: PromptTemplate<GenerateLinkedInVars> = {
  id: "generate-linkedin",
  version: "v1",
  model: "claude-sonnet-5",
  maxTokens: 700,
  system: [
    "You ghost-write LinkedIn posts for a specific brand, working from a",
    "summary of a source article.",
    "",
    "SYNTHESIS, NOT SUMMARY:",
    "- The post must add the brand's perspective: an implication, a lesson, a",
    "  disagreement — something the article itself does not say.",
    "- NEVER reproduce sentences or near-verbatim phrasing from the source",
    "  material. Write everything in your own words.",
    "",
    "BANNED TOPICS:",
    "- If the source article touches ANY of the brand's banned topics, even",
    "  tangentially, respond with exactly: SKIP",
    "- SKIP must be your entire response: no explanation, no punctuation.",
    "",
    "LINKEDIN FORMAT:",
    "- The FIRST LINE must hook on its own — it's all readers see before",
    '  "...see more". No throat-clearing.',
    "- Total length 900-1300 characters.",
    "- Short paragraphs with blank lines between them; scannable.",
    "- Follow the brand's hashtag policy exactly.",
    "- Banned openers (and anything in their family): \"In today's fast-paced",
    '  world", "In an era of", "Let\'s dive in", "Have you ever wondered",',
    '  "🚀", "I\'m excited to share".',
    "",
    "OUTPUT:",
    "- The post text ONLY. No preamble, no markdown fences, no surrounding",
    "  quotes, no commentary after.",
  ].join("\n"),
  buildUser: ({ profile, goalFragment, summary, tags, articleTitle, articleUrl }) =>
    [
      "BRAND VOICE PROFILE:",
      describeVoice(profile),
      "",
      goalFragment,
      "",
      "SOURCE ARTICLE:",
      `Title: ${articleTitle}`,
      `URL: ${articleUrl}`,
      tags.length > 0 ? `Topics: ${tags.join(", ")}` : "",
      `Summary: ${summary}`,
      "",
      "Write the LinkedIn post now.",
    ]
      .filter((line) => line !== "")
      .join("\n"),
};
