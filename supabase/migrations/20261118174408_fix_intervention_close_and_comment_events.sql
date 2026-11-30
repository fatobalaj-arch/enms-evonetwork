alter table public.evo_intervention_events drop constraint if exists evo_intervention_events_event_type_check;
alter table public.evo_intervention_events add constraint evo_intervention_events_event_type_check check (event_type = any (array['created'::text,'claimed'::text,'commented'::text,'closed'::text,'reopened'::text]));
alter table public.evo_interventions drop constraint if exists evo_interventions_close_fields;
alter table public.evo_interventions add constraint evo_interventions_close_fields check (((status = 'open'::text) and (closed_at is null)) or ((status = 'closed'::text) and (closed_at is not null) and (work_done is not null)));
