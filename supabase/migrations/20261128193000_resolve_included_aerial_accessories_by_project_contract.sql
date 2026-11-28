-- Resolve included aerial accessories by the assigned project's contract item,
-- not by one generated contract-item UUID. This remains correct when a project
-- is switched to another contract that has its own position 32.0.
create or replace function public.evo_link_report_line_to_contract()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_project_id uuid;
  v_project_contract_id uuid;
  v_position_contract_item_id uuid;
  v_position_unit text;
  v_contract_item_id uuid;
  v_contract_unit text;
  v_contract_price numeric;
  v_report_unit_key text;
  v_contract_unit_key text;
  v_included_aerial_accessory boolean := false;
begin
  if not private.is_admin() and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    new.unit_price := null;
    new.approved_unit_price := null;
    new.approved_quantity := null;
  end if;

  select r.project_id into v_project_id
  from public.evo_gpon_reports r where r.id = new.report_id;
  if v_project_id is null then raise exception 'Raporti GPON nuk u gjet.'; end if;

  select p.contract_id into v_project_contract_id
  from public.projects p where p.id = v_project_id;

  if new.position_id is not null then
    select pp.contract_item_id, pp.unit
      into v_position_contract_item_id, v_position_unit
    from public.project_positions pp
    where pp.id = new.position_id and pp.project_id = v_project_id;
    if not found then raise exception 'Pozicioni nuk i përket projektit të raportit.'; end if;
    if nullif(trim(coalesce(new.unit,'')),'') is null then new.unit := v_position_unit; end if;
    v_contract_item_id := coalesce(new.contract_item_id, v_position_contract_item_id);
  else
    v_contract_item_id := new.contract_item_id;
  end if;

  if v_contract_item_id is not null then
    select ci.unit, ci.unit_price into v_contract_unit, v_contract_price
    from public.evo_contract_items ci
    where ci.id = v_contract_item_id and ci.contract_id = v_project_contract_id;
    if not found then raise exception 'Pozicioni kontraktual nuk i përket kontratës së projektit.'; end if;

    select exists (
      select 1
      from public.evo_contract_items ci
      where ci.id = v_contract_item_id
        and ci.contract_id = v_project_contract_id
        and ci.item_code = '32.0'
        and lower(trim(ci.unit)) in ('m','metër','metra','meter','metre')
    ) and upper(trim(coalesce(new.position_name,''))) in (
        'FUNDORE', 'KAPSE FLAT',
        'PAJISJE ANKORUESE ADSS',
        'PAJISJE ANKORUESE PËR FLET'
    )
    into v_included_aerial_accessory;

    if v_included_aerial_accessory then
      -- Included accessories are quantity/evidence only; cable laying item 32.0
      -- is the sole billable line and uses the project's assigned contract rate.
      new.contract_item_id := v_contract_item_id;
      new.unit_price := null;
      new.approved_unit_price := null;
    else
      v_report_unit_key := case lower(trim(coalesce(new.unit,'')))
        when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copë' then 'copë' when 'copa' then 'copë'
        else lower(trim(coalesce(new.unit,''))) end;
      v_contract_unit_key := case lower(trim(coalesce(v_contract_unit,'')))
        when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copë' then 'copë' when 'copa' then 'copë'
        else lower(trim(coalesce(v_contract_unit,''))) end;
      if v_report_unit_key <> v_contract_unit_key then
        raise exception 'Njësia e raportuar (%) nuk përputhet me njësinë e kontratës (%).', new.unit, v_contract_unit;
      end if;
      new.contract_item_id := v_contract_item_id;
      new.unit_price := v_contract_price;
    end if;
  end if;
  return new;
end;
$function$;
