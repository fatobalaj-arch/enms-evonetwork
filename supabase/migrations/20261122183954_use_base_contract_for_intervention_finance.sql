begin;

alter table public.evo_intervention_expense_reports
  add column if not exists contract_id uuid references public.evo_contracts(id) on delete restrict;

alter table public.evo_intervention_expense_report_items
  add column if not exists contract_item_id uuid references public.evo_contract_items(id) on delete restrict,
  add column if not exists contract_item_code_snapshot text,
  add column if not exists contract_description_snapshot text;

create or replace function public.evo_submit_priority_intervention_expense_report(
  p_task_id uuid,
  p_worker_id uuid,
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
  if v_task.project_id is null then
    raise exception 'Intervenimi nuk është lidhur me projekt. Raporti financiar nuk mund të llogaritet.';
  end if;

  select * into v_project from public.projects where id = v_task.project_id;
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
    where x.position_id is null or x.quantity is null or x.quantity <= 0
       or x.quantity > 100000000
       or nullif(trim(coalesce(x.unit,'')), '') is null or length(x.unit) > 40
       or length(coalesce(x.description,'')) > 1000
  ) then
    raise exception 'Pozicionet ose sasitë e shpenzimeve nuk janë të vlefshme.';
  end if;

  select count(*) into v_count
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text);
  if v_count <> jsonb_array_length(p_items) then
    raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.';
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
$$;

revoke all on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) to service_role;

commit;
