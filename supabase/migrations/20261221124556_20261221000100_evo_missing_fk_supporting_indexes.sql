-- EVO: add supporting indexes for verified foreign-key columns without existing indexes.
-- These indexes preserve all data and do not alter business logic.
begin;

create index if not exists evo_admin_config_updated_by_idx
  on public.evo_admin_config(updated_by);

create index if not exists evo_admin_config_history_changed_by_idx
  on public.evo_admin_config_history(changed_by);

create index if not exists evo_worker_absence_monthly_closeouts_closed_by_idx
  on public.evo_worker_absence_monthly_closeouts(closed_by)
  where closed_by is not null;

create index if not exists evo_worker_absences_created_by_idx
  on public.evo_worker_absences(created_by);

create index if not exists evo_worker_absences_voided_by_idx
  on public.evo_worker_absences(voided_by)
  where voided_by is not null;

commit;
