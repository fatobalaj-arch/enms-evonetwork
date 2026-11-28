
DROP POLICY IF EXISTS evo_materials_admin_insert ON public.evo_materials;
CREATE POLICY evo_materials_admin_insert ON public.evo_materials
FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()) AND created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS evo_material_movements_admin_insert ON public.evo_material_movements;
CREATE POLICY evo_material_movements_admin_insert ON public.evo_material_movements
FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()) AND created_by = (SELECT auth.uid()));
