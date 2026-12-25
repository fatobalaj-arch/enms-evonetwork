begin;

-- Ditari Ndërtimor elektronik: one daily record per calendar date.
-- It is deliberately independent of projects and contracts. Source reports
-- may originate in project workflows, but no project ID/name is stored here.
create table if not exists public.evo_construction_diary_days (
  id uuid primary key default gen_random_uuid(),
  diary_date date not null unique,
  status text not null default 'open' check (status in ('open','closed')),
  closed_at timestamptz,
  closed_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status='open' and closed_at is null) or (status='closed' and closed_at is not null))
);

create table if not exists public.evo_construction_diary_entries (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.evo_construction_diary_days(id) on delete restrict,
  source_report_type text not null check (source_report_type in ('work','gpon','text')),
  source_report_id uuid not null,
  worker_name text,
  work_location text,
  report_status text,
  snapshot jsonb not null,
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_report_type,source_report_id)
);

create table if not exists public.evo_construction_diary_corrections (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.evo_construction_diary_entries(id) on delete restrict,
  changed_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check (length(trim(reason)) between 3 and 2000),
  before_snapshot jsonb not null,
  after_snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists evo_diary_days_date_status_idx
  on public.evo_construction_diary_days(diary_date,status);
create index if not exists evo_diary_entries_day_idx
  on public.evo_construction_diary_entries(day_id,captured_at);

alter table public.evo_construction_diary_days enable row level security;
alter table public.evo_construction_diary_entries enable row level security;
alter table public.evo_construction_diary_corrections enable row level security;
revoke all on public.evo_construction_diary_days from anon,authenticated;
revoke all on public.evo_construction_diary_entries from anon,authenticated;
revoke all on public.evo_construction_diary_corrections from anon,authenticated;
-- Clients may read through RLS only. All writes are performed by tightly scoped
-- SECURITY DEFINER capture/close/correction functions, never direct table grants.
grant select on public.evo_construction_diary_days to authenticated;
grant select on public.evo_construction_diary_entries to authenticated;
grant select on public.evo_construction_diary_corrections to authenticated;

drop policy if exists evo_diary_days_admin_all on public.evo_construction_diary_days;
create policy evo_diary_days_admin_all on public.evo_construction_diary_days
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_diary_entries_admin_all on public.evo_construction_diary_entries;
create policy evo_diary_entries_admin_all on public.evo_construction_diary_entries
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_diary_corrections_admin_all on public.evo_construction_diary_corrections;
create policy evo_diary_corrections_admin_all on public.evo_construction_diary_corrections
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function private.evo_audit_construction_diary_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := nullif(trim(coalesce(current_setting('app.evo_diary_correction_reason',true),'')),'');
begin
  if old.snapshot is distinct from new.snapshot
     and coalesce(current_setting('app.evo_diary_sync',true),'') <> 'true' then
    if v_actor is null or not public.is_admin() then
      raise exception 'Vetëm drejtori mund të korrigjojë Ditari Ndërtimor.';
    end if;
    if v_reason is null or length(v_reason)<3 then
      raise exception 'Arsyeja e korrigjimit është e detyrueshme.';
    end if;
    insert into public.evo_construction_diary_corrections
      (entry_id,changed_by,reason,before_snapshot,after_snapshot)
    values(old.id,v_actor,v_reason,old.snapshot,new.snapshot);
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists evo_diary_entry_audit on public.evo_construction_diary_entries;
create trigger evo_diary_entry_audit before update on public.evo_construction_diary_entries
for each row execute function private.evo_audit_construction_diary_entry();

-- Snapshot one report into its date only; project and contract identifiers are
-- intentionally excluded from both the diary schema and its stored snapshot.
create or replace function private.evo_capture_construction_diary_report(p_type text,p_report_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_day date;
  v_worker text;
  v_location text;
  v_status text;
  v_snapshot jsonb;
  v_day_id uuid;
begin
  if p_type='work' then
    select r.report_date,coalesce(p.full_name,'Punëtor pa emër'),
           ''::text,r.status
      into v_day,v_worker,v_location,v_status
    from public.work_reports r
    left join public.profiles p on p.id=r.worker_id
    where r.id=p_report_id;
    if not found then return; end if;
    select jsonb_build_object(
      'date',v_day,'worker',v_worker,'location',v_location,
      'description',r.description,'status',r.status,'review_note',r.review_note,
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'position',wp.name,'quantity',i.quantity,'unit',i.unit,'description',i.description
      ) order by i.created_at,i.id)
      from public.work_report_items i left join public.work_positions wp on wp.id=i.position_id
      where i.report_id=p_report_id),'[]'::jsonb)
    ) into v_snapshot from public.work_reports r where r.id=p_report_id;
  elsif p_type='gpon' then
    select r.report_date,coalesce(r.submitter_name,'Punëtor pa emër'),
           coalesce(r.location,''),r.status
      into v_day,v_worker,v_location,v_status
    from public.evo_gpon_reports r where r.id=p_report_id;
    if not found then return; end if;
    select jsonb_build_object(
      'date',v_day,'worker',v_worker,'location',v_location,
      'description',r.description,'status',r.status,
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'position_code',i.position_code,'position',i.position_name,
        'quantity',coalesce(i.approved_quantity,i.quantity),'unit',i.unit,'description',i.note
      ) order by i.created_at,i.id)
      from public.evo_gpon_report_items i where i.report_id=p_report_id),'[]'::jsonb)
    ) into v_snapshot from public.evo_gpon_reports r where r.id=p_report_id;
  elsif p_type='text' then
    select r.work_date,coalesce(p.full_name,'Punëtor pa emër'),
           coalesce(r.location,''),r.status
      into v_day,v_worker,v_location,v_status
    from public.evo_project_text_reports r
    left join public.profiles p on p.id=r.worker_id
    where r.id=p_report_id;
    if not found then return; end if;
    select jsonb_build_object(
      'date',v_day,'worker',v_worker,'location',v_location,
      'description',r.description,'status',r.status,
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'line_no',i.line_no,'position',i.item_name,'description',i.source_text,
        'quantity',i.quantity,'unit',i.unit,'dimensions',i.dimensions
      ) order by i.line_no,i.id)
      from public.evo_project_text_report_items i where i.report_id=p_report_id),'[]'::jsonb)
    ) into v_snapshot from public.evo_project_text_reports r where r.id=p_report_id;
  else
    raise exception 'Lloj raporti i panjohur.';
  end if;

  insert into public.evo_construction_diary_days(diary_date)
  values(v_day) on conflict(diary_date) do nothing;
  select id into v_day_id from public.evo_construction_diary_days where diary_date=v_day;
  if exists(select 1 from public.evo_construction_diary_days where id=v_day_id and status='closed') then
    return;
  end if;

  perform set_config('app.evo_diary_sync','true',true);
  insert into public.evo_construction_diary_entries
    (day_id,source_report_type,source_report_id,worker_name,work_location,report_status,snapshot)
  values(v_day_id,p_type,p_report_id,v_worker,v_location,v_status,v_snapshot)
  on conflict(source_report_type,source_report_id) do update
    set worker_name=excluded.worker_name,work_location=excluded.work_location,
        report_status=excluded.report_status,snapshot=excluded.snapshot,updated_at=now()
    where exists(select 1 from public.evo_construction_diary_days d
      where d.id=excluded.day_id and d.status='open');
  perform set_config('app.evo_diary_sync','false',true);
