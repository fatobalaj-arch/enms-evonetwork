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

    const { requireGpsConsent } = require("../_gps");
    const gps = await requireGpsConsent({ url, serviceKey, userId: authData.user.id });
    if (!gps.ok) return res.status(gps.status).json({ error: gps.error });

    const body = req.body || {};
    const projectId = String(body.project_id || "");
    const teamId = body.team_id ? String(body.team_id) : null;
    const vehicleId = body.vehicle_id ? String(body.vehicle_id) : null;
    const reportDate = String(body.report_date || "");
    const description = String(body.description || "").slice(0, 5000);
    const items = body.items;

    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuid.test(projectId) || (teamId && !uuid.test(teamId)) || (vehicleId && !uuid.test(vehicleId))) {
      return res.status(400).json({ error: "Projekti, ekipi ose pikapi nuk është i vlefshëm." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate) || !Number.isFinite(Date.parse(reportDate + "T00:00:00Z"))) {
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
    if (project.status === "inactive") {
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
      return res.status(500).json({ error: "Çmimet e pozicioneve nuk mund të lexohen; raporti nuk u ruajt." });
    }
    const priceByPosition = new Map((positionPrices || []).map(row => [row.position_id, Number(row.price)]));

    if (teamId) {
      const { data: team, error: teamError } = await admin
        .from("teams").select("id,is_active,vehicle_id").eq("id", teamId).maybeSingle();
      if (teamError || !team || team.is_active === false) {
        return res.status(400).json({ error: "Ekipi nuk ekziston ose nuk është aktiv." });
      }
      if (profile.role !== "admin") {
        const { data: membership, error: memberError } = await admin
          .from("team_members").select("team_id").eq("team_id", teamId).eq("worker_id", authData.user.id).maybeSingle();
        if (memberError || !membership) return res.status(403).json({ error: "Mund të raportosh vetëm për ekipin ku je anëtar." });
      }
      if (vehicleId && team.vehicle_id !== vehicleId && profile.role !== "admin") {
        return res.status(403).json({ error: "Pikapi nuk i përket ekipit të zgjedhur." });
      }
    } else if (teamId === null && profile.role !== "admin" && vehicleId) {
      const { data: vehicle, error: vehicleError } = await admin
        .from("vehicles").select("id,assigned_worker,is_active").eq("id", vehicleId).maybeSingle();
      if (vehicleError || !vehicle || vehicle.is_active === false || vehicle.assigned_worker !== authData.user.id) {
        return res.status(403).json({ error: "Pikapi nuk është i caktuar për ty." });
      }
    }

    if (vehicleId) {
      const { data: vehicle, error: vehicleError } = await admin
        .from("vehicles").select("id,is_active").eq("id", vehicleId).maybeSingle();
      if (vehicleError || !vehicle || vehicle.is_active === false) {
        return res.status(400).json({ error: "Pikapi nuk ekziston ose nuk është aktiv." });
      }
    }

    const { data: report, error: reportError } = await admin
      .from("work_reports")
      .insert({
        worker_id: authData.user.id,
        project_id: projectId,
        team_id: teamId,
        vehicle_id: vehicleId,
        report_date: reportDate,
        description,
        status: "pending"
      })
      .select("id").single();
    if (reportError || !report) {
      return res.status(400).json({ error: "Raporti nuk u ruajt. Kontrollo projektin, ekipin dhe të dhënat." });
    }

    const rows = cleanItems.map(item => ({
      ...item,
      report_id: report.id,
      unit_price: priceByPosition.has(item.position_id) ? priceByPosition.get(item.position_id) : null
    }));
    const { error: itemsError } = await admin.from("work_report_items").insert(rows);
    if (itemsError) {
      const { error: rollbackError } = await admin.from("work_reports").delete().eq("id", report.id);
      if (rollbackError) {
        return res.status(500).json({ error: "Pozicionet nuk u ruajtën dhe raporti nuk u anulua automatikisht. Kontakto administratorin me ID: " + report.id });
      }
      return res.status(400).json({ error: "Pozicionet nuk u ruajtën; raporti u anulua pa lënë raport bosh." });
    }

    return res.status(201).json({ ok: true, report_id: report.id });
  } catch (error) {
    return res.status(500).json({ error: "Gabim i brendshëm gjatë ruajtjes së raportit." });
  }
};
