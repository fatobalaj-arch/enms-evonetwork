-- EVO GPS foundation: explicit worker consent and location history.
-- Apply only after review; this file is on feature/evo-gps-foundation, not main.

create table if not exists public.evo_worker_location_consents (
  worker_id uuid primary key references public.profiles(id) on delete cascade,
  consent_granted boolean not null default false,
  consent_granted_at timestamptz,
  consent_revoked_at timestamptz,
  schedule_start time not null default time '08:00',
  schedule_end time not null default time '17:00',
  timezone text not null default 'Europe/Belgrade',
  gps_token_hash text,
  updated_at timestamptz not null default now(),
  constraint evo_location_schedule_valid check (schedule_start < schedule_end)
);

create table if not exists public.evo_worker_locations (
  id bigint generated always as identity primary key,
  worker_id uuid not null references public.profiles(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  recorded_at timestamptz not null default now(),
  received_at timestamptz not null default now(),
  source text not null default 'mobile',
  constraint evo_location_latitude_valid check (latitude between -90 and 90),
  constraint evo_location_longitude_valid check (longitude between -180 and 180),
  constraint evo_location_accuracy_valid check (accuracy_m is null or accuracy_m between 0 and 10000),
  constraint evo_location_source_valid check (source in ('android', 'ios', 'mobile', 'native'))
);

create index if not exists evo_worker_locations_worker_recorded_idx
  on public.evo_worker_locations (worker_id, recorded_at desc);
create index if not exists evo_worker_locations_recorded_idx
  on public.evo_worker_locations (recorded_at desc);

alter table public.evo_worker_location_consents enable row level security;
alter table public.evo_worker_locations enable row level security;

-- No client-facing policies are created. Access is mediated by authenticated
-- server endpoints using the Supabase service-role key after role checks.

-- Safe additive upgrade for databases where the initial GPS table was already created.
alter table public.evo_worker_location_consents
  add column if not exists gps_token_hash text;

-- The server uses the service role after checking the authenticated user and role.
-- These grants restore the minimum table access required by the existing server APIs.
grant select, insert, update, delete on public.profiles to service_role;
grant select on public.projects to service_role;
grant select, insert, update on public.evo_worker_location_consents to service_role;
grant select, insert on public.evo_worker_locations to service_role;
grant usage, select on sequence public.evo_worker_locations_id_seq to service_role;
