begin;
drop policy if exists evo_interventions_authenticated_read on public.evo_interventions;
drop policy if exists evo_interventions_worker_update on public.evo_interventions;
drop policy if exists evo_interventions_admin_insert on public.evo_interventions;
revoke all on table public.evo_interventions from anon, authenticated;
commit;
