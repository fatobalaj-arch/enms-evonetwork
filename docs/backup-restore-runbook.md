# EvoNetwork backup and disaster-recovery runbook

## Scope
The daily and monthly GitHub Actions workflows export PostgreSQL roles, schema and data; Supabase Auth user/identity metadata; Storage bucket configuration and object files. Archives are encrypted with GPG AES-256 before artifact upload or email. SHA-256 checksums are generated.

## Required GitHub Actions repository secrets
- SUPABASE_DB_PASSWORD — database password for the production Supabase project.
- SUPABASE_SERVICE_ROLE_KEY — service-role key used only by the backup runner to export Auth and Storage.
- BACKUP_ENCRYPTION_PASSPHRASE — strong, unique passphrase. Store its recovery copy separately from all backup archives.
- GMAIL_APP_PASSWORD — app password for the configured sender mailbox.

Never place secret values in the repository, workflow files, logs, email, or backup archives.

## Schedule and retention
- Daily backup: 01:00 UTC; GitHub Actions artifact retention 30 days.
- Monthly backup: 00:15 UTC on day 1; GitHub Actions artifact retention 90 days.
- Both workflows send a success email and attempt a failure alert to the configured director mailbox.

## Important limitations
- Supabase Auth password hashes are not exported by the current workflow. Restored users may need password resets.
- GitHub Actions artifacts are a temporary secondary copy, not a durable independent off-site archive. Configure an independently controlled object-storage destination (for example S3-compatible storage) and its credentials/bucket before claiming the off-site retention requirement is met.
- The workflows do not prove recoverability until a restore drill succeeds.
- Confirm all required repository secrets are configured before enabling scheduled runs.
- The workflows do not export arbitrary files from application hosting or third-party services; application files must be stored in Supabase Storage or separately included in the backup scope.

## Restore drill (isolated project only)
1. Create a separate, isolated Supabase project; never test against Production.
2. Download the encrypted artifact and verify its SHA-256 checksum.
3. Decrypt using the separately stored backup passphrase.
4. Extract the archive in a secured environment.
5. Restore roles, schema, then data using the PostgreSQL/Supabase restore procedure compatible with the target project.
6. Recreate Auth users from auth/users.json using supported Supabase Admin APIs; force password resets because hashes are not included.
7. Recreate Storage buckets and upload each object to its original bucket/path.
8. Validate row counts, foreign-key relationships, representative reports/contracts/payroll records, object counts, and application sign-in.
9. Record restore duration, gaps, and evidence. Do not declare disaster recovery complete until this passes.

## Operational safety
No production database schema, data, RLS policy, application setting, or deployment is changed by these backup workflows. Any RLS remediation must be separately reviewed against intended access policies before application.
