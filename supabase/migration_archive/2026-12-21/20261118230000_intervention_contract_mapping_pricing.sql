-- Resolve intervention prices through the authoritative catalog-to-contract mapping.
-- Never infer a tariff from a fuzzy description match.
create or replace function public.evo_submit_priority_intervention_expense_report(
  p_task_id uuid,
  p_worker_id uuid,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
  v_total numeric(14,2);
  v_count integer;
  v_unmapped integer;
begin
  if p_task_id is null or p_worker_id is null or jsonb_typeof(p_items)<>'array'
     or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>100 then
    raise exception 'Raporti duhet të ketë 1 deri në 100 pozicione.';
  end if;
  if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is distinct from false) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;
  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Vetëm punëtori përgjegjës mund të raportojë punën.';
  end if;
  if not v_task.is_active then raise exception 'Intervenimi është mbyllur; raporti nuk mund të ndryshohet.'; end if;
  select * into v_project from public.projects where id=v_task.project_id;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    where x.position_id is null or x.quantity is null or x.quantity<=0 or x.quantity>100000000
      or nullif(trim(coalesce(x.unit,'')),'') is null or length(x.unit)>40
      or length(coalesce(x.description,''))>1000
  ) then raise exception 'Pozicionet, sasitë ose njësitë nuk janë të vlefshme.'; end if;
  select count(*) into v_count from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);
  if v_count<>jsonb_array_length(p_items) then raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.'; end if;
  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    left join public.work_positions wp on wp.id=x.position_id and wp.is_active is distinct from false
    where wp.id is null
  ) then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;

  select id into v_report_id from public.evo_intervention_expense_reports where priority_task_id=p_task_id;
  if v_report_id is not null then
    return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',true);
  end if;

  select count(*) into v_unmapped
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  left join lateral (
    select count(*) as matches
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id
      and m.contract_id=v_project.contract_id
      and lower(trim(ci.unit))=lower(trim(wp.unit))
      and lower(trim(wp.unit))=lower(trim(x.unit))
  ) matched on true
  where v_project.contract_id is null or wp.source_catalog_id is null or coalesce(matched.matches,0)<>1;

  select round(sum(x.quantity*ci.unit_price),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  join public.evo_catalog_contract_mappings m
    on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id
    and lower(trim(ci.unit))=lower(trim(wp.unit))
    and lower(trim(wp.unit))=lower(trim(x.unit));

  insert into public.evo_intervention_expense_reports(priority_task_id,worker_id,status,calculated_total,review_note)
  values(p_task_id,p_worker_id,
    case when v_unmapped>0 then 'review_required' else 'pending' end,
    coalesce(v_total,0),
    case when v_unmapped>0 then 'Një ose më shumë pozicione kërkojnë lidhje manuale me kontratën ose kontroll të njësisë.' else null end)
  returning id into v_report_id;

  insert into public.evo_intervention_expense_report_items(report_id,position_id,quantity,unit,description,unit_price_snapshot)
  select v_report_id,x.position_id,x.quantity,trim(x.unit),left(coalesce(x.description,''),1000),
    coalesce((
      select ci.unit_price
      from public.work_positions wp
      join public.evo_catalog_contract_mappings m
        on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where wp.id=x.position_id
        and lower(trim(ci.unit))=lower(trim(wp.unit))
        and lower(trim(wp.unit))=lower(trim(x.unit))
      limit 1
    ),0)
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);

  return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',false,'review_required',v_unmapped>0);
end;
$function$;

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
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin' and is_active is distinct from false) then
    raise exception 'Vetëm administratori aktiv mund të verifikojë raportin.';
  end if;

  select * into v_report from public.evo_intervention_expense_reports where id=p_report_id for update;
  if not found then raise exception 'Raporti nuk u gjet.'; end if;
  if v_report.status in ('approved','rejected') then
    return jsonb_build_object('ok',true,'already_reviewed',true,'status',v_report.status);
  end if;

  select * into v_task from public.evo_priority_tasks where id=v_report.priority_task_id;
  select * into v_project from public.projects where id=v_task.project_id;
  if v_task.id is null or v_project.id is null or v_project.contract_id is null then
    update public.evo_intervention_expense_reports
    set status='review_required',reviewed_by=p_admin_id,reviewed_at=now(),
        review_note='Mungon lidhja e projektit me kontratën. Lidhja financiare kërkon verifikim manual.',
        updated_at=now()
    where id=p_report_id;
    return jsonb_build_object('ok',true,'status','review_required','billing_posted',0);
  end if;

  select count(*) into v_missing
  from public.evo_intervention_expense_report_items i
  left join public.work_positions wp on wp.id=i.position_id
  left join lateral (
    select count(*) as matches
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id
      and m.contract_id=v_project.contract_id
      and lower(trim(ci.unit))=lower(trim(wp.unit))
      and lower(trim(wp.unit))=lower(trim(i.unit))
  ) matched on true
  where i.report_id=p_report_id
    and (wp.id is null or wp.source_catalog_id is null or coalesce(matched.matches,0)<>1);

  if v_missing>0 then
    update public.evo_intervention_expense_reports
    set status='review_required',reviewed_by=p_admin_id,reviewed_at=now(),
        review_note='Një ose më shumë pozicione nuk kanë lidhje unike me kontratën ose njësia nuk përputhet. Kërkohet verifikim manual.',
        updated_at=now()
    where id=p_report_id;
    return jsonb_build_object('ok',true,'status','review_required','unmapped_lines',v_missing,'billing_posted',0);
  end if;

  insert into public.evo_billing_entries
    (source_module,source_record_id,source_line_key,project_id,contract_id,contract_item_id,
     item_code,description_snapshot,unit_snapshot,quantity,unit_price_snapshot,total_amount,billing_status)
  select 'intervention_expense',v_report.id,i.id::text,v_project.id,v_project.contract_id,ci.id,
         ci.item_code,ci.description,ci.unit,i.quantity,i.unit_price_snapshot,
         round(i.quantity*i.unit_price_snapshot,2),'posted'
  from public.evo_intervention_expense_report_items i
  join public.work_positions wp on wp.id=i.position_id
  join public.evo_catalog_contract_mappings m
    on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id
    and lower(trim(ci.unit))=lower(trim(wp.unit))
    and lower(trim(wp.unit))=lower(trim(i.unit))
  where i.report_id=p_report_id
  on conflict (source_module,source_record_id,source_line_key) do nothing;

  get diagnostics v_posted = row_count;
  update public.evo_intervention_expense_reports
  set status='approved',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note=nullif(trim(coalesce(p_note,'')),''),
      updated_at=now()
  where id=p_report_id;

  return jsonb_build_object('ok',true,'status','approved','billing_posted',v_posted);
end;
$function$;

revoke all on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.evo_review_intervention_expense_report(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) to service_role;
grant execute on function public.evo_review_intervention_expense_report(uuid,uuid,text,text) to service_role;
