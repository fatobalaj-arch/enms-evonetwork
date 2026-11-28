-- EVO Offline-first report submissions v1
-- Additive idempotency key so a lost network response cannot create a duplicate report.
alter table public.work_reports
  add column if not exists client_submission_id uuid;

create unique index if not exists work_reports_client_submission_id_uidx
  on public.work_reports (client_submission_id)
  where client_submission_id is not null;
