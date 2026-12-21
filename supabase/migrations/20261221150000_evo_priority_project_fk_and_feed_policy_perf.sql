-- Support the target_project_id foreign key and avoid per-row auth function evaluation
-- in the two worker-safe realtime feeds. No data or worker workflow is changed.
begin;

create index if not exists evo_priority_tasks_target_project_id_idx
  on public.evo_priority_tasks(target_project_id);

drop policy if exists evo_worker_report_status_feed_read
  on public.evo_worker_report_status_feed;
create policy evo_worker_report_status_feed_read
  on public.evo_worker_report_status_feed
  for select
  to authenticated
  using (
    worker_id = (select auth.uid())
    or (select private.is_admin())
  );

drop policy if exists evo_worker_priority_task_feed_read
  on public.evo_worker_priority_task_feed;
create policy evo_worker_priority_task_feed_read
  on public.evo_worker_priority_task_feed
  for select
  to authenticated
  using (
    is_active
    or claimed_by = (select auth.uid())
    or (select private.is_admin())
  );

commit;
