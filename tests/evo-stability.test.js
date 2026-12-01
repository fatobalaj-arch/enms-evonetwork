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
  assert.match(html, /<header class="top evo-global-header">/);
  assert.match(html, /evo-header-brand-copy/);
  assert.match(css, /@media\\(max-width:650px\\)\\{[\\s\\S]*?\\.evo-header-main\\{[\\s\\S]*?grid-template-columns:minmax\\(0,1fr\\) auto!important/);
  assert.match(css, /#enablePushBtn\\.evo-notification-button:not\\(\\.hidden\\)/);
  assert.match(css, /#evoProfileButton/);
  assert.match(css, /#app>\\.main>header\\.evo-global-header #rolepill\\{display:none!important\\}/);
  assert.match(css, /#app>\\.main>header\\.evo-global-header #topUser,[\\s\\S]*?display:none!important/);
  assert.match(css, /EVO global header — single source of truth/);
  assert.doesNotMatch(css, /Worker header rebuilt from the approved reference/);
  assert.match(html, /\\/assets\\/evo\\.css\\?v=5/);
  assert.match(html, /\\/assets\\/app\\.js\\?v=75/);
  assert.match(sw, /evo-shell-v21/);
});
