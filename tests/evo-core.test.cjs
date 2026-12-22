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

const { auditWorkerPayrollReadiness } = require("../lib/evo-payroll-audit.cjs");

const sourceRoot = path.resolve(__dirname, "..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-core-"));

function copyFixtureFile(relativePath) {
  const source = path.join(sourceRoot, relativePath);
  const destination = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

try {

const payrollAuditConflict = auditWorkerPayrollReadiness({
  today: "2026-12-22",
  monthStart: "2026-12-01",
  workers: [
    { id: "future-worker", full_name: "Punëtor A" },
    { id: "eligible-worker", full_name: "Punëtor B" }
  ],
  employmentSettings: [
    { worker_id: "future-worker", employment_start_date: "2027-01-01" },
    { worker_id: "eligible-worker", employment_start_date: "2026-10-01" }
  ],
  salarySettings: [{ worker_id: "eligible-worker", effective_from: "2026-10-01" }],
  absences: [{ id: "absence-1", worker_id: "future-worker", absence_date: "2026-12-21" }],
  payrollRows: [],
  reports: [{ id: "report-1", worker_id: "future-worker", report_date: "2026-12-22" }]
});
assert.equal(payrollAuditConflict.status, "warning");
assert.equal(payrollAuditConflict.summary.futureStartCount, 1);
assert.equal(payrollAuditConflict.summary.reportsBeforeStart, 1);
assert.equal(payrollAuditConflict.summary.absencesBeforeStart, 1);
assert.equal(payrollAuditConflict.summary.absencesWithoutPayroll, 1);
assert.ok(payrollAuditConflict.findings.some(item => item.id === "report-1"));
assert.ok(payrollAuditConflict.findings.some(item => item.id === "absence-1"));

const payrollAuditHealthy = auditWorkerPayrollReadiness({
  today: "2026-12-22",
  monthStart: "2026-12-01",
  workers: [{ id: "worker", full_name: "Punëtor" }],
  employmentSettings: [{ worker_id: "worker", employment_start_date: "2026-10-01" }],
  salarySettings: [{ worker_id: "worker", effective_from: "2026-10-01" }],
  absences: [{ id: "absence", worker_id: "worker", absence_date: "2026-12-15" }],
  payrollRows: [{ worker_id: "worker", payroll_month: "2026-12-01" }],
  reports: [{ id: "report", worker_id: "worker", report_date: "2026-12-10" }]
});
assert.equal(payrollAuditHealthy.status, "pass");
assert.equal(payrollAuditHealthy.count, 0);
console.log("PASS worker employment, report, absence and payroll consistency audit tests");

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
