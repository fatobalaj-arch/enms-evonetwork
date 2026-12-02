# EVO Cloudflare Pages migration audit

Status: preparation only. This document is on `cloudflare-preview-audit`; it does not change `main` or the current LIVE deployment.

## Current deployment shape

- Static frontend: `index.html`, `assets/app.js`, `public-sw.js`, `manifest.json`.
- Backend: Vercel-style Node serverless handlers under `api/`.
- Database/Auth: Supabase.
- Node runtime declared in `package.json`: Node 22.
- Runtime dependencies: `@supabase/supabase-js`, `web-push`.
- Vercel config contains two scheduled calls to `/api/push/send-reminders` (UTC 16:00 and 17:00) and route rewrites for legacy worker endpoints.

## API inventory observed in frontend

- `/api/workers/manage`
- `/api/intervention-expenses`
- `/api/priority-tasks`
- `/api/installations`
- `/api/director-notices`
- `/api/gpon/reports`
- `/api/reports`
- `/api/push/subscribe`
- Scheduled handler: `/api/push/send-reminders`

## Migration blockers / required work

1. Vercel's `module.exports = handler(req, res)` API convention is not directly a Cloudflare Pages Function. Each endpoint needs an adapter/port and route-by-route request/response verification.
2. Reminder scheduling must be moved to a Cloudflare Cron Trigger (or another free scheduled runner) and preserve timezone/DST, authorization, idempotency, retry and delivery records.
3. `web-push` and its crypto/runtime requirements must be verified in the Cloudflare runtime; do not assume Node compatibility alone is sufficient.
4. Preserve all Supabase calls, authorization checks, role checks, input validation, and error responses. Keep secrets only in Cloudflare environment secrets, never in source.
5. Preserve cache/security headers, SPA routing, service-worker behavior, and legacy worker URL rewrites.
6. The Vercel deployment and current domain must remain unchanged while a separate Cloudflare Preview is built and tested.

## Acceptance checks before any Production switch

- Login and profile loading for admin and worker.
- Worker list, create/update/deactivate/reset flows.
- Reports create/list/review, installations claim/status, priority tasks, director notices, and intervention expenses.
- Push subscription and reminder run in a controlled test; verify no duplicate reminder deliveries.
- Mobile and desktop smoke tests, refresh/deep-link tests, service-worker update test.
- Confirm GPS functionality remains absent/disabled.
- Confirm no Supabase schema/data changes are required for hosting migration.
- Compare LIVE and Preview; only switch after explicit owner approval.

## Current result

Audit inventory collected. No API port, deployment, DNS change, Supabase mutation, or Production publication has been performed yet.
