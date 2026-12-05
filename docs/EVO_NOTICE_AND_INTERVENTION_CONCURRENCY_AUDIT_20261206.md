# EVO concurrency audit: director notices and interventions

Date: 2026-12-06  
Scope: read-only review of the cleanup branch and the preserved Production schema baseline.  
Safety: this document is an audit/specification only. It does not change the database, live records, API behavior, or Production deployment.

## 1. Director notices: claim flow is not atomic

Reviewed: `api/director-notices.js`.

The current `claim` action:
1. Reads the worker's assignment row.
2. Reads the published notice and current `claimed_by`.
3. Conditionally updates the notice where `claimed_by IS NULL`.
4. Separately updates the worker assignment to `accepted`.
5. If step 4 fails, attempts a compensating update that clears `claimed_by`.

The conditional update in step 3 is a useful compare-and-set and prevents two different workers from both winning the initial claim. However, the overall workflow spans multiple PostgREST requests and is not one database transaction. The compensating release in step 5 is another independent request. Concurrent/retried requests and partial failures can therefore leave the notice owner and assignment status out of sync; the rollback must not be treated as transactionally safe.

The `complete` action checks the caller's assignment row and its `accepted` status, then conditionally changes that row to `completed`. It does not also verify the parent notice's current `claimed_by` equals the authenticated worker. That ownership invariant should be checked in the same transaction as completion.

### Required target design

Introduce narrowly scoped PostgreSQL RPCs only after an isolated Supabase test project exists:
- `evo_claim_director_notice(p_notice_id uuid, p_worker_id uuid)`
- `evo_complete_director_notice(p_notice_id uuid, p_worker_id uuid)`

Each RPC must:
- Lock the notice row with `SELECT ... FOR UPDATE`.
- Validate that the notice exists and is published.
- Validate the supplied worker is active and has role `worker`.
- Validate that the worker has an assignment row for the notice.
- For claim: permit an unclaimed notice, or an idempotent repeat by the same worker; reject a different owner. Update both `claimed_by/claimed_at` and the assignment status to `accepted` in one transaction.
- For completion: require `claimed_by = p_worker_id` and assignment status `accepted`; update assignment status and completion timestamps in one transaction. Treat an already completed assignment by the same owner as idempotent success.
- Return stable result codes (e.g. `claimed`, `already_claimed_by_you`, `claimed_by_other`, `not_assigned`, `not_published`, `not_owner`, `already_completed`).
- Avoid compensating deletes/updates from the API. A transaction rollback must undo all state changes.
- Restrict EXECUTE grants to the server-side role actually used by the API; do not expose service credentials to the browser.

The API should derive `p_worker_id` only from the verified Supabase Auth user, never from request-body input.

## 2. Priority interventions: stronger claim foundation, remaining multi-step paths

Reviewed: `api/priority-tasks.js` and the Production schema baseline.

Positive finding:
- Claiming a priority task uses `claim_evo_priority_task`, a PostgreSQL function that performs the conditional task claim and creates/updates the worker status row in one database transaction. This is materially stronger than the director-notice claim sequence.

Remaining risks to test and address:
- Creating a priority task inserts the task and worker assignment rows in separate API requests. If assignment insertion fails, the API attempts to delete the newly created task. This is a compensating action, not an atomic transaction; it can fail independently.
- The legacy `update_status` path updates the worker status row and then separately marks the parent task inactive when completing. A failure between those writes can produce a completed worker status with an active task. The dedicated financial close path uses `evo_complete_intervention_report`; keep that transactional path authoritative and test that legacy completion cannot bypass it.
- `assign_project` uses a conditional update and is appropriately resistant to overwriting an already assigned project, but it still needs role/ownership and concurrency tests.
- Push notifications are external side effects. They must remain after the durable database transaction and must never determine whether the underlying task/report is considered saved.

## 3. Required isolated test matrix

Do not run destructive or mutating tests against Production or the separate `ENMS PRO` project. No dedicated isolated Supabase test project was available during this audit.

Before implementing the RPCs, provision a dedicated disposable Supabase project and verify migration history there. Then test:

1. Two different workers claim the same notice simultaneously: exactly one owner; the other receives a conflict.
2. Same worker sends duplicate claim requests: idempotent success; one accepted assignment.
3. Assignment row missing: claim fails without setting `claimed_by`.
4. Assignment update is forced to fail: notice owner and assignment both remain unchanged.
5. Non-owner attempts completion: rejected; no status change.
6. Owner completes twice: second request is idempotent; one completion timestamp/state.
7. Notice is unpublished while a claim is attempted: claim rejected.
8. Worker becomes inactive or loses worker role: new claim/completion rejected.
9. Two workers race to complete/claim: final owner/status combination remains consistent.
10. Task creation assignment insertion fails: no orphan task remains, or transaction rolls back entirely.
11. Legacy status completion is attempted: cannot close an intervention without the required report/financial transaction.
12. Push delivery fails after commit: saved database state remains correct and retry does not duplicate work.

## 4. Implementation gate

Until the isolated project and tests exist:
- Do not add or apply Production migrations.
- Do not rewrite or rename historical migrations.
- Do not alter live notice/task/report rows.
- Keep the current cleanup PR unmerged and Production untouched.
- Treat this document as a design gate, not proof that the race conditions are fixed.
