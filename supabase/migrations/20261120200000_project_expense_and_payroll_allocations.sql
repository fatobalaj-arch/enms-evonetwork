-- Link direct operating expenses to projects. Payroll remains a fixed company cost
-- under the director's agreement with each worker and is never split by project.
ALTER TABLE public.evo_operating_expenses
  ADD COLUMN project_id uuid NULL
  REFERENCES public.projects(id) ON DELETE SET NULL;

CREATE INDEX evo_operating_expenses_project_date_idx
  ON public.evo_operating_expenses(project_id, expense_date DESC);

COMMENT ON COLUMN public.evo_operating_expenses.project_id IS
  'Optional direct project assignment; NULL means general/unallocated operating expense. Worker payroll is a fixed company cost and is not allocated to projects.';