end;
$$;

create or replace function private.evo_capture_construction_diary_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if TG_TABLE_NAME in ('work_reports','evo_gpon_reports','evo_project_text_reports') then
    v_id := case when TG_OP='DELETE' then old.id else new.id end;
  else
    v_id := case when TG_OP='DELETE' then old.report_id else new.report_id end;
  end if;
  perform private.evo_capture_construction_diary_report(TG_ARGV[0],v_id);
  if TG_OP='DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists evo_diary_capture_work on public.work_reports;
create trigger evo_diary_capture_work after insert or update on public.work_reports
for each row execute function private.evo_capture_construction_diary_trigger('work');
drop trigger if exists evo_diary_capture_work_items on public.work_report_items;
create trigger evo_diary_capture_work_items after insert or update or delete on public.work_report_items
for each row execute function private.evo_capture_construction_diary_trigger('work');

drop trigger if exists evo_diary_capture_gpon on public.evo_gpon_reports;
create trigger evo_diary_capture_gpon after insert or update on public.evo_gpon_reports
for each row execute function private.evo_capture_construction_diary_trigger('gpon');
drop trigger if exists evo_diary_capture_gpon_items on public.evo_gpon_report_items;
create trigger evo_diary_capture_gpon_items after insert or update or delete on public.evo_gpon_report_items
for each row execute function private.evo_capture_construction_diary_trigger('gpon');

