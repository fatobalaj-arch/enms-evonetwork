
-- Preserve the existing admin/worker access union while consolidating
-- multiple permissive SELECT policies into one policy per table.
DROP POLICY IF EXISTS evo_installation_batches_admin_read ON public.evo_installation_batches;
ALTER POLICY evo_installation_batches_worker_read ON public.evo_installation_batches
USING (
  (SELECT private.is_admin())
  OR (
    is_published IS TRUE
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role = 'worker'
        AND p.is_active IS TRUE
    )
  )
);

DROP POLICY IF EXISTS evo_installations_admin_read ON public.evo_installations;
ALTER POLICY evo_installations_worker_read ON public.evo_installations
USING (
  (SELECT private.is_admin())
  OR (
    deleted_at IS NULL
    AND published_at IS NOT NULL
    AND (status = 'available' OR claimed_by = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role = 'worker'
        AND p.is_active IS TRUE
    )
  )
);

DROP POLICY IF EXISTS evo_intervention_expense_report_items_admin_read
  ON public.evo_intervention_expense_report_items;
-- The remaining realtime policy already includes admin access and owner access.

DROP POLICY IF EXISTS evo_intervention_expense_reports_admin_read
  ON public.evo_intervention_expense_reports;
-- The remaining realtime policy already includes admin access and worker ownership.

DROP POLICY IF EXISTS evo_priority_tasks_admin_read ON public.evo_priority_tasks;
ALTER POLICY evo_priority_tasks_worker_read ON public.evo_priority_tasks
USING (
  (SELECT private.is_admin())
  OR (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role = 'worker'
        AND p.is_active IS TRUE
    )
    AND (is_active IS TRUE OR claimed_by = (SELECT auth.uid()))
  )
);
