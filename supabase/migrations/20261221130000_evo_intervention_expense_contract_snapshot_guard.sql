-- Preserve the contract snapshot captured when an intervention expense report was submitted.
-- Approval must never silently re-price an older report using the project's current contract.
begin;

-- Keep the director-assigned destination project referentially valid.
do $constraint$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.evo_priority_tasks'::regclass
      and conname = 'evo_priority_tasks_target_project_id_fkey'
  ) then
    alter table public.evo_priority_tasks
      add constraint evo_priority_tasks_target_project_id_fkey
      foreign key (target_project_id)
      references public.projects(id)
      on delete restrict
      not valid;
  end if;
end;
$constraint$;

alter table public.evo_priority_tasks
  validate constraint evo_priority_tasks_target_project_id_fkey;

create or replace function public.evo_submit_priority_intervention_expense_report(
  p_task_id uuid,
  p_worker_id uuid,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
  v_total numeric(14,2);
  v_count integer;
begin
  if p_task_id is null or p_worker_id is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 100 then
    raise exception 'Raporti i shpenzimeve duhet të ketë 1 deri në 100 pozicione.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_worker_id and role = 'worker' and is_active is distinct from false
  ) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_task from public.evo_priority_tasks
  where id = p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Vetëm punëtori që e ka marrë intervenimin mund të dërgojë shpenzime.';
  end if;
  if not v_task.is_active then
    raise exception 'Intervenimi është mbyllur; raporti i shpenzimeve duhet të dërgohet para mbylljes.';
  end if;
  if v_task.target_project_id is null then
    raise exception 'Intervenimi nuk është lidhur me projektin e punës nga drejtori. Raporti financiar nuk mund të llogaritet.';
  end if;

  select * into v_project from public.projects where id = v_task.target_project_id;
  if not found or v_project.contract_id is null then
    raise exception 'Projekti nuk ka kontratë të lidhur.';
  end if;
  if not exists (
    select 1 from public.evo_contracts c
    where c.id = v_project.contract_id and c.status = 'active'
  ) then
    raise exception 'Kontrata e projektit nuk është aktive.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
    left join public.work_positions wp
      on wp.id = x.position_id and wp.is_active is distinct from false
    left join public.evo_catalog_contract_mappings m
      on m.catalog_item_id = wp.source_catalog_id and m.contract_id = v_project.contract_id
    left join public.evo_contract_items ci
      on ci.id = m.contract_item_id and ci.contract_id = v_project.contract_id
    where wp.id is null
       or wp.source_catalog_id is null
       or ci.id is null
       or lower(trim(coalesce(x.unit,''))) <> lower(trim(coalesce(ci.unit,'')))
       or lower(trim(coalesce(wp.unit,''))) <> lower(trim(coalesce(ci.unit,'')))
  ) then
    raise exception 'Një pozicion nuk ka lidhje të vlefshme me kontratën e projektit ose njësia nuk përputhet. Raporti nuk u dërgua.';
  end if;

  select count(*) into v_count
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text);
  if v_count <> jsonb_array_length(p_items) then
    raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.';
  end if;

  if (
    select count(distinct x.position_id)
    from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
  ) <> v_count then
    raise exception 'I njëjti pozicion është shtuar më shumë se një herë. Bashko sasitë në një rresht.';
  end if;

  select id into v_report_id
  from public.evo_intervention_expense_reports
  where priority_task_id = p_task_id;
  if v_report_id is not null then
    return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',true);
  end if;

  select round(sum(x.quantity * ci.unit_price),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
  join public.work_positions wp on wp.id=x.position_id
  join public.evo_catalog_contract_mappings m
    on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci
    on ci.id=m.contract_item_id and ci.contract_id=v_project.contract_id;

  insert into public.evo_intervention_expense_reports
    (priority_task_id,worker_id,status,calculated_total,contract_id)
  values (p_task_id,p_worker_id,'pending',coalesce(v_total,0),v_project.contract_id)
  returning id into v_report_id;

  insert into public.evo_intervention_expense_report_items
    (report_id,position_id,quantity,unit,description,contract_item_id,
     contract_item_code_snapshot,contract_description_snapshot,unit_price_snapshot)
  select v_report_id,x.position_id,x.quantity,trim(x.unit),
         left(coalesce(x.description,''),1000),ci.id,ci.item_code,
         ci.description,ci.unit_price
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
  join public.work_positions wp on wp.id=x.position_id
  join public.evo_catalog_contract_mappings m
    on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci
    on ci.id=m.contract_item_id and ci.contract_id=v_project.contract_id;

  return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',false);
end;
$;

revoke all on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) to service_role;

