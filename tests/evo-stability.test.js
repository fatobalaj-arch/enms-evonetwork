const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const app = fs.readFileSync("assets/app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const sw = fs.readFileSync("public-sw.js", "utf8");
const appAssetVersion = html.split("/assets/app.js?v=")[1]?.split('"')[0];

test("startup bridge does not export retired report handlers", () => {
  assert.doesNotMatch(app, /\b(?:showRecentReport|reviewRecentReport)\b/, "removed legacy report handlers must not abort application initialization");
});


function getTodaySummarySource() {
  const start = app.indexOf("function directorTodayWorkSummaryHtml(){");
  const end = app.indexOf("function directorTodayInstallationActivityHtml(){", start);
  assert.ok(start >= 0 && end > start, "daily work summary function must exist");
  return app.slice(start, end).trim();
}

test("director dashboard includes today's daily work summary and its responsive styles", () => {
  assert.equal((app.match(/function directorTodayWorkSummaryHtml\(\)\{/g) || []).length, 1);
  assert.ok(app.includes("directorTodayWorkSummaryHtml()+"), "summary must render on the director dashboard");
  assert.ok(html.includes(".evo-today-work-summary{"), "daily summary component styles must be present");
  assert.ok(html.includes("@media(max-width:600px)"), "summary must adapt to mobile");
});

test("daily summary keeps catalog positions separate and excludes intervention reports", () => {
  const context = {
    cache: {
      reports: [
        { id: "r1", report_date: "2026-12-02", worker_id: "w1", project_id: "p1", status: "pending", created_at: "2026-12-02T08:00:00Z" },
        { id: "r2", report_date: "2026-12-02", worker_id: "w1", project_id: "p1", status: "approved", created_at: "2026-12-02T09:00:00Z", source_intervention_task_id: "task-1", description: "Intervenim që nuk duhet të hyjë në përmbledhje" }
      ],
      items: [
        { id: "i1", report_id: "r1", position_id: "pos-a", quantity: 3, unit: "m" },
        { id: "i2", report_id: "r1", position_id: "pos-b", quantity: 5, unit: "m" },
        { id: "i3", report_id: "r1", position_id: "pos-a", quantity: null, unit: "m" }
      ],
      positions: [
        { id: "pos-a", code: "32.0", name: "Kabllo optike", unit: "m" },
        { id: "pos-b", code: "33.0", name: "Kabllo optike", unit: "m" }
      ],
      historyPositions: [],
      profiles: [{ id: "w1", full_name: "Punëtor Test" }],
      projects: [{ id: "p1", name: "Projekt Test" }]
    },
    reportArchiveToday: () => "2026-12-02",
    esc: value => String(value ?? "").replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch])),
    refresh: () => {}
  };
  const render = vm.runInNewContext("(" + getTodaySummarySource() + ")", context);
  const output = render();
  assert.ok(output.includes("32.0 · Kabllo optike"));
  assert.ok(output.includes("33.0 · Kabllo optike"));
  assert.ok(output.includes("Pozicione</small><b>2</b>"));
  assert.ok(output.includes("Rreshta me sasi të lexueshme: <b>2</b>"));
  assert.ok(output.includes("Sasia mungon"));
  assert.ok(!output.includes("Intervenim që nuk duhet të hyjë në përmbledhje"));
});

test("daily summary does not convert missing quantities into a displayed zero", () => {
  const context = {
    cache: {
      reports: [{ id: "r1", report_date: "2026-12-02", worker_id: "w1", project_id: "p1", status: "pending" }],
      items: [{ id: "i1", report_id: "r1", position_id: "p", quantity: null, unit: "m" }],
      positions: [{ id: "p", code: "32.0", name: "Kabllo", unit: "m" }],
      historyPositions: [],
      profiles: [{ id: "w1", full_name: "Punëtor" }],
      projects: [{ id: "p1", name: "Projekt" }]
    },
    reportArchiveToday: () => "2026-12-02",
    esc: value => String(value ?? ""),
    refresh: () => {}
  };
  const render = vm.runInNewContext("(" + getTodaySummarySource() + ")", context);
  const output = render();
  assert.ok(output.includes("Sasia mungon"));
  assert.ok(output.includes("Rreshta me sasi të lexueshme: <b>0</b>"));
  assert.ok(!output.includes("<strong>0 m</strong>"));
});

