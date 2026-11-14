-- EVO Google Drive discovery state. This migration does not modify existing GIS assets.
create table if not exists public.evo_google_drive_sync_state (
  connected_by uuid primary key references auth.users(id) on delete cascade,
  last_discovery_at timestamptz,
  last_page_token text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.evo_google_drive_sync_state enable row level security;
revoke all on public.evo_google_drive_sync_state from anon, authenticated;
grant all on public.evo_google_drive_sync_state to service_role;
