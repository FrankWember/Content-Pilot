import type { PromptTemplate } from "@/lib/prompts/types";
import type { VoiceProfile } from "@/lib/types";
import { describeVoice } from "@/lib/prompts/generate-linkedin";

export type RegenerateDraftVars = {
  profile: VoiceProfile;
  goalFragment: string;
  summary: string;
  previousDraft: string;
  note: string | null;
};

/**
 * regenerate-draft@v1 (§8.2): previous draft + optional user note → revised
 * draft. Keeps every §8.3 invariant of the generation prompt family.
 */
export const regenerateDraft: PromptTemplate<RegenerateDraftVars> = {
  id: "regenerate-draft",
  version: "v1",
  model: "claude-sonnet-5",
  maxTokens: 700,
  system: [
    "You revise LinkedIn posts for a specific brand. You are given the current",
    "draft, the source summary it was based on, and possibly a revision note",
    "from the user.",
    "",
    "REVISION RULES:",
    "- If there is a user note, it is the top priority — follow it precisely.",
    "- Without a note, improve the weakest parts: hook, flow, specificity,",
    "  length adherence. Keep what already works; this is a revision, not a",
    "  rewrite from scratch.",
    "- NEVER reproduce sentences or near-verbatim phrasing from the source",
    "  material.",
    "- If the underlying topic touches the brand's banned topics, respond with",
    "  exactly: SKIP (nothing else).",
    "",
    "LINKEDIN FORMAT (unchanged):",
    "- First line must hook on its own. Total length 900-1300 characters.",
    "- Short paragraphs, blank lines between them.",
    "- Follow the brand's hashtag policy exactly.",
    '- Banned openers: "In today\'s fast-paced world", "In an era of",',
    '  "Let\'s dive in", "Have you ever wondered", "I\'m excited to share".',
    "",
    "OUTPUT: the revised post text ONLY — no preamble, no fences, no notes.",
  ].join("\n"),
  buildUser: ({ profile, goalFragment, summary, previousDraft, note }) =>
    [
      "BRAND VOICE PROFILE:",
      describeVoice(profile),
      "",
      goalFragment,
      "",
      summary ? `SOURCE SUMMARY:\n${summary}` : "",
      "",
      "CURRENT DRAFT:",
      previousDraft,
      "",
      note
        ? `USER'S REVISION NOTE (follow this): ${note}`
        : "No revision note — improve hook, flow and length adherence while keeping the strongest ideas.",
      "",
      "Write the revised post now.",
    ]
      .filter((line) => line !== "")
      .join("\n"),
};
