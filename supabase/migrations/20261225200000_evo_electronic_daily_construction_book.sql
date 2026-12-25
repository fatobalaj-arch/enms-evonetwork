begin;

-- Electronic daily construction diary. This is additive: legacy contract tables,
-- reports and existing construction-book rows remain untouched.
create table if not exists public.evo_construction_book_days (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  diary_date date not null,
  status text not null default 'open' check (status in ('open','closed')),
  closed_at timestamptz,
  closed_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, diary_date),
  check ((status = 'open' and closed_at is null) or (status = 'closed' and closed_at is not null))
);

create table if not exists public.evo_construction_book_daily_entries (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.evo_construction_book_days(id) on delete restrict,
  source_report_type text not null check (source_report_type in ('work','gpon','text')),
  source_report_id uuid not null,
  source_item_id uuid,
  worker_name text,
  project_location text,
  report_status text,
  snapshot jsonb not null,
  snapshot_version integer not null default 1 check (snapshot_version > 0),
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_report_type, source_report_id, source_item_id)
);

create table if not exists public.evo_construction_book_corrections (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.evo_construction_book_daily_entries(id) on delete restrict,
  changed_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check (length(trim(reason)) between 3 and 2000),
  before_snapshot jsonb not null,
  after_snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists evo_cb_days_date_status_idx
  on public.evo_construction_book_days(diary_date,status);
create index if not exists evo_cb_daily_entries_day_idx
  on public.evo_construction_book_daily_entries(day_id,captured_at);
create index if not exists evo_cb_daily_entries_report_idx
  on public.evo_construction_book_daily_entries(source_report_type,source_report_id);

alter table public.evo_construction_book_days enable row level security;
alter table public.evo_construction_book_daily_entries enable row level security;
alter table public.evo_construction_book_corrections enable row level security;
revoke all on public.evo_construction_book_days from anon, authenticated;
revoke all on public.evo_construction_book_daily_entries from anon, authenticated;
revoke all on public.evo_construction_book_corrections from anon, authenticated;
grant select,insert,update on public.evo_construction_book_days to authenticated;
grant select,insert,update on public.evo_construction_book_daily_entries to authenticated;
grant select,insert on public.evo_construction_book_corrections to authenticated;

drop policy if exists evo_cb_days_admin_all on public.evo_construction_book_days;
create policy evo_cb_days_admin_all on public.evo_construction_book_days
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_cb_entries_admin_all on public.evo_construction_book_daily_entries;
create policy evo_cb_entries_admin_all on public.evo_construction_book_daily_entries
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_cb_corrections_admin_all on public.evo_construction_book_corrections;
create policy evo_cb_corrections_admin_all on public.evo_construction_book_corrections
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Keep a before-image for every director correction. Only the admin correction
-- RPC should update snapshots; direct writes are still constrained by RLS.
create or replace function private.evo_audit_construction_book_daily_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  if TG_OP = 'UPDATE' and old.snapshot is distinct from new.snapshot
     and coalesce(current_setting('app.evo_diary_sync',true),'') <> 'true' then
    if v_actor is null or not public.is_admin() then
      raise exception 'Vetëm drejtori mund të korrigjojë Librin Ndërtimor.';
    end if;
    insert into public.evo_construction_book_corrections
      (entry_id,changed_by,reason,before_snapshot,after_snapshot)
    values (
      old.id,v_actor,
      coalesce(nullif(current_setting('app.evo_diary_correction_reason',true),''),'Korrigjim nga drejtori'),
      old.snapshot,new.snapshot
    );
    new.snapshot_version := old.snapshot_version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists evo_cb_daily_entry_audit on public.evo_construction_book_daily_entries;
create trigger evo_cb_daily_entry_audit before update on public.evo_construction_book_daily_entries
for each row execute function private.evo_audit_construction_book_daily_entry();

-- Idempotent closeout worker. It closes today's electronic diary after 23:00
-- in Kosovo local time; no files are generated or downloaded automatically.
create or replace function public.evo_close_construction_book_days()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_local_now timestamp := now() at time zone 'Europe/Belgrade';
  v_count integer := 0;
begin
  if (v_local_now::time < time '23:00') then
    return 0;
  end if;

  insert into public.evo_construction_book_days(project_id,diary_date,status,closed_at,closed_by)
  select distinct r.project_id,r.report_date,'closed',now(),'system'
  from public.work_reports r
  where r.project_id is not null and r.report_date = v_local_now::date
  on conflict(project_id,diary_date) do update
    set status='closed',closed_at=coalesce(public.evo_construction_book_days.closed_at,excluded.closed_at),
        closed_by='system',updated_at=now()
    where public.evo_construction_book_days.status='open';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.evo_close_construction_book_days() from public,anon,authenticated;
grant execute on function public.evo_close_construction_book_days() to service_role;


-- One diary row per source report; the JSON snapshot intentionally excludes all
-- contract identifiers and prices. Reports remain in their source tables.
create unique index if not exists evo_cb_daily_entries_report_uidx
  on public.evo_construction_book_daily_entries
  (source_report_type,source_report_id,(coalesce(source_item_id,'00000000-0000-0000-0000-000000000000'::uuid)));

create or replace function private.evo_capture_work_report_in_construction_book(p_report_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_report public.work_reports%rowtype;
  v_day_id uuid;
  v_snapshot jsonb;
  v_worker_name text;
  v_location text;
begin
  select * into v_report from public.work_reports where id=p_report_id;
  if not found or v_report.project_id is null then return; end if;

  insert into public.evo_construction_book_days(project_id,diary_date)
  values(v_report.project_id,v_report.report_date)
  on conflict(project_id,diary_date) do nothing;

  select id into v_day_id from public.evo_construction_book_days
  where project_id=v_report.project_id and diary_date=v_report.report_date;
  if not found then return; end if;

  -- A closed day is immutable: later edits are handled only as director corrections.
  if exists(select 1 from public.evo_construction_book_days where id=v_day_id and status='closed') then
    return;
  end if;

  select coalesce(p.full_name,'Punëtor pa emër'),coalesce(sp.name,pr.name,'')
    into v_worker_name,v_location
  from public.projects pr
  left join public.profiles p on p.id=v_report.worker_id
  left join public.evo_project_subprojects sp on sp.id=v_report.project_subproject_id
  where pr.id=v_report.project_id;

  select jsonb_build_object(
    'report_id',v_report.id,
    'report_date',v_report.report_date,
    'worker_id',v_report.worker_id,
    'worker_name',v_worker_name,
    'project_id',v_report.project_id,
    'project_name',(select name from public.projects where id=v_report.project_id),
    'location',v_location,
    'description',v_report.description,
    'status',v_report.status,
    'review_note',v_report.review_note,
    'items',coalesce((
      select jsonb_agg(jsonb_build_object(
        'position_id',i.position_id,
        'position_name',wp.name,
        'quantity',i.quantity,
        'unit',i.unit,
        'description',i.description
      ) order by i.created_at,i.id)
      from public.work_report_items i
      left join public.work_positions wp on wp.id=i.position_id
      where i.report_id=v_report.id
    ),'[]'::jsonb)
  ) into v_snapshot;

  perform set_config('app.evo_diary_sync','true',true);
  insert into public.evo_construction_book_daily_entries
    (day_id,source_report_type,source_report_id,worker_name,project_location,report_status,snapshot)
  values(v_day_id,'work',v_report.id,v_worker_name,v_location,v_report.status,v_snapshot)
  on conflict (source_report_type,source_report_id,(coalesce(source_item_id,'00000000-0000-0000-0000-000000000000'::uuid)))
  do update set worker_name=excluded.worker_name,project_location=excluded.project_location,
    report_status=excluded.report_status,snapshot=excluded.snapshot,updated_at=now()
  where exists(select 1 from public.evo_construction_book_days d where d.id=excluded.day_id and d.status='open');
  perform set_config('app.evo_diary_sync','false',true);
end;
$;
create or replace function private.evo_capture_work_report_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.evo_capture_work_report_in_construction_book(
    case when TG_TABLE_NAME='work_reports' then new.id when TG_OP='DELETE' then old.report_id else new.report_id end
  );
  if TG_OP='DELETE' then return old; end if;
  return new;
end;
$;
drop trigger if exists evo_cb_capture_work_report on public.work_reports;
create trigger evo_cb_capture_work_report
after insert or update of report_date,project_id,project_subproject_id,description,status,review_note
on public.work_reports for each row
execute function private.evo_capture_work_report_trigger();

drop trigger if exists evo_cb_capture_work_report_items on public.work_report_items;
create trigger evo_cb_capture_work_report_items
after insert or update or delete on public.work_report_items
for each row
execute function private.evo_capture_work_report_trigger();

revoke all on function private.evo_capture_work_report_in_construction_book(uuid) from public,anon,authenticated;
revoke all on function private.evo_capture_work_report_trigger() from public,anon,authenticated;

-- Reuse the project's existing pg_cron extension when available. The worker
-- checks Kosovo local time itself, so this cadence is DST-safe.
do $schedule$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job
      where jobname='evo-construction-book-daily-close';
    perform cron.schedule(
      'evo-construction-book-daily-close',
      '*/5 * * * *',
      'select public.evo_close_construction_book_days();'
    );
  end if;
end;
$schedule$;


-- Stop automatic contract linking and price validation for new ordinary work
-- reports. Contract snapshots on historic rows remain intact.
drop trigger if exists evo_work_report_item_contract_link on public.work_report_items;
drop trigger if exists evo_work_report_contract_approval_guard on public.work_reports;


-- Capture GPON and free-text reports into the same daily diary. These snapshots
-- contain measured work only; legacy contract fields are deliberately ignored.
create or replace function private.evo_capture_other_report_in_construction_book(p_source_type text,p_report_id uuid)
returns void language plpgsql security definer set search_path = '' as $
declare
  v_project_id uuid;
  v_report_date date;
  v_worker_name text;
  v_location text;
  v_status text;
  v_snapshot jsonb;
  v_day_id uuid;
begin
  if p_source_type='gpon' then
    select r.project_id,r.report_date,coalesce(r.submitter_name,'Punëtor pa emër'),
           coalesce(r.location,''),r.status
      into v_project_id,v_report_date,v_worker_name,v_location,v_status
    from public.evo_gpon_reports r where r.id=p_report_id;
    if not found or v_project_id is null then return; end if;
    select jsonb_build_object(
      'report_id',p_report_id,'report_date',v_report_date,'worker_name',v_worker_name,
      'project_id',v_project_id,'project_name',(select name from public.projects where id=v_project_id),
      'location',v_location,'description',r.description,'status',v_status,
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'position_code',i.position_code,'position_name',i.position_name,
        'quantity',coalesce(i.approved_quantity,i.quantity),'unit',i.unit,'description',i.note
      ) order by i.created_at,i.id) from public.evo_gpon_report_items i where i.report_id=p_report_id),'[]'::jsonb)
    ) into v_snapshot from public.evo_gpon_reports r where r.id=p_report_id;
  elsif p_source_type='text' then
    select r.project_id,r.work_date,coalesce(p.full_name,'Punëtor pa emër'),
           coalesce(r.location,''),r.status
      into v_project_id,v_report_date,v_worker_name,v_location,v_status
    from public.evo_project_text_reports r
    left join public.profiles p on p.id=r.worker_id
    where r.id=p_report_id;
    if not found or v_project_id is null then return; end if;
    select jsonb_build_object(
      'report_id',p_report_id,'report_date',v_report_date,'worker_name',v_worker_name,
      'project_id',v_project_id,'project_name',(select name from public.projects where id=v_project_id),
      'location',v_location,'description',r.description,'status',v_status,
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'line_no',i.line_no,'item_name',i.item_name,'source_text',i.source_text,
        'quantity',i.quantity,'unit',i.unit,'dimensions',i.dimensions
      ) order by i.line_no,i.id) from public.evo_project_text_report_items i where i.report_id=p_report_id),'[]'::jsonb)
    ) into v_snapshot from public.evo_project_text_reports r where r.id=p_report_id;
  else
    raise exception 'Lloj burimi i panjohur.';
  end if;

  insert into public.evo_construction_book_days(project_id,diary_date)
  values(v_project_id,v_report_date)
  on conflict(project_id,diary_date) do nothing;
  select id into v_day_id from public.evo_construction_book_days
  where project_id=v_project_id and diary_date=v_report_date;
  if not found or exists(select 1 from public.evo_construction_book_days where id=v_day_id and status='closed') then
    return;
  end if;

  perform set_config('app.evo_diary_sync','true',true);
  insert into public.evo_construction_book_daily_entries
    (day_id,source_report_type,source_report_id,worker_name,project_location,report_status,snapshot)
  values(v_day_id,p_source_type,p_report_id,v_worker_name,v_location,v_status,v_snapshot)
  on conflict (source_report_type,source_report_id,(coalesce(source_item_id,'00000000-0000-0000-0000-000000000000'::uuid)))
  do update set worker_name=excluded.worker_name,project_location=excluded.project_location,
    report_status=excluded.report_status,snapshot=excluded.snapshot,updated_at=now()
  where exists(select 1 from public.evo_construction_book_days d where d.id=excluded.day_id and d.status='open');
  perform set_config('app.evo_diary_sync','false',true);
