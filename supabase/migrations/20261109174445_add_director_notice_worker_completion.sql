create table if not exists public.evo_director_daily_report_status (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.evo_director_daily_reports(id) on delete cascade,
 worker_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','completed')),
 completed_at timestamptz,
 updated_at timestamptz not null default now(),
 unique(report_id, worker_id)
);
create index if not exists evo_director_daily_report_status_worker_idx on public.evo_director_daily_report_status(worker_id,status);
alter table public.evo_director_daily_report_status enable row level security;