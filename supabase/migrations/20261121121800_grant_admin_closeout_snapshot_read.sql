-- Authenticated admins may read their own project's prepared closeout snapshot.
-- evo_project_closeout_state RLS policy still restricts rows to private.is_admin().
grant select on table public.evo_project_closeout_state to authenticated;
