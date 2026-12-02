# EVO — Single workspace and production workflow

This is the operating rule for the EVO repository. Keep the product on one canonical trunk and use one persistent workspace only.

## Canonical locations

- **Production trunk:** `main`. The official EVO production domain stays attached to the Vercel production project; do not create another Vercel project or a replacement live domain for routine work.
- **One persistent workspace:** `evo-closeout-workbench`. This existing branch is the only normal development workspace. Do not create a branch, preview project, or PR for each small task.
- **No routine preview deployments:** Vercel Preview Deployments are disabled to stop automatic preview URLs and deployment quota churn. Validate changes with the repository's GitHub Actions checks and local/manual review before promoting.

## Cycle for every change

1. Start by synchronizing `evo-closeout-workbench` with the current `main` production trunk.
2. Make the requested edits only in that workspace. Keep the change set focused; do not add unrelated cleanup.
3. Run the existing quality checks: JavaScript syntax checks, JSON validation, and `node scripts/check-regressions.cjs`. The PR quality gate must pass.
4. Review the actual diff and verify the affected flow. Do not claim a UI or database behavior is verified unless it was actually tested.
5. Only when the director explicitly says **publish/live**, promote the tested workspace to `main` through the repository's normal review/check path. This is the single production release event.
6. Verify the official production URL, startup, sign-in, and the changed feature. If verification fails, roll back the production deployment; do not create a second project or leave a competing live version.
7. After successful release, reset the same workspace branch to the new `main` commit (force-with-lease against the inspected workspace SHA). This clears the working changes while preserving the published code and Git history in `main`.

## Guardrails

- Never push unfinished work directly to `main`.
- Never use an old immutable Vercel deployment URL as the official EVO link.
- Never create a new permanent branch, project, or production alias for a routine change.
- Do not delete historical branches/backups blindly; remove only after verifying their work is merged or intentionally abandoned.
- If production quota is exhausted, keep the change in the single workspace and wait. Do not attempt repeated deploys or create new projects to bypass the limit.

The workspace is reusable: work → test → explicit publish → verify live → clear workspace → repeat.
