# EVO release candidate — 2026-12-26

These SQL files are staged release candidates only. They are not in `supabase/migrations` and have not been applied to the Production migration history.

## Production rollout (no separate staging project)

1. This Supabase organization is on the **Free** plan, which does not include automatic daily database backups or PITR. Before changing Production, create and verify a manual logical backup with the Supabase CLI.
2. From the linked EVO repository, run these commands in a private local folder (the CLI resolves the exact remote project from `--remote`; check the printed `Target:` line before accepting the dump):

   ```bash
   supabase db dump --remote=nuuwdhqifawprtdcghkz --role-only -f evo-backup-roles.sql
   supabase db dump --remote=nuuwdhqifawprtdcghkz -f evo-backup-schema.sql
   supabase db dump --remote=nuuwdhqifawprtdcghkz --data-only --use-copy -f evo-backup-data.sql
   ```

   Keep the files outside the Git repository, encrypt them, and verify each file is non-empty and readable. Protect the DB password and access tokens; never paste them into chat or commit them. The CLI dump excludes Supabase-managed `auth`, `storage` and extension schemas; Storage objects need a separate export if the release ever changes Storage. This release does not change Storage.
3. Confirm the backup files can be read and retain a copy in a separate secure location before migration.
4. Confirm the live schema, current trigger definitions, migration history and RLS policies match the expected release.
5. Apply the migrations in timestamp order:
   - `20261226223000_evo_work_report_operational_approval.sql`
   - `20261226224500_evo_intervention_operational_completion.sql`
6. Verify the migration history, operational approval trigger, resolver function, intervention completion function, and removal of legacy work-report contract, price, billing-sync, intervention-finance-sync and diary-capture triggers.
7. Deploy the matching application commit to Vercel Production only after the database changes succeed.
8. Run a production smoke test with real admin and worker accounts: worker report submission, admin project/location assignment, position/material classification, approval, priority intervention completion, installation claiming, and Construction Book synchronization. Confirm historical report, diary and Construction Book rows remain unchanged.
9. If any check fails, stop further writes and restore from the verified logical backup using a controlled recovery procedure. Do not blindly replay the dump into the live database.

## Data protection

The candidate SQL contains no DELETE or TRUNCATE statements. It preserves historical contract records, billing entries, work reports, Construction Diary history and Construction Book records. It stops future automatic Construction Diary capture in EVO but keeps the separate Construction Book synchronization triggers enabled.

A transactional dry-run of both SQL files against the live Production schema completed successfully and was rolled back. This validates SQL compatibility with the current schema; it does not replace the required verified backup or post-deployment functional test.

Do not apply either file twice. Use the migration history to confirm each timestamp is recorded exactly once.
