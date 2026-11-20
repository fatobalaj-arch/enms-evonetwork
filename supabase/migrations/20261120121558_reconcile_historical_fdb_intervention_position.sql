begin;
do $reconcile$
declare
  v_task_id uuid := 'ebcb138a-9090-47c3-902f-05c498522091';
  v_report_id uuid;
  v_finance_id uuid;
  v_fdb_position_id uuid := 'e3079daf-aa48-4973-ba4a-304fd9537ae3';
  v_contract_position_id uuid := 'c875ae4d-1648-4f2b-9c6e-0b5184bbe4d0';
begin
  select wr.id into v_report_id
  from public.work_reports wr
  where wr.source_intervention_task_id=v_task_id;
  select f.id into v_finance_id
  from public.evo_intervention_finance f
  where f.priority_task_id=v_task_id;
  if v_report_id is null or v_finance_id is null then
    raise exception 'Historical intervention report or finance ledger is missing; reconciliation stopped.';
  end if;
  if not exists (
    select 1 from public.work_positions wp
    where wp.id=v_contract_position_id
      and wp.is_active is distinct from false
      and wp.source_catalog_id is not null
      and lower(trim(wp.unit)) in ('copë','cope','cop','copa')
  ) then
    raise exception 'The official contract-mapped ODF/FDB mounting position is not valid; reconciliation stopped.';
  end if;
  if not exists (
    select 1 from public.evo_intervention_finance_items fi
    where fi.intervention_finance_id=v_finance_id
      and fi.position_id=v_contract_position_id
      and fi.quantity=1 and fi.unit_price=2.10
  ) then
    raise exception 'The existing contract-priced FDB mounting line was not found; reconciliation stopped.';
  end if;

  update public.work_report_items
  set position_id=v_contract_position_id,unit='copë'
  where report_id=v_report_id and position_id=v_fdb_position_id;

  delete from public.evo_intervention_finance_items
  where intervention_finance_id=v_finance_id
    and position_id=v_fdb_position_id
    and quantity=1 and unit_price=2.10;

  update public.work_reports wr
  set calculated_total=coalesce((
    select round(sum(i.quantity*i.unit_price),2)
    from public.work_report_items i
    where i.report_id=wr.id and i.unit_price is not null
  ),0)
  where wr.id=v_report_id;

  update public.evo_intervention_finance f
  set total_amount=coalesce((
    select round(sum(i.quantity*i.unit_price),2)
    from public.evo_intervention_finance_items i
    where i.intervention_finance_id=f.id
  ),0)
  where f.id=v_finance_id;
end
$reconcile$;
commit;