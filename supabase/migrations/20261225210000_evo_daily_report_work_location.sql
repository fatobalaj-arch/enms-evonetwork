begin;

alter table public.work_reports
  add column if not exists work_location text;

alter table public.work_reports
  drop constraint if exists work_reports_work_location_length_check;

alter table public.work_reports
  add constraint work_reports_work_location_length_check
  check (work_location is null or char_length(work_location) <= 250);

create or replace function private.evo_capture_construction_diary_report(p_type text, p_report_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_day date;
  v_worker text;
  v_location text;
  v_status text;
  v_snapshot jsonb;
  v_day_id uuid;
begin
  if p_type='work' then
    select r.report_date, coalesce(p.full_name,'Punëtor pa emër'),
           coalesce(r.work_location,''), r.status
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
      from public.work_report_items i
      left join public.work_positions wp on wp.id=i.position_id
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
$function$;

commit;
