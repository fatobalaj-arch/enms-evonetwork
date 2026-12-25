const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const app = fs.readFileSync("assets/app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const sw = fs.readFileSync("public-sw.js", "utf8");
const appAssetVersion = html.split("/assets/app.js?v=")[1]?.split('"')[0];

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

test("daily free-text report parser maps aerial cable, xhunt and splicing through contract intelligence", () => {
  const reportIntel = require("../assets/evo-report-intelligence.js");
  const positions = [
    {id:"aerial",name:"Shtrirja ajrore 1-72 fije",unit:"m",contract_item_id:"ci-32",contract_item_code:"32.0",contract_item_unit:"m",is_active:true},
    {id:"mount",name:"Montimi i ODF/kuti shpërndarëse/xhuntë",unit:"copë",contract_item_id:"ci-40",contract_item_code:"40.0",contract_item_unit:"copë",is_active:true},
    {id:"splice",name:"Spajsimi i fibrave optike",unit:"fije",contract_item_id:"ci-41",contract_item_code:"41.0",contract_item_unit:"fije",is_active:true}
  ];
  const prices = new Map([["aerial",0.34],["mount",2.10],["splice",1.16]]);
  const parsed = reportIntel.parse("Jan shtrir 1800m ADSS 72 fije ajror, 1 xhunt 24f, 24 fije spajsim",positions,prices);
  assert.deepEqual(parsed.map(item => ({
    code:item.contract_item_code,
    quantity:item.quantity,
    unit:item.unit,
    ambiguous:item.match_status!=="matched"
  })),[
    {code:"32.0",quantity:1800,unit:"m",ambiguous:false},
    {code:"40.0",quantity:1,unit:"copë",ambiguous:false},
    {code:"41.0",quantity:24,unit:"fije",ambiguous:false}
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
  for (const label of ["Paneli", "Instalimet", "Raporti im", "Intervenimet", "Llogaria"]) assert.ok(html.includes("<span>" + label + "</span>"));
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


test("shared contract intelligence resolves exact positions and leaves ambiguous work unpriced", () => {
  const reportIntel = require("../assets/evo-report-intelligence.js");
  const positions = [
    {id:"duct-pull",name:"Kabllo optike me tërheqje në gyp",unit:"m",contract_item_id:"ci-29-1",contract_item_code:"29.1",contract_item_unit:"m",is_active:true},
    {id:"splice",name:"Spajsimi i fibrave optike",unit:"fije",contract_item_id:"ci-41",contract_item_code:"41.0",contract_item_unit:"fije",is_active:true}
  ];
  const prices = new Map([["duct-pull",0.26],["splice",1.16]]);
  const pull = reportIntel.parse("200m FLET 12F futje me tërheqje në gyp",positions,prices);
  assert.equal(pull[0]?.matched_position_id,"duct-pull");
  assert.equal(pull[0]?.quantity,200);
  assert.equal(pull[0]?.contract_item_code,"29.1");
  const splice = reportIntel.parse("24 fije spajsim",positions,prices);
  assert.equal(splice[0]?.matched_position_id,"splice");
  assert.equal(splice[0]?.quantity,24);
  const ambiguous = reportIntel.parse("8 vrima në mur",positions,prices);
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
  assert.ok(serviceWorker.includes('const CACHE_NAME="evo-shell-v62";'));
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
  assert.ok(html.includes("/assets/app.js?v=133"), "changed login code must bypass stale versioned caches");
  assert.ok(html.includes("/assets/evo-core-panel.js?v=10"), "changed EVO CORE command code must bypass stale versioned caches");
  const sw = fs.readFileSync("public-sw.js", "utf8");
  const shellVersion = Number(sw.match(/const CACHE_NAME="evo-shell-v([0-9]+)"/)?.[1] || 0);
  assert.ok(shellVersion >= 60, "mobile shell cache must be versioned after the login and startup changes");
});


test("EVO administration hub preserves the existing worker page allowlist and admin-only navigation", () => {
  const corePanel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(app.includes('function evoWorkerCanOpenPage(target){'));
  assert.ok(app.includes('return ["dashboard","priorities","installations","projects","reports","annualleave"].includes(String(target||""));'));
  assert.ok(app.includes('const evoAdminOnlyPages=new Set(["core","workers","terms","finances","buildingbook","diary","materials","guidelines","adminconfig"]);'));
  assert.ok(app.includes('if(!admin()&&(!evoWorkerCanOpenPage(p)||evoAdminOnlyPages.has(p)))p="dashboard";'));
  assert.ok(corePanel.includes("function adminHubHtml()"));
  assert.ok(corePanel.includes('document.querySelector(\'#nav button[data-page="\' + page + \'"]\')'));
  assert.ok(corePanel.includes("Ky modul ende nuk është i lidhur"), "unavailable admin modules must not fail silently");
  assert.ok(!corePanel.includes("evoWorkerCanOpenPage") && !corePanel.includes("evoAdminOnlyPages"), "the admin hub must not modify worker authorization rules");
  for (const page of ["workers","projects","installations","priorities","finances","materials","guidelines","buildingbook"]) {
    assert.ok(corePanel.includes('["' + page + '"'), "admin hub must retain its existing destination: " + page);
  }
});


test("EVO CORE installation integrity audit paginates the full active registry", () => {
  const api = fs.readFileSync("api/evo-core.js", "utf8");
  assert.ok(api.includes("const installationPageSize = 500;"));
  assert.ok(api.includes(".range(offset, offset + installationPageSize - 1)"),
    "installation audit must inspect every page instead of stopping at the first 1,000 rows");
  assert.ok(api.includes('.order("id", { ascending: true })'),
    "pagination must use a stable tie-breaker");
  assert.ok(api.includes('installations.length + " instalime aktive u kontrolluan;'),
    "audit output must disclose the full number of records inspected");
  assert.ok(!api.includes('.limit(1000)'),
    "the integrity audit must not silently truncate its record set");
  assert.ok(api.includes("async function fetchAllRows(buildQuery, pageSize = 500)"),
    "project and position registries must share a complete paginated reader");
  assert.ok(api.includes("fetchAllRows(() => admin.from(\"projects\")"),
    "the project registry must not silently stop at a fixed row limit");
  assert.ok(api.includes("fetchAllRows(() => admin.from(\"work_positions\")"),
    "the position registry must not silently stop at a fixed row limit");
  assert.ok(api.includes('.order("id", { ascending: true })'),
    "all paginated registry reads must have a stable unique tie-breaker");
});

test("EVO CORE opens worker absence records directly from the admin hub and command", () => {
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  const appSource = fs.readFileSync("assets/app.js", "utf8");
  assert.ok(panel.includes('["worker-absences", "Mungesat e punëtorëve"'), "the admin hub must expose a direct worker-absence shortcut");
  assert.ok(panel.includes('action: "absences"'), "the Albanian absence command must be recognized by the allowlisted parser");
  assert.ok(panel.includes('window.__evoFinanceSection = "payroll"'), "the shortcut must select the payroll/absence tab before navigation");
  assert.ok(appSource.includes('if(window.__evoFinanceSection==="payroll"){financeSection="payroll";window.__evoFinanceSection=null}'), "the finance module must consume the requested payroll tab when it initializes");
  assert.ok(appSource.includes('id="workerAbsenceForm"'), "the destination must contain the existing administrator-only absence form");
  assert.ok(appSource.includes('db.rpc("evo_record_worker_absence"'), "absence recording must continue through the protected existing RPC");
  assert.ok(appSource.includes('db.rpc("evo_void_worker_absence"'), "absence correction must continue through the protected existing RPC");
  assert.ok(appSource.includes("Zbritja mujore"), "the payroll screen must display the absence deduction");
});

test("EVO CORE command example matches an accepted allowlisted command", () => {
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(panel.includes('placeholder="p.sh. Kontrollo sistemin / Shfaq projektet / Hap punëtorët"'),
    "the displayed examples must match supported Albanian commands");
  assert.ok(panel.includes('"evo core": "core"'),
    "the displayed example's module name must be allowlisted");
  assert.ok(panel.includes("function parseSafeCommand(raw)"),
    "the command parser must remain deterministic and allowlisted");
  for (const action of ['action: "audit"', 'action: "projects"', 'action: "positions"', 'action: "changes"', 'action: "navigate"']) {
    assert.ok(panel.includes(action), "EVO CORE must recognize supported command: " + action);
  }
  assert.ok(panel.includes("executeReadOnlyCommand(command)"), "read-only commands must dispatch to existing safe views");
});

test("EVO CORE stays read-only, admin-only and owner-bound", () => {
  const coreApi = fs.readFileSync("api/evo-core.js", "utf8");
  assert.ok(coreApi.includes('if (req.method !== "GET")'));
  assert.ok(coreApi.includes('profile.role !== "admin"'));
  assert.ok(coreApi.includes('profile.is_active === false'));
  assert.ok(coreApi.includes("requireEvoOwner(authData.user.id, res)"));
  assert.ok(coreApi.includes('mode: "read_only_runtime_audit"'));
  assert.ok(coreApi.includes("automaticChangesAllowed: false"));
  assert.ok(!/\.from\([^)]*\)\.(insert|upsert|update|delete)\s*\(/.test(coreApi), "CORE audit must not mutate database records");
  assert.ok(app.includes('if(!admin()&&(!evoWorkerCanOpenPage(p)||evoAdminOnlyPages.has(p)))p="dashboard";'));
});


test("EVO CORE exposes read-only project and position registries", () => {
  const coreApi = require("fs").readFileSync(require("path").join(__dirname, "../api/evo-core.js"), "utf8");
  const panel = require("fs").readFileSync(require("path").join(__dirname, "../assets/evo-core-panel.js"), "utf8");
  assert.ok(coreApi.includes('requestedView === "projects"'));
  assert.ok(coreApi.includes('requestedView === "positions"'));
  assert.ok(coreApi.includes('readOnly: true'));
  assert.ok(panel.includes("evoCoreLoadProjects"));
  assert.ok(panel.includes("evoCoreLoadPositions"));
  assert.ok(panel.includes("Vetëm lexim"));
  assert.ok(coreApi.includes('requestedView === "projects"'));
  assert.ok(coreApi.includes('requestedView === "positions"'));
  assert.ok(coreApi.includes('requestedView === "changes"'));
  assert.ok(coreApi.includes('id: "installationIntegrity"'));
  assert.ok(coreApi.includes('"Status i marrë/proces pa punëtor"'));
  assert.ok(coreApi.includes('"Mungon lista burimore"'));
});

test("EVO uses one Intervenimet rubric, keeps Njoftimet separate, and offers three persistent themes", () => {
  assert.ok(app.includes('shell("Intervenimet"'));
  assert.ok(!app.includes("Detyrat prioritare") && !app.includes("Intervenimet prioritare"), "the retired rubric name must not appear in the worker/admin app");
  assert.ok(app.includes("showDirectorNoticeForm") && app.includes("Njoftimet nuk u ngarkuan"), "director notices remain a separate announcement flow");
  assert.ok(html.includes('id="evoThemeSelect"'));
  for (const theme of ["midnight", "light", "classic"]) {
    assert.ok(html.includes('value="' + theme + '"') || app.includes('"' + theme + '"'));
  }
  assert.ok(app.includes('localStorage.getItem("evo-theme")'));
  assert.ok(app.includes('addEventListener("change",()=>applyEvoTheme(evoThemeSelect.value))'));
});

test("EVO CORE names the active intervention module once and marks the old intervention registry as historical", () => {
  const coreApi = fs.readFileSync("api/evo-core.js", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(panel.includes("Regjistri i intervenimeve dhe riparimeve"));
  assert.ok(!panel.includes("Detyrat prioritare"));
  assert.ok(coreApi.includes('["Intervenimet aktive", "evo_priority_tasks", "priorityTasks"]'));
  assert.ok(coreApi.includes('["Regjistri historik i intervenimeve", "evo_interventions", "interventions"]'));
  assert.ok(!coreApi.includes('["Detyrat prioritare"'));
});

test("worker project detail is minimal and administrative registers stay in the administrator view", () => {
  const start = app.indexOf("async function openProjectWork(projectId)");
  const end = app.indexOf("\nasync function ", start + 30);
  assert.ok(start >= 0 && end > start, "project detail loader boundaries must exist");
  const project = app.slice(start, end);
  assert.ok(project.includes('root.innerHTML=\'<div class="card"><h3>\'+esc(project.name)+\'</h3><p class="small muted">Projekti është aktiv. Për raportim përdor rubrikën “Raporti im”.</p></div>\';'),
    "worker project detail must contain only the basic project summary and link to the existing report area");
  assert.ok(project.includes("if(admin()){\n   await renderProjectDailyReports(projectId,root);"),
    "daily reports, intervention archive and free-text report review must be administrator-only");
  assert.ok(project.includes('admin()?db.from("evo_gpon_reports")'),
    "worker project view must not query GPON report archives");
  assert.ok(project.includes('admin()?db.from("evo_installation_batches")'),
    "worker project view must not query installation batch archives");
  assert.ok(project.includes('admin()?db.from("evo_gpon_expansion_records")'),
    "worker project view must not query GPON expansion registers");
  assert.ok(!project.includes('if(!admin()&&project.status==="active")root.insertAdjacentHTML("beforeend",'),
    "project page must not add a duplicate worker report form");
});

test("worker dashboard exposes project details without prices and mobile navigation uses Intervenimet", () => {
  assert.ok(app.includes("Shiko hollësitë e projektit"));
  assert.ok(app.includes("project.description"));
  assert.ok(html.includes('<span>Intervenimet</span>'));
  assert.ok(!html.includes('<span>Detyrat</span>'));
  assert.ok(html.includes('id="evo-albanian-branding-final"'));
  assert.ok(html.includes("#b51227"));
  assert.match(sw, /const CACHE_NAME="evo-shell-v[0-9]+";/);
  assert.ok(html.includes("app.js?v=133"));
});


test("EVO CORE operations adapter is owner-only, GET-only and strictly read-only", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  assert.ok(api.includes('if (req.method !== "GET")'), "mutating HTTP methods must be rejected");
  assert.ok(api.includes('profile.role !== "admin"') && api.includes('profile.is_active === false'));
  assert.ok(api.includes("requireEvoOwner(authData.user.id, res)"), "the exact EVO owner gate must be enforced");
  assert.ok(api.indexOf("requireEvoOwner(authData.user.id, res)") < api.indexOf('if (view === "installations")'));
  assert.ok(api.includes('view === "installations"'));
  assert.ok(api.includes('view === "priorities"'));
  assert.ok(api.includes('view === "intervention-expenses"'));
  assert.ok(api.includes("readOnly: true"));
  assert.ok(![".insert(", ".upsert(", ".update(", ".delete("].some(op => api.includes(op)), "the adapter must not write to Supabase");
  assert.ok(!api.includes(".rpc("), "the adapter must not invoke database mutation functions");
  assert.ok(api.includes('.order("created_at", { ascending: false })'), "installation view must sort by the verified created_at field");
});


test("EVO CORE routes Albanian installation and intervention commands to owner-only read views", () => {
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  for (const action of ['action: "installations"', 'action: "priorities"', 'action: "expenses"']) {
    assert.ok(panel.includes(action), "command parser must recognize " + action);
  }
  for (const id of ["evoCoreLoadInstallations", "evoCoreLoadPriorities", "evoCoreLoadExpenses"]) {
    assert.ok(panel.includes(id), "panel must expose " + id);
  }
  assert.ok(panel.includes('const endpoint = "/api/evo-core?view=";'));
  assert.ok(api.includes('view === "installations"'));
  assert.ok(api.includes('view === "priorities"'));
  assert.ok(api.includes('view === "intervention-expenses"'));
  assert.ok(api.includes("requireEvoOwner(authData.user.id, res)"));
  assert.ok(![".insert(", ".upsert(", ".update(", ".delete("].some(op => api.includes(op)));
});


test("EVO CORE installation register resolves claimant names without exposing worker access changes", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(api.includes('db.from("profiles").select("id,full_name").in("id", workerIds)'));
  assert.ok(api.includes("claimant: workers.get(row.claimed_by) || null"));
  assert.ok(panel.includes("item.claimant?.full_name"));
  assert.ok(panel.includes('item.claimed_by ? "ID: " + item.claimed_by : "Pa caktuar"'));
});

test("EVO CORE intervention expense register exposes submitted line-item evidence read-only", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(api.includes('select("id,report_id,position_id,quantity,unit,description,unit_price_snapshot,line_total")'));
  assert.ok(api.includes("(itemsByReport.get(row.id) || []).map(item => ({"));
  assert.ok(panel.includes("Shfaq pozicionet ("));
  assert.ok(panel.includes("line.unit_price_snapshot"));
  assert.ok(panel.includes("line.line_total"));
  assert.ok(panel.includes("item.calculated_total"));
});


test("EVO CORE intervention expense register resolves catalog position names read-only", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(api.includes('db.from("work_positions").select("id,name,code,unit").in("id", positionIds)'));
  assert.ok(api.includes("position: positions.get(item.position_id) || null"));
  assert.ok(panel.includes("line.position?.name"));
  assert.ok(panel.includes("<th>Punëtori</th>"));
  assert.ok(!panel.includes("<th>Punëtori ID</th>"));
});

test("report approval requires complete contract price snapshots and consistent totals", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  const start = api.indexOf('if(body.action==="review_report")');
  const end = api.indexOf('if(body.action==="resolve_work_report_intelligence_item")', start);
  assert.ok(start >= 0 && end > start, "report approval action boundaries must exist");
  const approval = api.slice(start, end);
  assert.ok(approval.includes('project_subproject_id,calculated_total'), "approval must read the stored calculated total");
  assert.ok(approval.includes('from("work_report_items").select("id,position_id,quantity,unit,contract_item_id,unit_price")'));
  assert.ok(approval.includes('!item.contract_item_id') && approval.includes('item.unit_price===null'));
  assert.ok(approval.includes('from("evo_work_report_intelligence_items").select("id,item_type,match_status,matched_position_id,contract_item_id,quantity,unit,unit_price_snapshot,line_total")'));
  assert.ok(approval.includes('item.unit_price_snapshot===null') && approval.includes('item.line_total===null'));
  assert.ok(approval.includes('!["matched","resolved"].includes(item.match_status)'), "manually resolved work lines with verified snapshots must remain approvable");
  assert.ok(approval.includes('Math.abs(workItemsTotal-Number(report.calculated_total))>0.01'));
  assert.ok(approval.includes('Math.abs(intelligenceTotal-Number(report.calculated_total))>0.01'));
  assert.ok(approval.includes("intelligenceWorkMismatch"), "every matched intelligence work line must reconcile to a billable report item");
  assert.ok(!approval.includes("Totali financiar i raportit mungon."), "pending totals are finalized by the billing trigger after approval, so null pending totals alone must not block a fully priced report");
  assert.ok(approval.includes("workByPosition") && approval.includes("intelligenceByPosition"), "reconciliation must compare position, quantity, unit, contract item and price snapshots");
  assert.ok(approval.includes("Number(item.quantity)*Number(item.unit_price_snapshot)-Number(item.line_total)"), "intelligence line totals must equal quantity multiplied by the immutable unit-price snapshot");
});

test("pending report reclassification synchronizes every matched work line before recalculating totals", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  const start = api.indexOf("async function reclassifyPendingFreeTextReport");
  const end = api.indexOf("function applyMobileCors", start);
  assert.ok(start >= 0 && end > start, "pending report reclassification boundaries must exist");
  const reclassify = api.slice(start, end);
  assert.ok(reclassify.includes("const groupedWork = new Map()"));
  assert.ok(reclassify.includes('from("work_report_items")'));
  assert.ok(reclassify.includes("existingWorkByPosition"));
  assert.ok(reclassify.includes("groupedWork.values()"));
  assert.ok(reclassify.includes("contract_item_id: line.contract_item_id"));
  assert.ok(reclassify.includes("unit_price: Number(line.approved_unit_price)"));
  assert.ok(reclassify.includes("calculated_total: total"));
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
  assert.ok(serviceWorker.includes('const CACHE_NAME="evo-shell-v62";'));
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
  assert.ok(html.includes("/assets/app.js?v=133"), "changed login code must bypass stale versioned caches");
  assert.ok(html.includes("/assets/evo-core-panel.js?v=10"), "changed EVO CORE command code must bypass stale versioned caches");
  const sw = fs.readFileSync("public-sw.js", "utf8");
  assert.ok(sw.includes('const CACHE_NAME="evo-shell-v62"'), "mobile shell cache must be invalidated with the login fix");
});


