import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Test helpers for the RLS suite. These construct raw supabase-js clients
 * directly (NOT via /lib/supabase, which depends on Next request context).
 */

export function env() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return { url, anonKey, serviceKey };
}

/** True only when a local Supabase is configured; otherwise the suite skips. */
export function hasSupabase() {
  const { url, anonKey, serviceKey } = env();
  return Boolean(url && anonKey && serviceKey);
}

export function adminClient(): SupabaseClient {
  const { url, serviceKey } = env();
  return createClient(url!, serviceKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Creates a confirmed user and returns an authenticated (RLS-scoped) client. */
export async function createUserClient(
  admin: SupabaseClient,
  seed: string
): Promise<{ userId: string; client: SupabaseClient }> {
  const email = `rls-${seed}-${Date.now()}-${Math.floor(
    Math.random() * 1e6
  )}@example.test`;
  const password = "test-password-123!";

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createErr || !created.user) {
    throw new Error(`createUser failed: ${createErr?.message}`);
  }

  const { url, anonKey } = env();
  const client = createClient(url!, anonKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInErr) throw new Error(`signIn failed: ${signInErr.message}`);

  return { userId: created.user.id, client };
}

export type SeededIds = {
  voiceProfileId: string;
  sourceId: string;
  sourceItemId: string;
  draftId: string;
  generationLogId: string;
};

/** Seeds one row in every table for `userId` using the service-role client. */
export async function seedUserData(
  admin: SupabaseClient,
  userId: string
): Promise<SeededIds> {
  const voiceProfile = await insert(admin, "voice_profiles", {
    user_id: userId,
    profile: { brandName: "Acme", tone: [], bannedTopics: [] },
    goal: "engagement",
  });

  const source = await insert(admin, "sources", {
    user_id: userId,
    url: `https://feeds.example.com/${userId}.xml`,
    title: "Example Feed",
  });

  const sourceItem = await insert(admin, "source_items", {
    user_id: userId,
    source_id: source.id,
    guid: `guid-${userId}`,
    url: `https://example.com/article-${userId}`,
    title: "Example Article",
  });

  const draft = await insert(admin, "drafts", {
    user_id: userId,
    source_item_id: sourceItem.id,
    goal: "engagement",
    body: "A draft body owned by this user.",
  });

  const generationLog = await insert(admin, "generation_log", {
    user_id: userId,
    kind: "generation",
    template_id: "generate-linkedin",
    template_version: "v1",
    tokens_in: 100,
    tokens_out: 200,
  });

  return {
    voiceProfileId: voiceProfile.id,
    sourceId: source.id,
    sourceItemId: sourceItem.id,
    draftId: draft.id,
    generationLogId: generationLog.id,
  };
}

async function insert(
  admin: SupabaseClient,
  table: string,
  row: Record<string, unknown>
): Promise<{ id: string }> {
  const { data, error } = await admin
    .from(table)
    .insert(row)
    .select("id")
    .single();
  if (error) throw new Error(`seed ${table} failed: ${error.message}`);
  return data as { id: string };
}

/** Deletes both test users (cascades their rows). Safe to call in teardown. */
export async function deleteUsers(admin: SupabaseClient, userIds: string[]) {
  for (const id of userIds) {
    await admin.auth.admin.deleteUser(id).catch(() => {});
  }
}
