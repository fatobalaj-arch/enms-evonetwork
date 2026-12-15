"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runCoreAudit, buildRepairPlan } = require("../lib/evo-core.cjs");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-core-"));
try {
  fs.mkdirSync(path.join(root, "assets"), { recursive: true });
  fs.mkdirSync(path.join(root, "lib"), { recursive: true });
  fs.mkdirSync(path.join(root, "api", "workers"), { recursive: true });
  fs.mkdirSync(path.join(root, "api", "gpon"), { recursive: true });
  fs.mkdirSync(path.join(root, "supabase", "functions", "evo-project-closeout-worker"), { recursive: true });
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(root, "tests"), { recursive: true });
  fs.mkdirSync(path.join(root, ".github", "workflows"), { recursive: true });
  fs.writeFileSync(path.join(root, "index.html"), "<!doctype html>");
  fs.writeFileSync(path.join(root, "public-sw.js"), "void 0;");
  fs.writeFileSync(path.join(root, "assets/evo-one.css"), "/* test */");
  fs.writeFileSync(path.join(root, "lib/evo-owner-auth.cjs"), "module.exports = {};");
  fs.writeFileSync(path.join(root, ".github/workflows/evo-quality-gate.yml"), "name: EVO quality gate\\n");
  fs.writeFileSync(path.join(root, "scripts/evo-core-audit.cjs"), "void 0;\\n");
  fs.writeFileSync(path.join(root, "tests/evo-stability.test.js"), "void 0;\\n");
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ scripts: {
    test: "node tests/evo-core.test.cjs", "test:core": "node tests/evo-core.test.cjs",
    "test:intelligence": "node x", "test:regressions": "node y",
    "test:libri-ndertimor": "node scripts/check-regressions.cjs",
    "test:libri-multisheet": "node tests/evo-libri-multisheet.test.cjs",
    "test:payroll-closeout": "node scripts/check-payroll-closeout.cjs",
    "test:login-terms": "node tests/evo-login-terms.test.cjs",
    "check:syntax": "node --check x", "security:guard": "node scripts/evo-private-control-guard.cjs",
    "audit:core": "node scripts/evo-core-audit.cjs"
  }}));
  const files = [
    "assets/app.js", "assets/evo-core-panel.js", "assets/evo-report-intelligence.js", "lib/evo-intelligence.cjs",
    "lib/evo-owner-auth.cjs", "api/evo-core.js", "api/reports.js", "api/workers/manage.js", "api/installations.js", "api/gpon/reports.js",
    "api/priority-tasks.js", "api/intervention-expenses.js",
    "supabase/functions/evo-project-closeout-worker/index.ts",
    "scripts/check-regressions.cjs", "scripts/evo-private-control-guard.cjs",
    "scripts/check-payroll-closeout.cjs", "tests/evo-core.test.cjs",
    "tests/evo-intelligence.test.cjs", "tests/evo-login-terms.test.cjs",
    "tests/evo-libri-multisheet.test.cjs"
  ];
  for (const file of files) fs.writeFileSync(path.join(root, file), "void 0;\n");
  fs.writeFileSync(path.join(root, "assets/app.js"), [
    'function evoWorkerCanOpenPage(target){return ["dashboard","priorities","installations","projects","reports","annualleave","gpon"]}',
    'const evoAdminOnlyPages=new Set(["core","workers","terms","finances","buildingbook","materials","guidelines"]);',
    'async function go(p,fromPop=false){if(!admin()&&(!evoWorkerCanOpenPage(p)||evoAdminOnlyPages.has(p)))p="dashboard"}',
    'async function render(){if(!admin()&&evoAdminOnlyPages.has(page)){await go("dashboard");return;}}',
    'function evoLandingPage(){return profile?.role==="worker"&&evoAdminOnlyPages.has(requested)}'
  ].join("\n"));
  const healthy = runCoreAudit({ root });
  assert.equal(healthy.summary.healthy, true);
  assert.equal(healthy.mode, "read_only_audit");
  assert.equal(healthy.repairPolicy.automaticChangesAllowed, false);
  assert.deepEqual(buildRepairPlan(healthy), []);

  fs.unlinkSync(path.join(root, "api/reports.js"));
  const broken = runCoreAudit({ root });
  assert.equal(broken.summary.healthy, false);
  const plan = buildRepairPlan(broken);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].autoApply, false);
  console.log("PASS EVO CORE audit and safe repair-plan tests");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
