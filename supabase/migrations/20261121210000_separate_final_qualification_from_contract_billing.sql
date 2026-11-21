-- Keep qualification-only equipment/material positions out of contract billing globally.
-- Fiber testing is measured in fibers and maps only to the confirmed fiber-measurement tariff.
-- Pigtails and 72F patch panels remain in project qualification/final closeout only.

create or replace function public.evo_keep_qualification_positions_unpriced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_unit text;
  v_project_id uuid;
  v_contract_id uuid;
  v_item_id uuid;
  v_price numeric;
  v_count integer;
begin
  if tg_table_name = 'project_positions' then
    v_name := lower(regexp_replace(trim(coalesce(new.name,'')), '[[:space:]]+', ' ', 'g'));
  else
    v_name := lower(regexp_replace(trim(coalesce(new.position_name,'')), '[[:space:]]+', ' ', 'g'));
  end if;
  v_unit := public.evo_normalize_work_unit(coalesce(new.unit,''));

  -- These are evidence/qualification positions, not separately billable contract work.
  if v_name like 'pigtell%' or v_name like 'pigtail%'
     or v_name like 'patch panel%72f%' or v_name like '%patch panel 72f%' then
    new.contract_item_id := null;
    if tg_table_name = 'evo_gpon_report_items' then
      new.unit_price := null;
      new.approved_unit_price := null;
    end if;
    return new;
  end if;

  -- "Testim(e)" means measurement of optical fibers: only the fiber unit can map
  -- to the contract's confirmed fiber-measurement position 45.0.
  if tg_table_name = 'evo_gpon_report_items'
     and v_unit = 'fije'
     and (v_name like '%testim%' or v_name like '%matje%' or v_name like '%matja%') then
    select r.project_id, p.contract_id
      into v_project_id, v_contract_id
    from public.evo_gpon_reports r
    join public.projects p on p.id = r.project_id
    where r.id = new.report_id;

    if v_contract_id is not null then
      select count(*), (array_agg(ci.id order by ci.id))[1], (array_agg(ci.unit_price order by ci.id))[1]
        into v_count, v_item_id, v_price
      from public.evo_contract_items ci
      where ci.contract_id = v_contract_id
        and ci.item_code = '45.0'
        and public.evo_normalize_work_unit(ci.unit) = 'fije';

      if v_count = 1 then
        new.contract_item_id := v_item_id;
        new.unit_price := v_price;
        new.approved_unit_price := coalesce(new.approved_unit_price, v_price);
      else
        new.contract_item_id := null;
        new.unit_price := null;
        new.approved_unit_price := null;
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.evo_keep_qualification_positions_unpriced() from public, anon, authenticated;

drop trigger if exists zzz_evo_keep_project_qualification_unpriced on public.project_positions;
create trigger zzz_evo_keep_project_qualification_unpriced
before insert or update of name, unit, contract_item_id
on public.project_positions
for each row execute function public.evo_keep_qualification_positions_unpriced();

drop trigger if exists zzz_evo_keep_gpon_qualification_unpriced on public.evo_gpon_report_items;
create trigger zzz_evo_keep_gpon_qualification_unpriced
before insert or update of position_name, unit, contract_item_id, unit_price, approved_unit_price
on public.evo_gpon_report_items
for each row execute function public.evo_keep_qualification_positions_unpriced();

-- Clean existing qualification-only links without deleting the qualification records.
update public.project_positions
set contract_item_id = null
where lower(trim(name)) like 'pigtell%'
   or lower(trim(name)) like 'pigtail%'
   or lower(trim(name)) like 'patch panel%72f%'
   or lower(trim(name)) like '%patch panel 72f%';

delete from public.project_position_prices pp
using public.project_positions p
where p.id = pp.project_position_id
  and (
    lower(trim(p.name)) like 'pigtell%'
    or lower(trim(p.name)) like 'pigtail%'
    or lower(trim(p.name)) like 'patch panel%72f%'
    or lower(trim(p.name)) like '%patch panel 72f%'
  );

update public.evo_gpon_report_items
set contract_item_id = null,
    unit_price = null,
    approved_unit_price = null
where lower(trim(position_name)) like 'pigtell%'
   or lower(trim(position_name)) like 'pigtail%'
   or lower(trim(position_name)) like 'patch panel%72f%'
   or lower(trim(position_name)) like '%patch panel 72f%';

-- Preserve all records and approved quantities. Re-evaluate only fiber test lines
-- where the measurement unit is explicitly "fije".
update public.evo_gpon_report_items i
set position_id = i.position_id
where public.evo_normalize_work_unit(i.unit) = 'fije'
  and (lower(i.position_name) like '%testim%'
       or lower(i.position_name) like '%matje%'
       or lower(i.position_name) like '%matja%');