test("EVO administration hub preserves the existing worker page allowlist and admin-only navigation", () => {
  const corePanel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(app.includes('function evoWorkerCanOpenPage(target){'));
  assert.ok(app.includes('return ["dashboard","priorities","installations","projects","reports","annualleave"].includes(String(target||""));'));
  assert.ok(app.includes('const evoAdminOnlyPages=new Set(["core","workers","terms","finances","buildingbook","diary","materials","guidelines","adminconfig"]);'));
  assert.ok(app.includes('if(!admin()&&(!evoWorkerCanOpenPage(p)||evoAdminOnlyPages.has(p)))p="dashboard";'));
  assert.ok(corePanel.includes("function adminHubHtml()"));
  assert.ok(corePanel.includes('document.querySelector(\'#nav button[data-page="\' + page + \'"]\')'));
  assert.ok(corePanel.includes("Ky modul ende nuk është i lidhur"), "unavailable admin modules must not fail silently");
  assert.ok(!corePanel.includes("evoWorkerCanOpenPage") && !corePanel.includes("evoAdminOnlyPages"), "the admin hub must not modify worker authorization rules");
  for (const page of ["workers","projects","installations","priorities","finances","materials","guidelines","buildingbook"]) {
    assert.ok(corePanel.includes('["' + page + '"'), "admin hub must retain its existing destination: " + page);
  }
});


