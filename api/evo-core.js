"use strict";

const { createClient } = require("@supabase/supabase-js");
const { requireEvoOwner } = require("../lib/evo-owner-auth.cjs");
const { auditWorkerPayrollReadiness } = require("../lib/evo-payroll-audit.cjs");



async function fetchAllRows(buildQuery, pageSize = 500) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await buildQuery().range(offset, offset + pageSize - 1);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return { data: rows, error: null };
  }
}

const TABLES = [
  ["Punëtorët", "profiles", "workers"],
  ["Projektet aktive", "projects", "activeProjects"],
  ["Raportet ditore", "work_reports", "reports"],
  ["Rreshtat e raporteve", "work_report_items", "reportLines"],
  ["Rreshtat që kërkojnë kontroll", "evo_work_report_intelligence_items", "reviewLines"],
  ["Kontratat", "evo_contracts", "contracts"],
  ["Pozicionet e kontratës", "evo_contract_items", "contractItems"],
  ["Financat e projekteve", "evo_project_finance", "projectFinance"],
  ["Regjistri historik i intervenimeve", "evo_interventions", "interventions"],
  ["Instalimet", "evo_installations", "installations"],
  ["Intervenimet aktive", "evo_priority_tasks", "priorityTasks"],
  ["Pagat", "evo_worker_payroll", "payroll"]
];

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");

  const requestedView = new URL(req.url || "/", "http://localhost").searchParams.get("view");
  if (["installations", "priorities", "intervention-expenses"].includes(requestedView)) {
    return require("../lib/evo-core-operations.cjs")(req, res);
  }

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey || !serviceKey) {
    return res.status(503).json({ error: "Konfigurimi server-side i EVO CORE nuk është i plotë." });
  }

  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return res.status(401).json({ error: "Duhet të kyçeni si drejtor." });

  try {
    const authClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData?.user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id,role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.role !== "admin" || profile.is_active === false) {
      return res.status(403).json({ error: "EVO CORE është i qasshëm vetëm për drejtorin aktiv." });
    }
    if (!requireEvoOwner(authData.user.id, res)) return;

    const requestedView = new URL(req.url || "/", "http://localhost").searchParams.get("view");
    if (requestedView === "changes") {
      const { data: changes, error } = await admin.from("evo_change_audit")
        .select("id,table_name,record_id,operation,actor_id,changed_at,old_data,new_data")
        .in("table_name", ["public.projects", "public.work_positions"])
        .order("changed_at", { ascending: false }).limit(100);
      if (error) throw error;
      return res.status(200).json({
        view: "changes",
        readOnly: true,
        total: changes?.length || 0,
        changes: changes || []
      });
    }
    if (requestedView === "projects") {
      const { data: projects, error } = await fetchAllRows(() => admin.from("projects")
        .select("id,project_number,name,location,client_name,description,status,opened_at,closed_at,contract_id")
        .order("created_at", { ascending: false }).order("id", { ascending: true }));
      if (error) throw error;
      const contractIds = [...new Set((projects || []).map(project => project.contract_id).filter(Boolean))];
      const { data: contracts, error: contractsError } = contractIds.length
        ? await admin.from("evo_contracts").select("id,contract_code,title,client_name,status").in("id", contractIds)
        : { data: [], error: null };
      if (contractsError) throw contractsError;
      const byId = new Map((contracts || []).map(contract => [contract.id, contract]));
      return res.status(200).json({
        view: "projects",
        readOnly: true,
        total: projects?.length || 0,
        projects: (projects || []).map(project => ({
          ...project,
          contract: project.contract_id ? byId.get(project.contract_id) || null : null,
          contractIssue: !project.contract_id ? "missing_contract" :
            (!byId.has(project.contract_id) || byId.get(project.contract_id).status !== "active") ? "inactive_or_missing_contract" : null
        }))
      });
    }
    if (requestedView === "positions") {
      const { data: positions, error } = await fetchAllRows(() => admin.from("work_positions")
        .select("id,code,name,category,unit,description,is_active,source_catalog_id,qualification_position_id")
        .order("name", { ascending: true }).order("id", { ascending: true }));
      if (error) throw error;
      return res.status(200).json({
        view: "positions",
        readOnly: true,
        total: positions?.length || 0,
        positions: (positions || []).map(position => ({
          ...position,
          integrityIssue: !String(position.unit || "").trim() ? "missing_unit" :
            !position.source_catalog_id ? "missing_source_catalog_link" : null
        }))
      });
    }

    const checks = await Promise.all(TABLES.map(async ([label, table, key]) => {
      let query = admin.from(table).select("*", { count: "exact", head: true });
      if (table === "profiles") query = query.eq("role", "worker");
      if (table === "projects") query = query.eq("status", "active");
      if (table === "evo_work_report_intelligence_items") query = query.eq("match_status", "needs_review");
      const { count, error } = await query;
      return {
        id: key,
        label,
        status: error ? "fail" : "pass",
        count: error ? null : Number(count || 0),
        message: error ? "Tabela nuk u lexua. Kontrollo lidhjen dhe strukturën." : "Lidhja me databazën funksionon.",
        diagnosticCode: error?.code || null
      };
    }));

    let contractStatus = "warning";
    let contractMessage = "Nuk është konfiguruar kontrata aktive si parazgjedhje.";
    let activeContractId = null;
    const { data: settings, error: settingsError } = await admin
      .from("evo_contract_settings").select("default_contract_id").eq("singleton", true).maybeSingle();
    if (settingsError) {
      contractStatus = "fail";
      contractMessage = "Cilësimet e kontratës nuk u lexuan.";
    } else if (settings?.default_contract_id) {
      activeContractId = settings.default_contract_id;
      const { data: contract, error: contractError } = await admin
        .from("evo_contracts").select("id,status").eq("id", activeContractId).maybeSingle();
      if (contractError || !contract || contract.status !== "active") {
        contractStatus = "fail";
        contractMessage = "Kontrata e parazgjedhur mungon ose nuk është aktive.";
      } else {
        contractStatus = "pass";
        contractMessage = "Kontrata e parazgjedhur është e lidhur.";
      }
    }
    checks.push({
      id: "activeContract",
      label: "Kontrata aktive",
      status: contractStatus,
      count: null,
      message: contractMessage
    });


    // Read-only integrity checks: never alter worker access, project visibility,
    // contract assignments, catalogue entries, or financial records.
    const { data: activeProjects, error: activeProjectsError } = await fetchAllRows(() => admin
      .from("projects").select("id,name,contract_id").eq("status", "active")
      .order("name", { ascending: true }).order("id", { ascending: true }));
    if (activeProjectsError) {
      checks.push({ id: "projectContracts", label: "Lidhja e projekteve me kontratat", status: "fail", count: null,
        message: "Projektet aktive nuk mund të kontrollohen." });
    } else {
      const projects = activeProjects || [];
      const linkedIds = [...new Set(projects.map(project => project.contract_id).filter(Boolean))];
      let contractsById = new Map();
      let contractReadError = null;
      if (linkedIds.length) {
        const { data: linkedContracts, error } = await admin.from("evo_contracts")
          .select("id,status").in("id", linkedIds);
        contractReadError = error;
        contractsById = new Map((linkedContracts || []).map(contract => [contract.id, contract]));
      }
      const missing = projects.filter(project => !project.contract_id);
      const invalid = projects.filter(project => project.contract_id &&
        (!contractsById.has(project.contract_id) || contractsById.get(project.contract_id).status !== "active"));
      checks.push({
        id: "projectContracts", label: "Lidhja e projekteve me kontratat",
        status: contractReadError || invalid.length ? "fail" : missing.length ? "warning" : "pass",
        count: missing.length + invalid.length,
        message: contractReadError ? "Lidhjet e kontratave nuk u verifikuan." :
          invalid.length ? invalid.length + " projekt(e) kanë kontratë që mungon ose nuk është aktive." :
          missing.length ? missing.length + " projekt(e) aktive nuk kanë kontratë të caktuar. Asnjë lidhje nuk u ndryshua." :
          "Të gjitha projektet aktive kanë kontratë aktive.",
        findings: [...missing.map(project => ({ id: project.id, name: project.name || "Projekt pa emër", issue: "Mungon kontrata" })),
          ...invalid.map(project => ({ id: project.id, name: project.name || "Projekt pa emër", issue: "Kontrata mungon ose nuk është aktive" }))]
      });
    }

    const { data: activePositions, error: positionsAuditError } = await fetchAllRows(() => admin
      .from("work_positions").select("id,name,unit,source_catalog_id").eq("is_active", true)
      .order("name", { ascending: true }).order("id", { ascending: true }));
    if (positionsAuditError) {
      checks.push({ id: "catalogIntegrity", label: "Katalogu i pozicioneve", status: "fail", count: null,
        message: "Pozicionet aktive nuk mund të kontrollohen." });
    } else {
      const positions = activePositions || [];
      const missingUnit = positions.filter(position => !String(position.unit || "").trim());
      const withoutSource = positions.filter(position => !position.source_catalog_id);
      checks.push({
        id: "catalogIntegrity", label: "Katalogu i pozicioneve",
        status: missingUnit.length ? "fail" : withoutSource.length ? "warning" : "pass",
        count: missingUnit.length + withoutSource.length,
        message: missingUnit.length ? missingUnit.length + " pozicion(e) aktive nuk kanë njësi të përcaktuar." :
          withoutSource.length ? withoutSource.length + " pozicion(e) aktive nuk kanë lidhje me katalogun burimor; kërkojnë kontroll para faturimit." :
          "Pozicionet aktive kanë njësi dhe lidhje me katalogun burimor.",
        findings: positions.filter(position => !String(position.unit || "").trim() || !position.source_catalog_id)
          .map(position => ({ id: position.id, name: position.name || "Pozicion pa emër",
            issue: !String(position.unit || "").trim() && !position.source_catalog_id ? "Mungon njësia dhe lidhja burimore" :
              !String(position.unit || "").trim() ? "Mungon njësia" : "Mungon lidhja me katalogun burimor" }))
      });
    }

    const { data: unmatchedReportLines, count: unmatchedReportLineCount, error: reportLinesAuditError } = await admin
      .from("work_report_items")
      .select("id,report_id,position_id,contract_item_id,unit_price", { count: "exact" })
      .or("contract_item_id.is.null,unit_price.is.null")
      .limit(50);
    checks.push({
      id: "reportContractMatching",
      label: "Përputhja e raporteve me kontratën",
      status: reportLinesAuditError ? "fail" : Number(unmatchedReportLineCount || 0) > 0 ? "warning" : "pass",
      count: reportLinesAuditError ? null : Number(unmatchedReportLineCount || 0),
      message: reportLinesAuditError ? "Rreshtat e raporteve nuk mund të kontrollohen." :
        Number(unmatchedReportLineCount || 0) > 0
          ? Number(unmatchedReportLineCount) + " rreshta raportesh kanë mungesë të lidhjes kontraktuale ose të çmimit për njësi. Kërkojnë shqyrtim para aprovimit financiar."
          : "Të gjithë rreshtat e raporteve kanë lidhje me pozicionin e kontratës.",
      findings: (unmatchedReportLines || []).map(line => ({
        id: line.id,
        name: "Raporti " + line.report_id,
        issue: [
          !line.position_id ? "Mungon pozicioni i punës" : "",
          !line.contract_item_id ? "Mungon lidhja me pozicionin e kontratës" : "",
          line.unit_price === null || line.unit_price === undefined ? "Mungon çmimi për njësi" : ""
        ].filter(Boolean).join("; ")
      })),
      findingsTruncated: Number(unmatchedReportLineCount || 0) > 50
    });

    // Read-only installation lifecycle audit. Soft-deleted rows are excluded so
    // historical records do not create false alarms. Claim and publication
    // invariants are checked without changing assignments or status history.
    // Page through the full active installation set. A single 1,000-row
    // request can silently miss older records and under-report integrity issues.
    const installationRows = [];
    let installationAuditError = null;
    const installationPageSize = 500;
    for (let offset = 0; ; offset += installationPageSize) {
      const { data: page, error } = await admin
        .from("evo_installations")
        .select("id,customer_name,status,claimed_by,published_at,batch_id")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + installationPageSize - 1);
      if (error) {
        installationAuditError = error;
        break;
      }
      installationRows.push(...(page || []));
      if (!page || page.length < installationPageSize) break;
    }
    if (installationAuditError) {
      checks.push({ id: "installationIntegrity", label: "Integriteti i instalimeve", status: "fail", count: null,
        message: "Instalimet nuk mund të kontrollohen plotësisht." });
    } else {
      const installations = installationRows;
      const invalid = installations.filter(item =>
        (["claimed", "in_progress"].includes(item.status) && !item.claimed_by) ||
        (item.status === "available" && !!item.claimed_by) ||
        (["claimed", "in_progress", "completed", "not_possible"].includes(item.status) && !item.published_at) ||
        !item.batch_id
      );
      checks.push({
        id: "installationIntegrity",
        label: "Integriteti i instalimeve",
        status: invalid.length ? "warning" : "pass",
        count: invalid.length,
        message: invalid.length
          ? invalid.length + " nga " + installations.length + " instalime aktive kanë mospërputhje në caktim, publikim ose listën burimore. Asnjë e dhënë nuk u ndryshua."
          : installations.length + " instalime aktive u kontrolluan; caktimet, publikimi dhe lidhja me listën burimore janë në përputhje.",
        findings: invalid.slice(0, 50).map(item => ({
          id: item.id,
          name: item.customer_name || "Instalim pa emër",
          issue: [
            ["claimed", "in_progress"].includes(item.status) && !item.claimed_by ? "Status i marrë/proces pa punëtor" : "",
            item.status === "available" && !!item.claimed_by ? "Instalim i lirë me punëtor të caktuar" : "",
            ["claimed", "in_progress", "completed", "not_possible"].includes(item.status) && !item.published_at ? "Mungon data e publikimit" : "",
            !item.batch_id ? "Mungon lista burimore" : ""
          ].filter(Boolean).join("; ")
        })),
        findingsTruncated: invalid.length > 50
      });
    }

    // Verify employment dates against current-month reports, absences and payroll.
    // This is read-only: it flags conflicting source records but never edits dates or pay.
    const todayLocal = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
    const payrollMonthStart = todayLocal.slice(0, 7) + "-01";
    const payrollMonthEnd = new Date(Date.UTC(
      Number(todayLocal.slice(0, 4)), Number(todayLocal.slice(5, 7)), 1
    )).toISOString().slice(0, 10);
    const { data: activeWorkers, error: activeWorkersError } = await admin
      .from("profiles").select("id,full_name,email")
      .eq("role", "worker").eq("is_active", true);
    if (activeWorkersError) {
      checks.push({
        id: "workerPayrollReadiness", label: "Përputhja e punësimit me pagat dhe mungesat",
        status: "fail", count: null, message: "Punëtorët aktivë nuk mund të kontrollohen për përputhjen me pagat."
      });
    } else {
      const workers = activeWorkers || [];
      const workerIds = workers.map(worker => worker.id);
      let employmentSettings = [], salarySettings = [], absences = [], payrollRows = [], reports = [];
      let payrollAuditError = null;
      if (workerIds.length) {
        const [employmentResult, salaryResult, absenceResult, payrollResult, reportResult] = await Promise.all([
          admin.from("evo_annual_leave_settings").select("worker_id,employment_start_date").in("worker_id", workerIds),
          admin.from("evo_worker_salary_settings").select("worker_id,effective_from").in("worker_id", workerIds).lte("effective_from", payrollMonthStart),
          admin.from("evo_worker_absences").select("id,worker_id,absence_date").in("worker_id", workerIds)
            .eq("is_voided", false).gte("absence_date", payrollMonthStart).lt("absence_date", payrollMonthEnd),
          admin.from("evo_worker_payroll").select("worker_id,payroll_month").in("worker_id", workerIds)
            .eq("payroll_month", payrollMonthStart),
          fetchAllRows(() => admin.from("work_reports").select("id,worker_id,report_date")
            .in("worker_id", workerIds).gte("report_date", payrollMonthStart).lt("report_date", payrollMonthEnd)
            .order("report_date", { ascending: true }).order("id", { ascending: true }))
        ]);
        payrollAuditError = employmentResult.error || salaryResult.error || absenceResult.error || payrollResult.error || reportResult.error;
        employmentSettings = employmentResult.data || [];
        salarySettings = salaryResult.data || [];
        absences = absenceResult.data || [];
        payrollRows = payrollResult.data || [];
        reports = reportResult.data || [];
      }
      if (payrollAuditError) {
        checks.push({
          id: "workerPayrollReadiness", label: "Përputhja e punësimit me pagat dhe mungesat",
          status: "fail", count: null, message: "Të dhënat e punësimit, mungesave ose pagave nuk mund të krahasohen."
        });
      } else {
        const audit = auditWorkerPayrollReadiness({
          today: todayLocal,
          monthStart: payrollMonthStart,
          workers,
          employmentSettings,
          salarySettings,
          absences,
          payrollRows,
          reports
        });
        checks.push({
          id: "workerPayrollReadiness",
          label: "Përputhja e punësimit me pagat dhe mungesat",
          status: audit.status,
          count: audit.count,
          message: audit.message,
          findings: audit.findings,
          details: audit.summary
        });
      }
    }

    const failed = checks.filter(check => check.status === "fail").length;
    const warnings = checks.filter(check => check.status === "warning").length;
    return res.status(200).json({
      engine: "EVO CORE",
      version: 1,
      mode: "read_only_runtime_audit",
      generatedAt: new Date().toISOString(),
      summary: {
        total: checks.length,
        passed: checks.length - failed - warnings,
        failed,
        warnings,
        healthy: failed === 0 && warnings === 0
      },
      checks,
      repairPolicy: {
        automaticChangesAllowed: false,
        note: "Ky kontroll nuk ndryshon asnjë të dhënë. Korrigjimet e financave, pagave, kontratave dhe databazës kërkojnë miratim dhe rikthim të sigurt."
      }
    });
  } catch (error) {
    console.error("[EVO CORE runtime audit]", { name: error?.name || "Error", code: error?.code || null });
    return res.status(500).json({ error: "Kontrolli i EVO CORE dështoi. Asnjë e dhënë nuk u ndryshua." });
  }
};