test("daily free-text report parser maps work through the operational catalogue without prices", () => {
  const reportIntel = require("../assets/evo-report-intelligence.js");
  const positions = [
    {id:"aerial",code:"32.0",name:"Shtrirja ajrore 1-72 fije",unit:"m",is_active:true},
    {id:"mount",code:"40.0",name:"Montimi i ODF/kuti shpërndarëse/xhuntë",unit:"copë",is_active:true},
    {id:"splice",code:"41.0",name:"Spajsimi i fibrave optike",unit:"fije",is_active:true}
  ];
  const parsed = reportIntel.parse("Jan shtrir 1800m ADSS 72 fije ajror, 1 xhunt 24f, 24 fije spajsim",positions);
  assert.deepEqual(parsed.map(item => ({
    position_id:item.matched_position_id,
    quantity:item.quantity,
    unit:item.unit,
    ambiguous:item.match_status!=="matched",
    noPrice:item.approved_unit_price===null
  })),[
    {position_id:"aerial",quantity:1800,unit:"m",ambiguous:false,noPrice:true},
    {position_id:"mount",quantity:1,unit:"copë",ambiguous:false,noPrice:true},
    {position_id:"splice",quantity:24,unit:"fije",ambiguous:false,noPrice:true}
  ]);
});

test("mobile Supabase session verification uses the same-origin JWT-validated worker proxy", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  assert.ok(app.includes('requestUrl.includes("/auth/v1/user")'));
  assert.ok(app.includes('fetch("/api/workers/manage"'));
  assert.ok(app.includes('body:JSON.stringify({action:"verify_session"})'));
  assert.ok(api.includes('userClient.auth.getUser(token)'));
  assert.ok(api.includes('if(body.action==="verify_session") return res.status(200).json({user:userData.user});'));
});

test("EVO header uses the compact approved identity and refreshes shell caches", () => {
  assert.ok(html.includes('evo-header-brand-copy"><b>EvoNetwork</b><small><em>By: Fatos Balaj</em></small></span>'));
  assert.ok(!html.includes('<span class="evo-header-eagle"') && !html.includes('<span class="evo-login-eagle"') && !app.includes('class="evo-header-eagle"') && !app.includes('class="evo-login-eagle"'), "EVO must not render eagle graphics in the header or login");
  assert.ok(html.includes("EvoNetwork") && html.includes("evo-no-eagle"), "text branding must remain after removing eagle graphics");
  assert.ok(html.includes("body::after,body::before{background-image:none!important}") && html.includes("[id*=\"flag-watermark\"]"), "all background watermark pseudo-elements and flag/eagle layers must be suppressed");
  assert.ok(appAssetVersion && html.includes("/assets/app.js?v="+appAssetVersion));
  const sw = fs.readFileSync("public-sw.js", "utf8");
  assert.match(sw,/const CACHE_NAME="evo-shell-v[0-9]+"/);
});

test("EVO application has no browser geolocation collection and loads the local Supabase SDK first", () => {
  assert.ok(!app.includes("navigator.geolocation"));
  assert.ok(!app.includes("getCurrentPosition"));
  assert.ok(!app.includes("watchPosition"));
  const localSdk = app.indexOf('url:"/vendor/supabase.js"');
  const cdnSdk = app.indexOf("https://cdn.jsdelivr.net/npm/@supabase/supabase-js");
  assert.ok(localSdk >= 0 && cdnSdk > localSdk, "same-origin SDK fallback must be tried before external CDN");
  assert.ok(fs.existsSync("vendor/supabase.js"), "local Supabase UMD bundle must be present");
});

test("login and application shell cannot be visible together and startup errors include safe diagnostics", () => {
  assert.ok(html.includes("#auth.hidden{display:none!important") && html.includes("#auth:not(.hidden)~#app{display:none!important"));
  assert.ok(html.includes("#auth:not(.hidden)~#app{display:none!important"));
  assert.ok(html.includes("#app.app.hidden{display:none!important"));
  assert.ok(app.includes('Detaje teknike: \"+safeDetail+\"</div>'));
  assert.ok(app.includes("const safeDetail=String(detail).replace"));
});

test("mobile navigation labels are compact and installation cards wrap long text", () => {
  for (const label of ["Paneli", "Instalimet", "Raporti im", "Llogaria"]) assert.ok(html.includes("<span>" + label + "</span>"));
  assert.ok(html.includes("#app .evo-install-list-row{") && html.includes("#evoMobileNav button span:last-child{"));
  assert.ok(html.includes(".evo-install-data-cell>b{display:block!important"));
  assert.ok(html.includes("calc(78px + env(safe-area-inset-bottom))"));
});

