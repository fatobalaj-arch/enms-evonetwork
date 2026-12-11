-- Administrator-only client removal from the active installation list.
-- Keep the original installation, entries, and event history for audit; hide it from every account.
ALTER TABLE public.evo_installations
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS evo_installations_active_batch_idx
  ON public.evo_installations(batch_id, created_at DESC)
  WHERE deleted_at IS NULL;

DROP POLICY IF EXISTS evo_installations_worker_read ON public.evo_installations;
CREATE POLICY evo_installations_worker_read
ON public.evo_installations FOR SELECT TO authenticated
USING (
  deleted_at IS NULL
  AND published_at IS NOT NULL
  AND (status = 'available' OR claimed_by = auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'worker' AND p.is_active IS TRUE
  )
);

CREATE OR REPLACE FUNCTION public.evo_admin_delete_installation(
  p_installation_id uuid,
  p_admin_id uuid
)
RETURNS public.evo_installations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_role text;
  v_old public.evo_installations%rowtype;
  v_new public.evo_installations%rowtype;
BEGIN
  SELECT role INTO v_role
  FROM public.profiles
  WHERE id = p_admin_id AND is_active IS TRUE;

  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Vetëm administratori aktiv mund ta heqë klientin nga lista.';
  END IF;

  SELECT * INTO v_old
  FROM public.evo_installations
  WHERE id = p_installation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Klienti nuk u gjet.';
  END IF;

  IF v_old.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ky klient është hequr tashmë nga lista.';
  END IF;

  UPDATE public.evo_installations
  SET deleted_at = now(),
      deleted_by = p_admin_id,
      claimed_by = NULL,
      claimed_at = NULL,
      updated_at = now()
  WHERE id = p_installation_id
  RETURNING * INTO v_new;

  INSERT INTO public.evo_installation_events
    (installation_id, actor_id, event_type, old_status, new_status, comment)
  VALUES
    (p_installation_id, p_admin_id, 'deleted', v_old.status, v_old.status,
     'Klienti u hoq nga lista aktive nga administratori. Historiku dhe materialet u ruajtën.');

  RETURN v_new;
END;
$function$;

