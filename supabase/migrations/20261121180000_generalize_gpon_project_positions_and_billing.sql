-- Generalize project-position synchronization and approved GPON billing across every project.
-- No project-specific IDs are used. Unmatched/ambiguous positions remain visible for manual review.

create or replace function public.evo_normalize_work_unit(p_unit text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(trim(coalesce(p_unit,'')))
    when 'm' then 'm'
    when 'metër' then 'm'
    when 'metra' then 'm'
    when 'meter' then 'm'
    when 'metre' then 'm'
    when 'copë' then 'copë'
    when 'copa' then 'copë'
    when 'cope' then 'copë'
    when 'm³' then 'm3'
    when 'm3' then 'm3'
    else lower(trim(coalesce(p_unit,'')))
  end
$$;

create or replace function public.evo_ensure_gpon_project_position(
  p_project_id uuid,
  p_name text,
  p_category text,
  p_unit text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(regexp_replace(trim(coalesce(p_name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit text := public.evo_normalize_work_unit(p_unit);
  v_category text := nullif(trim(coalesce(p_category,'')), '');
  v_qualification_id uuid;
  v_project_position_id uuid;
  v_count integer;
begin
  if p_project_id is null or v_name is null or v_unit = '' then
    return null;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_project_id::text || '|' || lower(v_name) || '|' || v_unit, 0)
  );

  select count(*), (array_agg(p.id order by p.created_at, p.id))[1]
    into v_count, v_qualification_id
  from public.positions p
  where lower(trim(p.name)) = lower(v_name)
    and public.evo_normalize_work_unit(p.unit) = v_unit;

  if v_count = 0 then
    insert into public.positions(name, category, unit)
    values (v_name, coalesce(v_category, 'Punë infrastrukturore'), v_unit)
    returning id into v_qualification_id;
  elsif v_count > 1 then
    -- Do not attach a project position to an ambiguous global catalogue duplicate.
    v_qualification_id := null;
  end if;

  select count(*), (array_agg(pp.id order by pp.created_at, pp.id))[1]
    into v_count, v_project_position_id
  from public.project_positions pp
  where pp.project_id = p_project_id
    and lower(trim(pp.name)) = lower(v_name)
    and public.evo_normalize_work_unit(pp.unit) = v_unit;

  -- Existing duplicates are not silently merged or multiplied.
  if v_count > 1 then
    return null;
  elsif v_count = 0 then
    insert into public.project_positions
      (project_id, name, category, unit, qualification_position_id, is_active)
    values
      (p_project_id, v_name, v_category, v_unit, v_qualification_id, true)
    returning id into v_project_position_id;
  else
    update public.project_positions
       set qualification_position_id = coalesce(qualification_position_id, v_qualification_id),
           category = coalesce(category, v_category),
           updated_at = now()
     where id = v_project_position_id;
  end if;

  return v_project_position_id;
end;
$$;

create or replace function public.evo_sync_gpon_expansion_position()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category text;
begin
  if lower(trim(coalesce(new.unit,''))) in ('status','punë','shtrënguese')
     or new.item_name ilike 'Statusi i segmentit%'
     or new.item_name ilike 'Verifikimi i punëve%' then
    return new;
  end if;

  v_category := case lower(trim(coalesce(new.category,'')))
    when 'cable' then 'Kabllo'
    when 'joint' then 'Xhunta'
    when 'splice' then 'Spajsime'
    when 'fdb' then 'FDB'
    when 'ftb' then 'FTB'
    when 'splitter' then 'Splitter'
    when 'equipment' then 'Pajisje'
    when 'infrastructure' then 'Punë infrastrukturore'
    else coalesce(nullif(trim(new.category),''), 'Punë infrastrukturore')
  end;

  perform public.evo_ensure_gpon_project_position(
    new.project_id, new.item_name, v_category, new.unit
  );
  return new;
end;
$$;

revoke all on function public.evo_normalize_work_unit(text) from public, anon, authenticated;
revoke all on function public.evo_ensure_gpon_project_position(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.evo_sync_gpon_expansion_position() from public, anon, authenticated;

drop trigger if exists trg_evo_sync_gpon_expansion_position on public.evo_gpon_expansion_records;
create trigger trg_evo_sync_gpon_expansion_position
after insert or update of project_id, item_name, category, unit
on public.evo_gpon_expansion_records
for each row execute function public.evo_sync_gpon_expansion_position();

-- One shared contract resolver for project positions. Stable catalog mapping wins;
-- otherwise only unique, unit-compatible tariff rules are applied.
-- This BEFORE trigger only assigns the contract item. Price persistence runs AFTER the row exists.
create or replace function public.evo_match_contract_item_for_project_position()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_item_id uuid;
  v_price numeric;
  v_name text;
  v_unit text;
  v_target_code text;
  v_match_count integer;
begin
  select p.contract_id into v_contract_id
  from public.projects p
  where p.id = new.project_id;

  if v_contract_id is null then
    -- Keep historical contract links intact if a project is temporarily unassigned.
    return new;
  end if;

  v_name := lower(regexp_replace(trim(coalesce(new.name,'')), '[[:space:]]+', ' ', 'g'));
  v_unit := public.evo_normalize_work_unit(new.unit);
  v_item_id := null;
  v_price := null;
  v_target_code := null;

  if new.contract_item_id is not null then
    select count(*), (array_agg(ci.id))[1]
      into v_match_count, v_item_id
    from public.evo_contract_items ci
    where ci.id = new.contract_item_id
      and ci.contract_id = v_contract_id
      and public.evo_normalize_work_unit(ci.unit) = v_unit;
    if v_match_count <> 1 then v_item_id := null; end if;
  end if;

  if v_item_id is null and new.source_catalog_id is not null then
    select count(*), (array_agg(ci.id))[1]
      into v_match_count, v_item_id
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id = m.contract_item_id
    where m.catalog_item_id = new.source_catalog_id
      and m.contract_id = v_contract_id
      and ci.contract_id = v_contract_id
      and public.evo_normalize_work_unit(ci.unit) = v_unit;
    if v_match_count <> 1 then v_item_id := null; end if;
  end if;

  if v_item_id is null and v_unit = 'm'
     and v_name !~ '^(fundore|kapse flat|pajisje ankoruese)'
     and v_name ~ '(adss|flet|flat)'
     and v_name ~ '(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)' then
    v_target_code := '32.0';
  elsif v_item_id is null and v_unit = 'fije'
     and (v_name like '%spajsim%' or v_name like '%splaisim%' or v_name like '%splic%') then
    v_target_code := '41.0';
  elsif v_item_id is null and v_unit = 'copë'
     and (v_name = 'fdb' or v_name like 'xhunt%' or v_name like 'xhuntë%') then
    v_target_code := '40.0';
  elsif v_item_id is null and v_unit = 'copë'
     and v_name not like '%test%'
     and (coalesce(new.category,'') ilike '%splitter%' or v_name like '%splitter%' or v_name like 'montimi i %spl%') then
    v_target_code := '36.0';
  elsif v_item_id is null and v_unit = 'm'
     and (v_name like 'kabllo indoor %' or v_name like 'kabllo e brendshme %') then
    v_target_code := '31.1';
  elsif v_item_id is null and v_unit = 'fije'
     and (v_name like '%otdr%' or v_name like '%matja%optik%') then
    v_target_code := '45.0';
  elsif v_item_id is null and v_unit = 'm'
     and v_name like '%dokumentacion%' then
    v_target_code := '46.0';
  elsif v_item_id is null and v_unit = 'copë'
     and v_name like 'pastrimi i puset%' then
    v_target_code := '25.0';
  end if;

  if v_item_id is null and v_target_code is not null then
    select count(*), (array_agg(ci.id))[1]
      into v_match_count, v_item_id
    from public.evo_contract_items ci
    where ci.contract_id = v_contract_id
      and ci.item_code = v_target_code
      and public.evo_normalize_work_unit(ci.unit) = v_unit;
    if v_match_count <> 1 then v_item_id := null; end if;
  end if;

  if v_item_id is null then
    select count(*), (array_agg(ci.id))[1]
      into v_match_count, v_item_id
    from public.evo_contract_items ci
    where ci.contract_id = v_contract_id
      and lower(regexp_replace(trim(ci.description), '[[:space:]]+', ' ', 'g')) = v_name
      and public.evo_normalize_work_unit(ci.unit) = v_unit;
    if v_match_count <> 1 then v_item_id := null; end if;
  end if;

  if v_name ~ '^(fundore|kapse flat|pajisje ankoruese adss|pajisje ankoruese për flet|hallka|shtrënguese kablloje|spirale)$' then
    v_item_id := null;
  end if;

  new.contract_item_id := v_item_id;
  return new;
end;
$$;

create or replace function public.evo_sync_project_position_contract_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_contract_unit text;
  v_price numeric;
  v_vat_included boolean;
begin
  select p.contract_id, coalesce(c.vat_included, false)
    into v_contract_id, v_vat_included
  from public.projects p
  left join public.evo_contracts c on c.id = p.contract_id
  where p.id = new.project_id;

  if new.contract_item_id is not null and v_contract_id is not null then
    select ci.unit, ci.unit_price
      into v_contract_unit, v_price
    from public.evo_contract_items ci
    where ci.id = new.contract_item_id
      and ci.contract_id = v_contract_id;

    if found and public.evo_normalize_work_unit(v_contract_unit) = public.evo_normalize_work_unit(new.unit) then
      insert into public.project_position_prices
        (project_position_id, unit_price, price_basis, updated_at)
      values
        (new.id, v_price, case when v_vat_included then 'with_vat' else 'without_vat' end, now())
      on conflict (project_position_id)
      do update set
        unit_price = excluded.unit_price,
        price_basis = excluded.price_basis,
        updated_at = now();
      return new;
    end if;
  end if;

  if (tg_op = 'UPDATE' and old.contract_item_id is not null and new.contract_item_id is null)
     or lower(trim(coalesce(new.name,''))) ~ '^(fundore|kapse flat|pajisje ankoruese adss|pajisje ankoruese për flet|hallka|shtrënguese kablloje|spirale)$' then
    delete from public.project_position_prices where project_position_id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function public.evo_sync_project_position_contract_price() from public, anon, authenticated;
drop trigger if exists trg_evo_sync_project_position_contract_price on public.project_positions;
create trigger trg_evo_sync_project_position_contract_price
after insert or update of contract_item_id, project_id, unit, name
on public.project_positions
for each row execute function public.evo_sync_project_position_contract_price();


-- Backfill the same catalogue relationship for every existing project, not a single named project.
do $$
declare
  r record;
begin
  for r in
    select distinct project_id, item_name, category, unit
    from public.evo_gpon_expansion_records
    where lower(trim(coalesce(unit,''))) not in ('status','punë','shtrënguese')
      and item_name not ilike 'Statusi i segmentit%'
      and item_name not ilike 'Verifikimi i punëve%'
    order by project_id, item_name, unit
  loop
    perform public.evo_ensure_gpon_project_position(
      r.project_id,
      r.item_name,
      case lower(trim(coalesce(r.category,'')))
        when 'cable' then 'Kabllo'
        when 'joint' then 'Xhunta'
        when 'splice' then 'Spajsime'
        when 'fdb' then 'FDB'
        when 'ftb' then 'FTB'
        when 'splitter' then 'Splitter'
        when 'equipment' then 'Pajisje'
        when 'infrastructure' then 'Punë infrastrukturore'
        else coalesce(nullif(trim(r.category),''), 'Punë infrastrukturore')
      end,
      r.unit
    );
  end loop;
end;
$$;

-- Re-run the new resolver for every active project's existing unlinked positions.
update public.project_positions pp
set name = pp.name
where pp.contract_item_id is null
  and pp.is_active
  and exists (
    select 1 from public.projects p
    where p.id = pp.project_id and p.status = 'active' and p.contract_id is not null
  );

-- Resolve GPON report lines using each report's project contract. Never price included accessories by piece.
create or replace function public.evo_autolink_gpon_line_exact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_contract uuid;
  v_pos uuid;
  v_item uuid;
  v_count integer;
  v_name text;
  v_unit text;
  v_target_code text;
  v_contract_unit text;
begin
  select project_id into v_project
  from public.evo_gpon_reports
  where id = new.report_id;

  if v_project is null then
    raise exception 'Raporti GPON nuk u gjet.';
  end if;

  select contract_id into v_contract
  from public.projects
  where id = v_project;

  if v_contract is null then
    return new;
  end if;

  v_name := lower(regexp_replace(trim(coalesce(new.position_name,'')), '[[:space:]]+', ' ', 'g'));
  v_unit := public.evo_normalize_work_unit(new.unit);
  v_target_code := null;

  if new.position_id is null then
    select count(*), (array_agg(pp.id order by pp.created_at, pp.id))[1]
      into v_count, v_pos
    from public.project_positions pp
    where pp.project_id = v_project
      and lower(trim(pp.name)) = lower(trim(new.position_name))
      and public.evo_normalize_work_unit(pp.unit) = v_unit;
    if v_count = 1 then
      new.position_id := v_pos;
    end if;
  end if;

  if new.contract_item_id is null and new.position_id is not null then
    select pp.contract_item_id into v_item
    from public.project_positions pp
    where pp.id = new.position_id
      and pp.project_id = v_project;

    if found and v_item is not null then
      select ci.unit into v_contract_unit
      from public.evo_contract_items ci
      where ci.id = v_item
        and ci.contract_id = v_contract;
      if found and public.evo_normalize_work_unit(v_contract_unit) = v_unit then
        new.contract_item_id := v_item;
      end if;
    end if;
  end if;

  if new.contract_item_id is null and v_unit = 'm'
     and coalesce(new.category,'') ilike '%kabllo%'
     and v_name ~ '(adss|flet|flat)'
     and v_name ~ '(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)' then
    v_target_code := '32.0';
  elsif new.contract_item_id is null and v_unit = 'fije'
     and (v_name like '%spajsim%' or v_name like '%splaisim%' or v_name like '%splic%') then
    v_target_code := '41.0';
  elsif new.contract_item_id is null and v_unit = 'copë'
     and (v_name = 'fdb' or v_name like 'xhunt%' or v_name like 'xhuntë%') then
    v_target_code := '40.0';
  elsif new.contract_item_id is null and v_unit = 'copë'
     and v_name not like '%test%'
     and (coalesce(new.category,'') ilike '%splitter%' or v_name like '%splitter%' or v_name like 'montimi i %spl%') then
    v_target_code := '36.0';
  elsif new.contract_item_id is null and v_unit = 'm'
     and (v_name like 'kabllo indoor %' or v_name like 'kabllo e brendshme %') then
    v_target_code := '31.1';
  elsif new.contract_item_id is null and v_unit = 'fije'
     and (v_name like '%otdr%' or v_name like '%matja%optik%') then
    v_target_code := '45.0';
  elsif new.contract_item_id is null and v_unit = 'm'
     and v_name like '%dokumentacion%' then
    v_target_code := '46.0';
  elsif new.contract_item_id is null and v_unit = 'copë'
     and v_name like 'pastrimi i puset%' then
    v_target_code := '25.0';
  end if;

  if new.contract_item_id is null and v_target_code is not null then
    select count(*), (array_agg(ci.id order by ci.id))[1]
      into v_count, v_item
    from public.evo_contract_items ci
    where ci.contract_id = v_contract
      and ci.item_code = v_target_code
      and public.evo_normalize_work_unit(ci.unit) = v_unit;
    if v_count = 1 then
      new.contract_item_id := v_item;
    end if;
  end if;

  if new.contract_item_id is null then
    select count(*), (array_agg(ci.id order by ci.id))[1]
      into v_count, v_item
    from public.evo_contract_items ci
    where ci.contract_id = v_contract
      and lower(regexp_replace(trim(ci.description), '[[:space:]]+', ' ', 'g')) = v_name
      and public.evo_normalize_work_unit(ci.unit) = v_unit;
    if v_count = 1 then
      new.contract_item_id := v_item;
    end if;
  end if;

  if v_name ~ '^(fundore|kapse flat|pajisje ankoruese adss|pajisje ankoruese për flet|hallka|shtrënguese kablloje|spirale)$' then
    new.contract_item_id := null;
    new.unit_price := null;
    new.approved_unit_price := null;
  end if;

  return new;
end;
$$;

create or replace function public.evo_sync_gpon_billing_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item_id uuid;
  v_report_id uuid;
  v_project_id uuid;
  v_project_contract_id uuid;
  v_report_status text;
  v_contract_id uuid;
  v_existing_contract_id uuid;
  v_existing_ledger_item_id uuid;
  v_line_contract_item_id uuid;
  v_item_contract_id uuid;
  v_item_code text;
  v_description text;
  v_contract_unit text;
  v_quantity numeric;
  v_unit_price numeric;
  v_report_unit text;
begin
  if tg_op = 'DELETE' then
    v_item_id := old.id;
    v_report_id := old.report_id;
  else
    v_item_id := new.id;
    v_report_id := new.report_id;
  end if;

  select r.project_id, r.status, p.contract_id
    into v_project_id, v_report_status, v_project_contract_id
  from public.evo_gpon_reports r
  join public.projects p on p.id = r.project_id
  where r.id = v_report_id;

  if tg_op = 'DELETE' or v_project_id is null or v_report_status <> 'approved' then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = coalesce(voided_at, now())
     where source_module = 'gpon'
       and source_record_id = v_report_id
       and source_line_key = v_item_id::text
       and billing_status = 'posted';
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  select i.contract_item_id, i.approved_quantity, i.approved_unit_price, i.unit,
         ci.contract_id, ci.item_code, ci.description, ci.unit
    into v_line_contract_item_id, v_quantity, v_unit_price, v_report_unit,
         v_item_contract_id, v_item_code, v_description, v_contract_unit
  from public.evo_gpon_report_items i
  left join public.evo_contract_items ci on ci.id = i.contract_item_id
  where i.id = v_item_id;

  if v_line_contract_item_id is null or v_quantity is null or v_quantity <= 0
     or v_unit_price is null or v_item_contract_id is null
     or public.evo_normalize_work_unit(v_report_unit) <> public.evo_normalize_work_unit(v_contract_unit) then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = coalesce(voided_at, now())
     where source_module = 'gpon'
       and source_record_id = v_report_id
       and source_line_key = v_item_id::text
       and billing_status = 'posted';
    return new;
  end if;

  select contract_id, contract_item_id
    into v_existing_contract_id, v_existing_ledger_item_id
  from public.evo_billing_entries
  where source_module = 'gpon'
    and source_record_id = v_report_id
    and source_line_key = v_item_id::text;

  if found and v_existing_ledger_item_id = v_line_contract_item_id then
    -- Keep the original contract snapshot if the project's assigned contract changes later.
    v_contract_id := v_existing_contract_id;
  else
    if v_item_contract_id is distinct from v_project_contract_id then
      update public.evo_billing_entries
         set billing_status = 'void', voided_at = coalesce(voided_at, now())
       where source_module = 'gpon'
         and source_record_id = v_report_id
         and source_line_key = v_item_id::text
         and billing_status = 'posted';
      return new;
    end if;
    v_contract_id := v_item_contract_id;
  end if;

  insert into public.evo_billing_entries
    (source_module, source_record_id, source_line_key, project_id, contract_id,
     contract_item_id, item_code, description_snapshot, unit_snapshot,
     quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
  values
    ('gpon', v_report_id, v_item_id::text, v_project_id, v_contract_id,
     v_line_contract_item_id, v_item_code, v_description, v_contract_unit,
     v_quantity, v_unit_price, 'posted', now(), null)
  on conflict (source_module, source_record_id, source_line_key)
  do update set
    project_id = excluded.project_id,
    contract_id = excluded.contract_id,
    contract_item_id = excluded.contract_item_id,
    item_code = excluded.item_code,
    description_snapshot = excluded.description_snapshot,
    unit_snapshot = excluded.unit_snapshot,
    quantity = excluded.quantity,
    unit_price_snapshot = excluded.unit_price_snapshot,
    billing_status = 'posted',
    posted_at = case
      when public.evo_billing_entries.billing_status = 'posted' then public.evo_billing_entries.posted_at
      else now()
    end,
    voided_at = null;

  return new;
end;
$$;

create or replace function public.evo_sync_gpon_report_billing_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = coalesce(voided_at, now())
     where source_module = 'gpon'
       and source_record_id = old.id
       and billing_status = 'posted';
    return old;
  end if;

  if new.status <> 'approved' then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = coalesce(voided_at, now())
     where source_module = 'gpon'
       and source_record_id = new.id
       and billing_status = 'posted';
  elsif old.status is distinct from new.status then
    update public.evo_gpon_report_items
       set approved_quantity = coalesce(approved_quantity, quantity),
           approved_unit_price = coalesce(approved_unit_price, unit_price)
     where report_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.evo_autolink_gpon_line_exact() from public, anon, authenticated;
revoke all on function public.evo_sync_gpon_billing_entry() from public, anon, authenticated;
revoke all on function public.evo_sync_gpon_report_billing_status() from public, anon, authenticated;

drop trigger if exists trg_evo_sync_gpon_billing_entry on public.evo_gpon_report_items;
create trigger trg_evo_sync_gpon_billing_entry
after insert or update or delete on public.evo_gpon_report_items
for each row execute function public.evo_sync_gpon_billing_entry();

drop trigger if exists zzz_evo_sync_gpon_report_billing_status on public.evo_gpon_reports;
create trigger zzz_evo_sync_gpon_report_billing_status
after update of status or delete on public.evo_gpon_reports
for each row execute function public.evo_sync_gpon_report_billing_status();

-- Correct old incorrect links: included accessories are evidence, not billable pieces.
update public.evo_gpon_report_items
set contract_item_id = null, unit_price = null, approved_unit_price = null
where public.evo_normalize_work_unit(unit) = 'copë'
  and lower(trim(position_name)) in (
    'fundore','kapse flat','pajisje ankoruese adss',
    'pajisje ankoruese për flet','hallka','shtrënguese kablloje','spirale'
  );

-- Re-resolve all existing GPON report lines using the project's current contract and normalized units.
update public.evo_gpon_report_items
set position_id = position_id;

-- Keep approval quantities intact; fill only missing price snapshots from a confirmed tariff.
update public.evo_gpon_report_items i
set approved_quantity = coalesce(i.approved_quantity, i.quantity),
    approved_unit_price = coalesce(i.approved_unit_price, i.unit_price)
from public.evo_gpon_reports r
where r.id = i.report_id
  and r.status = 'approved'
  and (i.approved_quantity is null or (i.approved_unit_price is null and i.unit_price is not null));

-- Fire the idempotent ledger sync for every already-approved, already-priced GPON line.
update public.evo_gpon_report_items i
set approved_quantity = i.approved_quantity
from public.evo_gpon_reports r
where r.id = i.report_id
  and r.status = 'approved'
  and i.approved_quantity is not null;