test("expired push endpoints are cleaned quietly and cleanup errors remain observable", () => {
  const reportsApi = fs.readFileSync("api/reports.js", "utf8");
  assert.ok(reportsApi.includes("ENMS stale push subscription cleanup"));
  assert.ok(reportsApi.includes("continue; // Expired endpoints are expected"));
  assert.ok(reportsApi.includes("pushError.statusCode === 404 || pushError.statusCode === 410"));
});

test("login taps during SDK startup are queued and submitted once auth is ready", () => {
  assert.ok(app.includes("let evoLoginPending=false;"));
  assert.ok(app.includes("evoLoginPending=true;"));
  assert.ok(app.includes("Hyrja do të nisë automatikisht sapo të jetë gati."));
  assert.ok(app.includes("if(evoLoginPending){evoLoginPending=false;queueMicrotask(()=>window.evoLoginNow());}"));
});

test("single-flight auth startup state is initialized before auth callbacks", () => {
  const declaration = app.indexOf("let completedStartupToken=null,activeStartupToken=null,activeStartupPromise=null;");
  const callback = app.indexOf("db.auth.onAuthStateChange((event,s)=>");
  assert.ok(declaration >= 0 && callback > declaration);
  assert.equal((app.match(/let completedStartupToken=null,activeStartupToken=null,activeStartupPromise=null;/g) || []).length, 1);
});

test("project close action requires database confirmation and preserves project history", () => {
  const start = app.indexOf("async function closeProject(id){");
  const end = app.indexOf("async function reopenProject(id){", start);
  assert.ok(start >= 0 && end > start, "project close action must exist");
  const close = app.slice(start, end);
  assert.ok(close.includes('update({status:"completed"})'), "closing must mark the project completed");
  assert.ok(close.includes('.eq("id",id).select("id").maybeSingle()'), "closing must target and confirm the selected project");
  assert.ok(close.includes("if(error||!data)"), "failed or unconfirmed close must not be reported as successful");
  assert.ok(close.includes("Raportet, pozicionet dhe historiku ruhen"), "the user must be told existing records are retained");
  assert.ok(close.includes("await refresh();go(\"projects\")"), "the project list must refresh after a confirmed close");
  assert.ok(!close.includes("delete(") && !close.includes("rpc(\"evo_delete_project\""), "closing must never delete project data");
});

test("worker dashboard layout has explicit final styles and fresh shell assets", () => {
  const serviceWorker = fs.readFileSync("public-sw.js", "utf8");
  assert.ok(html.includes(".evo-approved-dashboard .evo-approved-stats{") && html.includes(".evo-approved-dashboard .evo-approved-stat{"));
  assert.ok(html.includes("grid-template-columns:repeat(4,minmax(0,1fr))!important"));
  assert.ok(html.includes("grid-template-columns:repeat(2,minmax(0,1fr))!important"));
  assert.ok(appAssetVersion && html.includes('app.js?v='+appAssetVersion));
  assert.match(serviceWorker,/const CACHE_NAME="evo-shell-v[0-9]+";/);
});

test("startup no longer exports the missing install status setter", () => {
  assert.ok(!app.includes("setInstallStatus"));
});


test("operational work intelligence resolves exact catalogue positions and leaves ambiguous lines for review", () => {
  const reportIntel = require("../assets/evo-report-intelligence.js");
  const positions = [
    {id:"duct-pull",code:"29.1",name:"Kabllo optike me tërheqje në gyp",unit:"m",is_active:true},
    {id:"splice",code:"41.0",name:"Spajsimi i fibrave optike",unit:"fije",is_active:true}
  ];
  const pull = reportIntel.parse("200m FLET 12F futje me tërheqje në gyp",positions);
  assert.equal(pull[0]?.matched_position_id,"duct-pull");
  assert.equal(pull[0]?.quantity,200);
  assert.equal(pull[0]?.approved_unit_price,null);
  const splice = reportIntel.parse("24 fije spajsim",positions);
  assert.equal(splice[0]?.matched_position_id,"splice");
  assert.equal(splice[0]?.quantity,24);
  const ambiguous = reportIntel.parse("8 vrima në mur",positions);
  assert.equal(ambiguous[0]?.match_status,"needs_review");
  assert.equal(ambiguous[0]?.matched_position_id,null);
});

