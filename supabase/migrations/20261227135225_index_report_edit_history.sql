create index if not exists evo_work_report_edit_history_report_created_idx
 on public.evo_work_report_edit_history (report_id, created_at desc);
create index if not exists evo_work_report_edit_history_actor_id_idx
 on public.evo_work_report_edit_history (actor_id);