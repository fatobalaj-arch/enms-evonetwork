create table if not exists public.evo_catalog_contract_mappings (
 id uuid primary key default gen_random_uuid(),
 catalog_item_id uuid not null references public.lot4_ferizaj_catalog(id) on delete restrict,
 contract_id uuid not null references public.evo_contracts(id) on delete restrict,
 contract_item_id uuid not null references public.evo_contract_items(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint evo_catalog_contract_mappings_catalog_contract_uq unique(catalog_item_id,contract_id),
 constraint evo_catalog_contract_mappings_contract_item_uq unique(contract_id,contract_item_id)
);
alter table public.evo_catalog_contract_mappings enable row level security;
drop policy if exists evo_catalog_contract_mappings_admin_read on public.evo_catalog_contract_mappings;
create policy evo_catalog_contract_mappings_admin_read on public.evo_catalog_contract_mappings
 for select to authenticated using (public.is_admin());
insert into public.evo_catalog_contract_mappings(catalog_item_id,contract_id,contract_item_id)
select c.id,ci.contract_id,ci.id
from public.lot4_ferizaj_catalog c
join public.evo_contract_items ci
 on ci.contract_id='b97a7973-c01f-41d0-a372-0d261b4022b3'
and regexp_replace(trim(ci.item_code),'\.0$','')=regexp_replace(trim(c.code),'\.0$','')
and lower(trim(ci.unit))=lower(trim(c.unit))
where c.category='Punët ndërtimore dhe profesionale'
on conflict(catalog_item_id,contract_id) do update
 set contract_item_id=excluded.contract_item_id,updated_at=now();
update public.project_positions pp
set contract_item_id=m.contract_item_id,updated_at=now()
from public.evo_catalog_contract_mappings m
where pp.source_catalog_id=m.catalog_item_id
and pp.project_id in (select id from public.projects where contract_id=m.contract_id)
and pp.contract_item_id is distinct from m.contract_item_id;
alter table public.evo_gpon_report_items
 add column if not exists contract_item_id uuid references public.evo_contract_items(id) on delete restrict;
update public.evo_gpon_report_items i
set contract_item_id=m.contract_item_id
from public.evo_gpon_reports r, public.projects p, public.work_positions w, public.evo_catalog_contract_mappings m
where r.id=i.report_id and p.id=r.project_id and w.id=i.position_id
and m.catalog_item_id=w.source_catalog_id and m.contract_id=p.contract_id
and i.contract_item_id is null and i.position_id is not null;
