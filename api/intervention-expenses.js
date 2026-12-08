const { createClient } = require("@supabase/supabase-js");
const { normalizeUnit } = require("../lib/evo-intelligence.cjs");
const { isEvoOwner } = require("../lib/evo-owner-auth.cjs");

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

    if(profile.role==="admin"&&!(await isEvoOwner(user)))return res.status(403).json({error:"Veprimet financiare administrative lejohen vetëm për pronarin e verifikuar të EVO-s."});

    const body = req.body || {};
    const action = String(body.action || "");
    if (action === "list") {
      if (profile.role !== "admin") return res.status(403).json({ error: "Vetëm drejtori mund t’i shohë raportet financiare." });
      const { data: reports, error: reportsError } = await db.from("evo_intervention_expense_reports")
        .select("id,priority_task_id,worker_id,status,submitted_at,reviewed_at,review_note,calculated_total,contract_id")
        .order("submitted_at", { ascending: false });
      if (reportsError) throw reportsError;
      const ids = (reports || []).map(x => x.id);
      const [{ data: items, error: itemsError }, { data: tasks, error: tasksError }, { data: workers, error: workersError }] = await Promise.all([
        ids.length ? db.from("evo_intervention_expense_report_items").select("id,report_id,position_id,quantity,unit,description,contract_item_id,contract_item_code_snapshot,contract_description_snapshot,unit_price_snapshot,line_total").in("report_id", ids) : Promise.resolve({ data: [], error: null }),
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

    const rawItems = body.items.map(item => ({
      position_id: String(item?.position_id || ""),
      quantity: Number(item?.quantity),
      unit: String(item?.unit || "").trim(),
      description: String(item?.description || "").trim()
    }));
    if (rawItems.some(item => !uuid.test(item.position_id) || !Number.isFinite(item.quantity) ||
        item.quantity <= 0 || item.quantity > 100000000 || item.unit.length > 40 || item.description.length > 1000)) {
      return res.status(400).json({ error: "Kontrollo pozicionet dhe sasitë." });
    }
    const positionIds = [...new Set(rawItems.map(item => item.position_id))];
    if (positionIds.length !== rawItems.length) {
      return res.status(400).json({ error: "I njëjti pozicion është shtuar më shumë se një herë. Bashko sasitë në një rresht." });
    }
    const { data: positions, error: positionsError } = await db.from("work_positions")
      .select("id,unit,is_active").in("id", positionIds);
    if (positionsError) throw positionsError;
    if (!positions || positions.length !== positionIds.length ||
        positions.some(position => position.is_active === false || !String(position.unit || "").trim())) {
      return res.status(400).json({ error: "Një pozicion nuk është aktiv ose nuk ka njësi në katalog." });
    }
    const unitByPosition = new Map(positions.map(position => [position.id, String(position.unit).trim()]));
    const normUnit = value => ({m:"metër",metra:"metër",meter:"metër",metre:"metër",cop:"copë",cope:"copë",copa:"copë"}[String(value || "").trim().toLocaleLowerCase("sq-AL")] || String(value || "").trim().toLocaleLowerCase("sq-AL"));
    const items = [];
    for (const item of rawItems) {
      const catalogUnit = unitByPosition.get(item.position_id);
      const unit = item.unit || catalogUnit;
      if (normalizeUnit(unit) !== normalizeUnit(catalogUnit)) {
        return res.status(400).json({ error: "Njësia nuk përputhet me katalogun e pozicionit." });
      }
      items.push({ position_id: item.position_id, quantity: item.quantity, unit, description: item.description });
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
