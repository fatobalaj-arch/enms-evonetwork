-- Table privileges are separate from RLS policies.
-- Existing RLS policies continue to restrict row-level access by admin/worker ownership.
grant select, insert, update, delete on table public.project_work_entries to authenticated;
