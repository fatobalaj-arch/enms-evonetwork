# EVO CORE – remediation bundle (2026-12-21)

## Scope and invariants

This branch groups the first safe remediation set for the full EVO CORE audit. Production is not changed by this branch. The worker login, roles, permissions, page allowlists, project visibility, daily report form, and all existing worker flows are explicitly out of scope and must remain unchanged.

No production database data is deleted or rewritten by this bundle.

## Implemented in this bundle

- Monthly Supabase backup workflow now requires the GitHub Actions secret `BACKUP_ENCRYPTION_PASSPHRASE`.
- Backup archives are encrypted with GPG symmetric AES-256 before upload or email.
- GPG reads the passphrase from a protected temporary file, not a process argument.
- The encrypted archive is decrypted and its tar contents are checked before the plaintext archive is securely removed.
- Only the encrypted archive and its checksum are uploaded; email attaches the encrypted archive or links to the artifact if too large.
- A regression test is included in `npm test` to prevent accidental plaintext backup publication.

## Required repository configuration before enabling the workflow

Create a strong, unique `BACKUP_ENCRYPTION_PASSPHRASE` Actions secret in the GitHub repository. Store the recovery passphrase separately in an approved password manager / offline recovery location. Do not send it in email or commit it to the repository. The workflow intentionally fails closed until this secret exists.

## Remaining audit findings – do not auto-repair

1. Four approved work-report rows and four construction-book rows lack `contract_item_id`. Match each row to the official contract position using the original report, description, unit, quantity and approved price. Do not guess a mapping or modify approved financial values.
2. Reconcile the applied Supabase migration history with repository migration files. The live history has legacy/unmatched entries; do not re-run historical migrations or rewrite migration history until a reviewed reconciliation plan exists.
3. Supabase Auth leaked-password protection is disabled. Enable it in the Auth security settings after reviewing the user impact and supported password policy.
4. The four SECURITY DEFINER RPC warnings are not equivalent risks: installation claim and absence RPCs are intentionally callable by authenticated sessions and enforce worker/admin identity in their function bodies. Keep their role checks and regression tests; do not revoke authenticated EXECUTE without replacing the frontend RPC path.
5. Review the five foreign-key indexes and 78 unused-index notices against query plans and production traffic before changing indexes.
6. Finance snapshots and payments require business-approved source data before populating values; zero rows/values are not proof of a broken module.
7. Visually test all administrator and worker screens on mobile and desktop with real sessions. Automated static tests do not replace the director's acceptance tests.
8. Review branch/PR hygiene and repository branch protection separately. Do not delete branches or PRs based only on age.

## Acceptance gate

- CI and all repository regression tests pass.
- Backup encryption test passes and a manual workflow run succeeds after the secret is configured.
- No worker access or workflow regression.
- Financial orphan rows are mapped only from authoritative source documents.
- Supabase migration reconciliation is reviewed before any production SQL change.
- Preview deployment is verified before the single production merge/deployment.


## Verified production data findings (read-only, 2026-12-21)

### Approved report rows without an official contract item link

The four rows below are approved report entries in project `Instalimet`. Their historical quantities and unit prices are retained. The active contract catalog contains no matching SC/UPC–SC/APC position, so these rows must not be attached to a different contract item by approximate text matching.

| Work-report item ID | Date | Position | Quantity | Unit price |
|---|---|---|---:|---:|
| `18db349a-5f3d-41eb-b616-510473f6ea3c` | 2026-11-11 | SC/UPC - SC/APC, 50m | 1 | €3.73 |
| `cbb13cf3-9bc3-49d2-b885-22b8a2d3de9a` | 2026-11-10 | SC/UPC - SC/APC, 125m | 1 | €7.93 |
| `5c244902-e012-44fa-a52a-92631243236c` | 2026-11-10 | SC/UPC - SC/APC, 100m | 1 | €6.56 |
| `af5fe35c-2d32-4d82-bbe1-622d26f269f6` | 2026-11-10 | SC/UPC - SC/APC, 50m | 2 | €3.73 |

The four construction-book entries point to these exact report item IDs through `source_item_id`. This confirms they are the matching derived entries, not four unrelated lines. Keep all eight rows unchanged until the director confirms whether these accessories belong in a contract amendment, a separate approved tariff, or a non-billable material category.

### Applied migration reconciliation snapshot

Read-only comparison of Supabase's migration history and the current `main` repository:

- Live migration history rows: **272**.
- Migration SQL files in the repository: **108** (107 unique numeric prefixes).
- Live migration names matched to a repository filename: **74**.
- Of those name matches, **38** use a different version prefix between the live history and repository filename.
- Live history names without an exact filename match: **198**.
- Repository migration filenames without an exact live name match: **34**.
- Repository version prefixes not present in live history: **72**.

