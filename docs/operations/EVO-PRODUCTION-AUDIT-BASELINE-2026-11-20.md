# EVO production audit baseline — 2026-11-20

This document records the verified production state and the changes made during the first audit pass. It is an operational baseline, not a claim that every module has passed end-to-end browser testing.

## Production and source control

- Vercel production deployment for `main` was `READY` at commit `2f5f8e1` when checked.
- The report archive/button-handler fix is merged into `main` (PR #75).
- The database security/finance-view fix is applied to Supabase and its exact migration source is committed to `main` as `20261120205111_secure_work_report_item_pricing_and_finance_link.sql` (PR #76; migration history version `20261120205111`).
- The latest database-only migration does not change the frontend bundle, so no new Vercel build is required for that SQL change.

## Database migration drift — important

At the time of this audit, Supabase recorded 159 applied migrations, while the repository contained 65 migration SQL files. A normalized name comparison found 47 name matches, 112 database migration names without a matching repository filename, and 18 repository files without an exact matching database migration name.

This comparison identifies source-control drift; it does **not** prove that every unmatched item is unapplied or semantically missing. Some changes may have been applied directly or recorded under different names.

Since that baseline comparison, production has 160 applied migrations and the current `main` branch contains 67 migration SQL files. The GPON privacy hotfix (`20261120213151`) is applied in production but its matching file is still in open PR #93; the consolidated privacy migration (`20261120213200`) is also in that PR and remains unapplied. The PR branch contains 69 migration files. Keep these version numbers aligned before any future schema push.

**Do not run `supabase db push`, `supabase migration repair`, or any linked database reset until a reviewed production schema baseline and migration reconciliation are complete.** Never reset the production database. The next database-source-of-truth task is to export and review the live schema, establish a reproducible baseline, archive/reconcile legacy migration files, and test a clean local rebuild before any future schema push.

## Verified operational data

- Active projects: 5; all 5 have a contract link.
- Active central contract: `TK-LOT4-FERIZAJ`; gross contract value: €780,765.50.
- Contract items and catalog mappings: 67 items, 67 mappings.
- Daily reports: 9 total (8 approved, 1 pending).
- Approved daily report items: 17. Eleven have contract links and price snapshots; seven of those are also mirrored into GPON report items by source ID and must not be counted twice. Four independent daily billable lines total €119.06. Six unlinked rows are material/accessory evidence (SC/UPC–SC/APC patch cables and 1x8 splitters), not billable construction lines.
- GPON reports: 7 approved, 75 items. The current deduplicated calculation includes 61 contract-priced, non-accessory GPON lines totaling €18,504.16. Thirteen rows are included accessories (fundore, kapse FLAT and anchoring equipment) already included in the aerial cable contract price. One separate item, “Testim i splitterave primar”, still has no confirmed contract price/mapping and remains outside recognized contract revenue. Do not invent a price or map it to a different testing position.
- Installations: 7 completed; each has exactly one posted billing entry totaling €276.50 at €39.50 per installation. The 14 legacy billing rows are void, not active duplicate charges. No duplicate billing source keys were found.
- Priority tasks: 4 total (3 active, 1 closed). One approved intervention expense report is recorded at €2.10 and is an expense, not project revenue. Keep it separate from realized work and installation billing.
- Operating expenses: 1 record. Payroll: 1 record. Project payments: 0 records.
- Project finance rows currently have zero gross/net terms. This is an unentered project-specific agreement, not a calculation of work completed; the payment screen correctly labels these terms as awaiting confirmed values. Do not copy the full central contract amount into every project.

## Security and access checks

- All 14 tables flagged by the RLS-no-policy advisor had no SELECT grant to `anon` or `authenticated` at audit time; they are internal/service-role-only structures. Do not add blanket policies to them.
- The Auth leaked-password-protection advisor is warning that the feature is disabled. The Supabase organization is on the Free plan; Supabase documents this feature as Pro-plan-and-above. Treat this as a plan limitation, not a frontend code defect.
- The report-item access issue has been corrected:
  - `authenticated` can read only safe report-item columns from `work_report_items` under the existing RLS rules.
  - `unit_price` and `contract_item_id` are not selectable directly by workers.
  - The admin-only `evo_admin_work_report_items` view is security-barrier enabled and security-invoker enabled. It delegates to `private.evo_admin_list_work_report_items()`, a SECURITY DEFINER function that checks `private.is_admin()` and raises `42501` for non-admins. Authenticated admins have view SELECT and function EXECUTE; anon does not. The view exposes `contract_item_id` to the guarded admin path.
  - Verification: worker role has no privilege to read price or contract-link columns; the admin view returns 18 report-item rows, including 12 contract-linked rows.
- The 62 unused-index advisor findings are informational. Do not drop indexes solely because the database is still small or an index has not yet been used.

## Backup and reminders

- The repository contains a monthly backup workflow scheduled for the first day of each month at 00:15 UTC, with manual dispatch available.
- The workflow exports PostgreSQL roles/schema/data, Auth user/identity metadata, and Storage bucket/object files; it stores an artifact for 90 days and emails the archive or artifact link.
- Auth password hashes are not exported; restored users may need password resets.
- A successful backup run and a tested restore were **not verified** during this audit. Until a restore test succeeds, do not describe the setup as a fully tested disaster-recovery plan.
- Push reminder data currently has 9 subscriptions, 13 recorded runs, and 3 deliveries.

## Follow-up worker financial-privacy finding — partially mitigated

A deeper authenticated-worker test after the initial report-item fix found additional direct-table exposure paths:

- A worker-scoped read could return 6 own GPON report-item rows containing financial columns (`unit_price`, `approved_unit_price`, and/or `contract_item_id`).
- The same worker scope could read one own daily-report row with `calculated_total`.
- The worker role also had SELECT privileges on project-work price snapshots. There were no worker-owned project-work rows at the time of this check, but future rows would have been readable.

This confirms technical access paths, not that any worker actually viewed or misused the values.

**GPON hotfix applied to production:** migration `20261120213151_restrict_gpon_item_worker_price_access.sql` is recorded in Supabase migration history. Verification after application confirms:
- Authenticated workers cannot SELECT `unit_price`, `approved_unit_price`, or `contract_item_id` from `evo_gpon_report_items`.
- Workers cannot INSERT or UPDATE those GPON financial columns.
- The worker-safe GPON view still returns the worker's 6 report-item rows with quantities/descriptions.
- The checked admin GPON view still returns all 75 items, including 61 priced items.
- A non-admin attempt to query the admin GPON view is rejected with `42501`.

**Remaining exposure:** worker access to `work_reports.calculated_total` and project-work price snapshots is still technically possible. The consolidated migration `20261120213200_restrict_worker_price_column_reads.sql` is prepared in this PR to close those paths, replace the other admin financial views with checked SECURITY DEFINER functions, and preserve safe worker reads. It also keeps intervention expenses separate from realized revenue.

**The consolidated migration has not been applied.** The current production frontend still reads some `work_reports` and `project_work_entries` base tables directly. Deploy the updated frontend first, verify the admin screens, then apply the consolidated migration. Vercel temporarily refused new preview deployments after the daily deployment quota was reached, so the remaining migration and production release are on hold until a successful preview build is available.

## Test status and next work

- Static audit of the updated frontend: 68 inline handler attributes, 45 called functions, and no undeclared/unexposed handler functions.
- EVO and ENMS automated regression gates pass on the current PR branch, including guards for no team/vehicle planning, per-work worker payments, revenue/expense separation, and checked admin financial views.
- A dedicated privacy workflow is exporting the current production schema read-only and testing the consolidated migration in an isolated local Supabase stack. The latest run is still in progress; do not claim this test has passed until its final result is green.
- The existing Vercel production deployment is READY at the older commit `2f5f8e1`. A preview for the new frontend was refused because the daily deployment quota was reached. The new frontend has not been deployed or browser-tested with real admin/worker sessions.
- GPON price privacy hotfix `20261120213151` is applied and verified. The remaining daily-report total and project-work snapshot migration `20261120213200` is intentionally pending until the frontend preview is successful.
- Monthly backup is scheduled, but a successful backup run and a tested restore are still unverified.

Next priorities: finish the isolated privacy test; wait for Vercel preview capacity; test the new director health and finance screens with admin and worker sessions; deploy the frontend; apply the consolidated privacy migration; then run and restore-test the monthly backup.

- Keep team/vehicle daily planning removed. Do not restore that module or its navigation.
