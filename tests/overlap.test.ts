import { describe, expect, it } from "vitest";

import {
  findVerbatimOverlap,
  normalizeWords,
  overlapFlag,
} from "@/lib/safety/overlap";

/** n distinct filler words with a prefix so fixtures never collide. */
const words = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(" ");

const SHARED_12 = "the quarterly numbers show a clear shift toward retention over acquisition spending";

describe("normalizeWords", () => {
  it("lowercases, strips punctuation, unifies smart quotes", () => {
    expect(normalizeWords("Don’t Panic — really, DON'T!")).toEqual([
      "don't",
      "panic",
      "really",
      "don't",
    ]);
  });
});

describe("findVerbatimOverlap (§8.5 fixtures)", () => {
  it("flags an exact 12-word shared run", () => {
    const source = `${words("s", 20)} ${SHARED_12} ${words("t", 20)}`;
    const draft = `${words("d", 5)} ${SHARED_12} ${words("e", 8)}`;

    const result = findVerbatimOverlap(draft, source);
    expect(result.flagged).toBe(true);
    if (result.flagged) {
      expect(result.words).toBe(12);
      expect(result.phrase).toBe(SHARED_12);
    }
  });

  it("does not flag an 11-word shared run", () => {
    const shared11 = SHARED_12.split(" ").slice(0, 11).join(" ");
    const source = `${words("s", 20)} ${shared11} ${words("t", 20)}`;
    const draft = `${words("d", 5)} ${shared11} ${words("e", 8)}`;

    expect(findVerbatimOverlap(draft, source)).toEqual({ flagged: false });
  });

  it("flags across case and punctuation differences", () => {
    const source = `${words("s", 15)} ${SHARED_12} ${words("t", 15)}`;
    const draft = `Intro words here. The QUARTERLY numbers show — a clear shift toward retention, over acquisition spending!`;

    expect(findVerbatimOverlap(draft, source).flagged).toBe(true);
  });

  it("does not flag disjoint texts", () => {
    expect(
      findVerbatimOverlap(`${words("a", 40)}`, `${words("b", 40)}`)
    ).toEqual({ flagged: false });
  });

  it("reports the LONGEST shared run, not just the first 12", () => {
    const shared20 = words("shared", 20);
    const source = `${words("s", 10)} ${shared20} ${words("t", 10)}`;
    const draft = `${words("d", 3)} ${shared20} ${words("e", 3)}`;

    const result = findVerbatimOverlap(draft, source);
    expect(result.flagged).toBe(true);
    if (result.flagged) expect(result.words).toBe(20);
  });

  it("never flags when either text is shorter than the window", () => {
    expect(findVerbatimOverlap("too short", SHARED_12)).toEqual({ flagged: false });
    expect(findVerbatimOverlap(SHARED_12, "too short")).toEqual({ flagged: false });
  });
});

describe("overlapFlag", () => {
  it("produces storable column values with the quoted phrase", () => {
    const source = `${words("s", 15)} ${SHARED_12} ${words("t", 15)}`;
    const draft = `${words("d", 5)} ${SHARED_12}`;

    const flag = overlapFlag(draft, source);
    expect(flag.flagged).toBe(true);
    expect(flag.flag_reason).toContain("12 consecutive words");
    expect(flag.flag_reason).toContain("quarterly numbers");
  });

  it("returns null reason when clean", () => {
    expect(overlapFlag(words("a", 30), words("b", 30))).toEqual({
      flagged: false,
      flag_reason: null,
    });
  });
});
