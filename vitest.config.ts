import path from "node:path";
import { defineConfig } from "vitest/config";
import { config as loadEnv } from "dotenv";

// Tests read Supabase connection details from .env.local (falling back to the
// shell environment). RLS tests need a running local Supabase — see tests/README.md.
loadEnv({ path: ".env.local" });
loadEnv({ path: ".env.test.local" });

export default defineConfig({
  resolve: {
    // Mirror tsconfig's "@/*" so tests import app code the same way it does.
    alias: { "@": path.resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
