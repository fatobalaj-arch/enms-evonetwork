create table if not exists public.evo_catalog_contract_mappings (
 id uuid primary key default gen_random_uuid(),
 catalog_item_id uuid not null references public.lot4_ferizaj_catalog(id) on delete restrict,
 contract_id uuid not null references public.evo_contracts(id) on delete restrict,
 contract_item_id uuid not null references public.evo_contract_items(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint evo_catalog_contract_mappings_catalog_contract_uq unique(catalog_item_id,contract_id),
 constraint evo_catalog_contract_mappings_contract_item_uq unique(contract_id,contract_item_id)
);
alter table public.evo_catalog_contract_mappings enable row level security;
drop policy if exists evo_catalog_contract_mappings_admin_read on public.evo_catalog_contract_mappings;
create policy evo_catalog_contract_mappings_admin_read on public.evo_catalog_contract_mappings for select to authenticated using (public.is_admin());
insert into public.evo_catalog_contract_mappings(catalog_item_id,contract_id,contract_item_id)
select c.id,ci.contract_id,ci.id from public.lot4_ferizaj_catalog c join public.evo_contract_items ci
on ci.contract_id='b97a7973-c01f-41d0-a372-0d261b4022b3'
and regexp_replace(trim(ci.item_code),'\\.0$','')=regexp_replace(trim(c.code),'\\.0$','')
and lower(trim(ci.unit))=lower(trim(c.unit))
where c.category='Punët ndërtimore dhe profesionale'
on conflict(catalog_item_id,contract_id) do update set contract_item_id=excluded.contract_item_id,updated_at=now();
update public.project_positions pp set contract_item_id=m.contract_item_id,updated_at=now()
from public.evo_catalog_contract_mappings m
where pp.source_catalog_id=m.catalog_item_id and pp.project_id in(select id from public.projects where contract_id=m.contract_id)
and pp.contract_item_id is distinct from m.contract_item_id;
alter table public.evo_gpon_report_items add column if not exists contract_item_id uuid references public.evo_contract_items(id) on delete restrict;
update public.evo_gpon_report_items i set contract_item_id=pp.contract_item_id
from public.evo_gpon_reports r,public.projects p,public.project_positions pp
where r.id=i.report_id and p.id=r.project_id and pp.id=i.position_id and pp.project_id=p.id
and i.contract_item_id is null and pp.contract_item_id is not null;
create or replace function public.evo_link_report_line_to_contract()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_project_id uuid; v_project_contract_id uuid; v_position_contract_item_id uuid; v_contract_item_id uuid; v_contract_unit text; v_contract_price numeric; v_report_unit_key text; v_contract_unit_key text;
begin
 select project_id into v_project_id from public.evo_gpon_reports where id=new.report_id;
 if v_project_id is null then raise exception 'Raporti i punës nuk u gjet.'; end if;
 select contract_id into v_project_contract_id from public.projects where id=v_project_id;
 if new.position_id is not null then
  select contract_item_id into v_position_contract_item_id from public.project_positions where id=new.position_id and project_id=v_project_id;
  if not found then raise exception 'Pozicioni nuk i përket projektit të raportit.'; end if;
  v_contract_item_id:=coalesce(new.contract_item_id,v_position_contract_item_id);
 else v_contract_item_id:=new.contract_item_id; end if;
 if v_contract_item_id is not null then
  select unit,unit_price into v_contract_unit,v_contract_price from public.evo_contract_items where id=v_contract_item_id and contract_id=v_project_contract_id;
  if not found then raise exception 'Pozicioni kontraktual nuk i përket kontratës së projektit.'; end if;
  v_report_unit_key:=case lower(trim(coalesce(new.unit,''))) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë' else lower(trim(new.unit)) end;
  v_contract_unit_key:=case lower(trim(coalesce(v_contract_unit,''))) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë' else lower(trim(v_contract_unit)) end;
  if v_report_unit_key<>v_contract_unit_key then raise exception 'Njësia e raportuar (%) nuk përputhet me njësinë e kontratës (%).',new.unit,v_contract_unit; end if;
  new.contract_item_id:=v_contract_item_id;
  if new.unit_price is null then new.unit_price:=v_contract_price; end if;
 end if;
 return new;
end; $$;
drop trigger if exists evo_gpon_report_line_contract_link on public.evo_gpon_report_items;
create trigger evo_gpon_report_line_contract_link before insert or update of report_id,position_id,unit,contract_item_id on public.evo_gpon_report_items for each row execute function public.evo_link_report_line_to_contract();