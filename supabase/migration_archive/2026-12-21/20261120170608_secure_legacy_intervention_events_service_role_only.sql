begin;

-- The legacy intervention-events table contains customer contact details,
-- work notes and expense data in its JSON payload. It is not used by the
-- current browser client; its mutation RPC is executable only by service_role.
-- Keep the table service-role-only and remove the broad authenticated read path.

drop policy if exists evo_intervention_events_authenticated_read
  on public.evo_intervention_events;
drop policy if exists evo_intervention_events_actor_insert
  on public.evo_intervention_events;

revoke all privileges on table public.evo_intervention_events
  from anon, authenticated;

grant all privileges on table public.evo_intervention_events
  to service_role;

commit;
