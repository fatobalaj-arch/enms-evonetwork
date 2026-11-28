# EVO Production cutover checklist

Updated: 2026-11-28

## Current state
- Recovery branch: `recovery/migrations-2026-11-28`.
- Supabase applied migration records: 210.
- Active local migration files: 210; all version IDs unique and aligned.
- Pending active migrations: 0.
- 49 superseded/unsafe snapshots are preserved in the recovery archive.
- Six reviewed migrations applied; no report or installation reset was executed.
- Recovery preview build previously reached READY; the latest commit after that build only reconciles migration filenames and audit documentation, so a fresh preview is required.
- Build warning previously noted: package.json selects Node 22.x while project settings specify 26.x; Node 22.x was used.

## Required before publication
- [ ] Review final recovery branch diff against main.
- [x] Confirm 210 active migration files / 210 unique versions.
- [x] Confirm 210 live migration records and zero pending versions.
- [x] Verify reset function active-admin guard, RLS, grants, claim function search_path, and offline idempotency index.
- [ ] Fresh preview deployment for the latest branch commit reaches READY.
- [ ] Verify monthly archive/reset through a non-destructive admin preview; do not execute reset during testing.
- [ ] Smoke-test admin and worker login, report save/retry, offline queue sync, intervention claim/release/close, expense approval, contract price visibility, installation import/deduplication/claim/history, and project closeout.
- [ ] Verify billing remains two-line for positions 42.0 and 43.0; no combined 39.50 EUR line is posted.
- [ ] Review remaining Supabase security/performance advisor findings.
- [ ] Merge verified recovery branch into main and promote the verified Vercel deployment to Production.
- [ ] Post-deploy verify critical flows and check for new error-level runtime logs.

Do not publish if any smoke test fails or if billing, role access, or installation history changes unexpectedly.
