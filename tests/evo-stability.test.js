const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const app = fs.readFileSync("assets/app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const appAssetVersion = html.split("/assets/app.js?v=")[1]?.split('"')[0];

function getTodaySummarySource() {
  const start = app.indexOf("function directorTodayWorkSummaryHtml(){");
  const end = app.indexOf("function directorPremiumSummaryHtml(){", start);
  assert.ok(start >= 0 && end > start, "daily work summary function must exist");
  return app.slice(start, end).trim();
}

test("director dashboard includes today's daily work summary and its responsive styles", () => {
  assert.equal((app.match(/function directorTodayWorkSummaryHtml\(\)\{/g) || []).length, 1);
  assert.ok(app.includes("directorTodayWorkSummaryHtml()+"), "summary must render on the director dashboard");
  assert.ok(html.includes('id="evo-director-today-summary"'), "summary CSS must be present");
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

test("worker report description maps cable laying and splice quantities to separate contract lines", () => {
  const start = app.indexOf("const parseReportDescription=description=>{");
  const end = app.indexOf("const applyDescriptionPositions=()=>{", start);
  assert.ok(start >= 0 && end > start, "report parser must exist");
  const parserSource = app.slice(start, end);
  const matcherStart = app.indexOf("function parseEvoConstructionWork(description,positions){");
  assert.ok(matcherStart >= 0 && matcherStart < start, "construction matcher must precede the daily parser");
  const matcherSource = app.slice(matcherStart, start);
  const factorySource = `function createParser(positions) {
    const pos = positions;
    const normalizeEvoReportText = text => String(text || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();
    const workerPositionLabel = p => String(p.code || "") + " — " + String(p.name || "");
    ${matcherSource}
    ${parserSource}
    return parseReportDescription;
  }`;
  const createParser = vm.runInNewContext("(" + factorySource + ")");
  const positions = [
    { id: "duct", code: "LOT4-29.1", name: "Kabllo optike në gyp", unit: "metër", is_active: true },
    { id: "inside", code: "LOT4-31.1", name: "Kabllo brenda", unit: "metër", is_active: true },
    { id: "aerial", code: "LOT4-32", name: "Shtrirja ajrore 1-72 fije", unit: "metër", is_active: true },
    { id: "mount", code: "LOT4-40", name: "Montimi i ODF/kuti shpërndarëse/xhuntë", unit: "copë", is_active: true },
    { id: "splice", code: "LOT4-41", name: "Spajsimi i fibrave optike", unit: "fije", is_active: true }
  ];
  const parsed = createParser(positions)("Jan shtrir 1800 metra FLET 12 fije\n1 xhunt 24 fije\n24 fije spajsim");
  const result = Array.from(parsed, item => ({
    code: positions.find(p => p.id === item.position_id)?.code || null,
    quantity: item.quantity,
    unit: item.unit,
    ambiguous: Boolean(item.ambiguous)
  }));
  assert.deepEqual(result, [
    { code: "LOT4-32", quantity: 1800, unit: "metër", ambiguous: false },
    { code: null, quantity: 1, unit: "copë", ambiguous: true },
    { code: "LOT4-41", quantity: 24, unit: "fije", ambiguous: false }
  ]);
  assert.ok(Array.from(parsed)[1].label.includes("mos e llogarit si spajsim"));
  assert.equal(Array.from(parsed)[1].candidateIds.join(","), "mount");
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
  assert.ok(html.includes('evo-header-brand-logo"><img src="/evo-icon-v2.svg" alt="EVO">'));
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
  assert.ok(html.includes('id="evo-auth-app-visibility-contract"'));
  assert.ok(html.includes("#auth:not(.hidden)~#app{display:none!important"));
  assert.ok(html.includes("#app.app.hidden{display:none!important"));
  assert.ok(app.includes('Detaje teknike: \"+safeDetail+\"</div>'));
  assert.ok(app.includes("const safeDetail=String(detail).replace"));
});

test("mobile navigation labels are compact and installation cards wrap long text", () => {
  for (const label of ["Instalim", "Interv.", "Raport", "Projekt", "Menu"]) assert.ok(html.includes("<span>" + label + "</span>"));
  assert.ok(html.includes('id="evo-mobile-compact-layout"'));
  assert.ok(html.includes(".evo-install-data-cell>b{display:block!important"));
  assert.ok(html.includes("calc(78px + env(safe-area-inset-bottom))"));
});

test("expired push endpoints are cleaned quietly and cleanup errors remain observable", () => {
  const reportsApi = fs.readFileSync("api/reports.js", "utf8");
  assert.ok(reportsApi.includes("ENMS stale push subscription cleanup"));
  assert.ok(reportsApi.includes("continue; // Expired endpoints are expected"));
  assert.ok(reportsApi.includes("pushError.statusCode === 404 || pushError.statusCode === 410"));
});

test("single-flight auth startup state is initialized before auth callbacks", () => {
  const declaration = app.indexOf("let completedStartupToken=null,activeStartupToken=null,activeStartupPromise=null;");
  const callback = app.indexOf("db.auth.onAuthStateChange((event,s)=>");
  assert.ok(declaration >= 0 && callback > declaration);
  assert.equal((app.match(/let completedStartupToken=null,activeStartupToken=null,activeStartupPromise=null;/g) || []).length, 1);
});

test("project closeout keeps work/materials separate and blocks incomplete billable lines while preserving unused plan positions", () => {
  assert.ok(app.includes('window.__evoCloseAfterExportProjectId=id;'));
  assert.ok(app.includes('financeSection="settlement";'));
  assert.ok(app.includes('go("finances");'));
  assert.ok(app.includes("const unlinkedRows=billableRows.filter(row=>!row.match||row.isExtra);"));
  assert.ok(app.includes("const invalidMaterialRows=materialRows.filter(row=>(!row.materialCatalogItem&&!row.materialCode)||row.price===null||row.price===\"CONFLICT\");"));
  assert.ok(app.includes('catalogName.includes("pkv 22")&&catalogName.includes("130 150")'), "HALLKA must resolve only to the exact PKV-22 130–150mm catalog item");
  assert.ok(app.includes("if(unlinkedRows.length||invalidPriceRows.length||invalidMaterialRows.length)"));
  assert.ok(app.includes('db.functions.invoke("evo-project-closeout-worker"'));
  assert.ok(app.includes("materialContractTotal+workContractTotal"));
  assert.ok(app.includes("Number(c.position_no)===Number(codePosition)"), "legacy LOT4 codes must match numeric contract positions such as 39 and 39.0");
  const closeoutWorker = fs.readFileSync("supabase/functions/evo-project-closeout-worker/index.ts", "utf8");
  assert.ok(closeoutWorker.includes("Number(c.position_no)===Number(codePosition)"));
  assert.ok(closeoutWorker.includes("Testim/matje sinjali – evidencë operative pa faturim"));
  assert.ok(app.includes("Evidenca operative"));
  assert.ok(app.includes("window.__evoCloseoutExportedRevision=Number(exportState.source_revision)"));
  assert.ok(app.includes('update({status:"completed"})'));
});


test("worker dashboard layout has explicit final styles and fresh shell assets", () => {
  const serviceWorker = fs.readFileSync("public-sw.js", "utf8");
  assert.ok(html.includes('id="evo-worker-dashboard-final-polish"'));
  assert.ok(html.includes("grid-template-columns:repeat(4,minmax(0,1fr))!important"));
  assert.ok(html.includes("grid-template-columns:repeat(2,minmax(0,1fr))!important"));
  assert.ok(appAssetVersion && html.includes('app.js?v='+appAssetVersion));
  assert.match(serviceWorker,/const CACHE_NAME="evo-shell-v[0-9]+";/);
});

test("startup no longer exports the missing install status setter", () => {
  assert.ok(!app.includes("setInstallStatus"));
});


test("EVO construction matcher is integrated into daily reports and keeps ambiguous work unpriced", () => {
  assert.ok(app.includes("function parseEvoConstructionWork(description,positions){"));
  assert.ok(app.includes("const construction=parseEvoConstructionWork(line,pos);"));
  const start=app.indexOf("function parseEvoConstructionWork(description,positions){");
  const end=app.indexOf("\n}\n",start);
  assert.ok(start>=0&&end>start);
  const matcher=vm.runInNewContext("(function(){"+app.slice(start,end+2)+";return parseEvoConstructionWork;})()");
  const positions=[
    {id:"drill-wall",code:"12",name:"Shpimi i mureve të brendshme",unit:"copë",is_active:true,category:"Punët ndërtimore dhe profesionale"},
    {id:"drill-concrete",code:"13",name:"Shpimi i pllakës dhe mureve nga betoni",unit:"copë",is_active:true,category:"Punët ndërtimore dhe profesionale"},
    {id:"duct-pull",code:"29.1",name:"Kabllo optike me tërheqje në gyp 1-12 fije",unit:"metër",is_active:true,category:"Punët ndërtimore dhe profesionale"},
    {id:"splice",code:"41",name:"Spajsimi i fibrave optike",unit:"fije",is_active:true,category:"Punët ndërtimore dhe profesionale"}
  ];
  const pull=matcher("200m FLET 12F futje me terheqje ne gyp",positions);
  assert.equal(pull[0]?.position_id,"duct-pull");
  assert.equal(pull[0]?.quantity,200);
  const splice=matcher("24 fije spajsim",positions);
  assert.equal(splice[0]?.position_id,"splice");
  assert.equal(splice[0]?.quantity,24);
  const ambiguous=matcher("8 vrima ne mur",positions);
  assert.equal(ambiguous[0]?.ambiguous,true);
  assert.equal(ambiguous[0]?.position_id,undefined);
});

test("worker daily reports are free-text first and do not require catalog positions", () => {
  const start = app.indexOf("async function formReport(){");
  const end = app.indexOf("function formWorker(){", start);
  assert.ok(start >= 0 && end > start, "worker report form boundaries must exist");
  const form = app.slice(start, end);
  assert.ok(form.includes("items:[]"), "daily free-text reports must be sent without forced catalogue rows");
  assert.ok(form.includes("Nuk ke nevojë të zgjedhësh pozicione"), "workers must be told that catalogue positions and prices are not required");
  assert.ok(!form.includes("ri-position") && !form.includes("reportitems"), "worker report form must not render forced position selectors");
});

test("daily report API enforces Indoor residential-only restrictions while worker UI stays free-text", () => {
  const reportsApi = fs.readFileSync("api/reports.js", "utf8");
  const intelligenceMigration = fs.readFileSync("supabase/migrations/20261206213000_evo_daily_report_intelligence.sql", "utf8");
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
  assert.ok(reportForm.includes("Nuk ke nevojë të zgjedhësh pozicione"));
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
