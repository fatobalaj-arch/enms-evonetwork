
    ALTER POLICY evo_installations_worker_read
      ON public.evo_installations
      USING (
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
      );

    ALTER POLICY evo_worker_guidelines_admin_insert
      ON public.evo_worker_guidelines
      WITH CHECK (
        (SELECT public.is_admin())
        AND (created_by IS NULL OR created_by = (SELECT auth.uid()))
      );

    ALTER POLICY evo_worker_guidelines_admin_update
      ON public.evo_worker_guidelines
      USING ((SELECT public.is_admin()))
      WITH CHECK (
        (SELECT public.is_admin())
        AND (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
      );
  