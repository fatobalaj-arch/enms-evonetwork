const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anon || !secret) {
    return res.status(503).json({ error: "Konfigurimi i EVO nuk është i plotë." });
  }

  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: "Duhet të jeni të kyçur." });

    const user = createClient(url, anon, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: auth, error: authError } = await user.auth.getUser(token);
    if (authError || !auth?.user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const db = createClient(url, secret, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("id,role,is_active").eq("id", auth.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.is_active === false || !["worker", "admin"].includes(profile.role)) {
      return res.status(403).json({ error: "Llogaria nuk është aktive ose nuk ka rol të lejuar." });
    }

    const body = req.body || {};
    const action = String(body.action || "");
    if (action === "list") {
      if (profile.role !== "admin") return res.status(403).json({ error: "Vetëm drejtori mund t’i shohë raportet financiare." });
      const { data: reports, error: reportsError } = await db.from("evo_intervention_expense_reports")
        .select("id,priority_task_id,worker_id,status,submitted_at,reviewed_at,review_note,calculated_total")
        .order("submitted_at", { ascending: false });
      if (reportsError) throw reportsError;
      const ids = (reports || []).map(x => x.id);
      const [{ data: items, error: itemsError }, { data: tasks, error: tasksError }, { data: workers, error: workersError }] = await Promise.all([
        ids.length ? db.from("evo_intervention_expense_report_items").select("id,report_id,position_id,quantity,unit,description,unit_price_snapshot,line_total").in("report_id", ids) : Promise.resolve({ data: [], error: null }),
        db.from("evo_priority_tasks").select("id,title,client_name,description,location,project_id,closed_at,created_at,resolution_note").in("id", [...new Set((reports || []).map(x => x.priority_task_id))]),
        db.from("profiles").select("id,full_name").in("id", [...new Set((reports || []).map(x => x.worker_id))])
      ]);
      if (itemsError || tasksError || workersError) throw itemsError || tasksError || workersError;
      const positionIds = [...new Set((items || []).map(x => x.position_id))];
      const { data: positions, error: positionsError } = positionIds.length
        ? await db.from("work_positions").select("id,name").in("id", positionIds)
        : { data: [], error: null };
      if (positionsError) throw positionsError;
      return res.status(200).json({ ok: true, reports, items, tasks, workers, positions });
    }
    if (action === "review") {
      if (profile.role !== "admin") return res.status(403).json({ error: "Vetëm drejtori mund të verifikojë raportet." });
      const reportId = String(body.report_id || "");
      const decision = String(body.decision || "");
      const note = String(body.note || "").trim();
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuid.test(reportId) || !["approved", "rejected"].includes(decision) || note.length > 2000) {
        return res.status(400).json({ error: "Vendimi ose raporti nuk është i vlefshëm." });
      }
      const { data, error } = await db.rpc("evo_review_intervention_expense_report", {
        p_report_id: reportId, p_admin_id: auth.user.id, p_decision: decision, p_note: note || null
      });
      if (error) return res.status(409).json({ error: error.message || "Raporti nuk u verifikua." });
      return res.status(200).json(data || { ok: false });
    }

    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const taskId = String(body.task_id || "");
    if (!uuid.test(taskId) || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) {
      return res.status(400).json({ error: "Zgjidh intervenimin dhe plotëso pozicionet e shpenzimeve." });
    }

    const items = [];
    for (const item of body.items) {
      const positionId = String(item?.position_id || "");
      const quantity = Number(item?.quantity);
      const unit = String(item?.unit || "").trim();
      const description = String(item?.description || "").trim();
      if (!uuid.test(positionId) || !Number.isFinite(quantity) || quantity <= 0 ||
          quantity > 100000000 || !unit || unit.length > 40 || description.length > 1000) {
        return res.status(400).json({ error: "Kontrollo pozicionet, sasitë dhe njësitë." });
      }
      items.push({ position_id: positionId, quantity, unit, description });
    }

    const { data, error } = await db.rpc("evo_submit_priority_intervention_expense_report", {
      p_task_id: taskId,
      p_worker_id: auth.user.id,
      p_items: items
    });
    if (error) {
      console.error("[EVO intervention expense report]", { code: error.code, message: error.message });
      return res.status(409).json({ error: error.message || "Raporti i shpenzimeve nuk u ruajt." });
    }
    if (!data?.ok || !data?.report_id) {
      return res.status(409).json({ error: "Databaza nuk e konfirmoi raportin e shpenzimeve." });
    }
    return res.status(data.duplicate_prevented ? 200 : 201).json({
      ok: true,
      report_id: data.report_id,
      duplicate_prevented: !!data.duplicate_prevented
    });
  } catch (error) {
    console.error("[EVO intervention expense report unexpected]", { message: error?.message });
    return res.status(500).json({ error: "Gabim gjatë dërgimit të raportit. Provo përsëri." });
  }
};