This is migration-history drift, not proof that 236 migrations are missing from the database. Many live migrations appear to have been applied through manual or differently timestamped deployments. Do not replay, delete, rename, squash, or mark migrations as applied automatically. Build a reviewed mapping of live version + live name + repository filename + file-content provenance, then establish a new clean baseline only through a controlled release procedure.

### Production integrity checks confirmed

- 69 public tables were reported with RLS enabled.
- Four active projects are linked to the active contract.
- No active installation has an available/claimed status contradiction, missing publication date, or duplicate active identity key in the checks performed.
- The GPON report rows checked have contract links and approved quantity/price values.
- No duplicate posted billing source lines were found.
- Project finance snapshot rows currently contain zero amounts; do not infer the approved contract amount from the snapshot until authoritative finance inputs are reconciled.

### Limits of this verification

These checks are database snapshots, not live browser acceptance tests. The administrator and worker screens still require the director's end-to-end tests using real accounts, including login, project visibility, report submission, installations, interventions, payroll, and mobile navigation.


### Verified missing foreign-key indexes

A read-only catalog comparison identified five foreign-key columns without supporting indexes:

- `evo_admin_config.updated_by`
- `evo_admin_config_history.changed_by`
- `evo_worker_absence_monthly_closeouts.closed_by`
- `evo_worker_absences.created_by`
- `evo_worker_absences.voided_by`

The four affected tables are very small (16–32 kB in the observed snapshot). A separate additive migration `20261221000100_evo_missing_fk_supporting_indexes.sql` is included in this bundle, with partial indexes for nullable actor columns. It changes no rows and no authorization rules. It must be applied only after the branch is integrated and the migration history is reconciled sufficiently to avoid replaying the older pending migration files. Do not run a blanket `supabase db push` against the current drifted history.


### Worker GPS / browser geolocation – intentionally disabled

The current application and its regression suite explicitly preserve the disabled GPS/browser-geolocation state. The live schema contains no worker location-consent or location-history tables, and the Vercel `Permissions-Policy` header sets `geolocation=()`.

This is treated as an intentional invariant, not a defect. No GPS capture, location permissions, or worker-facing location flow has been reintroduced. Keep geolocation disabled unless the director explicitly changes this requirement.

## Production migration baseline reconstructed from the live ledger

The active migration folder has been rebuilt from the exact SQL statements stored in the live Supabase supabase_migrations.schema_migrations ledger:

- **272** canonical files match the live production versions and names.
- Four ledger rows with no stored SQL statements are represented as empty no-op migration files.
- The reviewed pending migrations are `20261221000100_evo_missing_fk_supporting_indexes.sql` and `20261221000200_evo_intervention_expense_contract_snapshot_guard.sql`.
- The previous **108** repository migration files were moved byte-for-byte to `supabase/migration_archive/2026-12-21/`; no legacy SQL was deleted.
- `supabase/migrations/PRODUCTION_BASELINE_MANIFEST.json` records the live version/name/checksum for every canonical migration.
- `scripts/check-migration-baseline.cjs` verifies the active folder contains exactly the 272 live migrations plus the two explicitly allowlisted pending migrations and that every applied file matches its manifest checksum.

This is a source-of-truth reconciliation, not a replay of historical SQL. The old files remain archived for review. After merge, a controlled migration-list check should confirm the baseline is recognized as applied and that only the two explicitly reviewed migrations are pending before applying either one. Do not use any migration push if the CLI reports additional pending files or version drift.


## Intervention expense contract snapshot guard — 2026-12-21

A read-only source audit found that the intervention expense submission stores `contract_id` and per-line contract item snapshots, but the approval RPC previously resolved mappings and billing entries from the project's current contract. If a project contract changed between submission and approval, the historical report could be reviewed against a different contract.

The follow-up branch adds an additive migration that:
- Uses only `evo_intervention_expense_reports.contract_id` captured at submission.
- Uses saved `contract_item_id`, item-code, description and unit-price snapshots for billing.
- Resolves a legacy line without a saved contract-item ID only when one exact mapping exists within the report's saved contract.
- Sends reports without a saved contract, or with ambiguous/mismatched lines, to `review_required`; it never substitutes the current project contract.
- Preserves idempotent billing by source report line.
- Restores the server-side rule that the optional expense report must be submitted by the claiming worker before the intervention is closed.

The migration is pending and has **not** been applied to Supabase Production. Existing approved reports, prices, contract assignments and worker access are unchanged. The migration-baseline allowlist and regression checks are updated to include this second pending migration.


### Intervention expense form reachability — follow-up finding

The worker expense-form renderer existed, and the submit handler/API/RPC were implemented, but the renderer had no call site in the intervention detail view. The worker therefore could not reach the optional expense-report workflow from the UI. The follow-up branch now renders the form only inside the active intervention detail for the worker who currently owns the claim. The existing server-side claim ownership, active-task and idempotency checks remain authoritative. A regression guard verifies the renderer call site and backend ownership checks.
