const { createClient } = require("@supabase/supabase-js");
const webpush = require("web-push");
const { normalizeUnit, isInterventionDescription, isGenericInterventionProject, matchProjectsFromReport } = require("../lib/evo-intelligence.cjs");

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

    const [projectsResult, positionsResult] = await Promise.all([
      admin.from("projects").select("id,name,location,status").eq("status", "active").order("name", { ascending: true }),
      admin.from("work_positions").select("id,name,code,unit,is_active,source_catalog_id").eq("is_active", true).order("name", { ascending: true })
    ]);
    if (projectsResult.error) {
      console.error("[ENMS report options projects]", { code: projectsResult.error.code, message: projectsResult.error.message });
      return res.status(500).json({ error: "Projektet nuk mund të lexohen nga databaza.", diagnostic_code: projectsResult.error.code || "PROJECTS_READ_FAILED" });
    }
    if (positionsResult.error) {
      console.error("[ENMS report options positions]", { code: positionsResult.error.code, message: positionsResult.error.message });
      return res.status(500).json({ error: "Pozicionet nuk mund të lexohen nga databaza.", diagnostic_code: positionsResult.error.code || "POSITIONS_READ_FAILED" });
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
    let projectId = String(body.project_id || "");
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
    if (projectId && !uuid.test(projectId)) {
      return res.status(400).json({ error: "Projekti i zgjedhur nuk është i vlefshëm." });
    }
    if (!projectId) {
      const { data: activeProjects, error: activeProjectsError } = await admin
        .from("projects").select("id,name,location,status").eq("status", "active");
      if (activeProjectsError) {
        console.error("[ENMS report project inference]", { code: activeProjectsError.code, message: activeProjectsError.message });
        return res.status(500).json({ error: "Projektet nuk mund të verifikohen.", diagnostic_code: activeProjectsError.code || "PROJECT_INFERENCE_FAILED" });
      }
      const matches = matchProjectsFromReport(description, activeProjects || []);
      const uniqueMatches = [...new Map(matches.map(candidate => [candidate.id, candidate])).values()];
      if (uniqueMatches.length === 1) projectId = uniqueMatches[0].id;
      else return res.status(400).json({
        error: uniqueMatches.length > 1
          ? "Përshkrimi përmend më shumë se një projekt. Zgjidhe projektin përkatës që raporti të mos lidhet gabimisht."
          : "EVO nuk arriti ta identifikojë projektin me siguri. Zgjidhe projektin; raporti nuk kërkon pozicione ose çmime.",
        diagnostic_code: uniqueMatches.length > 1 ? "PROJECT_INFERENCE_AMBIGUOUS" : "PROJECT_INFERENCE_REQUIRED"
      });
    }
    const parsedReportDate = new Date(reportDate + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate) || !Number.isFinite(parsedReportDate.getTime()) || parsedReportDate.toISOString().slice(0, 10) !== reportDate) {
      return res.status(400).json({ error: "Data e raportit nuk është e vlefshme." });
    }
    if (!Array.isArray(items) || items.length > 100) {
      return res.status(400).json({ error: "Të dhënat e pozicioneve nuk janë në format të vlefshëm." });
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
      .from("projects").select("id,name,status,contract_id").eq("id", projectId).maybeSingle();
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

    if (isInterventionDescription(description) && isGenericInterventionProject(project)) {
      return res.status(400).json({
        error: "Intervenimi duhet të lidhet me projektin ose nënprojektin ku është kryer puna. Zgjidhe projektin përkatës; mos e regjistro te kategoria e përgjithshme Intervenimet.",
        diagnostic_code: "INTERVENTION_PROJECT_REQUIRED"
      });
    }

    // Free-text reports are first-class submissions. Workers are not required to
    // select catalogue positions, units, or prices. The raw description is retained
    // for later director review; finance remains unpriced until contract mapping is certain.
    if (cleanItems.length === 0) {
      const { data: freeReport, error: freeReportError } = await admin.from("work_reports").insert({
        worker_id: authData.user.id, project_id: projectId, report_date: reportDate, description,
        status: "pending",
        review_note: "Raport i lirë: klasifikimi i pozicioneve dhe çmimi i kontratës presin verifikim.",
        client_submission_id: clientSubmissionId, calculated_total: null
      }).select("id").single();
      if (freeReportError && freeReportError.code === "23505") {
        const { data: duplicateReport } = await admin.from("work_reports").select("id")
          .eq("client_submission_id", clientSubmissionId).eq("worker_id", authData.user.id).maybeSingle();
        if (duplicateReport) return res.status(200).json({ ok: true, report_id: duplicateReport.id, duplicate_prevented: true });
      }
      if (freeReportError || !freeReport) {
        console.error("[ENMS free-text report insert]", { code: freeReportError?.code, message: freeReportError?.message });
        return res.status(400).json({ error: "Raporti nuk u ruajt. Provo përsëri.", diagnostic_code: freeReportError?.code || "FREE_TEXT_REPORT_INSERT_FAILED" });
      }
      let notificationsSent = 0;
      if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT) {
        try {
          webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
          const [{ data: workerProfile }, { data: directors }] = await Promise.all([
            admin.from("profiles").select("full_name").eq("id", authData.user.id).maybeSingle(),
            admin.from("profiles").select("id").eq("role", "admin").eq("is_active", true)
          ]);
          const ids = (directors || []).map(d => d.id);
          if (ids.length) {
            const { data: subscriptions } = await admin.from("push_subscriptions").select("subscription").in("user_id", ids);
            const payload = JSON.stringify({ title: "EVO – Raport i ri i punës",
              body: (workerProfile?.full_name || authData.user.email || "Punëtori") + " dërgoi raport të lirë për " + reportDate + (project.name ? " · " + project.name : ""),
              url: "/?page=reports", tag: "evo-report-" + freeReport.id });
            for (const target of subscriptions || []) {
              try { await webpush.sendNotification(target.subscription, payload); notificationsSent++; }
              catch (pushError) { if (pushError.statusCode !== 404 && pushError.statusCode !== 410) console.error("[ENMS free report push]", { message: pushError.message }); }
            }
          }
        } catch (pushError) { console.error("[ENMS free report notification]", { message: pushError?.message }); }
      }
      return res.status(201).json({ ok: true, report_id: freeReport.id, classification_status: "review", notifications_sent: notificationsSent });
    }

    // This building-only catalog item must never be accepted on unrelated projects.
    const residentialCassettePositionId = "52be6fb6-f7ac-410e-8312-59f9e463719f";
    const residentialProjectId = "e380332b-917e-4ceb-8391-b05b2b582f69";
    if (projectId !== residentialProjectId && cleanItems.some(item => item.position_id === residentialCassettePositionId)) {
      return res.status(400).json({ error: "Pozicioni KASETAT SPAJUSE NË KATE lejohet vetëm në projektin Objektet banesore – Faza 3." });
    }

    const positionIds = [...new Set(cleanItems.map(item => item.position_id))];
    const { data: positions, error: positionsError } = await admin
      .from("work_positions").select("id,name,is_active,unit,source_catalog_id").in("id", positionIds);
    if (positionsError || !positions || positions.length !== positionIds.length ||
        positions.some(position => position.is_active === false || !String(position.unit || "").trim())) {
      return res.status(400).json({ error: "Një ose më shumë pozicione nuk ekzistojnë, janë joaktive ose nuk kanë njësi të përcaktuar në katalog." });
    }
    // Indoor 24F/72F cable is exclusive to residential buildings. Enforce this
    // on the server as well as in the form so queued/forged submissions cannot bypass it.
    const residentialIndoorCatalogIds = new Set([
      "7ef00f5d-9da8-42ad-8e83-c9dc59b0a86d", // Contract 31.2: indoor 24–60 fibres
      "86363289-888e-4ed0-8ce5-9e10839cb3cd"  // Contract 31.3: indoor 72–144 fibres
    ]);
    if (projectId !== residentialProjectId && positions.some(position =>
      residentialIndoorCatalogIds.has(String(position.source_catalog_id || ""))
    )) {
      return res.status(400).json({
        error: "Kabllot Indoor 24F/72F lejohen vetëm në projektin e objekteve banesore."
      });
    }

    const unitByPosition = new Map(positions.map(position => [position.id, String(position.unit || "").trim()]));
    for (const item of cleanItems) {
      if (!item.unit) item.unit = unitByPosition.get(item.position_id);
    }

    // Resolve every new work-report line against the contract attached to its project.
    // The historical work_position_prices table is intentionally not used here:
    // approved work must carry an immutable contract-item link and price snapshot.
    if (!project.contract_id) {
      return res.status(409).json({ error: "Projekti nuk është i lidhur me kontratë aktive. Administratori duhet ta lidhë para raportimit." });
    }
    const { data: linkedContract, error: linkedContractError } = await admin
      .from("evo_contracts")
      .select("id,status")
      .eq("id", project.contract_id)
      .maybeSingle();
    if (linkedContractError) {
      console.error("[ENMS report active contract lookup]", { code: linkedContractError.code, message: linkedContractError.message });
      return res.status(500).json({ error: "Kontrata e projektit nuk mund të verifikohet.", diagnostic_code: linkedContractError.code || "CONTRACT_LOOKUP_FAILED" });
    }
    if (!linkedContract || linkedContract.status !== "active") {
      return res.status(409).json({ error: "Projekti nuk është i lidhur me një kontratë aktive. Raporti nuk u ruajt." });
    }
    const sourceCatalogIds = [...new Set(positions.map(position => String(position.source_catalog_id || "")).filter(Boolean))];
    if (sourceCatalogIds.length !== positions.length) {
      return res.status(409).json({ error: "Një ose më shumë pozicione nuk janë të lidhura me katalogun zyrtar të kontratës." });
    }
    const { data: mappings, error: mappingsError } = await admin
      .from("evo_catalog_contract_mappings")
      .select("catalog_item_id,contract_item_id")
      .eq("contract_id", project.contract_id)
      .in("catalog_item_id", sourceCatalogIds);
    if (mappingsError) {
      console.error("[ENMS report contract mappings]", { code: mappingsError.code, message: mappingsError.message });
      return res.status(500).json({ error: "Lidhjet me çmimoren e kontratës nuk mund të lexohen.", diagnostic_code: mappingsError.code || "CONTRACT_MAPPING_LOOKUP_FAILED" });
    }
    const mappingByCatalog = new Map();
    const duplicateCatalogMappings = new Set();
    for (const mapping of mappings || []) {
      if (mappingByCatalog.has(mapping.catalog_item_id)) duplicateCatalogMappings.add(mapping.catalog_item_id);
      mappingByCatalog.set(mapping.catalog_item_id, mapping.contract_item_id);
    }
    const contractItemByPosition = new Map();
    const contractItemIds = [];
    for (const position of positions) {
      const catalogId = String(position.source_catalog_id || "");
      const contractItemId = mappingByCatalog.get(catalogId);
      if (!contractItemId || duplicateCatalogMappings.has(catalogId)) {
        return res.status(409).json({ error: "Pozicioni '" + position.name + "' nuk ka një lidhje unike me kontratën aktive. Raporti nuk u ruajt; kërkohet kontroll nga administratori." });
      }
      contractItemByPosition.set(position.id, contractItemId);
      contractItemIds.push(contractItemId);
    }
    const { data: contractItems, error: contractItemsError } = await admin
      .from("evo_contract_items")
      .select("id,unit,unit_price")
      .eq("contract_id", project.contract_id)
      .in("id", [...new Set(contractItemIds)]);
    if (contractItemsError) {
      console.error("[ENMS report contract items]", { code: contractItemsError.code, message: contractItemsError.message });
      return res.status(500).json({ error: "Çmimet e kontratës nuk mund të lexohen.", diagnostic_code: contractItemsError.code || "CONTRACT_PRICE_LOOKUP_FAILED" });
    }
    const contractItemById = new Map((contractItems || []).map(item => [item.id, item]));
    const contractPriceByPosition = new Map();
    // Shared unit normalization is used by the global EVO intelligence engine.
    for (const item of cleanItems) {
      const contractItem = contractItemById.get(contractItemByPosition.get(item.position_id));
      if (!contractItem || contractItem.unit_price === null || !Number.isFinite(Number(contractItem.unit_price)) || Number(contractItem.unit_price) < 0) {
        return res.status(409).json({ error: "Pozicioni nuk ka çmim të vlefshëm në kontratën aktive. Raporti nuk u ruajt." });
      }
      if (normalizeUnit(item.unit) !== normalizeUnit(contractItem.unit)) {
        return res.status(409).json({ error: "Njësia e pozicionit nuk përputhet me kontratën aktive. Kontrollo katalogun para raportimit." });
      }
      contractPriceByPosition.set(item.position_id, Number(contractItem.unit_price));
    }

    const { data: report, error: reportError } = await admin
      .from("work_reports")
      .insert({
        worker_id: authData.user.id,
        project_id: projectId,
        report_date: reportDate,
        description,
        status: "pending",
        client_submission_id: clientSubmissionId,
        calculated_total: cleanItems.reduce((sum, item) => sum + item.quantity * contractPriceByPosition.get(item.position_id), 0)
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
      contract_item_id: contractItemByPosition.get(item.position_id),
      unit_price: contractPriceByPosition.get(item.position_id)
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
                const { error: cleanupError } = await admin.from("push_subscriptions").delete().eq("id", target.id);
                if (cleanupError) {
                  console.warn("[ENMS stale push subscription cleanup]", { message: cleanupError.message });
                }
                continue; // Expired endpoints are expected and should not flood runtime error logs.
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
