# EVO release candidate — 2026-12-26

These SQL files are staged release candidates only. They are not in `supabase/migrations` and have not been applied to the Production migration history.

## Production rollout (no separate staging project)

1. This Supabase organization is on the **Free** plan, which does not include automatic daily database backups or PITR. Before changing Production, create and verify a manual logical backup with the Supabase CLI (`supabase db dump`) and separately preserve Storage objects if needed. Do not put database passwords or access tokens in source control or chat.
2. Confirm the live schema, current trigger definitions, migration history and RLS policies match the expected release.
3. Apply the migrations in timestamp order:
   - `20261226223000_evo_work_report_operational_approval.sql`
   - `20261226224500_evo_intervention_operational_completion.sql`
4. Verify the migration history, the operational approval trigger, and the removal of the legacy work-report contract, price, billing-sync, intervention-finance-sync and diary-capture triggers.
5. Deploy the matching application commit to Vercel Production only after the database changes succeed.
6. Run a production smoke test with real admin and worker accounts: worker report submission, admin project/location assignment, position/material classification, approval, priority intervention completion, installation claiming, and Construction Book synchronization. Confirm historical report, diary and Construction Book rows remain unchanged.
7. If any check fails, stop further writes and use the documented database restore point plus the rollback SQL reviewed for the exact pre-release schema.

## Data protection

The candidate SQL contains no DELETE or TRUNCATE statements. It preserves historical contract records, billing entries, work reports, Construction Diary history and Construction Book records. It stops future automatic Construction Diary capture in EVO but keeps the separate Construction Book synchronization triggers enabled.

A transactional dry-run of both SQL files against the live Production schema completed successfully and was rolled back. This validates SQL compatibility with the current schema; it does not replace the required backup confirmation or post-deployment functional test.

Do not apply either file twice. Use the migration history to confirm each timestamp is recorded exactly once.
