"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const allow = app.match(/function evoWorkerCanOpenPage\(target\)\s*\{([\s\S]*?)\n\}/);
assert.ok(allow, "worker page authorization allowlist must exist");
for (const page of ["dashboard", "installations", "reports", "annualleave"]) {
  assert.ok(allow[1].includes('"'+page+'"'), "worker must retain "+page);
}
assert.ok(!allow[1].includes('"projects"'), "worker daily panel must not expose projects");
assert.ok(!allow[1].includes('"priorities"'), "worker daily panel must not expose priorities or interventions");
for (const page of ["positions", "workers", "finances", "buildingbook", "materials", "terms", "guidelines", "core", "gpon"]) {
  assert.ok(!allow[1].includes('"'+page+'"'), "worker must not access "+page);
}
const projectTable = app.match(/function projectTable\(\)[\s\S]*?window\.deleteProjectFromAdmin/);
assert.ok(projectTable, "project table implementation must exist");
assert.match(projectTable[0], /p\.status!==\"archived\"/,
  "worker project list must be limited to non-archived projects");
assert.doesNotMatch(projectTable[0], /unit_price|contract_item_id|Çmimi|€/,
  "worker project list must not expose contract prices or financial values");
assert.doesNotMatch(html, /<button[^>]*data-page="projects"/,
  "the retired project shortcut must remain absent from navigation");
assert.doesNotMatch(html, /data-page="positions"|data-page="priorities"|Detyrat prioritare|Katalogu i pozicioneve/,
  "the retired catalog and priority task modules must be absent from navigation");

assert.match(html, /id="evoMobileNav"[^>]*>[\s\S]*?data-page="dashboard"[\s\S]*?data-page="installations"[\s\S]*?data-page="reports"[\s\S]*?id="evoMoreNav"/);
const workerPanelCss = fs.readFileSync(path.join(root, "assets/evo-one.css"), "utf8");
assert.match(workerPanelCss, /#app\[data-role="worker"\] #evoMobileNav\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important\}/,
  "worker-only minimal panel styles must remain in the consolidated EVO ONE stylesheet");

const workerGuidelinesStart = app.indexOf("async function loadWorkerGuidelines(){");
const workerGuidelinesEnd = app.indexOf("function workerPremiumDashboardHtml(){", workerGuidelinesStart);
assert.ok(workerGuidelinesStart >= 0 && workerGuidelinesEnd > workerGuidelinesStart,
  "worker guidelines loader must remain available");
