-- Secure storage for the director's Google Drive connection.
create table if not exists public.evo_google_drive_connections (
 id uuid primary key default gen_random_uuid(),
 connected_by uuid not null references public.profiles(id) on delete cascade,
 google_email text,
 encrypted_refresh_token text not null,
 token_iv text not null,
 token_tag text not null,
 scopes text[] not null default '{}',
 connected_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (connected_by)
);
alter table public.evo_google_drive_connections enable row level security;
revoke all on public.evo_google_drive_connections from anon, authenticated;
grant all on public.evo_google_drive_connections to service_role;
