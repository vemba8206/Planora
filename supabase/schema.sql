-- Planora: planner_data table
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New Query → Run).
-- Safe to run multiple times — uses IF NOT EXISTS and CREATE POLICY IF NOT EXISTS.

-- ─── Drop legacy table if it exists ──────────────────────────────────────────
drop table if exists public.user_tasks;

-- ─── Create planner_data table ────────────────────────────────────────────────
create table if not exists public.planner_data (
  workspace_id text primary key default 'default',
  tasks        jsonb not null default '[]'::jsonb,
  milestones   jsonb not null default '[]'::jsonb,
  library      jsonb not null default '[]'::jsonb,
  settings     jsonb not null default '{}'::jsonb,
  theme        text  not null default 'dark',
  updated_at   timestamptz not null default now()
);

-- ─── Row Level Security ───────────────────────────────────────────────────────
alter table public.planner_data enable row level security;

-- Anon key may read all rows (personal workspace, no login required)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename  = 'planner_data'
      and policyname = 'Anon read planner_data'
  ) then
    create policy "Anon read planner_data"
      on public.planner_data for select
      using (true);
  end if;
end $$;

-- Anon key may insert
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename  = 'planner_data'
      and policyname = 'Anon insert planner_data'
  ) then
    create policy "Anon insert planner_data"
      on public.planner_data for insert
      with check (true);
  end if;
end $$;

-- Anon key may update
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename  = 'planner_data'
      and policyname = 'Anon update planner_data'
  ) then
    create policy "Anon update planner_data"
      on public.planner_data for update
      using (true)
      with check (true);
  end if;
end $$;

-- Anon key may delete
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename  = 'planner_data'
      and policyname = 'Anon delete planner_data'
  ) then
    create policy "Anon delete planner_data"
      on public.planner_data for delete
      using (true);
  end if;
end $$;

-- ─── Realtime ─────────────────────────────────────────────────────────────────
-- Enable Realtime for cross-device sync (Dashboard → Database → Replication also works)
alter publication supabase_realtime add table public.planner_data;
