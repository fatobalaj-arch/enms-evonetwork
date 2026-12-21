DROP POLICY IF EXISTS evo_leave_holidays_admin_all ON public.evo_annual_leave_holidays;
DROP POLICY IF EXISTS evo_leave_holidays_read ON public.evo_annual_leave_holidays;
DROP POLICY IF EXISTS evo_leave_settings_admin_all ON public.evo_annual_leave_settings;
DROP POLICY IF EXISTS evo_leave_settings_worker_read ON public.evo_annual_leave_settings;

CREATE POLICY evo_leave_holidays_read
 ON public.evo_annual_leave_holidays
 FOR SELECT TO authenticated
 USING (true);
CREATE POLICY evo_leave_holidays_admin_insert
 ON public.evo_annual_leave_holidays
 FOR INSERT TO authenticated
 WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_leave_holidays_admin_update
 ON public.evo_annual_leave_holidays
 FOR UPDATE TO authenticated
 USING ((SELECT private.is_admin()))
 WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_leave_holidays_admin_delete
 ON public.evo_annual_leave_holidays
 FOR DELETE TO authenticated
 USING ((SELECT private.is_admin()));

CREATE POLICY evo_leave_settings_read
 ON public.evo_annual_leave_settings
 FOR SELECT TO authenticated
 USING (worker_id = (SELECT auth.uid()) OR (SELECT private.is_admin()));
CREATE POLICY evo_leave_settings_admin_insert
 ON public.evo_annual_leave_settings
 FOR INSERT TO authenticated
 WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_leave_settings_admin_update
 ON public.evo_annual_leave_settings
 FOR UPDATE TO authenticated
 USING ((SELECT private.is_admin()))
 WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_leave_settings_admin_delete
 ON public.evo_annual_leave_settings
 FOR DELETE TO authenticated
 USING ((SELECT private.is_admin()));