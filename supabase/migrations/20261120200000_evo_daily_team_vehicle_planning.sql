-- EVO: daily team and vehicle planning. Additive, service-role managed, history preserving.
CREATE TABLE IF NOT EXISTS public.evo_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.evo_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  plate_number text,
  vehicle_type text NOT NULL DEFAULT 'pickup',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evo_vehicles_plate_unique UNIQUE (plate_number)
);

CREATE TABLE IF NOT EXISTS public.evo_team_daily_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.evo_teams(id) ON DELETE RESTRICT,
  vehicle_id uuid REFERENCES public.evo_vehicles(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  work_date date NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evo_team_daily_one_team_per_day UNIQUE(team_id, work_date),
  CONSTRAINT evo_team_daily_one_vehicle_per_day UNIQUE(vehicle_id, work_date)
);

CREATE TABLE IF NOT EXISTS public.evo_team_daily_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.evo_team_daily_assignments(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  work_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evo_team_daily_one_assignment_per_worker UNIQUE(worker_id, work_date),
  CONSTRAINT evo_team_daily_no_duplicate_member UNIQUE(assignment_id, worker_id)
);

CREATE INDEX IF NOT EXISTS evo_team_assignments_date_idx
  ON public.evo_team_daily_assignments(work_date);
CREATE INDEX IF NOT EXISTS evo_team_members_assignment_idx
  ON public.evo_team_daily_members(assignment_id);
CREATE INDEX IF NOT EXISTS evo_team_members_worker_idx
  ON public.evo_team_daily_members(worker_id, work_date);

ALTER TABLE public.evo_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evo_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evo_team_daily_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evo_team_daily_members ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.evo_teams, public.evo_vehicles,
  public.evo_team_daily_assignments, public.evo_team_daily_members FROM anon, authenticated;
GRANT ALL ON public.evo_teams, public.evo_vehicles,
  public.evo_team_daily_assignments, public.evo_team_daily_members TO service_role;

DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.evo_teams;
CREATE TRIGGER trg_evo_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.evo_teams
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();
DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.evo_vehicles;
CREATE TRIGGER trg_evo_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.evo_vehicles
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();
DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.evo_team_daily_assignments;
CREATE TRIGGER trg_evo_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.evo_team_daily_assignments
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();
DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.evo_team_daily_members;
CREATE TRIGGER trg_evo_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.evo_team_daily_members
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();
