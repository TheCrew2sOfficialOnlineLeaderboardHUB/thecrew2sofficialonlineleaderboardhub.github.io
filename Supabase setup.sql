-- Leaderboard HUB accounts: paste all of this into Supabase -> SQL Editor -> New query, then Run.
-- Safe to run again: it only creates what's missing.

-- One row per signed-in player: Discord name and avatar (refreshed at each sign-in) and their settings.
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  discord_name   text,
  discord_handle text,
  avatar_url     text,
  settings       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Let signed-in players reach the table through the Data API (needed when "Grant API access to
-- new tables automatically" was left off when the project was created). Signed-out visitors get nothing.
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
revoke all on public.profiles from anon;

-- Row Level Security: each player can only see and change their own row. Nobody else can read it.
alter table public.profiles enable row level security;

drop policy if exists "read own profile"   on public.profiles;
drop policy if exists "create own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "read own profile"   on public.profiles for select using (auth.uid() = id);
create policy "create own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Keep settings small (stops anyone stuffing the database through their own row)
alter table public.profiles drop constraint if exists settings_small;
alter table public.profiles add constraint settings_small check (pg_column_size(settings) < 2000);

-- "Delete my account": removes the login itself; the profile row goes with it (on delete cascade).
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
