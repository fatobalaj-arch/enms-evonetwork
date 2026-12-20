"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const allow = app.match(/function evoWorkerCanOpenPage\(target\)\s*\{([\s\S]*?)\n\}/);
assert.ok(allow, "worker page authorization allowlist must exist");
for (const page of ["dashboard", "priorities", "installations", "reports", "annualleave"]) {
  assert.ok(allow[1].includes('"'+page+'"'), "worker must retain "+page);
}
assert.ok(allow[1].includes('"projects"'), "worker must see the active project registry");
for (const page of ["positions", "workers", "finances", "buildingbook", "materials", "terms", "guidelines", "core", "gpon"]) {
  assert.ok(!allow[1].includes('"'+page+'"'), "worker must not access "+page);
}
const projectTable = app.match(/function projectTable\(\)[\s\S]*?window\.deleteProjectFromAdmin/);
assert.ok(projectTable, "project table implementation must exist");
assert.match(projectTable[0], /p\.status!==\"archived\"/,
  "worker project list must be limited to non-archived projects");
assert.doesNotMatch(projectTable[0], /unit_price|contract_item_id|Çmimi|€/,
  "worker project list must not expose contract prices or financial values");
assert.match(html, /<button data-page="projects"><span>▣<\/span><span>Projektet<\/span><\/button>/,
  "worker mobile navigation must include the active project registry");

assert.match(html, /id="evoMobileNav"[^>]*>[\s\S]*?data-page="dashboard"[\s\S]*?data-page="installations"[\s\S]*?data-page="reports"[\s\S]*?data-page="priorities"[\s\S]*?id="evoMoreNav"/);
assert.match(html, /id="evo-worker-minimal-panel"/);

const workerApi = fs.readFileSync(path.join(root, "api/workers/manage.js"), "utf8");
const termsEvidence = workerApi.match(/if\(body\.action===\"work_terms_evidence\"\)\s*\{([\s\S]*?)\n\s*\}/);
assert.ok(termsEvidence, "worker terms evidence route must exist");
assert.match(termsEvidence[1], /termsProfile\.role!==\"admin\"/);
assert.match(termsEvidence[1], /requireEvoOwner\(userData\.user\.id,\s*res\)/,
  "terms evidence must require the verified EVO owner, not only the admin role");

console.log("PASS EVO worker minimal panel access and navigation guard");
