begin;
alter view public.evo_admin_work_report_items set (security_invoker = false);
alter view public.evo_admin_gpon_report_items set (security_invoker = false);
commit;
