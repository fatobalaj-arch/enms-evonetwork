# Supabase migration reconciliation — 2026-11-28

## Verified inventory
- Live applied migration records: 210.
- Applied version IDs represented by active local files: 210/210.
- Active local migration files: 210.
- Pending active migrations: 0.
- Duplicate active version identifiers: 0.
- SQL recovered from Supabase metadata: 176 migrations.
- Four applied migrations have no retained SQL and remain documented as non-executable placeholders.

## Version alignment
Six reviewed migrations were applied through the Supabase migration tool. Their actual recorded versions are 20261128174220, 20261128174222, 20261128174224, 20261128174225, 20261128174227, and 20261128174228. Active local files now use these exact version prefixes. Original filename snapshots are preserved under `RECOVERY/ARCHIVED-APPLIED-MIGRATION-SNAPSHOTS/`.

## Safety
- 49 superseded or unsafe snapshots are preserved under `RECOVERY/ARCHIVED-SUPERSEDED-MIGRATIONS/`.
- The six applied migrations reconciled schema, privileges, function hardening, and idempotency.
- The monthly reset function was not executed; no report or installation data was reset.
- No prior migration history records were modified.
- This branch remains a recovery branch and must pass application smoke tests before Production publication.