create or replace function public.evo_review_intervention_expense_report(
  p_report_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_report public.evo_intervention_expense_reports%rowtype;
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_missing integer;
  v_posted integer := 0;
begin
  if p_report_id is null or p_admin_id is null
     or p_decision not in ('approved','rejected')
     or length(coalesce(p_note,'')) > 2000 then
    raise exception 'Vendimi ose të dhënat e verifikimit nuk janë të vlefshme.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'admin' and is_active is distinct from false
  ) then
    raise exception 'Vetëm administratori aktiv mund të verifikojë raportin.';
  end if;

  select * into v_report
  from public.evo_intervention_expense_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Raporti nuk u gjet.';
  end if;

  if v_report.status in ('approved','rejected') then
    return jsonb_build_object('ok',true,'already_reviewed',true,'status',v_report.status);
  end if;

  if p_decision = 'rejected' then
    update public.evo_intervention_expense_reports
    set status = 'rejected',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_note = nullif(trim(coalesce(p_note,'')),''),
        updated_at = now()
    where id = p_report_id;

    return jsonb_build_object('ok',true,'status','rejected','billing_posted',0);
  end if;

  -- Legacy reports without a captured contract cannot be safely priced retroactively.
  if v_report.contract_id is null then
    update public.evo_intervention_expense_reports
    set status = 'review_required',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_note = 'Raporti nuk ka kontratë të ruajtur në momentin e dorëzimit. Kërkohet verifikim manual; nuk përdoret kontrata aktuale e projektit.',
        updated_at = now()
    where id = p_report_id;

    return jsonb_build_object('ok',true,'status','review_required','billing_posted',0,'reason','missing_contract_snapshot');
  end if;

  select * into v_task
  from public.evo_priority_tasks
  where id = v_report.priority_task_id;

  select * into v_project
  from public.projects
  where id = v_task.target_project_id;

  if v_task.id is null or v_project.id is null then
    update public.evo_intervention_expense_reports
    set status = 'review_required',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_note = 'Mungon lidhja me projektin burimor. Lidhja financiare kërkon verifikim manual.',
        updated_at = now()
    where id = p_report_id;

    return jsonb_build_object('ok',true,'status','review_required','billing_posted',0);
  end if;

  if not exists (
    select 1 from public.evo_contracts
    where id = v_report.contract_id
  ) then
    update public.evo_intervention_expense_reports
    set status = 'review_required',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_note = 'Kontrata e ruajtur në raport nuk u gjet. Nuk përdoret kontrata aktuale e projektit.',
        updated_at = now()
    where id = p_report_id;

    return jsonb_build_object('ok',true,'status','review_required','billing_posted',0,'reason','contract_snapshot_not_found');
  end if;

  -- Existing contract_item_id values are authoritative snapshots. Only legacy rows
  -- without that ID may be resolved through a unique mapping in the saved contract.
  select count(*) into v_missing
  from public.evo_intervention_expense_report_items i
  left join public.work_positions wp
    on wp.id = i.position_id
  left join public.evo_contract_items saved_ci
    on saved_ci.id = i.contract_item_id
   and saved_ci.contract_id = v_report.contract_id
  left join lateral (
    select count(*) as matches
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci
      on ci.id = m.contract_item_id
     and ci.contract_id = v_report.contract_id
    where m.catalog_item_id = wp.source_catalog_id
      and m.contract_id = v_report.contract_id
      and lower(trim(ci.unit)) = lower(trim(wp.unit))
      and lower(trim(wp.unit)) = lower(trim(i.unit))
      and ci.unit_price is not null
  ) mapped on true
  where i.report_id = p_report_id
    and (
      wp.id is null
      or (
        i.contract_item_id is null
        and (wp.source_catalog_id is null or coalesce(mapped.matches,0) <> 1)
      )
      or (
        i.contract_item_id is not null
        and (
          saved_ci.id is null
          or lower(trim(saved_ci.unit)) <> lower(trim(i.unit))
          or lower(trim(saved_ci.unit)) <> lower(trim(wp.unit))
          or (
            (i.unit_price_snapshot is null or i.unit_price_snapshot = 0)
            and saved_ci.unit_price is null
          )
        )
      )
    );

  if v_missing > 0 then
    update public.evo_intervention_expense_reports
    set status = 'review_required',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_note = 'Një ose më shumë pozicione nuk kanë lidhje unike me kontratën e ruajtur ose njësia nuk përputhet. Kërkohet verifikim manual.',
        updated_at = now()
    where id = p_report_id;

    return jsonb_build_object('ok',true,'status','review_required','unmapped_lines',v_missing,'billing_posted',0);
  end if;

  -- Resolve only legacy rows that have no saved contract item ID.
  update public.evo_intervention_expense_report_items i
  set contract_item_id = ci.id,
      contract_item_code_snapshot = coalesce(nullif(i.contract_item_code_snapshot,''),ci.item_code),
      contract_description_snapshot = coalesce(nullif(i.contract_description_snapshot,''),ci.description),
      unit_price_snapshot = case
        when i.unit_price_snapshot is null or i.unit_price_snapshot = 0 then ci.unit_price
        else i.unit_price_snapshot
      end
  from public.work_positions wp
  join public.evo_catalog_contract_mappings m
    on m.catalog_item_id = wp.source_catalog_id
   and m.contract_id = v_report.contract_id
  join public.evo_contract_items ci
    on ci.id = m.contract_item_id
   and ci.contract_id = v_report.contract_id
   and lower(trim(ci.unit)) = lower(trim(wp.unit))
  where i.report_id = p_report_id
    and i.contract_item_id is null
    and wp.id = i.position_id
    and lower(trim(wp.unit)) = lower(trim(i.unit))
    and ci.unit_price is not null
    and (
      select count(*)
      from public.evo_catalog_contract_mappings m2
      join public.evo_contract_items ci2
        on ci2.id = m2.contract_item_id
       and ci2.contract_id = v_report.contract_id
      where m2.catalog_item_id = wp.source_catalog_id
        and m2.contract_id = v_report.contract_id
        and lower(trim(ci2.unit)) = lower(trim(wp.unit))
        and lower(trim(wp.unit)) = lower(trim(i.unit))
        and ci2.unit_price is not null
    ) = 1;

  -- Backfill only missing snapshots from the exact saved contract item.
  update public.evo_intervention_expense_report_items i
  set contract_item_code_snapshot = coalesce(nullif(i.contract_item_code_snapshot,''),ci.item_code),
      contract_description_snapshot = coalesce(nullif(i.contract_description_snapshot,''),ci.description),
      unit_price_snapshot = case
        when i.unit_price_snapshot is null or i.unit_price_snapshot = 0 then ci.unit_price
        else i.unit_price_snapshot
      end
  from public.evo_contract_items ci
  where i.report_id = p_report_id
    and i.contract_item_id = ci.id
    and ci.contract_id = v_report.contract_id;

  update public.evo_intervention_expense_reports
  set calculated_total = (
        select coalesce(round(sum(i.quantity * i.unit_price_snapshot),2),0)
        from public.evo_intervention_expense_report_items i
        where i.report_id = p_report_id
      ),
      updated_at = now()
  where id = p_report_id;

  -- Post using the report's saved contract and saved line snapshots, never
  -- the project's current contract or mutable catalogue descriptions/prices.
  insert into public.evo_billing_entries
    (source_module,source_record_id,source_line_key,project_id,contract_id,contract_item_id,item_code,
     description_snapshot,unit_snapshot,quantity,unit_price_snapshot,billing_status)
  select 'intervention_expense',
         v_report.id,
         i.id::text,
         v_project.id,
         v_report.contract_id,
         i.contract_item_id,
         i.contract_item_code_snapshot,
         i.contract_description_snapshot,
         i.unit,
         i.quantity,
         i.unit_price_snapshot,
         'posted'
  from public.evo_intervention_expense_report_items i
  join public.evo_contract_items ci
    on ci.id = i.contract_item_id
   and ci.contract_id = v_report.contract_id
  where i.report_id = p_report_id
    and i.contract_item_id is not null
    and i.unit_price_snapshot is not null
    and i.unit_price_snapshot > 0
  on conflict (source_module,source_record_id,source_line_key) do nothing;

  get diagnostics v_posted = row_count;

  update public.evo_intervention_expense_reports
  set status = 'approved',
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_note = nullif(trim(coalesce(p_note,'')),''),
      updated_at = now()
  where id = p_report_id;

  return jsonb_build_object('ok',true,'status','approved','billing_posted',v_posted);
