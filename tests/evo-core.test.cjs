"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  REQUIRED_FILES,
  runCoreAudit,
  buildRepairPlan
} = require("../lib/evo-core.cjs");

const sourceRoot = path.resolve(__dirname, "..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-core-"));

function copyFixtureFile(relativePath) {
  const source = path.join(sourceRoot, relativePath);
  const destination = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

try {
  // Exercise the audit against the real checked-in application, API, policy
  // guards and scripts. Placeholder files ("void 0") only proved existence
  // and allowed syntax/access regressions to pass unnoticed.
  copyFixtureFile("package.json");
  for (const file of REQUIRED_FILES) copyFixtureFile(file);

  const healthy = runCoreAudit({ root });
  assert.equal(healthy.summary.healthy, true);
  assert.equal(healthy.mode, "read_only_audit");
  assert.equal(healthy.repairPolicy.automaticChangesAllowed, false);
  const workerBoundary = healthy.checks.find(item => item.id === "security:worker-access-boundary");
  assert.equal(workerBoundary?.status, "pass");
  const workerProjects = healthy.checks.find(item => item.id === "access:worker-project-visibility");
  assert.equal(workerProjects?.status, "pass");
  assert.deepEqual(buildRepairPlan(healthy), []);

  // Removing a real required module must be detected as exactly one finding.
  fs.unlinkSync(path.join(root, "api/reports.js"));
  const broken = runCoreAudit({ root });
  assert.equal(broken.summary.healthy, false);
  const plan = buildRepairPlan(broken);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].findingId, "file:api/reports.js");
  assert.equal(plan[0].autoApply, false);
  console.log("PASS EVO CORE audit and safe repair-plan tests (real source fixture)");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
