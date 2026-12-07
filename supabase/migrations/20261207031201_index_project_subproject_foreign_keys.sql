create index if not exists idx_evo_gpon_expansion_records_subproject_project
  on public.evo_gpon_expansion_records (project_subproject_id, project_id)
  where project_subproject_id is not null;
create index if not exists idx_evo_gpon_reports_subproject_project
  on public.evo_gpon_reports (project_subproject_id, project_id)
  where project_subproject_id is not null;
create index if not exists idx_evo_priority_tasks_target_subproject_project
  on public.evo_priority_tasks (target_subproject_id, target_project_id)
  where target_subproject_id is not null;
create index if not exists idx_evo_project_text_reports_subproject_project
  on public.evo_project_text_reports (project_subproject_id, project_id)
  where project_subproject_id is not null;
create index if not exists idx_work_reports_subproject_project
  on public.work_reports (project_subproject_id, project_id)
  where project_subproject_id is not null;
create index if not exists idx_evo_project_subprojects_created_by
  on public.evo_project_subprojects (created_by)
  where created_by is not null;
