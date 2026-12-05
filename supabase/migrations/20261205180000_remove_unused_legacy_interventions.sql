begin;

-- Remove the unused, parallel intervention ticket schema.
-- Production audit (2026-12-05):
--   public.evo_interventions: 0 rows
--   public.evo_intervention_events: 0 rows
--   public.evo_intervention_mutate(...): the only database function referencing these tables
-- The live EVO application uses evo_priority_tasks and its related report/finance tables.
-- No views or triggers reference either legacy table. The only FK between them is
-- evo_intervention_events.ticket_id -> evo_interventions.id.
-- Fail closed if production state differs from the audited state.

do $$
declare
  v_tickets bigint;
  v_events bigint;
  v_external_fks integer;
begin
  select count(*) into v_tickets from public.evo_interventions;
  select count(*) into v_events from public.evo_intervention_events;

  if v_tickets <> 0 or v_events <> 0 then
    raise exception
      'Legacy intervention cleanup stopped: found % tickets and % events; export and reconcile before removal.',
      v_tickets, v_events;
  end if;

  select count(*) into v_external_fks
  from pg_constraint c
  where c.contype = 'f'
    and c.confrelid in (
      'public.evo_interventions'::regclass,
      'public.evo_intervention_events'::regclass
    )
    and c.conrelid <> 'public.evo_intervention_events'::regclass;

  if v_external_fks <> 0 then
    raise exception
      'Legacy intervention cleanup stopped: % external foreign-key dependencies remain.',
      v_external_fks;
  end if;
end
$$;

drop function if exists public.evo_intervention_mutate(
  text, uuid, uuid, text, text, text, text, text, text, numeric, text
);

drop table public.evo_intervention_events;
drop table public.evo_interventions;

commit;
