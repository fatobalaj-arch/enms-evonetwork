-- Permanent, project-scoped deletion. Applied only through an administrator RPC.
-- All work is transactional: any unexpected dependency or trigger error rolls back everything.

CREATE OR REPLACE FUNCTION public.evo_prevent_project_physical_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF current_setting('evo.project_delete', true) = 'on'
     AND public.is_admin() THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Fshirja fizike e projektit lejohet vetëm përmes procedurës së sigurt të administratorit.';
END;
$function$;

-- During a deliberate project purge, do not recreate closeout state as child rows are removed.
CREATE OR REPLACE FUNCTION public.evo_mark_project_closeout_dirty(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF current_setting('evo.project_delete', true) = 'on' THEN
    RETURN;
  END IF;
  IF p_project_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.evo_project_closeout_state
    (project_id,status,source_revision,last_source_change_at,updated_at)
  VALUES (p_project_id,'pending',1,now(),now())
  ON CONFLICT(project_id) DO UPDATE SET
    status='pending',
    source_revision=public.evo_project_closeout_state.source_revision+1,
    last_source_change_at=now(),
    last_error=NULL,
    updated_at=now();
END;
$function$;

-- Keep the immutable audit event, but never copy purged business-row contents into it.
CREATE OR REPLACE FUNCTION public.evo_capture_change_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_id text;
  v_request_id text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new := to_jsonb(NEW);
    v_id := coalesce(v_new->>'id', v_new->>'report_id', v_new->>'project_id', 'unknown');
  ELSIF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_id := coalesce(v_new->>'id', v_new->>'report_id', v_new->>'project_id', 'unknown');
    IF v_old = v_new THEN RETURN NEW; END IF;
  ELSE
    v_old := to_jsonb(OLD);
    v_id := coalesce(v_old->>'id', v_old->>'report_id', v_old->>'project_id', 'unknown');
    IF current_setting('evo.project_delete', true) = 'on' THEN
      v_old := jsonb_build_object('purged', true);
    END IF;
  END IF;

  v_request_id := nullif(current_setting('request.jwt.claim.jti', true), '');
  INSERT INTO public.evo_change_audit
    (table_name,record_id,operation,actor_id,request_id,old_data,new_data)
  VALUES
    (TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,v_id,TG_OP,auth.uid(),
     v_request_id,v_old,v_new);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.evo_delete_project(p_project_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_project_id uuid;
  v_stock_reversal_ok boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Nuk keni autorizim për fshirjen e projektit.';
  END IF;
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'ID e projektit mungon.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));
  SELECT id INTO v_project_id
  FROM public.projects
  WHERE id = p_project_id
  FOR UPDATE;
  IF v_project_id IS NULL THEN
    RAISE EXCEPTION 'Projekti nuk u gjet ose është fshirë më parë.';
  END IF;

  -- Never silently detach another project's intervention report from this project's task.
  IF EXISTS (
    SELECT 1
    FROM public.work_reports wr
    JOIN public.evo_priority_tasks pt
      ON pt.id = wr.source_intervention_task_id
    WHERE pt.project_id = p_project_id
      AND wr.project_id IS DISTINCT FROM p_project_id
  ) THEN
    RAISE EXCEPTION 'Fshirja u ndal: ekziston raport i një projekti tjetër i lidhur me detyrë të këtij projekti.';
  END IF;

  PERFORM set_config('evo.project_delete', 'on', true);

  -- Remove the project ledger first so source-row cleanup triggers cannot recreate or retain it.
  DELETE FROM public.evo_billing_entries WHERE project_id = p_project_id;

  -- Remove work-report descendants and their intervention-finance projections.
  DELETE FROM public.evo_intervention_finance_items x
  USING public.evo_intervention_finance f, public.evo_priority_tasks t
  WHERE x.intervention_finance_id = f.id
    AND f.priority_task_id = t.id AND t.project_id = p_project_id;
  DELETE FROM public.evo_intervention_finance f
  USING public.evo_priority_tasks t
  WHERE f.priority_task_id = t.id AND t.project_id = p_project_id;
  DELETE FROM public.evo_intervention_expense_report_items x
  USING public.evo_intervention_expense_reports r, public.evo_priority_tasks t
  WHERE x.report_id = r.id AND r.priority_task_id = t.id AND t.project_id = p_project_id;
  DELETE FROM public.evo_intervention_expense_reports r
  USING public.evo_priority_tasks t
  WHERE r.priority_task_id = t.id AND t.project_id = p_project_id;

  DELETE FROM public.evo_work_report_intelligence_items i
  USING public.work_reports r
  WHERE i.report_id = r.id AND r.project_id = p_project_id;
  DELETE FROM public.work_report_items i
  USING public.work_reports r
  WHERE i.report_id = r.id AND r.project_id = p_project_id;
  DELETE FROM public.work_reports WHERE project_id = p_project_id;

  -- GPON report history and finalization details.
  DELETE FROM public.evo_gpon_report_events e
  USING public.evo_gpon_reports r
  WHERE e.report_id = r.id AND r.project_id = p_project_id;
  DELETE FROM public.evo_gpon_report_items i
  USING public.evo_gpon_reports r
  WHERE i.report_id = r.id AND r.project_id = p_project_id;
  DELETE FROM public.evo_gpon_reports WHERE project_id = p_project_id;
  DELETE FROM public.evo_gpon_finalization_items i
  USING public.evo_gpon_finalizations f
  WHERE i.finalization_id = f.id AND f.project_id = p_project_id;
  DELETE FROM public.evo_gpon_finalizations WHERE project_id = p_project_id;
  DELETE FROM public.evo_gpon_expansion_records WHERE project_id = p_project_id;

  -- Installation batches and all installation-specific activity.
  DELETE FROM public.evo_installation_entries e
  USING public.evo_installations i, public.evo_installation_batches b
  WHERE e.installation_id = i.id AND i.batch_id = b.id AND b.project_id = p_project_id;
  DELETE FROM public.evo_installation_events e
  USING public.evo_installations i, public.evo_installation_batches b
  WHERE e.installation_id = i.id AND i.batch_id = b.id AND b.project_id = p_project_id;
  DELETE FROM public.evo_installations i
  USING public.evo_installation_batches b
  WHERE i.batch_id = b.id AND b.project_id = p_project_id;
  DELETE FROM public.evo_installation_batches WHERE project_id = p_project_id;

  -- Historical imports, material movements and priority-task activity.
  DELETE FROM public.evo_historical_work_import_lines l
  USING public.evo_historical_work_imports i
  WHERE l.import_id = i.id AND i.project_id = p_project_id;
  DELETE FROM public.evo_historical_work_imports WHERE project_id = p_project_id;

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
  DELETE FROM public.evo_priority_task_events e
  USING public.evo_priority_tasks t
  WHERE e.task_id = t.id AND t.project_id = p_project_id;
  DELETE FROM public.evo_priority_task_updates e
  USING public.evo_priority_tasks t
  WHERE e.task_id = t.id AND t.project_id = p_project_id;
  DELETE FROM public.evo_priority_tasks WHERE project_id = p_project_id;

  -- Project finance and project text reports.
  DELETE FROM public.evo_project_payments p
  USING public.evo_project_finance f
  WHERE p.project_finance_id = f.id AND f.project_id = p_project_id;
  DELETE FROM public.evo_project_finance WHERE project_id = p_project_id;
  -- Work entries may reference parsed text-report items and project positions.
  -- Remove only entries owned by this project; cross-project references fail closed.
  DELETE FROM public.project_work_entries WHERE project_id = p_project_id;
  DELETE FROM public.evo_project_text_report_items i
  USING public.evo_project_text_reports r
  WHERE i.report_id = r.id AND r.project_id = p_project_id;
  DELETE FROM public.evo_project_text_reports WHERE project_id = p_project_id;

  -- Work entries must be removed before project positions and project subprojects.
  DELETE FROM public.project_position_prices p
  USING public.project_positions pp
  WHERE p.project_position_id = pp.id AND pp.project_id = p_project_id;
  DELETE FROM public.project_positions WHERE project_id = p_project_id;

  DELETE FROM public.evo_project_closeout_mappings WHERE project_id = p_project_id;
  DELETE FROM public.evo_project_closeout_state WHERE project_id = p_project_id;
  DELETE FROM public.evo_project_subprojects WHERE project_id = p_project_id;

  -- Final delete is protected by the guard above and remains in this same transaction.
  DELETE FROM public.projects WHERE id = p_project_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Projekti nuk u fshi.';
  END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.evo_delete_project(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evo_delete_project(uuid) TO authenticated;
