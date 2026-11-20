ALTER TABLE public.work_reports
 ADD COLUMN IF NOT EXISTS team_id uuid REFERENCES public.evo_teams(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS work_reports_team_date_idx ON public.work_reports(team_id,report_date);

CREATE OR REPLACE FUNCTION public.evo_sync_report_team_from_daily_assignment()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_team_id uuid;
BEGIN
 IF TG_OP='DELETE' THEN
  UPDATE public.work_reports SET team_id=NULL
   WHERE worker_id=OLD.worker_id AND report_date=OLD.work_date;
  RETURN OLD;
 END IF;
 SELECT team_id INTO v_team_id FROM public.evo_team_daily_assignments WHERE id=NEW.assignment_id;
 UPDATE public.work_reports SET team_id=v_team_id
  WHERE worker_id=NEW.worker_id AND report_date=NEW.work_date;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.evo_sync_report_team_from_daily_assignment() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.evo_sync_report_team_from_daily_assignment() TO service_role;

DROP TRIGGER IF EXISTS trg_evo_sync_report_team ON public.evo_team_daily_members;
CREATE TRIGGER trg_evo_sync_report_team
AFTER INSERT OR UPDATE OR DELETE ON public.evo_team_daily_members
FOR EACH ROW EXECUTE FUNCTION public.evo_sync_report_team_from_daily_assignment();

UPDATE public.work_reports r
SET team_id=m.team_id
FROM public.evo_team_daily_members tm
JOIN public.evo_team_daily_assignments m ON m.id=tm.assignment_id
WHERE r.worker_id=tm.worker_id AND r.report_date=tm.work_date
 AND r.team_id IS DISTINCT FROM m.team_id;