test("EVO CORE installation integrity audit paginates the full active registry", () => {
  const api = fs.readFileSync("api/evo-core.js", "utf8");
  assert.ok(api.includes("const installationPageSize = 500;"));
  assert.ok(api.includes(".range(offset, offset + installationPageSize - 1)"),
    "installation audit must inspect every page instead of stopping at the first 1,000 rows");
  assert.ok(api.includes('.order("id", { ascending: true })'),
    "pagination must use a stable tie-breaker");
  assert.ok(api.includes('installations.length + " instalime aktive u kontrolluan;'),
    "audit output must disclose the full number of records inspected");
  assert.ok(!api.includes('.limit(1000)'),
    "the integrity audit must not silently truncate its record set");
  assert.ok(api.includes("async function fetchAllRows(buildQuery, pageSize = 500)"),
    "project and position registries must share a complete paginated reader");
  assert.ok(api.includes("fetchAllRows(() => admin.from(\"projects\")"),
    "the project registry must not silently stop at a fixed row limit");
  assert.ok(api.includes("fetchAllRows(() => admin.from(\"work_positions\")"),
    "the position registry must not silently stop at a fixed row limit");
  assert.ok(api.includes('.order("id", { ascending: true })'),
    "all paginated registry reads must have a stable unique tie-breaker");
});

