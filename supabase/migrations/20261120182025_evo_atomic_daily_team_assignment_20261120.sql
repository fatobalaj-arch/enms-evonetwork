CREATE OR REPLACE FUNCTION public.evo_save_daily_team_assignment(
 p_team_id uuid, p_work_date date, p_worker_ids uuid[], p_vehicle_id uuid DEFAULT NULL,
 p_project_id uuid DEFAULT NULL, p_notes text DEFAULT '', p_actor_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_assignment_id uuid; v_worker_count integer;
BEGIN
 IF p_actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin' AND is_active IS DISTINCT FROM false) THEN
  RAISE EXCEPTION 'Vetëm administratori aktiv mund të caktojë ekipet.';
 END IF;
 IF p_team_id IS NULL OR p_work_date IS NULL THEN RAISE EXCEPTION 'Ekipi dhe data janë të detyrueshme.'; END IF;
 IF coalesce(array_length(p_worker_ids,1),0)<1 OR array_length(p_worker_ids,1)>20 THEN
  RAISE EXCEPTION 'Zgjidh nga 1 deri në 20 punëtorë.';
 END IF;
 IF (SELECT count(DISTINCT x) FROM unnest(p_worker_ids) x) <> array_length(p_worker_ids,1) THEN
  RAISE EXCEPTION 'I njëjti punëtor nuk mund të shtohet dy herë.';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.evo_teams WHERE id=p_team_id AND is_active) THEN RAISE EXCEPTION 'Ekipi nuk është aktiv.'; END IF;
 IF p_vehicle_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.evo_vehicles WHERE id=p_vehicle_id AND is_active) THEN RAISE EXCEPTION 'Automjeti nuk është aktiv.'; END IF;
 IF p_project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=p_project_id AND status='active') THEN RAISE EXCEPTION 'Projekti nuk është aktiv.'; END IF;
 SELECT count(*) INTO v_worker_count FROM public.profiles
 WHERE id=ANY(p_worker_ids) AND role='worker' AND is_active IS DISTINCT FROM false;
 IF v_worker_count <> array_length(p_worker_ids,1) THEN RAISE EXCEPTION 'Një ose më shumë punëtorë nuk janë aktivë.'; END IF;
 INSERT INTO public.evo_team_daily_assignments(team_id,vehicle_id,project_id,work_date,notes,created_by)
 VALUES(p_team_id,p_vehicle_id,p_project_id,p_work_date,left(coalesce(p_notes,''),2000),p_actor_id)
 ON CONFLICT(team_id,work_date) DO UPDATE SET vehicle_id=excluded.vehicle_id,project_id=excluded.project_id,
 notes=excluded.notes,updated_at=now()
 RETURNING id INTO v_assignment_id;
 DELETE FROM public.evo_team_daily_members WHERE assignment_id=v_assignment_id;
 INSERT INTO public.evo_team_daily_members(assignment_id,worker_id,work_date)
 SELECT v_assignment_id,x,p_work_date FROM unnest(p_worker_ids) x;
 RETURN v_assignment_id;
END $$;
REVOKE ALL ON FUNCTION public.evo_save_daily_team_assignment(uuid,date,uuid[],uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.evo_save_daily_team_assignment(uuid,date,uuid[],uuid,uuid,text,uuid) TO service_role;
