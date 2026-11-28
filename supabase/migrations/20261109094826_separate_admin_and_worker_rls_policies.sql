
-- Administrator access is based on the active admin profile, never on worker GPS consent.
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE POLICY profiles_admin_update ON public.profiles FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

-- Projects: split admin writes from reads to avoid permissive SELECT overlap.
DROP POLICY IF EXISTS projects_admin ON public.projects;
DROP POLICY IF EXISTS projects_read ON public.projects;
CREATE POLICY projects_read ON public.projects FOR SELECT TO authenticated
USING (((status = 'active') AND (SELECT public.evo_has_gps_consent())) OR (SELECT public.is_admin()));
CREATE POLICY projects_admin_insert ON public.projects FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY projects_admin_update ON public.projects FOR UPDATE TO authenticated
USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY projects_admin_delete ON public.projects FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

-- Work positions: retain active catalog access for consented workers; admins bypass GPS.
DROP POLICY IF EXISTS positions_admin ON public.work_positions;
DROP POLICY IF EXISTS positions_read ON public.work_positions;
DROP POLICY IF EXISTS work_positions_admin_insert_no_gps ON public.work_positions;
CREATE POLICY positions_read ON public.work_positions FOR SELECT TO authenticated
USING (((is_active IS TRUE) AND (SELECT public.evo_has_gps_consent())) OR (SELECT public.is_admin()));
CREATE POLICY positions_admin_insert ON public.work_positions FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY positions_admin_update ON public.work_positions FOR UPDATE TO authenticated
USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY positions_admin_delete ON public.work_positions FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

-- Reports: workers remain limited to their own pending reports and GPS consent; admins bypass GPS.
DROP POLICY IF EXISTS reports_delete ON public.work_reports;
DROP POLICY IF EXISTS reports_insert ON public.work_reports;
DROP POLICY IF EXISTS reports_read ON public.work_reports;
DROP POLICY IF EXISTS reports_update ON public.work_reports;
CREATE POLICY reports_delete ON public.work_reports FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));
CREATE POLICY reports_insert ON public.work_reports FOR INSERT TO authenticated
WITH CHECK (
  worker_id = (SELECT auth.uid())
  AND status = 'pending'
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE)
  AND (SELECT public.evo_has_gps_consent())
);
CREATE POLICY reports_read ON public.work_reports FOR SELECT TO authenticated
USING ((SELECT public.is_admin()) OR (worker_id = (SELECT auth.uid()) AND (SELECT public.evo_has_gps_consent())));
CREATE POLICY reports_update ON public.work_reports FOR UPDATE TO authenticated
USING (
  (SELECT public.is_admin())
  OR (worker_id = (SELECT auth.uid()) AND status = 'pending' AND (SELECT public.evo_has_gps_consent()))
)
WITH CHECK (
  (SELECT public.is_admin())
  OR (worker_id = (SELECT auth.uid()) AND status = 'pending' AND (SELECT public.evo_has_gps_consent()))
);

-- Report items follow the parent report's ownership/status; admins do not need GPS.
DROP POLICY IF EXISTS report_items_delete ON public.work_report_items;
DROP POLICY IF EXISTS report_items_insert ON public.work_report_items;
DROP POLICY IF EXISTS report_items_read ON public.work_report_items;
DROP POLICY IF EXISTS report_items_update ON public.work_report_items;
CREATE POLICY report_items_delete ON public.work_report_items FOR DELETE TO authenticated
USING (
  (SELECT public.is_admin())
  OR (
    EXISTS (SELECT 1 FROM public.work_reports r
      WHERE r.id = work_report_items.report_id
        AND r.worker_id = (SELECT auth.uid())
        AND r.status = 'pending')
    AND (SELECT public.evo_has_gps_consent())
  )
);
CREATE POLICY report_items_insert ON public.work_report_items FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.is_admin())
  OR (
    EXISTS (SELECT 1 FROM public.work_reports r
      WHERE r.id = work_report_items.report_id
        AND r.worker_id = (SELECT auth.uid())
        AND r.status = 'pending')
    AND (SELECT public.evo_has_gps_consent())
  )
);
CREATE POLICY report_items_read ON public.work_report_items FOR SELECT TO authenticated
USING (
  (SELECT public.is_admin())
  OR (
    EXISTS (SELECT 1 FROM public.work_reports r
      WHERE r.id = work_report_items.report_id
        AND r.worker_id = (SELECT auth.uid()))
    AND (SELECT public.evo_has_gps_consent())
  )
);
CREATE POLICY report_items_update ON public.work_report_items FOR UPDATE TO authenticated
USING (
  (SELECT public.is_admin())
  OR (
    EXISTS (SELECT 1 FROM public.work_reports r
      WHERE r.id = work_report_items.report_id
        AND r.worker_id = (SELECT auth.uid())
        AND r.status = 'pending')
    AND (SELECT public.evo_has_gps_consent())
  )
)
WITH CHECK (
  (SELECT public.is_admin())
  OR (
    EXISTS (SELECT 1 FROM public.work_reports r
      WHERE r.id = work_report_items.report_id
        AND r.worker_id = (SELECT auth.uid())
        AND r.status = 'pending')
    AND (SELECT public.evo_has_gps_consent())
  )
);
