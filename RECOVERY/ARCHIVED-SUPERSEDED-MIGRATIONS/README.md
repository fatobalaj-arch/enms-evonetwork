# Archived migration snapshots — 2026-11-28

49 superseded or unsafe migration snapshots are preserved here verbatim, outside the active Supabase migrations directory. Supabase CLI does not execute files in this recovery archive.

## Why archived
- Older installation, priority-task, GPS/GIS removal, material, GPON, intervention-finance, contract-linking, closeout, realtime, and installation-reset migrations were superseded by versions already applied in the live migration history.
- `20261107000100_admin_only_work_position_prices.sql` would add admin write policies to official prices; the current policy is admin read-only.
- `20261113190000_evo_google_drive_connection.sql` would recreate removed integration tables.
- `20261114214000_remove_unused_project_position_price_column_and_tighten_gpon_events.sql` is superseded; `project_positions.unit_price` is absent.
- `20261114215000_seed_rahovica_gpon_position_catalog.sql` is a no-op against the current catalog.
- `20261114223000_normalize_rahovica_gpon_anchor_positions.sql` is unsafe: hard-coded position IDs are absent and its case-sensitive Fundore duplicate guard could create duplicates.
- `20261120124000_combine_installation_positions_42_43_tariff_3950.sql` is superseded; live billing uses separate 42.0 and 43.0 rows, and combined rows are void.

The six migrations applied on 2026-11-28 have their original filename snapshots separately preserved in `RECOVERY/ARCHIVED-APPLIED-MIGRATION-SNAPSHOTS/`.
