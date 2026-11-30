create or replace function public.evo_complete_intervention_report(
  p_task_id uuid,
  p_worker_id uuid,
  p_project_id uuid,
  p_comment text,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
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

  if not exists (
    select 1 from public.profiles
    where id = p_worker_id and role = 'worker' and is_active is distinct from false
  ) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_task
  from public.evo_priority_tasks
  where id = p_task_id
  for update;

  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;

  select * into v_project
  from public.projects
  where id = p_project_id and status = 'active';

  if not found then raise exception 'Projekti nuk ekziston ose nuk është aktiv.'; end if;

  if v_task.claimed_by is not null and v_task.claimed_by <> p_worker_id then
    raise exception 'Intervenimi i është caktuar një punëtori tjetër.';
  end if;

  select id into v_report_id
  from public.work_reports
  where source_intervention_task_id = p_task_id
  limit 1;

  if v_report_id is not null then
    update public.evo_priority_tasks
    set is_active=false, closed_at=coalesce(closed_at,v_now),
        closed_by=coalesce(closed_by,p_worker_id),
        resolution_note=left(trim(p_comment),3000), updated_at=v_now
    where id=p_task_id;

    insert into public.evo_priority_task_updates
      (task_id,worker_id,status,completion_comment,completed_at,updated_at)
    values (p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
    on conflict (task_id,worker_id) do update
      set status='completed',completion_comment=excluded.completion_comment,
          completed_at=coalesce(public.evo_priority_task_updates.completed_at,excluded.completed_at),
          updated_at=excluded.updated_at;

    select coalesce(calculated_total,0) into v_total
    from public.work_reports where id=v_report_id;
    return jsonb_build_object('ok',true,'closed',true,'duplicate_prevented',true,
      'report_id',v_report_id,'calculated_total',coalesce(v_total,0),
      'task_title',v_task.title,'location',v_task.location);
  end if;

  if not v_task.is_active then raise exception 'Ky intervenim është mbyllur tashmë.'; end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text)
    where x.position_id is null or x.quantity is null or x.quantity <= 0
       or x.quantity > 100000000 or nullif(trim(coalesce(x.unit,'')),'') is null
       or length(x.unit) > 40
  ) then
    raise exception 'Pozicionet, sasitë ose njësitë nuk janë të vlefshme.';
  end if;

  select count(*) into v_item_count
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text);

  if v_item_count <> jsonb_array_length(p_items) then
    raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text)
    left join public.work_positions p on p.id=x.position_id and p.is_active is distinct from false
    left join public.work_position_prices pr on pr.position_id=x.position_id
    where p.id is null or pr.position_id is null
  ) then
    raise exception 'Mungon pozicioni aktiv ose çmimi në katalog. Raporti nuk u mbyll.';
  end if;

  select round(sum(x.quantity * pr.price),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text)
  join public.work_position_prices pr on pr.position_id=x.position_id;

  v_date := coalesce(v_task.due_date,(now() at time zone 'Europe/Belgrade')::date);

  insert into public.work_reports
    (worker_id,project_id,report_date,description,status,source_intervention_task_id,calculated_total)
  values
    (p_worker_id,p_project_id,v_date,
     'Intervenimi: '||v_task.title||' · '||coalesce(v_task.location,'')||E'\n'||trim(p_comment),
     'pending',p_task_id,v_total)
  returning id into v_report_id;

  insert into public.work_report_items
    (report_id,position_id,quantity,unit,description,unit_price)
  select v_report_id,x.position_id,x.quantity,trim(x.unit),left(coalesce(x.description,''),1000),pr.price
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_position_prices pr on pr.position_id=x.position_id;

  update public.evo_priority_tasks
  set is_active=false,closed_at=v_now,closed_by=p_worker_id,
      resolution_note=left(trim(p_comment),3000),updated_at=v_now
  where id=p_task_id and is_active=true;

  if not found then raise exception 'Intervenimi ndryshoi gjatë ruajtjes; raporti u anulua.'; end if;

  insert into public.evo_priority_task_updates
    (task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values (p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict (task_id,worker_id) do update
    set status='completed',completion_comment=excluded.completion_comment,
        completed_at=excluded.completed_at,updated_at=excluded.updated_at;

  return jsonb_build_object('ok',true,'closed',true,'report_id',v_report_id,
    'calculated_total',v_total,'duplicate_prevented',false,
    'task_title',v_task.title,'location',v_task.location);
end;
$$;

revoke all on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb) to service_role;
