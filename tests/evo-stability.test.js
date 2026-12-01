const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("assets/app.js", "utf8");
const sw = fs.readFileSync("public-sw.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("assets/evo.css", "utf8");

test("refresh drops stale responses before mutating the shared cache", () => {
  assert.match(app, /let refreshGeneration=0,refreshPromise=null,refreshRequested=false;/);
  assert.match(app, /async function refresh\(\)\{\s*if\(refreshPromise\)\{refreshRequested=true;return refreshPromise;\}/);
  assert.match(app, /async function performRefresh\(\)\{\s*const currentRefresh=\+\+refreshGeneration;/);
  assert.match(app, /if\(currentRefresh!==refreshGeneration\)return;\s*const \[projectsResult,positionsResult,reportsResult,itemsResult\]=baseResults;/);
  assert.match(app, /if\(currentRefresh!==refreshGeneration\)return;\s*cache\.installations=x\.orders/);
});

test("asynchronous panel setup is awaited by the router", () => {
  assert.match(app, /else if\(page==="materials"\)\{\s*await renderMaterialManagement\(\);/);
  assert.match(app, /if\(admin\(\)\)await loadDefaultContractSettings\(\);/);
});

test("intervention register exposes additional records instead of hiding after ten", () => {
  assert.match(app, /let priorityVisibleLimit=10;/);
  assert.match(app, /allVisibleTasks\.slice\(0,priorityVisibleLimit\)/);
  assert.match(app, /id="priorityShowMore"/);
  assert.match(app, /priorityVisibleLimit\+=10/);
});

test("finance rendering ignores stale generations and checks missing form nodes", () => {
  assert.match(app, /let financeRenderGeneration=0;/);
  assert.match(app, /const renderGeneration=\+\+financeRenderGeneration;/);
  assert.match(app, /if\(renderGeneration!==financeRenderGeneration\)return;/);
  assert.match(app, /Formularët financiarë nuk u krijuan saktë/);
});

test("service worker fetches versioned app assets before using offline cache", () => {
  assert.match(sw, /url\.pathname\.startsWith\("\/assets\/"\)/);
  assert.match(sw, /fetch\(request,\{cache:"no-store"\}\)/);
  assert.match(sw, /return cached\|\|Response\.error\(\)/);
  assert.match(html, /\/assets\/app\.js\?v=\d+/);
  assert.match(html, /\/assets\/evo\.css\?v=\d+/);
  assert.doesNotMatch(html, /<style\b/i);
  assert.ok(css.length > 150000, "external stylesheet should contain the preserved EVO styles");
});


test("mobile global header stays compact and preserves hidden notification state", () => {
  assert.ok(html.includes('<header class="top evo-global-header">'));
  assert.ok(html.includes("evo-header-brand-copy"));
  assert.ok(css.includes("@media(max-width:650px)"));
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr) auto!important"));
  assert.ok(css.includes("#enablePushBtn.evo-notification-button:not(.hidden)"));
  assert.ok(css.includes("#evoProfileButton"));
  assert.ok(css.includes("#app>.main>header.evo-global-header #rolepill{display:none!important}"));
  assert.ok(css.includes("#topUser,"));
  assert.ok(css.includes(".evo-top-user-compat{display:none!important}"));
  assert.ok(css.includes("EVO global header — single source of truth"));
  assert.ok(css.includes("FINAL MOBILE/SCROLL BACKGROUND REMOVAL"));
  assert.ok(!css.includes("upload.wikimedia.org/wikipedia/commons/3/36/Flag_of_Albania.svg"));
  assert.ok(!css.includes('body::after{content:"";position:fixed'));
  assert.ok(!css.includes("#evo-flag-watermark{position:fixed"));
  assert.ok(css.includes("body::before,body::after"));
  assert.ok(css.includes("#evo-flag-watermark,#evo-eagle-watermark"));
  assert.ok(!css.includes("Worker header rebuilt from the approved reference"));
  assert.ok(html.includes("/assets/evo.css?v=8"));
  assert.ok(html.includes("/assets/app.js?v=80"));
  assert.ok(sw.includes("evo-shell-v28"));
  assert.match(app, /\.filter\(i=>i\.position_id\|\|i\.quantityRaw\|\|i\.unit\)/);
  assert.match(app, /if\(unit\)\{input\.value=unit;input\.readOnly=true;/);
  assert.match(app, /Njësia plotësohet automatikisht/);
});

test("worker catalog uses clear contract meanings and safe product matching",()=>{
 assert.match(app,/Montimi i kanaletave plastike — 4 × 4 cm/);
 assert.match(app,/Futja e kabllit optik me tërheqje në gypa — 1–12 fije/);
 assert.match(app,/Montimi i Patch Panel — 12 fije/);
 assert.match(app,/const workerPositionSearch=p=>/);
 assert.match(app,/const productCount=m\?null:line\.match/);
 assert.match(app,/candidateIds:candidates\.map\(x=>x\.id\)/);
 assert.match(app,/const normalizeSearch=value=>String\(value\|\|\"\"\)/);
 assert.match(app,/nuk e zgjodhi pozicionin e kabllit/);
});

test("isolated Preview login explains that real-account auth is disabled",()=>{
 const loginApi=fs.readFileSync("api/workers/manage.js","utf8");
 assert.match(loginApi,/preview-disabled\.invalid/);
 assert.match(loginApi,/PREVIEW_DISABLED_NO_DATABASE/);
 assert.match(loginApi,/ambient testues i Preview/);
 assert.match(loginApi,/hyrja me llogarinë reale është çaktivizuar/i);
});
