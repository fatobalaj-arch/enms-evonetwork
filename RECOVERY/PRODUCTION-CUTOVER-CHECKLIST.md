# EVO Production cutover checklist

Updated: 2026-11-28

## Current state
- Recovery branch: `recovery/migrations-2026-11-28`.
- Applied Supabase migration records: 204.
- Active local migration files: 210; all versions unique.
- Pending active migrations: 6, reviewed in `PENDING-MIGRATIONS-AUDIT-2026-11-28.md`.
- 49 superseded/unsafe SQL snapshots are preserved under `RECOVERY/ARCHIVED-SUPERSEDED-MIGRATIONS/`.
- No production migration was applied during recovery.
- Installation-cycle reset was not called; the live installation data remains intact.
- Vercel recovery preview build for commit `0ffa3c24823f75c20273f76b93dc93501974f636` reached `READY`. The following commit updated documentation only.
- Build succeeded; Vercel warned that package.json selects Node 22.x while project settings specify 26.x. Node 22.x was used.
- The latest production deployment is `READY` on commit `cbc956ec8395ae6de0346559ac0c88acd1a99eef`; GitHub `main` is at `851264e4cb2a36bbe3037e5b26169cbddb7b13aa` and has a READY preview.

## Required before publication
- [ ] Merge the recovery branch into `main` only after reviewing the final diff.
- [ ] Confirm active migration inventory remains 210 files / 210 unique versions.
- [ ] Apply the six reviewed pending migrations in a controlled run; do not execute the archived snapshots.
- [ ] Verify Supabase migration history reaches 210 applied versions with no duplicate version IDs.
- [ ] Verify the monthly archive/reset RPC is callable by an authenticated active admin and rejected for workers; do not run the reset itself.
- [ ] Verify admin can read the Lot4 catalog and worker accounts cannot.
- [ ] Smoke-test admin and worker login, daily report save/retry, offline queue sync, intervention claim/release/close, expense report approval, contract price visibility, installation import/deduplication/claim/history, and project closeout.
- [ ] Verify billing remains two-line for installation positions 42.0 and 43.0; no combined 39.50 EUR line is posted.
- [ ] Review remaining Supabase security/performance advisor findings, including compromised-password protection.
- [ ] Promote the verified Vercel deployment to Production and confirm `READY`.
- [ ] Post-deploy verify critical flows and confirm no new error-level runtime logs.

## Release safety
Do not publish if any smoke test fails, if the six migration effects differ from the audit, or if billing, role access, or installation history changes unexpectedly. The production merge/deployment is intentionally deferred until these checks pass.
