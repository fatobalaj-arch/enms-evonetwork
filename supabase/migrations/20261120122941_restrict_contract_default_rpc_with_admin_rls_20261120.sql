-- Move contract-default RPC to caller privileges; enforce its admin writes with RLS.
grant select, insert, update on table public.evo_contract_settings to authenticated;
grant insert on table public.evo_contract_default_history to authenticated;

drop policy if exists evo_contract_settings_admin_manage on public.evo_contract_settings;
create policy evo_contract_settings_admin_manage
on public.evo_contract_settings
for all
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

drop policy if exists evo_contract_history_admin_insert on public.evo_contract_default_history;
create policy evo_contract_history_admin_insert
on public.evo_contract_default_history
for insert
to authenticated
with check ((select public.is_admin()));

alter function public.evo_set_default_contract(uuid,text) security invoker;