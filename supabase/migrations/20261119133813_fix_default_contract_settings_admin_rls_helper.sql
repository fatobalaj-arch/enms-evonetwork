drop policy if exists evo_contract_settings_admin_read on public.evo_contract_settings;
create policy evo_contract_settings_admin_read on public.evo_contract_settings
for select to authenticated using (private.is_admin());
