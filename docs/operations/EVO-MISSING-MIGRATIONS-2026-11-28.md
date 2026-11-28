# Missing local migration SQL inventory — live Supabase metadata (2026-11-28)

## Current counts (read-only comparison)

- Live applied migration versions: 204
- Repository migration SQL files: 256
- Unique repository migration version IDs: 255
- Applied versions with local SQL files: 200
- Applied versions still missing local SQL: 4
- All 172 applied versions that had SQL statements available in Supabase metadata have been restored to local migration files on this branch.
- The remaining 4 applied versions have empty/missing statement arrays in Supabase metadata.
- Pending migration version IDs: 55 across 56 files (one version ID is duplicated).
- Duplicate pending version: `20261107000200`.

The file `supabase/baselines/production-44816361251/migration-history.csv` is an older 159-entry snapshot, not the live history. Use `supabase_migrations.schema_migrations` for current counts.

## Recovery completed on this branch

The 172 missing applied migration SQL bodies available in `supabase_migrations.schema_migrations.statements` were restored to `supabase/migrations` in reviewed batches. The statement arrays were reconstructed as migration SQL files with statement separators; no SQL was executed against production.

The following four installation migrations were recovered earlier and compared byte-for-byte with their original metadata statements:

- `20261110080107_evo_installation_deduplication.sql`
- `20261110080113_evo_installation_identity_key_required.sql`
- `20261110081105_add_installation_modem_code.sql`
- `20261113221008_installation_extra_fields_and_safe_edit.sql`

All changes are branch-only. Production migration history, schema and data were not changed.

## Four applied versions with no SQL body

These versions are present in live applied history, but `statements` is empty in Supabase metadata. Exact SQL was not found in repository history, relevant branches, Library search or prior conversation retrieval:

- `20261120213200` — `restrict_worker_price_column_reads`
- `20261120224000` — `hide_separate_installation_component_from_work_report_catalog`
- `20261120225500` — `restore_contract_installation_positions_42_43`
- `20261121000100` — `gpon_aerial_accessories_link_to_cable_contract`

Do not invent no-op SQL or guess their effects. Recover the original statements from another authoritative source or reconcile their effects into a reviewed clean baseline.

## Pending version collision

Version `20261107000200` is used by two pending files:

- `20261107000200_evo_monthly_work_reset_archive.sql`
- `20261107000200_push_report_reminders.sql`

Neither version is in live applied history. Assign distinct CLI-generated versions using the supported Supabase workflow before any push/replay.

## Validation limitations and safe next steps

- Supabase CLI, PostgreSQL client/server and Docker are unavailable in the working runtime. No clean migration replay or disposable-database test has been run.
- Review the 55 pending version IDs / 56 files for overlap and applicability; do not push them blindly.
- Resolve the duplicate pending version.
- Recover the four no-SQL migration bodies or build a reviewed baseline that explicitly reconciles their live effects.
- Replay the complete reviewed chain in a disposable database and compare schema/security state with the production baseline.
- Keep production migration history, schema and data untouched until replay, concurrency tests and rollback plan pass.

