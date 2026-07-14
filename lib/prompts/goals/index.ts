import type { Goal } from "@/lib/types";

export type GoalModule = {
  goal: Goal;
  /** Injected verbatim into generation prompts (§8.2 composable fragments). */
  fragment: string;
};

import { conversion } from "@/lib/prompts/goals/conversion";
import { engagement } from "@/lib/prompts/goals/engagement";
import { thoughtLeadership } from "@/lib/prompts/goals/thought-leadership";

export const GOAL_MODULES: Record<Goal, GoalModule> = {
  engagement,
  conversion,
  "thought-leadership": thoughtLeadership,
};
