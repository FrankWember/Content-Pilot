import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/cron/poll/route";
import { runPoll } from "@/lib/ingest/poll";
import { runSummarize } from "@/lib/llm/summarize";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})) }));
vi.mock("@/lib/ingest/poll", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  runPoll: vi.fn(),
}));
vi.mock("@/lib/llm/summarize", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  runSummarize: vi.fn(),
}));

const SECRET = "test-cron-secret";
let savedSecret: string | undefined;

beforeEach(() => {
  savedSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = SECRET;
  vi.mocked(runPoll).mockResolvedValue({
    processed: 1,
    succeeded: 1,
    failed: [],
    itemsInserted: 2,
  });
  vi.mocked(runSummarize).mockResolvedValue({
    processed: 2,
    succeeded: 2,
    failed: [],
    fellBack: 0,
    skippedForCaps: 0,
  });
});

afterEach(() => {
  process.env.CRON_SECRET = savedSecret;
  vi.clearAllMocks();
});

function request(auth?: string) {
  return new Request("http://localhost/api/cron/poll", {
    headers: auth ? { authorization: auth } : {},
  });
}

describe("GET /api/cron/poll auth (§4.3)", () => {
  it("401s without an Authorization header", async () => {
    const res = await GET(request());
    expect(res.status).toBe(401);
    expect(runPoll).not.toHaveBeenCalled();
  });

  it("401s with the wrong bearer", async () => {
    const res = await GET(request("Bearer wrong"));
    expect(res.status).toBe(401);
    expect(runPoll).not.toHaveBeenCalled();
  });

  it("401s when CRON_SECRET is unset — no exceptions during development", async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(request("Bearer undefined"));
    expect(res.status).toBe(401);
  });

  it("runs poll then summarize and returns both §6.4 summaries", async () => {
    const res = await GET(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.poll).toMatchObject({ processed: 1, succeeded: 1, failed: [] });
    expect(body.data.summarize).toMatchObject({ processed: 2, succeeded: 2 });
  });

  it("500s with a logged error if the run itself crashes", async () => {
    vi.mocked(runPoll).mockRejectedValue(new Error("db exploded"));
    const res = await GET(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("internal");
  });
});
