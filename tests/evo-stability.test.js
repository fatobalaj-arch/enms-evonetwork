const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const app = fs.readFileSync("assets/app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");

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
  const matcherEnd = app.indexOf("function bindPriorityTaskToggles(root){", matcherStart);
  const matcherSource = app.slice(matcherStart, matcherEnd);
  const factorySource = `function createParser(positions) {
    const pos = positions;
    ${matcherSource}
    const normalizeEvoReportText = text => String(text || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();
    const workerPositionLabel = p => String(p.code || "") + " — " + String(p.name || "");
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
  const parsed = createParser(positions)("Jan shtrir 1800m FLET 12 fije ajrore\n1 xhunt 24 fije\n24 fije spajsim");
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
  assert.ok(html.includes("/assets/app.js?v=78"));
  const sw = fs.readFileSync("public-sw.js", "utf8");
  assert.ok(sw.includes('const CACHE_NAME="evo-shell-v27"'));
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
  assert.ok(html.includes('app.js?v=78'));
  assert.ok(serviceWorker.includes('const CACHE_NAME="evo-shell-v27";'));
});

test("startup no longer exports the missing install status setter", () => {
  assert.ok(!app.includes("setInstallStatus"));
});


test("worker report parser requires an explicit cable method and respects official fiber bands", () => {
  const start = app.indexOf("const parseReportDescription=description=>{");
  const end = app.indexOf("const applyDescriptionPositions=()=>{", start);
  assert.ok(start >= 0 && end > start, "report parser must exist");
  const parserSource = app.slice(start, end);
  const matcherStart = app.indexOf("function parseEvoConstructionWork(description,positions){");
  const matcherEnd = app.indexOf("function bindPriorityTaskToggles(root){", matcherStart);
  const matcherSource = app.slice(matcherStart, matcherEnd);
  const factorySource = "function createParser(positions) {\n" +
    "const pos = positions;\n" +
    matcherSource + "\n" +
    "const normalizeEvoReportText = text => String(text || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, ' ').trim();\n" +
    "const workerPositionLabel = p => String(p.code || '') + ' — ' + String(p.name || '');\n" +
    parserSource + "\nreturn parseReportDescription;\n}";
  const createParser = vm.runInNewContext("(" + factorySource + ")");
  const positions = [
    { id: "pull12", code: "LOT4-29.1", name: "Kabllo optike me tërheqje në gyp 1-12 fije", unit: "metër", is_active: true },
    { id: "pull60", code: "LOT4-29.2", name: "Kabllo optike me tërheqje në gyp 24-60 fije", unit: "metër", is_active: true },
    { id: "pull72", code: "LOT4-29.3", name: "Kabllo optike me tërheqje në gyp 72-144 fije", unit: "metër", is_active: true },
    { id: "blow12", code: "LOT4-30.1", name: "Kabllo optike me fryrje 1-12 fije", unit: "metër", is_active: true },
    { id: "blow72", code: "LOT4-30.3", name: "Kabllo optike me fryrje 72-144 fije", unit: "metër", is_active: true },
    { id: "inside12", code: "LOT4-31.1", name: "Kabllo optike brenda pa gyp 1-12 fije", unit: "metër", is_active: true },
    { id: "aerial", code: "LOT4-32", name: "Shtrirja ajrore 1-72 fije", unit: "metër", is_active: true }
  ];
  const parse = createParser(positions);
  assert.equal(parse("2000m FLET 72F futje me terheqje ne gyp")[0]?.position_id, "pull72");
  assert.equal(parse("200m ADSS 72F futje me fryrje ne gyp")[0]?.position_id, "blow72");
  assert.equal(parse("500m FLET 12F shtrirje ajrore ne shtylla")[0]?.position_id, "aerial");
  const unspecified = parse("500m FLET 12F shtrirje kabllo");
  assert.equal(Boolean(unspecified[0]?.ambiguous), true);
  assert.ok(!unspecified[0]?.position_id);
  assert.equal(parse("500m FLET 18F futje me terheqje ne gyp").length, 0);
});

test("intervention closeout fills catalog units and safely recognizes explicit cable pull into duct", () => {
  assert.ok(app.includes("data-unit="), "intervention catalog options must carry their official unit");
  assert.ok(app.includes('data-intervention-autofill'), "worker receives a visible confirmation for auto-filled positions");
  assert.ok(app.includes("parseEvoConstructionWork(comment.value,cache.positions||[])"), "interventions use the shared construction matcher");
  assert.ok(app.includes("quantity.value=item.quantity==null"), "auto-fill must populate the quantity");
  assert.ok(app.includes('min-width:180px') && app.includes('flex-wrap:wrap'), "intervention position, quantity and unit fields must wrap instead of compressing");
});

test("construction work matcher recognizes manhole cleaning and keeps ambiguous wall drilling unpriced", () => {
  const start = app.indexOf("function parseEvoConstructionWork(description,positions){");
  const end = app.indexOf("function bindPriorityTaskToggles(root){", start);
  assert.ok(start >= 0 && end > start, "shared construction matcher must exist");
  const source = app.slice(start, end);
  const matcher = vm.runInNewContext("(function(){ " + source + " return parseEvoConstructionWork; })()");
  const positions = [
    { id: "clean", code: "25.0", name: "Pastrimi i pusetave", unit: "copë", is_active: true },
    { id: "wall", code: "12.0", name: "Shpimi i mureve të brendshme", unit: "copë", is_active: true },
    { id: "concrete", code: "13.0", name: "Shpimi i pllakës dhe mureve nga betoni", unit: "copë", is_active: true },
    { id: "dig", code: "1.0", name: "Trasimi, mihja dhe mbulimi i kanalit", unit: "m³", is_active: true },
    { id: "canaleta", code: "19.1", name: "1.6x1.6 cm", description: "Montimi i kanaletave plastike me të gjitha pjesët përcjellëse. Specifikimi: 1.6x1.6 cm", unit: "m", is_active: true }
  ];
  const cleaned = matcher("Janë pastruar 4 puseta", positions);
  assert.equal(cleaned[0]?.position_id, "clean");
  assert.equal(cleaned[0]?.quantity, 4);
  assert.equal(cleaned[0]?.unit, "copë");
  const drilled = matcher("Janë bërë 8 vrima në mur betoni", positions);
  assert.equal(drilled[0]?.position_id, "concrete");
  assert.equal(drilled[0]?.quantity, 8);
  const ambiguous = matcher("Janë bërë 8 vrima në mur", positions);
  assert.equal(ambiguous[0]?.ambiguous, true);
  assert.equal(ambiguous[0]?.position_id, undefined);
  const excavated = matcher("U mihën 12 m3 kanal në kategori të dytë", positions);
  assert.equal(excavated[0]?.position_id, "dig");
  assert.equal(excavated[0]?.quantity, 12);
  const channel = matcher("U montuan 120 m kanaletë plastike 1.6x1.6 cm", positions);
  assert.equal(channel[0]?.position_id, "canaleta");
  assert.equal(channel[0]?.quantity, 120);
  assert.equal(channel[0]?.unit, "m");
});

test("intervention closeout and daily reports share construction work recognition", () => {
  assert.ok(app.includes("parseEvoConstructionWork(comment.value,cache.positions||[])"));
  assert.ok(app.includes("parseEvoConstructionWork(line,pos)"));
  assert.ok(app.includes("EVO identifikoi"));
});


test("construction matcher recognizes additional official LOT4 work descriptions without guessing missing specifications", () => {
  const start=app.indexOf("function parseEvoConstructionWork(description,positions){");
  const end=app.indexOf("function bindPriorityTaskToggles(root){",start);
  assert.ok(start>=0&&end>start);
  const matcher=vm.runInNewContext("(function(){"+app.slice(start,end)+"return parseEvoConstructionWork;})()");
  const positions=[
    ["3","Trasimi me makine speciale", "metër"],["7","Prerja dhe thyerja e asfaltit", "m³"],
    ["8","Furnizimi dhe shtrirja e asfaltit", "m3"],["9","Armaturë e brirëzuar", "kg"],
    ["11","Heqja e skajorëve", "m"],["14","Shpimi nën rrugë dhe vendosja e gypit PE", "metër"],
    ["16","Ngritja e shtyllës së drurit", "copë"],["17","Ngritja e shtyllës së betonit", "copë"],
    ["18","Montimi i gypave FeZn në ura", "metër"],["21","Vendosja e kapakut të pusetës", "copë"],
    ["23.1","Gyp PEHD Ø32mm", "metër"],["23.2","Gyp PEHD Ø50mm", "metër"],
    ["23.4","Dy gypa PEHD Ø50mm", "metër"],["24.1","Gyp i brinjëzuar Ø16mm", "metër"],
    ["24.2","Gyp i brinjëzuar Ø32mm", "metër"],["26.1","Test depërtueshmërie Ø50", "metër"],
    ["26.2","Test depërtueshmërie Ø110", "metër"],["27.1","Nxjerrja e kabllos optike deri 40x4", "metër"],
    ["27.2","Nxjerrja e kabllos 100x4", "metër"],["27.3","Nxjerrja e kabllos 300x4", "metër"],
    ["28","Riparimi i sipërfaqes", "copë"],["33.1","Montimi i ODF 48 fije", "copë"],
    ["33.2","Montimi i ODF 72 fije", "copë"],["34.1","Montimi i Patch Panel 12 fije", "copë"],["34.2","Montimi i Patch Panel 24 fije", "copë"],["40","Montimi i kutive FDB", "copë"],["35.1","Montimi kabinet 18U", "copë"],
    ["35.2","Montimi kabinet 28U", "copë"],["36","Montimi i splitterit optik", "copë"],
    ["37","Montimi i mbajtësit metalik të kabllos optike", "copë"],
    ["38","Montimi i prizës optike SC", "copë"],["39","Montimi i kutisë degëzuese", "copë"],
    ["42","Ndërtimi i rrjetit të brendshëm", "konsumator"],["43","Instalimi i klientëve ONT", "konsumator"],
    ["44","Ndërtimi i rrjetit sekondar drop te klienti", "konsumator"],
    ["48.1","Punëtor inxhinier i kualifikuar", "orë"],["48.2","Punëtor teknik instalues", "orë"]
  ].map(([code,name,unit])=>({id:code,code:"LOT4-"+code,name,unit,is_active:true}));
  const cases=[
    ["30m trasim me makine speciale ne asfalt","3",30],
    ["2 m3 thyerje dhe prerje betoni","7",2],
    ["3 m3 asfalt","8",3],
    ["120 kg armature","9",120],
    ["40m skajore rruge","11",40],
    ["18m shpim nen rruge dhe vendosje gyp PEHD 110","14",18],
    ["2 shtylla druri u ngriten","16",2],
    ["1 shtylle betoni u ngrit","17",1],
    ["12m gyp FeZn ne ure","18",12],
    ["3 kapake pusete u vendosen","21",3],
    ["100m gyp PEHD Ø32","23.1",100],
    ["100m gyp PEHD Ø50","23.2",100],
    ["100m dy gypa PEHD Ø50","23.4",100],
    ["80m gyp i brinjezuar Ø16","24.1",80],
    ["80m gyp i brinjezuar Ø32","24.2",80],
    ["100m test depertueshmerie gyp Ø50","26.1",100],
    ["100m test depertueshmerie gyp Ø110","26.2",100],
    ["200m nxjerrje kabllo optike deri 40x4 ne depo","27.1",200],
    ["200m nxjerrje kabllo bakri 100x4 ne depo","27.2",200],
    ["200m nxjerrje kabllo 300x4 ne depo","27.3",200],
    ["4 cope riparim siperfaqe muri","28",4],
    ["1 cope montim ODF 48 fije","33.1",1],
    ["1 cope montim ODF 72 fije","33.2",1],
    ["1 cope montim Patch Panel 12 fije","34.1",1],
    ["1 cope montim Patch Panel 24 fije","34.2",1],
    ["5 fdb montuar","40",5],
    ["2 cope montim kabinet 18U","35.1",2],
    ["2 cope montim kabinet 28U","35.2",2],
    ["3 cope montim splitter optik","36",3],
    ["4 cope montim mbajtes metalik kabllo optike","37",4],
    ["5 cope montim prize optike SC","38",5],
    ["2 cope montim kuti degezuese","39",2],
    ["3 konsumator ndertim rrjet i brendshem","42",3],
    ["2 klient instalim ONT","43",2],
    ["2 klient drop rrjet sekondar","44",2],
    ["8 ore punetor inxhinier i kualifikuar","48.1",8],
    ["8 ore punetor teknik instalues","48.2",8]
  ];
  for(const [description,code,quantity] of cases){
    const result=matcher(description,positions);
    assert.equal(result.length,1,description);
    assert.equal(result[0].position_id,code,description);
    assert.equal(result[0].quantity,quantity,description);
  }
  assert.equal(matcher("80m gyp PEHD vendosje",positions)[0]?.ambiguous,true,"missing PEHD diameter must not be guessed");
  assert.equal(matcher("80m gyp i brinjezuar vendosje",positions)[0]?.ambiguous,true,"missing corrugated duct diameter must not be guessed");
  assert.equal(matcher("1 cope montim ODF",positions)[0]?.ambiguous,true,"ODF without fiber capacity must not default to 48 fibers");
  assert.equal(matcher("1 cope montim Patch Panel",positions)[0]?.ambiguous,true,"Patch Panel without 12/24 fiber capacity must not be guessed");
  assert.equal(matcher("Patch Panel",positions)[0]?.ambiguous,true,"Patch Panel fallback must not default to 12 fibers");
});

test("intervention description auto-fill removes stale rows and preserves manually edited rows", () => {
  const start = app.indexOf('root.addEventListener("change",event=>{', app.indexOf("function bindPriorityTaskToggles(root){"));
  const end = app.indexOf('root.addEventListener("submit",async event=>{', start);
  assert.ok(start >= 0 && end > start, "intervention handlers must exist");
  const handlers = app.slice(start, end);
  assert.ok(handlers.includes('editedRow.dataset.autoParsed="manual"'), "manual edits must not be overwritten by later description changes");
  assert.ok(handlers.includes("usedAutoRows=new Set()"), "the current parse must track auto-filled rows");
  assert.ok(handlers.includes('row.dataset.autoParsed==="true"&&!usedAutoRows.has(row)'), "stale auto-filled rows must be removed when the description changes");
  assert.ok(!handlers.includes("if(!parsed.length)return"), "an empty or unmatched description must still clear stale auto-filled rows");
});


test("EVO Intelligence is admin-only, read-only, and checks real operational sources", () => {
  assert.ok(html.includes('data-page="intelligence"'), "admin navigation must expose EVO Intelligence");
  assert.ok(app.includes('async function renderEvoIntelligence(){'), "the intelligence page must have a dedicated renderer");
  const intelligence = app.slice(app.indexOf("async function renderEvoIntelligence(){"), app.indexOf("async function render(){", app.indexOf("async function renderEvoIntelligence(){")));
  assert.ok(intelligence.includes('if(!admin())'), "the intelligence page must enforce the administrator role");
  for (const table of ["projects", "evo_project_closeout_state", "evo_billing_entries", "evo_operating_expenses", "work_reports", "evo_gpon_reports"]) {
    assert.ok(intelligence.includes('from("' + table + '")'), "intelligence must read " + table);
  }
  assert.ok(!/\.insert\(|\.update\(|\.upsert\(|\.delete\(/.test(intelligence), "intelligence must not mutate operational records");
  assert.ok(intelligence.includes("source_revision") && intelligence.includes("refreshed_revision"), "project closeout revision drift must be checked");
  assert.ok(intelligence.includes("arithmeticErrors") && intelligence.includes("missingLinks"), "billing link and arithmetic anomalies must be checked");
  assert.ok(intelligence.includes("nuk paraqiten si fitim neto"), "the page must not misrepresent billed amounts as net profit");
  assert.ok(intelligence.includes('from("evo_worker_payroll")'), "payroll must be read from the payroll register");
  assert.ok(intelligence.includes("payrollUnpaid"), "unpaid payroll must be surfaced as a register difference");
  assert.ok(intelligence.includes("approvedWork+approvedGpon"), "approved report counts must be separated from pending reports");
});