test("EVO CORE opens worker absence records directly from the admin hub and command", () => {
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  const appSource = fs.readFileSync("assets/app.js", "utf8");
  assert.ok(panel.includes('["worker-absences", "Mungesat e punëtorëve"'), "the admin hub must expose a direct worker-absence shortcut");
  assert.ok(panel.includes('action: "absences"'), "the Albanian absence command must be recognized by the allowlisted parser");
  assert.ok(panel.includes('window.__evoFinanceSection = "payroll"'), "the shortcut must select the payroll/absence tab before navigation");
  assert.ok(appSource.includes('if(window.__evoFinanceSection==="payroll"){financeSection="payroll";window.__evoFinanceSection=null}'), "the finance module must consume the requested payroll tab when it initializes");
  assert.ok(appSource.includes('id="workerAbsenceForm"'), "the destination must contain the existing administrator-only absence form");
  assert.ok(appSource.includes('db.rpc("evo_record_worker_absence"'), "absence recording must continue through the protected existing RPC");
  assert.ok(appSource.includes('db.rpc("evo_void_worker_absence"'), "absence correction must continue through the protected existing RPC");
  assert.ok(appSource.includes("Zbritja mujore"), "the payroll screen must display the absence deduction");
});

test("EVO CORE command example matches an accepted allowlisted command", () => {
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(panel.includes('placeholder="p.sh. Kontrollo sistemin / Shfaq projektet / Hap punëtorët"'),
    "the displayed examples must match supported Albanian commands");
  assert.ok(panel.includes('"evo core": "core"'),
    "the displayed example's module name must be allowlisted");
  assert.ok(panel.includes("function parseSafeCommand(raw)"),
    "the command parser must remain deterministic and allowlisted");
  for (const action of ['action: "audit"', 'action: "projects"', 'action: "positions"', 'action: "changes"', 'action: "navigate"']) {
    assert.ok(panel.includes(action), "EVO CORE must recognize supported command: " + action);
  }
  assert.ok(panel.includes("executeReadOnlyCommand(command)"), "read-only commands must dispatch to existing safe views");
});

