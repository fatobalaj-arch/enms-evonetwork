
drop policy if exists evo_worker_payroll_closeouts_admin_insert on public.evo_worker_payroll_closeouts;
create policy evo_worker_payroll_closeouts_admin_insert
on public.evo_worker_payroll_closeouts for insert to authenticated
with check (private.is_admin());

alter function public.evo_ensure_monthly_payroll(date) security invoker;
alter function public.evo_ensure_monthly_payroll(date) set search_path to '';
alter function public.evo_finalize_monthly_payroll(date,date,text) security invoker;
alter function public.evo_finalize_monthly_payroll(date,date,text) set search_path to '';
alter function public.evo_save_monthly_payroll(uuid,date,numeric,numeric,numeric,numeric,date,text) security invoker;
alter function public.evo_save_monthly_payroll(uuid,date,numeric,numeric,numeric,numeric,date,text) set search_path to '';

revoke all on function private.evo_guard_payroll_employment_date() from public,anon,authenticated;
revoke all on function private.evo_sync_construction_book_entry(text,uuid,uuid) from public,anon,authenticated;
revoke all on function private.evo_sync_construction_book_item_trigger() from public,anon,authenticated;
revoke all on function private.evo_sync_construction_book_report_trigger() from public,anon,authenticated;
