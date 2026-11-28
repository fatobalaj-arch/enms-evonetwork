-- When a previously unmapped intervention position is linked later,
-- populate its tariff snapshot before an administrator can approve billing.
create or replace function public.evo_review_intervention_expense_report(
  p_report_id uuid,p_admin_id uuid,p_decision text,p_note text default null
) returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_report public.evo_intervention_expense_reports%rowtype;
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_missing integer;
  v_posted integer := 0;
begin
  if p_report_id is null or p_admin_id is null or p_decision not in ('approved','rejected')
     or length(coalesce(p_note,''))>2000 then raise exception 'Vendimi ose të dhënat e verifikimit nuk janë të vlefshme.'; end if;
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin' and is_active is distinct from false) then
    raise exception 'Vetëm administratori aktiv mund të verifikojë raportin.';
  end if;
  select * into v_report from public.evo_intervention_expense_reports where id=p_report_id for update;
  if not found then raise exception 'Raporti nuk u gjet.'; end if;
  if v_report.status in ('approved','rejected') then return jsonb_build_object('ok',true,'already_reviewed',true,'status',v_report.status); end if;
  if p_decision='rejected' then
    update public.evo_intervention_expense_reports set status='rejected',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note=nullif(trim(coalesce(p_note,'')),''),updated_at=now() where id=p_report_id;
    return jsonb_build_object('ok',true,'status','rejected','billing_posted',0);
  end if;
  select * into v_task from public.evo_priority_tasks where id=v_report.priority_task_id;
  select * into v_project from public.projects where id=v_task.project_id;
  if v_task.id is null or v_project.id is null or v_project.contract_id is null then
    update public.evo_intervention_expense_reports set status='review_required',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note='Mungon lidhja e projektit me kontratën. Lidhja financiare kërkon verifikim manual.',updated_at=now()
    where id=p_report_id;
    return jsonb_build_object('ok',true,'status','review_required','billing_posted',0);
  end if;
  select count(*) into v_missing
  from public.evo_intervention_expense_report_items i
  left join public.work_positions wp on wp.id=i.position_id
  left join lateral (
    select count(*) matches from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and lower(trim(ci.unit))=lower(trim(wp.unit)) and lower(trim(wp.unit))=lower(trim(i.unit))
  ) matched on true
  where i.report_id=p_report_id and (wp.id is null or wp.source_catalog_id is null or coalesce(matched.matches,0)<>1);
  if v_missing>0 then
    update public.evo_intervention_expense_reports set status='review_required',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note='Një ose më shumë pozicione nuk kanë lidhje unike me kontratën ose njësia nuk përputhet. Kërkohet verifikim manual.',updated_at=now()
    where id=p_report_id;
    return jsonb_build_object('ok',true,'status','review_required','unmapped_lines',v_missing,'billing_posted',0);
  end if;

  -- Fill only missing snapshots; preserve valid prices captured when the report was submitted.
  update public.evo_intervention_expense_report_items i
  set unit_price_snapshot=ci.unit_price
  from public.work_positions wp
  join public.evo_catalog_contract_mappings m
    on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id
    and lower(trim(ci.unit))=lower(trim(wp.unit))
  where i.report_id=p_report_id and wp.id=i.position_id
    and lower(trim(wp.unit))=lower(trim(i.unit))
    and i.unit_price_snapshot=0;

  update public.evo_intervention_expense_reports
  set calculated_total=(
      select coalesce(round(sum(i.quantity*i.unit_price_snapshot),2),0)
      from public.evo_intervention_expense_report_items i where i.report_id=p_report_id
    ),
    updated_at=now()
  where id=p_report_id;

  insert into public.evo_billing_entries
    (source_module,source_record_id,source_line_key,project_id,contract_id,contract_item_id,item_code,
     description_snapshot,unit_snapshot,quantity,unit_price_snapshot,total_amount,billing_status)
  select 'intervention_expense',v_report.id,i.id::text,v_project.id,v_project.contract_id,ci.id,ci.item_code,
    ci.description,ci.unit,i.quantity,i.unit_price_snapshot,round(i.quantity*i.unit_price_snapshot,2),'posted'
  from public.evo_intervention_expense_report_items i
  join public.work_positions wp on wp.id=i.position_id
  join public.evo_catalog_contract_mappings m on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id
    and lower(trim(ci.unit))=lower(trim(wp.unit)) and lower(trim(wp.unit))=lower(trim(i.unit))
  where i.report_id=p_report_id
  on conflict (source_module,source_record_id,source_line_key) do nothing;
  get diagnostics v_posted = row_count;
  update public.evo_intervention_expense_reports set status='approved',reviewed_by=p_admin_id,reviewed_at=now(),
    review_note=nullif(trim(coalesce(p_note,'')),''),updated_at=now() where id=p_report_id;
  return jsonb_build_object('ok',true,'status','approved','billing_posted',v_posted);
end;
$function$;

revoke all on function public.evo_review_intervention_expense_report(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.evo_review_intervention_expense_report(uuid,uuid,text,text) to service_role;

