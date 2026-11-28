# Missing local migration SQL inventory — live Supabase metadata (2026-11-28)

## Current counts (read-only comparison)

- Live applied migration versions: 204
- Repository migration SQL files: 256
- Unique repository migration version IDs: 255
- Applied versions matching repository files: 200
- Applied versions without local SQL files: 4
- The 172 applied migrations that had SQL statements missing from the repository have now been restored from live metadata and committed to this branch; four applied versions have empty/missing statement arrays.
- Repository migration files not present in live applied history (pending): 56
- Duplicate version IDs in repository: 1 (the duplicate ID is also pending)

The file `supabase/baselines/production-44816361251/migration-history.csv` is an older snapshot (159 entries) and is not the current live history. Use `supabase_migrations.schema_migrations` for current counts.

## Exact historical files recovered

- Recovered and restored 172 applied migration SQL files from `supabase_migrations.schema_migrations.statements` in reviewed small batches. Their content was written directly from the live statement arrays; no SQL was executed on production.

The following four missing installation migrations were recovered from the live `statements` arrays and restored to `supabase/migrations`. Each restored file was compared against the original metadata statement and matched exactly:

- `20261110080107_evo_installation_deduplication.sql`
- `20261110080113_evo_installation_identity_key_required.sql`
- `20261110081105_add_installation_modem_code.sql`
- `20261113221008_installation_extra_fields_and_safe_edit.sql`

These are historical files already applied in production; they were restored to the branch only. No migration was applied to the live database.

## Recovery search

- Library `DATABASE-STATE.md` confirms the installation migration versions were applied by 2026-11-13; it records names/version but not SQL.
- Recovery source commit `1bc9590726d9eb1b9276a906770b5be62fe6c27a` contains 18 migration files; 17 are already present in the repository. The one missing source-snapshot migration belongs to a feature now intentionally removed and is not restored.
- Searched 14 relevant repository branches; exact SQL for the four installation migrations was not found there.
- Live Supabase migration metadata stores `statements` and `rollback`, so the remaining missing SQL can be recovered from the database in controlled batches.

## Applied migrations with no SQL body in live metadata

These four applied versions have no SQL statements stored in `supabase_migrations.schema_migrations`. Their exact bodies were not found in repository commit history, the 14 relevant branches, Library search, or prior conversation retrieval:

- `20261120213200` — `restrict_worker_price_column_reads`
- `20261120224000` — `hide_separate_installation_component_from_work_report_catalog`
- `20261120225500` — `restore_contract_installation_positions_42_43`
- `20261121000100` — `gpon_aerial_accessories_link_to_cable_contract`

Do not invent no-op SQL for these. Recover the original statements from another source or reconcile their effects into a reviewed clean baseline.

## Pending version collision

Version `20261107000200` is used by two repository files:

- `20261107000200_evo_monthly_work_reset_archive.sql`
- `20261107000200_push_report_reminders.sql`

Neither file's version is present in live migration history. These are both pending and must be assigned distinct CLI-generated versions before any migration push/replay.

## Environment limitation

- Supabase CLI, PostgreSQL server/client, and Docker are not installed in the working container; repository clone access is unavailable. No clean replay or disposable-database test was run.
- Four recovered installation files were restored as historical files using their exact live metadata content. No new migration was authored or applied.

## Safe recovery plan

1. 172 missing applied SQL files have been restored from live metadata. Four applied versions have no SQL body in metadata and remain unresolved.

1. Restore remaining applied migration SQL from live metadata in reviewed batches; redact/skip migrations for intentionally removed features as approved.
2. Review the 55 pending repository files for duplicate/overlapping schema changes; do not push them blindly.
3. Resolve the duplicate version with the supported Supabase CLI workflow.
4. Replay the complete reviewed chain in a disposable database and compare the resulting schema/security state to the production baseline.
5. Keep production migration history, schema and data untouched until the clean replay and rollback plan pass.

## Applied versions still missing local SQL

