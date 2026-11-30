ALTER VIEW public.evo_admin_work_report_items SET (security_invoker = true);
ALTER VIEW public.evo_admin_gpon_report_items SET (security_invoker = true);
REVOKE ALL ON FUNCTION public.evo_autolink_gpon_line_exact() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.evo_set_default_contract(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evo_set_default_contract(uuid, text) TO authenticated;