end;
$function$;

revoke all on function public.evo_review_intervention_expense_report(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.evo_review_intervention_expense_report(uuid,uuid,text,text) to service_role;

-- Workers submit expense reports through the authenticated server API; they do not
-- need direct SELECT access to internal price snapshots or calculated totals.
drop policy if exists evo_intervention_expense_reports_realtime_read
  on public.evo_intervention_expense_reports;
create policy evo_intervention_expense_reports_admin_read
  on public.evo_intervention_expense_reports
  for select to authenticated
  using (private.is_admin());

drop policy if exists evo_intervention_expense_report_items_realtime_read
  on public.evo_intervention_expense_report_items;
create policy evo_intervention_expense_report_items_admin_read
  on public.evo_intervention_expense_report_items
  for select to authenticated
  using (private.is_admin());

-- Internal report intelligence contains contract IDs and unit-price snapshots.
-- Workers submit the source report; analysis and reconciliation remain admin-only.
drop policy if exists evo_work_report_intelligence_items_read
  on public.evo_work_report_intelligence_items;
create policy evo_work_report_intelligence_items_admin_read
  on public.evo_work_report_intelligence_items
  for select to authenticated
  using (private.is_admin());

-- Preserve the existing admin-only SECURITY DEFINER view and add the subproject
-- field required by the admin report list before removing table-wide SELECT.
create or replace view public.evo_admin_work_reports
with (security_barrier=true,security_invoker=true)
as
select id,worker_id,project_id,report_date,description,status,reviewed_by,reviewed_at,
       review_note,created_at,client_submission_id,source_intervention_task_id,
       calculated_total,project_subproject_id
from private.evo_admin_list_work_reports();

grant select on public.evo_admin_work_reports to authenticated;

-- Workers may read their own report fields, but never the calculated financial total.
revoke select on table public.work_reports from authenticated;
revoke select (calculated_total) on table public.work_reports from authenticated;
grant select (
  id,worker_id,project_id,report_date,description,status,created_at,
  client_submission_id,source_intervention_task_id
) on table public.work_reports to authenticated;

-- Safe realtime feeds preserve the existing worker refresh behavior without
-- publishing report prices, internal notes, or intervention target project IDs.
create table if not exists public.evo_worker_report_status_feed (
  report_id uuid primary key references public.work_reports(id) on delete cascade,
  worker_id uuid not null,
  status text,
  report_date date,
  updated_at timestamptz not null default now()
);
create index if not exists evo_worker_report_status_feed_worker_idx
  on public.evo_worker_report_status_feed(worker_id,updated_at desc);
alter table public.evo_worker_report_status_feed enable row level security;
drop policy if exists evo_worker_report_status_feed_read on public.evo_worker_report_status_feed;
create policy evo_worker_report_status_feed_read
  on public.evo_worker_report_status_feed
  for select to authenticated
  using (worker_id=auth.uid() or private.is_admin());
revoke all on table public.evo_worker_report_status_feed from anon,authenticated;
grant select on table public.evo_worker_report_status_feed to authenticated;

create table if not exists public.evo_worker_priority_task_feed (
  task_id uuid primary key references public.evo_priority_tasks(id) on delete cascade,
  is_active boolean not null default true,
  claimed_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.evo_worker_priority_task_feed enable row level security;
drop policy if exists evo_worker_priority_task_feed_read on public.evo_worker_priority_task_feed;
create policy evo_worker_priority_task_feed_read
  on public.evo_worker_priority_task_feed
  for select to authenticated
  using (is_active or claimed_by=auth.uid() or private.is_admin());
revoke all on table public.evo_worker_priority_task_feed from anon,authenticated;
grant select on table public.evo_worker_priority_task_feed to authenticated;

create or replace function private.evo_sync_worker_report_status_feed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
begin
  if tg_op='DELETE' then
    delete from public.evo_worker_report_status_feed where report_id=old.id;
    return old;
  end if;
  insert into public.evo_worker_report_status_feed(report_id,worker_id,status,report_date,updated_at)
  values(new.id,new.worker_id,new.status,new.report_date,pg_catalog.clock_timestamp())
  on conflict(report_id) do update set
    worker_id=excluded.worker_id,status=excluded.status,
    report_date=excluded.report_date,updated_at=excluded.updated_at;
  return new;
end;
$;
revoke all on function private.evo_sync_worker_report_status_feed() from public,anon,authenticated;

create or replace function private.evo_touch_worker_report_status_feed_from_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
declare
  v_old_report_id uuid;
  v_new_report_id uuid;
begin
  if tg_op='DELETE' then
    v_old_report_id:=old.report_id;
  elsif tg_op='UPDATE' then
    v_old_report_id:=old.report_id;
    v_new_report_id:=new.report_id;
  else
    v_new_report_id:=new.report_id;
  end if;
  if v_old_report_id is not null then
    update public.evo_worker_report_status_feed
       set updated_at=pg_catalog.clock_timestamp()
     where report_id=v_old_report_id;
  end if;
  if v_new_report_id is not null and v_new_report_id is distinct from v_old_report_id then
    update public.evo_worker_report_status_feed
       set updated_at=pg_catalog.clock_timestamp()
     where report_id=v_new_report_id;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$;
revoke all on function private.evo_touch_worker_report_status_feed_from_item() from public,anon,authenticated;

create or replace function private.evo_sync_worker_priority_task_feed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
begin
  if tg_op='DELETE' then
    delete from public.evo_worker_priority_task_feed where task_id=old.id;
    return old;
  end if;
  insert into public.evo_worker_priority_task_feed(task_id,is_active,claimed_by,updated_at)
  values(new.id,new.is_active,new.claimed_by,pg_catalog.clock_timestamp())
  on conflict(task_id) do update set
    is_active=excluded.is_active,claimed_by=excluded.claimed_by,updated_at=excluded.updated_at;
  return new;
end;
$;
revoke all on function private.evo_sync_worker_priority_task_feed() from public,anon,authenticated;

-- Seed the feeds so later line-item/task updates always produce a safe event.
insert into public.evo_worker_report_status_feed(report_id,worker_id,status,report_date,updated_at)
select id,worker_id,status,report_date,pg_catalog.clock_timestamp()
from public.work_reports
on conflict(report_id) do update set
  worker_id=excluded.worker_id,status=excluded.status,
  report_date=excluded.report_date,updated_at=excluded.updated_at;

insert into public.evo_worker_priority_task_feed(task_id,is_active,claimed_by,updated_at)
select id,is_active,claimed_by,pg_catalog.clock_timestamp()
from public.evo_priority_tasks
on conflict(task_id) do update set
  is_active=excluded.is_active,claimed_by=excluded.claimed_by,updated_at=excluded.updated_at;

drop trigger if exists evo_worker_report_status_feed_sync on public.work_reports;
create trigger evo_worker_report_status_feed_sync
  after insert or update or delete on public.work_reports
  for each row execute function private.evo_sync_worker_report_status_feed();
drop trigger if exists evo_worker_report_status_feed_item_touch on public.work_report_items;
create trigger evo_worker_report_status_feed_item_touch
  after insert or update or delete on public.work_report_items
  for each row execute function private.evo_touch_worker_report_status_feed_from_item();
drop trigger if exists evo_worker_priority_task_feed_sync on public.evo_priority_tasks;
create trigger evo_worker_priority_task_feed_sync
  after insert or update or delete on public.evo_priority_tasks
  for each row execute function private.evo_sync_worker_priority_task_feed();

do $
begin
  if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='evo_worker_report_status_feed') then
      execute 'alter publication supabase_realtime add table public.evo_worker_report_status_feed';
    end if;
    if not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='evo_worker_priority_task_feed') then
      execute 'alter publication supabase_realtime add table public.evo_worker_priority_task_feed';
    end if;
  end if;
