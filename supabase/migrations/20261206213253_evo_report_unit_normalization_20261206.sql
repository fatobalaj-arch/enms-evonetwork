create or replace function public.evo_normalize_report_unit(p_unit text)
returns text
language sql
immutable
set search_path to ''
as $function$
  select case
    when lower(trim(coalesce(p_unit,''))) in ('m','meter','metra','metër','metre','meters','ml') then 'm'
    when lower(trim(coalesce(p_unit,''))) in ('m3','m³','meter kub','metra kub','meterkub','metrakub') then 'm3'
    when lower(trim(coalesce(p_unit,''))) in ('m2','m²','meter katror','metra katror','meterkatror','metrakatror') then 'm2'
    when lower(trim(coalesce(p_unit,''))) in ('kg','kilogram','kilograme') then 'kg'
    when lower(trim(coalesce(p_unit,''))) in ('ore','orë','hour','hours','h') then 'ore'
    when lower(trim(coalesce(p_unit,''))) in ('konsumator','konsumatorë','konsumatore','klient','klientë','kliente','customer','ont','cpe','stb','gpon','drop') then 'konsumator'
    when lower(trim(coalesce(p_unit,''))) in ('cope','copë','copa','pcs','pc','njësi','njesi') then 'cope'
    when lower(trim(coalesce(p_unit,''))) in ('fije','fiber','fibers','fibre','fibra','f') then 'fije'
    else regexp_replace(lower(trim(coalesce(p_unit,''))), '\\s+', '', 'g')
  end;
$function$;

revoke all on function public.evo_normalize_report_unit(text) from public, anon, authenticated;
grant execute on function public.evo_normalize_report_unit(text) to service_role;

