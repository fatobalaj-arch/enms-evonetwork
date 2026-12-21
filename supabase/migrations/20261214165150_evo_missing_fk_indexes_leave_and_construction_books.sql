CREATE INDEX IF NOT EXISTS evo_annual_leave_holidays_created_by_idx
 ON public.evo_annual_leave_holidays (created_by);
CREATE INDEX IF NOT EXISTS evo_annual_leave_requests_decided_by_idx
 ON public.evo_annual_leave_requests (decided_by);
CREATE INDEX IF NOT EXISTS evo_annual_leave_settings_updated_by_idx
 ON public.evo_annual_leave_settings (updated_by);
CREATE INDEX IF NOT EXISTS evo_construction_book_entries_created_by_idx
 ON public.evo_construction_book_entries (created_by);
CREATE INDEX IF NOT EXISTS evo_construction_books_created_by_idx
 ON public.evo_construction_books (created_by);