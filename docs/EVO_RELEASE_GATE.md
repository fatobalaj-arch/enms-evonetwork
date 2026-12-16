# EVO regression-safe release checklist

This checklist supplements automated CI. A green build is necessary, not proof of functional UI behavior.

## Before every release
- [ ] Confirm the intended source is the single canonical `main` commit; record its full SHA.
- [ ] Confirm no unreviewed branch or preview is being treated as production.
- [ ] Require the `EVO quality gate` workflow to pass for the exact PR head SHA.
- [ ] Do not merge or deploy if syntax, core audit, regression tests, stability tests, private-control guard, Edge Function validation, or whitespace checks fail.
- [ ] Confirm Supabase migrations are additive/safe; preserve existing rows, contract history, RLS, and worker/admin boundaries.
- [ ] Verify all 67 active Telekom LOT 4 contract subpositions remain present and mapped; do not silently remap orphan report lines.
- [ ] Verify login, session restoration, logout, admin navigation, worker navigation, and the annual-leave request path.
- [ ] Verify daily reports, installation claim exclusivity, priority tasks, interventions, contract-linked calculations, and historical report visibility.
- [ ] Verify mobile and desktop layouts in a real preview session.
- [ ] Verify the preview URL is running the exact tested SHA, then run the smoke checks again.
- [ ] Deploy only that verified SHA; confirm production deployment SHA matches exactly.
- [ ] Run post-deploy login and critical workflow smoke checks. Record failures; never infer success from deployment READY alone.

## Release evidence
Record: PR URL, full tested SHA, CI run URL, preview URL, mobile/desktop QA result, production deployment ID/SHA, post-deploy smoke result.

## Stop conditions
Any failing required test, unexplained branch divergence, unexpected database mutation, worker access to admin-only data, missing contract subposition, or unverified mobile/desktop critical path blocks release.
