
CREATE INDEX IF NOT EXISTS evo_catalog_contract_mappings_contract_item_idx
  ON public.evo_catalog_contract_mappings (contract_item_id);
CREATE INDEX IF NOT EXISTS evo_contract_default_history_changed_by_idx
  ON public.evo_contract_default_history (changed_by);
CREATE INDEX IF NOT EXISTS evo_contract_default_history_new_contract_idx
  ON public.evo_contract_default_history (new_contract_id);
CREATE INDEX IF NOT EXISTS evo_contract_default_history_old_contract_idx
  ON public.evo_contract_default_history (old_contract_id);
CREATE INDEX IF NOT EXISTS evo_contract_settings_default_contract_idx
  ON public.evo_contract_settings (default_contract_id);
CREATE INDEX IF NOT EXISTS evo_contract_settings_updated_by_idx
  ON public.evo_contract_settings (updated_by);
CREATE INDEX IF NOT EXISTS evo_gpon_report_items_contract_item_idx
  ON public.evo_gpon_report_items (contract_item_id);
CREATE INDEX IF NOT EXISTS evo_intervention_expense_report_items_position_idx
  ON public.evo_intervention_expense_report_items (position_id);
CREATE INDEX IF NOT EXISTS evo_intervention_expense_reports_reviewed_by_idx
  ON public.evo_intervention_expense_reports (reviewed_by);

