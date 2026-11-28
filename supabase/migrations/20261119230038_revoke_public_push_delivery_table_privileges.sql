begin;
revoke all privileges on table public.push_reminder_deliveries from public, anon, authenticated;
grant all privileges on table public.push_reminder_deliveries to service_role;
commit;
