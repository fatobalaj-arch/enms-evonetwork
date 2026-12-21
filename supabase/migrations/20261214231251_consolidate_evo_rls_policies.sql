
-- Consolidate permissive policies to avoid duplicate policy evaluation while preserving access.
drop policy if exists evo_director_daily_reports_admin_all on public.evo_director_daily_reports;
drop policy if exists evo_director_daily_reports_worker_read on public.evo_director_daily_reports;
create policy evo_director_daily_reports_read on public.evo_director_daily_reports for select to authenticated
using (private.is_admin() or (is_published is true and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='worker' and p.is_active is true)));
create policy evo_director_daily_reports_admin_write on public.evo_director_daily_reports for all to authenticated
using (private.is_admin()) with check(private.is_admin());

drop policy if exists evo_director_daily_report_status_admin_all on public.evo_director_daily_report_status;
drop policy if exists evo_director_daily_report_status_worker_read on public.evo_director_daily_report_status;
create policy evo_director_daily_report_status_read on public.evo_director_daily_report_status for select to authenticated
using (private.is_admin() or worker_id=(select auth.uid()));
create policy evo_director_daily_report_status_admin_write on public.evo_director_daily_report_status for all to authenticated
using (private.is_admin()) with check(private.is_admin());

drop policy if exists evo_installation_entries_admin_all on public.evo_installation_entries;
drop policy if exists evo_installation_entries_worker_read on public.evo_installation_entries;
drop policy if exists evo_installation_entries_worker_insert on public.evo_installation_entries;
create policy evo_installation_entries_read on public.evo_installation_entries for select to authenticated
using (private.is_admin() or exists(select 1 from public.evo_installations i where i.id=installation_id and i.deleted_at is null and i.claimed_by=(select auth.uid())));
create policy evo_installation_entries_insert on public.evo_installation_entries for insert to authenticated
with check (private.is_admin() or (created_by=(select auth.uid()) and exists(select 1 from public.evo_installations i where i.id=installation_id and i.claimed_by=(select auth.uid()) and i.deleted_at is null)));
create policy evo_installation_entries_admin_update_delete on public.evo_installation_entries for update to authenticated
using(private.is_admin()) with check(private.is_admin());
create policy evo_installation_entries_admin_delete on public.evo_installation_entries for delete to authenticated using(private.is_admin());

drop policy if exists evo_installation_events_admin_all on public.evo_installation_events;
drop policy if exists evo_installation_events_worker_read on public.evo_installation_events;
drop policy if exists evo_installation_events_worker_insert on public.evo_installation_events;
create policy evo_installation_events_read on public.evo_installation_events for select to authenticated
using(private.is_admin() or exists(select 1 from public.evo_installations i where i.id=installation_id and i.claimed_by=(select auth.uid())));
create policy evo_installation_events_insert on public.evo_installation_events for insert to authenticated
with check(private.is_admin() or (actor_id=(select auth.uid()) and exists(select 1 from public.evo_installations i where i.id=installation_id and i.claimed_by=(select auth.uid()))));
create policy evo_installation_events_admin_update on public.evo_installation_events for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_installation_events_admin_delete on public.evo_installation_events for delete to authenticated using(private.is_admin());

drop policy if exists evo_intervention_events_admin_all on public.evo_intervention_events;
drop policy if exists evo_intervention_events_worker_read on public.evo_intervention_events;
drop policy if exists evo_intervention_events_worker_insert on public.evo_intervention_events;
create policy evo_intervention_events_read on public.evo_intervention_events for select to authenticated
using(private.is_admin() or exists(select 1 from public.evo_interventions i where i.id=ticket_id and i.claimed_by=(select auth.uid())));
create policy evo_intervention_events_insert on public.evo_intervention_events for insert to authenticated
with check(private.is_admin() or (actor_id=(select auth.uid()) and exists(select 1 from public.evo_interventions i where i.id=ticket_id and i.claimed_by=(select auth.uid()))));
create policy evo_intervention_events_admin_update on public.evo_intervention_events for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_intervention_events_admin_delete on public.evo_intervention_events for delete to authenticated using(private.is_admin());

drop policy if exists evo_interventions_admin_all on public.evo_interventions;
drop policy if exists evo_interventions_worker_read on public.evo_interventions;
create policy evo_interventions_read on public.evo_interventions for select to authenticated
using(private.is_admin() or claimed_by=(select auth.uid()) or (status='open' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='worker' and p.is_active is true)));
create policy evo_interventions_admin_insert on public.evo_interventions for insert to authenticated with check(private.is_admin());
create policy evo_interventions_admin_update on public.evo_interventions for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_interventions_admin_delete on public.evo_interventions for delete to authenticated using(private.is_admin());

