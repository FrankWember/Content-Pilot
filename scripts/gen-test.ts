/**
 * Prompt eyeball tool (CLAUDE.md §8.7).
 *
 * Usage (from MVP-8, once /lib/llm and /lib/prompts exist):
 *   npm run gen-test -- --item <source_item_id> --goal engagement
 *
 * The npm script is wired now (MVP-1) so it exists, but generation itself is
 * out of scope until the LLM stories land. Fail loudly rather than pretend.
 */
console.error(
  "gen-test is not implemented yet — the LLM pipeline arrives in MVP-8. " +
    "This stub exists so `npm run gen-test` is wired per CLAUDE.md §14."
);
process.exit(1);
