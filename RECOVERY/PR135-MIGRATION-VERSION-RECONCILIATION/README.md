# PR #135 migration-version reconciliation

Date: 2026-11-28

## Verified state

- Live Supabase migration versions: **211 applied**.
- Active migration files in the PR branch: **217**.
- Applied versions missing from the branch: **0**.
- Duplicate active migration version IDs: **0**.
- Migration files still pending: **6**. These are not considered release-ready; review and classify each before a clean replay or production release.

## Reconciled applied versions

Six applied migrations that were absent from the intervention PR branch were restored from the exact applied SQL snapshots. Their active file names use the reconciled versions:

- `20261128174220_20261107000200_evo_monthly_work_reset_archive.sql`
- `20261128174222_20261107000201_push_report_reminders.sql`
- `20261128174224_20261109000100_evo_priority_tasks.sql`
- `20261128174225_20261113000100_harden_priority_task_claim_search_path.sql`
- `20261128174227_202611130002_offline_report_idempotency.sql`
- `20261128174228_20261114210000_grant_lot4_catalog_select_authenticated.sql`

The six original-version files were removed from the active migration directory and their exact contents preserved under this folder as `archived-pending-*` snapshots. This avoids duplicate migration versions while keeping the original pending SQL recoverable.

## Security correction applied to live Supabase

The work-report-item least-privilege migration was applied live as version `20261128175949` (`revoke_work_report_item_price_reads_20261128`). The active PR migration file was reconciled to that exact applied version; the former pending `20261128190000` file was archived here.

Verified privileges after the change:

- `anon`: no table SELECT and no access to price/contract-link columns.
- `authenticated`: no table-wide SELECT; safe report columns remain selectable; `unit_price` and `contract_item_id` are not selectable.
- `service_role`: retains full SELECT.
- Authenticated users can SELECT the worker-safe and admin report-item views; anon cannot.

The application code already selects safe worker columns and uses the admin view for admin report details.

## Release status

- This remains a draft PR.
- No Production deployment or installation/report reset was performed.
- The 5 remaining active release migrations, full clean replay in a disposable project, browser/mobile smoke tests, and Vercel preview remain outstanding. Vercel is currently blocked by its daily deployment quota; GitHub Actions currently fails before step summaries/logs are exposed; a rerun was requested and still needs a successful result.


## Exact duplicate pending migrations archived

A content-SHA comparison against applied migration files found these 21 pending-version files with SQL byte-for-byte identical to an already-applied migration. They were moved out of the active migration directory and preserved as `archived-duplicate-pending-*` snapshots:

- `20261109220000_evo_installations.sql` — identical to applied `20261109211824_evo_installations.sql`
- `20261110190000_atomic_installation_history_and_publish.sql` — identical to applied `20261110223125_atomic_installation_history_and_publish.sql`
- `20261113224500_verified_evonetwork_tariff_corrections.sql` — identical to applied `20261113224523_verified_evonetwork_tariff_corrections.sql`
- `20261114200000_gpon_collation_offered_quantities_and_prices.sql` — identical to applied `20261114173438_20261114200000_gpon_collation_offered_quantities_and_prices.sql`
- `20261118090000_installation_billing_42_43.sql` — identical to applied `20261117232443_installation_billing_42_43.sql`
- `20261118180000_intervention_expense_reports.sql` — identical to applied `20261118212853_intervention_expense_reports.sql`
- `20261118183000_close_intervention_without_expenses.sql` — identical to applied `20261118212857_close_intervention_without_expenses.sql`
- `20261118190000_review_intervention_expense_reports.sql` — identical to applied `20261118212859_review_intervention_expense_reports.sql`
- `20261118220000_evo_global_work_report_contract_link.sql` — identical to applied `20261118212901_global_work_report_contract_link.sql`
- `20261118224000_worker_financial_column_privileges.sql` — identical to applied `20261118221833_worker_financial_column_privileges_20261118.sql`
- `20261118231000_intervention_review_backfill_missing_tariff.sql` — identical to applied `20261118214811_intervention_review_backfill_missing_tariff.sql`
- `20261118232000_fix_intervention_billing_generated_total.sql` — identical to applied `20261118214907_fix_intervention_billing_generated_total.sql`
- `20261119191500_enforce_contract_mapping_for_report_approval.sql` — identical to applied `20261119192124_enforce_contract_mapping_for_report_approval.sql`
- `20261119194000_allow_active_workers_to_claim_open_interventions.sql` — identical to applied `20261119192952_allow_active_workers_to_claim_open_interventions.sql`
- `20261119211600_add_worker_safe_gpon_report_items_view.sql` — identical to applied `20261119201923_add_worker_safe_gpon_report_items_view.sql`
- `20261120194500_remove_daily_team_vehicle_planning.sql` — identical to applied `20261120191143_remove_daily_team_vehicle_planning_20261120.sql`
- `20261122150000_use_base_contract_for_intervention_finance.sql` — identical to applied `20261122183954_use_base_contract_for_intervention_finance.sql`
- `20261122195000_allow_intervention_fdb_legacy_tariff_approval.sql` — identical to applied `20261122185212_allow_intervention_fdb_legacy_tariff_approval.sql`
- `20261122200000_project_closeout_historical_billing_sync.sql` — identical to applied `20261122191230_project_closeout_historical_billing_sync.sql`
- `20261122210000_evo_finance_fk_indexes.sql` — identical to applied `20261122191616_evo_finance_fk_indexes.sql`
- `202611250001_evo_realtime_live_updates.sql` — identical to applied `20261125175016_evo_realtime_live_updates.sql`

