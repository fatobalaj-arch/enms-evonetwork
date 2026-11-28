-- Link ordinary worker report lines to the active project's central contract.
-- Historical approved rows are deliberately not backfilled or repriced.
alter table public.work_report_items
  add column if not exists contract_item_id uuid
  references public.evo_contract_items(id) on delete restrict;

create index if not exists work_report_items_contract_item_id_idx
  on public.work_report_items(contract_item_id);

create or replace function public.evo_link_work_report_item_to_contract()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_catalog_id uuid;
  v_contract_item_id uuid;
  v_contract_unit text;
  v_price numeric;
  v_report_unit text;
  v_expected_unit text;
begin
  select wr.project_id into v_project_id
  from public.work_reports wr
  where wr.id = new.report_id;

  if v_project_id is null then
    raise exception 'Raporti i punës nuk u gjet.';
  end if;

  select p.contract_id into v_contract_id
  from public.projects p
  where p.id = v_project_id;

  if new.position_id is not null then
    select wp.source_catalog_id into v_catalog_id
    from public.work_positions wp
    where wp.id = new.position_id;

    if v_catalog_id is not null and v_contract_id is not null then
      select m.contract_item_id into v_contract_item_id
      from public.evo_catalog_contract_mappings m
      where m.catalog_item_id = v_catalog_id
        and m.contract_id = v_contract_id;
    end if;
  end if;

  v_contract_item_id := coalesce(new.contract_item_id, v_contract_item_id);

  if v_contract_item_id is not null then
    select ci.unit, ci.unit_price
      into v_contract_unit, v_price
    from public.evo_contract_items ci
    where ci.id = v_contract_item_id
      and ci.contract_id = v_contract_id;

    if not found then
      raise exception 'Pozicioni kontraktual nuk i përket kontratës së projektit.';
    end if;

    v_report_unit := case lower(trim(coalesce(new.unit,'')))
      when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër'
      when 'copë' then 'copë' when 'copa' then 'copë'
      else lower(trim(coalesce(new.unit,''))) end;
    v_expected_unit := case lower(trim(coalesce(v_contract_unit,'')))
      when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër'
      when 'copë' then 'copë' when 'copa' then 'copë'
      else lower(trim(coalesce(v_contract_unit,''))) end;

    if v_report_unit <> v_expected_unit then
      raise exception 'Njësia e raportuar (%) nuk përputhet me kontratën (%).',
        new.unit, v_contract_unit;
    end if;

    new.contract_item_id := v_contract_item_id;
    if new.unit_price is null then
      new.unit_price := v_price;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists evo_work_report_item_contract_link on public.work_report_items;
create trigger evo_work_report_item_contract_link
before insert or update of report_id, position_id, unit, contract_item_id
on public.work_report_items
for each row execute function public.evo_link_work_report_item_to_contract();

-- The report's approval workflow remains authoritative. This guard prevents a
-- new approval from silently accepting an unpriced line when a contract mapping exists.
create or replace function public.evo_validate_work_report_contract_pricing()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    if exists (
      select 1
      from public.work_report_items i
      join public.work_positions wp on wp.id = i.position_id
      join public.work_reports wr on wr.id = i.report_id
      join public.projects p on p.id = wr.project_id
      join public.evo_catalog_contract_mappings m
        on m.catalog_item_id = wp.source_catalog_id
       and m.contract_id = p.contract_id
      where i.report_id = new.id
        and i.contract_item_id is null
    ) then
      raise exception 'Raporti ka pozicione me kontratë të pambështetur. Rihapeni dhe ruani rreshtat para aprovimit.';
    end if;
    if exists (
      select 1 from public.work_report_items i
      where i.report_id = new.id and i.unit_price is null
    ) then
      raise exception 'Raporti ka rreshta pa çmim të verifikuar; nuk mund të aprovohet.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists evo_work_report_contract_approval_guard on public.work_reports;
create trigger evo_work_report_contract_approval_guard
before update of status on public.work_reports
for each row execute function public.evo_validate_work_report_contract_pricing();

