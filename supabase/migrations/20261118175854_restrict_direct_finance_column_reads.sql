
revoke select on public.work_reports from authenticated;
revoke select on public.work_report_items from authenticated;
revoke select on public.project_work_entries from authenticated;

grant select (
 id,worker_id,project_id,report_date,description,status,reviewed_by,reviewed_at,review_note,created_at,client_submission_id,source_intervention_task_id
) on public.work_reports to authenticated;

grant select (
 id,report_id,position_id,quantity,unit,description,created_at
) on public.work_report_items to authenticated;

grant select (
 id,project_id,project_position_id,worker_id,work_date,quantity,location,note,created_at,source_report_item_id
) on public.project_work_entries to authenticated;

