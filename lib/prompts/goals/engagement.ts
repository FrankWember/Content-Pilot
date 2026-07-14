import type { GoalModule } from "@/lib/prompts/goals/index";

/** Composable goal fragment (§8.2): spark conversation, not clicks. */
export const engagement: GoalModule = {
  goal: "engagement",
  fragment: [
    "CONTENT GOAL: Engagement.",
    "Optimize for replies and reactions from the reader's own experience.",
    "- Frame the idea as something professionals will recognise from their own work.",
    "- Invite disagreement or war stories; strong takes beat safe summaries.",
    "- End with ONE specific, easy-to-answer question to the reader.",
    "- No links in the body, no 'thoughts?' filler — the question must be concrete.",
  ].join("\n"),
};
