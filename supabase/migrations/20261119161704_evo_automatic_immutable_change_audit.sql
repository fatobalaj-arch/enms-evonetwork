
CREATE TABLE IF NOT EXISTS public.evo_change_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text NOT NULL,
  record_id text NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')),
  actor_id uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  request_id text,
  old_data jsonb,
  new_data jsonb
);
CREATE INDEX IF NOT EXISTS evo_change_audit_table_record_time_idx
  ON public.evo_change_audit(table_name,record_id,changed_at DESC);
CREATE INDEX IF NOT EXISTS evo_change_audit_changed_at_idx
  ON public.evo_change_audit(changed_at DESC);
ALTER TABLE public.evo_change_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evo_change_audit_admin_read ON public.evo_change_audit;
CREATE POLICY evo_change_audit_admin_read ON public.evo_change_audit
  FOR SELECT TO authenticated USING (private.is_admin());
REVOKE ALL ON public.evo_change_audit FROM anon,authenticated;
GRANT SELECT ON public.evo_change_audit TO authenticated;

CREATE OR REPLACE FUNCTION public.evo_capture_change_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_id text;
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
  END IF;

  INSERT INTO public.evo_change_audit
    (table_name,record_id,operation,actor_id,request_id,old_data,new_data)
  VALUES
    (TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,v_id,TG_OP,auth.uid(),
     nullif(current_setting('request.headers',true),''),
     v_old,v_new);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.evo_capture_change_audit() FROM PUBLIC,anon,authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'project_positions','work_positions','evo_gpon_report_items',
    'work_report_items','evo_billing_entries','evo_intervention_expense_reports',
    'evo_intervention_finance','evo_project_payments','evo_project_finance'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.%I',t);
    EXECUTE format(
      'CREATE TRIGGER trg_evo_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit()',t
    );
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.evo_prevent_audit_mutation()
RETURNS trigger LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'EVO audit history is append-only';
END;
$$;
REVOKE ALL ON FUNCTION public.evo_prevent_audit_mutation() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_evo_audit_immutable ON public.evo_change_audit;
CREATE TRIGGER trg_evo_audit_immutable
BEFORE UPDATE OR DELETE ON public.evo_change_audit
FOR EACH ROW EXECUTE FUNCTION public.evo_prevent_audit_mutation();

