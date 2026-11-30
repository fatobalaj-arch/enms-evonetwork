begin;

-- This private director-status table is accessed only through authenticated server routes
-- using service_role. Client roles do not need REFERENCES, TRIGGER, or TRUNCATE privileges.
revoke all privileges on table public.evo_director_daily_report_status from anon, authenticated;

-- Pin SECURITY DEFINER functions to an empty search_path. Their relations and auth helpers
-- are already schema-qualified; built-in functions resolve through pg_catalog.
alter function public.evo_reset_work_reports(text) set search_path = '';
alter function public.is_admin() set search_path = '';
alter function public.handle_new_user() set search_path = '';
alter function public.set_report_item_unit_price() set search_path = '';

commit;