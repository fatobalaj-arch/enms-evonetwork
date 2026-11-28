-- Remove the team organization from EVO entirely.
-- The current production data was audited: work_reports.team_id is NULL for all
-- reports. Stop safely if that invariant changes, rather than deleting history.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.work_reports
    WHERE team_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION
      'Cannot remove team organization: work_reports still contains team_id values';
  END IF;
END;
$$;

-- This administrator view explicitly exposed the legacy team_id field.
-- Recreate it after removing the column, preserving its security options.
DROP VIEW IF EXISTS public.evo_admin_work_reports;

ALTER TABLE public.work_reports
  DROP CONSTRAINT IF EXISTS work_reports_team_id_fkey;

ALTER TABLE public.work_reports
  DROP COLUMN IF EXISTS team_id;

-- The three remaining team records are no longer used by any report.
DROP TABLE IF EXISTS public.evo_teams;

CREATE VIEW public.evo_admin_work_reports
WITH (security_barrier = true, security_invoker = true)
AS
SELECT *
FROM private.evo_admin_list_work_reports();

REVOKE ALL ON public.evo_admin_work_reports FROM anon;
GRANT SELECT ON public.evo_admin_work_reports TO authenticated, service_role;