end
$;

-- GPON reports and review history are API-only; workers receive a safe status feed.
create table if not exists public.evo_worker_gpon_report_feed (
  report_id uuid primary key references public.evo_gpon_reports(id) on delete cascade,
  worker_id uuid not null,
  status text,
  report_date date,
  updated_at timestamptz not null default now()
);
create index if not exists evo_worker_gpon_report_feed_worker_idx
  on public.evo_worker_gpon_report_feed(worker_id,updated_at desc);
alter table public.evo_worker_gpon_report_feed enable row level security;
drop policy if exists evo_worker_gpon_report_feed_read on public.evo_worker_gpon_report_feed;
create policy evo_worker_gpon_report_feed_read
  on public.evo_worker_gpon_report_feed
  for select to authenticated
  using (worker_id=auth.uid() or private.is_admin());
revoke all on table public.evo_worker_gpon_report_feed from anon,authenticated;
grant select on table public.evo_worker_gpon_report_feed to authenticated;

create or replace function private.evo_sync_worker_gpon_report_feed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
begin
  if tg_op='DELETE' then
    delete from public.evo_worker_gpon_report_feed where report_id=old.id;
    return old;
  end if;
  insert into public.evo_worker_gpon_report_feed(report_id,worker_id,status,report_date,updated_at)
  values(new.id,new.submitted_by,new.status,new.report_date,pg_catalog.clock_timestamp())
  on conflict(report_id) do update set
    worker_id=excluded.worker_id,status=excluded.status,
    report_date=excluded.report_date,updated_at=excluded.updated_at;
  return new;
