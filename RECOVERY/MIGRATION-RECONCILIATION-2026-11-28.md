# Supabase migration reconciliation — 2026-11-28

## Verified inventory
- Live Supabase applied migration records: 204.
- Applied versions now represented by local migration files: 204/204.
- SQL recovered from Supabase metadata: 176 migrations.
- Applied migrations without retained SQL: 4; represented by documentation-only placeholders, not executable schema recovery.
- Pending migrations retained after reconciliation: 6.
- Total active migration files in this recovery branch: 210.
- Unique migration version identifiers: 259; duplicate version identifiers: 0.

## Duplicate version resolved
The two pending local migrations previously shared version `20261107000200`.
- `20261107000200_evo_monthly_work_reset_archive.sql` retains its original version.
- `push_report_reminders` was moved to `20261107000201_push_report_reminders.sql` to give it a unique version. Its SQL content was preserved.

## Four migrations with no stored SQL
The following applied records have no retained statements in Supabase metadata:
- `20261120213200_restrict_worker_price_column_reads`
- `20261120224000_hide_separate_installation_component_from_work_report_catalog`
- `20261120225500_restore_contract_installation_positions_42_43`
- `20261121000100_gpon_aerial_accessories_link_to_cable_contract`

Their files are explicitly marked documentation-only. They do not recreate the original database changes and must not be treated as a fresh-database restore.

## Safety
- 49 superseded or unsafe pending SQL snapshots were moved to RECOVERY/ARCHIVED-SUPERSEDED-MIGRATIONS/ and preserved verbatim.
- Active migration directory now contains 210 files: 204 applied versions plus 6 reviewed pending versions, with no duplicate version identifiers.
- No SQL was applied to the production database during this reconciliation.
- No production migration history records were modified.
- The 55 pending migrations remain pending and must be reviewed separately before any deployment or migration push.
- This branch is a recovery/reconciliation branch; do not merge or publish it until pending migration SQL is reviewed and the application is tested.
