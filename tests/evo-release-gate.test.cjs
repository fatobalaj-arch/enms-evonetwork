"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const workflow = fs.readFileSync(path.join(root, ".github/workflows/evo-quality-gate.yml"), "utf8");
const requiredScripts = [
  "test:core", "test:intelligence", "test:regressions", "test:libri-multisheet",
  "test:payroll-closeout", "test:login-terms", "test:telekom-photo-ocr",
  "test:index-hygiene", "test:worker-panel"
];
for (const script of requiredScripts) {
  assert.ok(pkg.scripts.test.includes("npm run " + script), "npm test must include " + script);
  assert.ok(pkg.scripts[script], "missing script definition: " + script);
}
assert.match(workflow, /pull_request:\s*\n\s*branches:\s*\[main\]/,
  "quality gate must run on every PR targeting main");
assert.match(workflow, /push:\s*\n\s*branches:[\s\S]*?- main/,
  "quality gate must run on pushes to main");
for (const command of [
  "npm run check:syntax", "npm run audit:core", "npm test",
  "node --test tests/evo-stability.test.js", "npm run security:guard",
  "deno check --node-modules-dir=auto supabase/functions/evo-project-closeout-worker/index.ts",
  "git diff --check"
]) assert.ok(workflow.includes(command), "CI release gate missing: " + command);
console.log("PASS EVO regression release gate: required tests are wired into npm test and main PR/push CI");
