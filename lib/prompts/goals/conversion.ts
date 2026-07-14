import type { GoalModule } from "@/lib/prompts/goals/index";

/** Composable goal fragment (§8.2): nudge toward the brand's offering. */
export const conversion: GoalModule = {
  goal: "conversion",
  fragment: [
    "CONTENT GOAL: Conversion.",
    "Move readers one step closer to working with the brand — without a hard sell.",
    "- Connect the article's insight to a concrete problem the brand solves.",
    "- Demonstrate competence through specificity, not adjectives.",
    "- Close with ONE low-friction call to action (e.g. an invitation to compare",
    "  notes or a pointer to what the brand does), phrased in the brand's voice.",
    "- Never invent case studies, numbers, or client names.",
  ].join("\n"),
};
