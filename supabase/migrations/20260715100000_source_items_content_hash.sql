-- MVP-5: second dedupe key for guid-churning feeds (plan.md §4).
-- content_hash = sha256(url \n title \n feed content), computed in
-- /lib/ingest/content-hash.ts. Nullable: rows ingested before this migration
-- have no hash; the partial unique index only constrains hashed rows.
alter table public.source_items
  add column content_hash text;

create unique index source_items_source_id_content_hash_idx
  on public.source_items (source_id, content_hash)
  where content_hash is not null;
