-- Allow authenticated clients to read installation rows under RLS.
-- Workers retain the existing limited policy; administrators can inspect all rows.
GRANT SELECT ON TABLE public.evo_installations TO authenticated;

DROP POLICY IF EXISTS evo_installations_admin_read ON public.evo_installations;
CREATE POLICY evo_installations_admin_read
ON public.evo_installations
FOR SELECT
TO authenticated
USING ((SELECT private.is_admin()));