end;
$;
revoke all on function private.evo_sync_worker_gpon_report_feed() from public,anon,authenticated;

create or replace function private.evo_touch_worker_gpon_report_feed_from_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
declare
  v_old_report_id uuid;
  v_new_report_id uuid;
begin
  if tg_op='DELETE' then
    v_old_report_id:=old.report_id;
  elsif tg_op='UPDATE' then
    v_old_report_id:=old.report_id;
    v_new_report_id:=new.report_id;
  else
    v_new_report_id:=new.report_id;
  end if;
  if v_old_report_id is not null then
    update public.evo_worker_gpon_report_feed
       set updated_at=pg_catalog.clock_timestamp()
     where report_id=v_old_report_id;
  end if;
  if v_new_report_id is not null and v_new_report_id is distinct from v_old_report_id then
    update public.evo_worker_gpon_report_feed
       set updated_at=pg_catalog.clock_timestamp()
     where report_id=v_new_report_id;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$;
revoke all on function private.evo_touch_worker_gpon_report_feed_from_item() from public,anon,authenticated;

insert into public.evo_worker_gpon_report_feed(report_id,worker_id,status,report_date,updated_at)
select id,submitted_by,status,report_date,pg_catalog.clock_timestamp()
from public.evo_gpon_reports
on conflict(report_id) do update set
  worker_id=excluded.worker_id,status=excluded.status,
  report_date=excluded.report_date,updated_at=excluded.updated_at;

