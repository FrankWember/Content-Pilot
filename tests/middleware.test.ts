import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";

/**
 * Regression: the session middleware must NEVER redirect API routes to the
 * login page — /api/cron/* is invoked by Vercel Cron with a Bearer header and
 * no cookies, and user-facing /api/* callers expect §6.1 JSON 401s. Found
 * live: cron GETs came back 307 → /login before this test existed.
 */

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
  })),
}));

const req = (path: string) =>
  new NextRequest(`http://localhost:3000${path}`);

describe("updateSession routing (unauthenticated)", () => {
  it.each(["/api/cron/poll", "/api/cron/generate", "/api/sources", "/api/drafts/x"])(
    "passes %s through untouched",
    async (path) => {
      const res = await updateSession(req(path));
      expect(res.status).toBe(200); // NextResponse.next(), not a redirect
      expect(res.headers.get("location")).toBeNull();
    }
  );

  it.each(["/drafts", "/sources", "/onboarding", "/settings"])(
    "redirects %s to /login",
    async (path) => {
      const res = await updateSession(req(path));
      expect(res.status).toBeGreaterThanOrEqual(300);
      expect(res.status).toBeLessThan(400);
      expect(res.headers.get("location")).toContain("/login");
    }
  );

  it.each(["/login", "/", "/auth/callback"])(
    "leaves public route %s alone",
    async (path) => {
      const res = await updateSession(req(path));
      expect(res.headers.get("location")).toBeNull();
    }
  );
});
