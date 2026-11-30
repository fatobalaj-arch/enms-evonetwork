-- Add indexes for the intervention-finance foreign keys and the new closeout lookup paths.
CREATE INDEX IF NOT EXISTS idx_evo_intervention_expense_report_items_contract_item_id
  ON public.evo_intervention_expense_report_items(contract_item_id);
CREATE INDEX IF NOT EXISTS idx_evo_intervention_expense_reports_contract_id
  ON public.evo_intervention_expense_reports(contract_id);
CREATE INDEX IF NOT EXISTS idx_evo_historical_work_import_lines_import_id
  ON public.evo_historical_work_import_lines(import_id);
CREATE INDEX IF NOT EXISTS idx_evo_billing_entries_project_module_status_source
  ON public.evo_billing_entries(project_id,source_module,billing_status,source_record_id);

