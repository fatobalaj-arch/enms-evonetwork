REVOKE EXECUTE ON FUNCTION public.evo_match_contract_item_for_project_position() FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS idx_evo_billing_entries_contract_id ON public.evo_billing_entries (contract_id);
CREATE INDEX IF NOT EXISTS idx_project_positions_contract_item_id ON public.project_positions (contract_item_id);
