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
