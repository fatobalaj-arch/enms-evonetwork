# EVO backup and restore readiness audit

Audit date: 2026-12-12
Repository: `fatobalaj-arch/enms-evonetwork`
Audited ref: `main`
Scope: backup workflow, recovery documentation, and migration-file inventory.
Safety: documentation only. No production database, Supabase settings, secrets, deployments, or user data were changed.

## Findings

### 1. Monthly backup workflow exists, but a successful backup is not yet proven

Workflow: `.github/workflows/evo-monthly-backup.yml`

- Scheduled for 00:15 UTC on the first day of each month; can also be started manually.
- Exports PostgreSQL roles, schema, and data using the Supabase CLI.
- Exports Supabase Auth user records through the Admin API.
- Exports Storage bucket configuration and downloads Storage objects.
- Creates SHA-256 checksums and a compressed archive.
- Uploads a GitHub Actions artifact with 90-day retention.
- Emails the archive only when it is no larger than 17 MB. For larger archives, the email contains an Actions-run link rather than an attached backup.
- Auth password hashes are not included; restored users may need password resets.

**Important limitation:** the workflow file proves that a process is configured, not that a completed backup exists, is complete, or can be restored. The workflow run history and a restore rehearsal must be verified separately.

### 2. Backup retention is not a durable long-term copy

The GitHub Actions artifact expires after 90 days. For archives larger than the email attachment threshold, the email contains only a link to that expiring artifact.

Before calling the backup arrangement reliable, configure and verify a second protected storage destination with retention appropriate to the business. Do not put database passwords, service-role keys, or email credentials in the archive or repository.

### 3. Recovery manifest is historical and must not be treated as current production truth

`RECOVERY/DATABASE-STATE.md` identifies itself as a snapshot from 2026-11-13. It records 30 applied migration records and 18 SQL migration files at that historical point.

At the 2026-12-12 repository audit, the `main` branch contains **99 SQL migration files**. Therefore, the historical counts and table inventory in that manifest must not be used as a current production inventory or as proof that a clean rebuild is safe.

This audit did not query the live Supabase migration table. The exact set of migrations currently applied in production remains to be reconciled from a fresh, authorized read-only export.

### 4. Duplicate migration version exists in the repository

These two files share the same migration version prefix:

- `20261107000200_evo_monthly_work_reset_archive.sql`
- `20261107000200_push_report_reminders.sql`

Supabase migration history identifies migrations by version. A duplicate version can make migration listing, validation, or future deployment ambiguous or fail.

**Do not rename, delete, or re-run either migration yet.** First compare both files with the production `supabase_migrations.schema_migrations` records and establish whether either/both were applied. Then prepare a forward-only, reviewed reconciliation plan. Never edit historical migration contents to try to repair production history.

### 5. Restore coverage is broader than PostgreSQL alone, but not complete

The workflow exports PostgreSQL, Auth user records, Storage bucket settings, and Storage objects. It does not constitute a full clone of the Supabase project configuration.

Items requiring separate inventory/recovery planning include:
- Auth provider settings, SMTP configuration, redirect URLs, MFA policy and other dashboard-managed Auth settings;
- Edge Function source and deployment secrets;
- project-level settings, API keys, custom domains, and external integrations;
- GitHub/Vercel configuration and environment secrets;
- a documented password-reset and account-recovery process for Auth users.

Do not export secrets into a general backup archive. Store and restore them through an approved secret-management process.

## Required recovery procedure

1. Obtain the latest completed backup run and confirm its conclusion is successful.
2. Download the archive and verify the archive checksum and the internal `SHA256SUMS`.
3. Create or select a separate, isolated Supabase recovery project. Never test restoration against production.
4. Restore PostgreSQL roles, schema, and data using a documented, version-compatible procedure.
5. Restore Auth users and verify account recovery without assuming passwords were preserved.
6. Recreate Storage buckets and upload objects; verify object counts and representative file access.
7. Reapply only the separately inventoried project settings, functions, and secrets.
8. Record before/after table counts, Auth user counts, bucket/object counts, checksum results, errors, and elapsed recovery time.
9. Verify the EVO director and worker flows in the isolated recovery environment. No production cutover until the owner approves it.
10. Record the tested recovery point (backup timestamp) and recovery time achieved.

## Release blockers / next safe actions

- Reconcile the duplicate migration version before any future migration deployment.
- Refresh the production migration inventory using a read-only query; compare it with all 99 repository migration files.
- Confirm the latest scheduled/manual backup run and artifact availability.
- Establish a durable second backup destination beyond the 90-day Actions artifact.
- Perform and document a separate-project restore rehearsal.

## Explicit non-actions in this audit

- No production migration was run.
- No live database or user data was changed.
- No backup workflow was manually triggered.
- No secrets were read or changed.
- No branch was merged and no Vercel deployment was made.

## Live read-only reconciliation snapshot – 2026-12-12

A read-only Supabase inspection was completed against project `nuuwdhqifawprtdcghkz` (Enms-evonetwork):

- Supabase migration history returned **234 records**.
- The `main` repository contains **99 migration SQL files**.
- Only **35** repository filename version prefixes exactly match a migration-history version.
- **199** applied history records do not have an exact version-prefix match against the current repository filenames. This is a mapping/reconciliation gap; it does **not** prove that 199 SQL files are missing. The applied history includes entries whose recorded names preserve older migration filenames but whose applied version IDs differ.
- The two repository files sharing prefix `20261107000200` are represented in the live history under distinct applied versions:
  - version `20261128174220`, name `20261107000200_evo_monthly_work_reset_archive`;
  - version `20261128174222`, name `20261107000201_push_report_reminders`.
  This confirms production history has distinct records for the two changes, but the repository still has a duplicate filename prefix. Do not rename either file or repair history until the full mapping and migration checksums are reviewed.
