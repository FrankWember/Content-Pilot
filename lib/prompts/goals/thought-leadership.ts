import type { GoalModule } from "@/lib/prompts/goals/index";

/** Composable goal fragment (§8.2): a defensible position, not a summary. */
export const thoughtLeadership: GoalModule = {
  goal: "thought-leadership",
  fragment: [
    "CONTENT GOAL: Thought leadership.",
    "Build authority by taking a clear, defensible position on where this topic",
    "is heading.",
    "- Lead with the brand's OWN stance; the article is evidence, not the point.",
    "- Say something a cautious competitor wouldn't: a prediction, a tradeoff",
    "  others ignore, or a contrarian read of the news.",
    "- Ground the position in the brand's stated expertise and audience.",
    "- No call to action; the takeaway IS the value. No engagement-bait questions.",
  ].join("\n"),
};
