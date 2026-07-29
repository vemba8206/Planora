-- Daily Planner: single-user task store
-- Run this in the Supabase SQL editor (or via supabase db push).

-- One row per authenticated user; tasks stored as JSONB matching the local array shape.
create table if not exists public.user_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tasks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_tasks_user_id_key unique (user_id)
);

create index if not exists user_tasks_user_id_idx on public.user_tasks (user_id);

alter table public.user_tasks enable row level security;

create policy "Users read own tasks"
  on public.user_tasks for select
  using (auth.uid() = user_id);

create policy "Users insert own tasks"
  on public.user_tasks for insert
  with check (auth.uid() = user_id);

create policy "Users update own tasks"
  on public.user_tasks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Enable anonymous sign-in in Supabase Dashboard:
-- Authentication → Providers → Anonymous sign-ins → Enable
