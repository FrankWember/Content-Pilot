import { defineConfig } from "vitest/config";
import { config as loadEnv } from "dotenv";

// Tests read Supabase connection details from .env.local (falling back to the
// shell environment). RLS tests need a running local Supabase — see tests/README.md.
loadEnv({ path: ".env.local" });
loadEnv({ path: ".env.test.local" });

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
