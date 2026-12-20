"use strict";

const { createClient } = require("@supabase/supabase-js");
const { requireEvoOwner } = require("../lib/evo-owner-auth.cjs");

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
    const auth = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    if (authError || !authData?.user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const db = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("id,role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.role !== "admin" || profile.is_active === false) {
      return res.status(403).json({ error: "EVO CORE është i qasshëm vetëm për drejtorin aktiv." });
    }
    if (!requireEvoOwner(authData.user.id, res)) return;

    const view = new URL(req.url || "/", "http://localhost").searchParams.get("view");
    const limit = Math.min(200, Math.max(1, Number(new URL(req.url || "/", "http://localhost").searchParams.get("limit")) || 100));

    if (view === "installations") {
      const { data, error, count } = await db.from("evo_installations")
        .select("id,customer_name,status,claimed_by,published_at,batch_id,created_at", { count: "exact" })
        .is("deleted_at", null).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      const workerIds = [...new Set((data || []).map(row => row.claimed_by).filter(Boolean))];
      const workersResult = workerIds.length
        ? await db.from("profiles").select("id,full_name").in("id", workerIds)
        : { data: [], error: null };
      if (workersResult.error) throw workersResult.error;
      const workers = new Map((workersResult.data || []).map(row => [row.id, row]));
      const enriched = (data || []).map(row => ({ ...row, claimant: workers.get(row.claimed_by) || null }));
      return res.status(200).json({ view, readOnly: true, total: Number(count || 0), returned: enriched.length, items: enriched });
    }

    if (view === "priorities") {
      const { data, error, count } = await db.from("evo_priority_tasks")
        .select("id,title,client_name,description,location,due_date,project_id,target_project_id,target_subproject_id,created_by,created_at,is_active,claimed_by,claimed_at", { count: "exact" })
        .order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return res.status(200).json({ view, readOnly: true, total: Number(count || 0), returned: (data || []).length, items: data || [] });
    }

    if (view === "intervention-expenses") {
      const { data: reports, error, count } = await db.from("evo_intervention_expense_reports")
        .select("id,priority_task_id,worker_id,status,submitted_at,reviewed_at,review_note,calculated_total", { count: "exact" })
        .order("submitted_at", { ascending: false }).limit(limit);
      if (error) throw error;
      const ids = (reports || []).map(row => row.id);
      const taskIds = [...new Set((reports || []).map(row => row.priority_task_id).filter(Boolean))];
      const workerIds = [...new Set((reports || []).map(row => row.worker_id).filter(Boolean))];
      const [itemsResult, tasksResult, workersResult] = await Promise.all([
        ids.length ? db.from("evo_intervention_expense_report_items")
          .select("id,report_id,position_id,quantity,unit,description,unit_price_snapshot,line_total")
          .in("report_id", ids) : Promise.resolve({ data: [], error: null }),
        taskIds.length ? db.from("evo_priority_tasks")
          .select("id,title,client_name,description,location,project_id,created_at")
          .in("id", taskIds) : Promise.resolve({ data: [], error: null }),
        workerIds.length ? db.from("profiles").select("id,full_name").in("id", workerIds) : Promise.resolve({ data: [], error: null })
      ]);
      if (itemsResult.error) throw itemsResult.error;
      if (tasksResult.error) throw tasksResult.error;
      if (workersResult.error) throw workersResult.error;
      const positionIds = [...new Set((itemsResult.data || []).map(row => row.position_id).filter(Boolean))];
      const positionsResult = positionIds.length
        ? await db.from("work_positions").select("id,name,code,unit").in("id", positionIds)
        : { data: [], error: null };
      if (positionsResult.error) throw positionsResult.error;
      const tasks = new Map((tasksResult.data || []).map(row => [row.id, row]));
      const workers = new Map((workersResult.data || []).map(row => [row.id, row]));
      const positions = new Map((positionsResult.data || []).map(row => [row.id, row]));
      const itemsByReport = new Map();
      for (const item of itemsResult.data || []) {
        if (!itemsByReport.has(item.report_id)) itemsByReport.set(item.report_id, []);
        itemsByReport.get(item.report_id).push(item);
      }
      const enriched = (reports || []).map(row => ({
        ...row,
        task: tasks.get(row.priority_task_id) || null,
        worker: workers.get(row.worker_id) || null,
        items: (itemsByReport.get(row.id) || []).map(item => ({
          ...item,
          position: positions.get(item.position_id) || null
        }))
      }));
      return res.status(200).json({ view, readOnly: true, total: Number(count || 0), returned: enriched.length, items: enriched });
    }

    return res.status(400).json({ error: "Pamje e panjohur. Lejohen: installations, priorities, intervention-expenses." });
  } catch (error) {
    console.error("[EVO CORE operations read]", { name: error?.name || "Error", code: error?.code || null });
    return res.status(500).json({ error: "Leximi i modulit dështoi. Asnjë e dhënë nuk u ndryshua." });
  }
};
