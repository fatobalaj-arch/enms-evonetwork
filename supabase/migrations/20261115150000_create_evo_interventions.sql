create table if not exists public.evo_interventions (
 id uuid primary key default gen_random_uuid(),
 customer_name text not null,
 location text not null,
 reference text not null,
 phone text,
 problem text not null,
 work_done text,
 expenses numeric(12,2),
 status text not null default 'open' check (status in ('open','closed')),
 created_by uuid not null references public.profiles(id),
 claimed_by uuid references public.profiles(id),
 claimed_at timestamptz,
 closed_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 closed_at timestamptz,
 constraint evo_interventions_expenses_nonnegative check (expenses is null or expenses >= 0),
 constraint evo_interventions_close_fields check (
  (status='open' and closed_at is null) or
  (status='closed' and closed_at is not null and work_done is not null and expenses is not null)
 )
);
create index if not exists evo_interventions_status_created_idx on public.evo_interventions(status,created_at desc);
create index if not exists evo_interventions_customer_idx on public.evo_interventions(lower(customer_name));
create table if not exists public.evo_intervention_events (
 id uuid primary key default gen_random_uuid(),
 ticket_id uuid not null references public.evo_interventions(id) on delete restrict,
 actor_id uuid not null references public.profiles(id),
 event_type text not null check(event_type in ('created','claimed','closed','reopened')),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists evo_intervention_events_ticket_created_idx on public.evo_intervention_events(ticket_id,created_at desc);
alter table public.evo_interventions enable row level security;
alter table public.evo_intervention_events enable row level security;
revoke all on public.evo_interventions from anon, authenticated;
revoke all on public.evo_intervention_events from anon, authenticated;
grant all on public.evo_interventions to service_role;
grant all on public.evo_intervention_events to service_role;
