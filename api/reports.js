const { createClient } = require("@supabase/supabase-js");
const webpush = require("web-push");
const { normalizeUnit, isInterventionDescription, isGenericInterventionProject, matchProjectsFromReport } = require("../lib/evo-intelligence.cjs");
const reportIntelligence = require("../assets/evo-report-intelligence.js");

function buildReportIntelligenceRows(reportId, lines, workerId) {
  return (lines || []).map((line, index) => ({
    report_id: reportId,
    line_no: index + 1,
    source_text: String(line.source_text || line.item_name || "").slice(0, 2000),
    item_name: String(line.item_name || "").slice(0, 500) || null,
    quantity: Number.isFinite(Number(line.quantity)) ? Number(line.quantity) : null,
    unit: line.unit || null,
    dimensions: line.dimensions || null,
    item_type: ["work", "material"].includes(line.item_type) ? line.item_type : "unknown",
    matched_position_id: line.item_type === "material" ? null : line.matched_position_id || null,
    contract_item_id: line.item_type === "material" ? null : line.contract_item_id || null,
    contract_item_code: line.item_type === "material" ? null : line.contract_item_code || null,
    match_status: line.match_status === "matched" ? "matched" : "needs_review",
    match_reason: line.match_reason || null,
    unit_price_snapshot: line.item_type === "work" && line.approved_unit_price != null ? Number(line.approved_unit_price) : null,
    line_total: line.item_type === "work" && line.approved_unit_price != null && line.quantity != null
      ? Number(line.quantity) * Number(line.approved_unit_price) : null,
    created_by: workerId
  }));
}