test("EVO CORE stays read-only, admin-only and owner-bound", () => {
  const coreApi = fs.readFileSync("api/evo-core.js", "utf8");
  assert.ok(coreApi.includes('if (req.method !== "GET")'));
  assert.ok(coreApi.includes('profile.role !== "admin"'));
  assert.ok(coreApi.includes('profile.is_active === false'));
  assert.ok(coreApi.includes("requireEvoOwner(authData.user.id, res)"));
  assert.ok(coreApi.includes('mode: "read_only_runtime_audit"'));
  assert.ok(coreApi.includes("automaticChangesAllowed: false"));
  assert.ok(!/\.from\([^)]*\)\.(insert|upsert|update|delete)\s*\(/.test(coreApi), "CORE audit must not mutate database records");
  assert.ok(app.includes('if(!admin()&&(!evoWorkerCanOpenPage(p)||evoAdminOnlyPages.has(p)))p="dashboard";'));
});


test("EVO CORE exposes read-only project and position registries", () => {
  const coreApi = require("fs").readFileSync(require("path").join(__dirname, "../api/evo-core.js"), "utf8");
  const panel = require("fs").readFileSync(require("path").join(__dirname, "../assets/evo-core-panel.js"), "utf8");
  assert.ok(coreApi.includes('requestedView === "projects"'));
  assert.ok(coreApi.includes('requestedView === "positions"'));
  assert.ok(coreApi.includes('readOnly: true'));
  assert.ok(panel.includes("evoCoreLoadProjects"));
  assert.ok(panel.includes("evoCoreLoadPositions"));
  assert.ok(panel.includes("Vetëm lexim"));
  assert.ok(coreApi.includes('requestedView === "projects"'));
  assert.ok(coreApi.includes('requestedView === "positions"'));
  assert.ok(coreApi.includes('requestedView === "changes"'));
  assert.ok(coreApi.includes('id: "installationIntegrity"'));
  assert.ok(coreApi.includes('"Status i marrë/proces pa punëtor"'));
  assert.ok(coreApi.includes('"Mungon lista burimore"'));
});

