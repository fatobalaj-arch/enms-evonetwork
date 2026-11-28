begin;
revoke all privileges on table public.evo_gpon_report_items from public, anon, authenticated;
grant all privileges on table public.evo_gpon_report_items to service_role;
revoke all privileges on table public.evo_admin_gpon_report_items from public, anon, authenticated;
revoke all privileges on table public.evo_worker_gpon_report_items from public, anon, authenticated;
grant select on table public.evo_admin_gpon_report_items to authenticated;
grant select on table public.evo_worker_gpon_report_items to authenticated;
commit;
