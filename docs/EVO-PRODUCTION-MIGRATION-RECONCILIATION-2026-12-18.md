# EVO production migration reconciliation — 2026-12-18

## Scope
Read-only comparison of the live Supabase migration history with SQL migration files currently present on the GitHub main branch. No database schema, row, role, grant, RLS policy, or worker authorization was changed by this audit.

## Live project
- Supabase project: `nuuwdhqifawprtdcghkz`
- Database engine: PostgreSQL 17
- Status at audit: ACTIVE_HEALTHY
- Live migration history rows: 269
- Migration SQL files in repository: 105

## Confirmed migration-history divergence
The live database contains migration versions that are not present as matching version-prefixed files in the current repository listing. Conversely, the repository contains migration files whose version prefixes are not present in the live migration history. This is not proof that the SQL effects are missing: some changes may have been applied under a different migration version or manually.

The newest live migration is:
- `20261218081656 / fix_installation_claim_auth_context`

The repository has:
- `20261218091500_fix_installation_claim_auth_context.sql`

The SQL body in the repository changes `public.evo_claim_installation(uuid, uuid)` to SECURITY DEFINER and pins an empty search_path. The live migration has the same name but a different version. This confirms version/name drift; it does not establish byte-for-byte equivalence of all historical migration bodies.

## Safety decision
Do not apply, replay, squash, reset, or renumber migrations against production until a full migration reconciliation is completed. Do not use a production branch reset or schema diff as a shortcut. This avoids accidentally replaying historical worker-access, RLS, pricing, payroll, or installation changes.

## Required next steps before configuration metadata DDL
1. Build a complete manifest of every live migration version/name and every repository migration filename.
2. Map name-equivalent migrations whose version prefixes differ.
3. Inspect the actual SQL bodies for all unmatched entries and determine whether their effects exist in production.
4. Reconstruct a canonical migration baseline without changing production.
5. Design the configuration registry in an isolated development database/branch and verify RLS and owner-only access there.
6. Add the production migration only after the canonical baseline is agreed and the worker-access regression suite passes.

## Access invariants retained
- Worker page allowlist remains unchanged.
- Worker and admin sign-in paths are untouched.
- No worker RLS policies or grants were changed.
- EVO CORE remains GET-only, admin-active-only, and EVO-owner-bound.