- An exact read-only count on `public.work_reports_archive` returned **0 rows** (no first/last archive timestamp). This differs from the older 2026-11-13 manifest, which reported 2 rows; the live count is the current observation.
- `work_reports_archive` has RLS enabled. The inspected policies include admin-only SELECT, INSERT and DELETE policy entries. The new API also performs server-side admin-role and EVO-owner checks before using the service role.

The live migration list was read only. No migration repair, schema change, archive insert/delete, backup run, or restore was performed.

### Reconciliation rule

Do not create synthetic SQL files for the 199 non-exact history records and do not run `db push` to force alignment. Export the complete live migration history and repository migration file contents, then map each applied version to its exact SQL source (or document it as a dashboard/manual change). Verify checksums where source copies exist. Only after that review should a separately approved forward-only migration plan be prepared.

## Follow-up repository/history mapping and backup artifact check – 2026-12-12

A second read-only comparison used normalized migration basenames (filename without the leading timestamp and `.sql`) rather than version prefixes alone:

- **75 of 99** repository migration filenames have an exact normalized-name match in the live Supabase migration history.
- **24 of 99** repository filenames do not have an exact normalized-name match in the live history.
- **159 of 234** applied history records do not have an exact normalized-name match to a current repository filename.
- No duplicate normalized migration names were found in the applied history response.
- The repository still has two files sharing version prefix `20261107000200`. The live history records the related changes under distinct applied versions `20261128174220` and `20261128174222`, with the historical filenames preserved in the recorded names.

The 24 repository filenames requiring manual source-to-history mapping are:

```text
20261107000100_admin_only_work_position_prices.sql
20261109000200_remove_evo_ai_and_gps.sql
202611130001_evo_material_management.sql
20261114193000_grant_project_work_entries_authenticated.sql
20261114203000_grant_project_position_prices_authenticated.sql
20261114213000_gpon_indexes_and_project_rls_performance.sql
20261114214000_remove_unused_project_position_price_column_and_tighten_gpon_events.sql
20261114215000_seed_rahovica_gpon_position_catalog.sql
20261114223000_normalize_rahovica_gpon_anchor_positions.sql
20261118220000_evo_global_work_report_contract_link.sql
20261118224000_worker_financial_column_privileges.sql
20261120121504_intervention_archive_and_fdb_piece_tariff.sql
20261120121558_reconcile_historical_fdb_intervention_position.sql
20261120123800_normalize_projects_and_relink_rahovica_reports.sql
20261120124000_combine_installation_positions_42_43_tariff_3950.sql
20261120194500_remove_daily_team_vehicle_planning.sql
20261122214500_grant_admin_closeout_report_reads.sql
202611250001_evo_realtime_live_updates.sql
20261202205000_strengthen_project_closeout_contract_guard.sql
20261206194500_route_intervention_reports_to_selected_project.sql
202612090001_evo_safe_permanent_project_delete.sql
202612090002_fix_project_delete_guard_context.sql
20261210214500_decouple_operational_project_closure_from_legacy_kolaudim.sql
20261211113000_admin_delete_installation_and_hide_worker_prices.sql
```

These are **unmatched names, not confirmed unapplied migrations**. Some may correspond to renamed, squashed, or historically applied SQL. Each needs a reviewed mapping to its exact applied history record and source checksum before any migration action.

### Current monthly backup artifact inventory

The repository's GitHub Actions artifact inventory currently exposes a non-expired artifact:

- Name: `evo-supabase-monthly-backup-46557728307`
- Created: `2026-12-01 02:01:44 UTC`
- Size: 300,153 bytes
- Expires: `2027-03-01 02:00:14 UTC`

A previous artifact is also listed from 2026-11-13 and is non-expired. This confirms that backup ZIP artifacts were uploaded and remain listed; it does **not** verify archive contents, checksum validity, completeness, or successful restore. No artifact was downloaded or restored during this follow-up.

### Archive UI implementation note

The monthly archive API selects only the verified `work_reports_archive` columns: `id`, `period_label`, `report_count`, `item_count`, `archived_by`, `archived_at`, and `archive_data`. It checks the active admin profile and EVO owner boundary before reading with the service role. The UI is rendered only in the admin branch of the reports page. Archived intelligence lines are included in the detail view without displaying prices or totals.

The live archive table currently has zero rows, so the UI has no historical month to display yet. No archive rows were inserted or modified.

### Backup archive integrity inspection – 2026-12-12

The non-expired 2026-12-01 artifact was downloaded for **file-integrity inspection only** (no restore or application test was performed).

- The outer ZIP archive passed its ZIP integrity check.
- The SHA-256 recorded in `backup-archive.sha256` matched the actual inner `.tar.gz` archive.
- All eight entries listed in the inner `SHA256SUMS` file passed `sha256sum -c`.
- The archive contains `schema.sql`, `data.sql`, `roles.sql`, `auth/users.json`, Storage bucket metadata, Storage object count, scope metadata, and creation timestamp.
- The snapshot reports **8 Auth users** and **0 Storage objects**.
- The scope file explicitly states that Auth password hashes are not exported and that a tested restore is still required.

This confirms archive readability and checksum integrity for the downloaded artifact. It does **not** prove that SQL can be restored successfully, that the snapshot covers all production resources, or that EVO works after restoration. A separate-project restore rehearsal remains outstanding.
