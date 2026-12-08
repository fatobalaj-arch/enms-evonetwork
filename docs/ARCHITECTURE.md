# EVO — repository structure and architecture

This document reflects the current repository tree on `main` as inspected on 2026-12-08. API paths are externally used URL contracts; do not rename or move them without updating all callers and deployment routing.

## Runtime layout

```text
/
├── index.html
├── assets/
│   ├── app.js
│   ├── evo-core-panel.js
│   ├── evo-report-intelligence.js
│   └── evo-one.css
├── api/
│   ├── workers/manage.js
│   ├── reports.js
│   ├── gpon/reports.js
│   ├── installations.js
│   ├── priority-tasks.js
│   ├── intervention-expenses.js
│   ├── director-notices.js
│   ├── evo-core.js
│   └── push/{subscribe,send-reminders}.js
├── lib/
│   ├── evo-core.cjs
│   ├── evo-intelligence.cjs
│   └── evo-intervention-materials.cjs
├── supabase/
│   ├── migrations/
│   ├── functions/evo-project-closeout-worker/
│   └── baselines/
├── scripts/
├── tests/
├── .github/workflows/
├── docs/
├── manifest.json
├── public-sw.js
├── package.json
└── vercel.json
```

## Client architecture

- `index.html` is the application shell and currently contains substantial inline markup/script.
- `assets/app.js` is the main browser application and is a large monolithic client module. It calls the existing API route families; preserve these URLs.
- `assets/evo-report-intelligence.js` contains report interpretation/normalization helpers used by the browser.
- `assets/evo-core-panel.js` is the EVO CORE admin health panel and calls `/api/evo-core`.
- `assets/evo-one.css` contains the shared visual system.
- The service worker is `public-sw.js`; verify cache rules whenever route or asset names change.

## Server/API architecture

The API inventory, current route callers and primary table dependencies are recorded in `docs/EVO_MODULE_INVENTORY.md`.

General request path:

Browser → Vercel API route → Supabase Auth user verification → active profile/role verification → database operation.

Any route using a service-role client must independently verify the bearer token and role on the server. The service-role key must never reach browser code.

## Database architecture

- All schema changes must be forward-only SQL files under `supabase/migrations/`.
- Do not edit or reorder migrations already applied in Production.
- RLS and SQL grants are separate controls; inspect both.
- Contract-linked billing must use the project's assigned contract and exact contract item/unit. Ambiguous mappings remain in review; do not invent prices.
- Closeout snapshots are derived state. Project closure must require a current snapshot for the project's own contract and zero unresolved/unpriced conflicts.
- Approved reports, posted financial snapshots, payroll history and source records are immutable except through explicit audited correction flows.

## EVO CORE boundary

EVO CORE is a deterministic read-only audit/monitoring layer. It may report health findings and propose a repair queue. It must not automatically edit source code, contract prices, payroll, approved reports or Production records.

## Safe modularization rule

The current client is intentionally not being rewritten all at once. Split it only in small, independently reviewable slices after documenting:
1. current UI entry points and route callers;
2. state ownership and shared dependencies;
3. API contract and database writes;
4. rollback path and director acceptance steps.

No module extraction is considered complete until the old and new paths cannot execute twice and existing URL contracts remain intact.
