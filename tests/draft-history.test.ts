import { describe, expect, it } from "vitest";

import { pushRevision, revertLast } from "@/lib/drafts/history";
import type { DraftHistory } from "@/lib/types";

const T1 = "2026-07-15T10:00:00.000Z";
const T2 = "2026-07-15T11:00:00.000Z";
const T3 = "2026-07-15T12:00:00.000Z";

describe("draft history (MVP-11)", () => {
  it("pushRevision appends oldest-first without mutating", () => {
    const history: DraftHistory = [{ body: "v1", note: null, at: T1 }];
    const next = pushRevision(history, { body: "v2", note: "tighter", at: T2 });

    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ body: "v2", note: "tighter" });
    expect(history).toHaveLength(1);
  });

  it("revertLast returns null with no history", () => {
    expect(revertLast([], "current", T2)).toBeNull();
  });

  it("revertLast swaps the current body with the newest revision", () => {
    const history: DraftHistory = [{ body: "old", note: "note", at: T1 }];
    const reverted = revertLast(history, "current", T2);

    expect(reverted?.body).toBe("old");
    expect(reverted?.history).toHaveLength(1);
    expect(reverted?.history[0]).toMatchObject({ body: "current" });
  });

  it("reverting twice round-trips to the original state", () => {
    const history: DraftHistory = [{ body: "old", note: null, at: T1 }];
    const once = revertLast(history, "current", T2);
    const twice = revertLast(once!.history, once!.body, T3);

    expect(twice?.body).toBe("current");
    expect(twice?.history[0]?.body).toBe("old");
  });

  it("revert keeps history length constant — no unbounded growth", () => {
    let history: DraftHistory = [
      { body: "v1", note: null, at: T1 },
      { body: "v2", note: null, at: T2 },
    ];
    let body = "v3";
    for (let i = 0; i < 10; i++) {
      const result = revertLast(history, body, T3);
      history = result!.history;
      body = result!.body;
    }
    expect(history).toHaveLength(2);
  });
});
