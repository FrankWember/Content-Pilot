import path from "node:path";
import { defineConfig } from "vitest/config";
import { config as loadEnv } from "dotenv";

// Tests read Supabase connection details from .env.local, then .env (first
// value wins, so local overrides still apply). The RLS suite needs a real
// Supabase — local via `supabase start`, or the linked hosted project.
loadEnv({ path: ".env.local" });
loadEnv({ path: ".env.test.local" });
loadEnv({ path: ".env" });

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
