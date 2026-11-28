begin;
create table if not exists public.evo_priority_tasks (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(btrim(title)) between 2 and 160),
 description text not null default '' check (char_length(description) <= 4000),
 location text not null default '' check (char_length(location) <= 300),
 due_date date not null default (timezone('Europe/Belgrade', now())::date),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 is_active boolean not null default true
);
create table if not exists public.evo_priority_task_updates (
 id uuid primary key default gen_random_uuid(),
 task_id uuid not null references public.evo_priority_tasks(id) on delete cascade,
 worker_id uuid not null references public.profiles(id),
 status text not null default 'new' check (status in ('new','accepted','in_progress','completed')),
 accepted_at timestamptz,
 started_at timestamptz,
 completed_at timestamptz,
 updated_at timestamptz not null default now(),
 unique(task_id,worker_id)
);
create index if not exists evo_priority_tasks_active_due_idx on public.evo_priority_tasks(is_active,due_date desc,created_at desc);
create index if not exists evo_priority_task_updates_worker_idx on public.evo_priority_task_updates(worker_id,status,updated_at desc);
create index if not exists evo_priority_task_updates_task_idx on public.evo_priority_task_updates(task_id);
alter table public.evo_priority_tasks enable row level security;
alter table public.evo_priority_task_updates enable row level security;
revoke all privileges on table public.evo_priority_tasks from anon,authenticated;
revoke all privileges on table public.evo_priority_task_updates from anon,authenticated;
grant all privileges on table public.evo_priority_tasks to service_role;
grant all privileges on table public.evo_priority_task_updates to service_role;
commit;
