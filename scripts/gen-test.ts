/**
 * Prompt eyeball tool (CLAUDE.md §8.7):
 *   npm run gen-test -- --item <source_item_id>                 → summarize
 *   npm run gen-test -- --item <source_item_id> --goal <goal>   → LinkedIn draft
 *
 * Prints the EXACT composed prompt (system + user), the raw model output,
 * parsed result, and token counts. Uses the admin client (dev tool, runs
 * outside request context). Tokens are logged to generation_log as always
 * (§8.6); per-user daily caps are NOT enforced here — this is the human's
 * quality-iteration loop, not a user surface.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

import { runTemplate } from "../lib/llm/client";
import { parseWithSchema } from "../lib/llm/parse-structured";
import { generateLinkedIn } from "../lib/prompts/generate-linkedin";
import { GOAL_MODULES } from "../lib/prompts/goals/index";
import { summarizeArticle } from "../lib/prompts/summarize-article";
import { createAdminClient } from "../lib/supabase/admin";
import {
  GoalSchema,
  SummaryResultSchema,
  VoiceProfileSchema,
  type SourceItemRow,
} from "../lib/types";

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function section(title: string, body: string) {
  console.log(`\n━━━ ${title} ${"━".repeat(Math.max(0, 60 - title.length))}\n`);
  console.log(body);
}

async function main() {
  const itemId = argValue("--item");
  const goalArg = argValue("--goal");
  if (!itemId) {
    console.error(
      "Usage: npm run gen-test -- --item <source_item_id> [--goal engagement|conversion|thought-leadership]"
    );
    process.exit(1);
  }

  const db = createAdminClient();
  const { data: item, error } = await db
    .from("source_items")
    .select("*")
    .eq("id", itemId)
    .maybeSingle();
  if (error || !item) {
    console.error(`source_item ${itemId} not found${error ? `: ${error.message}` : ""}`);
    process.exit(1);
  }
  const sourceItem = item as SourceItemRow;

  if (goalArg) {
    const goal = GoalSchema.safeParse(goalArg);
    if (!goal.success) {
      console.error(`--goal must be one of: ${GoalSchema.options.join(", ")}`);
      process.exit(1);
    }

    const { data: profileRow } = await db
      .from("voice_profiles")
      .select("profile")
      .eq("user_id", sourceItem.user_id)
      .maybeSingle();
    const profile = VoiceProfileSchema.safeParse(profileRow?.profile);
    if (!profile.success) {
      console.error(
        `user ${sourceItem.user_id} has no valid voice profile — complete onboarding first.`
      );
      process.exit(1);
    }

    // Deliberately does NOT insert a draft or flip item status — this is the
    // §8.7 eyeball loop, not a generation surface.
    const vars = {
      profile: profile.data,
      goalFragment: GOAL_MODULES[goal.data].fragment,
      summary: sourceItem.summary ?? "",
      tags: sourceItem.tags,
      articleTitle: sourceItem.title,
      articleUrl: sourceItem.url,
    };
    section("SYSTEM PROMPT", generateLinkedIn.system);
    section("USER PROMPT", generateLinkedIn.buildUser(vars));

    const result = await runTemplate({
      db,
      template: generateLinkedIn,
      vars,
      userId: sourceItem.user_id,
      kind: "generation",
      sourceItemId: sourceItem.id,
    });

    section("RAW OUTPUT", result.text);
    section(
      "STATS",
      [
        `chars: ${result.text.trim().length} (target 900-1300)`,
        `skip token: ${result.text.trim() === "SKIP" ? "YES — banned topic" : "no"}`,
        `tokens in: ${result.tokensIn}  out: ${result.tokensOut}`,
        `template ${generateLinkedIn.id}@${generateLinkedIn.version}, model ${generateLinkedIn.model}`,
      ].join("\n")
    );
    return;
  }

  const vars = { title: sourceItem.title, content: sourceItem.content ?? "" };
  section("SYSTEM PROMPT", summarizeArticle.system);
  section("USER PROMPT", summarizeArticle.buildUser(vars));

  const result = await runTemplate({
    db,
    template: summarizeArticle,
    vars,
    userId: sourceItem.user_id,
    kind: "summary",
    sourceItemId: sourceItem.id,
  });

  section("RAW OUTPUT", result.text);
  const parsed = parseWithSchema(result.text, SummaryResultSchema);
  section(
    "PARSED",
    parsed.ok ? JSON.stringify(parsed.data, null, 2) : `PARSE FAILED: ${parsed.error}`
  );
  section(
    "TOKENS",
    `in: ${result.tokensIn}  out: ${result.tokensOut}  (template ${summarizeArticle.id}@${summarizeArticle.version}, model ${summarizeArticle.model})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
