-- Tags a user has pinned (long-press) so they always show first in the rating form.
create table if not exists pinned_tags (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('genre', 'moment')),
  tag_id bigint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, tag_id)
);

alter table pinned_tags enable row level security;

drop policy if exists "pinned_tags_select_own" on pinned_tags;
create policy "pinned_tags_select_own" on pinned_tags
  for select using (auth.uid() = user_id);

drop policy if exists "pinned_tags_insert_own" on pinned_tags;
create policy "pinned_tags_insert_own" on pinned_tags
  for insert with check (auth.uid() = user_id);

drop policy if exists "pinned_tags_delete_own" on pinned_tags;
create policy "pinned_tags_delete_own" on pinned_tags
  for delete using (auth.uid() = user_id);
