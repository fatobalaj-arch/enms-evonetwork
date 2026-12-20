CREATE TABLE IF NOT EXISTS public.evo_construction_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  title text NOT NULL DEFAULT 'Libri Ndërtimor',
  object_name text NOT NULL DEFAULT 'Modernizimi dhe zgjerimi i rrjetave telekomunikuese optike',
  project_lead text NOT NULL DEFAULT 'Kosprod shpk',
  region text NOT NULL DEFAULT 'LOT-4 Regjioni Ferizaj',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS evo_construction_books_project_idx ON public.evo_construction_books(project_id,status);
CREATE TABLE IF NOT EXISTS public.evo_construction_book_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.evo_construction_books(id) ON DELETE RESTRICT,
  contract_item_id uuid REFERENCES public.evo_contract_items(id) ON DELETE RESTRICT,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  order_number text,
  order_location text,
  offer_calculation_number text,
  position_number text,
  position_description text NOT NULL,
  technical_specification text,
  unit text NOT NULL DEFAULT 'metër',
  measurement_a numeric(14,3),
  measurement_b numeric(14,3),
  total_measurement numeric(14,3) GENERATED ALWAYS AS (coalesce(measurement_a,0)+coalesce(measurement_b,0)) STORED,
  measurement_note text,
  supervisor_name text,
  contractor_representative text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evo_construction_book_measurement_nonnegative CHECK (
    (measurement_a IS NULL OR measurement_a >= 0) AND
    (measurement_b IS NULL OR measurement_b >= 0)
  )
);
CREATE INDEX IF NOT EXISTS evo_construction_book_entries_book_date_idx ON public.evo_construction_book_entries(book_id,entry_date,created_at);
CREATE INDEX IF NOT EXISTS evo_construction_book_entries_contract_item_idx ON public.evo_construction_book_entries(contract_item_id);
ALTER TABLE public.evo_construction_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evo_construction_book_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.evo_construction_books FROM anon, authenticated;
REVOKE ALL ON public.evo_construction_book_entries FROM anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.evo_construction_books TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.evo_construction_book_entries TO authenticated;
DROP POLICY IF EXISTS evo_construction_books_admin_all ON public.evo_construction_books;
CREATE POLICY evo_construction_books_admin_all ON public.evo_construction_books
FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS evo_construction_book_entries_admin_all ON public.evo_construction_book_entries;
CREATE POLICY evo_construction_book_entries_admin_all ON public.evo_construction_book_entries
FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
