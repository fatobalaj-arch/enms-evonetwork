-- Per-worker native GPS upload credential. Only a SHA-256 hash is stored.
alter table public.evo_worker_location_consents
  add column if not exists gps_token_hash text;

create unique index if not exists evo_worker_location_consents_gps_token_hash_uidx
  on public.evo_worker_location_consents (gps_token_hash)
  where gps_token_hash is not null;
