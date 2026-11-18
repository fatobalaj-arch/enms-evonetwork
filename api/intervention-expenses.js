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
    if (!profile || profile.role !== "worker" || profile.is_active === false) {
      return res.status(403).json({ error: "Vetëm punëtori aktiv mund të dërgojë raport shpenzimesh." });
    }

    const body = req.body || {};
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
      p_task_id: ticketId,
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