const workerGuidelines = app.slice(workerGuidelinesStart, workerGuidelinesEnd);
assert.match(workerGuidelines, /const today=new Intl\.DateTimeFormat\("en-CA",\{timeZone:"Europe\/Belgrade"/,
  "worker guidelines must retain the Pristina-timezone date used to filter active notices");
assert.ok(workerGuidelines.includes("replace(/\\s+/g,\" \")"),
  "worker guideline duplicate detection must normalize actual whitespace");
const workerDashboardStart = app.indexOf("function workerPremiumDashboardHtml(){");
const workerDashboardEnd = app.indexOf("async function ensureEvoJsZip", workerDashboardStart);
assert.ok(workerDashboardStart >= 0 && workerDashboardEnd > workerDashboardStart,
  "the integrated worker dashboard must remain the single dashboard entry point");
const workerDashboard = app.slice(workerDashboardStart, workerDashboardEnd);
for (const section of ["Instalimet e mia", "Raporti ditor", "Projektet aktive"]) {
  assert.ok(workerDashboard.includes(section), "worker dashboard must include " + section);
}
assert.doesNotMatch(workerDashboard, /todayReports\.length|Shiko raportet e mia/,
  "workers may submit reports but must not see a report history or sent-report count");
assert.ok(workerDashboard.includes("Arkivi dhe historiku menaxhohen vetëm nga administratori."),
  "worker dashboard must clearly route report history to the administrator only");
assert.doesNotMatch(workerDashboard, /evo-worker-tasks|data-priority-claim|data-priority-action|Detyrat prioritare/,
  "priority tasks must not appear in the worker dashboard");
assert.ok(app.includes('v.innerHTML=workerPremiumDashboardHtml();\n   await loadWorkerGuidelines();'),
  "the worker dashboard must render without priority task handlers");
assert.ok(workerDashboard.includes("go(\\'installations\\')") && workerDashboard.includes("go(\\'reports\\')"),
  "worker dashboard actions must reuse the existing installations and reports routes");
assert.ok(workerDashboard.includes("Dërgo raportin</button></article>"),
  "each active project must retain its send-report action and valid HTML structure");
assert.ok(!workerDashboard.includes('<button type="button" </article>'),
  "active project cards must not contain an unclosed button");
assert.ok(workerDashboard.includes("split(/\\s+/)"),
  "worker greeting must split names using actual whitespace");
assert.equal((workerDashboard.match(/id="evo-worker-guidelines-title"/g) || []).length, 1,
  "worker guidelines must not be duplicated in the dashboard");

assert.doesNotMatch(html, /data-page="diary"|Ditari Ndërtimor/,
  "the unused construction diary must not appear in navigation");
assert.match(app, /if\(String\(p\|\|\"\"\)===\"diary\"\)p=\"dashboard\"/,
  "direct diary links must redirect to the dashboard");
assert.doesNotMatch(app, /async function renderConstructionDiary\(/,
  "the unused construction diary renderer must be removed");

const directorSummaryStart = app.indexOf("function directorPremiumSummaryHtml(){");
const directorSummaryEnd = app.indexOf("function workerWelcomeHtml(){", directorSummaryStart);
assert.ok(directorSummaryStart >= 0 && directorSummaryEnd > directorSummaryStart, "director dashboard renderer must exist");
const directorSummary = app.slice(directorSummaryStart, directorSummaryEnd);
assert.doesNotMatch(directorSummary, /openEvoContractSettings|Kontratat &amp; çmimet/, "contract and price management must not be promoted from the director dashboard");
assert.doesNotMatch(app, /work_positions|project_positions|function positionTable\(|function formPosition\(/,
  "the retired work-position catalogue must no longer be queried or rendered");
assert.doesNotMatch(app, /Pozicionet e punës|Shto pozicion nga katalogu|Pozicione në katalog/,
  "the retired position catalogue must not appear in project or dashboard UI");

assert.doesNotMatch(html, /<button[^>]*id="evoContractShortcut"|title="Kontratat dhe çmimet"/,
  "the contract and price shortcut button must be absent from the application header");
assert.doesNotMatch(app, /loadDefaultContractSettings|openEvoContractSettings|evoContractShortcut/,
  "the retired contract settings shortcut must not remain callable from the application");
assert.match(app, /finances:"Shpenzimet"/, "the retained internal finance page must be labelled Shpenzimet");
assert.ok(html.includes('data-page="finances"') && html.includes("<span>Shpenzimet</span>"),
  "the visible administrator navigation must use the Shpenzimet label");
assert.doesNotMatch(html, /Raportet financiare/,
  "the retired project-finance label must not remain in the navigation");
assert.ok(!app.includes("function dashboardProjectsHtml("),
  "the unused project finance dashboard must be removed");
assert.ok(!app.includes("async function loadLot4Catalog("),
  "the unused contract-price catalogue loader must be removed");


const reportApi = fs.readFileSync(path.join(root, "api/reports.js"), "utf8");
assert.match(reportApi, /const suppliedWorkLocation = String\(body\.work_location \|\| ""\)\.trim\(\)/,
  "worker report API must accept and normalize a plain-text work location");
assert.match(reportApi, /if \(!projectId && !isWorker\)/,
  "worker daily reports must not infer or depend on a project");
assert.match(reportApi, /work_location: workLocation/,
  "worker report location or administrator-completion placeholder must be saved with the report");

const workerApi = fs.readFileSync(path.join(root, "api/workers/manage.js"), "utf8");
const termsEvidence = workerApi.match(/if\(body\.action===\"work_terms_evidence\"\)\s*\{([\s\S]*?)\n\s*\}/);
assert.ok(termsEvidence, "worker terms evidence route must exist");
assert.match(termsEvidence[1], /termsProfile\.role!==\"admin\"/);
assert.match(termsEvidence[1], /requireEvoOwner\(userData\.user\.id,\s*res\)/,
  "terms evidence must require the verified EVO owner, not only the admin role");


const dailyReportStart = app.indexOf("async function formReport(){");
const dailyReportEnd = app.indexOf("function formWorker(){", dailyReportStart);
assert.ok(dailyReportStart >= 0 && dailyReportEnd > dailyReportStart, "daily report form must remain available to workers");
const dailyReportForm = app.slice(dailyReportStart, dailyReportEnd);
assert.doesNotMatch(dailyReportForm, /<input[^>]+name="work_location"[^>]+required/,
  "worker daily report location must remain optional");
assert.match(dailyReportForm, /<textarea[^>]+name="description"/,
  "worker daily report must expose one free-text description field");
assert.doesNotMatch(dailyReportForm, /<select|type="date"|name="project_id"|name="project_subproject_id"/,
  "worker daily report must not expose project, subproject, or date controls");
assert.doesNotMatch(dailyReportForm, /workLocation\.length<2|name="work_location"[^>]*required/,
  "location is optional and must not block a worker from sending a report");
assert.match(dailyReportForm, /project_id:null,project_subproject_id:null,report_date:today,work_location:workLocation/,
  "daily report may include a plain-text location without requiring it");
assert.doesNotMatch(dailyReportForm, /EVO i analizon raportin|Nuk ke nevojë të zgjedhësh pozicione|Raportet e dërguara/,
  "internal processing explanations and report archive copy must not appear in the worker form");
const reportsRouteStart = app.indexOf('else if(page==="reports"){');
const reportsRouteEnd = app.indexOf('else if(page==="buildingbook"){', reportsRouteStart);
assert.ok(reportsRouteStart >= 0 && reportsRouteEnd > reportsRouteStart, "daily reports route must remain available");
const reportsRoute = app.slice(reportsRouteStart, reportsRouteEnd);
assert.match(reportsRoute, /if\(admin\(\)\)\{go\("dashboard"\);return\}/,
  "administrator report archive route must redirect to the dashboard");
assert.doesNotMatch(reportsRoute, /reportArchiveHtml|renderReportArchive|loadMonthlyReportArchives/,
  "the retired administrator report archive must not be rendered");
assert.match(reportsRoute, /formReport\(\)/,
  "workers must retain the daily report submission form");
assert.match(app, /if\(admin\(\)&&String\(p\|\|""\)==="reports"\)p="dashboard"/,
  "direct administrator links to the retired report archive must redirect safely");
const shellCss = fs.readFileSync(path.join(root, "assets/evo-shell.css"), "utf8");
assert.match(shellCss, /#app\[data-role="admin"\].*data-page="reports".*display:none/,
  "the retired report archive must be hidden from administrator navigation");
assert.doesNotMatch(html, /data-page="positions"|Katalogu i pozicioneve/,
  "the retired position catalogue must remain absent from visible navigation");

console.log("PASS EVO worker minimal panel access and navigation guard");

const operationalApprovalMigration = fs.readFileSync(path.join(root,
  "supabase/release_candidates/2026-12-26/20261226223000_evo_work_report_operational_approval.sql"), "utf8");
for (const [trigger, table] of [
  ["aaa_evo_work_report_contract_mapping_guard", "work_reports"],
  ["evo_work_report_contract_approval_guard", "work_reports"],
  ["evo_work_report_item_contract_link", "work_report_items"],
  ["trg_set_report_item_unit_price", "work_report_items"],
  ["evo_work_reports_sync_billing", "work_reports"],
  ["evo_work_report_items_sync_billing", "work_report_items"],
  ["evo_diary_capture_work", "work_reports"],
  ["evo_diary_capture_work_items", "work_report_items"],
  ["evo_diary_capture_gpon", "evo_gpon_reports"],
  ["evo_diary_capture_gpon_items", "evo_gpon_report_items"],
  ["evo_diary_capture_text", "evo_project_text_reports"],
  ["evo_diary_capture_text_items", "evo_project_text_report_items"]
]) {
  assert.ok(operationalApprovalMigration.toLowerCase().includes(
    "drop trigger if exists " + trigger + " on public." + table),
    "operational report release must disable legacy trigger " + trigger);
}
assert.ok(operationalApprovalMigration.includes("drop trigger if exists evo_billing_refresh_work_report_total on public.evo_billing_entries"));
assert.ok(operationalApprovalMigration.includes("drop trigger if exists zzz_evo_work_report_refresh_total on public.work_reports"));
assert.ok(!/delete\\s+from|truncate/i.test(operationalApprovalMigration),
  "the operational report migration must preserve historical rows");
assert.ok(!/drop trigger[^;]*construction_book/i.test(operationalApprovalMigration),
  "the separate Construction Book synchronization must remain intact");