drop policy if exists evo_priority_task_events_admin_all on public.evo_priority_task_events;
drop policy if exists evo_priority_task_events_worker_read on public.evo_priority_task_events;
create policy evo_priority_task_events_read on public.evo_priority_task_events for select to authenticated
using(private.is_admin() or worker_id=(select auth.uid()) or exists(select 1 from public.evo_priority_tasks t where t.id=task_id and t.claimed_by=(select auth.uid())));
create policy evo_priority_task_events_admin_insert on public.evo_priority_task_events for insert to authenticated with check(private.is_admin());
create policy evo_priority_task_events_admin_update on public.evo_priority_task_events for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_priority_task_events_admin_delete on public.evo_priority_task_events for delete to authenticated using(private.is_admin());

drop policy if exists evo_work_terms_acceptances_admin_read on public.evo_work_terms_acceptances;
drop policy if exists evo_work_terms_acceptances_worker_read on public.evo_work_terms_acceptances;
create policy evo_work_terms_acceptances_read on public.evo_work_terms_acceptances for select to authenticated
using(private.is_admin() or user_id=(select auth.uid()));
create policy evo_work_terms_acceptances_admin_update_delete on public.evo_work_terms_acceptances for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_work_terms_acceptances_admin_delete on public.evo_work_terms_acceptances for delete to authenticated using(private.is_admin());

drop policy if exists positions_admin_all on public.positions;
drop policy if exists positions_authenticated_read on public.positions;
create policy positions_read on public.positions for select to authenticated using(true);
create policy positions_admin_insert on public.positions for insert to authenticated with check(private.is_admin());
create policy positions_admin_update on public.positions for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy positions_admin_delete on public.positions for delete to authenticated using(private.is_admin());

drop policy if exists push_reminder_deliveries_admin_read on public.push_reminder_deliveries;
drop policy if exists push_reminder_deliveries_worker_read on public.push_reminder_deliveries;
create policy push_reminder_deliveries_read on public.push_reminder_deliveries for select to authenticated
using(private.is_admin() or user_id=(select auth.uid()));

drop policy if exists push_subscriptions_admin_all on public.push_subscriptions;
drop policy if exists push_subscriptions_worker_select on public.push_subscriptions;
drop policy if exists push_subscriptions_worker_insert on public.push_subscriptions;
drop policy if exists push_subscriptions_worker_update on public.push_subscriptions;
drop policy if exists push_subscriptions_worker_delete on public.push_subscriptions;
create policy push_subscriptions_read on public.push_subscriptions for select to authenticated
using(private.is_admin() or user_id=(select auth.uid()));
create policy push_subscriptions_insert on public.push_subscriptions for insert to authenticated
with check(private.is_admin() or user_id=(select auth.uid()));
create policy push_subscriptions_update on public.push_subscriptions for update to authenticated
using(private.is_admin() or user_id=(select auth.uid())) with check(private.is_admin() or user_id=(select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
using(private.is_admin() or user_id=(select auth.uid()));

drop policy if exists evo_daily_report_opens_admin_read on public.evo_daily_report_opens;
drop policy if exists evo_daily_report_opens_worker_insert on public.evo_daily_report_opens;
create policy evo_daily_report_opens_read on public.evo_daily_report_opens for select to authenticated
using(private.is_admin() or worker_id=(select auth.uid()));
create policy evo_daily_report_opens_insert on public.evo_daily_report_opens for insert to authenticated
with check(private.is_admin() or (worker_id=(select auth.uid()) and exists(select 1 from public.work_reports r where r.id=report_id and r.worker_id=(select auth.uid()))));

drop policy if exists evo_worker_payroll_correction_audit_admin_all on public.evo_worker_payroll_correction_audit;
create policy evo_worker_payroll_correction_audit_admin_read on public.evo_worker_payroll_correction_audit for select to authenticated using(private.is_admin());
create policy evo_worker_payroll_correction_audit_admin_insert on public.evo_worker_payroll_correction_audit for insert to authenticated with check(private.is_admin());
create policy evo_worker_payroll_correction_audit_admin_update on public.evo_worker_payroll_correction_audit for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_worker_payroll_correction_audit_admin_delete on public.evo_worker_payroll_correction_audit for delete to authenticated using(private.is_admin());

drop policy if exists push_reminder_runs_admin_read on public.push_reminder_runs;
create policy push_reminder_runs_admin_read on public.push_reminder_runs for select to authenticated using(private.is_admin());
