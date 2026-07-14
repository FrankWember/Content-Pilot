import { describe, expect, it } from "vitest";

import { capMessage, checkCap, utcDayStart } from "@/lib/llm/caps";

function dbWithCount(count: number, capture: { kinds?: string[]; since?: string } = {}) {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          in: (_col: string, kinds: string[]) => {
            capture.kinds = kinds;
            return {
              gte: async (_c: string, since: string) => {
                capture.since = since;
                return { count, error: null };
              },
            };
          },
        }),
      }),
    }),
  } as never;
}

describe("daily caps (§8.6)", () => {
  it("allows a 60th summary but not a 61st", async () => {
    expect((await checkCap(dbWithCount(59), "u", "summary"))).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect((await checkCap(dbWithCount(60), "u", "summary"))).toMatchObject({
      allowed: false,
      remaining: 0,
    });
  });

  it("caps generations at 20", async () => {
    expect((await checkCap(dbWithCount(19), "u", "generation")).allowed).toBe(true);
    expect((await checkCap(dbWithCount(20), "u", "generation")).allowed).toBe(false);
  });

  it("counts regenerations and generations against the same budget", async () => {
    const capture: { kinds?: string[] } = {};
    await checkCap(dbWithCount(0, capture), "u", "regeneration");
    expect(capture.kinds?.sort()).toEqual(["generation", "regeneration"]);

    const capture2: { kinds?: string[] } = {};
    await checkCap(dbWithCount(0, capture2), "u", "generation");
    expect(capture2.kinds?.sort()).toEqual(["generation", "regeneration"]);
  });

  it("only counts calls since UTC midnight", async () => {
    const capture: { since?: string } = {};
    await checkCap(dbWithCount(0, capture), "u", "summary");
    expect(capture.since).toBe(utcDayStart());
    expect(capture.since).toMatch(/T00:00:00\.000Z$/);
  });

  it("has human cap copy", () => {
    expect(capMessage("generation", 20)).toContain("20");
    expect(capMessage("summary", 60)).not.toContain("429");
  });
});
