
create or replace view public.evo_admin_work_reports
with (security_barrier = true)
as select wr.*
from public.work_reports wr
where public.is_admin();

create or replace view public.evo_admin_work_report_items
with (security_barrier = true)
as select wi.*
from public.work_report_items wi
where public.is_admin();

create or replace view public.evo_admin_project_work_entries
with (security_barrier = true)
as select pe.*
from public.project_work_entries pe
where public.is_admin();

revoke all on public.evo_admin_work_reports from anon, public;
revoke all on public.evo_admin_work_report_items from anon, public;
revoke all on public.evo_admin_project_work_entries from anon, public;
grant select on public.evo_admin_work_reports to authenticated;
grant select on public.evo_admin_work_report_items to authenticated;
grant select on public.evo_admin_project_work_entries to authenticated;

revoke select (calculated_total) on public.work_reports from authenticated;
revoke select (unit_price) on public.work_report_items from authenticated;
revoke select (approved_unit_price_snapshot, approved_total_snapshot) on public.project_work_entries from authenticated;

