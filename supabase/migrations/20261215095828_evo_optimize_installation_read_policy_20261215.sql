-- Consolidate duplicate permissive SELECT policies without changing access semantics.
-- Administrators retain full read access; active workers retain only published,
-- available or self-claimed, non-deleted installations.
DROP POLICY IF EXISTS evo_installations_admin_read ON public.evo_installations;
DROP POLICY IF EXISTS evo_installations_worker_read ON public.evo_installations;

CREATE POLICY evo_installations_read
ON public.evo_installations
FOR SELECT
TO authenticated
USING (
  (SELECT private.is_admin())
  OR (
    deleted_at IS NULL
    AND published_at IS NOT NULL
    AND (status = 'available' OR claimed_by = (SELECT auth.uid()))
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role = 'worker'
        AND p.is_active IS TRUE
    )
  )
);