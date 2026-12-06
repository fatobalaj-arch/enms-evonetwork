-- Daily free-text report intelligence, contract-safe resolution and archive preservation.

create table if not exists public.evo_work_report_intelligence_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.work_reports(id) on delete cascade,
  line_no integer not null check (line_no > 0),
  source_text text not null,
  item_name text,
  quantity numeric,
  unit text,
  dimensions text,
  item_type text not null check (item_type in ('work','material','unknown')),
  matched_position_id uuid references public.work_positions(id) on delete set null,
  contract_item_id uuid references public.evo_contract_items(id) on delete set null,
  contract_item_code text,
  match_status text not null default 'needs_review' check (match_status in ('matched','needs_review','resolved')),
  match_reason text,
  unit_price_snapshot numeric check (unit_price_snapshot is null or unit_price_snapshot >= 0),
  line_total numeric check (line_total is null or line_total >= 0),
  created_by uuid not null references public.profiles(id) on delete restrict,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evo_work_report_intelligence_quantity_positive check (quantity is null or quantity > 0),
  constraint evo_work_report_intelligence_line_unique unique (report_id, line_no)
);

create index if not exists evo_work_report_intelligence_report_idx
  on public.evo_work_report_intelligence_items(report_id, line_no);
create index if not exists evo_work_report_intelligence_review_idx
  on public.evo_work_report_intelligence_items(report_id, match_status);

alter table public.evo_work_report_intelligence_items enable row level security;
alter table public.evo_work_report_intelligence_items replica identity full;
revoke all on public.evo_work_report_intelligence_items from anon;
revoke insert, update, delete on public.evo_work_report_intelligence_items from authenticated;
grant select on public.evo_work_report_intelligence_items to authenticated;
grant all on public.evo_work_report_intelligence_items to service_role;

drop policy if exists evo_work_report_intelligence_items_read on public.evo_work_report_intelligence_items;
create policy evo_work_report_intelligence_items_read
  on public.evo_work_report_intelligence_items
  for select
  to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.work_reports r
      where r.id = report_id
        and r.worker_id = (select auth.uid())
    )
  );

drop trigger if exists evo_work_report_intelligence_audit on public.evo_work_report_intelligence_items;
create trigger evo_work_report_intelligence_audit
  after insert or update or delete on public.evo_work_report_intelligence_items
  for each row
  execute function public.evo_capture_change_audit();

create or replace function public.evo_block_unresolved_report_intelligence()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_unresolved integer := 0;
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    select count(*) into v_unresolved
    from public.evo_work_report_intelligence_items i
    where i.report_id = new.id
      and i.match_status = 'needs_review';

    if v_unresolved > 0 then
      raise exception 'Raporti ka % rreshta që kërkojnë klasifikim. Zgjidhi para miratimit.', v_unresolved
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists evo_block_unresolved_intelligence_before_approval on public.work_reports;
create trigger evo_block_unresolved_intelligence_before_approval
  before update of status on public.work_reports
  for each row
  execute function public.evo_block_unresolved_report_intelligence();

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

    v_item_unit := case
      when lower(trim(v_item.unit)) in ('m','meter','metra','metër','metre','meters') then 'm'
      when lower(trim(v_item.unit)) in ('cope','copë','copa','pcs','pc','njësi','njesi') then 'cope'
      when lower(trim(v_item.unit)) in ('fije','fiber','fibers','fibre','fibra','f') then 'fije'
      else regexp_replace(lower(trim(v_item.unit)), '\s+', '', 'g')
    end;
    v_position_unit := case
      when lower(trim(coalesce(v_position.unit,''))) in ('m','meter','metra','metër','metre','meters') then 'm'
      when lower(trim(coalesce(v_position.unit,''))) in ('cope','copë','copa','pcs','pc','njësi','njesi') then 'cope'
      when lower(trim(coalesce(v_position.unit,''))) in ('fije','fiber','fibers','fibre','fibra','f') then 'fije'
      else regexp_replace(lower(trim(coalesce(v_position.unit,''))), '\s+', '', 'g')
    end;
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

    v_contract_unit := case
      when lower(trim(v_contract_item.unit)) in ('m','meter','metra','metër','metre','meters') then 'm'
      when lower(trim(v_contract_item.unit)) in ('cope','copë','copa','pcs','pc','njësi','njesi') then 'cope'
      when lower(trim(v_contract_item.unit)) in ('fije','fiber','fibers','fibre','fibra','f') then 'fije'
      else regexp_replace(lower(trim(v_contract_item.unit)), '\s+', '', 'g')
    end;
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
          unit = v_position.unit,
          description = left(concat_ws('; ', nullif(v_existing_description,''), v_item.source_text), 1000),
          contract_item_id = v_contract_item.id,
          unit_price = v_contract_item.unit_price
      where id = v_existing_id;
    else
      insert into public.work_report_items(
        report_id, position_id, quantity, unit, description, contract_item_id, unit_price
      ) values (
        v_item.report_id, v_position.id, v_item.quantity, v_position.unit,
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

create or replace function private.evo_reset_work_reports(p_period_label text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_report_count integer := 0;
  v_item_count integer := 0;
  v_intelligence_item_count integer := 0;
  v_data jsonb;
  v_period text := left(trim(coalesce(p_period_label, 'Mbyllje mujore')), 80);
begin
  if v_admin is null or not exists (
    select 1 from public.profiles
    where id = v_admin and role = 'admin' and is_active is distinct from false
  ) then
    raise exception 'Vetëm administratori aktiv mund ta kryejë reset-in.';
  end if;

  perform id from public.work_reports for update;
  select count(*) into v_report_count from public.work_reports;
  select count(*) into v_item_count from public.work_report_items;
  select count(*) into v_intelligence_item_count from public.evo_work_report_intelligence_items;

  if v_report_count = 0 then
    return jsonb_build_object('ok',true,'report_count',0,'item_count',0,'intelligence_item_count',0,'message','Nuk ka punime aktive për t’u pastruar.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'report', to_jsonb(r),
        'items', coalesce((select jsonb_agg(to_jsonb(i)) from public.work_report_items i where i.report_id = r.id), '[]'::jsonb),
        'intelligence_items', coalesce((select jsonb_agg(to_jsonb(ii) order by ii.line_no) from public.evo_work_report_intelligence_items ii where ii.report_id = r.id), '[]'::jsonb)
      )
      order by r.report_date, r.created_at
    ),
    '[]'::jsonb
  )
  into v_data
  from public.work_reports r;

  insert into public.work_reports_archive(period_label,report_count,item_count,archived_by,archive_data)
  values(v_period,v_report_count,v_item_count,v_admin,v_data);

  delete from public.work_report_items where true;
  delete from public.work_reports where true;

  return jsonb_build_object(
    'ok',true,
    'report_count',v_report_count,
    'item_count',v_item_count,
    'intelligence_item_count',v_intelligence_item_count,
    'period_label',v_period
  );
end;
$function$;

do $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'evo_work_report_intelligence_items'
     ) then
    alter publication supabase_realtime add table public.evo_work_report_intelligence_items;
  end if;
end;
$publication$;
