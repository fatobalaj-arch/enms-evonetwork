alter policy "evo_gpon_expansion_records_realtime_read" on public.evo_gpon_expansion_records using (((select private.is_admin()) OR (created_by = (select auth.uid()))));
alter policy "evo_gpon_report_items_realtime_read" on public.evo_gpon_report_items using (((select private.is_admin()) OR (EXISTS ( SELECT 1
   FROM evo_gpon_reports r
  WHERE ((r.id = evo_gpon_report_items.report_id) AND (r.submitted_by = (select auth.uid())))))));
alter policy "evo_gpon_reports_realtime_read" on public.evo_gpon_reports using (((select private.is_admin()) OR (submitted_by = (select auth.uid()))));
alter policy "evo_installation_batches_worker_read" on public.evo_installation_batches using (((is_published IS TRUE) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = (select auth.uid())) AND (p.role = 'worker'::text) AND (p.is_active IS TRUE))))));
alter policy "evo_installations_worker_read" on public.evo_installations using (((published_at IS NOT NULL) AND ((status = 'available'::text) OR (claimed_by = (select auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = (select auth.uid())) AND (p.role = 'worker'::text) AND (p.is_active IS TRUE))))));
alter policy "evo_intervention_expense_report_items_realtime_read" on public.evo_intervention_expense_report_items using (((select private.is_admin()) OR (EXISTS ( SELECT 1
   FROM evo_intervention_expense_reports r
  WHERE ((r.id = evo_intervention_expense_report_items.report_id) AND (r.worker_id = (select auth.uid())))))));
alter policy "evo_intervention_expense_reports_realtime_read" on public.evo_intervention_expense_reports using (((select private.is_admin()) OR (worker_id = (select auth.uid()))));
alter policy "evo_priority_task_updates_read" on public.evo_priority_task_updates using (((select private.is_admin()) OR ((worker_id = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = (select auth.uid())) AND (p.role = 'worker'::text) AND (p.is_active IS TRUE)))))));
alter policy "evo_priority_tasks_worker_read" on public.evo_priority_tasks using (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = (select auth.uid())) AND (p.role = 'worker'::text) AND (p.is_active IS TRUE)))) AND ((is_active IS TRUE) OR (claimed_by = (select auth.uid())))));
alter policy "work_report_items_realtime_read" on public.work_report_items using (((select private.is_admin()) OR (EXISTS ( SELECT 1
   FROM work_reports r
  WHERE ((r.id = work_report_items.report_id) AND (r.worker_id = (select auth.uid())))))));
