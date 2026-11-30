
DROP POLICY IF EXISTS evo_gis_assets_admin_read ON public.evo_gis_assets;
DROP POLICY IF EXISTS evo_gis_assets_worker_read ON public.evo_gis_assets;
CREATE POLICY evo_gis_assets_select ON public.evo_gis_assets
FOR SELECT TO authenticated
USING (
  (SELECT public.is_admin())
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.is_active = true
  )
);
REVOKE EXECUTE ON FUNCTION public.evo_reset_work_reports(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;
