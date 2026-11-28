# PR #135 migration-version reconciliation

Date: 2026-11-28

## Verified state

- Live Supabase migration versions: **211 applied**.
- Active migration files in the PR branch: **264**.
- Applied versions missing from the branch: **0**.
- Duplicate active migration version IDs: **0**.
- Migration files still pending: **53**. These are not considered release-ready; review and classify each before a clean replay or production release.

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
- The 53 pending migrations, full clean replay in a disposable project, browser/mobile smoke tests, and Vercel preview remain outstanding. Vercel is currently blocked by its daily deployment quota; GitHub Actions runs are failing before any job steps/runner logs are available.
