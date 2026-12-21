CREATE INDEX IF NOT EXISTS evo_installations_deleted_by_idx ON public.evo_installations (deleted_by);
CREATE INDEX IF NOT EXISTS evo_worker_guidelines_created_by_idx ON public.evo_worker_guidelines (created_by);
CREATE INDEX IF NOT EXISTS evo_worker_guidelines_updated_by_idx ON public.evo_worker_guidelines (updated_by);
CREATE INDEX IF NOT EXISTS evo_worker_payroll_closeouts_closed_by_idx ON public.evo_worker_payroll_closeouts (closed_by);
ALTER FUNCTION public.evo_finalize_monthly_payroll(date,date,text) SET search_path TO '';