test("EVO uses one Intervenimet rubric, keeps Njoftimet separate, and offers three persistent themes", () => {
  assert.ok(app.includes('shell("Intervenimet"'));
  assert.ok(!app.includes("Detyrat prioritare") && !app.includes("Intervenimet prioritare"), "the retired rubric name must not appear in the worker/admin app");
  assert.ok(app.includes("showDirectorNoticeForm") && app.includes("Njoftimet nuk u ngarkuan"), "director notices remain a separate announcement flow");
  assert.ok(html.includes('id="evoThemeSelect"'));
  for (const theme of ["midnight", "light", "classic"]) {
    assert.ok(html.includes('value="' + theme + '"') || app.includes('"' + theme + '"'));
  }
  assert.ok(app.includes('localStorage.getItem("evo-theme")'));
  assert.ok(app.includes('addEventListener("change",()=>applyEvoTheme(evoThemeSelect.value))'));
});

test("EVO CORE names the active intervention module once and marks the old intervention registry as historical", () => {
  const coreApi = fs.readFileSync("api/evo-core.js", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(panel.includes("Regjistri i intervenimeve dhe riparimeve"));
  assert.ok(!panel.includes("Detyrat prioritare"));
  assert.ok(coreApi.includes('["Intervenimet aktive", "evo_priority_tasks", "priorityTasks"]'));
  assert.ok(coreApi.includes('["Regjistri historik i intervenimeve", "evo_interventions", "interventions"]'));
  assert.ok(!coreApi.includes('["Detyrat prioritare"'));
});

test("worker project detail is minimal and administrative registers stay in the administrator view", () => {
  const start = app.indexOf("async function openProjectWork(projectId)");
  const end = app.indexOf("\nasync function ", start + 30);
  assert.ok(start >= 0 && end > start, "project detail loader boundaries must exist");
  const project = app.slice(start, end);
  assert.ok(project.includes('root.innerHTML=\'<div class="card"><h3>\'+esc(project.name)+\'</h3><p class="small muted">Projekti është aktiv. Për raportim përdor rubrikën “Raporti im”.</p></div>\';'),
    "worker project detail must contain only the basic project summary and link to the existing report area");
  assert.ok(project.includes("if(admin()){\n   await renderProjectDailyReports(projectId,root);"),
    "daily reports, intervention archive and free-text report review must be administrator-only");
  assert.ok(project.includes('admin()?db.from("evo_gpon_reports")'),
    "worker project view must not query GPON report archives");
  assert.ok(project.includes('admin()?db.from("evo_installation_batches")'),
    "worker project view must not query installation batch archives");
  assert.ok(project.includes('admin()?db.from("evo_gpon_expansion_records")'),
    "worker project view must not query GPON expansion registers");
  assert.ok(!project.includes('if(!admin()&&project.status==="active")root.insertAdjacentHTML("beforeend",'),
    "project page must not add a duplicate worker report form");
});

test("worker dashboard exposes project details without prices and mobile navigation uses Intervenimet", () => {
  assert.ok(app.includes("Shiko hollësitë e projektit"));
  assert.ok(app.includes("project.description"));
  assert.ok(html.includes('<span>Intervenimet</span>'));
  assert.ok(!html.includes('<span>Detyrat</span>'));
  assert.ok(html.includes('id="evo-albanian-branding-final"'));
  assert.ok(html.includes("#b51227"));
  assert.ok(sw.includes("evo-shell-v62"));
  assert.ok(html.includes("app.js?v=133"));
});


test("EVO CORE operations adapter is owner-only, GET-only and strictly read-only", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  assert.ok(api.includes('if (req.method !== "GET")'), "mutating HTTP methods must be rejected");
  assert.ok(api.includes('profile.role !== "admin"') && api.includes('profile.is_active === false'));
  assert.ok(api.includes("requireEvoOwner(authData.user.id, res)"), "the exact EVO owner gate must be enforced");
  assert.ok(api.indexOf("requireEvoOwner(authData.user.id, res)") < api.indexOf('if (view === "installations")'));
  assert.ok(api.includes('view === "installations"'));
  assert.ok(api.includes('view === "priorities"'));
  assert.ok(api.includes('view === "intervention-expenses"'));
  assert.ok(api.includes("readOnly: true"));
  assert.ok(![".insert(", ".upsert(", ".update(", ".delete("].some(op => api.includes(op)), "the adapter must not write to Supabase");
  assert.ok(!api.includes(".rpc("), "the adapter must not invoke database mutation functions");
  assert.ok(api.includes('.order("created_at", { ascending: false })'), "installation view must sort by the verified created_at field");
});


