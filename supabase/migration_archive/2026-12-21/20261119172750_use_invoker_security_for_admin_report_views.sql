begin;
alter view public.evo_admin_work_report_items set (security_invoker = true);
alter view public.evo_admin_gpon_report_items set (security_invoker = true);
commit;
