-- Restore least-privilege grants after the broad policy/grant alignment.
-- These tables are either service-role mediated or require column-level access.
REVOKE SELECT ON TABLE public.evo_catalog_contract_mappings FROM authenticated;
REVOKE SELECT ON TABLE public.evo_contract_default_history FROM authenticated;
REVOKE DELETE ON TABLE public.evo_contract_settings FROM authenticated;
REVOKE SELECT, INSERT, UPDATE ON TABLE public.evo_gpon_report_items FROM authenticated;
REVOKE SELECT ON TABLE public.evo_installations FROM authenticated;
REVOKE SELECT ON TABLE public.evo_priority_tasks FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.evo_project_closeout_state FROM authenticated;
REVOKE UPDATE ON TABLE public.profiles FROM authenticated;

REVOKE SELECT, INSERT, UPDATE ON TABLE public.work_report_items FROM authenticated;
GRANT SELECT (id, report_id, position_id, quantity, unit, description, created_at)
  ON TABLE public.work_report_items TO authenticated;

REVOKE SELECT, INSERT, UPDATE ON TABLE public.work_reports FROM authenticated;
GRANT SELECT (id, worker_id, project_id, report_date, description, status, review_note, created_at, client_submission_id, source_intervention_task_id)
  ON TABLE public.work_reports TO authenticated;

REVOKE SELECT, INSERT, DELETE ON TABLE public.work_reports_archive FROM authenticated;
