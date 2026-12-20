drop index if exists public.evo_gis_assets_source_key_uidx;
create unique index evo_gis_assets_source_key_uidx on public.evo_gis_assets (source_key);