REVOKE ALL ON FUNCTION public.evo_admin_delete_installation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.evo_admin_delete_installation(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.evo_claim_installation(p_installation_id uuid, p_worker_id uuid)
RETURNS public.evo_installations
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_row public.evo_installations;
BEGIN
  UPDATE public.evo_installations
     SET status = 'claimed', claimed_by = p_worker_id, claimed_at = now(), updated_at = now()
   WHERE id = p_installation_id
     AND deleted_at IS NULL
     AND status = 'available'
     AND claimed_by IS NULL
     AND published_at IS NOT NULL
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Porosia nuk është më e lirë ose është hequr nga lista. Rifresko listën.';
  END IF;

  INSERT INTO public.evo_installation_events(installation_id, actor_id, event_type, old_status, new_status)
  VALUES (p_installation_id, p_worker_id, 'claimed', 'available', 'claimed');

  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.evo_update_installation_status(
  p_installation_id uuid,
  p_worker_id uuid,
  p_status text,
  p_comment text DEFAULT ''
)
RETURNS public.evo_installations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old public.evo_installations;
  v_new public.evo_installations;
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.profiles
  WHERE id = p_worker_id AND is_active = true;
  IF v_role IS DISTINCT FROM 'worker' THEN
    RAISE EXCEPTION 'Llogaria e punëtorit nuk është aktive.';
  END IF;
  IF p_status NOT IN ('in_progress','completed','not_possible') THEN
    RAISE EXCEPTION 'Status i pavlefshëm.';
  END IF;
  IF p_status = 'not_possible' AND coalesce(btrim(p_comment),'') = '' THEN
    RAISE EXCEPTION 'Shkruaj arsyen pse instalimi nuk bëhet.';
  END IF;

  SELECT * INTO v_old FROM public.evo_installations
  WHERE id = p_installation_id FOR UPDATE;

  IF NOT FOUND OR v_old.deleted_at IS NOT NULL OR v_old.claimed_by IS DISTINCT FROM p_worker_id THEN
    RAISE EXCEPTION 'Ky instalim nuk është më aktiv ose nuk është marrë nga llogaria jote.';
  END IF;
  IF v_old.status NOT IN ('claimed','in_progress') THEN
    RAISE EXCEPTION 'Instalimi është mbyllur ose statusi nuk lejon ndryshim.';
  END IF;

  UPDATE public.evo_installations
  SET status = p_status,
      comment = coalesce(p_comment,''),
      updated_at = now(),
      completed_at = CASE WHEN p_status IN ('completed','not_possible') THEN now() ELSE NULL END
  WHERE id = p_installation_id
  RETURNING * INTO v_new;

  INSERT INTO public.evo_installation_events(installation_id, actor_id, event_type, old_status, new_status, comment)
  VALUES (p_installation_id, p_worker_id, 'status_changed', v_old.status, p_status, coalesce(p_comment,''));

  RETURN v_new;
END;
$function$;

-- Prevent editing/releasing/reopening an item after it has been removed from the active list.
CREATE OR REPLACE FUNCTION public.evo_release_installation(p_installation_id uuid, p_admin_id uuid, p_note text DEFAULT '')
RETURNS public.evo_installations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old public.evo_installations%rowtype;
  v_new public.evo_installations%rowtype;
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = p_admin_id AND is_active = true;
  IF v_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Vetëm drejtori aktiv mund ta lirojë instalimin.'; END IF;
  SELECT * INTO v_old FROM public.evo_installations WHERE id = p_installation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Instalimi nuk u gjet.'; END IF;
  IF v_old.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Instalimi është hequr nga lista.'; END IF;
  IF v_old.status NOT IN ('claimed','in_progress') OR v_old.claimed_by IS NULL THEN
    RAISE EXCEPTION 'Vetëm instalimet e marra ose në proces mund të lirohen.';
  END IF;
  UPDATE public.evo_installations
  SET status='available', claimed_by=NULL, claimed_at=NULL, completed_at=NULL, comment='', updated_at=now()
  WHERE id=p_installation_id RETURNING * INTO v_new;
  INSERT INTO public.evo_installation_events(installation_id,actor_id,event_type,old_status,new_status,comment)
  VALUES (p_installation_id,p_admin_id,'released',v_old.status,'available',
    left(coalesce(nullif(btrim(p_note),''),'Drejtori e liroi instalimin dhe e ktheu në listën e lirë.'),4000)
    || ' Punëtori paraprak: ' || coalesce(v_old.claimed_by::text,'—'));
  RETURN v_new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.evo_reopen_installation(p_installation_id uuid, p_admin_id uuid)
RETURNS public.evo_installations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old public.evo_installations;
  v_new public.evo_installations;
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id=p_admin_id AND is_active=true;
  IF v_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Vetëm drejtori mund të rihapë porosinë.'; END IF;
  SELECT * INTO v_old FROM public.evo_installations WHERE id=p_installation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Porosia nuk u gjet.'; END IF;
  IF v_old.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Porosia është hequr nga lista.'; END IF;
  IF v_old.status='available' THEN RAISE EXCEPTION 'Porosia është tashmë e hapur.'; END IF;
  UPDATE public.evo_installations
  SET status='available',claimed_by=NULL,claimed_at=NULL,completed_at=NULL,comment='',updated_at=now()
  WHERE id=p_installation_id RETURNING * INTO v_new;
  INSERT INTO public.evo_installation_events(installation_id,actor_id,event_type,old_status,new_status)
  VALUES(p_installation_id,p_admin_id,'reopened',v_old.status,'available');
  RETURN v_new;
END;
$function$;

-- The editor RPC remains admin-only and must reject rows already removed from the active list.
DO $block$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.evo_admin_edit_installation(uuid,uuid,text,text,text,text,text,text,text,text,text,text,text,text)'::regprocedure)
  INTO v_def;
  IF position('v_old.deleted_at IS NOT NULL' IN v_def) = 0 THEN
    v_def := replace(
      v_def,
      "IF NOT FOUND THEN raise exception 'Instalimi nuk u gjet.'; end if;",
      "IF NOT FOUND THEN raise exception 'Instalimi nuk u gjet.'; end if;" || E'\n  IF v_old.deleted_at IS NOT NULL THEN RAISE EXCEPTION ''Instalimi është hequr nga lista.''; END IF;'
    );
    EXECUTE v_def;
  END IF;
END;
$block$;
