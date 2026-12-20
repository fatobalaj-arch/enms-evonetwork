REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE
  public.evo_historical_work_import_lines,
  public.evo_historical_work_imports,
  public.evo_project_closeout_state,
  public.evo_project_subprojects,
  public.evo_worker_guidelines,
  public.evo_worker_project_work_entries,
  public.evo_worker_salary_settings,
  public.evo_worker_work_report_items,
  public.evo_worker_work_reports
FROM anon, authenticated;