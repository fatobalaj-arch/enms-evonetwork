-- Workers may submit intervention expense reports, but must never read
-- their financial totals or item price snapshots. Realtime row policies are
-- additive, so remove the worker-owned read policies added previously.
begin;

drop policy if exists evo_intervention_expense_reports_realtime_read
  on public.evo_intervention_expense_reports;
drop policy if exists evo_intervention_expense_report_items_realtime_read
  on public.evo_intervention_expense_report_items;

-- Reassert the administrator-only read boundary for both finance tables.
drop policy if exists evo_intervention_expense_reports_admin_read
  on public.evo_intervention_expense_reports;
create policy evo_intervention_expense_reports_admin_read
  on public.evo_intervention_expense_reports
  for select to authenticated
  using (private.is_admin());

drop policy if exists evo_intervention_expense_report_items_admin_read
  on public.evo_intervention_expense_report_items;
create policy evo_intervention_expense_report_items_admin_read
  on public.evo_intervention_expense_report_items
  for select to authenticated
  using (private.is_admin());

-- Daily intelligence rows contain unit_price_snapshot and line_total.
-- Workers submit these through the trusted API and do not need direct table reads.
-- The former owner-or-admin policy exposed the financial columns to the worker.
drop policy if exists evo_work_report_intelligence_items_read
  on public.evo_work_report_intelligence_items;
create policy evo_work_report_intelligence_items_admin_read
  on public.evo_work_report_intelligence_items
  for select to authenticated
  using (private.is_admin());

commit;
