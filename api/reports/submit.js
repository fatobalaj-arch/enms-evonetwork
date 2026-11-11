const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey || !serviceKey) {
    return res.status(503).json({ error: "Konfigurimi i Supabase në Vercel nuk është i plotë." });
  }

  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: "Duhet të jeni të kyçur." });

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });

    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id,role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.is_active === false || !["admin", "worker"].includes(profile.role)) {
      return res.status(403).json({ error: "Llogaria nuk është aktive ose nuk ka leje për raportim." });
    }

    const body = req.body || {};
    const projectId = String(body.project_id || "");
    const reportDate = String(body.report_date || "");
    const description = String(body.description || "").slice(0, 5000);
    const items = body.items;

    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuid.test(projectId)) {
      return res.status(400).json({ error: "Projekti nuk është i vlefshëm." });
    }
    const parsedReportDate = new Date(reportDate + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate) || !Number.isFinite(parsedReportDate.getTime()) || parsedReportDate.toISOString().slice(0, 10) !== reportDate) {
      return res.status(400).json({ error: "Data e raportit nuk është e vlefshme." });
    }
    if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
      return res.status(400).json({ error: "Raporti duhet të ketë nga 1 deri në 100 pozicione." });
    }

    const cleanItems = [];
    for (const item of items) {
      const positionId = String(item?.position_id || "");
      const quantity = Number(item?.quantity);
      const unit = String(item?.unit || "").trim();
      if (!uuid.test(positionId) || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000000 || !unit || unit.length > 40) {
        return res.status(400).json({ error: "Njëri nga pozicionet ka të dhëna të pavlefshme." });
      }
      cleanItems.push({
        position_id: positionId,
        quantity,
        unit,
        description: String(item?.description || "").slice(0, 1000)
      });
    }

    const { data: project, error: projectError } = await admin
      .from("projects").select("id,name,status").eq("id", projectId).maybeSingle();
    if (projectError) {
      console.error("[ENMS report project lookup]", { code: projectError.code, message: projectError.message, details: projectError.details, hint: projectError.hint });
      return res.status(500).json({ error: "Nuk u verifikua projekti në databazë: " + projectError.message, diagnostic_code: projectError.code || "UNKNOWN" });
    }
    if (!project) {
      return res.status(400).json({ error: "Projekti i zgjedhur nuk u gjet në databazë. Rifresko listën e projekteve dhe zgjidhe përsëri." });
    }
    if (project.status !== "active") {
      return res.status(400).json({ error: "Projekti '" + (project.name || "") + "' është joaktiv. Administratori duhet ta aktivizojë." });
    }

    const positionIds = [...new Set(cleanItems.map(item => item.position_id))];
    const { data: positions, error: positionsError } = await admin
      .from("work_positions").select("id,is_active").in("id", positionIds);
    if (positionsError || !positions || positions.length !== positionIds.length ||
        positions.some(position => position.is_active === false)) {
      return res.status(400).json({ error: "Një ose më shumë pozicione nuk ekzistojnë ose janë joaktive." });
    }

    const { data: positionPrices, error: pricesError } = await admin
      .from("work_position_prices")
      .select("position_id,price")
      .in("position_id", positionIds);
    if (pricesError) {
      console.error("[ENMS report prices lookup]", { code: pricesError.code, message: pricesError.message, details: pricesError.details, hint: pricesError.hint });
      return res.status(500).json({ error: "Çmimet e pozicioneve nuk mund të lexohen; raporti nuk u ruajt.", diagnostic_code: pricesError.code || "PRICE_LOOKUP_FAILED" });
    }
    const priceByPosition = new Map((positionPrices || []).map(row => [row.position_id, Number(row.price)]));

    const { data: report, error: reportError } = await admin
      .from("work_reports")
      .insert({
        worker_id: authData.user.id,
        project_id: projectId,
        report_date: reportDate,
        description,
        status: "pending"
      })
      .select("id").single();
    if (reportError || !report) {
      console.error("[ENMS report insert]", { code: reportError?.code, message: reportError?.message, details: reportError?.details, hint: reportError?.hint, user_id: authData.user.id, project_id: projectId, report_date: reportDate });
      return res.status(400).json({ error: "Raporti nuk u ruajt. Kontrollo projektin dhe të dhënat.", diagnostic_code: reportError?.code || "REPORT_INSERT_FAILED" });
    }

    const rows = cleanItems.map(item => ({
      ...item,
      report_id: report.id,
      unit_price: priceByPosition.has(item.position_id) ? priceByPosition.get(item.position_id) : null
    }));
    const { error: itemsError } = await admin.from("work_report_items").insert(rows);
    if (itemsError) {
      const { error: rollbackError } = await admin.from("work_reports").delete().eq("id", report.id);
      console.error("[ENMS report items insert]", { code: itemsError.code, message: itemsError.message, details: itemsError.details, hint: itemsError.hint, report_id: report.id, item_count: rows.length, rollback_error: rollbackError ? { code: rollbackError.code, message: rollbackError.message } : null });
      if (rollbackError) {
        return res.status(500).json({ error: "Pozicionet nuk u ruajtën dhe raporti nuk u anulua automatikisht. Kontakto administratorin me ID: " + report.id, diagnostic_code: rollbackError.code || itemsError.code || "REPORT_ROLLBACK_FAILED" });
      }
      return res.status(400).json({ error: "Pozicionet nuk u ruajtën; raporti u anulua pa lënë raport bosh.", diagnostic_code: itemsError.code || "REPORT_ITEMS_INSERT_FAILED" });
    }

    return res.status(201).json({ ok: true, report_id: report.id });
  } catch (error) {
    console.error("[ENMS report submit unexpected]", { message: error?.message, stack: error?.stack });
    return res.status(500).json({ error: "Gabim i brendshëm gjatë ruajtjes së raportit. Provo përsëri; nëse përsëritet, njofto administratorin.", diagnostic_code: "REPORT_SUBMIT_UNEXPECTED" });
  }
};
