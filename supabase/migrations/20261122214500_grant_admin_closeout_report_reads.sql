-- The project closeout UI reads approved reports directly with the authenticated admin session.
-- RLS policies remain authoritative; this grant only restores the missing table-level SELECT privilege.
grant select on table public.work_reports to authenticated;
grant select on table public.work_report_items to authenticated;
