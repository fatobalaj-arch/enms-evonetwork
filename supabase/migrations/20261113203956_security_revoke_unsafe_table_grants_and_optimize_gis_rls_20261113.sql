
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

DROP POLICY IF EXISTS evo_gis_assets_admin_insert ON public.evo_gis_assets;
CREATE POLICY evo_gis_assets_admin_insert ON public.evo_gis_assets
FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()) AND created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS evo_gis_assets_worker_read ON public.evo_gis_assets;
CREATE POLICY evo_gis_assets_worker_read ON public.evo_gis_assets
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.id = (SELECT auth.uid()) AND p.is_active = true
));

DROP POLICY IF EXISTS evo_gis_requests_read ON public.evo_gis_change_requests;
CREATE POLICY evo_gis_requests_read ON public.evo_gis_change_requests
FOR SELECT TO authenticated
USING (created_by = (SELECT auth.uid()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS evo_gis_requests_worker_insert ON public.evo_gis_change_requests;
CREATE POLICY evo_gis_requests_worker_insert ON public.evo_gis_change_requests
FOR INSERT TO authenticated
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND status = 'pending'
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
);