After archiving 21 exact duplicates and 27 superseded/review-required pending files, 5 distinct active release migrations remain. Their originals are preserved in the reconciliation archive. No SQL was executed by the archive operation.


## Clean-replay ordering blocker

The live migration ledger and active filenames are aligned, but this is **not yet proof of a clean chronological replay**. Six reconciled applied files have actual recorded prefixes in the `202611281742xx` range. The known priority-task dependency is now addressed in the PR branch: `20261111000100_evo_priority_task_exclusive_claim.sql` idempotently creates the base task/worker-assignment tables before ALTER/function work and defines the claim RPC with `search_path=''`. The later applied hardening migration is already recorded in Supabase and would not rerun during upgrade, so the earlier pending claim migration now retains the hardened function itself. This resolves the identified dependency in code, but the entire chronological replay still must pass in a disposable database before release.


## Latest preservation and regression checkpoint

- Priority-task replay/hardening correction: commit `82da140e6d831886ecc3d602e25746c40fb9d72e`.
- Regression guard update (checks the applied price-privacy migration path and priority-task bootstrap/hardening): commit `7d88e3283203200f27a30292560a5ac8d6cfd733`.
- The current branch head is checked separately in PR #135; all changes are committed, not uncommitted local edits.
- No production merge, reset, or destructive SQL was executed.


## Rahovica anchor normalization safety correction

Read-only live inspection found the old normalization migration hard-coded four generated `project_positions` UUIDs that are absent from the current catalog. It also inserted an aggregate 20-piece `Fundore` row using a case-sensitive existence check, despite two existing `FUNDORE` source rows of 10 each. The migration was corrected in commit `323cb578e0564404dd722168d41d216ca14898b3`:

- Resolve Kapse FLAT, XHUNT 72F, Fundore and anchor positions by project/name/unit, not generated UUIDs.
- Canonicalize the existing `FUNDORE` rows while preserving their individual quantities.
- Check aliases case-insensitively before inserting the 20-piece aggregate, preventing double-counting.
- Add regression guards for case-insensitive duplicate prevention and absence of the obsolete hard-coded catalog IDs.

This correction is staged only in the draft PR. It has not been applied to live report rows.


## Superseded pending migrations archived

The exact originals of 26 superseded/redundant pending migration files and one GPS/RLS migration held for explicit review are preserved in `SUPERSEDED-PENDING-MIGRATIONS.md`. The active migration directory now contains 217 files: 211 applied versions and 6 pending release migrations. All 211 applied versions remain present with no duplicate active version IDs.


## Included aerial accessory contract mapping — 2026-11-28

- Added pending migration `20261128193000_resolve_included_aerial_accessories_by_project_contract.sql`.
- Included accessory detection now resolves item code `32.0` and meter unit within the project's assigned contract, rather than comparing against a generated contract-item UUID.
- The four approved accessory names remain quantity/evidence only: `FUNDORE`, `KAPSE FLAT`, `PAJISJE ANKORUESE ADSS`, and `PAJISJE ANKORUESE PËR FLET`. Their per-piece unit and approved prices remain NULL.
- Added regression assertions for dynamic contract lookup and no hard-coded UUID. These assertions have not yet passed a successful CI run; GitHub Actions currently fails before step summaries/logs are exposed.
- Pending release migration count is now 6. No Supabase migration or Production deployment was performed.


## Regression path correction — 2026-11-28

The installation-catalog deactivation SQL was intentionally archived as superseded pending work. The regression guard now reads the exact preserved archive path rather than expecting the file in the active migration directory. The archived SQL was verified to exist. This corrects the test's missing-file reference without reactivating a superseded migration.
