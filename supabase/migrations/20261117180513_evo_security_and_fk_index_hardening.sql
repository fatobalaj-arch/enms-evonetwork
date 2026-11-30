
create index if not exists evo_intervention_events_actor_id_idx on public.evo_intervention_events(actor_id);
create index if not exists evo_intervention_finance_worker_id_idx on public.evo_intervention_finance(worker_id);
create index if not exists evo_intervention_finance_items_position_id_idx on public.evo_intervention_finance_items(position_id);
create index if not exists evo_interventions_claimed_by_idx on public.evo_interventions(claimed_by);
create index if not exists evo_interventions_closed_by_idx on public.evo_interventions(closed_by);
create index if not exists evo_interventions_created_by_idx on public.evo_interventions(created_by);
create index if not exists evo_operating_expenses_created_by_idx on public.evo_operating_expenses(created_by);
create index if not exists evo_priority_tasks_closed_by_idx on public.evo_priority_tasks(closed_by);
create index if not exists evo_priority_tasks_verified_by_idx on public.evo_priority_tasks(verified_by);
create index if not exists evo_project_closeout_mappings_contract_item_id_idx on public.evo_project_closeout_mappings(contract_item_id);
create index if not exists evo_project_closeout_mappings_updated_by_idx on public.evo_project_closeout_mappings(updated_by);
create index if not exists evo_project_finance_created_by_idx on public.evo_project_finance(created_by);
create index if not exists evo_project_payments_created_by_idx on public.evo_project_payments(created_by);
create index if not exists evo_project_text_report_items_approved_by_idx on public.evo_project_text_report_items(approved_by);
create index if not exists evo_project_text_report_items_matched_position_id_idx on public.evo_project_text_report_items(matched_position_id);
create index if not exists evo_project_text_reports_reviewed_by_idx on public.evo_project_text_reports(reviewed_by);
create index if not exists evo_worker_payroll_created_by_idx on public.evo_worker_payroll(created_by);
revoke all on function public.evo_reset_work_reports(text) from public, anon, authenticated;
grant execute on function public.evo_reset_work_reports(text) to service_role;

