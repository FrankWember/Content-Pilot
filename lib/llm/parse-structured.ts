import type { z } from "zod";

import {
  runTemplate,
  type RunTemplateArgs,
  type RunTemplateResult,
} from "@/lib/llm/client";
import { log } from "@/lib/log";

/**
 * Structured-output handling (CLAUDE.md §8.4): strip accidental fences, parse,
 * zod-validate, retry ONCE with the error appended, then report failure so the
 * caller can fall back gracefully. A parse failure must never crash a cron run.
 */

/** Strip ```json … ``` / ``` … ``` wrappers models sometimes add anyway. */
export function stripFences(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/);
  return (fence ? fence[1] : trimmed).trim();
}

export function parseWithSchema<T>(
  raw: string,
  schema: z.ZodType<T>
): { ok: true; data: T } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFences(raw));
  } catch (err) {
    return {
      ok: false,
      error: `not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    return {
      ok: false,
      error: `schema mismatch at ${issue?.path.join(".") || "(root)"}: ${issue?.message}`,
    };
  }
  return { ok: true, data: result.data };
}

export type RunStructuredResult<T> =
  | ({ ok: true; data: T } & Pick<RunTemplateResult, "tokensIn" | "tokensOut" | "logId">)
  | { ok: false };

type Runner = typeof runTemplate;

/** runTemplate + parse, with the single §8.4 retry. */
export async function runStructured<Vars, T>(
  args: RunTemplateArgs<Vars> & { schema: z.ZodType<T> },
  runner: Runner = runTemplate
): Promise<RunStructuredResult<T>> {
  const { schema, ...templateArgs } = args;

  const first = await runner(templateArgs);
  const attempt1 = parseWithSchema(first.text, schema);
  if (attempt1.ok) {
    return { ok: true, data: attempt1.data, tokensIn: first.tokensIn, tokensOut: first.tokensOut, logId: first.logId };
  }

  const second = await runner({
    ...templateArgs,
    previousAttempt: {
      raw: first.text,
      feedback:
        `Your previous response was rejected (${attempt1.error}). ` +
        "Respond again with ONLY raw JSON in the required shape — no fences, no commentary.",
    },
  });
  const attempt2 = parseWithSchema(second.text, schema);
  if (attempt2.ok) {
    return { ok: true, data: attempt2.data, tokensIn: second.tokensIn, tokensOut: second.tokensOut, logId: second.logId };
  }

  log.warn({
    scope: "llm.parse",
    userId: templateArgs.userId,
    entityId: templateArgs.sourceItemId ?? undefined,
    message: `${templateArgs.template.id}@${templateArgs.template.version} failed parsing twice: ${attempt2.error}`,
  });
  return { ok: false };
}