create or replace function public.evo_resolve_work_report_intelligence_item(
  p_item_id uuid,
  p_position_id uuid,
  p_as_material boolean,
  p_admin_id uuid
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_item public.evo_work_report_intelligence_items%rowtype;
  v_position public.work_positions%rowtype;
  v_contract_item public.evo_contract_items%rowtype;
  v_report_status text;
  v_project_id uuid;
  v_contract_id uuid;
  v_contract_status text;
  v_mapping_count integer := 0;
  v_contract_item_id uuid;
  v_item_unit text;
  v_position_unit text;
  v_contract_unit text;
  v_existing_id uuid;
  v_existing_count integer := 0;
  v_existing_quantity numeric;
  v_existing_description text;
  v_unresolved integer := 0;
  v_unpriced integer := 0;
  v_total numeric := null;
begin
  if p_admin_id is null or not exists (
    select 1 from public.profiles p
    where p.id = p_admin_id and p.role = 'admin' and p.is_active is distinct from false
  ) then
    raise exception 'Vetëm administratori aktiv mund t’i klasifikojë rreshtat e raportit.'
      using errcode = '42501';
  end if;

  select i.* into v_item
  from public.evo_work_report_intelligence_items i
  where i.id = p_item_id
  for update;

  if not found then
    raise exception 'Rreshti i raportit nuk u gjet.' using errcode = 'P0002';
  end if;

  select r.status, r.project_id, p.contract_id
    into v_report_status, v_project_id, v_contract_id
  from public.work_reports r
  join public.projects p on p.id = r.project_id
  where r.id = v_item.report_id
  for update of r;

  if v_report_status is distinct from 'pending' then
    raise exception 'Vetëm raportet në pritje mund të klasifikohen.' using errcode = '23514';
  end if;
  if v_item.match_status <> 'needs_review' then
    raise exception 'Ky rresht është klasifikuar më parë.' using errcode = '23514';
  end if;

  if coalesce(p_as_material, false) then
    update public.evo_work_report_intelligence_items
    set item_type = 'material',
        match_status = 'resolved',
        matched_position_id = null,
        contract_item_id = null,
        contract_item_code = null,
        unit_price_snapshot = null,
        line_total = null,
        match_reason = 'admin_confirmed_material',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        updated_at = now()
    where id = p_item_id;
  else
    if p_position_id is null or v_item.quantity is null or v_item.quantity <= 0 or nullif(trim(coalesce(v_item.unit, '')), '') is null then
      raise exception 'Rreshti nuk ka sasi ose njësi të vlefshme për t’u lidhur me kontratën.' using errcode = '23514';
    end if;

    select wp.* into v_position
    from public.work_positions wp
    where wp.id = p_position_id
      and wp.is_active is distinct from false;

    if not found then
      raise exception 'Pozicioni i zgjedhur nuk ekziston ose është joaktiv.' using errcode = '23503';
    end if;

    v_item_unit := public.evo_normalize_report_unit(v_item.unit);
    v_position_unit := public.evo_normalize_report_unit(v_position.unit);
    if v_item_unit <> v_position_unit then
      raise exception 'Njësia e rreshtit (%) nuk përputhet me pozicionin (%).', v_item.unit, v_position.unit
        using errcode = '23514';
    end if;

    if v_contract_id is null then
      raise exception 'Projekti nuk ka kontratë të lidhur.' using errcode = '23514';
    end if;
    select c.status into v_contract_status
    from public.evo_contracts c where c.id = v_contract_id;
    if v_contract_status is distinct from 'active' then
      raise exception 'Projekti nuk ka kontratë aktive.' using errcode = '23514';
    end if;

    if v_project_id <> 'e380332b-917e-4ceb-8391-b05b2b582f69'::uuid
       and (
         v_position.source_catalog_id in (
           '7ef00f5d-9da8-42ad-8e83-c9dc59b0a86d'::uuid,
           '86363289-888e-4ed0-8ce5-9e10839cb3cd'::uuid
         )
         or lower(coalesce(v_item.item_name,'')) like '%indoor%'
         or lower(coalesce(v_item.source_text,'')) like '%indoor%'
       ) then
      raise exception 'Kabllot Indoor 24F/72F lejohen vetëm në projektin e objekteve banesore.'
        using errcode = '23514';
    end if;

    select count(*) into v_mapping_count
    from public.evo_catalog_contract_mappings m
    where m.contract_id = v_contract_id
      and m.catalog_item_id = v_position.source_catalog_id;

    if v_mapping_count <> 1 then
      raise exception 'Pozicioni nuk ka një lidhje unike me kontratën aktive.' using errcode = '23514';
    end if;

    select m.contract_item_id into v_contract_item_id
    from public.evo_catalog_contract_mappings m
    where m.contract_id = v_contract_id
      and m.catalog_item_id = v_position.source_catalog_id;

    select ci.* into v_contract_item
    from public.evo_contract_items ci
    where ci.id = v_contract_item_id
      and ci.contract_id = v_contract_id;

    if not found or v_contract_item.unit_price is null or v_contract_item.unit_price < 0 then
      raise exception 'Pozicioni nuk ka çmim të vlefshëm në kontratën aktive.' using errcode = '23514';
    end if;

    v_contract_unit := public.evo_normalize_report_unit(v_contract_item.unit);
    if v_item_unit <> v_contract_unit or v_position_unit <> v_contract_unit then
      raise exception 'Njësia nuk përputhet me njësinë e kontratës (%).', v_contract_item.unit
        using errcode = '23514';
    end if;

    select count(*) into v_existing_count
    from public.work_report_items i
    where i.report_id = v_item.report_id
      and i.position_id = v_position.id;

    if v_existing_count > 1 then
      raise exception 'Raporti ka pozicione të dyfishuara. Kërkohet auditim para klasifikimit.'
        using errcode = '23514';
    end if;

    if v_existing_count = 1 then
      select i.id, i.quantity, i.description
        into v_existing_id, v_existing_quantity, v_existing_description
      from public.work_report_items i
      where i.report_id = v_item.report_id
        and i.position_id = v_position.id
      for update;
    end if;

    if v_existing_id is not null then
      update public.work_report_items
      set quantity = v_existing_quantity + v_item.quantity,
          unit = v_contract_item.unit,
          description = left(concat_ws('; ', nullif(v_existing_description,''), v_item.source_text), 1000),
          contract_item_id = v_contract_item.id,
          unit_price = v_contract_item.unit_price
      where id = v_existing_id;
    else
      insert into public.work_report_items(
        report_id, position_id, quantity, unit, description, contract_item_id, unit_price
      ) values (
        v_item.report_id, v_position.id, v_item.quantity, v_contract_item.unit,
        left(v_item.source_text, 1000), v_contract_item.id, v_contract_item.unit_price
      );
    end if;

    update public.evo_work_report_intelligence_items
    set item_type = 'work',
        match_status = 'resolved',
        matched_position_id = v_position.id,
        contract_item_id = v_contract_item.id,
        contract_item_code = v_contract_item.item_code,
        unit_price_snapshot = v_contract_item.unit_price,
        line_total = v_item.quantity * v_contract_item.unit_price,
        match_reason = null,
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        updated_at = now()
    where id = p_item_id;
  end if;

  select count(*) into v_unresolved
  from public.evo_work_report_intelligence_items i
  where i.report_id = v_item.report_id
    and i.match_status = 'needs_review';

  select count(*) into v_unpriced
  from public.work_report_items i
  where i.report_id = v_item.report_id
    and (i.unit_price is null or i.contract_item_id is null);

  if v_unresolved = 0 and v_unpriced = 0 then
    select coalesce(sum(i.quantity * i.unit_price), 0) into v_total
    from public.work_report_items i
    where i.report_id = v_item.report_id;
  end if;

  update public.work_reports
  set calculated_total = v_total,
      review_note = case
        when v_unresolved > 0 then 'EVO: Mbeten ' || v_unresolved::text || ' rreshta për klasifikim.'
        when v_unpriced > 0 then 'EVO: Ka pozicione pa çmim kontraktual; kërkohet kontroll.'
        else 'EVO: Të gjithë rreshtat janë klasifikuar. Raporti pret miratimin e drejtorit.'
      end
  where id = v_item.report_id;

  return jsonb_build_object(
    'ok', true,
    'report_id', v_item.report_id,
    'unresolved_count', v_unresolved,
    'calculated_total', v_total,
    'resolved_as', case when p_as_material then 'material' else 'work' end
  );
end;
$function$;

revoke all on function public.evo_resolve_work_report_intelligence_item(uuid,uuid,boolean,uuid) from public, anon, authenticated;
grant execute on function public.evo_resolve_work_report_intelligence_item(uuid,uuid,boolean,uuid) to service_role;

