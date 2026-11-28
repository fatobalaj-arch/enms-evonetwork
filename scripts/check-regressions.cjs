"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const indexHtml = read("index.html");
const reportItemPricePrivacy = read("supabase/migrations/20261128175949_revoke_work_report_item_price_reads_20261128.sql");
const installationCatalogCleanup = read("RECOVERY/PR135-MIGRATION-VERSION-RECONCILIATION/archived-superseded-pending-20261128191000_deactivate_separate_installation_catalog_entries.sql");
assert.match(installationCatalogCleanup, /set is_active = false[\s\S]*?code in \('7', 'LOT4-43'\)/i,
  "standalone installation components must remain hidden from the worker work-report catalog");
const rahovicaAccessoryLink = read("supabase/migrations/20261128192000_link_rahovica_aerial_accessories_to_cable_contract.sql");
assert.match(rahovicaAccessoryLink, /ci\.item_code = '32\.0'[\s\S]*?ci\.unit = 'metër'/,
  "Rahovica aerial accessories must be traceable to cable contract position 32.0");
assert.match(rahovicaAccessoryLink, /unit_price = null,[\s\S]*?approved_unit_price = null/,
  "included cable accessories must not receive a separate per-piece price");
assert.match(rahovicaAccessoryLink, /'FUNDORE'[\s\S]*?'KAPSE FLAT'[\s\S]*?'PAJISJE ANKORUESE ADSS'[\s\S]*?'PAJISJE ANKORUESE PËR FLET'/,
  "the accessory contract-link migration must cover the four approved Rahovica accessory positions");
assert.match(reportItemPricePrivacy, /revoke select on table public\.work_report_items[\s\S]*?from anon, authenticated, public/i,
  "workers must not regain table-wide SELECT access to report items");
assert.match(reportItemPricePrivacy, /revoke select\s*\(unit_price, contract_item_id\)[\s\S]*?from anon, authenticated, public/i,
  "workers must not regain SELECT access to report-item prices or contract links");
assert.match(reportItemPricePrivacy, /grant select\s*\([\s\S]*?quantity[\s\S]*?description[\s\S]*?created_at[\s\S]*?\) on table public\.work_report_items to authenticated/i,
  "workers must retain only the safe report-item detail columns");
assert.equal((indexHtml.match(/<style\b/gi) || []).length, 1,
  "EVO index.html must keep all CSS in one consolidated style block");
assert.equal((indexHtml.match(/<\/style\s*>/gi) || []).length, 1,
  "EVO index.html must close its single consolidated style block");
assert.match(indexHtml, /EVO HEADER — one clean source of truth/,
  "EVO must retain one rebuilt responsive header section");
assert.doesNotMatch(indexHtml, /header\.top\.evo-global-header|#app>\.top\.evo-global-header|evo-header-redesign-v1|evo-login-cleanup-fix-v1|Consolidated style block [1-5]/,
  "EVO must not reintroduce the legacy layered header CSS");
const priorityClaimBootstrap = read("supabase/migrations/20261111000100_evo_priority_task_exclusive_claim.sql");
assert.ok(priorityClaimBootstrap.includes("create table if not exists public.evo_priority_tasks"),
  "priority-task claim migration must bootstrap its base table before ALTER on clean replay");
assert.ok(priorityClaimBootstrap.includes("create table if not exists public.evo_priority_task_updates"),
  "priority-task claim migration must bootstrap worker assignment rows before claim RPC creation");
assert.ok(priorityClaimBootstrap.includes("set search_path=\x27\x27"),
  "priority-task claim RPC must remain hardened even when the later applied hardening migration is skipped on upgrade");

const rahovicaAnchorNormalization = read("supabase/migrations/20261114223000_normalize_rahovica_gpon_anchor_positions.sql");
assert.ok(rahovicaAnchorNormalization.includes("upper(btrim(position_name))='FUNDORE'"),
  "Rahovica anchor normalization must recognize existing Fundore aliases case-insensitively and avoid double-counting");
assert.doesNotMatch(rahovicaAnchorNormalization, /a6fa09f9-08b7-4808-8c2d-4c16b2930f92|93bfa4dc-abd6-4165-a65f-fc4486e12493|18cb8710-a64a-4a7f-8b4b-efb5393f3ed5|9c45105f-5f3b-445e-ab91-3fcdd7aa6e88/i,
  "Rahovica anchor normalization must resolve generated catalog IDs dynamically, not hard-code UUIDs");