drop trigger if exists evo_worker_gpon_report_feed_sync on public.evo_gpon_reports;
create trigger evo_worker_gpon_report_feed_sync
  after insert or update or delete on public.evo_gpon_reports
  for each row execute function private.evo_sync_worker_gpon_report_feed();
drop trigger if exists evo_worker_gpon_report_feed_item_touch on public.evo_gpon_report_items;
create trigger evo_worker_gpon_report_feed_item_touch
  after insert or update or delete on public.evo_gpon_report_items
  for each row execute function private.evo_touch_worker_gpon_report_feed_from_item();

do $
begin
  if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='evo_worker_gpon_report_feed') then
      execute 'alter publication supabase_realtime add table public.evo_worker_gpon_report_feed';
    end if;
  end if;
end
$;

revoke all privileges on table public.evo_gpon_reports from anon,authenticated;
revoke all privileges on table public.evo_gpon_report_items from anon,authenticated;
revoke select (id,report_id,position_id,position_code,position_name,category,unit,quantity,approved_quantity,offered_quantity,note,source_report_item_id,created_at) on table public.evo_gpon_report_items from authenticated;
revoke all privileges on table public.evo_gpon_report_events from anon,authenticated;
revoke all privileges on table public.evo_gpon_finalizations from anon,authenticated;

-- Material stock is changed only by immutable movements; movement prices always
-- snapshot the catalog price and cannot be supplied/overridden by the caller.
create or replace function public.evo_apply_material_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
declare
  v_stock numeric(14,3);
  v_unit text;
  v_active boolean;
  v_price numeric(14,4);
  v_project_status text;
  v_worker_role text;
  v_worker_active boolean;
begin
  if not private.is_admin() then
    raise exception 'Vetëm administratori mund të regjistrojë lëvizje të materialeve.';
  end if;
  select current_stock,unit,is_active,unit_price
    into v_stock,v_unit,v_active,v_price
    from public.evo_materials
   where id=new.material_id
   for update;
  if not found then raise exception 'Materiali nuk u gjet.'; end if;
  if not v_active then raise exception 'Materiali është joaktiv.'; end if;
  if pg_catalog.lower(pg_catalog.btrim(v_unit))<>pg_catalog.lower(pg_catalog.btrim(new.unit)) then
    raise exception 'Njësia nuk përputhet me katalogun e materialeve.';
  end if;
  if new.project_id is not null then
    select status into v_project_status from public.projects where id=new.project_id;
    if not found then raise exception 'Projekti nuk u gjet.'; end if;
    if new.movement_type<>'return' and v_project_status<>'active' then
      raise exception 'Lëvizjet e reja mund të lidhen vetëm me projekt aktiv.';
    end if;
  end if;
  if new.worker_id is not null then
    select role,is_active into v_worker_role,v_worker_active from public.profiles where id=new.worker_id;
    if not found or v_worker_role<>'worker' then raise exception 'Përzgjedh punëtor valid.'; end if;
    if new.movement_type='out' and v_worker_active is not true then
      raise exception 'Materiali nuk mund t’i jepet një punëtori joaktiv.';
    end if;
    if new.movement_type='in' then
      raise exception 'Për hyrje në depo nuk caktohet punëtor.';
    end if;
  end if;
  -- Ignore any caller-supplied price: the movement captures the catalog price.
  new.unit_price:=v_price;
  if new.movement_type='out' and v_stock<new.quantity then
    raise exception 'Stoku nuk mjafton. Gjendja aktuale: % %.',v_stock,v_unit;
  end if;
  if new.movement_type in ('in','return') then
    update public.evo_materials
       set current_stock=current_stock+new.quantity,updated_at=pg_catalog.now()
     where id=new.material_id;
  else
    update public.evo_materials
       set current_stock=current_stock-new.quantity,updated_at=pg_catalog.now()
     where id=new.material_id;
  end if;
  return new;