| Version | Migration name |
|---|---|
| `20261108204040` | retire_teams_and_vehicles |
| `20261109090405` | allow_admin_manage_work_positions_without_gps |
| `20261109090444` | fix_admin_work_position_catalog_rls |
| `20261109094755` | revoke_unsafe_public_table_privileges |
| `20261109094826` | separate_admin_and_worker_rls_policies |
| `20261109113932` | restore_service_role_public_grants |
| `20261109174445` | add_director_notice_worker_completion |
| `20261109211824` | evo_installations |
| `20261110161313` | evo_security_hardening_20261110 |
| `20261110223125` | atomic_installation_history_and_publish |
| `20261111134753` | evo_priority_task_exclusive_claim |
| `20261111221951` | evo_performance_foreign_key_indexes_20261111 |
| `20261112161633` | add_director_notice_claim_tracking |
| `20261113154918` | evo_priority_task_release_with_history |
| `20261113171611` | evo_professional_installation_controls |
| `20261113174831` | evo_material_management_v1 |
| `20261113174840` | lock_down_material_movement_trigger |
| `20261113190904` | removed-feature migration (redacted) |
| `20261113193735` | evo_google_drive_connection |
| `20261113203908` | add_missing_fk_indexes_reliability_20261113 |
| `20261113203956` | removed-feature migration (redacted) |
| `20261113204009` | optimize_remaining_material_rls_initplans_20261113 |
| `20261113204106` | removed-feature migration (redacted) |
| `20261113221217` | remove_remaining_daily_report_gps_coordinates |
| `20261113221609` | remove_obsolete_installation_edit_rpc_overload |
| `20261113222431` | harden_material_movement_search_path |
| `20261113224523` | verified_evonetwork_tariff_corrections |
| `20261114150251` | create_lot4_ferizaj_catalog |
| `20261114150411` | add_lot4_catalog_quantity_price |
| `20261114150801` | lot4_catalog_unique_code_per_category |
| `20261114150934` | lot4_catalog_authenticated_read |
| `20261114151418` | project_collation_positions_and_price_separation |
| `20261114151615` | restrict_lot4_catalog_to_admin |
| `20261114153646` | removed-feature migration (redacted) |
| `20261114153716` | removed-feature migration (redacted) |
| `20261114160005` | grant_authenticated_materials_access_respecting_rls |
| `20261114173142` | 20261114190000_evo_gpon_reporting_approval_finalization |
| `20261114173438` | 20261114200000_gpon_collation_offered_quantities_and_prices |
| `20261114230101` | evo_material_management_v2_prices_allocations_returns |
| `20261115121623` | add_equipment_category_to_gpon_expansion_records |
| `20261115142303` | create_evo_interventions |
| `20261115220750` | link_installation_batches_to_projects_and_track_120 |
| `20261115224347` | replace_active_catalog_with_lot4_construction_works |
| `20261116173320` | evo_director_notice_status_acceptance |
| `20261116210802` | evo_finance_ledgers_admin_only |
| `20261116220640` | atomic_intervention_report_completion |
| `20261116221239` | secure_admin_google_drive_and_archive_tables |
| `20261116221909` | replace_legacy_price_list_with_lot4_construction_professional |
| `20261116223741` | lock_official_work_position_prices_read_only |
| `20261117034237` | removed-feature migration (redacted) |
| `20261117174923` | link_priority_tasks_to_projects |
| `20261117175451` | admin_read_installation_closeout_sources |
| `20261117175527` | admin_read_priority_tasks_for_project_closeout |
| `20261117180513` | evo_security_and_fk_index_hardening |
| `20261117225648` | prevent_archiving_active_project_reports |
| `20261117230844` | auto_match_project_positions_to_contract_items |
| `20261117232443` | installation_billing_42_43 |
| `20261118122732` | secure_contract_position_trigger_and_fk_indexes_20261118 |
| `20261118174408` | fix_intervention_close_and_comment_events |
| `20261118175038` | block_worker_financial_snapshots |
| `20261118175750` | admin_only_finance_views_and_column_privileges |
| `20261118175854` | restrict_direct_finance_column_reads |
| `20261118175957` | fix_admin_finance_view_role_check |
| `20261118205327` | evo_global_default_contract |
| `20261118205702` | evo_catalog_contract_position_mapping |
| `20261118205726` | evo_auto_link_report_lines_to_contract |
| `20261118205825` | evo_normalize_contract_units_for_report_link |
| `20261118212853` | intervention_expense_reports |
| `20261118212857` | close_intervention_without_expenses |
| `20261118212859` | review_intervention_expense_reports |
| `20261118212901` | global_work_report_contract_link |
| `20261118213809` | intervention_client_contract_pricing |
| `20261118214746` | intervention_contract_mapping_pricing |
| `20261118214811` | intervention_review_backfill_missing_tariff |
| `20261118214907` | fix_intervention_billing_generated_total |
| `20261118215612` | consolidate_evo_permissive_policies |
| `20261118215631` | index_evo_contract_foreign_keys |
| `20261118221833` | worker_financial_column_privileges_20261118 |
| `20261118225346` | revoke_unused_maintain_privileges_20261118 |
| `20261118230001` | restore_worker_read_access_to_own_reports |
| `20261119085139` | grant_project_number_sequence_to_authenticated |
| `20261119085316` | restore_intervention_worker_access |
| `20261119085341` | auto_create_finance_for_new_projects |
| `20261119090829` | ensure_project_finance_creator_fallback |
| `20261119095517` | validate_intervention_report_units |
| `20261119100233` | auto_link_gpon_lines_by_exact_contract_match_v2 |
| `20261119100811` | harden_admin_views_and_trigger_rpc |
| `20261119133327` | harden_default_contract_rpc_search_path |
| `20261119133603` | restore_admin_finance_view_owner_execution |
| `20261119133747` | grant_admin_read_default_contract_setting |
| `20261119133813` | fix_default_contract_settings_admin_rls_helper |
| `20261119134016` | restore_worker_gpon_column_level_read_privileges |
| `20261119135326` | unify_aerial_flet_adss_contract_pricing |
| `20261119135410` | keep_ambiguous_adss_capacity_unpriced |
| `20261119135631` | confirm_adss_12f_aerial_contract_mapping |
| `20261119140201` | expand_gpon_contract_autolinking_for_boxes_and_indoor_cable |
| `20261119151949` | restrict_worker_work_report_item_price_visibility |
| `20261119152402` | remove_ambiguous_adss_autolink_alias |
| `20261119152541` | normalize_piece_unit_aliases_for_contract_linking |
| `20261119152958` | auto_default_report_units_and_contract_linking |
| `20261119153043` | contract_price_is_source_of_truth_for_new_report_lines |
| `20261119153416` | align_priority_intervention_reports_with_contract_pricing |
| `20261119154501` | separate_historical_kapse_flat_and_fundore_positions |
| `20261119155634` | link_unpriced_gpon_lines_to_project_qualification_positions |
| `20261119155717` | separate_qualification_catalog_from_contract_pricing |
| `20261119155754` | complete_project_position_qualification_links |
| `20261119155821` | link_all_approved_gpon_report_lines_to_qualification_catalog |
| `20261119155904` | link_remaining_project_positions_to_qualification_catalog |
| `20261119161457` | auto_persist_gpon_qualification_position_links |
| `20261119161519` | auto_persist_work_qualification_position_links |
| `20261119161532` | auto_persist_project_qualification_links |
| `20261119161704` | evo_automatic_immutable_change_audit |
| `20261119161715` | audit_no_request_header_capture |
| `20261119164433` | admin_policies_project_finance_and_payments |
| `20261119173232` | deactivate_archived_survey_qualification_position |
| `20261119182701` | add_retry_safe_push_reminder_deliveries |
| `20261119192124` | enforce_contract_mapping_for_report_approval |
| `20261119192952` | allow_active_workers_to_claim_open_interventions |
| `20261119195515` | allow_included_aerial_accessories_link_to_contract_item_32 |
| `20261119201923` | add_worker_safe_gpon_report_items_view |
| `20261119225317` | lock_down_unused_legacy_interventions_table |
| `20261119225853` | remove_hardcoded_telekom_project_default |
| `20261119230038` | revoke_public_push_delivery_table_privileges |
| `20261119230506` | prevent_physical_project_deletion |
| `20261119230558` | guard_project_closeout_against_open_work |
| `20261119230724` | restrict_gpon_report_item_access_to_safe_views |
| `20261119230745` | revoke_unused_maintenance_privileges_public_schema |
| `20261119231030` | create_worker_safe_project_and_report_views |
| `20261119233416` | protect_project_work_entry_finance |
| `20261120135048` | normalize_projects_and_relink_rahovica_reports_20261120 |
| `20261120135833` | combine_installation_positions_42_43_tariff_3950_20261120 |
| `20261120180534` | extend_audit_to_core_operational_records_20261120 |
| `20261120182013` | evo_daily_team_vehicle_planning_20261120 |
| `20261120182025` | evo_atomic_daily_team_assignment_20261120 |
| `20261120183203` | link_reports_to_daily_teams_20261120 |
| `20261120183527` | seed_default_evo_teams_20261120 |
| `20261120191143` | remove_daily_team_vehicle_planning_20261120 |
| `20261120213151` | restrict_gpon_item_worker_price_access |
| `20261120213200` | restrict_worker_price_column_reads |
| `20261120224000` | hide_separate_installation_component_from_work_report_catalog |
| `20261120225500` | restore_contract_installation_positions_42_43 |
| `20261121000100` | gpon_aerial_accessories_link_to_cable_contract |
| `20261121082027` | project_closeout_background_state |
| `20261121082038` | project_closeout_background_source_triggers |
| `20261121082207` | project_closeout_complete_source_triggers |
| `20261121120332` | enable_closeout_background_scheduler |
| `20261121120403` | schedule_evo_project_closeout_worker |
| `20261121121017` | secure_evo_closeout_cron_invocation |
| `20261121121159` | closeout_cron_private_token_only |
| `20261121121427` | fix_closeout_dirty_tracking_for_moved_rows |
| `20261121122040` | grant_admin_closeout_snapshot_read |
| `20261121122206` | project_closeout_schema_and_source_triggers_reproducible |
| `20261121164158` | restore_project_work_entries_select_for_authenticated |
| `20261121164314` | align_authenticated_table_grants_with_existing_rls_policies |
| `20261121164449` | revoke_anon_privileges_from_project_closeout_state |
| `20261121164643` | restore_least_privilege_grants_after_rls_audit |
| `20261121164706` | restore_worker_safe_gpon_report_item_columns |
| `20261121164718` | limit_worker_gpon_columns_to_safe_view_projection |
| `20261121200059` | import_and_activate_contract_from_excel |
| `20261121200151` | sync_imported_contract_catalog_mappings |
| `20261121203031` | historical_telekom_interventions_pdf_import |
| `20261121210738` | add_worker_report_items_read_view |
| `20261121210841` | harden_worker_report_items_view |
| `20261121210859` | harden_worker_report_items_view_v2 |
| `20261121211122` | grant_admin_read_catalog_contract_mappings |
| `20261121211338` | index_historical_import_contract_fks |
| `20261122183954` | use_base_contract_for_intervention_finance |
| `20261122185212` | allow_intervention_fdb_legacy_tariff_approval |
| `20261122191230` | project_closeout_historical_billing_sync |
| `20261122191616` | evo_finance_fk_indexes |
| `20261122213109` | grant_admin_closeout_read_reports |
| `20261122213834` | restore_two_line_installation_billing |
| `20261125175016` | evo_realtime_live_updates |
| `20261127190155` | archive_and_remove_test_installations_from_prod_20261127 |
| `20261127211003` | evo_installation_cycle_full_reset |
| `20261128103017` | optimize_realtime_rls_initplans |
