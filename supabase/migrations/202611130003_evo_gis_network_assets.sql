-- EVO GIS Network Intelligence v1
-- Admin-managed GPON assets with GeoJSON geometry. No coordinates are fabricated.
create table if not exists public.evo_gis_assets (
 id uuid primary key default gen_random_uuid(),
 project_id uuid references public.projects(id) on delete set null,
 asset_type text not null check (asset_type in ('olt','fdb','splitter','joint','cable','coverage')),
 name text not null check (char_length(btrim(name)) between 2 and 160),
 code text,
 description text not null default '' check (char_length(description)<=2000),
 geometry jsonb not null check (jsonb_typeof(geometry)='object' and geometry->>'type' in ('Point','LineString','Polygon','MultiPolygon')),
 is_active boolean not null default true,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists evo_gis_assets_project_idx on public.evo_gis_assets(project_id);
create index if not exists evo_gis_assets_type_idx on public.evo_gis_assets(asset_type,is_active);
alter table public.evo_gis_assets enable row level security;
grant select,insert,update on public.evo_gis_assets to authenticated;
drop policy if exists evo_gis_assets_admin_read on public.evo_gis_assets;
create policy evo_gis_assets_admin_read on public.evo_gis_assets for select to authenticated using ((select public.is_admin()));
drop policy if exists evo_gis_assets_admin_insert on public.evo_gis_assets;
create policy evo_gis_assets_admin_insert on public.evo_gis_assets for insert to authenticated with check ((select public.is_admin()) and created_by=auth.uid());
drop policy if exists evo_gis_assets_admin_update on public.evo_gis_assets;
create policy evo_gis_assets_admin_update on public.evo_gis_assets for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
