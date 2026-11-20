-- Allocate operating expenses to a project and split worker payroll across projects.
-- Existing rows remain unassigned; no historical cost is guessed or rewritten.

ALTER TABLE public.evo_operating_expenses
  ADD COLUMN project_id uuid NULL
  REFERENCES public.projects(id) ON DELETE SET NULL;

CREATE INDEX evo_operating_expenses_project_date_idx
  ON public.evo_operating_expenses(project_id, expense_date DESC);

CREATE TABLE public.evo_worker_payroll_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_id uuid NOT NULL REFERENCES public.evo_worker_payroll(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  notes text NULL CHECK (notes IS NULL OR length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evo_worker_payroll_allocations_payroll_project_key UNIQUE (payroll_id, project_id)
);

CREATE INDEX evo_worker_payroll_allocations_project_idx
  ON public.evo_worker_payroll_allocations(project_id);

ALTER TABLE public.evo_worker_payroll_allocations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.evo_worker_payroll_allocations TO authenticated;

CREATE POLICY evo_worker_payroll_allocations_admin_all
  ON public.evo_worker_payroll_allocations
  FOR ALL TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE OR REPLACE FUNCTION public.evo_guard_payroll_allocation_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_payroll_id uuid;
  v_total numeric(12,2);
  v_allocated numeric(12,2);
BEGIN
  IF TG_TABLE_NAME = 'evo_worker_payroll' THEN
    SELECT COALESCE(SUM(a.amount), 0)
      INTO v_allocated
      FROM public.evo_worker_payroll_allocations a
      WHERE a.payroll_id = NEW.id;

    IF v_allocated > round((NEW.base_amount + NEW.additions) - NEW.deductions, 2) THEN
      RAISE EXCEPTION 'Paga totale nuk mund të jetë më e vogël se shuma e ndarë në projekte.'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  v_payroll_id := NEW.payroll_id;
  SELECT p.total_amount
    INTO v_total
    FROM public.evo_worker_payroll p
    WHERE p.id = v_payroll_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Regjistrimi i pagës nuk u gjet.'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  SELECT COALESCE(SUM(a.amount), 0)
    INTO v_allocated
    FROM public.evo_worker_payroll_allocations a
    WHERE a.payroll_id = v_payroll_id
      AND (TG_OP = 'INSERT' OR a.id <> NEW.id);

  IF v_allocated + NEW.amount > v_total THEN
    RAISE EXCEPTION 'Ndarja e pagës (%) tejkalon pagën totale (%).', v_allocated + NEW.amount, v_total
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.evo_guard_payroll_allocation_total() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER evo_worker_payroll_allocation_total_guard
  BEFORE INSERT OR UPDATE ON public.evo_worker_payroll_allocations
  FOR EACH ROW EXECUTE FUNCTION public.evo_guard_payroll_allocation_total();

CREATE TRIGGER evo_worker_payroll_total_update_guard
  BEFORE UPDATE OF base_amount, additions, deductions ON public.evo_worker_payroll
  FOR EACH ROW EXECUTE FUNCTION public.evo_guard_payroll_allocation_total();

COMMENT ON COLUMN public.evo_operating_expenses.project_id IS
  'Optional direct project assignment; NULL means general/unallocated operating expense.';
COMMENT ON TABLE public.evo_worker_payroll_allocations IS
  'Admin-only allocation of a worker monthly payroll amount across projects. Total allocations cannot exceed the payroll total.';
