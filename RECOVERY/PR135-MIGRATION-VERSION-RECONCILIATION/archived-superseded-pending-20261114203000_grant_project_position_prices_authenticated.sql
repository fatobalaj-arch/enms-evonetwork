-- Keep row access restricted by the existing admin-only RLS policy.
grant select, insert, update, delete on table public.project_position_prices to authenticated;
