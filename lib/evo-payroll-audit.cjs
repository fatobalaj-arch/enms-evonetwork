"use strict";

function monthEnd(monthStart) {
  const [year, month] = String(monthStart || "").slice(0, 7).split("-").map(Number);
  if (!year || !month || month < 1 || month > 12) return null;
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

function auditWorkerPayrollReadiness(input = {}) {
  const today = String(input.today || "").slice(0, 10);
  const monthStart = String(input.monthStart || "").slice(0, 10);
  const end = monthEnd(monthStart);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !/^\d{4}-\d{2}-01$/.test(monthStart) || !end) {
    throw new TypeError("today and monthStart must be valid ISO dates.");
  }

  const workers = Array.isArray(input.workers) ? input.workers : [];
  const employmentSettings = Array.isArray(input.employmentSettings) ? input.employmentSettings : [];
  const salarySettings = Array.isArray(input.salarySettings) ? input.salarySettings : [];
  const absences = Array.isArray(input.absences) ? input.absences : [];
  const payrollRows = Array.isArray(input.payrollRows) ? input.payrollRows : [];
  const reports = Array.isArray(input.reports) ? input.reports : [];

  const employmentByWorker = new Map(employmentSettings.map(row => [row.worker_id, row]));
  const payrollWorkerIds = new Set(payrollRows.map(row => row.worker_id));
  const findings = [];
  const add = (worker, issue, id) => findings.push({
    id: String(id || worker.id),
    name: String(worker.full_name || worker.email || "Punëtor"),
    issue
  });

  let futureStartCount = 0;
  let reportsBeforeStart = 0;
  let absencesBeforeStart = 0;
  let absencesWithoutPayroll = 0;
  let eligibleWorkers = 0;
  let eligibleWorkersMissingPayroll = 0;

  for (const worker of workers) {
    const employment = employmentByWorker.get(worker.id);
    if (!employment || !employment.employment_start_date) {
      add(worker, "Mungon data zyrtare e fillimit të punës.");
      continue;
    }

    const startDate = String(employment.employment_start_date).slice(0, 10);
    const startMonth = startDate.slice(0, 7) + "-01";
    if (startDate > today) {
      futureStartCount++;
      add(worker, "Llogaria është aktive, por data e fillimit të punës është në të ardhmen: " + startDate + ".");
    }

    const eligible = monthStart >= startMonth;
    if (eligible) {
      eligibleWorkers++;
      const hasSalary = salarySettings.some(row =>
        row.worker_id === worker.id && String(row.effective_from || "").slice(0, 10) <= monthStart
      );
      if (!hasSalary) add(worker, "Mungon paga bazë efektive për muajin " + monthStart.slice(0, 7) + ".");
      if (!payrollWorkerIds.has(worker.id)) {
        eligibleWorkersMissingPayroll++;
        add(worker, "Paga mujore nuk është gjeneruar për muajin " + monthStart.slice(0, 7) + ".");
      }
    }

    for (const report of reports) {
      if (report.worker_id === worker.id && String(report.report_date || "").slice(0, 10) < startDate) {
        reportsBeforeStart++;
        add(worker, "Ka raport pune më " + String(report.report_date).slice(0, 10) + " para datës së fillimit " + startDate + ".", report.id);
      }
    }

    for (const absence of absences) {
      if (absence.worker_id !== worker.id) continue;
      const absenceDate = String(absence.absence_date || "").slice(0, 10);
      if (absenceDate < startDate) {
        absencesBeforeStart++;
        add(worker, "Ka mungesë të regjistruar më " + absenceDate + " para datës së fillimit " + startDate + ".", absence.id);
      }
      if (absenceDate >= monthStart && absenceDate < end && !payrollWorkerIds.has(worker.id)) {
        absencesWithoutPayroll++;
        add(worker, "Mungesa e muajit " + monthStart.slice(0, 7) + " nuk është pasqyruar në pagë, sepse mungon rreshti i pagës mujore.", absence.id);
      }
    }
  }

  const message = findings.length
    ? futureStartCount + " punëtorë aktivë kanë datë fillimi në të ardhmen; " +
      reportsBeforeStart + " raporte dhe " + absencesBeforeStart +
      " mungesa janë regjistruar para datës përkatëse të fillimit; " + absencesWithoutPayroll +
      " mungesa nuk kanë rresht page ku të pasqyrohen. " +
      eligibleWorkersMissingPayroll + " punëtorë të kualifikuar nuk kanë pagë të gjeneruar. Asnjë e dhënë nuk u ndryshua."
    : "Datat e punësimit, raportet, mungesat dhe pagat mujore janë në përputhje.";

  return {
    status: findings.length ? "warning" : "pass",
    count: findings.length,
    message,
    findings,
    summary: {
      activeWorkers: workers.length,
      futureStartCount,
      reportsBeforeStart,
      absencesBeforeStart,
      absencesWithoutPayroll,
      eligibleWorkers,
      eligibleWorkersMissingPayroll
    }
  };
}

module.exports = { auditWorkerPayrollReadiness };
