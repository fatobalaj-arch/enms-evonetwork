# EVO production migration reconciliation — 2026-12-18

## Scope
Read-only comparison of the live Supabase migration history with SQL migration files in the repository, plus targeted verification of the installation-claim function and relevant RLS policies. No production schema, data, role, grant, RLS policy, or worker authorization was changed.

## Live project
- Supabase project: `nuuwdhqifawprtdcghkz`
- Database engine: PostgreSQL 17
- Status at audit: ACTIVE_HEALTHY
- Live migration history rows: 269
- Repository migration SQL files: 105

## Manifest comparison
A direct comparison of live version/name pairs against repository filename prefixes produced:
- Exact version matches: 35
- Live entries with a same-name repository file but a different version prefix: 38
- Live entries with neither an exact version nor a same-name repository file: 196
- Repository files with neither a live version nor a same-name live entry: 32

A row-by-row manifest is stored at `docs/EVO-MIGRATION-MANIFEST-RECONCILIATION-2026-12-18.csv` (269 live rows plus 32 repository-only rows). These are history-manifest differences, not proof that 196 SQL effects are missing or that 32 repository SQL files were never applied. Some live changes may have been applied manually, imported under renamed migration labels, or recorded under a different timestamp. The 196 unmatched live entries still require body/effect-level reconciliation before a canonical baseline can be declared.

## Corrected installation-claim migration mapping
Live history:
- `20261218081656 / fix_installation_claim_auth_context`

Repository file previously:
- `20261218091500_fix_installation_claim_auth_context.sql`

The live function was inspected directly. It is SECURITY DEFINER, has an empty search_path, verifies `auth.uid()` equals the supplied worker ID, requires an active worker profile, claims only an available published installation, and writes the installation event. Its live definition matches the intended effect of the repository migration.

The feature branch now aligns the migration filename with the already-applied live version:
- `supabase/migrations/20261218081656_fix_installation_claim_auth_context.sql`

The incorrectly timestamped duplicate file was removed from the feature branch. No SQL was replayed against production.

## Existing configuration storage and RLS
The live database already contains `public.evo_contract_settings`, but this is specifically the singleton default-contract setting; it is not a general EVO no-code configuration registry.

Verified live policies:
- `evo_contract_settings`: authenticated admin-only management via `private.is_admin()`, with both USING and WITH CHECK.
- `evo_change_audit`: authenticated admin-only read via `private.is_admin()`.
- `profiles`: users can read their own profile; admin access is separately checked; profile updates require admin.

RLS inventory:
- 68 public base tables checked.
- 68 have RLS enabled.
- 0 have RLS disabled.

This is an inventory check, not a proof that every individual policy is correct. No worker policies or grants were changed.

## Safety decision
Do not apply, replay, squash, reset, or renumber historical migrations against production. Do not create the general configuration table until the migration baseline and unmatched migration effects are reconciled in an isolated development database. This avoids accidentally replaying worker-access, RLS, pricing, payroll, or installation changes.

## Remaining work before production configuration persistence
1. Reconcile the 196 live migration entries without a same-name repository file, including effect-level inspection.
2. Reconcile the 32 repository-only entries and determine whether they are unapplied, superseded, or recorded under alternate live labels.
3. Build and verify a canonical baseline without changing production.
4. Design a separate configuration registry with owner-only server authorization, strict allowlisted keys, optimistic revision checks, and immutable change history.
5. Test that configuration writes cannot alter profiles, worker roles, authentication, RLS, operational reports, installations, payroll, or finance.
6. Only then prepare and review an additive production migration.

## Access invariants retained
- Worker page allowlist remains unchanged.
- Worker and admin sign-in paths are untouched.
- No worker RLS policies or grants were changed.
- EVO CORE remains GET-only, active-admin-only, and EVO-owner-bound.
- No production DDL or data writes were performed during this reconciliation.

## Supabase advisor findings — 2026-12-18
A fresh read-only advisor scan returned:
- One SECURITY warning: `public.evo_claim_installation(uuid, uuid)` is executable by `authenticated` while SECURITY DEFINER. The live definition was inspected: it pins an empty search_path, requires `auth.uid() = p_worker_id`, requires an active worker profile, claims only an available published installation, and writes an event. This is an intentional worker-facing atomic claim path; changing it to SECURITY INVOKER without a tested privilege design could break worker claiming. It was not changed.
- One Auth warning: leaked-password protection is disabled. No Auth setting was changed during this audit.
- 79 unused-index informational findings were reported. No indexes were dropped; usage may be incomplete for infrequent workflows and removal requires query-plan and constraint review.

The advisor findings are tracked as review items, not automatic remediation instructions. Worker login and installation-claim behavior remain unchanged.

## Latest application quality gate
Commit `a71e3f173c5bc496c97547babc26082764c46fa1` completed the EVO quality gate successfully. All job steps passed, including JSON configuration validation, JavaScript syntax, EVO CORE audit, application/intelligence/regression tests, stability tests, owner/secret guards, closeout Edge Function validation, whitespace check, and CORE report upload.

The configuration registry remains a reviewed SQL draft only. Its RPC uses SECURITY INVOKER and is granted to `service_role` only. It has not been applied or tested against an isolated database, so production persistence and the no-code admin UI are not yet complete.
