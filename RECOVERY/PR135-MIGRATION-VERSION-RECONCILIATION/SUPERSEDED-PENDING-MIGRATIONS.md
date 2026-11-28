# PR #135 — superseded pending migration archive

Date: 2026-11-28

These files were removed from the active `supabase/migrations` directory and preserved byte-for-byte as `archived-superseded-pending-*` snapshots. This is a repository-only change; no SQL was executed against Supabase by this archive operation.

## Archived as superseded or redundant

| Original pending migration | Evidence / reason |
|---|---|
| `20261107000100_admin_only_work_position_prices.sql` | Legacy `work_position_prices` is explicitly unused by the EVO app; active prices come from the contract catalog. |
| `20261109000300_restore_service_role_public_grants.sql` | Same service-role grant restoration is already applied as `20261109113932_restore_service_role_public_grants`. |
| `202611130001_evo_material_management.sql` | Material management v1/v2 are applied (`20261113174831`, `20261114230101`); current movement function is hardened. |
| `20261113170000_evo_priority_task_release_with_history.sql` | Normalized SQL matches applied `20261113154918_evo_priority_task_release_with_history`; later task-event work remains staged separately. |
| `20261113180000_evo_professional_installation_controls.sql` | Normalized SQL matches applied `20261113171611`; later safe-edit migration is applied and the live admin edit RPC has the current 14-argument signature. |
| `20261113190000_evo_google_drive_connection.sql` | Connection table creation is applied as `20261113193735` and later removed by `20261117034237`; table is absent. |
| `20261113220000_remove_remaining_daily_report_gps_coordinates.sql` | Same daily-report location table removal is applied as `20261113221217`; table is absent. |
| `20261113223000_harden_material_movement_search_path.sql` | Search-path hardening is applied as `20261113222431`; live trigger function has an empty search path. |
| `20261114190000_evo_gpon_reporting_approval_finalization.sql` | Base GPON reporting/finalization schema is applied as `20261114173142`, followed by later access/view hardening. |
| `20261114193000_grant_project_work_entries_authenticated.sql` | Authenticated table privileges are already present and reconciled by later grant/RLS migrations; current policies enforce worker/admin ownership. |
| `20261114203000_grant_project_position_prices_authenticated.sql` | Privileges are already present; the live table has an admin-only RLS policy. |
| `20261114213000_gpon_indexes_and_project_rls_performance.sql` | All nine indexes from this file exist in live PostgreSQL; current project/work-entry policies are the later hardened policies. |
| `20261114214000_remove_unused_project_position_price_column_and_tighten_gpon_events.sql` | `project_positions.unit_price` is already absent; GPON event policies are present in the current hardened state. |
| `20261114215000_seed_rahovica_gpon_position_catalog.sql` | Read-only check found 20/20 source positions already in the Rahovica catalog, 0 missing and 0 duplicate name/unit pairs. |
| `20261117000100_remove_gis_google_drive_integration.sql` | Removal is applied as `20261117034237`; both Google Drive tables are absent. |
| `20261118203000_evo_global_default_contract.sql` | Superseded by `20261118205327` and `20261122192845`; the old version could update existing projects. Live default-contract behavior is future-project-only. |
| `20261118210000_evo_catalog_contract_position_mapping.sql` | Mapping table/trigger and later contract-link/unit migrations are applied. Live default contract has 67 contract items and 67 mappings; 121 material catalog rows are intentionally not contract-mapped. |
| `20261118230000_intervention_contract_mapping_pricing.sql` | Superseded by applied `20261118214746` and later contract-pricing/approval migrations; live submit/review RPCs exist and use contract mapping. |
| `20261119173500_deactivate_archived_survey_qualification_position.sql` | Same deactivation is applied as `20261119173232`. |
| `20261120010000_protect_project_work_entry_finance.sql` | Finance protection is applied as `20261119233416`; live protection trigger exists. |
| `20261120123800_normalize_projects_and_relink_rahovica_reports.sql` | Normalization/relink is applied as `20261120135048`; live report grouping has Rahovica entries. |
| `20261120124000_combine_installation_positions_42_43_tariff_3950.sql` | Superseded by `20261120135833`, retired by `20261122200056`, and restored as separate positions by `20261122213834`. Live billing resolves 42.0 and 43.0 separately and has no €39.50 composite. |
| `20261122203000_restore_two_line_installation_billing.sql` | Final two-line billing migration is already applied as `20261122213834`. |
| `20261122214500_grant_admin_closeout_report_reads.sql` | Admin closeout read access is applied as `20261122213109`; applying this old broad grant would undo the later `20261128175949` worker price/contract-link privacy correction. |
| `20261127230000_evo_installation_cycle_full_reset.sql` | The legacy reset function is applied as `20261127211003`; the staged atomic safety migration replaces the two-argument RPC with the guarded three-argument version. |
| `20261128191000_deactivate_separate_installation_catalog_entries.sql` | The separate installation catalog entries are already inactive from `20261120224000`; live codes 7 and LOT4-43 are inactive. |

## Archived for explicit review, not release

- `20261109000200_remove_evo_ai_and_gps.sql` — this older migration also rewrites broad project/report RLS policies and drops GPS consent/location tables plus `evo_has_gps_consent()`. Those GPS tables are currently absent, but this file conflicts with the earlier requested worker location-consent/schedule behavior. It is preserved outside the active migrations so it cannot unexpectedly remove/rewrite functionality during release. If GPS is to be removed entirely, implement a fresh, reviewed migration against the current schema rather than replaying this old policy bundle.

## Remaining active release migrations

After this archive, the five active pending migrations are:

- `20261111000100_evo_priority_task_exclusive_claim.sql` — replay-safe base bootstrap + hardened atomic claim.
- `20261114223000_normalize_rahovica_gpon_anchor_positions.sql` — corrected dynamic catalog lookup and case-insensitive Fundore idempotency.
- `20261128180000_evo_installation_reset_atomic_safety.sql` — guarded 3-argument reset RPC.
- `20261128183000_evo_priority_task_claim_completion_event_log.sql` — atomic claim/completion event history.
- `20261128192000_link_rahovica_aerial_accessories_to_cable_contract.sql` — link the four accessory positions to cable contract 32.0 without separate prices.

These five still require disposable-database validation and coordinated release. No production merge, reset, or destructive SQL was performed.