end;
$;

create or replace function private.evo_capture_other_report_trigger()
returns trigger language plpgsql security definer set search_path = '' as $
declare v_report_id uuid;
begin
  if TG_TABLE_NAME in ('evo_gpon_reports','evo_project_text_reports') then
    v_report_id := case when TG_OP='DELETE' then old.id else new.id end;
  else
    v_report_id := case when TG_OP='DELETE' then old.report_id else new.report_id end;
  end if;
  perform private.evo_capture_other_report_in_construction_book(TG_ARGV[0],v_report_id);
  if TG_OP='DELETE' then return old; end if;
  return new;
end;
$;

drop trigger if exists evo_cb_capture_gpon_report on public.evo_gpon_reports;
create trigger evo_cb_capture_gpon_report
after insert or update on public.evo_gpon_reports
for each row execute function private.evo_capture_other_report_trigger('gpon');
drop trigger if exists evo_cb_capture_gpon_items on public.evo_gpon_report_items;
create trigger evo_cb_capture_gpon_items
after insert or update or delete on public.evo_gpon_report_items
for each row execute function private.evo_capture_other_report_trigger('gpon');

drop trigger if exists evo_cb_capture_text_report on public.evo_project_text_reports;
create trigger evo_cb_capture_text_report
after insert or update on public.evo_project_text_reports
for each row execute function private.evo_capture_other_report_trigger('text');
drop trigger if exists evo_cb_capture_text_items on public.evo_project_text_report_items;
create trigger evo_cb_capture_text_items
after insert or update or delete on public.evo_project_text_report_items
for each row execute function private.evo_capture_other_report_trigger('text');

revoke all on function private.evo_capture_other_report_in_construction_book(text,uuid) from public,anon,authenticated;
revoke all on function private.evo_capture_other_report_trigger() from public,anon,authenticated;

commit;