test("worker daily reports are free-text first and do not require catalog positions", () => {
  const start = app.indexOf("async function formReport(){");
  const end = app.indexOf("function formWorker(){", start);
  assert.ok(start >= 0 && end > start, "worker report form boundaries must exist");
  const form = app.slice(start, end);
  assert.ok(form.includes("items:[]"), "daily free-text reports must be sent without forced catalogue rows");
  assert.ok(!form.includes("Nuk ke nevojë të zgjedhësh pozicione"), "workers must not see internal catalogue and pricing instructions");
  assert.ok(!form.includes("ri-position") && !form.includes("reportitems"), "worker report form must not render forced position selectors");
});

test("daily report API enforces Indoor residential-only restrictions while worker UI stays free-text", () => {
  const reportsApi = fs.readFileSync("api/reports.js", "utf8");
  const intelligenceMigration = fs.readFileSync("supabase/migration_archive/2026-12-21/20261206211946_evo_daily_report_intelligence_20261206.sql", "utf8");
  assert.ok(reportsApi.includes('const residentialIndoorCatalogIds = new Set(['));
  assert.ok(reportsApi.includes('projectId !== residentialProjectId && ('));
  assert.ok(reportsApi.includes('cleanItems.some(item =>'));
  assert.ok(reportsApi.includes('item.description || ""'));
  assert.ok(reportsApi.includes('isIndoorCableLine'));
  assert.ok(intelligenceMigration.includes("lower(coalesce(v_item.item_name,'')) like '%indoor%'"));
  assert.ok(reportsApi.includes('require("../lib/evo-intelligence.cjs")'));
  assert.ok(reportsApi.includes('normalizeUnit(item.unit)'));
  const formStart = app.indexOf("async function formReport(){");
  const formEnd = app.indexOf("function formWorker(){", formStart);
  const reportForm = app.slice(formStart, formEnd);
  assert.ok(!reportForm.includes("Nuk ke nevojë të zgjedhësh pozicione"));
  assert.ok(!reportForm.includes("applyReportProjectPositionScope"));
  assert.ok(!reportForm.includes("ri-position"));
});


test("EVO permanently disables GPS and browser geolocation", () => {
  assert.ok(!app.includes("navigator.geolocation"));
  assert.ok(!app.includes("getCurrentPosition"));
  assert.ok(!app.includes("watchPosition"));
  const config = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  const policy = config.headers.find(x => x.source === "/(.*)").headers.find(x => x.key === "Permissions-Policy");
  assert.equal(policy.value, "camera=(), microphone=(), geolocation=()");
});

test("versioned static assets use cache-first and unversioned assets keep network-first fallback", () => {
  const serviceWorker = fs.readFileSync("public-sw.js", "utf8");
  const assetStart = serviceWorker.indexOf('if(url.pathname.startsWith("/assets/")');
  const navigationStart = serviceWorker.indexOf('if(request.mode==="navigate")', assetStart);
  const assetHandler = serviceWorker.slice(assetStart, navigationStart);
  assert.ok(Number(serviceWorker.match(/const CACHE_NAME="evo-shell-v([0-9]+)"/)?.[1]||0)>=67, "service worker cache must be bumped when shell assets change");
  assert.ok(assetHandler.includes('if(url.searchParams.has("v"))'));
  const versionedStart = assetHandler.indexOf('if(url.searchParams.has("v"))');
  const unversionedStart = assetHandler.indexOf('// Unversioned assets remain network-first');
  const versionedHandler = assetHandler.slice(versionedStart, unversionedStart);
  const unversionedHandler = assetHandler.slice(unversionedStart);
  assert.ok(versionedHandler.indexOf('if(cached)return cached;') < versionedHandler.indexOf('const response=await fetch(request,{cache:"no-store"});'));
  assert.ok(versionedHandler.includes('return Response.error()'));
  assert.ok(unversionedHandler.indexOf('const response=await fetch(request,{cache:"no-store"});') < unversionedHandler.indexOf('const cached=await cache.match(request);'));
  assert.ok(unversionedHandler.includes('return cached||Response.error();'));
});


