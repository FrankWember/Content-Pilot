import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { POST } from "@/app/api/sources/route";
import { MAX_SOURCES } from "@/lib/constants";
import { validateFeedUrl } from "@/lib/ingest/validate-feed";
import { createServerClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createServerClient: vi.fn() }));
vi.mock("@/lib/ingest/validate-feed", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  validateFeedUrl: vi.fn(),
}));

const USER = { id: "00000000-0000-4000-8000-000000000001" };

type SupabaseStub = {
  user?: typeof USER | null;
  count?: number;
  insertResult?: { data: unknown; error: { code?: string; message: string } | null };
};

function stubSupabase({
  user = USER,
  count = 0,
  insertResult = { data: { id: "src-1" }, error: null },
}: SupabaseStub = {}) {
  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user } }),
    },
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({ count, error: null }),
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue(insertResult),
        }),
      }),
    }),
  };
  (createServerClient as Mock).mockResolvedValue(client);
  return client;
}

function postRequest(body: unknown) {
  return new Request("http://localhost/api/sources", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  (validateFeedUrl as Mock).mockResolvedValue({ ok: true, title: "Feed" });
});

describe("POST /api/sources", () => {
  it("400s on a non-JSON body", async () => {
    stubSupabase();
    const res = await POST(postRequest("{nope"));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_body");
  });

  it("400s on an invalid URL", async () => {
    stubSupabase();
    const res = await POST(postRequest({ url: "not-a-url" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.message).toBeTruthy();
  });

  it("401s when unauthenticated", async () => {
    stubSupabase({ user: null });
    const res = await POST(postRequest({ url: "https://example.com/feed" }));
    expect(res.status).toBe(401);
  });

  it("429s at the source cap without fetching the feed", async () => {
    stubSupabase({ count: MAX_SOURCES });
    const res = await POST(postRequest({ url: "https://example.com/feed" }));
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error.code).toBe("source_cap");
    expect(validateFeedUrl).not.toHaveBeenCalled();
  });

  it("400s with the validator's human message when validation fails", async () => {
    stubSupabase();
    (validateFeedUrl as Mock).mockResolvedValue({
      ok: false,
      code: "unreachable",
      message: "We couldn't reach that feed — check the URL.",
    });
    const res = await POST(postRequest({ url: "https://example.com/feed" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toEqual({
      code: "unreachable",
      message: "We couldn't reach that feed — check the URL.",
    });
  });

  it("400s on a duplicate feed (unique violation)", async () => {
    stubSupabase({
      insertResult: { data: null, error: { code: "23505", message: "dup" } },
    });
    const res = await POST(postRequest({ url: "https://example.com/feed" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("duplicate");
  });

  it("returns { data } with the inserted source on success", async () => {
    const client = stubSupabase({
      insertResult: {
        data: { id: "src-1", url: "https://example.com/feed", title: "Feed" },
        error: null,
      },
    });
    const res = await POST(postRequest({ url: "https://example.com/feed" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toMatchObject({ id: "src-1", title: "Feed" });
    // The row is stamped with the caller's user_id (RLS with-check relies on it).
    const insertMock = client.from.mock.results[1]?.value.insert as Mock;
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: USER.id })
    );
  });
});
