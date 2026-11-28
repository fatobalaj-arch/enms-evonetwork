# EVO worker “Mbyll Ditën” — design proposal (2026-11-28)

## Current verified state

- The current `work_reports` table has `worker_id`, `project_id`, `report_date`, `status`, `reviewed_by`, `reviewed_at`, `review_note`, `created_at`, `client_submission_id`, `source_intervention_task_id`, and `calculated_total`.
- It has no day-level `closed_at` or closure record.
- The existing `evo_daily_report_opens` table records report-open events, not worker day closure.
- `evo_director_daily_report_status` tracks director-published report statuses; it is not a worker's daily close.
- No “Mbyll Ditën” action or handler was found in current `assets/app.js`.
- The repository's migration chain is incomplete (see `EVO-MISSING-MIGRATIONS-2026-11-28.md`), so no schema change was applied.

## Proposed behavior

1. Show a clear worker button titled **Mbyll Ditën** in the worker daily-report panel.
2. Show the current local work date and the number of reports submitted for that worker/date.
3. Require one report for the day, or an explicit “S’kam pasur punë sot” reason if zero reports exist.
4. Confirmation records a single day-close row; repeated taps return the same result (idempotent).
5. After closure, the worker cannot submit a new report for that date unless an administrator reopens the day.
6. Closing the day does not approve reports, change their financial status, or alter quantities/prices.
7. Admin can see the closed/open state and reopen with a required note; reopening is recorded in an event history.

## Proposed persistence (not implemented)

A dedicated table such as `evo_worker_day_closures` should contain:
- `id` UUID primary key
- `worker_id` UUID referencing `profiles`
- `work_date` DATE
- `closed_at` TIMESTAMPTZ
- `report_count` INTEGER
- `no_work_reason` TEXT nullable
- `reopened_at` / `reopened_by` / `reopen_note` for admin reopening, or a separate append-only events table
- unique constraint on `(worker_id, work_date)`

Use RLS for worker-own/admin access; API mutations should verify JWT and active worker/admin role. The report submission API must check this closure row before accepting a report for a closed date. The close operation and closure check need a database transaction/locking strategy to prevent a report submission racing with day close.

## Release gate

Do not add the table or change `api/reports.js` until the migration-history recovery/rebaseline is resolved. Implement the schema, API, UI, admin reopen path, and tests together in the same staged release. No production data or schema was changed for this design.
