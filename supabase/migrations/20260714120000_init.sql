-- ContentPilot MVP — initial schema (MVP-1)
--
-- Five tables, each with: uuid pk, created_at, a user_id owner column, an index
-- on its main foreign key, and RLS policies in THIS SAME migration (CLAUDE.md
-- §4.1 / §5.2). user_id is denormalized onto every table so RLS is a direct
-- `auth.uid() = user_id` check with no subquery joins (see DECISIONS.log.md).

-- ============================================================ voice_profiles
-- One brand-voice profile per user (onboarding + settings). `profile` jsonb is
-- validated by VoiceProfileSchema in /lib/types.
create table public.voice_profiles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  profile    jsonb not null default '{}'::jsonb,
  goal       text not null default 'engagement'
             check (goal in ('engagement', 'conversion', 'thought-leadership')),
  created_at timestamptz not null default now(),
  unique (user_id)
);
create index voice_profiles_user_id_idx on public.voice_profiles (user_id);

alter table public.voice_profiles enable row level security;

create policy "voice_profiles_select_own" on public.voice_profiles
  for select to authenticated using (auth.uid() = user_id);
create policy "voice_profiles_insert_own" on public.voice_profiles
  for insert to authenticated with check (auth.uid() = user_id);
create policy "voice_profiles_update_own" on public.voice_profiles
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "voice_profiles_delete_own" on public.voice_profiles
  for delete to authenticated using (auth.uid() = user_id);

-- ==================================================================== sources
-- RSS feeds the user follows. is_active / consecutive_failures back the
-- auto-pause behaviour in CLAUDE.md §10.4.
create table public.sources (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  url                  text not null,
  title                text,
  is_active            boolean not null default true,
  consecutive_failures integer not null default 0,
  last_polled_at       timestamptz,
  created_at           timestamptz not null default now(),
  unique (user_id, url)
);
create index sources_user_id_idx on public.sources (user_id);

alter table public.sources enable row level security;

create policy "sources_select_own" on public.sources
  for select to authenticated using (auth.uid() = user_id);
create policy "sources_insert_own" on public.sources
  for insert to authenticated with check (auth.uid() = user_id);
create policy "sources_update_own" on public.sources
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "sources_delete_own" on public.sources
  for delete to authenticated using (auth.uid() = user_id);

-- =============================================================== source_items
-- Articles fetched from a feed. unique(source_id, guid) is the dedupe key
-- (CLAUDE.md §8.1). content/summary/tags fill in as the pipeline runs.
create table public.source_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  source_id    uuid not null references public.sources (id) on delete cascade,
  guid         text not null,
  url          text not null,
  title        text not null,
  content      text,
  summary      text,
  tags         text[] not null default '{}',
  status       text not null default 'new'
               check (status in ('new', 'summarized', 'skipped', 'used')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (source_id, guid)
);
create index source_items_source_id_idx on public.source_items (source_id);
create index source_items_user_id_idx on public.source_items (user_id);

alter table public.source_items enable row level security;

create policy "source_items_select_own" on public.source_items
  for select to authenticated using (auth.uid() = user_id);
create policy "source_items_insert_own" on public.source_items
  for insert to authenticated with check (auth.uid() = user_id);
create policy "source_items_update_own" on public.source_items
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "source_items_delete_own" on public.source_items
  for delete to authenticated using (auth.uid() = user_id);

-- ==================================================================== drafts
-- Generated LinkedIn drafts (the product). history jsonb keeps regeneration
-- turns (DraftHistorySchema). flagged/flag_reason back the overlap check (§8.5).
create table public.drafts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  source_item_id uuid references public.source_items (id) on delete set null,
  goal           text not null
                 check (goal in ('engagement', 'conversion', 'thought-leadership')),
  body           text not null,
  status         text not null default 'pending'
                 check (status in ('pending', 'approved', 'rejected', 'copied')),
  flagged        boolean not null default false,
  flag_reason    text,
  history        jsonb not null default '[]'::jsonb,
  created_at     timestamptz not null default now()
);
create index drafts_user_id_idx on public.drafts (user_id);
create index drafts_source_item_id_idx on public.drafts (source_item_id);

alter table public.drafts enable row level security;

create policy "drafts_select_own" on public.drafts
  for select to authenticated using (auth.uid() = user_id);
create policy "drafts_insert_own" on public.drafts
  for insert to authenticated with check (auth.uid() = user_id);
create policy "drafts_update_own" on public.drafts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "drafts_delete_own" on public.drafts
  for delete to authenticated using (auth.uid() = user_id);

-- ============================================================ generation_log
-- Token accounting for every LLM call (CLAUDE.md §8.6). Written by user-facing
-- routes (user client) and by cron (service-role, which bypasses RLS). `kind`
-- drives per-user daily caps.
create table public.generation_log (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  kind             text not null
                   check (kind in ('summary', 'generation', 'regeneration')),
  template_id      text not null,
  template_version text not null,
  tokens_in        integer not null default 0,
  tokens_out       integer not null default 0,
  source_item_id   uuid references public.source_items (id) on delete set null,
  draft_id         uuid references public.drafts (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index generation_log_user_id_idx on public.generation_log (user_id);
create index generation_log_user_created_idx on public.generation_log (user_id, created_at);

alter table public.generation_log enable row level security;

create policy "generation_log_select_own" on public.generation_log
  for select to authenticated using (auth.uid() = user_id);
create policy "generation_log_insert_own" on public.generation_log
  for insert to authenticated with check (auth.uid() = user_id);
create policy "generation_log_update_own" on public.generation_log
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "generation_log_delete_own" on public.generation_log
  for delete to authenticated using (auth.uid() = user_id);
