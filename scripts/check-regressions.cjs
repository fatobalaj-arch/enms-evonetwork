"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const app = read("assets/app.js");
const indexHtml = read("index.html");
const htmlIds = [...indexHtml.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
assert.equal(new Set(htmlIds).size, htmlIds.length, "index.html must not contain duplicate element IDs");
const localAssetRefs = [...indexHtml.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(match => match[1].split(/[?#]/)[0].replace(/^\/+/, ""));
for (const asset of localAssetRefs) {
  assert.ok(fs.existsSync(path.join(root, asset)), "local asset referenced by index.html must exist: " + asset);
}
const navPages = [...new Set([...indexHtml.matchAll(/data-page=["']([^"']+)["']/g)].map(match => match[1]))];
const appRenderPages = new Set([...app.matchAll(/page==="([^"]+)"/g)].map(match => match[1]));
for (const route of navPages) {
  if (route === "core") continue; // EVO CORE has its own dedicated panel renderer.
  assert.ok(appRenderPages.has(route), "navigation route must have a page renderer: " + route);
}
assert.ok(navPages.includes("core"), "EVO CORE navigation entry must remain present");
assert.match(indexHtml, /assets\/app\.js\?v=95/,
  "updated app bundle must use a new cache-busting version");
assert.match(indexHtml, /assets\/evo-report-intelligence\.js\?v=5/,
  "updated report-intelligence bundle must use a new cache-busting version");
assert.ok(indexHtml.includes("evo-core-panel.js?v=3"), "EVO CORE panel bundle must use a new cache-busting version");
assert.ok(app.includes('"core"]'), "EVO CORE must be included in allowed direct page routes");
assert.ok(app.includes('if(p==="core"&&!admin())p="dashboard";'), "EVO CORE must remain restricted to administrators on direct navigation");
assert.ok(app.includes("window.evoCoreOpenPanel()"), "app routing must invoke the dedicated EVO CORE panel renderer");
assert.ok(read("assets/evo-core-panel.js").includes("window.evoCoreOpenPanel = () => openPanel(null, false)"), "EVO CORE panel must expose a no-history renderer");

const closeoutWorker = read("supabase/functions/evo-project-closeout-worker/index.ts");
const intelligence = read("lib/evo-intelligence.cjs");
const reportIntelligenceSource = read("assets/evo-report-intelligence.js");
const intelligenceTests = read("tests/evo-intelligence.test.cjs");
const reportApi = read("api/reports.js");
const closeoutUi = section(app, "async function renderProjectKolaudim", "window.openEvoContractSettings");
const migration = read("supabase/migrations/20261120121504_intervention_archive_and_fdb_piece_tariff.sql");
const reconcile = read("supabase/migrations/20261120121558_reconcile_historical_fdb_intervention_position.sql");
const fdbApproval = read("supabase/migrations/20261122195000_allow_intervention_fdb_legacy_tariff_approval.sql");
const closeoutGuard = read("supabase/migrations/20261208190000_restore_project_closeout_contract_guard.sql");
const ownerAuth = read("lib/evo-owner-auth.cjs");
assert.match(closeoutGuard, /old\.contract_id is null/i, "project closeout must reject projects without an assigned contract");
assert.match(closeoutGuard, /s\.contract_id = old\.contract_id/i, "closeout readiness must match the project's assigned contract");
assert.match(closeoutGuard, /unmatched[\s\S]*?unpriced_or_conflicting/i, "project closeout must reject unmatched and unpriced/conflicting snapshot lines");
assert.match(closeoutWorker, /String\(c\.item_code\|\|""\)\.trim\(\)===codeMatch\[1\]/, "closeout worker must preserve decimal LOT4 position codes such as 31.3");
assert.doesNotMatch(closeoutWorker, /Number\(c\.position_no\)===Number\(codePosition\)/, "closeout worker must not truncate decimal LOT4 position codes");
assert.match(ownerAuth, /userClient\.rpc\("is_admin"\)/,
  "admin API authorization must use the authenticated database owner predicate");
for (const route of [
  "api/director-notices.js",
  "api/evo-core.js",
  "api/gpon/reports.js",
  "api/installations.js",
  "api/intervention-expenses.js",
  "api/priority-tasks.js",
  "api/reports.js",
  "api/workers/manage.js"
]) {
  const source = read(route);
  assert.match(source, /isEvoOwner\((?:authClient|user|userClient)\)/,
    route + " must enforce the database owner boundary before privileged service-role actions");
}

function section(source, start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, "missing section: " + start);
  const b = source.indexOf(end, a + start.length);
  assert.notEqual(b, -1, "missing section end: " + end);
  return source.slice(a, b);
}

const dailyReports = section(app, "async function renderProjectDailyReports", "async function renderProjectInterventions");
assert.match(dailyReports, /is\("source_intervention_task_id",\s*null\)/,
  "ordinary daily reports must exclude intervention archive rows");

const interventionRegister = section(app, "async function renderProjectInterventions", "async function openGponExpansion");
assert.match(interventionRegister, /not\("source_intervention_task_id",\s*"is",\s*null\)/,
  "intervention archive must include only reports linked to intervention tasks");
assert.match(interventionRegister, /filter\(t\s*=>\s*reports\.has\(t\.id\)\)/,
  "only completed tasks with an archived report may contribute to the displayed total");
assert.match(interventionRegister, /evo_intervention_finance/,
  "intervention-only finance ledger must supply the intervention totals");
assert.match(interventionRegister, /admin\(\)\s*\?/,
  "financial amounts must remain admin-only in the intervention register");

assert.match(migration, /on conflict\s*\(source_intervention_task_id\)[\s\S]*?do nothing/i,
  "intervention archive creation must be idempotent by source task");
assert.match(migration, /evo_complete_intervention_report/,
  "intervention completion must be wired through the atomic completion function");
assert.match(migration, /then 2\.10::numeric/i,
  "the confirmed FDB-per-piece tariff fallback must remain €2.10");
assert.match(migration, /source_intervention_task_id is not null/,
  "legacy FDB exception must be limited to intervention archive rows");
assert.match(reconcile, /where fi\.intervention_finance_id=v_finance_id[\s\S]*?and fi\.position_id=v_contract_position_id/,
  "historical FDB reconciliation must verify the official contract-priced position before moving the line");

assert.match(fdbApproval, /source_intervention_task_id is not null/i,
  "the legacy FDB approval exception must be restricted to intervention-linked reports");
assert.match(fdbApproval, /lower\(btrim\(wp\.name\)\)='fdb'/i,
  "the legacy FDB approval exception must be restricted to the FDB position");
assert.match(fdbApproval, /i\.unit_price=2\.10::numeric/i,
  "the legacy FDB approval exception must retain only the confirmed €2.10 unit tariff");
assert.match(fdbApproval, /i\.contract_item_id is null/i,
  "the legacy FDB approval exception must not bypass a contract mapping for mapped positions");


assert.match(intelligence, /function normalizeText/,
  "global intelligence must normalize Albanian diacritics and punctuation");
assert.match(intelligence, /function analyzeWorkLine/,
  "global intelligence must expose conservative catalogue analysis");
assert.match(intelligence, /fuzzy_match_requires_approval/,
  "fuzzy matches must require approval and never silently auto-correct");
assert.match(intelligence, /function findDuplicateLines/,
  "global intelligence must expose duplicate-line detection");
assert.match(reportIntelligenceSource, /if\(aerial&&\(duct\|\|gallery\)\)return null/,
  "conflicting aerial, duct or gallery methods must remain in manual review");
assert.match(reportIntelligenceSource, /if\(aerial&&!duct&&!gallery\)return "32\.0"/,
  "ADSS must map to aerial position 32.0 only when aerial installation is explicit");
assert.match(reportApi, /require\("\.\.\/lib\/evo-intelligence\.cjs"\)/,
  "daily report validation must reuse the shared intelligence engine");
assert.match(reportApi, /normalizeUnit\(item\.unit\)/,
  "daily report contract unit checks must use shared normalization");
assert.match(intelligenceTests, /unit_mismatch/,
  "intelligence regression tests must cover unit conflicts");
assert.match(intelligenceTests, /fuzzy_match_requires_approval|status, "review"/,
  "intelligence regression tests must ensure fuzzy phrases are not auto-matched");
console.log("PASS intervention archive regression guards (daily separation, source linkage, totals, admin-only pricing, idempotency, FDB tariff).");

const installationBilling = read("supabase/migrations/20261122203000_restore_two_line_installation_billing.sql");
assert.match(installationBilling, /item_code = '42\.0'[\s\S]*?unit = 'konsumator'/,
  "completed installations must resolve position 42.0 from the project's assigned contract");
assert.match(installationBilling, /item_code = '43\.0'[\s\S]*?unit = 'konsumator'/,
  "completed installations must resolve position 43.0 from the project's assigned contract");
assert.match(installationBilling, /'42\.0', v_project_id, v_contract_id[\s\S]*?v_item42\.unit_price/,
  "one completed installation must post the contract-native position 42.0 at its own contract price");
assert.match(installationBilling, /'43\.0', v_project_id, v_contract_id[\s\S]*?v_item43\.unit_price/,
  "one completed installation must post the contract-native position 43.0 at its own contract price");
assert.match(installationBilling, /source_line_key[\s\S]*?do update set[\s\S]*?unit_price_snapshot = excluded\.unit_price_snapshot/,
  "re-completion must restore each voided line idempotently using its own contract price");
assert.match(installationBilling, /old\.status = 'completed' and new\.status <> 'completed'[\s\S]*?billing_status = 'void'/,
  "reopening an installation must void both posted contract lines without deleting history");
assert.match(installationBilling, /after insert or update of status on public\.evo_installations/,
  "installation completion must trigger automatic two-position billing");
assert.match(installationBilling, /where i\.status = 'completed'[\s\S]*?on conflict \(source_module, source_record_id, source_line_key\)/,
  "already-completed installations must be restored idempotently with both separate contract lines");
assert.doesNotMatch(installationBilling, /39\.50|42\.0\+43\.0|Instalim i plotë i klientit/,
  "the retired combined €39.50 tariff must not be reintroduced");
assert.match(app, /contractItemCodes:x\.item_code\?\[x\.item_code\]:\[\]/,
  "project closeout must retain each installation contract position as its own line");
assert.doesNotMatch(app, /contractItemCodes:\["42\.0","43\.0"\],isComposite:true/,
  "project closeout must not represent the two installation positions as one composite line");

console.log("PASS installation billing regression guards (one installation, separate contract positions 42.0 and 43.0, live contract prices, idempotent history, no composite tariff).");



const dashboardRender = section(app, "async function render(){", "let gponExpansionRecords");
assert.match(app, /Material i implementuar – kabllo/,
  "GPON expansion cable totals must be labelled as implemented material, not generic reported quantity");
assert.match(app, /const allowed=\["dashboard","reports","priorities","installations","projects","gpon"/,
  "legacy GPON deep links must reach the compatibility route rather than silently falling back to the dashboard");
assert.match(app, /else if\(page==="gpon"\)\{[\s\S]*?page="projects";/,
  "the legacy GPON route must redirect to the ordinary project list and open its project context");
assert.match(dashboardRender, /else if\(page==="priorities"\)\{\s*renderPriorityTasks\(\);/,
  "the interventions page must render the shared three-stage intervention register");
assert.match(dashboardRender, /if\(page==="dashboard"\)\{[\s\S]*?directorPremiumSummaryHtml\(\)/,
  "the dashboard route must render the current director dashboard, while interventions remain a separate page");

const refresh = section(app, "async function refresh(){", "async function interventionExpenseApi");
assert.match(refresh, /priorityApi\(\{action:"list"\}\)/,
  "dashboard refresh must fetch the intervention list");
assert.match(refresh, /cache\.priorityTasks=pd\.tasks\|\|\[\]/,
  "fetched interventions must populate the dashboard cache before render");
assert.doesNotMatch(app, /Detyrë e re prioritare|Cakto detyrë prioritare/,
  "the separate priority-task feature and shortcut must not appear in the EVO UI");
assert.match(app, /<h3>Intervenim i ri<\/h3>/,
  "the intervention creation workflow must remain available under intervention terminology");

assert.match(dashboardRender, /else if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/,
  "workers opening the finance route directly must be redirected to the dashboard");

const financeManagement = section(app, "async function renderFinanceManagement(){", "async function ");
const kolaudim = section(app, "async function renderProjectKolaudim(root,eur){", "async function renderFinanceManagement(){");
assert.match(kolaudim, /evo_historical_work_import_lines/,
  "final project closeout must include posted historical PDF import lines");
assert.match(kolaudim, /source_module","installation"/,
  "final project closeout must use the posted installation billing snapshot");
assert.match(kolaudim, /const unitKey=kolaudUnit\(x\.unit\)/,
  "closeout grouping must normalize and preserve unit boundaries for catalog/contract positions");
assert.match(kolaudim, /isNonBillableEvidence/,
  "patch cables must remain visible as non-billable evidence, not financial extras");
assert.match(kolaudim, /included_in_cable_laying|Përfshirë në pozicionin 32\.0/,
  "Kapse FLAT and ADSS/FLET anchoring accessories must remain evidence included in cable position 32.0");
assert.match(kolaudim, /normalizedMaterialName==="fundore"[\s\S]*?String\(item\.code\)\.trim\(\)==="24\.2"[\s\S]*?10\.5mm/,
  "Fundore must resolve to official material catalog position 24.2 by default");
assert.doesNotMatch(kolaudim, /accessoryNames=new Set\(\["fundore"/,
  "Fundore must not be classified as included in construction work position 32.0");
assert.match(closeoutWorker, /norm\(r\.name\)==="fundore"[\s\S]*?String\(item\.code\)\.trim\(\)==="24\.2"[\s\S]*?10\.5mm/,
  "closeout worker must resolve Fundore to material catalog position 24.2");
assert.doesNotMatch(closeoutWorker, /accessory=\["fundore"/,
  "closeout worker must not classify Fundore as an accessory included in work position 32.0");
assert.match(kolaudim, /row\.price==="CONFLICT"/,
  "conflicting price snapshots must not be silently replaced with current contract prices");
assert.match(financeManagement, /^async function renderFinanceManagement\(\)\{\s*if\(!admin\(\)\)/,
  "finance management must retain its independent administrator-only guard");
assert.match(financeManagement, /source_module==="historical_pdf_import"/,
  "posted historical PDF billing lines must be loaded from the central billing ledger");
assert.match(financeManagement, /historicalImportTotal[\s\S]*?workTotal[\s\S]*?historicalImportTotal/,
  "historical PDF billing must contribute to recognized work realization");
assert.match(financeManagement, /historicalAmount[\s\S]*?\+historicalAmount\+installationAmount/,
  "historical PDF billing must be included in the per-project recognized amount");
assert.match(financeManagement, /Importe historike \(PDF\)/,
  "the director finance overview must show historical PDF imports separately");

const dashboardInterventions = section(app, "function dashboardInterventionsHtml(){", "function priorityExpenseFormHtml");
assert.match(dashboardInterventions, /data-priority-claim/,
  "workers must retain the take-responsibility control on open interventions");
assert.doesNotMatch(dashboardInterventions, /data-intervention-close-form/,
  "workers must not see the financial report form inside interventions");
assert.match(dashboardInterventions, /Raporto ODF te Objektet banesore – Faza 3/,
  "ODF intervention tasks must route workers to the residential buildings phase 3 project");
assert.match(dashboardInterventions, /Merr përsipër/,
  "the worker claim action label must remain available");
assert.match(dashboardInterventions, /Raporto punën dhe mbyll intervenimin/,
  "the worker completion action must remain available");
assert.match(dashboardInterventions, /data-priority-action/,
  "worker intervention cards must open the project-aware free-text completion flow");
assert.match(app, /interventionFinanceApproved/,
  "intervention finance totals must exclude reports awaiting approval");
assert.match(app, /Në shqyrtim/,
  "intervention finance rows awaiting approval must be visibly marked for review");
const interventionCompletion = section(app, "function showPriorityCompletionForm(taskId){", "function shell(");
assert.match(interventionCompletion, /priorityCompletionProject/,
  "intervention completion must select or infer a real destination project");
assert.match(interventionCompletion, /Shkruaj lirshëm/,
  "workers must describe intervention work naturally without selecting contract positions");
assert.doesNotMatch(interventionCompletion, /priorityCompletionItems|positionOptions|interventionItemRow/,
  "intervention completion must not force manual catalogue-position selection");
assert.match(interventionCompletion, /items:\[\]/,
  "free-text intervention completion must leave contract-line extraction to the server");
assert.match(interventionCompletion, /action:"close"/,
  "intervention completion must use the server-side contract calculation and close action");
assert.match(interventionCompletion, /objektet banesore – faza 3/,
  "ODF work must default to the residential buildings phase 3 project");
console.log("PASS worker dashboard and finance access regression guards (shared interventions, refresh loading, worker finance redirect, admin finance guard, claim and completion controls).");

const legacyEventsSecurity = read("supabase/migrations/20261120170608_secure_legacy_intervention_events_service_role_only.sql");
assert.match(legacyEventsSecurity, /drop policy if exists evo_intervention_events_authenticated_read/i,
  "legacy intervention event history must not be readable by every authenticated user");
assert.match(legacyEventsSecurity, /revoke all privileges on table public\.evo_intervention_events\s+from anon, authenticated/i,
  "legacy intervention event table must remain inaccessible to anon and authenticated roles");
assert.match(legacyEventsSecurity, /grant all privileges on table public\.evo_intervention_events\s+to service_role/i,
  "legacy intervention event server-side operations must remain available to service_role");
assert.doesNotMatch(legacyEventsSecurity, /grant\s+select\s+on\s+table\s+public\.evo_intervention_events\s+to\s+authenticated/i,
  "no broad authenticated read grant may be reintroduced for legacy intervention events");

console.log("PASS legacy intervention-event security guards (authenticated read removed, service-role-only access preserved).");

const priorityApi = read("api/priority-tasks.js");
assert.match(priorityApi, /auth\.getUser\(token\)/,
  "priority task API must validate the Supabase JWT before service-role access");
assert.match(priorityApi, /p\.is_active===false/,
  "priority task API must reject inactive profiles");
assert.match(priorityApi, /if\(p\.role!=="admin"\)/,
  "priority task creation and release must remain admin-only");
assert.match(priorityApi, /if\(p\.role!=="worker"\)/,
  "priority task claim and completion must remain worker-only");
assert.match(priorityApi, /task\.claimed_by!==auth\.user\.id/,
  "only the worker who claimed an intervention may complete it");
assert.match(priorityApi, /evo_complete_intervention_report/,
  "intervention completion must keep using the atomic financial-report RPC");
assert.match(priorityApi, /reportIntel\.parse/,
  "intervention free text must be parsed server-side against the signed contract");
assert.match(priorityApi, /p_intelligence_items/,
  "intervention report classification must be stored atomically with the report");
assert.match(priorityApi, /evo_catalog_contract_mappings/,
  "intervention positions must be mapped through the project's active contract");
assert.match(priorityApi, /targetProjectId/,
  "intervention completion must validate the worker-selected destination project");
assert.match(priorityApi, /p_project_id:targetProject\.id/,
  "intervention work reports must be archived under the selected destination project");
const interventionIntelligenceMigration = read("supabase/migrations/20261206215138_evo_intervention_intelligence_20261206.sql");
assert.match(interventionIntelligenceMigration, /evo_work_report_intelligence_items/,
  "intervention free-text classification must be saved with the work report");
assert.match(interventionIntelligenceMigration, /evo_normalize_report_unit/,
  "intervention billing must validate against normalized contract units");
assert.doesNotMatch(interventionIntelligenceMigration, /2\.10::numeric/,
  "intervention billing must never fall back to a hardcoded FDB price");
assert.match(interventionIntelligenceMigration, /evo_sync_intervention_finance_from_row/,
  "intervention finance must be recalculated after admin resolution");
const interventionPriceGuard = read("supabase/migrations/20261206215502_evo_intervention_contract_price_guard_20261206.sql");
assert.match(interventionPriceGuard, /ci\.unit_price is not null/,
  "intervention work may only be billed when the signed contract has an exact price");
const interventionRoutingMigration = read("supabase/migrations/20261206194500_route_intervention_reports_to_selected_project.sql");
assert.match(interventionRoutingMigration, /where name = 'Intervenimet' and status = 'active'/,
  "the intervention ticket must remain under the dedicated Intervenimet project");
assert.match(interventionRoutingMigration, /execute replace\(v_definition, v_old, v_new\)/,
  "the existing atomic completion function must be safely updated without replacing unrelated logic");

const interventionExpensesApi = read("api/intervention-expenses.js");
assert.match(interventionExpensesApi, /auth\.getUser\(token\)/,
  "intervention expense API must validate the Supabase JWT");
assert.match(interventionExpensesApi, /profile\.role !== "admin"/,
  "intervention expense review and finance reads must remain admin-only");

const installationsApi = read("api/installations.js");
assert.match(installationsApi, /auth\.getUser\(token\)/,
  "installation API must validate the Supabase JWT");
assert.match(installationsApi, /profile\.is_active===false/,
  "installation API must reject inactive profiles");
assert.match(installationsApi, /profile\.role!=="worker"/,
  "installation claim and worker status actions must enforce the worker role");

const reportsApi = read("api/reports.js");
assert.match(reportsApi, /auth\.getUser\(token\)/,
  "reports API must validate the Supabase JWT");
assert.match(reportsApi, /profile\.is_active === false/,
  "reports API must reject inactive profiles");

const workerManagementApi = read("api/workers/manage.js");
assert.match(workerManagementApi, /userClient\.auth\.getUser\(token\)/,
  "worker account management must verify the current session");
assert.match(workerManagementApi, /profile\.role!=="admin"/,
  "worker account administration must remain restricted to an active administrator");

console.log("PASS API authorization regression guards (JWT, active profiles, role separation, intervention ownership, atomic completion).");


const closeoutPromiseMatch = closeoutWorker.match(/const \[([^\]]+)\]=await Promise\.all\(\[([\s\S]*?)\]\);/);
assert.ok(closeoutPromiseMatch, "closeout worker must declare its source queries in one Promise.all block");
assert.equal(closeoutPromiseMatch[1].split(",").length, (closeoutPromiseMatch[2].match(/\brows\(/g)||[]).length,
  "closeout worker Promise.all results must align one-to-one with their source variables");
assert.match(closeoutWorker, /evo_historical_work_imports[\s\S]*?evo_historical_work_import_lines/,
  "automatic project closeout must include posted historical PDF import lines");
assert.match(closeoutWorker, /evo_billing_entries[\s\S]*?source_module.*installation[\s\S]*?billing_status.*posted/,
  "automatic project closeout must use posted installation billing snapshots");
assert.ok(closeoutWorker.includes('key=cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?"catalog:"+x.catalogItemId+"|"+unitKey:x.contractItemId?"contract:"+x.contractItemId+"|"+unitKey'),
  "closeout grouping must preserve unit boundaries for catalog and contract positions after keeping cable capacities distinct");
assert.ok(closeoutWorker.includes('cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?'),
  "closeout grouping must keep ADSS/FLET fiber capacities separate even when they share one contractual cable-laying item");
assert.ok(closeoutUi.includes('const key=cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?'),
  "closeout UI, A4 report, and official Excel must preserve ADSS/FLET fiber capacities as separate rows");
assert.ok(closeoutWorker.includes('const noChargeEvidence=!materialItem&&/pa pages[eë]/.test(norm(x.description||""));'),
  "historical material explicitly marked pa pagesë must remain non-billable evidence in closeout snapshots");
assert.ok(closeoutUi.includes('const noChargeEvidence=!materialItem&&/pa pages[eë]/.test(kolaudNormalize(x.description||""));'),
  "historical material explicitly marked pa pagesë must remain non-billable evidence in A4/Excel closeout exports");
assert.doesNotMatch(closeoutWorker, /Number\(install42\.unit_price\)\+Number\(install43\.unit_price\)/,
  "installation closeout must not recompute the old two-position €58.40 amount");
assert.match(closeoutWorker, /const contractId=p\.contract_id\|\|null;[\s\S]*?if\(!contractId\)throw new Error\("Projekti nuk ka kontratë të lidhur\."\)/,
  "closeout must require the project's own contract and must not fall back to the global default contract");
assert.match(closeoutWorker, /savedContractItem=ci\.find\(\(c:any\)=>c\.id===m\?\.contract_item_id\)[\s\S]*?r\.match=m\?\.is_extra\?null:\(resolved\?\.id\|\|null\)/,
  "saved closeout mappings must be validated against the project's contract items before being used");
assert.match(closeoutWorker, /r\.match=m\?\.is_extra\?null/,
  "an explicitly marked extra position must not be auto-mapped back to a contract item");
assert.match(closeoutWorker, /LOT4-[\s\S]*?position_no/,
  "legacy LOT4 intervention positions must map only to the matching numbered contract item");
assert.match(closeoutWorker, /testSignalEvidence[\s\S]*?isNonBillableEvidence:testSignalEvidence[\s\S]*?non_billable_reason/,
  "explicitly non-billable splitter tests must be preserved as operational evidence in the closeout snapshot");
assert.match(closeoutWorker, /isNonBillableEvidence/,
  "patch cables must remain visible as non-billable evidence, not financial extras");
assert.match(closeoutWorker, /included_in_cable_laying/,
  "kapse/fundore and anchoring accessories must remain included in cable position 32.0");
assert.match(closeoutWorker, /is_non_billable_evidence/,
  "closeout snapshots must preserve the non-billable evidence classification");

console.log("PASS project closeout regression guards (historical imports, installation snapshots, unit-safe grouping, accessories and non-billable patch cables).");

const closeoutMigration = read("supabase/migrations/20261122200000_project_closeout_historical_billing_sync.sql");
assert.match(closeoutMigration, /evo_closeout_billing_entries_dirty/,
  "billing entry changes must mark the project closeout snapshot dirty");
assert.match(closeoutMigration, /evo_closeout_historical_imports_dirty/,
  "historical import changes must mark the project closeout snapshot dirty");
assert.match(closeoutMigration, /evo_closeout_historical_import_lines_dirty/,
  "historical import line changes must mark the project closeout snapshot dirty");
assert.match(read("supabase/migrations/20261202205000_strengthen_project_closeout_contract_guard.sql"), /r\.status IN \('pending','review_required'\)/,
  "projects cannot close while an intervention expense report needs review");
assert.match(closeoutMigration, /s.status = 'ready'[\s\S]*?s.refreshed_revision = s.source_revision/,
  "projects cannot close until their current closeout snapshot is ready");
assert.match(closeoutMigration, /REVOKE ALL ON FUNCTION public\.evo_closeout_mark_billing_entry\(\) FROM PUBLIC, anon, authenticated/i,
  "closeout trigger functions must not be executable by anon or authenticated users");

console.log("PASS closeout migration regression guards (source invalidation, review blockers, readiness gate, restricted trigger functions).");
const strictCloseoutGuard = read("supabase/migrations/20261202205000_strengthen_project_closeout_contract_guard.sql");
const productionCloseoutGuardCorrection = read("supabase/migrations/20261208190000_restore_project_closeout_contract_guard.sql");
assert.match(productionCloseoutGuardCorrection, /s\.contract_id = OLD\.contract_id/,
  "the staged Production correction must bind closeout readiness to the project's assigned contract");
assert.match(productionCloseoutGuardCorrection, /snapshot->'summary'->>'unmatched'/,
  "the staged Production correction must reject unmatched closeout rows");
assert.match(productionCloseoutGuardCorrection, /snapshot->'summary'->>'unpriced_or_conflicting'/,
  "the staged Production correction must reject missing/conflicting closeout prices");
assert.match(closeoutWorker, /unmatched=result\.filter\(\(r:any\)=>!r\.match&&!r\.isIncluded&&!r\.isNonBillableEvidence&&!r\.isMaterial\)/,
  "any unlinked closeout row, including a row marked extra, must keep the snapshot from ready status");
assert.doesNotMatch(closeoutWorker, /unmatched=result\.filter\(\(r:any\)=>!r\.match&&!r\.isIncluded&&!r\.isNonBillableEvidence&&!r\.isExtra\)/,
  "explicitly marked extra positions must not bypass the closeout readiness gate");
assert.match(strictCloseoutGuard, /s\.contract_id = OLD\.contract_id/,
  "project closure must require a closeout snapshot for the exact contract assigned to that project");
assert.match(strictCloseoutGuard, /snapshot->'summary'->>'unmatched'/,
  "project closure must reject snapshots containing unlinked/extra rows");
assert.match(strictCloseoutGuard, /snapshot->'summary'->>'unpriced_or_conflicting'/,
  "project closure must reject snapshots with missing or conflicting prices");
console.log("PASS strict project closeout guard (same project contract, no extras, no unresolved pricing).");
assert.match(closeoutWorker, /materialById=new Map\(materialCatalogRows\.filter\(\(x:any\)=>x\.category==="Materiali"\)/,
  "closeout must classify material rows using the official Materiali catalog, not free-text names");
assert.match(closeoutWorker, /is_material:!!r\.isMaterial,material_catalog_id:r\.materialCatalogId/,
  "closeout snapshot must retain material catalog identity separately from billable contract work");
console.log("PASS closeout material catalog regression guards (official material code/price and separate snapshot classification).");
assert.match(closeoutUi, /db\.functions\.invoke\("evo-project-closeout-worker",\{body:\{project_id:projectId\}\}\)/,
  "the director's final closeout action must refresh the current project snapshot before checking readiness");
assert.match(closeoutUi, /window\.__evoCloseoutExportedProjectId=projectId/,
  "the final project-close control must be enabled only after the official Excel export is initiated");
assert.match(app, /async function closeProject\(id\)[\s\S]*?window\.__evoCloseAfterExportProjectId=id[\s\S]*?financeSection="settlement";[\s\S]*?go\("finances"\)/,
  "the project list close action must route through closeout/export instead of directly completing the project");
assert.match(closeoutWorker, /db\.auth\.getUser\(bearer\)[\s\S]*?profile\?\.role==="admin"/,
  "on-demand closeout refresh must require an authenticated active administrator");
console.log("PASS project closure workflow regression guards (refresh snapshot, export first, admin-only on-demand refresh).");
assert.match(app, /displayPositions=\[\{__section:"MATERIALI"\}[\s\S]*?__section:"PUNËT KONTRAKTUALE"/,
  "project positions must remain separated into material and contract-work sections while the project is open");
assert.match(app, /projectMaterialForm[\s\S]*?source_catalog_id:item\.id,contract_item_id:null,code:item\.code,name:item\.name,category:"Materiali"/,
  "project material entries must use the official material catalog and must not be added as contract work");
assert.match(app, /TOTALI MATERIALI[\s\S]*?TOTALI PUNËT[\s\S]*?TOTALI I PROJEKTIT/,
  "official closeout Excel must show separate material, work, and project totals");
assert.match(app, /sourceCode=line=>line\.is_billable\?\(line\.work_code\|\|line\.item_code\|\|"—"\):\(line\.item_code\|\|line\.work_code\|\|"—"\)/,
  "official workbook material rows must display their original item code, while construction rows keep their work code");
assert.match(app, /TOTALI I PROJEKTIT",materialContractTotal\+workContractTotal,"",total/,
  "official closeout total must place realized value in the realized-total column");
console.log("PASS project open-view separation and official Excel totals regression guards.");
assert.match(app, /PAJISJE NDIHMËSE[\s\S]*?EVIDENCË OPERATIVE — PA FATURIM AUTOMATIK/,
  "included cable accessories and unresolved project positions must be shown in separate groups");
assert.match(app, /data-project-position-link-save[\s\S]*?contract_item_id:null,source_catalog_id:item\.id,code:item\.code,name:item\.name,unit:item\.unit,category:"Materiali"/,
  "an administrator must be able to explicitly link an unresolved project position to the official material catalog");
assert.match(closeoutUi, /unresolvedProjectPositions[\s\S]*?Pozicionet e planit pa raportim ruhen në projekt dhe nuk hyjnë në kolaudim[\s\S]*?if\(unlinkedRows\.length\|\|invalidPriceRows\.length\|\|invalidMaterialRows\.length\)/,
  "closeout Excel must be blocked while active project-plan positions remain unresolved");
assert.match(closeoutWorker, /rows\("project_positions"[\s\S]*?Number\(last\?\.source_revision\|\|0\)!==rev/,
  "final project closure must recheck unresolved positions from the database");
console.log("PASS project-position linking and unresolved closeout blocker regression guards.");






const defaultContractMigration = read("supabase/migrations/20261122192845_evo_contract_default_future_projects_only_20261122.sql");
const defaultContractSetup = read("supabase/migrations/20261118203000_evo_global_default_contract.sql");
assert.match(defaultContractSetup, /before insert on public\.projects[\s\S]*?evo_apply_default_contract_to_project/,
  "new projects must automatically inherit the configured global default contract");
assert.match(app, /async function loadDefaultContractSettings\(\)/,
  "administrators must have a visible EVO control for the default contract");
assert.match(app, /db\.rpc\("evo_set_default_contract"/,
  "the EVO contract selector must persist the selected default through the protected RPC");
assert.match(app, /Projektet ekzistuese e ruajnë kontratën me të cilën janë krijuar/,
  "the project UI must explain that existing projects keep their assigned contract");
assert.doesNotMatch(defaultContractMigration, /update public\.projects/i,
  "changing the global default must not rewrite existing project contracts");
assert.match(defaultContractMigration, /applies_to','new_projects_only'/,
  "the contract-default RPC must explicitly report that it applies only to future projects");
console.log("PASS global contract-default regression guards (new-project auto-link, admin selector, immutable existing project contracts).");
const reportsRoute = section(app, 'else if(page==="reports"){', 'else if(page==="finances"){');
assert.match(reportsRoute, /shell\("Raportet e punës",[\s\S]*?administratori\.",admin\(\)\?/ ,
  "the reports page must pass its action controls as the third shell argument without breaking JavaScript syntax");
console.log("PASS reports-page syntax regression guard (shell description and admin/worker actions remain in one valid call).");
assert.match(closeoutUi, /const contractId=project\?\.contract_id\|\|null/,
  "project closeout UI must use only the project's assigned contract");
assert.doesNotMatch(closeoutUi, /project\?\.contract_id\|\|cs\.data\?\.default_contract_id/,
  "project closeout UI must never fall back to the global default contract");
assert.match(closeoutUi, /savedContractItem=contractItems\.find\(c=>c\.id===saved\?\.contract_item_id\)/,
  "saved UI closeout mapping must be validated against the selected project's contract");
assert.match(closeoutUi, /category==="Materiali"[\s\S]*?materialCatalogItem/,
  "official catalog material rows must be classified separately from construction work");
assert.match(closeoutUi, /approvedExpenseTaskIds=new Set\(interventionReports\.filter\(x=>closedPriorityTaskIds\.has\(x\.priority_task_id\)\)/,
  "only closed tasks with approved new intervention reports may suppress legacy intervention rows");
assert.match(closeoutUi, /const mappedCandidates=codeMatch\?contractItems\.filter\(/,
  "project closeout UI must resolve LOT4 codes using exact decimal item codes or a unique integer-position match");
assert.match(closeoutUi, /mappedCandidates\.length===1\?mappedCandidates\[0\]:null/,
  "project closeout UI must leave ambiguous legacy position codes unresolved");
assert.doesNotMatch(closeoutUi, /codeMatch\[1\]\.split\("\."\)\[0\]/,
  "project closeout UI must never truncate a decimal LOT4 code to its parent position");
assert.match(closeoutWorker, /const mappedCandidates=codeMatch\?ci\.filter\(/,
  "background closeout worker must resolve LOT4 codes using exact decimal item codes or a unique integer-position match");
assert.match(closeoutWorker, /mappedCandidates\.length===1\?mappedCandidates\[0\]:null/,
  "background closeout worker must leave ambiguous legacy position codes unresolved");
assert.doesNotMatch(closeoutWorker, /codeMatch\[1\]\.split\("\."\)\[0\]/,
  "background closeout worker must never truncate a decimal LOT4 code to its parent position");
assert.match(closeoutUi, /nonBillableTestEvidence[\s\S]*?nonBillableReason/,
  "explicit test/signal evidence must remain visible as non-billable and must not be mislabeled as patch cable");
assert.match(closeoutUi, /invalidMaterialRows=materialRows\.filter/,
  "material positions without a verified catalog item/price must block official Excel export");
assert.match(closeoutUi, /unlinkedRows\.length\|\|invalidPriceRows\.length\|\|invalidMaterialRows\.length/,
  "official closeout Excel must be blocked when work is unmapped or has price conflicts");
assert.doesNotMatch(closeoutUi, /x\.contract\?\.position_no\|\|"SHTESË"/,
  "official closeout Excel must not emit an extra position outside the contract");
console.log("PASS closeout UI regression guards (project contract only, validated mappings, catalog material separation, no extras).");
assert.match(closeoutUi, /loadRevision=Number\(loadState\?\.source_revision\|\|0\)/,
  "closeout load must capture the source revision before reading project data");
assert.match(closeoutUi, /latestLoadState\?\.source_revision\|\|0\)!==loadRevision/,
  "closeout load must reject source changes while its report and billing data are being read");
assert.match(closeoutUi, /window\.__evoCloseoutLoadedRevision=loadRevision/,
  "the loaded project data must retain its source revision for export validation");
assert.match(closeoutUi, /window\.__evoCloseoutExportedRevision=Number\(exportState\.source_revision\)/,
  "the official Excel export must record the exact source revision it represents");
assert.match(closeoutUi, /Number\(state\.source_revision\)!==Number\(window\.__evoCloseoutExportedRevision\)/,
  "project closure must reject an Excel export made before the latest project change");
console.log("PASS closeout export freshness guards (stable read revision, exported revision, stale-export closure blocked).");

const vercelConfig = read("vercel.json");
assert.match(vercelConfig, /"key":\s*"Permissions-Policy"[\s\S]*?"value":\s*"camera=\(\), microphone=\(\), geolocation=\(\)"/,
  "EVO must permanently block browser geolocation");
const vercelJson = JSON.parse(vercelConfig);
for (const source of ["/", "/index.html", "/public-sw.js", "/manifest.json"]) {
  const rule = (vercelJson.headers || []).find(item => item.source === source);
  const headers = new Map((rule?.headers || []).map(item => [item.key.toLowerCase(), item.value]));
  assert.equal(headers.get("cdn-cache-control"), "no-store", source + " must bypass CDN caching");
  assert.equal(headers.get("vercel-cdn-cache-control"), "no-store", source + " must bypass Vercel CDN caching");
}
console.log("PASS GPS removal guard (browser geolocation remains blocked).");


const interventionExpenseApiForIntelligence = read("api/intervention-expenses.js");
assert.match(interventionExpenseApiForIntelligence, /require\("\.\.\/lib\/evo-intelligence\.cjs"\)/,
  "intervention expense validation must reuse the shared EVO intelligence engine");
assert.match(interventionExpenseApiForIntelligence, /normalizeUnit\(unit\) !== normalizeUnit\(catalogUnit\)/,
  "intervention expense unit validation must use the shared unit normalizer");
console.log("PASS shared intelligence integration guards (daily reports and intervention expense reports).");


const gponApiForIntelligence = read("api/gpon/reports.js");
assert.match(gponApiForIntelligence, /require\("\.\.\/\.\.\/lib\/evo-intelligence\.cjs"\)/,
  "GPON reporting must reuse the shared EVO intelligence engine");
assert.match(gponApiForIntelligence, /normalizeUnit\(x\.unit\|\|selected\.unit\)/,
  "GPON selected-position validation must use shared unit normalization");
assert.match(gponApiForIntelligence, /normalizeText\(item\.position_name\)/,
  "GPON duplicate detection must use shared text normalization");
assert.match(gponApiForIntelligence, /normalizeUnit\(unit\)/,
  "GPON aggregation/export keys must use shared unit normalization");
console.log("PASS shared intelligence integration guards (daily, intervention and GPON modules).");

assert.ok(gponApiForIntelligence.includes(String.raw`sc\s*\/\s*upc`),
  "GPON technical canonicalization must preserve slash-delimited SC/UPC tokens");

assert.ok(closeoutUi.includes('noChargeEvidence=!materialItem&&/pa pages[eë]/'),
  "closeout UI must classify explicitly no-charge historical material as operational evidence");
assert.ok(closeoutUi.includes('rows.filter(r=>r.isMaterial&&!r.isNonBillableEvidence)'),
  "no-charge historical material evidence must not enter the billable material export");
assert.ok(closeoutWorker.includes('noChargeEvidence=!materialItem&&/pa pages[eë]/'),
  "server closeout snapshot must apply the same no-charge evidence rule");
console.log("PASS no-charge historical material classification guards (UI, server snapshot, export separation).");

assert.match(closeoutUi, /id="kolaudPrint"/,
  "project closeout must offer a dedicated A4 print action");
assert.match(closeoutUi, /popup\.document\.write/);
assert.match(closeoutUi, /@page\{size:A4 landscape/);
console.log("PASS A4 closeout print guards (separate printable report, A4 layout, Excel remains official).");


const projectInterventionView = section(app, 'async function renderProjectInterventions(projectId,root){', 'async function openGponExpansion(projectId){');
assert.ok(projectInterventionView.includes('const linkedReportTaskIds=new Set(reportByTaskId.keys())'),
  "a project's completed intervention reports must bring their source task into that project's intervention register");
assert.ok(projectInterventionView.includes('return linkedReportTaskIds.has(task.id)'),
  "completed intervention tasks must appear under the project selected by the worker");
assert.ok(projectInterventionView.includes('isInterventionInbox&&report&&report.project_id!==projectId'),
  "completed interventions routed to a real project must not remain duplicated in the generic intervention inbox");
assert.ok(app.includes('locationAliases=String(project.location||"").split(/[,;|]+/)'),
  "worker completion project inference must recognize individual comma-separated subproject locations");
console.log("PASS intervention-to-project linkage and sublocation inference regression guards.");


const dailyReportIntelligence = read("assets/evo-report-intelligence.js");
const dailyReportIntelligenceMigration = read("supabase/migrations/20261206211946_evo_daily_report_intelligence_20261206.sql");
const dailyReportIntelligenceConstraints = read("supabase/migrations/20261206212109_evo_daily_report_intelligence_constraints_20261206.sql");
const dailyReportUnitMigration = read("supabase/migrations/20261206213253_evo_report_unit_normalization_20261206.sql");
const dailyReportManagementApi = read("api/workers/manage.js");
assert.match(reportApi, /reportIntelligence\.parse\(description,\s*mappedPositions,\s*priceByPosition\)/,
  "daily free-text reports must use the contract-aware shared intelligence parser");
const dailyReportForm = section(app, "async function formReport(){", "function formWorker(){");
assert.match(dailyReportForm, /items:\[\]/,
  "worker daily report submission must send free text without forcing catalogue line items");
assert.doesNotMatch(dailyReportForm, /ri-position|reportitems|parseEvoConstructionWork/,
  "worker report UI must not impose legacy position selectors or a second client parser");
assert.match(reportApi, /evo_work_report_intelligence_items/,
  "daily parsed lines must be persisted separately from billable work-report items");
assert.match(reportApi, /contract_item_code/,
  "daily intelligence must map descriptions to official contract item codes");
assert.match(reportApi, /parsedIntelligenceLines\.some\(line => line\.match_status !== "matched"\)/,
  "incomplete free-text classification must never publish a partial financial total");
assert.match(dailyReportIntelligence, /expectedContractCode/,
  "cable classification must resolve through official contract item codes, not guessed labels");
assert.match(dailyReportIntelligence, /return range\?"29\."\+range:null/,
  "duct pulling must map only when fibre range and operation are known");
assert.match(dailyReportIntelligence, /return range\?"30\."\+range:null/,
  "cable blowing must map only when fibre range and operation are known");
assert.match(dailyReportIntelligence, /return range\?"31\."\+range:null/,
  "ordinary cable laying must map only when fibre range and operation are known");
assert.match(dailyReportIntelligence, /const aerial=has\([\s\S]*?if\(aerial\)return "32\.0"/,
  "ADSS must map to aerial position 32.0 only when aerial/pole installation is explicitly stated");
assert.match(dailyReportIntelligence, /const duct=has\([\s\S]*?if\(duct&&pulled\)return range\?"29\."\+range:null/,
  "ADSS pulled through ducts must map to position 29.x, never the aerial or gallery position");
assert.match(dailyReportIntelligence, /const gallery=has\([\s\S]*?if\(gallery&&!duct\)return range\?"31\."\+range:null/,
  "ADSS indoor/gallery laying without duct pulling must map to position 31.x");
assert.match(dailyReportIntelligence, /ADSS without a stated installation method must be reviewed/,
  "ADSS without an explicit installation method must remain unresolved instead of being guessed");
assert.match(intelligenceTests, /contract_item_code/ ,
  "daily intelligence tests must exercise the real contract code mapping");
assert.match(dailyReportManagementApi, /evo_resolve_work_report_intelligence_item/,
  "ambiguous daily report lines must be resolved through the protected server-side transaction");
assert.match(app, /cache\.intelligenceItems/,
  "daily report intelligence lines must be visible in EVO report views");
assert.match(app, /resolveWorkReportIntelligenceItem/,
  "the director must be able to resolve an ambiguous line against the active contract");
assert.match(app, /reportUnitKey\(p\.unit\)===reportUnitKey\(line\.unit\)/,
  "manual resolution choices must be filtered to the report line's unit");
assert.match(app, /unresolved\.length/,
  "EVO must prevent approval while report intelligence lines remain unresolved");
assert.match(dailyReportIntelligenceMigration, /enable row level security/i,
  "parsed report line details must be protected by RLS");
assert.match(dailyReportIntelligenceMigration, /evo_block_unresolved_intelligence_before_approval/,
  "the database must block approval while any parsed line requires review");
assert.match(dailyReportIntelligenceMigration, /evo_resolve_work_report_intelligence_item/,
  "manual line resolution must be atomic and server-only");
assert.match(dailyReportIntelligenceMigration, /'intelligence_items'/,
  "monthly report archive must preserve parsed intelligence line history");
assert.match(dailyReportIntelligenceMigration, /evo_enrich_work_reports_archive_intelligence/,
  "monthly archive inserts must retain parsed intelligence lines before source reports are cleared");
assert.match(dailyReportIntelligenceConstraints, /material_never_billable/,
  "material lines must be constrained from carrying contract prices");
assert.match(dailyReportIntelligenceConstraints, /work_requires_price/,
  "billable work lines must always carry an exact contract price snapshot");
assert.match(dailyReportUnitMigration, /evo_normalize_report_unit/,
  "admin resolution must normalize every unit supported by the active contract");
assert.match(dailyReportUnitMigration, /unit = v_contract_item\.unit/,
  "resolved work entries must use the exact signed contract unit");
assert.match(reportApi, /line\.item_type === "material" \? null/,
  "recognised material lines must not retain contract price mappings");
assert.match(app, /legacyAudit/,
  "legacy reports with incomplete contract totals must be visibly flagged without backfilling them");
console.log("PASS daily report intelligence regression guards (contract-only parsing, review gate, admin resolution, RLS and monthly archive).");
