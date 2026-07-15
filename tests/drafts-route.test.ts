import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { PATCH } from "@/app/api/drafts/[id]/route";
import { createServerClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createServerClient: vi.fn() }));

const USER = { id: "00000000-0000-4000-8000-000000000001" };
const DRAFT_ID = "00000000-0000-4000-8000-00000000000d";

function stubSupabase({
  user = USER as typeof USER | null,
  updated = { id: DRAFT_ID, body: "x", status: "pending" } as unknown,
} = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: updated, error: null });
  const client = {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
    from: vi.fn().mockReturnValue({
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({ maybeSingle }),
        }),
      }),
    }),
  };
  (createServerClient as Mock).mockResolvedValue(client);
  return client;
}

function patchRequest(body: unknown) {
  return new Request(`http://localhost/api/drafts/${DRAFT_ID}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const params = { params: { id: DRAFT_ID } };

beforeEach(() => vi.clearAllMocks());

describe("PATCH /api/drafts/[id] (MVP-10)", () => {
  it("404s on a malformed id without touching the DB", async () => {
    stubSupabase();
    const res = await PATCH(patchRequest({ body: "hi" }), { params: { id: "nope" } });
    expect(res.status).toBe(404);
  });

  it("400s when neither body nor status is provided", async () => {
    stubSupabase();
    const res = await PATCH(patchRequest({}), params);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.message).toContain("body or a status");
  });

  it("400s on an invalid status value", async () => {
    stubSupabase();
    const res = await PATCH(patchRequest({ status: "published" }), params);
    expect(res.status).toBe(400);
  });

  it("400s on an empty body edit", async () => {
    stubSupabase();
    const res = await PATCH(patchRequest({ body: "" }), params);
    expect(res.status).toBe(400);
  });

  it("401s when unauthenticated", async () => {
    stubSupabase({ user: null });
    const res = await PATCH(patchRequest({ body: "hi" }), params);
    expect(res.status).toBe(401);
  });

  it("404s when RLS hides the draft (someone else's, or missing)", async () => {
    stubSupabase({ updated: null });
    const res = await PATCH(patchRequest({ body: "hi" }), params);
    expect(res.status).toBe(404);
  });

  it("returns { data } with the updated draft", async () => {
    stubSupabase({ updated: { id: DRAFT_ID, body: "edited", status: "pending" } });
    const res = await PATCH(patchRequest({ body: "edited" }), params);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toMatchObject({ id: DRAFT_ID, body: "edited" });
  });
});
