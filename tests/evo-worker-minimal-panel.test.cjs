"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const allow = app.match(/function evoWorkerCanOpenPage\(target\)\s*\{([\s\S]*?)\n\}/);
assert.ok(allow, "worker page authorization allowlist must exist");
for (const page of ["dashboard", "priorities", "installations", "reports"]) {
  assert.ok(allow[1].includes('"'+page+'"'), "worker must retain "+page);
}
for (const page of ["projects", "annualleave", "positions", "workers", "finances", "buildingbook", "materials", "terms", "guidelines", "core", "gpon"]) {
  assert.ok(!allow[1].includes('"'+page+'"'), "worker must not access "+page);
}
assert.match(html, /id="evoMobileNav"[^>]*>[\s\S]*?data-page="dashboard"[\s\S]*?data-page="installations"[\s\S]*?data-page="reports"[\s\S]*?data-page="priorities"[\s\S]*?id="evoMoreNav"/);
assert.match(html, /id="evo-worker-minimal-panel"/);
console.log("PASS EVO worker minimal panel access and navigation guard");
