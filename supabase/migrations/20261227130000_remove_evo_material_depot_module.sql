-- Retire the dedicated EVO materials/depot inventory subsystem.
-- Keep project/work report records, work-position catalogues, installations and payroll intact.

DO $migration$
DECLARE
  v_definition text;
  v_inventory_block text := $inventory$
  -- Reverse this project's stock movements before removing its ledger rows.
  -- If later global consumption would make the corrected stock negative, abort
  -- the entire purge instead of silently corrupting the shared inventory balance.
  PERFORM 1
  FROM public.evo_materials m
  WHERE m.id IN (
    SELECT DISTINCT mm.material_id
    FROM public.evo_material_movements mm
    WHERE mm.project_id = p_project_id
  )
  ORDER BY m.id
  FOR UPDATE;

  WITH stock_reversal AS (
    SELECT mm.material_id,
           SUM(CASE WHEN mm.movement_type = 'out' THEN mm.quantity
                    WHEN mm.movement_type IN ('in','return') THEN -mm.quantity
                    ELSE 0 END) AS delta
    FROM public.evo_material_movements mm
    WHERE mm.project_id = p_project_id
    GROUP BY mm.material_id
  ),
  updated AS (
    UPDATE public.evo_materials m
    SET current_stock = m.current_stock + r.delta,
        updated_at = now()
    FROM stock_reversal r
    WHERE m.id = r.material_id
      AND m.current_stock + r.delta >= 0
    RETURNING m.id
  )
  SELECT CASE
    WHEN (SELECT count(*) FROM updated) =
         (SELECT count(*) FROM stock_reversal) THEN true
    ELSE false
  END
  INTO STRICT v_stock_reversal_ok;

  IF NOT v_stock_reversal_ok THEN
    RAISE EXCEPTION 'Fshirja u ndal: korrigjimi i stokut për materialet e këtij projekti do të krijonte gjendje negative. Stoku nuk u ndryshua.';
  END IF;

  DELETE FROM public.evo_material_movements WHERE project_id = p_project_id;
$inventory$;
BEGIN
  SELECT pg_get_functiondef('private.evo_delete_project(uuid)'::regprocedure)
  INTO v_definition;

  v_definition := replace(
    v_definition,
    '  v_stock_reversal_ok boolean;' || E'\n',
    ''
  );
  v_definition := replace(v_definition, v_inventory_block, '');
  v_definition := replace(
    v_definition,
    '-- Historical imports, material movements and priority-task activity.',
    '-- Historical imports and priority-task activity.'
  );

  IF position('evo_material' IN v_definition) > 0
     OR position('v_stock_reversal_ok' IN v_definition) > 0 THEN
    RAISE EXCEPTION 'Material inventory references remain in private.evo_delete_project; aborting migration.';
  END IF;

  EXECUTE v_definition;
END
$migration$;

-- Drop the movement ledger first because it references the material catalogue.
DROP TABLE IF EXISTS public.evo_material_movements;
DROP TABLE IF EXISTS public.evo_materials;

-- The trigger is removed with its table; now remove its trigger function.
DROP FUNCTION IF EXISTS public.evo_apply_material_movement();
