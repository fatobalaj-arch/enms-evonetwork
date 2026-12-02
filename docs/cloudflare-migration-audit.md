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

1. A first Pages compatibility bridge now exists at `functions/api/[[path]].js` on this branch. It adapts the legacy Vercel request/response shape and maps the known API handlers. This is a prototype, not yet runtime-verified; test all routes and confirm module bundling, request/response edge cases, and headers before relying on it. The legacy worker aliases were checked against the handler's query parsing, and the bridge now forwards the rewritten `legacy` query value.
2. `_routes.json` limits Pages Function invocation to `/api/*` so static frontend requests can remain static and avoid unnecessary Function usage.
3. Reminder scheduling must be moved to a Cloudflare Cron Trigger (or another free scheduled runner) and preserve timezone/DST, authorization, idempotency, retry and delivery records. The existing Vercel cron is not migrated by the bridge.
3. `web-push` and its crypto/runtime requirements must be verified in the Cloudflare runtime; do not assume Node compatibility alone is sufficient.
4. Preserve all Supabase calls, authorization checks, role checks, input validation, and error responses. Keep secrets only in Cloudflare environment secrets, never in source.
5. Preserve cache/security headers, SPA routing, service-worker behavior, and legacy worker URL rewrites.
6. The Vercel deployment and current domain must remain unchanged while a separate Cloudflare Preview is built and tested.
7. Build only an explicit static asset allowlist into `dist/`; do not publish repository root (which contains API source and Supabase files).
8. Use `wrangler.toml` with `nodejs_compat` for the initial Pages runtime; validate Cloudflare's actual bundling/runtime behavior before any traffic.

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

- Added the initial API compatibility bridge and `/api/*` Function invocation scope on `cloudflare-preview-audit`.
- Added `wrangler.toml` with Pages output `dist/` and the Node compatibility flag.
- Added an allowlist static build script that copies only the frontend entry, assets, manifest, service worker and app icons; it excludes API and Supabase source from static output.
- Added `build:pages` / `check:pages` npm scripts and extended the branch quality workflow to validate the Pages build.
- Added a separate scheduled Worker prototype for the existing 16:00/17:00 UTC reminder attempts; the syntax gate now includes Pages Functions and the cron Worker.
- Reviewed handler request/response API usage; the bridge covers the observed `status().json()`, `send()`, and `end()` patterns.
- GitHub Actions successfully ran the allowlisted Pages build, local `wrangler pages dev` smoke test (static homepage plus `GET /api/push/subscribe` returning HTTP 200 with `publicKey:null` in the no-secret test environment), and the Cron Worker `wrangler deploy --dry-run` compile.
- The existing EVO quality/regression checks also passed after updating stale test assertions to reflect current dashboard and closeout code; no application business logic was changed for those assertions.
- This verifies local Wrangler bundling and basic route dispatch, not a deployed Cloudflare Preview or authenticated end-to-end business flows.
- Cloudflare account/project deployment, secret configuration, scheduled trigger execution, real push delivery, authenticated API/business-flow tests, mobile/desktop Preview comparison, and final cost-plan verification remain pending.
- No LIVE deployment, DNS change, Supabase mutation, or Production publication has been performed.
