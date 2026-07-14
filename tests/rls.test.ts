import { beforeAll, afterAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  adminClient,
  createUserClient,
  deleteUsers,
  hasSupabase,
  seedUserData,
  type SeededIds,
} from "./helpers/supabase";

/**
 * RLS isolation suite (CLAUDE.md §9.3 — the most important tests in the repo).
 *
 * For every table we prove that user A can neither read nor mutate user B's
 * rows, and cannot forge a row stamped with B's user_id. A positive control
 * confirms A CAN see its own row (so we know the tables aren't just empty).
 *
 * Requires a running local Supabase (`supabase start`) with the env vars from
 * .env.example set in .env.local. Without them the whole suite skips loudly.
 */
if (!hasSupabase()) {
  // eslint-disable-next-line no-console
  console.warn(
    "[rls.test] Skipping: set NEXT_PUBLIC_SUPABASE_URL, " +
      "NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (run " +
      "`supabase start`) to run the RLS suite."
  );
}

type TableCase = {
  table: string;
  idOf: (ids: SeededIds) => string;
  updatePatch: Record<string, unknown>;
  forgedInsert: (bIds: SeededIds, bUserId: string) => Record<string, unknown>;
};

const CASES: TableCase[] = [
  {
    table: "voice_profiles",
    idOf: (ids) => ids.voiceProfileId,
    updatePatch: { goal: "conversion" },
    forgedInsert: (_b, bUserId) => ({
      user_id: bUserId,
      profile: { brandName: "Forged" },
      goal: "engagement",
    }),
  },
  {
    table: "sources",
    idOf: (ids) => ids.sourceId,
    updatePatch: { title: "HACKED" },
    forgedInsert: (_b, bUserId) => ({
      user_id: bUserId,
      url: "https://forged.example.com/feed.xml",
      title: "Forged",
    }),
  },
  {
    table: "source_items",
    idOf: (ids) => ids.sourceItemId,
    updatePatch: { title: "HACKED" },
    forgedInsert: (bIds, bUserId) => ({
      user_id: bUserId,
      source_id: bIds.sourceId,
      guid: "forged-guid",
      url: "https://forged.example.com/article",
      title: "Forged",
    }),
  },
  {
    table: "drafts",
    idOf: (ids) => ids.draftId,
    updatePatch: { body: "HACKED" },
    forgedInsert: (_b, bUserId) => ({
      user_id: bUserId,
      source_item_id: null,
      goal: "engagement",
      body: "Forged body",
    }),
  },
  {
    table: "generation_log",
    idOf: (ids) => ids.generationLogId,
    updatePatch: { tokens_out: 999 },
    forgedInsert: (_b, bUserId) => ({
      user_id: bUserId,
      kind: "summary",
      template_id: "forged",
      template_version: "v1",
      tokens_in: 0,
      tokens_out: 0,
    }),
  },
];

describe.skipIf(!hasSupabase())("RLS cross-user isolation", () => {
  let admin: SupabaseClient;
  let aClient: SupabaseClient;
  let aUserId: string;
  let bUserId: string;
  let aIds: SeededIds;
  let bIds: SeededIds;

  beforeAll(async () => {
    admin = adminClient();
    const a = await createUserClient(admin, "a");
    const b = await createUserClient(admin, "b");
    aClient = a.client;
    aUserId = a.userId;
    bUserId = b.userId;
    aIds = await seedUserData(admin, aUserId);
    bIds = await seedUserData(admin, bUserId);
  });

  afterAll(async () => {
    if (admin && aUserId && bUserId) {
      await deleteUsers(admin, [aUserId, bUserId]);
    }
  });

  describe.each(CASES)("$table", (c) => {
    it("A cannot SELECT B's row", async () => {
      const bId = c.idOf(bIds);
      const { data, error } = await aClient
        .from(c.table)
        .select("*")
        .eq("id", bId);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });

    it("A CAN SELECT its own row (positive control)", async () => {
      const aId = c.idOf(aIds);
      const { data, error } = await aClient
        .from(c.table)
        .select("id")
        .eq("id", aId);
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    });

    it("A cannot UPDATE B's row", async () => {
      const bId = c.idOf(bIds);
      const { data } = await aClient
        .from(c.table)
        .update(c.updatePatch)
        .eq("id", bId)
        .select("id");
      // RLS makes B's row invisible → zero rows matched, no mutation.
      expect(data ?? []).toEqual([]);

      // Confirm via service role that the row is untouched.
      const { data: after } = await admin
        .from(c.table)
        .select("*")
        .eq("id", bId)
        .single();
      const [[patchKey, patchVal]] = Object.entries(c.updatePatch);
      expect((after as Record<string, unknown>)[patchKey]).not.toEqual(patchVal);
    });

    it("A cannot DELETE B's row", async () => {
      const bId = c.idOf(bIds);
      const { data } = await aClient
        .from(c.table)
        .delete()
        .eq("id", bId)
        .select("id");
      expect(data ?? []).toEqual([]);

      const { data: after } = await admin
        .from(c.table)
        .select("id")
        .eq("id", bId);
      expect(after).toHaveLength(1);
    });

    it("A cannot INSERT a row stamped with B's user_id", async () => {
      const { error } = await aClient
        .from(c.table)
        .insert(c.forgedInsert(bIds, bUserId));
      // with-check rejects the forged owner.
      expect(error).not.toBeNull();
    });
  });
});
