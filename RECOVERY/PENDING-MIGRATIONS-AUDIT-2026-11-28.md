# Migration application audit — 2026-11-28

The six reviewed migrations were applied to Supabase. Their exact applied versions and matching local files are:

- `20261128174220_20261107000200_evo_monthly_work_reset_archive.sql`
- `20261128174222_20261107000201_push_report_reminders.sql`
- `20261128174224_20261109000100_evo_priority_tasks.sql`
- `20261128174225_20261113000100_harden_priority_task_claim_search_path.sql`
- `20261128174227_202611130002_offline_report_idempotency.sql`
- `20261128174228_20261114210000_grant_lot4_catalog_select_authenticated.sql`

## Verified live results
- Migration history: 210 records.
- Active local migration files: 210.
- Pending active migrations: 0.
- Duplicate active version identifiers: 0.
- All six related tables have RLS enabled.
- Monthly reset RPC: authenticated execute, anon denied; function checks active admin role and uses empty search_path.
- Priority claim RPC: service_role execute only and empty search_path.
- Lot4 catalog: authenticated SELECT grant with admin-only RLS policy.
- Offline submission idempotency unique partial index exists.

## Safety
- The reset function was not called.
- No reports or installation records were deleted or reset.
- 49 superseded/unsafe migration snapshots remain preserved in the recovery archive.
- Original filenames for the six applied snapshots are preserved in `RECOVERY/ARCHIVED-APPLIED-MIGRATION-SNAPSHOTS/`.
