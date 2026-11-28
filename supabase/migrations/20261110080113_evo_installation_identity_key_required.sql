alter table public.evo_installations alter column identity_key set not null;
drop index if exists public.evo_installations_identity_key_uidx;
create unique index evo_installations_identity_key_uidx on public.evo_installations (identity_key);