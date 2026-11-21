const { createClient } = require("@supabase/supabase-js");
const webpush = require("web-push");

async function optionsHandler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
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

    const [projectsResult, officialCatalogResult] = await Promise.all([
      admin.from("projects").select("id,name,location,status").eq("status", "active").order("name", { ascending: true }),
      admin.from("lot4_ferizaj_catalog").select("id").eq("category", "Punët ndërtimore dhe profesionale")
    ]);
    if (projectsResult.error) {
      console.error("[ENMS report options projects]", { code: projectsResult.error.code, message: projectsResult.error.message });
      return res.status(500).json({ error: "Projektet nuk mund të lexohen nga databaza.", diagnostic_code: projectsResult.error.code || "PROJECTS_READ_FAILED" });
    }
    if (officialCatalogResult.error) {
      console.error("[ENMS report options official catalog]", { code: officialCatalogResult.error.code, message: officialCatalogResult.error.message });
      return res.status(500).json({ error: "Katalogu zyrtar i kontratës nuk mund të lexohet.", diagnostic_code: officialCatalogResult.error.code || "OFFICIAL_CATALOG_READ_FAILED" });
    }

    const officialCatalogIds = (officialCatalogResult.data || []).map(item => item.id);
    const positionsResult = officialCatalogIds.length
      ? await admin.from("work_positions")
          .select("id,name,code,unit,is_active,source_catalog_id")
          .eq("is_active", true)
          .in("source_catalog_id", officialCatalogIds)
          .order("name", { ascending: true })
      : { data: [], error: null };
    if (positionsResult.error) {
      console.error("[ENMS report options positions]", { code: positionsResult.error.code, message: positionsResult.error.message });
      return res.status(500).json({ error: "Pozicionet e katalogut zyrtar nuk mund të lexohen.", diagnostic_code: positionsResult.error.code || "POSITIONS_READ_FAILED" });
    }

    return res.status(200).json({
      ok: true,
      projects: projectsResult.data || [],
      positions: positionsResult.data || []
    });
  } catch (error) {
    console.error("[ENMS report options unexpected]", { message: error?.message, stack: error?.stack });
    return res.status(500).json({ error: "Gabim gjatë ngarkimit të projekteve dhe pozicioneve.", diagnostic_code: "REPORT_OPTIONS_UNEXPECTED" });
  }
}

