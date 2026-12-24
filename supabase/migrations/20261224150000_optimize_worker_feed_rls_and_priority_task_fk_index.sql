-- Preserve existing worker/admin visibility while avoiding per-row auth function evaluation.
begin;

alter policy evo_worker_priority_task_feed_read
  on public.evo_worker_priority_task_feed
  using (
    is_active
    or claimed_by = (select auth.uid())
    or (select private.is_admin())
  );

alter policy evo_worker_report_status_feed_read
  on public.evo_worker_report_status_feed
  using (
    worker_id = (select auth.uid())
    or (select private.is_admin())
  );

-- Cover the standalone target_project_id foreign key lookup.
create index if not exists evo_priority_tasks_target_project_id_idx
  on public.evo_priority_tasks (target_project_id);

commit;