test("EVO CORE routes Albanian installation and intervention commands to owner-only read views", () => {
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  for (const action of ['action: "installations"', 'action: "priorities"', 'action: "expenses"']) {
    assert.ok(panel.includes(action), "command parser must recognize " + action);
  }
  for (const id of ["evoCoreLoadInstallations", "evoCoreLoadPriorities", "evoCoreLoadExpenses"]) {
    assert.ok(panel.includes(id), "panel must expose " + id);
  }
  assert.ok(panel.includes('const endpoint = "/api/evo-core?view=";'));
  assert.ok(api.includes('view === "installations"'));
  assert.ok(api.includes('view === "priorities"'));
  assert.ok(api.includes('view === "intervention-expenses"'));
  assert.ok(api.includes("requireEvoOwner(authData.user.id, res)"));
  assert.ok(![".insert(", ".upsert(", ".update(", ".delete("].some(op => api.includes(op)));
});


test("EVO CORE installation register resolves claimant names without exposing worker access changes", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(api.includes('db.from("profiles").select("id,full_name").in("id", workerIds)'));
  assert.ok(api.includes("claimant: workers.get(row.claimed_by) || null"));
  assert.ok(panel.includes("item.claimant?.full_name"));
  assert.ok(panel.includes('item.claimed_by ? "ID: " + item.claimed_by : "Pa caktuar"'));
});

