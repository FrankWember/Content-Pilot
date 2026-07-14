import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  parseWithSchema,
  runStructured,
  stripFences,
} from "@/lib/llm/parse-structured";
import { summarizeArticle } from "@/lib/prompts/summarize-article";

const Schema = z.object({ summary: z.string(), tags: z.array(z.string()) });
const GOOD = `{"summary": "Two sentences.", "tags": ["a", "b", "c"]}`;

type RunnerArgs = { previousAttempt?: { raw: string; feedback: string } };

function makeRunner(outputs: string[]) {
  let call = 0;
  return vi.fn(async (_args: RunnerArgs) => ({
    text: outputs[Math.min(call++, outputs.length - 1)],
    tokensIn: 10,
    tokensOut: 20,
    logId: `log-${call}`,
  }));
}

const baseArgs = {
  db: {} as never,
  template: summarizeArticle,
  vars: { title: "t", content: "c" },
  userId: "user-1",
  kind: "summary" as const,
  schema: Schema,
};

describe("stripFences (§8.4)", () => {
  it.each([
    [GOOD, GOOD],
    ["```json\n" + GOOD + "\n```", GOOD],
    ["```\n" + GOOD + "\n```", GOOD],
    ["  \n```json\n" + GOOD + "\n```  \n", GOOD],
  ])("normalises %s", (input, expected) => {
    expect(stripFences(input)).toBe(expected);
  });
});

describe("parseWithSchema", () => {
  it("parses valid fenced JSON", () => {
    const result = parseWithSchema("```json\n" + GOOD + "\n```", Schema);
    expect(result).toMatchObject({ ok: true, data: { summary: "Two sentences." } });
  });

  it("reports invalid JSON", () => {
    const result = parseWithSchema("Sure! Here's the JSON you asked for", Schema);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("not valid JSON");
  });

  it("reports schema mismatches with the path", () => {
    const result = parseWithSchema(`{"summary": 42, "tags": []}`, Schema);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("summary");
  });
});

describe("runStructured retry-once (§8.4)", () => {
  it("succeeds first try without retrying", async () => {
    const runner = makeRunner([GOOD]);
    const result = await runStructured(baseArgs, runner);
    expect(result.ok).toBe(true);
    expect(runner).toHaveBeenCalledTimes(1);
  });

  it("retries exactly once with the validation error appended", async () => {
    const runner = makeRunner(["not json", GOOD]);
    const result = await runStructured(baseArgs, runner);

    expect(result.ok).toBe(true);
    expect(runner).toHaveBeenCalledTimes(2);
    const retryArgs = runner.mock.calls[1][0];
    expect(retryArgs.previousAttempt?.raw).toBe("not json");
    expect(retryArgs.previousAttempt?.feedback).toContain("not valid JSON");
  });

  it("gives up after the second failure so callers can fall back", async () => {
    const runner = makeRunner(["nope", "still nope"]);
    const result = await runStructured(baseArgs, runner);
    expect(result).toEqual({ ok: false });
    expect(runner).toHaveBeenCalledTimes(2);
  });
});
