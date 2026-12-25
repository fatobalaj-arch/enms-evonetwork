-- Priority interventions are operational work records, not project-finance entries.
-- Keep existing finance tables and snapshots for historical audit, but stop
-- requiring contracts/prices and stop mutating the legacy intervention ledger.

create or replace function public.evo_complete_intervention_report(
  p_task_id uuid,
  p_worker_id uuid,
  p_project_id uuid,
  p_comment text,
  p_items jsonb,
  p_intelligence_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
  v_item_count integer := 0;
  v_intelligence_count integer := 0;
  v_matched_intelligence_count integer := 0;
  v_has_review boolean := false;
  v_now timestamptz := now();
  v_date date;
begin
  if p_worker_id is null or p_task_id is null or p_project_id is null
     or length(trim(coalesce(p_comment,''))) < 3
     or length(coalesce(p_comment,'')) > 3000 then
    raise exception 'Të dhënat e raportit nuk janë të vlefshme.';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items)>100 then
    raise exception 'Pozicionet e raportit nuk janë të vlefshme.';
  end if;
  if p_intelligence_items is null or jsonb_typeof(p_intelligence_items) is distinct from 'array'
     or jsonb_array_length(p_intelligence_items)>100 then
    raise exception 'Analiza e EVO nuk është e vlefshme.';
  end if;

  v_intelligence_count := jsonb_array_length(p_intelligence_items);
  select exists(
    select 1 from jsonb_array_elements(p_intelligence_items) as e(line)
    where e.line->>'match_status'='needs_review'
  ) into v_has_review;

  if exists(
    select 1 from jsonb_array_elements(p_intelligence_items) as x(line)
    where length(trim(coalesce(x.line->>'source_text',''))) < 1
      or length(coalesce(x.line->>'source_text','')) > 1000
      or coalesce(x.line->>'item_type','') not in ('work','material','unknown')
      or coalesce(x.line->>'match_status','') not in ('matched','needs_review','resolved')
      or (nullif(x.line->>'quantity','') is not null and (x.line->>'quantity')::numeric <= 0)
      or (x.line->>'item_type'='unknown' and x.line->>'match_status'<>'needs_review')
      or (x.line->>'item_type'='work' and x.line->>'match_status' in ('matched','resolved') and (
        nullif(x.line->>'matched_position_id','') is null
        or nullif(trim(coalesce(x.line->>'unit','')),'') is null
        or nullif(x.line->>'quantity','') is null
      ))
  ) then
    raise exception 'Rreshtat e analizës së EVO nuk janë të vlefshëm.';
  end if;

  if exists(
    select 1
    from jsonb_array_elements(p_intelligence_items) as x(line)
    left join public.work_positions wp
      on wp.id=nullif(x.line->>'matched_position_id','')::uuid
    where x.line->>'item_type'='work'
      and x.line->>'match_status' in ('matched','resolved')
      and (
        wp.id is null
        or wp.is_active is false
        or public.evo_normalize_report_unit(x.line->>'unit')
           <> public.evo_normalize_report_unit(wp.unit)
      )
  ) then
    raise exception 'Një pozicion i analizës nuk përputhet me katalogun aktiv të punimeve.';
  end if;

  select count(*) into v_matched_intelligence_count
  from jsonb_array_elements(p_intelligence_items) as x(line)
  where x.line->>'item_type'='work'
    and x.line->>'match_status' in ('matched','resolved');

  if v_intelligence_count>0 and v_matched_intelligence_count <> jsonb_array_length(p_items) then
    raise exception 'Pozicionet e raportuara nuk përputhen me analizën e EVO.';
  end if;

  if not exists(
    select 1 from public.profiles
    where id=p_worker_id and role='worker' and is_active is distinct from false
  ) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_task
  from public.evo_priority_tasks
  where id=p_task_id
  for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;

  if v_task.project_id is distinct from (
    select id from public.projects
    where name='Intervenimet' and status='active'
    order by created_at desc limit 1
  ) then
    raise exception 'Intervenimi duhet të mbetet në projektin "Intervenimet".';
  end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Intervenimi i është caktuar një punëtori tjetër.';
  end if;

  if nullif(trim(coalesce(v_task.location,'')),'') is null then
    raise exception 'Intervenimi nuk ka lokacion të caktuar nga drejtori.'
      using errcode = '23514';
  end if;

  select * into v_project
  from public.projects
  where id=p_project_id and status='active';
  if not found or v_project.id is distinct from v_task.target_project_id
     or v_project.id = v_task.project_id then
    raise exception 'Projekti i caktuar për intervenimin nuk është aktiv ose nuk përputhet me detyrën.';
  end if;

  select id into v_report_id
  from public.work_reports
  where source_intervention_task_id=p_task_id
  limit 1;

  if v_report_id is not null then
    update public.evo_priority_tasks
    set is_active=false,closed_at=coalesce(closed_at,v_now),
        closed_by=coalesce(closed_by,p_worker_id),
        resolution_note=left(trim(p_comment),3000),updated_at=v_now
    where id=p_task_id;
    insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
    values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
    on conflict(task_id,worker_id) do update set
      status='completed',
      completion_comment=excluded.completion_comment,
      completed_at=coalesce(public.evo_priority_task_updates.completed_at,excluded.completed_at),
      updated_at=excluded.updated_at;
    return jsonb_build_object(
      'ok',true,'closed',true,'duplicate_prevented',true,
      'report_id',v_report_id,'task_title',v_task.title,'location',v_task.location
    );
  end if;

  if not v_task.is_active then
    raise exception 'Ky intervenim është mbyllur tashmë.';
  end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    where x.position_id is null or x.quantity is null or x.quantity<=0 or x.quantity>100000000
      or length(coalesce(x.unit,''))>40 or nullif(trim(coalesce(x.unit,'')),'') is null
      or length(coalesce(x.description,''))>1000
  ) then
    raise exception 'Pozicionet ose sasitë nuk janë të vlefshme.';
  end if;
  select count(*) into v_item_count
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);

  if exists(
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    left join public.work_positions wp
      on wp.id=x.position_id and wp.is_active is distinct from false
    where wp.id is null
       or public.evo_normalize_report_unit(x.unit) <> public.evo_normalize_report_unit(wp.unit)
  ) then
    raise exception 'Pozicioni nuk ekziston, është joaktiv ose njësia nuk përputhet me katalogun.';
  end if;

  v_date := (v_now at time zone 'Europe/Belgrade')::date;
  insert into public.work_reports(
    worker_id,project_id,report_date,work_location,description,status,source_intervention_task_id,
    calculated_total,review_note
  )
  values(
    p_worker_id,p_project_id,v_date,nullif(trim(coalesce(v_task.location,'')),''),
    'Intervenimi: '||v_task.title||' · '||coalesce(v_task.location,'')||E'\n'||trim(p_comment),
    'pending',p_task_id,null,
    case when v_has_review then 'EVO ka lënë rreshta për klasifikim nga drejtori.'
         else 'EVO ka ruajtur pozicionet dhe sasitë. Raporti pret miratimin e drejtorit.' end
  )
  returning id into v_report_id;

  insert into public.work_report_items(report_id,position_id,quantity,unit,description)
  select v_report_id,x.position_id,x.quantity,wp.unit,left(coalesce(x.description,''),1000)
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id;

  insert into public.evo_work_report_intelligence_items(
    report_id,line_no,source_text,item_name,quantity,unit,dimensions,item_type,
    matched_position_id,contract_item_id,contract_item_code,match_status,match_reason,
    unit_price_snapshot,line_total,created_by
  )
  select v_report_id,e.ordinality::integer,
    e.line->>'source_text',nullif(e.line->>'item_name',''),
    nullif(e.line->>'quantity','')::numeric,nullif(e.line->>'unit',''),
    nullif(e.line->>'dimensions',''),e.line->>'item_type',
    case when e.line->>'item_type'='material' then null else nullif(e.line->>'matched_position_id','')::uuid end,
    null,null,
    e.line->>'match_status',nullif(e.line->>'match_reason',''),
    null,null,p_worker_id
  from jsonb_array_elements(p_intelligence_items) with ordinality as e(line,ordinality)
  order by e.ordinality;

  update public.evo_priority_tasks
  set is_active=false,closed_at=v_now,closed_by=p_worker_id,
      resolution_note=left(trim(p_comment),3000),updated_at=v_now
  where id=p_task_id and is_active=true;
  if not found then
    raise exception 'Intervenimi ndryshoi gjatë ruajtjes; raporti u anulua.';
  end if;

  insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict(task_id,worker_id) do update set
    status='completed',completion_comment=excluded.completion_comment,
    completed_at=excluded.completed_at,updated_at=excluded.updated_at;

  return jsonb_build_object(
    'ok',true,'closed',true,'report_id',v_report_id,
    'duplicate_prevented',false,'task_title',v_task.title,'location',v_task.location
  );
end;
$function$;

create or replace function public.evo_complete_intervention_report(
  p_task_id uuid,p_worker_id uuid,p_project_id uuid,p_comment text,p_items jsonb
)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  select public.evo_complete_intervention_report(p_task_id,p_worker_id,p_project_id,p_comment,p_items,'[]'::jsonb);
$function$;

revoke all on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb)
  from public,anon,authenticated;
grant execute on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb)
  to service_role;
revoke all on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb,jsonb)
  to service_role;

drop trigger if exists evo_sync_intervention_finance_work_items on public.work_report_items;
drop trigger if exists evo_sync_intervention_finance_intelligence_items on public.evo_work_report_intelligence_items;
