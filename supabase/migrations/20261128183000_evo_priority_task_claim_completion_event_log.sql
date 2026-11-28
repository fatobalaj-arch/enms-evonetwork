-- Complete the priority-intervention audit trail in the same transaction as claim/close.
-- Function bodies are based on the current production definitions; only event inserts are added.
CREATE OR REPLACE FUNCTION public.claim_evo_priority_task(p_task_id uuid, p_worker_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_task public.evo_priority_tasks%rowtype;
 v_update public.evo_priority_task_updates%rowtype;
begin
 if p_task_id is null or p_worker_id is null then
  raise exception 'Intervenimi ose punëtori nuk është i vlefshëm.';
 end if;

 if not exists(
  select 1 from public.profiles
  where id=p_worker_id and role='worker' and is_active is distinct from false
 ) then
  raise exception 'Llogaria e punëtorit nuk është aktive.';
 end if;

 update public.evo_priority_tasks
 set claimed_by=p_worker_id,claimed_at=now(),updated_at=now()
 where id=p_task_id and is_active=true and claimed_by is null
 returning * into v_task;

 if not found then
  select * into v_task from public.evo_priority_tasks where id=p_task_id;
  if not found or v_task.is_active=false then
   return jsonb_build_object('ok',false,'reason','not_available');
  end if;
  if v_task.claimed_by=p_worker_id then
   select * into v_update from public.evo_priority_task_updates
   where task_id=p_task_id and worker_id=p_worker_id;
   return jsonb_build_object('ok',true,'already_claimed',true,'task_id',p_task_id,'status',coalesce(v_update.status,'accepted'));
  end if;
  return jsonb_build_object('ok',false,'reason','already_claimed','claimed_by',v_task.claimed_by);
 end if;

 insert into public.evo_priority_task_updates(task_id,worker_id,status,accepted_at,updated_at)
 values(p_task_id,p_worker_id,'accepted',now(),now())
 on conflict(task_id,worker_id) do update
 set status=case when public.evo_priority_task_updates.status='new'
                 then 'accepted' else public.evo_priority_task_updates.status end,
     accepted_at=coalesce(public.evo_priority_task_updates.accepted_at,now()),
     updated_at=now()
 where public.evo_priority_task_updates.status in ('new','accepted','in_progress')
 returning * into v_update;

 if not found then
  raise exception 'Caktimi i mëparshëm i punëtorit nuk lejon marrjen e kësaj detyre.';
 end if;

 insert into public.evo_priority_task_events(task_id,actor_id,worker_id,event_type,previous_status,note)
 values(p_task_id,p_worker_id,p_worker_id,'claimed',null,'Punëtori mori intervenimin.');

 return jsonb_build_object('ok',true,'task_id',p_task_id,'claimed_by',p_worker_id,
  'claimed_at',v_task.claimed_at,'status',v_update.status);
end;
$function$;

revoke all on function public.claim_evo_priority_task(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_evo_priority_task(uuid, uuid) to service_role;

CREATE OR REPLACE FUNCTION public.evo_complete_intervention_report(p_task_id uuid, p_worker_id uuid, p_project_id uuid, p_comment text, p_items jsonb)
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
  v_now timestamptz := now();
  v_date date;
begin
  if p_worker_id is null or p_task_id is null or p_project_id is null
     or length(trim(coalesce(p_comment,''))) < 3
     or length(coalesce(p_comment,'')) > 3000
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 100 then
    raise exception 'Të dhënat e raportit nuk janë të vlefshme.';
  end if;
  if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is distinct from false) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.project_id is distinct from p_project_id then
    raise exception 'Projekti i raportit nuk përputhet me projektin e intervenimit.';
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
    return jsonb_build_object('ok',true,'closed',true,'duplicate_prevented',true,'report_id',v_report_id,
      'calculated_total',coalesce(v_total,0),'task_title',v_task.title,'location',v_task.location);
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
    left join public.work_positions wp on wp.id=x.position_id and (wp.is_active is distinct from false or (lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa')))
    where wp.id is null
  ) then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    join public.work_positions wp on wp.id=x.position_id
    where nullif(trim(coalesce(x.unit,'')),'') is not null
      and (case lower(trim(x.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(x.unit)) end)
      <> (case lower(trim(wp.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(wp.unit)) end)
  ) then raise exception 'Njësia e raportuar nuk përputhet me katalogun e pozicioneve.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    join public.work_positions wp on wp.id=x.position_id
    join lateral (
      select count(*) n from public.evo_catalog_contract_mappings m
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
        and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
        = (case lower(trim(wp.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(wp.unit)) end)
    ) mcount on true
    where (wp.source_catalog_id is null or coalesce(mcount.n,0)<>1)
      and not (wp.source_catalog_id is null and lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa'))
  ) then raise exception 'Pozicioni ka më shumë se një lidhje kontraktuale; kërkohet verifikim.'; end if;

  select round(coalesce(sum(x.quantity*coalesce(matched.unit_price,case when wp.source_catalog_id is null and lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa') then 2.10::numeric end)),0),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  left join lateral (
    select ci.unit_price
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
      = (case lower(trim(wp.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(wp.unit)) end)
    limit 1
  ) matched on true;

  v_date:=coalesce((v_now at time zone 'Europe/Belgrade')::date,v_task.due_date);
  insert into public.work_reports(worker_id,project_id,report_date,description,status,source_intervention_task_id,calculated_total)
  values(p_worker_id,p_project_id,v_date,'Intervenimi: '||v_task.title||' · '||coalesce(v_task.location,'')||E'\n'||trim(p_comment),
    'pending',p_task_id,v_total) returning id into v_report_id;

  insert into public.work_report_items(report_id,position_id,quantity,unit,description,unit_price)
  select v_report_id,x.position_id,x.quantity,coalesce(nullif(trim(x.unit),''),wp.unit),
    left(coalesce(x.description,''),1000),
    coalesce((select ci.unit_price from public.evo_catalog_contract_mappings m join public.evo_contract_items ci on ci.id=m.contract_item_id where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id limit 1),case when wp.source_catalog_id is null and lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa') then 2.10::numeric end)
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id;

  insert into public.evo_intervention_finance(priority_task_id,worker_id,closed_at,total_amount)
  values(p_task_id,p_worker_id,v_now,v_total) returning id into v_finance_id;
  insert into public.evo_intervention_finance_items(intervention_finance_id,position_id,quantity,unit,unit_price)
  select v_finance_id,wri.position_id,sum(wri.quantity),min(wri.unit),min(wri.unit_price)
  from public.work_report_items wri
  where wri.report_id=v_report_id and wri.unit_price is not null
  group by wri.position_id;

  update public.evo_priority_tasks set is_active=false,closed_at=v_now,closed_by=p_worker_id,
    resolution_note=left(trim(p_comment),3000),updated_at=v_now
    where id=p_task_id and is_active=true;
  if not found then raise exception 'Intervenimi ndryshoi gjatë ruajtjes; raporti u anulua.'; end if;
  insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict(task_id,worker_id) do update set status='completed',completion_comment=excluded.completion_comment,
    completed_at=excluded.completed_at,updated_at=excluded.updated_at;

  insert into public.evo_priority_task_events(task_id,actor_id,worker_id,event_type,previous_status,note)
  values(p_task_id,p_worker_id,p_worker_id,'completed','active',left(trim(p_comment),2000));

  return jsonb_build_object('ok',true,'closed',true,'report_id',v_report_id,'calculated_total',v_total,
    'duplicate_prevented',false,'task_title',v_task.title,'location',v_task.location);
end;
$function$;

revoke all on function public.evo_complete_intervention_report(uuid, uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.evo_complete_intervention_report(uuid, uuid, uuid, text, jsonb) to service_role;