end;
$;

-- Create a material and its opening-stock movement in one transaction.
create or replace function public.evo_create_material_with_opening_stock(
  p_name text,
  p_category text,
  p_sku text,
  p_unit text,
  p_unit_price numeric,
  p_min_stock numeric,
  p_opening_stock numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $
declare
  v_material_id uuid;
begin
  if not private.is_admin() then raise exception 'Vetëm administratori mund të regjistrojë materiale.'; end if;
  if p_name is null or pg_catalog.char_length(pg_catalog.btrim(p_name))<2 or pg_catalog.char_length(pg_catalog.btrim(p_name))>160 then
    raise exception 'Emri i materialit duhet të ketë 2–160 karaktere.';
  end if;
  if p_category is null or pg_catalog.char_length(pg_catalog.btrim(p_category))<2 or pg_catalog.char_length(pg_catalog.btrim(p_category))>80 then
    raise exception 'Kategoria duhet të ketë 2–80 karaktere.';
  end if;
  if p_unit is null or pg_catalog.char_length(pg_catalog.btrim(p_unit))<1 or pg_catalog.char_length(pg_catalog.btrim(p_unit))>30 then
    raise exception 'Njësia nuk është valide.';
  end if;
  if p_unit_price is null or p_unit_price<0 or p_min_stock is null or p_min_stock<0 or p_opening_stock is null or p_opening_stock<0 then
    raise exception 'Çmimi dhe sasitë nuk mund të jenë negative ose bosh.';
  end if;
  insert into public.evo_materials(name,category,sku,unit,unit_price,min_stock,created_by)
  values(pg_catalog.btrim(p_name),pg_catalog.btrim(p_category),nullif(pg_catalog.btrim(coalesce(p_sku,'')),''),pg_catalog.btrim(p_unit),p_unit_price,p_min_stock,auth.uid())
  returning id into v_material_id;
  if p_opening_stock>0 then
    insert into public.evo_material_movements(material_id,movement_type,quantity,unit,unit_price,note,created_by)
    values(v_material_id,'in',p_opening_stock,pg_catalog.btrim(p_unit),p_unit_price,'Gjendja fillestare',auth.uid());
  end if;
  return v_material_id;
end;
$;
revoke all on function public.evo_create_material_with_opening_stock(text,text,text,text,numeric,numeric,numeric) from public,anon;
grant execute on function public.evo_create_material_with_opening_stock(text,text,text,text,numeric,numeric,numeric) to authenticated;

-- Prevent direct stock edits and direct material creation outside the atomic RPC.
revoke insert on table public.evo_materials from authenticated;
revoke update on table public.evo_materials from authenticated;
grant update (unit_price,updated_at) on table public.evo_materials to authenticated;
revoke update,delete on table public.evo_material_movements from authenticated;

-- The atomic intervention completion RPC must enforce the director-assigned
-- target project and keep parsed intelligence lines consistent with contract data.
do $
declare
  v_definition text;
  v_old_target text := $old$  if v_task.claimed_by is distinct from p_worker_id then$old$;
  v_new_target text := $new$  if v_task.target_project_id is null or v_task.target_project_id is distinct from p_project_id then
    raise exception 'Projekti i raportit nuk përputhet me projektin e caktuar nga drejtori.';
  end if;

  if v_task.claimed_by is distinct from p_worker_id then$new$;
  v_old_intelligence text := $old2$  v_date:=coalesce((v_now at time zone 'Europe/Belgrade')::date,v_task.due_date);$old2$;
  v_new_intelligence text := $new2$  if v_intelligence_count>0 and exists(
    select 1
    from jsonb_array_elements(p_intelligence_items) as e(line)
    left join public.work_positions wp
      on wp.id=nullif(e.line->>'matched_position_id','')::uuid
    left join public.evo_catalog_contract_mappings m
      on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
    left join public.evo_contract_items ci
      on ci.id=m.contract_item_id and ci.contract_id=v_project.contract_id
    where e.line->>'item_type'='work'
      and e.line->>'match_status' in ('matched','resolved')
      and (
        wp.id is null
        or ci.id is null
        or ci.id::text is distinct from e.line->>'contract_item_id'
        or ci.unit_price is distinct from nullif(e.line->>'unit_price_snapshot','')::numeric
        or public.evo_normalize_report_unit(ci.unit) is distinct from public.evo_normalize_report_unit(e.line->>'unit')
        or nullif(e.line->>'quantity','') is null
        or round((e.line->>'quantity')::numeric*ci.unit_price,2) is distinct from nullif(e.line->>'line_total','')::numeric
        or not exists(
          select 1
          from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
          where x.position_id=wp.id
            and x.quantity=(e.line->>'quantity')::numeric
            and public.evo_normalize_report_unit(x.unit)=public.evo_normalize_report_unit(ci.unit)
        )
      )
  ) then
    raise exception 'Analiza e raportit nuk përputhet me pozicionet dhe çmimet e kontratës.';
  end if;

  if v_intelligence_count>0 and exists(
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    where not exists(
      select 1
      from jsonb_array_elements(p_intelligence_items) as e(line)
      where e.line->>'item_type'='work'
        and e.line->>'match_status' in ('matched','resolved')
        and nullif(e.line->>'matched_position_id','')::uuid=x.position_id
        and nullif(e.line->>'quantity','')::numeric=x.quantity
        and public.evo_normalize_report_unit(e.line->>'unit')=public.evo_normalize_report_unit(x.unit)
    )
  ) then
    raise exception 'Pozicionet e raportit nuk përputhen me analizën e EVO.';
  end if;

  v_date:=coalesce((v_now at time zone 'Europe/Belgrade')::date,v_task.due_date);$new2$;
begin
  select pg_catalog.pg_get_functiondef('public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb,jsonb)'::regprocedure)
    into v_definition;
  if pg_catalog.strpos(v_definition,v_old_target)=0 then
    raise exception 'Intervention target-project guard anchor was not found; migration stopped.';
  end if;
  if pg_catalog.strpos(v_definition,v_old_intelligence)=0 then
    raise exception 'Intervention intelligence guard anchor was not found; migration stopped.';
  end if;
  v_definition:=pg_catalog.replace(v_definition,v_old_target,v_new_target);
  v_definition:=pg_catalog.replace(v_definition,v_old_intelligence,v_new_intelligence);
  execute v_definition;
end
$;

-- A contract cannot become the default for new projects until every contract
-- item has one unique catalog mapping.
create or replace function public.evo_set_default_contract(
  p_contract_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
set search_path = ''
as $
declare
  v_old uuid;
  v_item_count integer;
  v_mapping_count integer;
  v_mapped_item_count integer;
begin
  if not public.is_admin() then
    raise exception 'Vetëm administratori mund të ndryshojë kontratën aktive.';
  end if;
  if not exists (
    select 1 from public.evo_contracts
    where id=p_contract_id
      and status='active'
      and category='Punët ndërtimore dhe profesionale'
  ) then
    raise exception 'Kontrata e zgjedhur nuk është aktive ose nuk është e kategorisë së lejuar.';
  end if;
  select count(*) into v_item_count
    from public.evo_contract_items where contract_id=p_contract_id;
  select count(*),count(distinct contract_item_id)
    into v_mapping_count,v_mapped_item_count
    from public.evo_catalog_contract_mappings where contract_id=p_contract_id;
  if v_item_count=0 or v_mapping_count<>v_item_count or v_mapped_item_count<>v_item_count then
    raise exception 'Kontrata nuk mund të aktivizohet si parazgjedhje: çdo pozicion duhet të ketë një lidhje unike me katalogun.';
  end if;
  select default_contract_id into v_old
    from public.evo_contract_settings where singleton=true for update;
  insert into public.evo_contract_settings(singleton,default_contract_id,updated_by,updated_at)
  values(true,p_contract_id,auth.uid(),pg_catalog.now())
  on conflict(singleton) do update
    set default_contract_id=excluded.default_contract_id,
        updated_by=excluded.updated_by,
        updated_at=excluded.updated_at;
  if v_old is distinct from p_contract_id then
    insert into public.evo_contract_default_history(old_contract_id,new_contract_id,changed_by,note)
    values(v_old,p_contract_id,auth.uid(),nullif(pg_catalog.btrim(p_note),''));
  end if;
  return pg_catalog.jsonb_build_object(
    'success',true,
    'default_contract_id',p_contract_id,
    'previous_default_contract_id',v_old,
    'applies_to','new_projects_only'
  );
end;
$;

commit;
