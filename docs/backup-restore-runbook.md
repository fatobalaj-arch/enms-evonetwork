# EvoNetwork backup and disaster-recovery runbook

## Scope
The daily and monthly GitHub Actions workflows export PostgreSQL roles, schema and data; Supabase Auth user/identity metadata; Storage bucket configuration and object files. Archives are encrypted with GPG AES-256 before any upload or email. SHA-256 checksums are generated. The encrypted archive and checksum are uploaded to a separate Cloudflare R2 bucket, then the workflow checks that both objects exist.

## Required GitHub Actions repository secrets
- SUPABASE_DB_PASSWORD — database password for the production Supabase project.
- SUPABASE_SERVICE_ROLE_KEY — service-role key used only by the backup runner to export Auth and Storage.
- BACKUP_ENCRYPTION_PASSPHRASE — strong, unique passphrase. Store its recovery copy separately from all backup archives.
- GMAIL_APP_PASSWORD — app password for the configured sender mailbox.
- BACKUP_S3_ENDPOINT — Cloudflare R2 S3 endpoint, normally https://<ACCOUNT_ID>.r2.cloudflarestorage.com (use the jurisdiction-specific endpoint if the bucket was created in a jurisdiction).
- BACKUP_S3_BUCKET — exact name of the dedicated R2 bucket.
- BACKUP_S3_ACCESS_KEY_ID — R2 S3 Access Key ID.
- BACKUP_S3_SECRET_ACCESS_KEY — R2 S3 Secret Access Key.

Create an R2 API token with Object Read & Write permission scoped only to the dedicated backup bucket. Do not use account-wide permissions beyond what the workflow needs. The S3 region is set to auto by the workflow. Never place secret values in the repository, workflow files, logs, email, or backup archives. Do not send credentials in chat.

## Schedule and retention
- Daily backup: 01:00 UTC; R2 object prefix evo/daily/YYYY/MM/DD/; GitHub Actions artifact retention 30 days.
- Monthly backup: 00:15 UTC on day 1; R2 object prefix evo/monthly/YYYY/MM/DD/; GitHub Actions artifact retention 90 days.
- Both workflows send a success email and attempt a failure alert to the configured director mailbox.
- Configure an R2 lifecycle rule for the required retention period. Recommended policy: retain daily backups for 90 days and monthly backups for 12 months. Confirm the lifecycle rule in the Cloudflare dashboard; do not assume R2 retention is configured merely because uploads succeed.

## Cloudflare R2 setup
1. In Cloudflare Dashboard, open Storage & databases > R2 > Overview and create a dedicated bucket, for example evonetwork-backups.
2. Choose the required data location/jurisdiction before creation; a jurisdiction cannot be changed after the bucket is created.
3. Under Manage R2 API tokens, create an S3 API token with Object Read & Write permission and scope it to this bucket only.
4. Save the Access Key ID and Secret Access Key securely; the secret is shown only at creation.
5. Copy the S3 endpoint shown by Cloudflare. Standard endpoint format: https://<ACCOUNT_ID>.r2.cloudflarestorage.com. If you choose a jurisdiction-specific bucket, use its jurisdiction endpoint.
6. Add the four BACKUP_S3_* values as GitHub repository Actions secrets. Also confirm the four existing Supabase/Gmail/encryption secrets are present.
7. Run the daily workflow manually. Confirm the run succeeds, both objects are visible in R2, and the SHA-256 checksum matches the downloaded encrypted archive.

## Important limitations
- Supabase Auth password hashes are not exported by the current workflow. Restored users may need password resets.
- R2 upload verification currently confirms both objects exist via S3 HEAD requests; it does not by itself prove a full restore is possible.
- GitHub Actions artifacts remain a temporary secondary copy.
- The workflows do not prove recoverability until an isolated restore drill succeeds.
- Confirm all required repository secrets are configured before enabling scheduled runs.
- The workflows do not export arbitrary files from application hosting or third-party services; application files must be stored in Supabase Storage or separately included in the backup scope.

## Restore drill (isolated project only)
1. Create a separate, isolated Supabase project; never test against Production.
2. Download the encrypted archive and matching checksum from R2; verify the SHA-256 checksum.
3. Decrypt using the separately stored backup passphrase.
4. Extract the archive in a secured environment.
5. Restore roles, schema, then data using the PostgreSQL/Supabase restore procedure compatible with the target project.
6. Recreate Auth users from auth/users.json using supported Supabase Admin APIs; force password resets because hashes are not included.
7. Recreate Storage buckets and upload each object to its original bucket/path.
8. Validate row counts, foreign-key relationships, representative reports/contracts/payroll records, object counts, and application sign-in.
9. Record restore duration, gaps, and evidence. Do not declare disaster recovery complete until this passes.

## Operational safety
No production database schema, data, RLS policy, application setting, or deployment is changed by these backup workflows. Any RLS remediation must be separately reviewed against intended access policies before application.
