CREATE INDEX IF NOT EXISTS evo_installation_batches_created_by_idx ON public.evo_installation_batches (created_by);
CREATE INDEX IF NOT EXISTS evo_installation_entries_created_by_idx ON public.evo_installation_entries (created_by);
CREATE INDEX IF NOT EXISTS evo_installation_events_actor_id_idx ON public.evo_installation_events (actor_id);
CREATE INDEX IF NOT EXISTS evo_installations_created_by_idx ON public.evo_installations (created_by);
CREATE INDEX IF NOT EXISTS evo_priority_tasks_created_by_idx ON public.evo_priority_tasks (created_by);