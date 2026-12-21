-- Harden the SECURITY DEFINER material movement trigger against search_path shadowing.
alter function public.evo_apply_material_movement() set search_path = '';