const rahovicaAccessoryContractLink = read("supabase/migrations/20261128192000_link_rahovica_aerial_accessories_to_cable_contract.sql");
assert.ok(rahovicaAccessoryContractLink.includes("ci.item_code = '32.0'") &&
  rahovicaAccessoryContractLink.includes("unit_price = null") &&
  rahovicaAccessoryContractLink.includes("approved_unit_price = null"),
  "Rahovica aerial accessories must link to included contract item 32.0 without separate unit pricing");
assert.ok(["FUNDORE","KAPSE FLAT","PAJISJE ANKORUESE ADSS","PAJISJE ANKORUESE PËR FLET"].every(name => rahovicaAccessoryContractLink.includes(name)),
  "all four aerial accessory position types must receive the included contract mapping");

const dynamicAccessoryPricing = read("supabase/migrations/20261128193000_resolve_included_aerial_accessories_by_project_contract.sql");
assert.match(dynamicAccessoryPricing, /ci\\.contract_id = v_project_contract_id[\\s\\S]*?ci\\.item_code = '32\\.0'[\\s\\S]*?ci\\.unit/ ,
  "included accessories must resolve item 32.0 from the project's assigned contract");
assert.match(dynamicAccessoryPricing, /new\\.unit_price := null;[\\s\\S]*?new\\.approved_unit_price := null;/,
  "included accessories must not receive a separate unit or approved price");
assert.doesNotMatch(dynamicAccessoryPricing, /a40660b1-d9f6-461a-b1a1-9b201d3d577a/i,
  "contract accessory inclusion must not depend on a generated contract-item UUID");

const app = read("assets/app.js");
const installationApi = read("api/installations.js");
const gponApi = read("api/gpon/reports.js");
assert.ok(gponApi.includes('const key=normalizeItemKey(item.position_name)+"|"+normalizeItemKey(item.unit)'),
  "GPON report must reject duplicate canonical position names across aliases");
assert.ok(gponApi.includes('replace(/[\\u0300-\\u036f]/g,"")')&&gponApi.includes('replace(/\\s+/g," ")'),
  "GPON duplicate normalization must remove diacritics and collapse whitespace correctly");
assert.ok(installationApi.includes("if(b.export_ack!==true)"),
  "installation reset API must require final-export acknowledgement");
assert.ok(installationApi.includes("(completedCount||0)<140"),
  "installation reset API must enforce the 140-completed threshold");
assert.ok(installationApi.includes("(activeWork||0)>0"),
  "installation reset API must block while work is claimed or in progress");
assert.ok(installationApi.includes('p_export_ack:true'),
  "installation reset API must pass export acknowledgement to the atomic RPC");
const atomicResetMigration = read("supabase/migrations/20261128180000_evo_installation_reset_atomic_safety.sql");
assert.ok(atomicResetMigration.includes("drop function if exists public.evo_reset_installations_cycle(uuid, text);"),
  "atomic reset migration must remove the unsafe legacy two-argument RPC");
assert.ok(atomicResetMigration.includes("lock table\n    public.evo_installation_batches,\n    public.evo_installations,\n    public.evo_installation_entries,\n    public.evo_installation_events\n  in exclusive mode;"),
  "atomic reset must lock batches, installations, entries and events in one transaction");
assert.ok(atomicResetMigration.includes("if v_completed < 140 then"),
  "atomic reset must recheck the 140-completed threshold under locks");
assert.ok(atomicResetMigration.includes("where status in ('claimed', 'in_progress');"),
  "atomic reset must reject active claimed or in-progress work under locks");
assert.ok(atomicResetMigration.includes("if p_export_ack is distinct from true then"),
  "atomic reset RPC must require the final export acknowledgement");

const interventionEventMigration = read("supabase/migrations/20261128183000_evo_priority_task_claim_completion_event_log.sql");
assert.ok(interventionEventMigration.includes("public.claim_evo_priority_task") &&
  interventionEventMigration.includes("public.evo_priority_task_events") &&
  interventionEventMigration.includes("'claimed',null"),
  "priority-task claim must append its audit event atomically");
assert.ok(interventionEventMigration.includes("public.evo_complete_intervention_report") &&
  interventionEventMigration.includes("'completed','active'"),
  "priority-task completion must append its audit event atomically");
assert.ok(interventionEventMigration.includes("grant execute on function public.claim_evo_priority_task(uuid, uuid) to service_role") &&
  interventionEventMigration.includes("grant execute on function public.evo_complete_intervention_report(uuid, uuid, uuid, text, jsonb) to service_role"),
  "claim and completion RPCs must remain service-role-only");

