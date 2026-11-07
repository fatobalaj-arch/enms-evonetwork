-- Private push subscriptions. Only server-side service_role may access this table.
begin;
create table if not exists public.push_subscriptions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 endpoint text not null unique,
 subscription jsonb not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from anon, authenticated;
grant all privileges on table public.push_subscriptions to service_role;
create table if not exists public.push_reminder_runs (\n reminder_date date primary key,\n sent_at timestamptz not null default now()\n);\nalter table public.push_reminder_runs enable row level security;\nrevoke all on table public.push_reminder_runs from anon, authenticated;\ngrant all privileges on table public.push_reminder_runs to service_role;\ncommit;
