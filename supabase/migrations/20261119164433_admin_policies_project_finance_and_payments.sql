drop policy if exists evo_project_finance_admin_all on public.evo_project_finance;
create policy evo_project_finance_admin_all on public.evo_project_finance
for all to authenticated
using (private.is_admin())
with check (private.is_admin());

drop policy if exists evo_project_payments_admin_all on public.evo_project_payments;
create policy evo_project_payments_admin_all on public.evo_project_payments
for all to authenticated
using (private.is_admin())
with check (private.is_admin());