test("login uses the shared auth route with a client deadline longer than bounded server-side Supabase stages", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  assert.ok(app.includes('fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},cache:"no-store",signal:loginController.signal,body:JSON.stringify({action:"login",identity,password})})'), "login must use the shared worker-management handler");
  assert.ok(app.includes("setTimeout(()=>loginController.abort(),25000)"), "client must not abort before bounded server-side authentication completes");
  assert.ok(api.includes("fetch:supabaseFetch(8000)"), "username profile lookup must have a bounded deadline");
  assert.ok(api.includes("fetch:supabaseFetch(10000)"), "Supabase password authentication must have a bounded deadline");
  assert.ok(Number(appAssetVersion)>=139, "changed app code must bypass stale versioned caches");
  const sw = fs.readFileSync("public-sw.js", "utf8");
  const shellVersion = Number(sw.match(/const CACHE_NAME="evo-shell-v([0-9]+)"/)?.[1] || 0);
  assert.ok(shellVersion >= 60, "mobile shell cache must be versioned after the retired menu modules were removed");
});


test("EVO hides retired project, catalog and priority pages while preserving notices and themes", () => {
  assert.match(app, /if\(String\(p\|\|""\)==="gpon"\)p="dashboard";/, "the retired GPON shortcut must redirect to the dashboard while the active project workspace remains available");
  assert.doesNotMatch(html, /<button[^>]*data-page="projects"/);
  const adminNavStart = html.indexOf('id="adminnav"');
  assert.ok(adminNavStart >= 0 && !html.slice(adminNavStart).includes('data-page="priorities"') && !html.slice(adminNavStart).includes('data-page="positions"'), "catalog and priority task entries must be absent from administrator navigation");
  assert.ok(app.includes("showDirectorNoticeForm") && app.includes("Njoftimet nuk u ngarkuan"), "director notices remain a separate announcement flow");
  assert.ok(html.includes('id="evoThemeSelect"'));
  for (const theme of ["midnight", "light", "classic"]) {
    assert.ok(html.includes('value="' + theme + '"') || app.includes('"' + theme + '"'));
  }
  assert.ok(app.includes('localStorage.getItem("evo-theme")'));
  assert.ok(app.includes('addEventListener("change",()=>applyEvoTheme(evoThemeSelect.value))'));
});

test("project detail exposes operational work only and keeps administrative registers restricted", () => {
  const start = app.indexOf("async function openProjectWork(projectId){");
  const end = app.indexOf("async function editProjectPosition", start);
  assert.ok(start >= 0 && end > start, "project detail loader boundaries must exist");
  const project = app.slice(start, end);
  assert.ok(project.includes('db.from("project_positions").select("id,project_id,code,name,category,unit,planned_quantity,is_active,sort_order")'));
  assert.ok(project.includes('Historiku i realizimeve të mëparshme'));
  assert.ok(!project.includes("projectEntryForm"), "new project work must be recorded through the unified daily report workflow");
  assert.ok(project.includes("if(admin()){\n   await renderProjectDailyReports(projectId,root);"),
    "daily reports and intervention archive must remain administrator-only");
  assert.ok(project.includes('admin()?db.from("evo_installation_batches")'));
  assert.ok(!/evo_billing_entries|evo_contract_items|unit_price|total_amount|calculated_total/.test(project),
    "project detail must not load contract prices or project-finance totals");
  assert.ok(!project.includes("renderProjectTextReports"), "the duplicate legacy project text-report module must stay removed");
});

test("worker dashboard keeps installations, daily reports and active projects without priority tasks", () => {
  const dashboard = app.slice(app.indexOf("function workerPremiumDashboardHtml(){"), app.indexOf("async function ensureEvoJsZip"));
  assert.ok(!dashboard.includes("Detyrat prioritare"));
  assert.ok(dashboard.includes("Instalimet e mia"));
  assert.ok(dashboard.includes("Raporti ditor"));
  assert.ok(dashboard.includes("Projektet aktive"));
  assert.ok(!dashboard.includes('data-priority-claim="true"'));
  assert.ok(!dashboard.includes('data-priority-action="true"'));
  assert.ok(dashboard.includes("Dërgo raportin"));
  assert.ok(!dashboard.includes("bindPriorityTaskToggles(v);"));
  assert.ok(!html.includes('<span>Intervenimet</span>'));
  assert.ok(!html.includes('<span>Detyrat</span>'));
  assert.ok(html.includes('id="evo-albanian-branding-final"'));
  assert.ok(html.includes("#b51227"));
  assert.match(sw, /const CACHE_NAME="evo-shell-v[0-9]+";/);
  assert.ok(Number(appAssetVersion)>=139, "changed app code must bypass stale versioned caches");
});


