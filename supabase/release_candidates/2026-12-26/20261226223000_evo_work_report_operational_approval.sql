-- Work-report classification and approval are operational workflows.
-- Contract and price snapshots remain available for historical audit, but are
-- no longer required to record, resolve, or approve a work position.

alter table public.evo_work_report_intelligence_items
  drop constraint if exists evo_work_report_intelligence_work_requires_price;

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
  v_report_status text;
  v_project_id uuid;
  v_existing_id uuid;
  v_existing_count integer := 0;
  v_existing_quantity numeric;
  v_existing_description text;
  v_unresolved integer := 0;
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

  select r.status, r.project_id
    into v_report_status, v_project_id
  from public.work_reports r
  where r.id = v_item.report_id
  for update;
  if v_report_status is distinct from 'pending' then
    raise exception 'Vetëm raportet në pritje mund të klasifikohen.' using errcode = '23514';
  end if;
  if v_item.match_status <> 'needs_review' then
    raise exception 'Ky rresht është klasifikuar më parë.' using errcode = '23514';
  end if;
  if v_project_id is null then
    raise exception 'Cakto projektin para klasifikimit të rreshtit.'
      using errcode = '23514';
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
    if p_position_id is null or v_item.quantity is null or v_item.quantity <= 0
       or nullif(trim(coalesce(v_item.unit, '')), '') is null then
      raise exception 'Rreshti nuk ka sasi ose njësi të vlefshme për t’u lidhur me katalogun.'
        using errcode = '23514';
    end if;

    select wp.* into v_position
    from public.work_positions wp
    where wp.id = p_position_id
      and wp.is_active is distinct from false;
    if not found then
      raise exception 'Pozicioni i zgjedhur nuk ekziston ose është joaktiv.' using errcode = '23503';
    end if;

    if public.evo_normalize_report_unit(v_item.unit)
       <> public.evo_normalize_report_unit(v_position.unit) then
      raise exception 'Njësia e rreshtit (%) nuk përputhet me pozicionin (%).',
        v_item.unit, v_position.unit using errcode = '23514';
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
      update public.work_report_items
      set quantity = v_existing_quantity + v_item.quantity,
          unit = v_position.unit,
          description = left(concat_ws('; ', nullif(v_existing_description,''), v_item.source_text), 1000)
      where id = v_existing_id;
    else
      insert into public.work_report_items(report_id, position_id, quantity, unit, description)
      values (v_item.report_id, v_position.id, v_item.quantity, v_position.unit,
        left(v_item.source_text, 1000));
    end if;

    update public.evo_work_report_intelligence_items
    set item_type = 'work',
        match_status = 'resolved',
        matched_position_id = v_position.id,
        contract_item_id = null,
        contract_item_code = null,
        unit_price_snapshot = null,
        line_total = null,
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

  update public.work_reports
  set calculated_total = null,
      review_note = case
        when v_unresolved > 0 then 'EVO: Mbeten ' || v_unresolved::text || ' rreshta për klasifikim.'
        else 'EVO: Pozicionet dhe sasitë janë klasifikuar. Raporti pret miratimin e drejtorit.'
      end
  where id = v_item.report_id;

  return jsonb_build_object(
    'ok', true,
    'report_id', v_item.report_id,
    'unresolved_count', v_unresolved,
    'resolved_as', case when p_as_material then 'material' else 'work' end
  );
end;
$function$;

revoke all on function public.evo_resolve_work_report_intelligence_item(uuid,uuid,boolean,uuid)
  from public, anon, authenticated;
grant execute on function public.evo_resolve_work_report_intelligence_item(uuid,uuid,boolean,uuid)
  to service_role;

-- Keep the database approval gate aligned with the operational report workflow.
-- A report must still have a project, required location, no unresolved lines,
-- and at least one classified work position or implemented material.

create or replace function public.evo_block_unresolved_report_intelligence()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_unresolved integer := 0;
  v_work_items integer := 0;
  v_material_items integer := 0;
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    if new.project_id is null then
      raise exception 'Raporti nuk mund të miratohet pa projekt të caktuar.'
        using errcode = '23514';
    end if;
    if nullif(trim(coalesce(new.work_location,'')),'') is null
       or new.work_location = '[Lokacion për plotësim]' then
      raise exception 'Raporti nuk mund të miratohet pa lokacion të saktë të punës.'
        using errcode = '23514';
    end if;

    select count(*) into v_unresolved
    from public.evo_work_report_intelligence_items i
    where i.report_id = new.id and i.match_status = 'needs_review';
    if v_unresolved > 0 then
      raise exception 'Raporti ka % rreshta që kërkojnë klasifikim. Zgjidhi para miratimit.', v_unresolved
        using errcode = '23514';
    end if;

    select count(*) into v_work_items
    from public.work_report_items i
    where i.report_id = new.id;
    select count(*) into v_material_items
    from public.evo_work_report_intelligence_items i
    where i.report_id = new.id
      and i.item_type = 'material'
      and i.match_status in ('matched','resolved');
    if v_work_items = 0 and v_material_items = 0 then
      raise exception 'Raporti duhet të ketë së paku një pozicion pune ose material të klasifikuar.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

-- Stop maintaining financial totals on work reports. Posted billing entries
-- remain untouched as historical records; the operational report flow no longer
-- derives or refreshes calculated_total from that legacy ledger.
drop trigger if exists evo_billing_refresh_work_report_total on public.evo_billing_entries;
drop trigger if exists zzz_evo_work_report_refresh_total on public.work_reports;

-- Remove legacy contract-price enforcement from the operational work-report path.
-- Keep the contract and billing tables plus all posted historical rows intact.
drop trigger if exists aaa_evo_work_report_contract_mapping_guard on public.work_reports;
drop trigger if exists evo_work_report_contract_approval_guard on public.work_reports;
drop trigger if exists evo_work_report_item_contract_link on public.work_report_items;
drop trigger if exists trg_set_report_item_unit_price on public.work_report_items;
drop trigger if exists evo_work_reports_sync_billing on public.work_reports;
drop trigger if exists evo_work_report_items_sync_billing on public.work_report_items;

-- The Construction Diary module is retired in EVO. Stop future automatic diary
-- capture while preserving the separate Construction Book synchronization.
drop trigger if exists evo_diary_capture_work on public.work_reports;
drop trigger if exists evo_diary_capture_work_items on public.work_report_items;
drop trigger if exists evo_diary_capture_gpon on public.evo_gpon_reports;
drop trigger if exists evo_diary_capture_gpon_items on public.evo_gpon_report_items;
drop trigger if exists evo_diary_capture_text on public.evo_project_text_reports;
drop trigger if exists evo_diary_capture_text_items on public.evo_project_text_report_items;