function reportIntelligenceNote(lines) {
  if (!lines || !lines.length) return "EVO: Nuk u identifikuan sasi të strukturuara; raporti ruhet për shqyrtim.";
  const work = lines.filter(line => line.item_type === "work" && line.match_status === "matched").length;
  const materials = lines.filter(line => line.item_type === "material").length;
  const review = lines.filter(line => line.match_status !== "matched").length;
  return review
    ? "EVO: " + work + " pozicione pune të identifikuara, " + materials + " rreshta materiali dhe " + review + " rreshta kërkojnë kontroll."
    : "EVO: Klasifikimi automatik përfundoi me " + work + " pozicione pune dhe " + materials + " rreshta materiali. Raporti pret miratimin.";
}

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

    const [projectsResult, positionsResult, subprojectsResult] = await Promise.all([
      admin.from("projects").select("id,name,location,status").eq("status", "active").order("name", { ascending: true }),
      admin.from("work_positions").select("id,name,code,unit,is_active,source_catalog_id").eq("is_active", true).order("name", { ascending: true }),
      admin.from("evo_project_subprojects").select("id,project_id,name,location_aliases,is_active").eq("is_active", true).order("name", { ascending: true })
    ]);
    if (projectsResult.error) {
      console.error("[ENMS report options projects]", { code: projectsResult.error.code, message: projectsResult.error.message });
      return res.status(500).json({ error: "Projektet nuk mund të lexohen nga databaza.", diagnostic_code: projectsResult.error.code || "PROJECTS_READ_FAILED" });
    }
    if (positionsResult.error) {
      console.error("[ENMS report options positions]", { code: positionsResult.error.code, message: positionsResult.error.message });
      return res.status(500).json({ error: "Pozicionet nuk mund të lexohen nga databaza.", diagnostic_code: positionsResult.error.code || "POSITIONS_READ_FAILED" });
    }
    if (subprojectsResult.error) {
      console.error("[EVO report options subprojects]", { code: subprojectsResult.error.code, message: subprojectsResult.error.message });
      return res.status(500).json({ error: "Nënprojektet nuk mund të lexohen nga databaza.", diagnostic_code: subprojectsResult.error.code || "SUBPROJECTS_READ_FAILED" });
    }

    return res.status(200).json({
      ok: true,
      projects: projectsResult.data || [],
      positions: positionsResult.data || [],
      subprojects: subprojectsResult.data || []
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
    let projectSubprojectId = String(body.project_subproject_id || "");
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
    if (projectSubprojectId && !projectId) {
      if (!uuid.test(projectSubprojectId)) return res.status(400).json({ error: "Nënprojekti nuk është i vlefshëm." });
      const {data:chosenSubproject,error:chosenSubprojectError}=await admin.from("evo_project_subprojects").select("project_id").eq("id",projectSubprojectId).eq("is_active",true).maybeSingle();
      if(chosenSubprojectError)throw chosenSubprojectError;
      if(!chosenSubproject)return res.status(400).json({error:"Nënprojekti nuk u gjet ose është çaktivizuar."});
      projectId=chosenSubproject.project_id;
    }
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

    // Friendly rejection plus a database trigger for race-safe offline protection.
    const { data: dayClosure, error: dayClosureError } = await admin
      .from("evo_worker_day_closures")
      .select("is_closed")
      .eq("worker_id", authData.user.id)
      .eq("report_date", reportDate)
      .maybeSingle();
    if (dayClosureError && !["42P01", "PGRST205"].includes(dayClosureError.code)) {
      console.error("[EVO report day closure lookup]", { code: dayClosureError.code, message: dayClosureError.message });
      return res.status(500).json({ error: "Statusi i ditës nuk mund të verifikohet.", diagnostic_code: dayClosureError.code || "DAY_CLOSURE_LOOKUP_FAILED" });
    }
    if (dayClosureError) {
      console.warn("[EVO report day closure] Migration is not installed yet; legacy report submission remains available.");
    }
    if (dayClosure?.is_closed === true) {
      return res.status(409).json({ error: "Dita është mbyllur. Kërko rihapje nga administratori para se të dërgosh raport tjetër.", diagnostic_code: "EVO_DAY_CLOSED" });
    }
    if (items != null && (!Array.isArray(items) || items.length > 100)) {
      return res.status(400).json({ error: "Të dhënat e pozicioneve nuk janë në format të vlefshëm." });
    }

    const cleanItems = [];
    for (const item of (Array.isArray(items) ? items : [])) {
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
    if (!description.trim() && cleanItems.length === 0) {
      return res.status(400).json({ error: "Shkruaj përshkrimin e punës para se ta dërgosh raportin." });
    }

    const { data: projectSubprojects, error: projectSubprojectsError } = await admin
      .from("evo_project_subprojects").select("id,name,location_aliases")
      .eq("project_id", projectId).eq("is_active", true);
    if (projectSubprojectsError) throw projectSubprojectsError;
    if (projectSubprojectId) {
      if (!uuid.test(projectSubprojectId) || !(projectSubprojects || []).some(x => x.id === projectSubprojectId)) {
        return res.status(400).json({ error: "Nënprojekti nuk i përket projektit të zgjedhur." });
      }
    } else if ((projectSubprojects || []).length) {
      const source = description.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sq-AL");
      const matches = (projectSubprojects || []).filter(sub => {
        const aliases = [sub.name, ...(sub.location_aliases || [])].map(x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sq-AL"));
        return aliases.some(alias => alias.length >= 3 && source.includes(alias));
      });
      const unique = [...new Map(matches.map(x => [x.id, x])).values()];
      if (unique.length === 1) projectSubprojectId = unique[0].id;
      else return res.status(400).json({
        error: unique.length > 1 ? "Raporti përmend disa nënprojekte. Zgjidhe lokacionin e saktë." : "Zgjidhe nënprojektin/lokacionin ku është kryer puna.",
        diagnostic_code: unique.length > 1 ? "SUBPROJECT_AMBIGUOUS" : "SUBPROJECT_REQUIRED"
      });
    }

    const residentialProjectId = "e380332b-917e-4ceb-8391-b05b2b582f69";
    const residentialIndoorCatalogIds = new Set([
      "7ef00f5d-9da8-42ad-8e83-c9dc59b0a86d",
      "86363289-888e-4ed0-8ce5-9e10839cb3cd"
    ]);
    let parsedIntelligenceLines = [];
    const freeTextIntelligence = cleanItems.length === 0 && Boolean(description.trim());
    if (freeTextIntelligence) {
      const { data: catalogPositions, error: catalogPositionsError } = await admin
        .from("work_positions")
        .select("id,name,category,unit,is_active,source_catalog_id,code");
      if (catalogPositionsError) {
        console.error("[EVO free-text catalog]", { code: catalogPositionsError.code, message: catalogPositionsError.message });
        return res.status(500).json({ error: "Katalogu i punëve nuk mund të lexohet për analizën automatike.", diagnostic_code: catalogPositionsError.code || "REPORT_INTELLIGENCE_CATALOG_FAILED" });
      }

      let mappedPositions = (catalogPositions || []).filter(position => position.is_active !== false);
      const priceByPosition = new Map();
      if (project.contract_id) {
        const { data: linkedContract, error: linkedContractError } = await admin
          .from("evo_contracts").select("id,status").eq("id", project.contract_id).maybeSingle();
        if (linkedContractError) {
          console.error("[EVO free-text contract]", { code: linkedContractError.code, message: linkedContractError.message });
          return res.status(500).json({ error: "Kontrata e projektit nuk mund të verifikohet.", diagnostic_code: linkedContractError.code || "REPORT_INTELLIGENCE_CONTRACT_FAILED" });
        }
        if (linkedContract?.status === "active") {
          const sourceCatalogIds = [...new Set(mappedPositions.map(position => position.source_catalog_id).filter(Boolean))];
          const { data: mappings, error: mappingsError } = sourceCatalogIds.length
            ? await admin.from("evo_catalog_contract_mappings").select("catalog_item_id,contract_item_id").eq("contract_id", project.contract_id).in("catalog_item_id", sourceCatalogIds)
            : { data: [], error: null };
          if (mappingsError) {
            console.error("[EVO free-text mappings]", { code: mappingsError.code, message: mappingsError.message });
            return res.status(500).json({ error: "Lidhjet e katalogut me kontratën nuk mund të lexohen.", diagnostic_code: mappingsError.code || "REPORT_INTELLIGENCE_MAPPING_FAILED" });
          }
          const mappingByCatalog = new Map(), mappingCounts = new Map();
          for (const mapping of mappings || []) {
            mappingCounts.set(mapping.catalog_item_id, (mappingCounts.get(mapping.catalog_item_id) || 0) + 1);
            mappingByCatalog.set(mapping.catalog_item_id, mapping.contract_item_id);
          }
          const contractItemIds = [...new Set((mappings || []).map(mapping => mapping.contract_item_id).filter(Boolean))];
          const { data: contractItems, error: contractItemsError } = contractItemIds.length
            ? await admin.from("evo_contract_items").select("id,item_code,unit,unit_price").eq("contract_id", project.contract_id).in("id", contractItemIds)
            : { data: [], error: null };
          if (contractItemsError) {
            console.error("[EVO free-text prices]", { code: contractItemsError.code, message: contractItemsError.message });
            return res.status(500).json({ error: "Çmimet e kontratës nuk mund të lexohen.", diagnostic_code: contractItemsError.code || "REPORT_INTELLIGENCE_PRICE_FAILED" });
          }
          const contractItemById = new Map((contractItems || []).map(item => [item.id, item]));
          mappedPositions = mappedPositions.map(position => {
            const catalogId = String(position.source_catalog_id || "");
            const contractItemId = mappingByCatalog.get(catalogId);
            const contractItem = contractItemId && mappingCounts.get(catalogId) === 1 ? contractItemById.get(contractItemId) : null;
            const unitMatches = contractItem && normalizeUnit(position.unit) === normalizeUnit(contractItem.unit);
            if (unitMatches) {
              const price = Number(contractItem.unit_price);
              if (Number.isFinite(price) && price >= 0) priceByPosition.set(position.id, price);
            }
            return {
              ...position,
              contract_item_id: unitMatches ? contractItem.id : null,
              contract_item_code: unitMatches ? contractItem.item_code : null,
              contract_item_unit: unitMatches ? contractItem.unit : null
            };
          });
        } else {
          mappedPositions = mappedPositions.map(position => ({ ...position, contract_item_id: null, contract_item_code: null }));
        }
      } else {
        mappedPositions = mappedPositions.map(position => ({ ...position, contract_item_id: null, contract_item_code: null }));
      }

      parsedIntelligenceLines = reportIntelligence.parse(description, mappedPositions, priceByPosition);
      const mappedPositionById = new Map(mappedPositions.map(position => [position.id, position]));
      for (const line of parsedIntelligenceLines) {
        const matchedPosition = line.matched_position_id ? mappedPositionById.get(line.matched_position_id) : null;
        const isIndoorCableLine = /\bindoor\b/i.test(String(line.item_name || "") + " " + String(line.source_text || ""));
        if (matchedPosition && projectId !== residentialProjectId && (residentialIndoorCatalogIds.has(String(matchedPosition.source_catalog_id || "")) || isIndoorCableLine)) {
          line.item_type = "unknown";
          line.match_status = "needs_review";
          line.match_reason = "indoor_only_residential_buildings";
          line.matched_position_id = null;
          line.contract_item_id = null;
          line.approved_unit_price = null;
        }
      }

      const groupedWork = new Map();
      for (const line of parsedIntelligenceLines) {
        if (line.item_type !== "work" || line.match_status !== "matched" || !line.matched_position_id) continue;
        const existing = groupedWork.get(line.matched_position_id);
        if (existing) {
          existing.quantity += Number(line.quantity);
          existing.description = [existing.description, line.source_text].filter(Boolean).join("; ").slice(0, 1000);
        } else {
          groupedWork.set(line.matched_position_id, {
            position_id: line.matched_position_id,
            quantity: Number(line.quantity),
            unit: line.unit,
            description: String(line.source_text || line.item_name || "").slice(0, 1000)
          });
        }
      }
      cleanItems.push(...groupedWork.values());
    }

    if (isInterventionDescription(description) && isGenericInterventionProject(project)) {
      return res.status(400).json({
        error: "Intervenimi duhet të lidhet me projektin ose nënprojektin ku është kryer puna. Zgjidhe projektin përkatës; mos e regjistro te kategoria e përgjithshme Intervenimet.",
        diagnostic_code: "INTERVENTION_PROJECT_REQUIRED"
      });
    }

    // Free-text submissions are parsed against the project's active contract.
    // Only exact, unit-compatible contract matches become billable work lines.
    if (cleanItems.length === 0) {
      const allLinesClassified = parsedIntelligenceLines.length > 0 && parsedIntelligenceLines.every(line => line.match_status === "matched");
      const { data: freeReport, error: freeReportError } = await admin.from("work_reports").insert({
        worker_id: authData.user.id, project_id: projectId, project_subproject_id: projectSubprojectId || null, report_date: reportDate, description,
        status: "pending",
        review_note: reportIntelligenceNote(parsedIntelligenceLines),
        client_submission_id: clientSubmissionId,
        calculated_total: allLinesClassified ? 0 : null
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
      if (parsedIntelligenceLines.length) {
        const intelligenceRows = buildReportIntelligenceRows(freeReport.id, parsedIntelligenceLines, authData.user.id);
        const { error: intelligenceError } = await admin.from("evo_work_report_intelligence_items").insert(intelligenceRows);
        if (intelligenceError) {
          const { error: rollbackError } = await admin.from("work_reports").delete().eq("id", freeReport.id);
          console.error("[EVO free-text intelligence save]", { code: intelligenceError.code, message: intelligenceError.message, rollback: rollbackError?.message || null });
          return res.status(500).json({ error: "Raporti nuk u ruajt plotësisht; EVO e anuloi regjistrimin për të shmangur raport të paplotë.", diagnostic_code: intelligenceError.code || "REPORT_INTELLIGENCE_SAVE_FAILED" });
        }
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
      return res.status(201).json({
        ok: true,
        report_id: freeReport.id,
        classification_status: !parsedIntelligenceLines.length ? "unparsed" : parsedIntelligenceLines.some(line => line.match_status !== "matched") ? "review" : "classified",
        intelligence_lines: parsedIntelligenceLines.length,
        notifications_sent: notificationsSent
      });
    }

    // This building-only catalog item must never be accepted on unrelated projects.
    const residentialCassettePositionId = "52be6fb6-f7ac-410e-8312-59f9e463719f";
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
    if (projectId !== residentialProjectId && (
      positions.some(position => residentialIndoorCatalogIds.has(String(position.source_catalog_id || ""))) ||
      cleanItems.some(item => /\bindoor\b/i.test(String(item.description || "")))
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
        project_subproject_id: projectSubprojectId || null,
        report_date: reportDate,
        description,
        status: "pending",
        review_note: parsedIntelligenceLines.length ? reportIntelligenceNote(parsedIntelligenceLines) : null,
        client_submission_id: clientSubmissionId,
        calculated_total: parsedIntelligenceLines.some(line => line.match_status !== "matched")
          ? null
          : cleanItems.reduce((sum, item) => sum + item.quantity * contractPriceByPosition.get(item.position_id), 0)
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

    if (parsedIntelligenceLines.length) {
      const intelligenceRows = buildReportIntelligenceRows(report.id, parsedIntelligenceLines, authData.user.id);
      const { error: intelligenceError } = await admin.from("evo_work_report_intelligence_items").insert(intelligenceRows);
      if (intelligenceError) {
        const { error: rollbackError } = await admin.from("work_reports").delete().eq("id", report.id);
        console.error("[EVO daily report intelligence save]", { code: intelligenceError.code, message: intelligenceError.message, rollback: rollbackError?.message || null });
        return res.status(500).json({ error: "Raporti nuk u ruajt plotësisht; EVO e anuloi regjistrimin për të shmangur raport të paplotë.", diagnostic_code: intelligenceError.code || "REPORT_INTELLIGENCE_SAVE_FAILED" });
      }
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
      classification_status: parsedIntelligenceLines.length
        ? (parsedIntelligenceLines.some(line => line.match_status !== "matched") ? "review" : "classified")
        : "manual",
      intelligence_lines: parsedIntelligenceLines.length,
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