test("EVO CORE intervention expense register exposes submitted line-item evidence read-only", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(api.includes('select("id,report_id,position_id,quantity,unit,description,unit_price_snapshot,line_total")'));
  assert.ok(api.includes("(itemsByReport.get(row.id) || []).map(item => ({"));
  assert.ok(panel.includes("Shfaq pozicionet ("));
  assert.ok(panel.includes("line.unit_price_snapshot"));
  assert.ok(panel.includes("line.line_total"));
  assert.ok(panel.includes("item.calculated_total"));
});


test("EVO CORE intervention expense register resolves catalog position names read-only", () => {
  const api = fs.readFileSync("lib/evo-core-operations.cjs", "utf8");
  const panel = fs.readFileSync("assets/evo-core-panel.js", "utf8");
  assert.ok(api.includes('db.from("work_positions").select("id,name,code,unit").in("id", positionIds)'));
  assert.ok(api.includes("position: positions.get(item.position_id) || null"));
  assert.ok(panel.includes("line.position?.name"));
  assert.ok(panel.includes("<th>Punëtori</th>"));
  assert.ok(!panel.includes("<th>Punëtori ID</th>"));
});

 
test("EVO restores the last authorized panel immediately after refresh", () => {
  assert.ok(app.includes('localStorage.getItem("evo_last_page_v1:"+String(profile?.id||session?.user?.id||""))'), "startup must recover the signed-in user's last panel when the URL has no page");
  assert.ok(app.includes('localStorage.setItem("evo_last_page_v1:"+String(profile?.id||session?.user?.id||""),p)'), "navigation must persist the selected panel");
  const goStart = app.indexOf("async function go(p,fromPop=false){");
  const labelLoad = app.indexOf("await window.loadEvoAdminLabels()", goStart);
  const pageSet = app.indexOf("page=p;", goStart);
  assert.ok(goStart >= 0 && pageSet > goStart && labelLoad > pageSet, "the active panel must be selected before optional admin label loading");
  assert.ok(app.includes('if(profile?.role==="worker"&&evoAdminOnlyPages.has(requested))return "dashboard";') && app.includes('if(profile?.role==="worker"&&(!evoWorkerCanOpenPage(target)||evoAdminOnlyPages.has(target)))return "dashboard";'), "restoration must retain worker page authorization");
});
