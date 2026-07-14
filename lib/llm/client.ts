import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";

import { log } from "@/lib/log";
import type { PromptTemplate } from "@/lib/prompts/types";
import type { GenerationKind } from "@/lib/types";

/**
 * The ONLY place Anthropic is called (CLAUDE.md §8.1). Takes a versioned
 * template + variables, returns text + token counts, and logs EVERY call to
 * generation_log (§8.6) — cron passes the admin client, user routes pass the
 * user-scoped client so RLS stamps the right owner.
 */

let anthropic: Anthropic | null = null;
function client(): Anthropic {
  if (!anthropic) anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY
  return anthropic;
}

export type RunTemplateArgs<Vars> = {
  db: SupabaseClient;
  template: PromptTemplate<Vars>;
  vars: Vars;
  userId: string;
  kind: GenerationKind;
  sourceItemId?: string | null;
  draftId?: string | null;
  /** §8.4 retry: replay the failed output and ask again with the error. */
  previousAttempt?: { raw: string; feedback: string };
};

export type RunTemplateResult = {
  text: string;
  tokensIn: number;
  tokensOut: number;
  /** generation_log row id, for backfilling draft_id after a draft exists. */
  logId: string | null;
};

export async function runTemplate<Vars>({
  db,
  template,
  vars,
  userId,
  kind,
  sourceItemId = null,
  draftId = null,
  previousAttempt,
}: RunTemplateArgs<Vars>): Promise<RunTemplateResult> {
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: template.buildUser(vars) },
  ];
  if (previousAttempt) {
    messages.push(
      { role: "assistant", content: previousAttempt.raw },
      { role: "user", content: previousAttempt.feedback }
    );
  }

  const response = await client().messages.create({
    model: template.model,
    max_tokens: template.maxTokens,
    system: template.system,
    messages,
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
  const tokensIn = response.usage.input_tokens;
  const tokensOut = response.usage.output_tokens;

  const { data: logRow, error: logError } = await db
    .from("generation_log")
    .insert({
      user_id: userId,
      kind,
      template_id: template.id,
      template_version: template.version,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      source_item_id: sourceItemId,
      draft_id: draftId,
    })
    .select("id")
    .single();
  if (logError) {
    // §8.6 says no call goes unlogged; a logging failure is loud, but it must
    // not throw away tokens we already paid for.
    log.error({
      scope: "llm.client",
      userId,
      message: `generation_log insert failed for ${template.id}@${template.version}`,
      error: logError,
    });
  }

  return { text, tokensIn, tokensOut, logId: logRow?.id ?? null };
}
