# Missing local migration SQL inventory — live Supabase metadata (2026-11-28)

## Current counts (read-only comparison)

- Live applied migration versions: 204
- Repository migration SQL files: 264
- Unique repository migration version IDs: 264
- Applied versions with local migration files: 204
- Applied versions still missing local migration files: 0
- All 172 applied versions whose SQL statements were available in Supabase metadata have been restored to local migration files on this branch.
- Four applied versions have no original statement arrays; explicit no-op reconciliation files now occupy those versions, with their final effects handled by later migrations.
- Pending migration files: 60 across 60 unique version IDs.
- Duplicate pending version: resolved; no duplicate version IDs remain.

The file `supabase/baselines/production-44816361251/migration-history.csv` is an older 159-entry snapshot, not the live history. Use `supabase_migrations.schema_migrations` for current counts.

## Recovery completed on this branch

The 172 missing applied migration SQL bodies available in `supabase_migrations.schema_migrations.statements` were restored to `supabase/migrations` in reviewed batches, using the statement arrays as source. No SQL was executed against production.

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

The original SQL remains unrecovered. Four clearly labeled `select 1;` reconciliation placeholders were added at the applied versions; they are not represented as original SQL. Their final behavior is covered by later migrations/corrections:

- Price privacy: `20261128190000_revoke_work_report_item_price_reads.sql`.
- Hide separate installation catalog rows: `20261128191000_deactivate_separate_installation_catalog_entries.sql`.
- Final two-line installation billing is re-established by the existing `20261122203000_restore_two_line_installation_billing.sql`.
- Rahovica aerial accessory link: `20261128192000_link_rahovica_aerial_accessories_to_cable_contract.sql`.

These reconciliation placeholders still require a clean replay in a disposable database before release.

## Duplicate pending version resolved

Both files were pending and neither version was applied in live history. The reminder migration was renamed with its content preserved:

- `20261107000200_evo_monthly_work_reset_archive.sql`
- `20261107000201_push_report_reminders.sql`

The unique version `20261107000201` was assigned manually because Supabase CLI is unavailable in the runtime; verify with `supabase migration list` once CLI access is restored.

## Current live issues found while reconciling

- `work_report_items` currently grants authenticated column-level SELECT on `unit_price` and `contract_item_id`. The new corrective migration revokes those columns while retaining safe report fields. It is staged only; live permissions remain unchanged until release.
- Rahovica has four active aerial accessory project positions (FUNDORE, KAPSE FLAT, PAJISJE ANKORUESE ADSS, PAJISJE ANKORUESE PËR FLET) without contract-item links. Their report quantities have no separate price. The staged migration links them to contract position 32.0 and keeps per-piece price snapshots NULL.
- Standalone installation work positions `7` and `LOT4-43` are inactive in live data; a staged migration preserves that state on a clean replay.
- Live contract positions 42.0 and 43.0 are separate at €21.00 and €18.90 per consumer; the later applied billing migration restores separate contract-native lines.

## Validation limitations and safe next steps

- Supabase CLI, PostgreSQL client/server and Docker are unavailable in the working runtime. No clean migration replay or disposable-database test has been run.
- Review the 60 pending version IDs/files for overlap and applicability; do not push them blindly.
- Review the four no-op reconciliation placeholders and confirm their later corrective migrations produce the same final state in a clean replay.
- Replay the complete reviewed chain in a disposable database and compare schema/security state with the production baseline.
- Keep production migration history, schema and data untouched until replay, concurrency tests and rollback plan pass.

