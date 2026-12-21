begin;

-- The inactive legacy "fdb" catalog row is exposed only inside intervention
-- completion; it remains unavailable in ordinary daily-report forms.
do $migration$
declare
  v_definition text;
  v_old_position_guard text := 'left join public.work_positions wp on wp.id=x.position_id and wp.is_active is distinct from false';
  v_new_position_guard text := 'left join public.work_positions wp on wp.id=x.position_id and (wp.is_active is distinct from false or (lower(btrim(wp.name))=''fdb'' and lower(trim(wp.unit)) in (''copë'',''cope'',''cop'',''copa'') and lower(trim(x.unit)) in (''copë'',''cope'',''cop'',''copa'')))';
  v_old_mapping_guard text := 'where wp.source_catalog_id is null or coalesce(mcount.n,0)<>1';
  v_new_mapping_guard text := 'where (wp.source_catalog_id is null or coalesce(mcount.n,0)<>1)'||E'\n'||
    '      and not (wp.source_catalog_id is null and lower(btrim(wp.name))=''fdb'''||
    ' and lower(trim(wp.unit)) in (''copë'',''cope'',''cop'',''copa'')'||
    ' and lower(trim(x.unit)) in (''copë'',''cope'',''cop'',''copa''))';
  v_old_total text := 'sum(x.quantity*matched.unit_price)';
  v_new_total text := 'sum(x.quantity*coalesce(matched.unit_price,case when wp.source_catalog_id is null and lower(btrim(wp.name))=''fdb'' and lower(trim(wp.unit)) in (''copë'',''cope'',''cop'',''copa'') and lower(trim(x.unit)) in (''copë'',''cope'',''cop'',''copa'') then 2.10::numeric end))';
  v_old_cols text := 'insert into public.work_report_items(report_id,position_id,quantity,unit,description)';
  v_new_cols text := 'insert into public.work_report_items(report_id,position_id,quantity,unit,description,unit_price)';
  v_old_select text := 'left(coalesce(x.description,''''),1000)'||E'\n  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)'||E'\n  join public.work_positions wp on wp.id=x.position_id;';
  v_new_select text := 'left(coalesce(x.description,''''),1000),'||E'\n    coalesce((select ci.unit_price from public.evo_catalog_contract_mappings m join public.evo_contract_items ci on ci.id=m.contract_item_id where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id limit 1),'||
    'case when wp.source_catalog_id is null and lower(btrim(wp.name))=''fdb'' and lower(trim(wp.unit)) in (''copë'',''cope'',''cop'',''copa'') and lower(trim(x.unit)) in (''copë'',''cope'',''cop'',''copa'') then 2.10::numeric end)'||
    E'\n  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)'||
    E'\n  join public.work_positions wp on wp.id=x.position_id;';
  v_old_date text := 'v_date:=coalesce(v_task.due_date,(now() at time zone ''Europe/Belgrade'')::date);';
  v_new_date text := 'v_date:=coalesce((v_now at time zone ''Europe/Belgrade'')::date,v_task.due_date);';
