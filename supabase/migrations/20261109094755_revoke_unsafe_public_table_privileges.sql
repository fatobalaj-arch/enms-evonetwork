REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM authenticated;
ALTER FUNCTION public.is_admin() SET search_path = public, pg_temp;
ALTER FUNCTION public.evo_reset_work_reports(text) SET search_path = public, auth, pg_temp;
ALTER FUNCTION public.evo_has_gps_consent() SET search_path = public, pg_temp;