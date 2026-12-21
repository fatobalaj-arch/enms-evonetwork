begin;

-- The function already schema-qualifies all application tables.
-- An empty search_path prevents SECURITY DEFINER name-resolution attacks.
alter function public.claim_evo_priority_task(uuid, uuid)
  set search_path = '';

commit;
