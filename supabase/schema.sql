-- Planora: shared workspace store (no login required)
-- Run this in the Supabase SQL editor (or via supabase db push).
-- Enable Realtime for this table in Dashboard → Database → Replication if needed.

-- Remove legacy auth-based table
drop table if exists public.user_tasks;

create table if not exists public.planner_data (
  workspace_id text primary key default 'default',
  tasks jsonb not null default '[]'::jsonb,
  milestones jsonb not null default '[]'::jsonb,
  library jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  theme text not null default 'dark',
  updated_at timestamptz not null default now()
);

alter table public.planner_data enable row level security;

-- Open policies: anon key can read/write without sign-in (personal workspace)
create policy "Anon read planner_data"
  on public.planner_data for select
  using (true);

create policy "Anon insert planner_data"
  on public.planner_data for insert
  with check (true);

create policy "Anon update planner_data"
  on public.planner_data for update
  using (true)
  with check (true);

create policy "Anon delete planner_data"
  on public.planner_data for delete
  using (true);

-- Realtime: add table to supabase_realtime publication
alter publication supabase_realtime add table public.planner_data;
