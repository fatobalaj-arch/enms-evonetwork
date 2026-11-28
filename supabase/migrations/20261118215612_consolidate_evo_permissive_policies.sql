
DROP POLICY IF EXISTS evo_gpon_expansion_records_admin_all ON public.evo_gpon_expansion_records;
CREATE POLICY evo_gpon_expansion_records_admin_insert
ON public.evo_gpon_expansion_records FOR INSERT TO authenticated
WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_gpon_expansion_records_admin_update
ON public.evo_gpon_expansion_records FOR UPDATE TO authenticated
USING ((SELECT private.is_admin()))
WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_gpon_expansion_records_admin_delete
ON public.evo_gpon_expansion_records FOR DELETE TO authenticated
USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS project_work_entries_admin_insert ON public.project_work_entries;
DROP POLICY IF EXISTS project_work_entries_worker_insert ON public.project_work_entries;
CREATE POLICY project_work_entries_insert
ON public.project_work_entries FOR INSERT TO authenticated
WITH CHECK (
  (SELECT private.is_admin())
  OR (
    worker_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.projects p
      JOIN public.project_positions pp ON pp.project_id = p.id
      WHERE p.id = project_work_entries.project_id
        AND p.status = 'active'
        AND pp.id = project_work_entries.project_position_id
        AND pp.is_active = true
    )
    AND EXISTS (
      SELECT 1 FROM public.profiles pr
      WHERE pr.id = (SELECT auth.uid()) AND pr.is_active IS TRUE
    )
  )
);

