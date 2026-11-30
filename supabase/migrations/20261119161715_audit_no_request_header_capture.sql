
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
$$;
REVOKE ALL ON FUNCTION public.evo_capture_change_audit() FROM PUBLIC,anon,authenticated;

