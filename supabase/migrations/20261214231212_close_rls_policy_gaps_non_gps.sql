
-- Close the RLS policy gaps with least-privilege access.
-- Admin policies use the existing private.is_admin() security helper.

create policy evo_daily_report_opens_admin_read
on public.evo_daily_report_opens for select to authenticated
using (private.is_admin());
create policy evo_daily_report_opens_worker_insert
on public.evo_daily_report_opens for insert to authenticated
with check (
  worker_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='worker' and p.is_active is true)
  and exists (select 1 from public.work_reports r where r.id=report_id and r.worker_id=(select auth.uid()))
);

create policy evo_director_daily_reports_admin_all
on public.evo_director_daily_reports for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_director_daily_reports_worker_read
on public.evo_director_daily_reports for select to authenticated
using (is_published is true and exists (
  select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='worker' and p.is_active is true
));

create policy evo_director_daily_report_status_admin_all
on public.evo_director_daily_report_status for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_director_daily_report_status_worker_read
on public.evo_director_daily_report_status for select to authenticated
using (worker_id=(select auth.uid()));

create policy evo_installation_entries_admin_all
on public.evo_installation_entries for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_installation_entries_worker_read
on public.evo_installation_entries for select to authenticated
using (exists (
  select 1 from public.evo_installations i
  where i.id=installation_id and i.deleted_at is null
    and i.claimed_by=(select auth.uid())
));
create policy evo_installation_entries_worker_insert
on public.evo_installation_entries for insert to authenticated
with check (
  created_by=(select auth.uid())
  and exists (select 1 from public.evo_installations i where i.id=installation_id and i.claimed_by=(select auth.uid()) and i.deleted_at is null)
);

create policy evo_installation_events_admin_all
on public.evo_installation_events for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_installation_events_worker_read
on public.evo_installation_events for select to authenticated
using (exists (select 1 from public.evo_installations i where i.id=installation_id and i.claimed_by=(select auth.uid())));
create policy evo_installation_events_worker_insert
on public.evo_installation_events for insert to authenticated
with check (
  actor_id=(select auth.uid())
  and exists (select 1 from public.evo_installations i where i.id=installation_id and i.claimed_by=(select auth.uid()))
);

create policy evo_interventions_admin_all
on public.evo_interventions for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_interventions_worker_read
on public.evo_interventions for select to authenticated
using (
  claimed_by=(select auth.uid())
  or (status='open' and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='worker' and p.is_active is true))
);

create policy evo_intervention_events_admin_all
on public.evo_intervention_events for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_intervention_events_worker_read
on public.evo_intervention_events for select to authenticated
using (exists (select 1 from public.evo_interventions i where i.id=ticket_id and i.claimed_by=(select auth.uid())));
create policy evo_intervention_events_worker_insert
on public.evo_intervention_events for insert to authenticated
with check (
  actor_id=(select auth.uid())
  and exists (select 1 from public.evo_interventions i where i.id=ticket_id and i.claimed_by=(select auth.uid()))
);

create policy evo_priority_task_events_admin_all
on public.evo_priority_task_events for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy evo_priority_task_events_worker_read
on public.evo_priority_task_events for select to authenticated
using (
  worker_id=(select auth.uid())
  or exists (select 1 from public.evo_priority_tasks t where t.id=task_id and t.claimed_by=(select auth.uid()))
);

create policy evo_work_terms_acceptances_admin_read
on public.evo_work_terms_acceptances for select to authenticated
using (private.is_admin());
create policy evo_work_terms_acceptances_worker_read
on public.evo_work_terms_acceptances for select to authenticated
using (user_id=(select auth.uid()));
create policy evo_work_terms_acceptances_worker_insert
on public.evo_work_terms_acceptances for insert to authenticated
with check (
  user_id=(select auth.uid())
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='worker' and p.is_active is true)
);

create policy evo_worker_payroll_correction_audit_admin_all
on public.evo_worker_payroll_correction_audit for all to authenticated
using (private.is_admin()) with check (private.is_admin());

create policy positions_admin_all
on public.positions for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy positions_authenticated_read
on public.positions for select to authenticated using (true);

create policy push_reminder_deliveries_admin_read
on public.push_reminder_deliveries for select to authenticated using (private.is_admin());
create policy push_reminder_deliveries_worker_read
on public.push_reminder_deliveries for select to authenticated using (user_id=(select auth.uid()));

create policy push_reminder_runs_admin_read
on public.push_reminder_runs for select to authenticated using (private.is_admin());

create policy push_subscriptions_admin_all
on public.push_subscriptions for all to authenticated
using (private.is_admin()) with check (private.is_admin());
create policy push_subscriptions_worker_select
on public.push_subscriptions for select to authenticated using (user_id=(select auth.uid()));
create policy push_subscriptions_worker_insert
on public.push_subscriptions for insert to authenticated
with check (user_id=(select auth.uid()));
create policy push_subscriptions_worker_update
on public.push_subscriptions for update to authenticated
using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy push_subscriptions_worker_delete
on public.push_subscriptions for delete to authenticated
using (user_id=(select auth.uid()));
