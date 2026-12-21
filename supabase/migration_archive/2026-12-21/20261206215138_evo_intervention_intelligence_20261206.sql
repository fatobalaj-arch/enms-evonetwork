CREATE OR REPLACE FUNCTION public.evo_complete_intervention_report(p_task_id uuid, p_worker_id uuid, p_project_id uuid, p_comment text, p_items jsonb, p_intelligence_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
  v_finance_id uuid;
  v_total numeric(14,2);
  v_item_count integer;
  v_intelligence_count integer;
  v_matched_intelligence_count integer;
  v_has_review boolean := false;
  v_now timestamptz := now();
  v_date date;
begin
  if p_worker_id is null or p_task_id is null or p_project_id is null
     or length(trim(coalesce(p_comment,''))) < 3
     or length(coalesce(p_comment,'')) > 3000 then
    raise exception 'Të dhënat e raportit nuk janë të vlefshme.';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Pozicionet e raportit nuk janë të vlefshme.';
  end if;
  if jsonb_array_length(p_items)>100 then
    raise exception 'Raporti përmban shumë pozicione.';
  end if;
  if p_intelligence_items is null or jsonb_typeof(p_intelligence_items) is distinct from 'array' then
    raise exception 'Analiza e EVO nuk është e vlefshme.';
  end if;
  if jsonb_array_length(p_intelligence_items)>100 then
    raise exception 'Raporti përmban shumë rreshta të analizës.';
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
        or nullif(x.line->>'contract_item_id','') is null
        or nullif(x.line->>'unit_price_snapshot','') is null
        or nullif(x.line->>'line_total','') is null
      ))
  ) then raise exception 'Rreshtat e analizës së EVO nuk janë të vlefshëm.'; end if;
  select count(*) into v_matched_intelligence_count
  from jsonb_array_elements(p_intelligence_items) as x(line)
  where x.line->>'item_type'='work' and x.line->>'match_status' in ('matched','resolved');
  if v_intelligence_count>0 and v_matched_intelligence_count <> jsonb_array_length(p_items) then
    raise exception 'Pozicionet e faturueshme nuk përputhen me analizën e EVO.';
  end if;
  if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is distinct from false) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.project_id is distinct from (
    select id from public.projects
    where name = 'Intervenimet' and status = 'active'
    order by created_at desc
    limit 1
  ) then
    raise exception 'Intervenimi duhet të mbetet në projektin "Intervenimet".';
  end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Intervenimi i është caktuar një punëtori tjetër.';
  end if;
  select * into v_project from public.projects where id=p_project_id and status='active';
  if not found or v_project.contract_id is null then
    raise exception 'Projekti nuk është aktiv ose nuk ka kontratë të lidhur.';
  end if;

  select id into v_report_id from public.work_reports where source_intervention_task_id=p_task_id limit 1;
  if v_report_id is not null then
    select id into v_finance_id from public.evo_intervention_finance where priority_task_id=p_task_id;
    if v_finance_id is null then
      select coalesce(calculated_total,0) into v_total from public.work_reports where id=v_report_id;
      insert into public.evo_intervention_finance(priority_task_id,worker_id,closed_at,total_amount)
      values(p_task_id,p_worker_id,v_now,coalesce(v_total,0)) returning id into v_finance_id;
      insert into public.evo_intervention_finance_items(intervention_finance_id,position_id,quantity,unit,unit_price)
      select v_finance_id,wri.position_id,sum(wri.quantity),min(wri.unit),min(wri.unit_price)
      from public.work_report_items wri
      where wri.report_id=v_report_id and wri.unit_price is not null
      group by wri.position_id;
    end if;
    update public.evo_priority_tasks set is_active=false,closed_at=coalesce(closed_at,v_now),
      closed_by=coalesce(closed_by,p_worker_id),resolution_note=left(trim(p_comment),3000),updated_at=v_now
      where id=p_task_id;
    insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
    values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
    on conflict(task_id,worker_id) do update set status='completed',
      completion_comment=excluded.completion_comment,
      completed_at=coalesce(public.evo_priority_task_updates.completed_at,excluded.completed_at),
      updated_at=excluded.updated_at;
    select coalesce(calculated_total,0) into v_total from public.work_reports where id=v_report_id;
    select exists(select 1 from public.evo_work_report_intelligence_items where report_id=v_report_id and match_status='needs_review') into v_has_review;
    select count(*) into v_intelligence_count from public.evo_work_report_intelligence_items where report_id=v_report_id;
    return jsonb_build_object('ok',true,'closed',true,'duplicate_prevented',true,'report_id',v_report_id,
      'calculated_total',case when v_has_review then null else coalesce(v_total,0) end,
      'classification_status',case when v_has_review then 'review' when v_intelligence_count=0 then 'unparsed' else 'classified' end,
      'intelligence_line_count',v_intelligence_count,'task_title',v_task.title,'location',v_task.location);
  end if;
  if not v_task.is_active then raise exception 'Ky intervenim është mbyllur tashmë.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    where x.position_id is null or x.quantity is null or x.quantity<=0 or x.quantity>100000000
      or length(coalesce(x.unit,''))>40 or length(coalesce(x.description,''))>1000
  ) then raise exception 'Pozicionet ose sasitë nuk janë të vlefshme.'; end if;
  select count(*) into v_item_count from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);
  if v_item_count<>jsonb_array_length(p_items) then raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    left join public.work_positions wp on wp.id=x.position_id and wp.is_active is distinct from false
    where wp.id is null
  ) then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    join public.work_positions wp on wp.id=x.position_id
    where nullif(trim(coalesce(x.unit,'')),'') is not null
      and public.evo_normalize_report_unit(x.unit) <> public.evo_normalize_report_unit(wp.unit)
  ) then raise exception 'Njësia e raportuar nuk përputhet me katalogun e pozicioneve.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    join public.work_positions wp on wp.id=x.position_id
    join lateral (
      select count(*) n from public.evo_catalog_contract_mappings m
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
        and public.evo_normalize_report_unit(ci.unit) = public.evo_normalize_report_unit(wp.unit)
    ) mcount on true
    where wp.source_catalog_id is null or coalesce(mcount.n,0)<>1
  ) then raise exception 'Pozicioni ka më shumë se një lidhje kontraktuale; kërkohet verifikim.'; end if;

  select round(coalesce(sum(x.quantity*matched.unit_price),0),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  join lateral (
    select ci.unit_price,ci.unit
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and public.evo_normalize_report_unit(ci.unit)=public.evo_normalize_report_unit(wp.unit)
    limit 1
  ) matched on true;

  v_date:=coalesce((v_now at time zone 'Europe/Belgrade')::date,v_task.due_date);
  insert into public.work_reports(worker_id,project_id,report_date,description,status,source_intervention_task_id,calculated_total,review_note)
  values(p_worker_id,p_project_id,v_date,'Intervenimi: '||v_task.title||' · '||coalesce(v_task.location,'')||E'\n'||trim(p_comment),
    'pending',p_task_id,case when v_has_review then null else v_total end,
    case when v_has_review then 'EVO ka lënë rreshta për verifikim të kontratës.' else null end)
  returning id into v_report_id;

  insert into public.work_report_items(report_id,position_id,quantity,unit,description,unit_price)
  select v_report_id,x.position_id,x.quantity,matched.unit,left(coalesce(x.description,''),1000),matched.unit_price
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  join lateral (
    select ci.unit_price,ci.unit
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and public.evo_normalize_report_unit(ci.unit)=public.evo_normalize_report_unit(wp.unit)
    limit 1
  ) matched on true;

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
    case when e.line->>'item_type'='material' then null else nullif(e.line->>'contract_item_id','')::uuid end,
    case when e.line->>'item_type'='material' then null else nullif(e.line->>'contract_item_code','') end,
    e.line->>'match_status',nullif(e.line->>'match_reason',''),
    case when e.line->>'item_type'='work' and e.line->>'match_status' in ('matched','resolved') then nullif(e.line->>'unit_price_snapshot','')::numeric else null end,
    case when e.line->>'item_type'='work' and e.line->>'match_status' in ('matched','resolved') then nullif(e.line->>'line_total','')::numeric else null end,
    p_worker_id
  from jsonb_array_elements(p_intelligence_items) with ordinality as e(line,ordinality)
  order by e.ordinality;

  insert into public.evo_intervention_finance(priority_task_id,worker_id,closed_at,total_amount)
  values(p_task_id,p_worker_id,v_now,case when v_has_review then 0 else v_total end) returning id into v_finance_id;
  if not v_has_review then
    insert into public.evo_intervention_finance_items(intervention_finance_id,position_id,quantity,unit,unit_price)
    select v_finance_id,wri.position_id,sum(wri.quantity),min(wri.unit),min(wri.unit_price)
    from public.work_report_items wri
    where wri.report_id=v_report_id and wri.unit_price is not null
    group by wri.position_id;
  end if;

  update public.evo_priority_tasks set is_active=false,closed_at=v_now,closed_by=p_worker_id,
    resolution_note=left(trim(p_comment),3000),updated_at=v_now
    where id=p_task_id and is_active=true;
  if not found then raise exception 'Intervenimi ndryshoi gjatë ruajtjes; raporti u anulua.'; end if;
  insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict(task_id,worker_id) do update set status='completed',completion_comment=excluded.completion_comment,
    completed_at=excluded.completed_at,updated_at=excluded.updated_at;

  return jsonb_build_object('ok',true,'closed',true,'report_id',v_report_id,
    'calculated_total',case when v_has_review then null else v_total end,
    'classification_status',case when v_has_review then 'review' when v_intelligence_count=0 then 'unparsed' else 'classified' end,
    'intelligence_line_count',v_intelligence_count,
    'billable_line_count',v_item_count,
    'duplicate_prevented',false,'task_title',v_task.title,'location',v_task.location);
end;
$function$

;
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

revoke all on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb) to service_role;
revoke all on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb,jsonb) to service_role;


