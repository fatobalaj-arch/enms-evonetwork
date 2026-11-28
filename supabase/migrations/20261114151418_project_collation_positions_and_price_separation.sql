
create table if not exists public.project_positions (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 source_catalog_id uuid null references public.lot4_ferizaj_catalog(id) on delete set null,
 code text,
 name text not null,
 category text,
 unit text not null default 'cope',
 planned_quantity numeric(14,3),
 sort_order integer not null default 0,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists project_positions_project_idx on public.project_positions(project_id, sort_order, created_at);
create table if not exists public.project_position_prices (
 project_position_id uuid primary key references public.project_positions(id) on delete cascade,
 unit_price numeric(14,4) not null default 0 check(unit_price >= 0),
 price_basis text not null default 'with_vat' check(price_basis in ('with_vat','without_vat')),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
create table if not exists public.project_work_entries (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 project_position_id uuid not null references public.project_positions(id) on delete restrict,
 worker_id uuid not null default auth.uid() references auth.users(id),
 work_date date not null default current_date,
 quantity numeric(14,3) not null check(quantity > 0),
 location text,
 note text,
 created_at timestamptz not null default now()
);
create index if not exists project_work_entries_project_date_idx on public.project_work_entries(project_id, work_date);
create index if not exists project_work_entries_worker_idx on public.project_work_entries(worker_id, work_date);
alter table public.project_positions enable row level security;
alter table public.project_position_prices enable row level security;
alter table public.project_work_entries enable row level security;
drop policy if exists project_positions_read on public.project_positions;
create policy project_positions_read on public.project_positions for select to authenticated using (
 (is_active and exists(select 1 from public.projects p where p.id=project_id and p.status='active'))
 or (select public.is_admin())
);
drop policy if exists project_positions_admin_write on public.project_positions;
create policy project_positions_admin_write on public.project_positions for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists project_position_prices_admin_only on public.project_position_prices;
create policy project_position_prices_admin_only on public.project_position_prices for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists project_work_entries_read on public.project_work_entries;
create policy project_work_entries_read on public.project_work_entries for select to authenticated using (
 (select public.is_admin()) or worker_id=auth.uid()
);
drop policy if exists project_work_entries_worker_insert on public.project_work_entries;
create policy project_work_entries_worker_insert on public.project_work_entries for insert to authenticated with check (
 worker_id=auth.uid()
 and exists (
  select 1 from public.projects p
  join public.project_positions pp on pp.project_id=p.id
  where p.id=project_id and p.status='active'
   and pp.id=project_position_id and pp.is_active=true
 )
 and exists(select 1 from public.profiles pr where pr.id=auth.uid() and pr.is_active is true)
);
drop policy if exists project_work_entries_admin_update on public.project_work_entries;
create policy project_work_entries_admin_update on public.project_work_entries for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists project_work_entries_admin_delete on public.project_work_entries;
create policy project_work_entries_admin_delete on public.project_work_entries for delete to authenticated using ((select public.is_admin()));
