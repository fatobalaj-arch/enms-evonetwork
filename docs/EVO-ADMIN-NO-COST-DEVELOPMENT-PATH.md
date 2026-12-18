# EVO Admin Configuration — No-cost development path

Date: 2026-12-18

## Decision

Do not create a Supabase development branch. The organization/cost confirmation is not required for source-code work, static validation, or isolated contract tests.

## Safe work that can proceed without a database branch

1. Develop the configuration registry, validation rules, admin-only API contract, audit-log contract, and UI on the Git feature branch.
2. Test the API using an in-memory Supabase-compatible adapter and fixtures. Tests must assert that only an active admin owner can read/write configuration.
3. Keep worker routes, login, profile roles, RLS, project visibility, and all worker-facing queries unchanged.
4. Test the worker access allowlist and existing application regression suite on every commit.
5. Use Vercel preview only for UI smoke tests with database-changing controls disabled. Never point preview writes at production.

## What cannot be honestly simulated

A mock database cannot prove production Postgres grants, RLS behavior, migration ordering, or restore behavior. There is currently no Storage bucket in the live project that can serve as a no-schema configuration store. Reusing worker guidelines, contract settings, or other operational tables for arbitrary configuration would mix unrelated data and is rejected.

## Production activation gate

Before enabling persistent configuration in production:
- Reconcile live migration history with repository migration files.
- Review the new additive migration and its rollback plan.
- Verify RLS is enabled and only the active EVO owner can manage configuration.
- Run the migration once, then verify schema, RLS, admin access, and worker denial.
- Keep the configuration editor feature-flagged until those checks pass.

No production DDL or data changes are authorized by this development path.
