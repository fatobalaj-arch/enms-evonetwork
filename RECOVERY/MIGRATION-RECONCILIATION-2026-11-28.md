# Supabase migration reconciliation — 2026-11-28

## Verified inventory
- Live applied migration records: 211.
- Applied version IDs represented by active local files: 211/211.
- Active local migration files: 211.
- Pending active migrations: 0.
- Duplicate active version identifiers: 0.
- SQL recovered from Supabase metadata: 176 migrations.
- Four applied migrations have no retained SQL and remain documented as non-executable placeholders.

## Version alignment
Six reviewed migrations were applied through the Supabase migration tool. Their actual recorded versions are 20261128174220, 20261128174222, 20261128174224, 20261128174225, 20261128174227, and 20261128174228. Active local files now use these exact version prefixes. Original filename snapshots are preserved under `RECOVERY/ARCHIVED-APPLIED-MIGRATION-SNAPSHOTS/`.

## Safety
- 49 superseded or unsafe snapshots are preserved under `RECOVERY/ARCHIVED-SUPERSEDED-MIGRATIONS/`.
- The six reconciled migrations cover schema, privileges, function hardening, and idempotency. A seventh live migration, `20261128175949_revoke_work_report_item_price_reads_20261128.sql`, removes authenticated table-wide SELECT and price/contract-link column access on work_report_items while retaining safe columns.
- The monthly reset function was not executed; no report or installation data was reset. The work-report-item privilege correction changed grants only; no report rows were changed.
- No prior migration history records were modified.
- This branch remains a recovery branch and must pass application smoke tests before Production publication.


## Clean replay caveat

The 211/211 file-to-live-version reconciliation proves ledger alignment for deployment tracking; it does **not** prove a clean chronological replay. Six migrations applied through the Supabase migration tool have actual `202611281742xx` version prefixes. At least one dependency order needs review: `20261111134753_evo_priority_task_exclusive_claim.sql` alters `public.evo_priority_tasks`, while its reconciled base migration is `20261128174224_20261109000100_evo_priority_tasks.sql`, which sorts later. The recovery branch must not be treated as a validated clean-reset/replay baseline until this is resolved and tested in a disposable database.