async function submitHandler(req, res) {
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
    const clientSubmissionId = String(body.client_submission_id || "");
    const items = body.items;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientSubmissionId)) {
      return res.status(400).json({ error: "Identifikuesi i raportit nuk është i vlefshëm." });
    }
    const { data: existingReport, error: existingReportError } = await admin
      .from("work_reports").select("id").eq("client_submission_id", clientSubmissionId)
      .eq("worker_id", authData.user.id).maybeSingle();
    if (existingReportError) {
      console.error("[ENMS report idempotency lookup]", { code: existingReportError.code, message: existingReportError.message });
      return res.status(500).json({ error: "Nuk u verifikua nëse raporti është regjistruar më parë.", diagnostic_code: existingReportError.code || "IDEMPOTENCY_LOOKUP_FAILED" });
    }
    if (existingReport) return res.status(200).json({ ok: true, report_id: existingReport.id, duplicate_prevented: true });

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
      if (!uuid.test(positionId) || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000000 || unit.length > 40) {
        return res.status(400).json({ error: "Njëri nga pozicionet ka të dhëna të pavlefshme." });
      }
      cleanItems.push({
        position_id: positionId,
        quantity,
        unit: unit || null,
        description: String(item?.description || "").slice(0, 1000)
      });
    }

    const uniquePositionIds = new Set(cleanItems.map(item => item.position_id));
    if (uniquePositionIds.size !== cleanItems.length) {
      return res.status(400).json({ error: "I njëjti pozicion është shtuar më shumë se një herë. Bashko sasitë në një rresht." });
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

    // This building-only catalog item must never be accepted on unrelated projects.
    const residentialCassettePositionId = "52be6fb6-f7ac-410e-8312-59f9e463719f";
    const residentialProjectId = "e380332b-917e-4ceb-8391-b05b2b582f69";
    if (projectId !== residentialProjectId && cleanItems.some(item => item.position_id === residentialCassettePositionId)) {
      return res.status(400).json({ error: "Pozicioni KASETAT SPAJUSE NË KATE lejohet vetëm në projektin Objektet banesore – Faza 3." });
    }

    const positionIds = [...new Set(cleanItems.map(item => item.position_id))];
    const { data: positions, error: positionsError } = await admin
      .from("work_positions").select("id,is_active,unit").in("id", positionIds);
    if (positionsError || !positions || positions.length !== positionIds.length ||
        positions.some(position => position.is_active === false || !String(position.unit || "").trim())) {
      return res.status(400).json({ error: "Një ose më shumë pozicione nuk ekzistojnë, janë joaktive ose nuk kanë njësi të përcaktuar në katalog." });
    }
    const unitByPosition = new Map(positions.map(position => [position.id, String(position.unit || "").trim()]));
    for (const item of cleanItems) {
      if (!item.unit) item.unit = unitByPosition.get(item.position_id);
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
        status: "pending",
        client_submission_id: clientSubmissionId
      })
      .select("id").single();
    if (reportError && reportError.code === "23505") {
      const { data: duplicateReport } = await admin.from("work_reports").select("id")
        .eq("client_submission_id", clientSubmissionId).eq("worker_id", authData.user.id).maybeSingle();
      if (duplicateReport) return res.status(200).json({ ok: true, report_id: duplicateReport.id, duplicate_prevented: true });
    }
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

    // Notify every active director immediately after the complete report is saved.
    // Push delivery is best-effort: a notification failure must never undo a valid report.
    let pushSent = 0, pushFailed = 0, directorsWithoutSubscription = 0;
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT) {
      try {
        webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
        const [{ data: workerProfile }, { data: directors, error: directorsError }] = await Promise.all([
          admin.from("profiles").select("full_name").eq("id", authData.user.id).maybeSingle(),
          admin.from("profiles").select("id").eq("role", "admin").eq("is_active", true)
        ]);
        if (directorsError) throw directorsError;
        const directorIds = (directors || []).map(d => d.id);
        if (directorIds.length) {
          const { data: subscriptions, error: subscriptionsError } = await admin
            .from("push_subscriptions").select("id,user_id,subscription").in("user_id", directorIds);
          if (subscriptionsError) throw subscriptionsError;
          const targets = subscriptions || [];
          const subscribed = new Set(targets.map(s => s.user_id));
          directorsWithoutSubscription = directorIds.filter(id => !subscribed.has(id)).length;
          const workerName = workerProfile?.full_name || authData.user.email || "Punëtori";
          const payload = JSON.stringify({
            title: "EVO – Raport i ri i punës",
            body: workerName + " dërgoi raportin për " + reportDate + (project.name ? " · " + project.name : ""),
            url: "/?page=reports",
            tag: "evo-report-" + report.id
          });
          for (const target of targets) {
            try {
              await webpush.sendNotification(target.subscription, payload);
              pushSent++;
            } catch (pushError) {
              pushFailed++;
              if (pushError.statusCode === 404 || pushError.statusCode === 410) {
                await admin.from("push_subscriptions").delete().eq("id", target.id);
              }
              console.error("[ENMS report push delivery]", { statusCode: pushError.statusCode, message: pushError.message });
            }
          }
        }
      } catch (pushError) {
        pushFailed++;
        console.error("[ENMS report push]", { message: pushError?.message, code: pushError?.code });
      }
    } else {
      console.error("[ENMS report push] VAPID environment variables are missing.");
    }

    return res.status(201).json({
      ok: true,
      report_id: report.id,
      notifications_sent: pushSent,
      notifications_failed: pushFailed,
      directors_without_subscription: directorsWithoutSubscription
    });
  } catch (error) {
    console.error("[ENMS report submit unexpected]", { message: error?.message, stack: error?.stack });
    return res.status(500).json({ error: "Gabim i brendshëm gjatë ruajtjes së raportit. Provo përsëri; nëse përsëritet, njofto administratorin.", diagnostic_code: "REPORT_SUBMIT_UNEXPECTED" });
  }
}

module.exports = async function handler(req,res) {
 if(req.method==="GET") return optionsHandler(req,res);
 if(req.method==="POST") return submitHandler(req,res);
 res.setHeader("Allow","GET, POST");
 return res.status(405).json({error:"Method not allowed"});
};