drop trigger if exists evo_diary_capture_text on public.evo_project_text_reports;
create trigger evo_diary_capture_text after insert or update on public.evo_project_text_reports
for each row execute function private.evo_capture_construction_diary_trigger('text');
drop trigger if exists evo_diary_capture_text_items on public.evo_project_text_report_items;
create trigger evo_diary_capture_text_items after insert or update or delete on public.evo_project_text_report_items
for each row execute function private.evo_capture_construction_diary_trigger('text');

revoke all on function private.evo_capture_construction_diary_report(text,uuid) from public,anon,authenticated;
revoke all on function private.evo_capture_construction_diary_trigger() from public,anon,authenticated;

-- The only supported correction path: validate the administrator, require a reason,
-- and let the entry trigger persist an immutable before/after audit row.
create or replace function public.evo_correct_construction_diary_entry(
  p_entry_id uuid,
  p_snapshot jsonb,
  p_reason text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason,''));
  v_exists boolean;
begin
  if v_actor is null or not public.is_admin() then
    raise exception 'Vetëm drejtori mund të korrigjojë Ditari Ndërtimor.';
  end if;
  if p_entry_id is null or p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    raise exception 'Të dhënat e korrigjimit nuk janë të vlefshme.';
  end if;
  if length(v_reason) < 3 or length(v_reason) > 2000 then
    raise exception 'Arsyeja e korrigjimit duhet të ketë 3 deri në 2000 karaktere.';
  end if;
  select true into v_exists
    from public.evo_construction_diary_entries e
    join public.evo_construction_diary_days d on d.id=e.day_id
   where e.id=p_entry_id and d.status='closed'
   for update of e;
  if not coalesce(v_exists,false) then
    raise exception 'Raporti nuk ekziston ose dita nuk është mbyllur.';
  end if;
  perform set_config('app.evo_diary_correction_reason',v_reason,true);
  update public.evo_construction_diary_entries
     set snapshot=p_snapshot,
         worker_name=nullif(trim(coalesce(p_snapshot->>'worker','')),''),
         work_location=nullif(trim(coalesce(p_snapshot->>'location','')),''),
         report_status=nullif(trim(coalesce(p_snapshot->>'status','')),'')
   where id=p_entry_id;
  perform set_config('app.evo_diary_correction_reason','',true);
end;
$$;
revoke all on function public.evo_correct_construction_diary_entry(uuid,jsonb,text) from public,anon;
grant execute on function public.evo_correct_construction_diary_entry(uuid,jsonb,text) to authenticated;

-- Close all open dates after 23:00 Kosovo time. This is date-based, not project-based.
create or replace function public.evo_close_construction_diary_days()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_local_now timestamp := now() at time zone 'Europe/Pristina';
  v_count integer := 0;
begin
  if v_local_now::time < time '23:00' then return 0; end if;
  update public.evo_construction_diary_days
     set status='closed',closed_at=coalesce(closed_at,now()),closed_by='system',updated_at=now()
   where diary_date=v_local_now::date and status='open';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.evo_close_construction_diary_days() from public,anon,authenticated;
grant execute on function public.evo_close_construction_diary_days() to service_role;

do $schedule$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job
      where jobname='evo-construction-diary-daily-close';
    perform cron.schedule('evo-construction-diary-daily-close','*/5 * * * *',
      'select public.evo_close_construction_diary_days();');
  end if;
end;
$schedule$;

commit;
