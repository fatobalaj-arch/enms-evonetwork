# Archived pending migration snapshots — 2026-11-28

These SQL files were removed from `supabase/migrations/` because their operations are superseded by migrations already recorded as applied in the live Supabase migration history, are no-ops against the current schema, or are unsafe/stale against the current schema. Their exact contents are preserved here for audit and recovery. Supabase CLI does not execute files outside `supabase/migrations/`.

## Why archived
- Older versions of installation, priority-task, GPS/GIS removal, material, GPON, intervention-finance, contract-linking, closeout, realtime, and installation-reset migrations were superseded by later applied versions listed in `supabase_migrations.schema_migrations`.
- `20261107000100_admin_only_work_position_prices.sql` would add admin write policies to official work-position prices; current policy is admin read-only, so this stale migration must not be pushed.
- `20261113190000_evo_google_drive_connection.sql` would recreate the removed integration tables.
- `20261114214000_remove_unused_project_position_price_column_and_tighten_gpon_events.sql` is superseded; `project_positions.unit_price` is already absent.
- `20261114215000_seed_rahovica_gpon_position_catalog.sql` is a no-op against the current project catalog (0 missing name/unit rows).
- `20261114223000_normalize_rahovica_gpon_anchor_positions.sql` is unsafe/stale: its hard-coded position UUIDs are absent from `public.project_positions`, and its case-sensitive Fundore duplicate guard could add duplicate rows. Do not apply as written.
- `20261120124000_combine_installation_positions_42_43_tariff_3950.sql` is superseded by the applied combined-tariff correction and later applied restoration of two-line billing. Live billing currently has posted 42.0 and 43.0 rows; combined rows are void.

## Retained pending migrations
The remaining pending SQL in `supabase/migrations/` is limited to a small set of idempotent schema/privilege reconciliations and will still be reviewed before any `db push`. No migration was applied to production during this cleanup.