begin
  v_definition := pg_get_functiondef('public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  if position(v_old_position_guard in v_definition)=0
     or position(v_old_mapping_guard in v_definition)=0
     or position(v_old_total in v_definition)=0
     or position(v_old_cols in v_definition)=0
     or position(v_old_select in v_definition)=0
     or position(v_old_date in v_definition)=0 then
    raise exception 'Intervention completion function differs from the audited version; migration stopped safely.';
  end if;
  v_definition := replace(v_definition,v_old_position_guard,v_new_position_guard);
  v_definition := replace(v_definition,v_old_mapping_guard,v_new_mapping_guard);
  v_definition := replace(v_definition,v_old_total,v_new_total);
  v_definition := replace(v_definition,v_old_cols,v_new_cols);
  v_definition := replace(v_definition,v_old_select,v_new_select);
  v_definition := replace(v_definition,v_old_date,v_new_date);
  execute v_definition;
end
$migration$;

-- Allow this inactive legacy FDB row only when it belongs to an intervention
-- archive report; all normal reports still require active positions.
do $trigger_patch$
declare
  v_definition text;
  v_old text := 'from public.work_positions wp where wp.id=new.position_id and wp.is_active is distinct from false;';
  v_new text := 'from public.work_positions wp where wp.id=new.position_id and (wp.is_active is distinct from false or (lower(btrim(wp.name))=''fdb'' and exists (select 1 from public.work_reports wr where wr.id=new.report_id and wr.source_intervention_task_id is not null)));';
begin
  v_definition := pg_get_functiondef('public.evo_link_work_report_item_to_contract()'::regprocedure);
  if position(v_old in v_definition)=0 then
    raise exception 'Work-report contract trigger differs from the audited version; migration stopped safely.';
  end if;
  execute replace(v_definition,v_old,v_new);
end
$trigger_patch$;

-- Backfill the one confirmed historical completion: one FDB mounted by Geta.
-- This uses the original task, worker and actual closure date, and is idempotent.
do $backfill$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_position_id uuid;
  v_report_id uuid;
  v_finance_id uuid;
begin
  select t.* into v_task
  from public.evo_priority_tasks t
  join public.projects p on p.id=t.project_id
  where t.id='ebcb138a-9090-47c3-902f-05c498522091'
    and p.name='Intervenimet'
    and t.is_active=false
    and t.closed_at is not null
    and t.closed_by is not null
    and t.closed_by=t.claimed_by
    and t.resolution_note ilike '%montu FDB%';
  if not found then
    raise exception 'Confirmed closed FDB intervention was not found; no historical record was created.';
  end if;

  select wp.id into v_position_id
  from public.work_positions wp
  where lower(btrim(wp.name))='fdb'
    and lower(trim(wp.unit)) in ('copë','cope','cop','copa');
  if v_position_id is null then
    raise exception 'FDB position with piece unit was not found; no historical record was created.';
  end if;

  insert into public.work_reports
    (worker_id,project_id,report_date,description,status,source_intervention_task_id,calculated_total)
  values
    (v_task.closed_by,v_task.project_id,
     (v_task.closed_at at time zone 'Europe/Belgrade')::date,
     'Intervenimi: '||v_task.title||' · '||coalesce(v_task.location,'')||E'\n'||v_task.resolution_note,
     'pending',v_task.id,2.10)
  on conflict (source_intervention_task_id) where source_intervention_task_id is not null do nothing;

  select wr.id into v_report_id
  from public.work_reports wr
  where wr.source_intervention_task_id=v_task.id;
  if v_report_id is null then raise exception 'Historical intervention report was not created.'; end if;

  insert into public.work_report_items
    (report_id,position_id,quantity,unit,description,unit_price)
  select v_report_id,v_position_id,1,'copë',v_task.resolution_note,2.10
  where not exists (
    select 1 from public.work_report_items i
    where i.report_id=v_report_id and i.position_id=v_position_id
  );

  insert into public.evo_intervention_finance
    (priority_task_id,worker_id,closed_at,total_amount)
  values (v_task.id,v_task.closed_by,v_task.closed_at,2.10)
  on conflict (priority_task_id) do nothing;

  select f.id into v_finance_id
  from public.evo_intervention_finance f
  where f.priority_task_id=v_task.id;

  insert into public.evo_intervention_finance_items
    (intervention_finance_id,position_id,quantity,unit,unit_price)
  select v_finance_id,i.position_id,sum(i.quantity),min(i.unit),min(i.unit_price)
  from public.work_report_items i
  where i.report_id=v_report_id and i.unit_price is not null
  group by i.position_id
  on conflict (intervention_finance_id,position_id) do nothing;

  update public.evo_intervention_finance f
  set total_amount=coalesce((
    select round(sum(i.quantity*i.unit_price),2)
    from public.evo_intervention_finance_items i
    where i.intervention_finance_id=f.id
  ),0)
  where f.id=v_finance_id;
end
$backfill$;

commit;