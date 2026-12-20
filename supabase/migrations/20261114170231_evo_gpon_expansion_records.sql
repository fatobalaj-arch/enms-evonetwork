
create table public.evo_gpon_expansion_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  work_date date not null,
  category text not null check (category in ('cable','joint','splice','fdb','ftb','splitter','infrastructure')),
  item_name text not null,
  cable_type text,
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  unit text not null,
  location text,
  status text not null default 'completed' check (status in ('completed','pending','verify')),
  details text,
  source_ref text not null,
  source_excerpt text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint evo_gpon_expansion_records_source_unique unique(project_id, source_ref)
);

create index evo_gpon_expansion_records_project_date_idx
  on public.evo_gpon_expansion_records(project_id, work_date desc);
create index evo_gpon_expansion_records_category_idx
  on public.evo_gpon_expansion_records(project_id, category, work_date desc);

alter table public.evo_gpon_expansion_records enable row level security;
revoke all on public.evo_gpon_expansion_records from anon;
grant select, insert, update, delete on public.evo_gpon_expansion_records to authenticated;
create policy evo_gpon_expansion_records_admin_all
  on public.evo_gpon_expansion_records
  for all
  to authenticated
  using ((select is_admin()))
  with check ((select is_admin()));

comment on table public.evo_gpon_expansion_records is
  'Separate, non-financial evidence register for GPON network expansion projects. Excludes customer FTTH/drop installations.';
