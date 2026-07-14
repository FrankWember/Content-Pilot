/**
 * Prompt templates are product (CLAUDE.md §8.7): versioned files, never inline
 * strings. Changing one means a new @version, keeping the old file, and a
 * DECISIONS.log.md entry.
 */
export type PromptTemplate<Vars> = {
  id: string;
  version: string;
  /** Anthropic model id — summaries ride the cheap tier, generation the good one. */
  model: string;
  /** §8.6: 300 for summaries, 700 for generation. Fix the prompt, not this. */
  maxTokens: number;
  system: string;
  buildUser: (vars: Vars) => string;
};
