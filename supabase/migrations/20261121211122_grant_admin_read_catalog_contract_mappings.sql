-- The project closeout screen reads the official catalog-to-contract map directly.
-- RLS already restricts SELECT to administrators; grant only the SELECT privilege
-- needed for that policy to be evaluated by the authenticated Data API role.
grant select on table public.evo_catalog_contract_mappings to authenticated;

