import { describe, expect, it, vi } from "vitest";

import { generateDraft } from "@/lib/generation/generate-draft";
import { runGenerate, DAILY_DRAFT_TARGET } from "@/lib/generation/generate-run";
import type { SourceItemRow, VoiceProfile } from "@/lib/types";

/**
 * MVP-9 tests: SKIP handling, item lifecycle (used/skipped), the 3/day
 * target, cap enforcement before spending tokens, and per-user isolation.
 * LLM + DB fully faked.
 */

const PROFILE: VoiceProfile = {
  brandName: "Acme",
  description: "We do analytics.",
  tone: ["direct"],
  audience: "ops leads",
  bannedTopics: ["politics"],
  hashtagPolicy: { count: 3, placement: "end" },
};

function makeItem(overrides: Partial<SourceItemRow> = {}): SourceItemRow {
  return {
    id: "item-1",
    user_id: "user-1",
    source_id: "src-1",
    guid: "g1",
    url: "https://ex.com/a",
    title: "An article",
    content: "text",
    summary: "Two sentences.",
    tags: ["a", "b", "c"],
    status: "summarized",
    published_at: null,
    created_at: "2026-07-15T00:00:00Z",
    ...overrides,
  };
}

/** Fake for generateDraft: records item updates, draft inserts, log links. */
function makeDraftDb() {
  const itemUpdates: { id: string; patch: Record<string, unknown> }[] = [];
  const drafts: Record<string, unknown>[] = [];
  const logUpdates: { id: string; patch: Record<string, unknown> }[] = [];
  const db = {
    from(table: string) {
      if (table === "source_items") {
        return {
          update: (patch: Record<string, unknown>) => ({
            eq: async (_c: string, id: string) => {
              itemUpdates.push({ id, patch });
              return { error: null };
            },
          }),
        };
      }
      if (table === "drafts") {
        return {
          insert: (row: Record<string, unknown>) => ({
            select: () => ({
              single: async () => {
                const draft = {
                  id: `draft-${drafts.length + 1}`,
                  flagged: false,
                  flag_reason: null,
                  created_at: "2026-07-15T01:00:00Z",
                  ...row,
                };
                drafts.push(draft);
                return { data: draft, error: null };
              },
            }),
          }),
        };
      }
      if (table === "generation_log") {
        return {
          update: (patch: Record<string, unknown>) => ({
            eq: async (_c: string, id: string) => {
              logUpdates.push({ id, patch });
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { db: db as never, itemUpdates, drafts, logUpdates };
}

const llm = (text: string) =>
  vi.fn(async () => ({ text, tokensIn: 100, tokensOut: 200, logId: "log-1" }));

describe("generateDraft", () => {
  it("inserts a pending draft, marks the item used, links the token log", async () => {
    const { db, itemUpdates, drafts, logUpdates } = makeDraftDb();
    const result = await generateDraft({
      db,
      userId: "user-1",
      item: makeItem(),
      profile: PROFILE,
      goal: "engagement",
      runTemplateFn: llm("A strong hook.\n\nBody of the post."),
    });

    expect(result.outcome).toBe("drafted");
    expect(drafts[0]).toMatchObject({
      user_id: "user-1",
      source_item_id: "item-1",
      goal: "engagement",
      status: "pending",
      body: "A strong hook.\n\nBody of the post.",
      history: [],
    });
    expect(itemUpdates).toContainEqual({ id: "item-1", patch: { status: "used" } });
    expect(logUpdates).toContainEqual({ id: "log-1", patch: { draft_id: "draft-1" } });
  });

  it("marks the item skipped on the literal SKIP token and inserts nothing", async () => {
    const { db, itemUpdates, drafts } = makeDraftDb();
    const result = await generateDraft({
      db,
      userId: "user-1",
      item: makeItem(),
      profile: PROFILE,
      goal: "engagement",
      runTemplateFn: llm("SKIP"),
    });

    expect(result.outcome).toBe("skipped");
    expect(drafts).toHaveLength(0);
    expect(itemUpdates).toContainEqual({ id: "item-1", patch: { status: "skipped" } });
  });

  it("flags a draft that copies 12+ consecutive words from the source (§8.5)", async () => {
    const stolen =
      "the quarterly numbers show a clear shift toward retention over acquisition spending this year";
    const { db, drafts } = makeDraftDb();
    const result = await generateDraft({
      db,
      userId: "user-1",
      item: makeItem({ content: `Long article intro. ${stolen} And a long article outro.` }),
      profile: PROFILE,
      goal: "engagement",
      runTemplateFn: llm(`My hot take: ${stolen}. What do you think?`),
    });

    expect(result.outcome).toBe("drafted");
    expect(drafts[0]).toMatchObject({ flagged: true });
    expect(String(drafts[0].flag_reason)).toContain("consecutive words");
  });

  it("leaves an original draft unflagged", async () => {
    const { db, drafts } = makeDraftDb();
    await generateDraft({
      db,
      userId: "user-1",
      item: makeItem({
        content:
          "A completely different long body of source text about supply chains and vendor management practices in mid-market retail organizations today.",
      }),
      profile: PROFILE,
      goal: "engagement",
      runTemplateFn: llm(
        "Original perspective here.\n\nNothing borrowed from the article at all, just synthesis and a question for the reader to answer below."
      ),
    });
    expect(drafts[0]).toMatchObject({ flagged: false, flag_reason: null });
  });

  it("does not treat a post that merely mentions SKIP as the token", async () => {
    const { db, drafts } = makeDraftDb();
    const result = await generateDraft({
      db,
      userId: "user-1",
      item: makeItem(),
      profile: PROFILE,
      goal: "engagement",
      runTemplateFn: llm("SKIP the meetings that could be a memo.\n\nMore body."),
    });
    expect(result.outcome).toBe("drafted");
    expect(drafts).toHaveLength(1);
  });
});

/** Fake for runGenerate, keyed per user. */
function makeRunDb(opts: {
  profiles: { user_id: string; profile: unknown; goal: string }[];
  draftsToday?: Record<string, number>;
  capUsed?: Record<string, number>;
  items?: Record<string, SourceItemRow[]>;
}) {
  const { profiles, draftsToday = {}, capUsed = {}, items = {} } = opts;
  const db = {
    from(table: string) {
      if (table === "voice_profiles") {
        return { select: async () => ({ data: profiles, error: null }) };
      }
      if (table === "drafts") {
        return {
          select: () => ({
            eq: (_c: string, userId: string) => ({
              gte: async () => ({ count: draftsToday[userId] ?? 0, error: null }),
            }),
          }),
        };
      }
      if (table === "generation_log") {
        return {
          select: () => ({
            eq: (_c: string, userId: string) => ({
              in: () => ({
                gte: async () => ({ count: capUsed[userId] ?? 0, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "source_items") {
        return {
          select: () => ({
            eq: (_c: string, userId: string) => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({ data: items[userId] ?? [], error: null }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return db as never;
}

const profileRow = (userId: string) => ({
  user_id: userId,
  profile: PROFILE,
  goal: "engagement",
});
const itemsFor = (userId: string, n: number) =>
  Array.from({ length: n }, (_, i) =>
    makeItem({ id: `${userId}-item-${i}`, user_id: userId })
  );

describe("runGenerate", () => {
  it("targets 3 drafts/user/day, less drafts already created today", async () => {
    const generateDraftFn = vi.fn(async () => ({ outcome: "drafted" as const, draft: {} as never }));
    const db = makeRunDb({
      profiles: [profileRow("u1")],
      draftsToday: { u1: 1 },
      items: { u1: itemsFor("u1", 6) },
    });

    const summary = await runGenerate({ db, generateDraftFn });

    expect(generateDraftFn).toHaveBeenCalledTimes(DAILY_DRAFT_TARGET - 1);
    expect(summary).toMatchObject({ succeeded: 1, draftsCreated: 2, failed: [] });
  });

  it("spends nothing for a user at the generation cap (§6.5)", async () => {
    const generateDraftFn = vi.fn(async () => ({ outcome: "drafted" as const, draft: {} as never }));
    const db = makeRunDb({
      profiles: [profileRow("u1")],
      capUsed: { u1: 20 },
      items: { u1: itemsFor("u1", 5) },
    });

    const summary = await runGenerate({ db, generateDraftFn });

    expect(generateDraftFn).not.toHaveBeenCalled();
    expect(summary.draftsCreated).toBe(0);
    expect(summary.succeeded).toBe(1);
  });

  it("keeps drafting past SKIPped items until the quota is met", async () => {
    let call = 0;
    const generateDraftFn = vi.fn(async () =>
      call++ === 0
        ? { outcome: "skipped" as const }
        : { outcome: "drafted" as const, draft: {} as never }
    );
    const db = makeRunDb({
      profiles: [profileRow("u1")],
      items: { u1: itemsFor("u1", 6) },
    });

    const summary = await runGenerate({ db, generateDraftFn });

    expect(summary.draftsCreated).toBe(DAILY_DRAFT_TARGET);
    expect(summary.itemsSkipped).toBe(1);
    expect(generateDraftFn).toHaveBeenCalledTimes(DAILY_DRAFT_TARGET + 1);
  });

  it("isolates one user's failure from the rest of the run", async () => {
    const generateDraftFn = vi.fn(async ({ userId }: { userId: string }) => {
      if (userId === "u1") throw new Error("model exploded");
      return { outcome: "drafted" as const, draft: {} as never };
    });
    const db = makeRunDb({
      profiles: [profileRow("u1"), profileRow("u2")],
      items: { u1: itemsFor("u1", 3), u2: itemsFor("u2", 3) },
    });

    const summary = await runGenerate({
      db,
      generateDraftFn: generateDraftFn as never,
    });

    expect(summary.failed).toHaveLength(1);
    expect(summary.failed[0]).toMatchObject({ userId: "u1" });
    expect(summary.succeeded).toBe(1);
    expect(summary.draftsCreated).toBe(DAILY_DRAFT_TARGET);
  });

  it("fails a user whose stored profile no longer validates, without crashing", async () => {
    const generateDraftFn = vi.fn(async () => ({ outcome: "drafted" as const, draft: {} as never }));
    const db = makeRunDb({
      profiles: [
        { user_id: "u1", profile: { nonsense: true }, goal: "engagement" },
        profileRow("u2"),
      ],
      items: { u2: itemsFor("u2", 3) },
    });

    const summary = await runGenerate({ db, generateDraftFn });

    expect(summary.failed[0]?.userId).toBe("u1");
    expect(summary.succeeded).toBe(1);
  });
});