test("report approval validates project, work location, classified lines and quantity reconciliation without finance", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  const start = api.indexOf('if(body.action==="review_report")');
  const end = api.indexOf('if(body.action==="resolve_work_report_intelligence_item")', start);
  assert.ok(start >= 0 && end > start, "report approval action boundaries must exist");
  const approval = api.slice(start, end);
  assert.ok(approval.includes('project_id,work_location'), "approval must load the assigned project and plain-text work location");
  assert.ok(approval.includes('report.work_location==="[Lokacion për plotësim]"'), "approval must block placeholder locations");
  assert.ok(approval.includes('from("work_report_items").select("id,position_id,quantity,unit")'));
  assert.ok(approval.includes('from("evo_work_report_intelligence_items").select("id,item_type,match_status")'));
  assert.ok(approval.includes('from("evo_work_report_intelligence_items").select("id,match_status,matched_position_id,quantity,unit")'));
  assert.ok(approval.includes('unresolved.length') && approval.includes('hasClassifiedMaterial'));
  assert.ok(approval.includes('invalidWorkItems.length') && approval.includes('invalidIntelligenceWork.length'));
  assert.ok(approval.includes("workByPosition") && approval.includes("intelligenceByPosition"), "reconciliation must compare work position, quantity and unit");
  assert.ok(approval.includes("Math.abs(stored.quantity-line.quantity)>0.0001"), "stored work quantities must reconcile with parsed quantities");
  assert.ok(!/contract_item_id|unit_price|calculated_total|evo_contract_items/.test(approval), "approval must not depend on contracts, prices or finance totals");
});

test("pending report reclassification syncs operational work lines without contract prices", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  const start = api.indexOf("async function reclassifyPendingFreeTextReport");
  const end = api.indexOf("function applyMobileCors", start);
  assert.ok(start >= 0 && end > start, "pending report reclassification boundaries must exist");
  const reclassify = api.slice(start, end);
  assert.ok(reclassify.includes("const groupedWork = new Map()"));
  assert.ok(reclassify.includes('from("work_report_items")'));
  assert.ok(reclassify.includes("existingWorkByPosition"));
  assert.ok(reclassify.includes("groupedWork.values()"));
  assert.ok(reclassify.includes("matched_position_id"));
  assert.ok(reclassify.includes("position_id: line.matched_position_id"));
  assert.ok(reclassify.includes("contract_item_id: null") && reclassify.includes("unit_price_snapshot: null"));
  assert.ok(reclassify.includes("calculated_total: null"));
  assert.ok(!/unit_price:\s*Number\(|calculated_total:\s*total/.test(reclassify));
});

test("EVO permanently disables GPS and browser geolocation", () => {
  assert.ok(!app.includes("navigator.geolocation"));
  assert.ok(!app.includes("getCurrentPosition"));
  assert.ok(!app.includes("watchPosition"));
  const config = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  const policy = config.headers.find(x => x.source === "/(.*)").headers.find(x => x.key === "Permissions-Policy");
  assert.equal(policy.value, "camera=(), microphone=(), geolocation=()");
});

test("versioned static assets use cache-first and unversioned assets keep network-first fallback", () => {
  const serviceWorker = fs.readFileSync("public-sw.js", "utf8");
  const assetStart = serviceWorker.indexOf('if(url.pathname.startsWith("/assets/")');
  const navigationStart = serviceWorker.indexOf('if(request.mode==="navigate")', assetStart);
  const assetHandler = serviceWorker.slice(assetStart, navigationStart);
  assert.ok(Number(serviceWorker.match(/const CACHE_NAME="evo-shell-v([0-9]+)"/)?.[1]||0)>=67, "service worker cache must be bumped when shell assets change");
  assert.ok(assetHandler.includes('if(url.searchParams.has("v"))'));
  const versionedStart = assetHandler.indexOf('if(url.searchParams.has("v"))');
  const unversionedStart = assetHandler.indexOf('// Unversioned assets remain network-first');
  const versionedHandler = assetHandler.slice(versionedStart, unversionedStart);
  const unversionedHandler = assetHandler.slice(unversionedStart);
  assert.ok(versionedHandler.indexOf('if(cached)return cached;') < versionedHandler.indexOf('const response=await fetch(request,{cache:"no-store"});'));
  assert.ok(versionedHandler.includes('return Response.error()'));
  assert.ok(unversionedHandler.indexOf('const response=await fetch(request,{cache:"no-store"});') < unversionedHandler.indexOf('const cached=await cache.match(request);'));
  assert.ok(unversionedHandler.includes('return cached||Response.error();'));
});