assert.ok(app.includes('book_append_sheet(wb,ars,"Të papërfunduara")'),
  "final workbook must preserve non-completed installations before reset");
assert.match(app, /async function exportCompletedInstallationsExcel/,
  "admin must have a final completed-installations Excel export");
assert.match(app, /id="exportCompletedInstallationsBtn"/,
  "installation batch panel must expose the final Excel export");
assert.match(app, /if\(completed<140\)/,
  "installation cycle reset must require 140 completed installations");
assert.match(app, /if\(activeWork\)/,
  "installation reset must block while active work remains");
assert.ok(app.includes("export_ack:true"),
  "installation reset request must send the export acknowledgement");
assert.match(app, /installationResetAck/,
  "destructive installation reset must require explicit export acknowledgement");
assert.match(app, /Instalime të kryera/,
  "final installation workbook must include a completed-installations sheet");
assert.ok(app.includes("contractLinkedItems=items.filter(i=>i.contract_item_id"),
  "legacy report value fallback must only count contract-linked items");
assert.ok(app.includes("Vlera e kontratës (snapshot)"),
  "report list must label the stored contract snapshot value");
const migration = read("supabase/migrations/20261120121504_intervention_archive_and_fdb_piece_tariff.sql");
const reconcile = read("supabase/migrations/20261120121558_reconcile_historical_fdb_intervention_position.sql");
const fdbApproval = read("supabase/migrations/20261122195000_allow_intervention_fdb_legacy_tariff_approval.sql");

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
assert.match(dashboardRender, /else if\(page==="priorities"\)\{\s*renderPriorityTasks\(\);/,
  "the interventions page must render the shared three-stage intervention register");
assert.match(app, /if\(p==="dashboard"\)p="priorities"/,
  "the old dashboard route must open the interventions register as the first page");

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
assert.match(kolaudim, /contractItemId\+"\|"+unitKey/,
  "closeout grouping must preserve unit boundaries for contract-linked positions");
assert.match(kolaudim, /isNonBillableEvidence/,
  "patch cables must remain visible as non-billable evidence, not financial extras");
assert.match(kolaudim, /included_in_cable_laying|Përfshirë në pozicionin 32\.0/,
  "kapse/fundore accessories must remain separate evidence included in cable position 32.0");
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
assert.match(dashboardInterventions, /data-intervention-close-form/,
  "workers must retain the intervention completion/report form");
assert.match(dashboardInterventions, /Merr përsipër/,
  "the worker claim action label must remain available");
assert.match(dashboardInterventions, /Ruaj raportin dhe mbyll intervenimin/,
  "the worker completion action must remain available");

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

const closeoutWorker = read("supabase/functions/evo-project-closeout-worker/index.ts");
assert.match(closeoutWorker, /evo_historical_work_imports[\s\S]*?evo_historical_work_import_lines/,
  "automatic project closeout must include posted historical PDF import lines");
assert.match(closeoutWorker, /evo_billing_entries[\s\S]*?source_module.*installation[\s\S]*?billing_status.*posted/,
  "automatic project closeout must use posted installation billing snapshots");
assert.match(closeoutWorker, /const unitKey=unit\(x\.unit\),key=x\.contractItemId\?[\s\S]*?\|\"\+unitKey/,
  "closeout grouping must preserve unit boundaries when contract positions are shared");
assert.doesNotMatch(closeoutWorker, /Number\(install42\.unit_price\)\+Number\(install43\.unit_price\)/,
  "installation closeout must not recompute the old two-position €58.40 amount");
assert.match(closeoutWorker, /r\.match=m\?\.is_extra\?null/,
  "an explicitly marked extra position must not be auto-mapped back to a contract item");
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
assert.match(closeoutMigration, /r.status IN ('pending','review_required')/,
  "projects cannot close while an intervention expense report needs review");
assert.match(closeoutMigration, /s.status = 'ready'[\s\S]*?s.refreshed_revision = s.source_revision/,
  "projects cannot close until their current closeout snapshot is ready");
assert.match(closeoutMigration, /REVOKE ALL ON FUNCTION public.evo_closeout_mark_billing_entry() FROM PUBLIC, anon, authenticated/i,
  "closeout trigger functions must not be executable by anon or authenticated users");

console.log("PASS closeout migration regression guards (source invalidation, review blockers, readiness gate, restricted trigger functions).");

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
