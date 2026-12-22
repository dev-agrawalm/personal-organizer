-- Quest Scheduler: cloud storage for one person's app data.
-- Paste into Supabase → SQL Editor → Run. Safe to run more than once.

create table if not exists public.app_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null  -- client clock in ms; newest write wins
);

alter table public.app_state enable row level security;

-- Newer Supabase projects don't expose new tables automatically: allow signed-in users only.
revoke all on public.app_state from anon;
grant select, insert, update, delete on public.app_state to authenticated;

drop policy if exists "own row: select" on public.app_state;
drop policy if exists "own row: insert" on public.app_state;
drop policy if exists "own row: update" on public.app_state;
drop policy if exists "own row: delete" on public.app_state;

create policy "own row: select" on public.app_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "own row: insert" on public.app_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own row: update" on public.app_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own row: delete" on public.app_state for delete to authenticated using ((select auth.uid()) = user_id);

-- Live updates between devices.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_state'
  ) then
    alter publication supabase_realtime add table public.app_state;
  end if;
end $$;

-- Never let an older copy overwrite a newer one (e.g. a device that was offline).
create or replace function public.app_state_keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end $$;

drop trigger if exists app_state_keep_newest on public.app_state;
create trigger app_state_keep_newest before update on public.app_state
  for each row execute function public.app_state_keep_newest();
