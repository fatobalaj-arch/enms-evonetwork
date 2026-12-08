"use strict";

const { createClient } = require("@supabase/supabase-js");
const { isEvoOwner } = require("../lib/evo-owner-auth.cjs");

const TABLES = [
  ["Punëtorët", "profiles", "workers"],
  ["Projektet aktive", "projects", "activeProjects"],
  ["Raportet ditore", "work_reports", "reports"],
  ["Rreshtat e raporteve", "work_report_items", "reportLines"],
  ["Rreshtat që kërkojnë kontroll", "evo_work_report_intelligence_items", "reviewLines"],
  ["Kontratat", "evo_contracts", "contracts"],
  ["Pozicionet e kontratës", "evo_contract_items", "contractItems"],
  ["Financat e projekteve", "evo_project_finance", "projectFinance"],
  ["Intervenimet", "evo_interventions", "interventions"],
  ["Instalimet", "evo_installations", "installations"],
  ["Detyrat prioritare", "evo_priority_tasks", "priorityTasks"],
  ["Pagat", "evo_worker_payroll", "payroll"]
];

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");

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

    if (!(await isEvoOwner(authClient))) return res.status(403).json({ error: "EVO CORE është i qasshëm vetëm për pronarin e verifikuar." });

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