test("login uses the shared auth route with a client deadline longer than bounded server-side Supabase stages", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  assert.ok(app.includes('fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},cache:"no-store",signal:loginController.signal,body:JSON.stringify({action:"login",identity,password})})'), "login must use the shared worker-management handler");
  assert.ok(app.includes("setTimeout(()=>loginController.abort(),25000)"), "client must not abort before bounded server-side authentication completes");
  assert.ok(api.includes("fetch:supabaseFetch(8000)"), "username profile lookup must have a bounded deadline");
  assert.ok(api.includes("fetch:supabaseFetch(10000)"), "Supabase password authentication must have a bounded deadline");
  assert.ok(Number(appAssetVersion)>=139, "changed app code must bypass stale versioned caches");
  const sw = fs.readFileSync("public-sw.js", "utf8");
  assert.ok(Number(sw.match(/const CACHE_NAME="evo-shell-v([0-9]+)"/)?.[1]||0)>=67, "mobile shell cache must be invalidated with retired menu module removal");
});


test("EVO hides retired project pages while preserving the restored priority workflow, notices and themes", () => {
  assert.match(app, /if\(String\(p\|\|""\)==="gpon"\)p="dashboard";/, "the retired GPON shortcut must redirect to the dashboard while the active project workspace remains available");
  assert.doesNotMatch(html, /<button[^>]*data-page="projects"/);
  const adminNavStart = html.indexOf('id="adminnav"');
  assert.ok(adminNavStart >= 0 && !html.slice(adminNavStart).includes('data-page="priorities"') && !html.slice(adminNavStart).includes('data-page="positions"'), "catalog and priority task entries must be absent from administrator navigation");
  assert.ok(app.includes("showDirectorNoticeForm") && app.includes("Njoftimet nuk u ngarkuan"), "director notices remain a separate announcement flow");
  assert.ok(html.includes('id="evoThemeSelect"'));
  for (const theme of ["midnight", "light", "classic"]) {
    assert.ok(html.includes('value="' + theme + '"') || app.includes('"' + theme + '"'));
  }
  assert.ok(app.includes('localStorage.getItem("evo-theme")'));
  assert.ok(app.includes('addEventListener("change",()=>applyEvoTheme(evoThemeSelect.value))'));
});

test("project detail exposes operational work only and keeps administrative registers restricted", () => {
  const start = app.indexOf("async function openProjectWork(projectId){");
  const end = app.indexOf("async function editProjectPosition", start);
  assert.ok(start >= 0 && end > start, "project detail loader boundaries must exist");
  const project = app.slice(start, end);
  assert.ok(project.includes('db.from("project_positions").select("id,project_id,code,name,category,unit,planned_quantity,is_active,sort_order")'));
  assert.ok(project.includes('Historiku i realizimeve të mëparshme'));
  assert.ok(!project.includes("projectEntryForm"), "new project work must be recorded through the unified daily report workflow");
  assert.ok(project.includes("if(admin()){\n   await renderProjectDailyReports(projectId,root);"),
    "daily reports and intervention archive must remain administrator-only");
  assert.ok(project.includes('admin()?db.from("evo_installation_batches")'));
  assert.ok(!/evo_billing_entries|evo_contract_items|unit_price|total_amount|calculated_total/.test(project),
    "project detail must not load contract prices or project-finance totals");
  assert.ok(!project.includes("renderProjectTextReports"), "the duplicate legacy project text-report module must stay removed");
});

test("worker dashboard keeps installations, daily reports and active projects without priority tasks", () => {
  const dashboard = app.slice(app.indexOf("function workerPremiumDashboardHtml(){"), app.indexOf("async function ensureEvoJsZip"));
  assert.ok(!dashboard.includes("Detyrat prioritare"));
  assert.ok(dashboard.includes("Instalimet e mia"));
  assert.ok(dashboard.includes("Raporti ditor"));
  assert.ok(dashboard.includes("Projektet aktive"));
  assert.ok(!dashboard.includes('data-priority-claim="true"'));
  assert.ok(!dashboard.includes('data-priority-action="true"'));
  assert.ok(dashboard.includes("Dërgo raportin"));
  assert.ok(!dashboard.includes("bindPriorityTaskToggles(v);"));
  assert.ok(!html.includes('<span>Intervenimet</span>'));
  assert.ok(!html.includes('<span>Detyrat</span>'));
  assert.ok(html.includes('id="evo-albanian-branding-final"'));
  assert.ok(html.includes("#b51227"));
  assert.match(sw, /const CACHE_NAME="evo-shell-v[0-9]+";/);
  assert.ok(Number(appAssetVersion)>=139, "changed app code must bypass stale versioned caches");
});