create or replace function public.evo_sync_intervention_finance_for_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_task_id uuid;
  v_finance_id uuid;
  v_has_review boolean;
begin
  select source_intervention_task_id into v_task_id
  from public.work_reports where id=p_report_id;
  if v_task_id is null then return; end if;

  select id into v_finance_id
  from public.evo_intervention_finance where priority_task_id=v_task_id;
  if v_finance_id is null then return; end if;

  select exists(
    select 1 from public.evo_work_report_intelligence_items
    where report_id=p_report_id and match_status='needs_review'
  ) into v_has_review;

  delete from public.evo_intervention_finance_items
  where intervention_finance_id=v_finance_id;

  if v_has_review then
    update public.evo_intervention_finance set total_amount=0 where id=v_finance_id;
    return;
  end if;

  insert into public.evo_intervention_finance_items(intervention_finance_id,position_id,quantity,unit,unit_price)
  select v_finance_id,wri.position_id,sum(wri.quantity),min(wri.unit),min(wri.unit_price)
  from public.work_report_items wri
  where wri.report_id=p_report_id and wri.unit_price is not null
  group by wri.position_id;

  update public.evo_intervention_finance
  set total_amount=coalesce((
    select round(sum(wri.quantity*wri.unit_price),2)
    from public.work_report_items wri
    where wri.report_id=p_report_id and wri.unit_price is not null
  ),0)
  where id=v_finance_id;
end;
$function$;

create or replace function public.evo_sync_intervention_finance_from_row()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_report_id uuid;
begin
  if tg_op='DELETE' then
    v_report_id:=old.report_id;
  else
    v_report_id:=new.report_id;
  end if;
  perform public.evo_sync_intervention_finance_for_report(v_report_id);
  if tg_op='DELETE' then return old; else return new; end if;
end;
$function$;

drop trigger if exists evo_sync_intervention_finance_work_items on public.work_report_items;
create trigger evo_sync_intervention_finance_work_items
after insert or update or delete on public.work_report_items
for each row execute function public.evo_sync_intervention_finance_from_row();

drop trigger if exists evo_sync_intervention_finance_intelligence_items on public.evo_work_report_intelligence_items;
create trigger evo_sync_intervention_finance_intelligence_items
after insert or update or delete on public.evo_work_report_intelligence_items
for each row execute function public.evo_sync_intervention_finance_from_row();

revoke all on function public.evo_sync_intervention_finance_for_report(uuid) from public,anon,authenticated;
revoke all on function public.evo_sync_intervention_finance_from_row() from public,anon,authenticated;

