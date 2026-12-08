# EVO branch reconciliation — 2026-12-08

## Current source of truth
- Production source branch: `main` at `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5` at audit start.
- Active work area for this audit: `evo-master-audit-20261208`, created from that exact commit.
- No merge or Production deployment is performed by this audit.

## Branches reviewed

| PR/branch | Relationship to current main | Contents | Decision |
|---|---|---|---|
| #212 `security/evo-private-control-20261208` | 30 commits ahead, 0 behind | Owner boundary, API auth helper, security migration | Migration already applied to Production under a different recorded version. Restore exact applied migration source; stage DB-RPC API guard instead of depending on Preview-only environment secret. Do not merge blindly. |
| #135 `audit/evo-interventions-batch-20261128` | 162 ahead, 120 behind | Migration recovery, duplicate/superseded migration archive, interventions and workflow changes | Use as migration reconciliation evidence. Do not merge wholesale. |
| #208 `design/evo-one-redesign-20261207` | Based on older main SHA; mergeable=false | Full interface redesign in index/app/css | Preserve for later visual comparison after structure/API baseline stabilizes. |
| #207 `fix/evo-html-cdn-cache` | Based on older main SHA; mergeable=false | HTML cache headers and Vercel config | Review independently before release; do not combine with redesign automatically. |
| #187 `refactor/evo-architecture-phase1` | Based on feature branch, not main | Modular JS/CSS extraction and tests | Reference only; not a direct mainline merge candidate. |
| #186 `cleanup/evo-source-consolidation-20261206` | Based on feature branch, not main | Cleanup, quality workflows, audit docs | Reference only; reconcile changes individually. |
| #134 `chore/reduce-duplicate-actions-runs` | Based on older main SHA | Overlapping workflow changes | Review after CI runner issue is understood. |
| `evo-closeout-workbench` | 73 ahead, 92 behind current main | Historical closeout fixes and tests | Preserve/freeze; review individual commits only. |

## Rules for consolidation
1. Compare each PR against current `main`, not its old base branch.
2. Extract only commits/files whose dependencies are understood.
3. Never merge a PR wholesale if it contains unrelated app, database, workflow or design changes.
4. Reconcile SQL against the live migration ledger and exact applied function definitions before changing active migration files.
5. Keep one active audit workspace. Historical branches remain preserved, not active parallel workspaces.
6. No Production migration/deployment without explicit release approval.

## Current audit branch changes
The active audit branch contains the master plan, read-only baseline, module inventory, prioritized repair queue, exact applied owner migration source, strict closeout guard correction, decimal LOT4 mapping correction, and DB-backed owner checks in admin-capable API routes. See `docs/EVO_AUDIT_BASELINE_2026-12-08.md` for evidence and status.


## Selective PR #207 extraction
Only the cache-control portion of PR #207 was adopted: explicit CDN and Vercel-CDN `no-store` headers for the shell, service worker and manifest. Its `index.html` visual changes were not copied because they are unrelated to cache correctness and overlap the separate EVO ONE redesign. The cache change remains audit-branch-only.


## Production alias verification
The latest READY production deployment from current `main` has the three current production aliases. Three prior deployments checked have no aliases. Old immutable deployment URLs remain in Vercel history, but are not current production aliases. Do not roll back or delete them merely because they remain visible in deployment history.


## Latest controlled-workspace comparison — 2026-12-08

- Production `main` remains at `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5`.
- Latest READY Vercel Production deployment is built from that exact `main` commit.
- The audit workspace is **100 commits ahead, 0 behind**, with 30 changed files compared with `main`.
- This is a cumulative audit work branch containing earlier staged API/security/closeout changes plus the current audit repairs. It is not a small one-commit patch and must not be merged wholesale without reviewing all 30 file diffs and migration provenance.
- No PR merge, Vercel deployment, or Production migration was performed.

