begin;
create table if not exists public.evo_director_daily_reports (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 2 and 160),
 body text not null check (char_length(body) between 1 and 12000),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 published_at timestamptz not null default now(),
 is_published boolean not null default true
);
create table if not exists public.evo_daily_report_opens (
 id bigint generated always as identity primary key,
 report_id uuid not null references public.evo_director_daily_reports(id) on delete cascade,
 worker_id uuid not null references public.profiles(id) on delete cascade,
 opened_at timestamptz not null default now(),
 unique(report_id,worker_id)
);
create table if not exists public.evo_daily_report_locations (
 id bigint generated always as identity primary key,
 report_id uuid not null references public.evo_director_daily_reports(id) on delete cascade,
 worker_id uuid not null references public.profiles(id) on delete cascade,
 latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180),
 accuracy_m double precision,
 recorded_at timestamptz not null default now(),
 constraint evo_daily_report_location_accuracy check(accuracy_m is null or accuracy_m between 0 and 10000),
 unique(report_id,worker_id)
);
create index if not exists evo_daily_report_opens_report_idx on public.evo_daily_report_opens(report_id,opened_at desc);
create index if not exists evo_daily_report_locations_report_idx on public.evo_daily_report_locations(report_id,recorded_at desc);
alter table public.evo_director_daily_reports enable row level security;
alter table public.evo_daily_report_opens enable row level security;
alter table public.evo_daily_report_locations enable row level security;
revoke all on public.evo_director_daily_reports,public.evo_daily_report_opens,public.evo_daily_report_locations from anon,authenticated;
grant select,insert,update,delete on public.evo_director_daily_reports to service_role;
grant select,insert,update,delete on public.evo_daily_report_opens to service_role;
grant select,insert,update,delete on public.evo_daily_report_locations to service_role;
grant usage,select on sequence public.evo_daily_report_opens_id_seq to service_role;
grant usage,select on sequence public.evo_daily_report_locations_id_seq to service_role;
commit;