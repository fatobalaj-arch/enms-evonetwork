# EVO modularization plan — incremental, no behavior rewrite

**Baseline:** current `main` as inspected 2026-12-08.  
**Principle:** reduce coupling without changing approved business rules, API contracts, data ownership or visual decisions.

## Current shape

- `index.html`: approximately 236 KB, contains the shell and substantial embedded markup/styles.
- `assets/app.js`: approximately 446 KB, 137 function declarations, 10 render-page branches, no duplicate function declarations detected.
- `assets/evo-report-intelligence.js`: browser-side report interpretation.
- `lib/evo-intelligence.cjs`: shared server-side report normalization and conservative matching.
- `lib/evo-intervention-materials.cjs`: intervention material classification.
- `api/*`: server routes with server-side auth and service-role data access.
- `assets/evo-core-panel.js`: separately loaded panel that intercepts its own navigation action.
- `api/gpon/reports.js`: owns GPON canonical item normalization for the server endpoint.
- `public-sw.js`: service worker/cache behavior; `vercel.json` owns shell and CDN response headers.

## Rules before extracting a module

1. Map every caller and data dependency before moving a function.
2. Keep existing public API URLs, database table names, RPC names and request/response shapes unchanged.
3. Keep one canonical implementation per business rule. Do not create a second parser or normalizer just because another PR contains a similar helper.
4. Pure helpers move first. UI components move only after their state, event and database dependencies are explicit.
5. Use dependency injection for modules that need app state. Do not introduce hidden globals or a new framework as part of this cleanup.
6. Keep worker and admin authorization checks on the server. Never rely on hidden navigation buttons as authorization.
7. Do not remove the old implementation until all call sites are moved and the director has accepted the behavior.

## Proposed phases

### Phase A — inventory and contracts (in progress)
- Maintain `docs/EVO_MODULE_INVENTORY.md`.
- Document page routes, API routes, table ownership, and cross-module write paths.
- Record existing global state: Supabase client, session, profile/role, page, cache, realtime channel, and render functions.
- Document the special EVO CORE capture-phase navigation and the legacy GPON redirect.

### Phase B — pure domain helpers
- Keep `lib/evo-intelligence.cjs` as the shared server normalization/matching source.
- Keep `assets/evo-report-intelligence.js` as the browser-safe report interpretation layer until its overlap is fully mapped.
- Consolidate GPON normalization only after comparing the browser and server behavior on all existing categories and units.
- Extract any shared contract-code resolution into one pure helper only if both client and Edge Function can import the same tested source without introducing a second copy.
- No database access or UI state in pure helpers.

### Phase C — feature module boundaries
- Define small modules for reports, projects, installations, interventions, GPON and finance.
- Each module receives explicit dependencies (for example `db`, `session`, `profile`, `go`, `refresh`, and render root).
- Keep navigation registration in one place.
- Keep one source of truth for role checks and server authorization.
- Migrate one feature at a time; avoid parallel versions of the same screen.

### Phase D — shell and styling
- Move embedded shell styles into the existing shared CSS only after checking cascade order and role-specific overrides.
- Keep the approved EVO ONE header/login concept stable.
- Preserve responsive/mobile behavior and all current page identifiers.
- Do not copy a large redesign branch into the audit branch as a side effect of modularization.

### Phase E — retirement and acceptance
- Search all references before removing any old function or selector.
- Confirm no double event listeners, duplicate API calls, or double renders.
- Record a rollback commit for each extracted feature.
- The director performs final UI and business-flow testing.

## Existing branch reference

PR #187 contains a modularization attempt, but it is based on a feature branch rather than current `main` and also changes the app shell, styles and workflows. Its new modules overlap existing report intelligence and normalization code. Use it as a design/reference source only; do not merge or copy modules wholesale.

## Explicitly deferred

- No React/Vue/framework migration.
- No broad rewrite of `assets/app.js`.
- No mass move of HTML from `index.html`.
- No deletion of old functions before call-site and acceptance review.
- No Production deployment as part of modularization.