test("desktop sidebar navigation stays within its width and scrolls vertically", () => {
  assert.ok(html.includes("#app>.side>.nav{width:100%!important;min-width:0!important;max-width:100%!important;overflow-x:hidden!important;overflow-y:auto!important;box-sizing:border-box!important}"));
  assert.ok(html.includes("#app>.side>.nav button{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}"));
  assert.ok(html.includes("overflow-wrap:anywhere!important"));
});

test("every visible navigation destination has a page renderer", () => {
  const renderStart = app.indexOf("async function render(){");
  const renderEnd = app.indexOf("async function renderProjectDailyReports", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart, "main page renderer must be identifiable");
  const renderer = app.slice(renderStart, renderEnd);
  const destinations = new Set([...html.matchAll(/data-page="([^"]+)"/g)].map(match => match[1]));
  for (const page of destinations) {
    assert.ok(renderer.includes('page==="'+page+'"'), "visible navigation button must open a rendered page: " + page);
  }
}); 

test("EVO restores the last authorized panel immediately after refresh", () => {
  assert.ok(app.includes('localStorage.getItem("evo_last_page_v1:"+String(profile?.id||session?.user?.id||""))'), "startup must recover the signed-in user's last panel when the URL has no page");
  assert.ok(app.includes('localStorage.setItem("evo_last_page_v1:"+String(profile?.id||session?.user?.id||""),p)'), "navigation must persist the selected panel");
  const goStart = app.indexOf("async function go(p,fromPop=false){");
  const pageSet = app.indexOf("page=p;", goStart);
  assert.ok(goStart >= 0 && pageSet > goStart, "the active panel must be selected before rendering");
  assert.ok(!app.includes("loadEvoAdminLabels") && !app.includes("renderEvoAdminConfig") && !app.includes("adminconfig"), "unused EVO configuration module must not load or appear as a route");
  assert.ok(!html.includes("data-page=\"adminconfig\"") && !html.includes("evo-admin-config.js"), "unused EVO configuration must not appear in the navigation or load in the browser");
  assert.ok(app.includes('if(profile?.role==="worker"&&evoAdminOnlyPages.has(requested))return "dashboard";') && app.includes('if(profile?.role==="worker"&&(!evoWorkerCanOpenPage(target)||evoAdminOnlyPages.has(target)))return "dashboard";'), "restoration must retain worker page authorization");
});

test("administrator navigation keeps expenses visible and folds secondary administration tools", () => {
  const navStart = html.indexOf('<div id="adminnav"');
  const navEnd = html.indexOf('</div>', html.indexOf('<details class="evo-nav-more">', navStart));
  const nav = html.slice(navStart, html.indexOf('</details>', navStart) + '</details>'.length);
  assert.ok(nav.includes('data-page="finances"'), "operating expenses must be directly visible in management");
  assert.ok(nav.indexOf('data-page="finances"') < nav.indexOf('<details class="evo-nav-more">'), "expenses must not be hidden in More");
  assert.ok(nav.includes('data-page="workers"') && !nav.includes('data-page="positions"') && !nav.includes('data-page="priorities"'));
  assert.ok(nav.includes('data-page="terms"') && nav.includes('data-page="guidelines"'));
  assert.ok(nav.includes('data-page="buildingbook"'));
  assert.ok(!nav.includes('data-page="materials"') && !html.includes("Materialet / Depoja"), "materials and depot must be removed from EVO navigation");
  assert.ok(app.includes('["materials","positions","priorities"].includes(String(p||""))') && app.includes('p="dashboard";'), "legacy links to retired modules must redirect to the dashboard");
  assert.ok(!app.includes('materials:"Materialet / Depoja"'), "materials must not remain a named application page");
  assert.ok(!app.includes("renderMaterialManagement"), "materials and depot renderer must be retired, not merely hidden");
  assert.ok(html.includes('/assets/app.js?v=147'), "menu change must load a fresh application bundle");
  assert.ok(sw.includes('evo-shell-v75'), "service worker must replace the stale shell cache");
});
