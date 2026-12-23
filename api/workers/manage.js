const { createClient } = require("@supabase/supabase-js");
const { randomUUID } = require("crypto");
const { requireEvoOwner } = require("../../lib/evo-owner-auth.cjs");
const { normalizeUnit } = require("../../lib/evo-intelligence.cjs");
const reportIntelligence = require("../../assets/evo-report-intelligence.js");

function supabaseFetch(timeoutMs) {
  return (input, init = {}) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;
    return fetch(input, { ...init, signal });
  };
}

async function reclassifyPendingFreeTextReport(admin, report, project) {
  if (!String(report.description || "").trim() || !project?.contract_id) {
    return { reclassified: false, reason: "project_contract_missing" };
  }

  const { data: contract, error: contractError } = await admin
    .from("evo_contracts").select("id,status").eq("id", project.contract_id).maybeSingle();
  if (contractError) throw contractError;
  if (!contract || contract.status !== "active") {
    return { reclassified: false, reason: "active_contract_missing" };
  }

  const { data: catalogPositions, error: positionsError } = await admin
    .from("work_positions")
    .select("id,name,category,unit,is_active,source_catalog_id,code")
    .eq("is_active", true);
  if (positionsError) throw positionsError;
  const positions = catalogPositions || [];
  const sourceCatalogIds = [...new Set(positions.map(position => position.source_catalog_id).filter(Boolean))];
  const { data: mappings, error: mappingsError } = sourceCatalogIds.length
    ? await admin.from("evo_catalog_contract_mappings")
      .select("catalog_item_id,contract_item_id")
      .eq("contract_id", project.contract_id)
      .in("catalog_item_id", sourceCatalogIds)
    : { data: [], error: null };
  if (mappingsError) throw mappingsError;

  const mappingByCatalog = new Map(), mappingCounts = new Map();
  for (const mapping of mappings || []) {
    mappingCounts.set(mapping.catalog_item_id, (mappingCounts.get(mapping.catalog_item_id) || 0) + 1);
    mappingByCatalog.set(mapping.catalog_item_id, mapping.contract_item_id);
  }
  const contractItemIds = [...new Set((mappings || []).map(mapping => mapping.contract_item_id).filter(Boolean))];
  const { data: contractItems, error: contractItemsError } = contractItemIds.length
    ? await admin.from("evo_contract_items")
      .select("id,item_code,unit,unit_price")
      .eq("contract_id", project.contract_id)
      .in("id", contractItemIds)
    : { data: [], error: null };
  if (contractItemsError) throw contractItemsError;

  const contractItemById = new Map((contractItems || []).map(item => [item.id, item]));
  const priceByPosition = new Map();
  const mappedPositions = positions.map(position => {
    const catalogId = String(position.source_catalog_id || "");
    const contractItemId = mappingByCatalog.get(catalogId);
    const contractItem = contractItemId && mappingCounts.get(catalogId) === 1
      ? contractItemById.get(contractItemId) : null;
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

  const parsed = reportIntelligence.parse(report.description, mappedPositions, priceByPosition);
  if (!parsed.length) return { reclassified: false, reason: "no_quantified_work_lines" };

  const residentialProjectId = "e380332b-917e-4ceb-8391-b05b2b582f69";
  const residentialIndoorCatalogIds = new Set([
    "7ef00f5d-9da8-42ad-8e83-c9dc59b0a86d",
    "86363289-888e-4ed0-8ce5-9e10839cb3cd"
  ]);
  const mappedPositionById = new Map(mappedPositions.map(position => [position.id, position]));
  for (const line of parsed) {
    const matchedPosition = line.matched_position_id ? mappedPositionById.get(line.matched_position_id) : null;
    const isIndoorCableLine = /\\bindoor\\b/i.test(String(line.item_name || "") + " " + String(line.source_text || ""));
    if (matchedPosition && project.id !== residentialProjectId
      && (residentialIndoorCatalogIds.has(String(matchedPosition.source_catalog_id || "")) || isIndoorCableLine)) {
      line.item_type = "unknown";
      line.match_status = "needs_review";
      line.match_reason = "indoor_only_residential_buildings";
      line.matched_position_id = null;
      line.contract_item_id = null;
      line.contract_item_code = null;
      line.approved_unit_price = null;
    }
  }

  const { data: existingRows, error: existingError } = await admin
    .from("evo_work_report_intelligence_items")
    .select("id,line_no,created_by,reviewed_by,match_status")
    .eq("report_id", report.id)
    .order("line_no");
  if (existingError) throw existingError;
  const existingByLine = new Map((existingRows || []).map(row => [row.line_no, row]));
  if ((existingRows || []).some(row => row.reviewed_by || row.match_status === "resolved")) {
    return { reclassified: false, reason: "manual_classification_preserved" };
  }

  const intelligenceRows = parsed.map((line, index) => {
    const lineNo = index + 1;
    const existing = existingByLine.get(lineNo);
    const work = line.item_type === "work" && line.match_status === "matched" && line.approved_unit_price != null;
    return {
      ...(existing?.id ? { id: existing.id } : {}),
      report_id: report.id,
      line_no: lineNo,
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
      unit_price_snapshot: work ? Number(line.approved_unit_price) : null,
      line_total: work && line.quantity != null ? Number(line.quantity) * Number(line.approved_unit_price) : null,
      created_by: existing?.created_by || report.worker_id,
      reviewed_by: null,
      reviewed_at: null,
      updated_at: new Date().toISOString()
    };
  });

  const groupedWork = new Map();
  for (const line of parsed) {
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
        description: String(line.source_text || line.item_name || "").slice(0, 1000),
        contract_item_id: line.contract_item_id,
        unit_price: Number(line.approved_unit_price)
      });
    }
  }

  const { data: existingWorkItems, error: existingWorkError } = await admin
    .from("work_report_items")
    .select("id,position_id")
    .eq("report_id", report.id);
  if (existingWorkError) throw existingWorkError;
  const existingWorkByPosition = new Map((existingWorkItems || []).map(item => [item.position_id, item]));
  for (const item of groupedWork.values()) {
    const existing = existingWorkByPosition.get(item.position_id);
    if (existing) {
      const { error } = await admin.from("work_report_items").update({
        quantity: item.quantity, unit: item.unit, description: item.description,
        contract_item_id: item.contract_item_id, unit_price: item.unit_price
      }).eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await admin.from("work_report_items").insert({ ...item, report_id: report.id });
      if (error) throw error;
    }
  }

  const { error: intelligenceWriteError } = await admin
    .from("evo_work_report_intelligence_items")
    .upsert(intelligenceRows, { onConflict: "report_id,line_no" });
  if (intelligenceWriteError) throw intelligenceWriteError;

  const staleRows = (existingRows || []).filter(row => row.line_no > parsed.length);
  if (staleRows.length) {
    const { error } = await admin.from("evo_work_report_intelligence_items").update({
      quantity: null, unit: null, item_type: "unknown", matched_position_id: null,
      contract_item_id: null, contract_item_code: null, match_status: "resolved",
      match_reason: "superseded_by_contract_reclassification",
      unit_price_snapshot: null, line_total: null, updated_at: new Date().toISOString()
    }).in("id", staleRows.map(row => row.id));
    if (error) throw error;
  }

  const unresolved = parsed.filter(line => line.match_status !== "matched" || line.item_type === "unknown"
    || (line.item_type === "work" && line.approved_unit_price == null)).length;
  const matchedWork = parsed.filter(line => line.item_type === "work" && line.match_status === "matched").length;
  const materials = parsed.filter(line => line.item_type === "material").length;
  const total = unresolved === 0
    ? [...groupedWork.values()].reduce((sum, item) => sum + item.quantity * item.unit_price, 0)
    : null;
  const reviewNote = unresolved
    ? "EVO: " + matchedWork + " pozicione pune të lidhura me kontratën, " + materials
      + " rreshta materiali dhe " + unresolved + " rreshta kërkojnë kontroll."
    : "EVO: Lidhja automatike me kontratën përfundoi. " + matchedWork
      + " pozicione pune dhe " + materials + " rreshta materiali.";
  const { error: reportUpdateError } = await admin.from("work_reports")
    .update({ calculated_total: total, review_note: reviewNote })
    .eq("id", report.id).eq("status", "pending");
  if (reportUpdateError) throw reportUpdateError;

  return { reclassified: true, matched_work: matchedWork, materials, unresolved, calculated_total: total };
}

function applyMobileCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  res.setHeader("Access-Control-Max-Age", "86400");
}

module.exports = async function handler(req, res) {
  applyMobileCors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "no-store");
  const url=process.env.VITE_SUPABASE_URL;
  const key=process.env.VITE_SUPABASE_ANON_KEY;
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!url||!key) return res.status(503).json({error:"Konfigurimi publik i Supabase në Vercel nuk është i plotë."});
  // Preview deployments intentionally use sentinel credentials. Do not issue
  // outbound requests to the reserved .invalid host or mistake this for outage.
  let previewDatabaseDisabled=key==="PREVIEW_DISABLED_NO_DATABASE";
  try{previewDatabaseDisabled=previewDatabaseDisabled||new URL(url).hostname.endsWith(".invalid")}catch(_){previewDatabaseDisabled=true}
  if(previewDatabaseDisabled)return res.status(503).json({error:"Ky version Preview është i izoluar nga databaza. Përdor Production për të dhënat reale."});
  const body=req.body||{};
  if(!body.action){
    const legacy=new URL(req.url||"/","http://localhost").searchParams.get("legacy");
    if(legacy==="list")body.action="list_workers";
    if(legacy==="invite")body.action="invite_worker";
  }
  try {
    if(req.method==="POST" && body.action==="login") {
      const identity=String(body.identity||"").trim().replace(/\s+/g," ");
      const password=String(body.password||"");
      if(!identity||!password) return res.status(400).json({error:"Plotëso emrin/emailin dhe fjalëkalimin."});
      let email=identity.toLowerCase();
      if(!identity.includes("@")) {
        if(!secret) return res.status(503).json({error:"Shërbimi i hyrjes me emër nuk është konfiguruar."});
        const adminClient=createClient(url,secret,{global:{fetch:supabaseFetch(8000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
        let lookupResult;
        try {
          lookupResult=await adminClient.from("profiles")
            .select("email,is_active,role")
            .ilike("full_name",identity)
            .in("role",["admin","worker"])
            .limit(2);
        } catch(lookupRequestError) {
          console.error("[EVO login profile lookup request failed]",{
            name:lookupRequestError?.name||"Error",
            message:lookupRequestError?.message||String(lookupRequestError)
          });
          return res.status(503).json({error:"Databaza nuk u përgjigj gjatë verifikimit të emrit. Provo përsëri pas pak."});
        }
        const {data:matches,error:lookupError}=lookupResult;
        if(lookupError) {
          const lookupMessage=String(lookupError.message||"");
          const lookupNetworkFailure=/fetch failed|network|timeout|timed out|aborted|econnreset|enotfound|eai_again|socket hang up/i.test(lookupMessage);
          console.error("[EVO login profile lookup]",{
            code:lookupError.code||null,
            message:lookupMessage,
            networkFailure:lookupNetworkFailure
          });
          if(lookupNetworkFailure) {
            return res.status(503).json({error:"Lidhja me databazën dështoi gjatë verifikimit të emrit. Provo përsëri pas pak."});
          }
          return res.status(500).json({error:"Nuk u verifikua emri në databazë. Provo përsëri.",diagnostic_code:lookupError.code||"PROFILE_LOOKUP"});
        }
        if(!matches||matches.length!==1||matches[0].is_active===false||!matches[0].email) {
          return res.status(401).json({error:"Emri ose fjalëkalimi nuk përputhet me llogarinë."});
        }
        email=String(matches[0].email).trim().toLowerCase();
      }
      const loginClient=createClient(url,key,{
        global:{fetch:supabaseFetch(10000)},
        auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}
      });
      const loginStartedAt=Date.now();
      let loginData=null,loginError=null;
      try {
        const result=await loginClient.auth.signInWithPassword({email,password});
        loginData=result.data;loginError=result.error;
      } catch(authRequestError) {
        console.error("[EVO login auth request failed]",{name:authRequestError?.name||"Error",message:authRequestError?.message||String(authRequestError),elapsedMs:Date.now()-loginStartedAt});
        return res.status(503).json({error:"Shërbimi i autentikimit nuk u përgjigj. Provo përsëri pas pak."});
      }
      if(loginError||!loginData?.session) {
        console.warn("[EVO login rejected]",{code:loginError?.code||loginError?.status||"NO_SESSION",message:loginError?.message||"Auth returned no session"});
        return res.status(401).json({error:"Emri/emaili ose fjalëkalimi nuk përputhet me llogarinë."});
      }
      return res.status(200).json({session:loginData.session});
    }
    const token=(req.headers.authorization||"").replace(/^Bearer /,"");
    if(!token) return res.status(401).json({error:"Duhet të jeni të kyçur."});
    const userClient=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token},fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:userData,error:userError}=await userClient.auth.getUser(token);
    if(userError||!userData.user) return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
    if(body.action==="verify_session") return res.status(200).json({user:userData.user});
    if(body.action==="work_terms_status" || body.action==="accept_work_terms" || body.action==="work_terms_evidence") {
      if(req.method!=="POST") {res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
      if(!secret) return res.status(503).json({error:"Mungon çelësi server-side i Supabase në Vercel."});
      const termsVersion="2026-12-13-v1";
      const termsAdmin=createClient(url,secret,{global:{fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
      const {data:termsProfile,error:termsProfileError}=await termsAdmin.from("profiles").select("id,is_active,role").eq("id",userData.user.id).maybeSingle();
      if(termsProfileError||!termsProfile||termsProfile.is_active===false||!["admin","worker"].includes(termsProfile.role))
        return res.status(403).json({error:"Llogaria nuk është aktive ose profili nuk u verifikua."});
      if(body.action==="work_terms_evidence") {
        if(termsProfile.role!=="admin") return res.status(403).json({error:"Vetëm administratori mund ta shohë evidencën e pranimit."});
        if (!requireEvoOwner(userData.user.id, res)) return;
        const [workersResult,acceptancesResult] = await Promise.all([
          termsAdmin.from("profiles").select("id,full_name,email,role,is_active").eq("role","worker").order("full_name",{ascending:true}),
          termsAdmin.from("evo_work_terms_acceptances").select("id,user_id,terms_version,accepted_at,accepted_ip,user_agent,created_at").order("accepted_at",{ascending:false}).limit(5000)
        ]);
        if(workersResult.error||acceptancesResult.error) return res.status(500).json({error:"Evidenca nuk u lexua: "+(workersResult.error?.message||acceptancesResult.error?.message||"Gabim databaze")});
        const workers=workersResult.data||[], workerIds=new Set(workers.map(x=>x.id));
        return res.status(200).json({workers,acceptances:(acceptancesResult.data||[]).filter(x=>workerIds.has(x.user_id)),current_terms_version:termsVersion});
      }
      if(body.action==="work_terms_status") {
        const {data:acceptance,error:acceptanceError}=await termsAdmin.from("evo_work_terms_acceptances").select("accepted_at,terms_version").eq("user_id",userData.user.id).eq("terms_version",termsVersion).maybeSingle();
        if(acceptanceError) return res.status(500).json({error:"Nuk u verifikua pranimi i kushteve."});
        return res.status(200).json({accepted:!!acceptance,accepted_at:acceptance?.accepted_at||null,terms_version:termsVersion});
      }
      const {error:insertError}=await termsAdmin.from("evo_work_terms_acceptances").insert({user_id:userData.user.id,terms_version:termsVersion,user_agent:String(req.headers["user-agent"]||"").slice(0,500)});
      if(insertError&&insertError.code!=="23505") return res.status(500).json({error:"Pranimi i kushteve nuk u ruajt. Provo përsëri."});
      const {data:confirmed,error:confirmError}=await termsAdmin.from("evo_work_terms_acceptances").select("accepted_at,terms_version").eq("user_id",userData.user.id).eq("terms_version",termsVersion).single();
      if(confirmError||!confirmed) return res.status(500).json({error:"Pranimi nuk u konfirmua në databazë."});
      return res.status(200).json({ok:true,accepted:true,accepted_at:confirmed.accepted_at,terms_version:termsVersion});
    }
    if(body.action==="get_my_profile") {
      // The JWT is verified above with Supabase Auth. Use the server-side
      // service-role client for the profile lookup so login is not blocked by
      // client-role table grants or RLS policy configuration.
      if(!secret) return res.status(503).json({error:"Mungon SUPABASE_SERVICE_ROLE_KEY në Vercel."});
      const profileClient=createClient(url,secret,{global:{fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
      const {data:profile,error:profileError}=await profileClient.from("profiles").select("*").eq("id",userData.user.id).maybeSingle();
      if(profileError) {
        console.error("[ENMS get_my_profile]",{code:profileError.code,message:profileError.message,details:profileError.details,hint:profileError.hint});
        return res.status(500).json({error:"Profili nuk u lexua: "+profileError.message,diagnostic_code:profileError.code||"UNKNOWN"});
      }
      if(!profile) return res.status(404).json({error:"Nuk ekziston profili për këtë llogari."});
      if(profile.is_active===false) return res.status(403).json({error:"Kjo llogari është çaktivizuar."});
      if(!["admin","worker"].includes(profile.role)) return res.status(403).json({error:"Roli i llogarisë nuk është i vlefshëm."});
      if(profile.role==="worker"){
        const safeProfile={id:profile.id,full_name:profile.full_name,role:profile.role,is_active:profile.is_active,phone:profile.phone,created_at:profile.created_at};
        return res.status(200).json({profile:safeProfile});
      }
      return res.status(200).json({profile});
    }
    if(!secret) return res.status(503).json({error:"Mungon çelësi server-side i Supabase në Vercel."});
    const admin=createClient(url,secret,{global:{fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:profile,error:profileError}=await admin.from("profiles").select("*").eq("id",userData.user.id).maybeSingle();
    if(profileError||!profile||profile.role!=="admin"||profile.is_active===false) return res.status(403).json({error:"Autorizimi i administratorit dështoi: "+(profileError?.message||"Profili nuk është administrator aktiv.")});
    if (!requireEvoOwner(userData.user.id, res)) return;
    if(req.method!=="POST") {res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
    if(body.action==="list_workers") {
      // Read profiles and Auth users concurrently. Keep Auth metadata fallback so
      // worker accounts remain visible even when a profile role is unsynchronized.
      const [{data:profiles,error:profileListError},{data:authData,error:authListError}]=await Promise.all([
        admin.from("profiles").select("id,email,full_name,role,is_active,created_at").order("full_name",{ascending:true}),
        admin.auth.admin.listUsers({page:1,perPage:1000})
      ]);
      if(profileListError) {
        console.error("[EVO list_workers profiles]",{code:profileListError.code,message:profileListError.message});
        return res.status(500).json({error:"Lista e profileve nuk u lexua: "+profileListError.message,diagnostic_code:profileListError.code||"UNKNOWN"});
      }
      if(authListError) {
        console.error("[EVO list_workers auth]",{message:authListError.message});
        return res.status(500).json({error:"Llogaritë e punëtorëve nuk u lexuan: "+authListError.message});
      }
      const byId=new Map((profiles||[]).map(p=>[p.id,p]));
      const workerMap=new Map();
      for(const u of (authData?.users||[])) {
        if(u.id===userData.user.id) continue;
        const p=byId.get(u.id);
        const authRole=String(u.app_metadata?.role||u.user_metadata?.role||"").trim().toLowerCase();
        const profileRole=String(p?.role||"").trim().toLowerCase();
        if(profileRole!=="worker"&&authRole!=="worker") continue;
        workerMap.set(u.id,{
          ...(p||{}),
          id:u.id,
          email:p?.email||u.email||"",
          full_name:p?.full_name||u.user_metadata?.full_name||u.user_metadata?.name||"",
          role:"worker",
          is_active:p?.is_active!==false,
          created_at:p?.created_at||u.created_at
        });
      }
      // Also retain worker profiles whose Auth row is not returned in this page.
      for(const p of (profiles||[])) {
        if(p.id!==userData.user.id&&String(p.role||"").trim().toLowerCase()==="worker"&&!workerMap.has(p.id)) {
          workerMap.set(p.id,{...p,role:"worker"});
        }
      }
      const workers=[...workerMap.values()].sort((a,b)=>String(a.full_name||"").localeCompare(String(b.full_name||""),"sq"));
      return res.status(200).json({workers,worker_count:workers.length,profile_count:(profiles||[]).length,source:"profiles+auth"});
    }
    if(body.action==="invite_worker") {
      const email=String(body.email||"").trim().toLowerCase(),fullName=String(body.full_name||"").trim(),phone=String(body.phone||"").trim();
      if(!email||!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)||!fullName)return res.status(400).json({error:"Emri dhe emaili i vlefshëm janë të detyrueshëm."});
      const {count:workerCount,error:countError}=await admin.from("profiles").select("id",{count:"exact",head:true}).eq("role","worker");
      if(countError)return res.status(500).json({error:"Nuk mund të verifikohet kufiri i llogarive të punëtorëve."});
      if((workerCount||0)>=20)return res.status(409).json({error:"Është arritur kufiri fillestar prej 20 llogarive të punëtorëve."});
      const {data:invitedUser,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name:fullName,phone}});
      if(inviteError){const status=/already|exists|registered/i.test(inviteError.message)?409:400;return res.status(status).json({error:inviteError.message});}
      return res.status(200).json({ok:true,user_id:invitedUser.user?.id||null,email:invitedUser.user?.email||email});
    }
    if(body.action==="create") {
      const name=String(body.full_name||"").trim(), password=String(body.password||"");
      if(name.length<2||password.length<8) return res.status(400).json({error:"Emri është i detyrueshëm dhe fjalëkalimi duhet të ketë së paku 8 karaktere."});
      const {data:existing,error:findError}=await admin.from("profiles").select("id").ilike("full_name",name).eq("role","worker").limit(1);
      if(findError) { console.error("[ENMS worker-create name-check]", { code: findError.code, message: findError.message, details: findError.details, hint: findError.hint }); return res.status(500).json({error:"Verifikimi i emrit dështoi në databazë.", diagnostic_code:findError.code||"UNKNOWN", diagnostic_message:findError.message||"Pa detaje nga Supabase."}); }
      if(existing&&existing.length) return res.status(409).json({error:"Ekziston tashmë një llogari me këtë emër. Përdor një emër dallues."});
      const {count:workerCount,error:countError}=await admin
        .from("profiles")
        .select("id",{count:"exact",head:true})
        .eq("role","worker");
      if(countError) return res.status(500).json({error:"Nuk mund të verifikohet kufiri i llogarive të punëtorëve."});
      if((workerCount||0)>=20) return res.status(409).json({error:"Është arritur kufiri fillestar prej 20 llogarive të punëtorëve."});

      const email="worker-"+randomUUID()+"@enms.evonetwork.local";
      const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:name,role:"worker"}});
      if(error) return res.status(400).json({error:error.message});
      const createdUser=data.user;
      const {error:profileInsertError}=await admin.from("profiles").upsert({
        id:createdUser.id,
        email,
        full_name:name,
        role:"worker",
        is_active:true
      },{onConflict:"id"});
      if(profileInsertError){
        console.error("[ENMS worker-create profile upsert failed]",{
          code:profileInsertError.code||"UNKNOWN",
          message:profileInsertError.message||"No database message",
          details:profileInsertError.details||null,
          hint:profileInsertError.hint||null,
          userId:createdUser.id
        });
        const rollback=await admin.auth.admin.deleteUser(createdUser.id);
        if(rollback.error) console.error("[ENMS worker-create rollback failed]",{
          message:rollback.error.message,
          userId:createdUser.id
        });
        return res.status(500).json({
          error:"Llogaria nuk u ruajt në profilin e punëtorit: "+(profileInsertError.message||"Gabim i panjohur nga databaza."),
          diagnostic_code:profileInsertError.code||"UNKNOWN",
          diagnostic_message:profileInsertError.details||profileInsertError.hint||"",
          rollback_ok:!rollback.error
        });
      }
      return res.status(200).json({ok:true,user_id:createdUser.id});
    }
    if(body.action==="update_worker") {
      const id=String(body.user_id||""),name=String(body.full_name||"").trim();
      if(!id||name.length<2) return res.status(400).json({error:"Emri duhet të ketë së paku 2 karaktere."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {data:duplicates,error:duplicateError}=await admin.from("profiles").select("id").ilike("full_name",name).neq("id",id).limit(1);
      if(duplicateError) return res.status(500).json({error:"Nuk u verifikua emri i ri."});
      if(duplicates&&duplicates.length) return res.status(409).json({error:"Ekziston tashmë një punëtor me këtë emër."});
      const {error}=await admin.from("profiles").update({full_name:name}).eq("id",id);
      if(error) return res.status(400).json({error:"Emri nuk u ndryshua: "+error.message});
      return res.status(200).json({ok:true});
    }
    if(body.action==="toggle_worker") {
      const id=String(body.user_id||""),is_active=body.is_active===true;
      if(!id) return res.status(400).json({error:"Punëtori nuk u identifikua."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {error}=await admin.from("profiles").update({is_active}).eq("id",id);
      if(error) return res.status(400).json({error:"Statusi nuk u ndryshua."});
      return res.status(200).json({ok:true});
    }
    if(body.action==="set_report_item_price") {
      const itemId=String(body.item_id||"");
      const price=Number(body.unit_price);
      if(!itemId||!Number.isFinite(price)||price<0||price>1000000) return res.status(400).json({error:"Çmimi duhet të jetë numër i vlefshëm dhe jo negativ."});
      const {data:item,error:itemError}=await admin.from("work_report_items").select("id,report_id,unit_price").eq("id",itemId).maybeSingle();
      if(itemError||!item) return res.status(404).json({error:"Pozicioni i raportit nuk u gjet."});
      if(item.unit_price!==null) return res.status(409).json({error:"Ky pozicion tashmë ka çmim historik. Nuk lejohet mbishkrimi."});
      const {data:updated,error:updateError}=await admin.from("work_report_items").update({unit_price:price}).eq("id",itemId).is("unit_price",null).select("id,unit_price").maybeSingle();
      if(updateError) return res.status(400).json({error:"Çmimi i raportit nuk u ruajt: "+updateError.message});
      if(!updated) return res.status(409).json({error:"Pozicioni u ndryshua njëkohësisht. Rifresko raportin."});
      return res.status(200).json({ok:true,item:updated,scope:"report_item_only"});
    }
    if(body.action==="assign_work_report_project") {
      const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const reportId=String(body.report_id||"");
      const projectId=String(body.project_id||"");
      if(!uuid.test(reportId)||!uuid.test(projectId))
        return res.status(400).json({error:"Zgjedhja e projektit nuk është e vlefshme."});
      const {data:report,error:reportError}=await admin.from("work_reports")
        .select("id,status,project_id,project_subproject_id,description,worker_id")
        .eq("id",reportId).maybeSingle();
      if(reportError||!report)return res.status(404).json({error:"Raporti nuk u gjet."});
      if(report.status!=="pending")return res.status(409).json({error:"Vetëm raportet në pritje mund të korrigjohen."});
      const {data:project,error:projectError}=await admin.from("projects")
        .select("id,status,contract_id").eq("id",projectId).maybeSingle();
      if(projectError||!project||project.status!=="active")return res.status(400).json({error:"Zgjidh një projekt aktiv."});

      const {data:priorIntelligence,error:priorIntelligenceError}=await admin
        .from("evo_work_report_intelligence_items")
        .select("id,reviewed_by,match_status").eq("report_id",reportId);
      if(priorIntelligenceError)return res.status(500).json({error:"Klasifikimi ekzistues i raportit nuk mund të verifikohet."});
      const {data:priorWorkItems,error:priorWorkItemsError}=await admin
        .from("work_report_items").select("id").eq("report_id",reportId);
      if(priorWorkItemsError)return res.status(500).json({error:"Pozicionet ekzistuese të raportit nuk mund të verifikohen."});
      if(report.project_id&&report.project_id!==projectId
        && ((priorIntelligence||[]).some(item=>item.reviewed_by||item.match_status==="resolved")||(priorWorkItems||[]).length)) {
        return res.status(409).json({error:"Raporti ka klasifikime ose pozicione të ruajtura. Ruaji ato dhe verifiko ndryshimin e projektit para ricaktimit."});
      }

      const {data:updated,error:updateError}=await admin.from("work_reports")
        .update({project_id:projectId,project_subproject_id:report.project_id===projectId?report.project_subproject_id:null,
          review_note:"Administratori caktoi projektin. EVO po lidh përshkrimin e lirë me pozicionet dhe çmimet e kontratës."})
        .eq("id",reportId).eq("status","pending").select("id,project_id").maybeSingle();
      if(updateError)return res.status(400).json({error:"Projekti nuk u ruajt: "+updateError.message});
      if(!updated)return res.status(409).json({error:"Raporti ndryshoi njëkohësisht. Rifresko listën."});

      let classification={reclassified:false,reason:"report_has_no_free_text"};
      try {
        if(String(report.description||"").trim()) classification=await reclassifyPendingFreeTextReport(admin,report,{...project,id:projectId});
      } catch(classificationError) {
        console.error("[EVO report contract reclassification]",{code:classificationError?.code,message:classificationError?.message});
        return res.status(500).json({error:"Projekti u ruajt, por lidhja automatike me kontratën dështoi. Rifresko raportin dhe provo përsëri."});
      }
      return res.status(200).json({ok:true,report:updated,contract_linking:classification});
    }
    if(body.action==="review_report") {
      const id=String(body.report_id||""),status=String(body.status||""),note=String(body.note||"").slice(0,2000);
      if(!id||!["approved","rejected"].includes(status)) return res.status(400).json({error:"Të dhënat e miratimit nuk janë të vlefshme."});
      if(status==="rejected"&&!note.trim()) return res.status(400).json({error:"Shkruaj arsyen e refuzimit."});
      const {data:report,error:reportError}=await admin.from("work_reports").select("id,status,project_id,project_subproject_id,calculated_total").eq("id",id).maybeSingle();
      if(reportError||!report) return res.status(404).json({error:"Raporti nuk u gjet."});
      if(report.status!=="pending") return res.status(409).json({error:"Ky raport është shqyrtuar më parë."});
      if(status==="approved"&&!report.project_id)return res.status(409).json({error:"Cakto projektin para miratimit të raportit."});
      if(status==="approved"){
        const [{data:subprojects,error:subError},{data:unresolved,error:unresolvedError},{data:workItems,error:workItemsError},{data:intelligenceWork,error:intelligenceWorkError}]=await Promise.all([
          admin.from("evo_project_subprojects").select("id").eq("project_id",report.project_id).eq("is_active",true),
          admin.from("evo_work_report_intelligence_items").select("id").eq("report_id",id).eq("match_status","needs_review"),
          admin.from("work_report_items").select("id,position_id,quantity,unit,contract_item_id,unit_price").eq("report_id",id),
          admin.from("evo_work_report_intelligence_items").select("id,item_type,match_status,matched_position_id,contract_item_id,quantity,unit,unit_price_snapshot,line_total").eq("report_id",id).eq("item_type","work")
        ]);
        if(subError||unresolvedError||workItemsError||intelligenceWorkError)return res.status(500).json({error:"Verifikimi i lokacionit dhe pozicioneve dështoi."});
        if((subprojects||[]).length&&!report.project_subproject_id)return res.status(409).json({error:"Cakto lokacionin/nënprojektin para miratimit."});
        if((unresolved||[]).length)return res.status(409).json({error:"Ka pozicione që kërkojnë klasifikim para miratimit."});
        const invalidWorkItems=(workItems||[]).filter(item=>!item.position_id||!Number.isFinite(Number(item.quantity))||Number(item.quantity)<=0||!String(item.unit||"").trim()||!item.contract_item_id||item.unit_price===null||item.unit_price===undefined||!Number.isFinite(Number(item.unit_price))||Number(item.unit_price)<0);
        if(invalidWorkItems.length)return res.status(409).json({error:"Raporti ka pozicione pune pa lidhje të verifikuar me kontratën ose pa çmim. Nuk mund të aprovohet financiarisht."});
        const invalidIntelligenceWork=(intelligenceWork||[]).filter(item=>!["matched","resolved"].includes(item.match_status)||!item.matched_position_id||!item.contract_item_id||!Number.isFinite(Number(item.quantity))||Number(item.quantity)<=0||!String(item.unit||"").trim()||item.unit_price_snapshot===null||item.unit_price_snapshot===undefined||item.line_total===null||item.line_total===undefined||!Number.isFinite(Number(item.unit_price_snapshot))||!Number.isFinite(Number(item.line_total))||Math.abs(Number(item.quantity)*Number(item.unit_price_snapshot)-Number(item.line_total))>0.01);
        const workByPosition=new Map();
        for(const item of workItems||[]){
          const key=String(item.position_id||"");
          const existing=workByPosition.get(key);
          if(existing){
            existing.quantity+=Number(item.quantity||0);
            if(existing.contract_item_id!==item.contract_item_id||Math.abs(existing.unit_price-Number(item.unit_price))>0.0001)existing.invalid=true;
          }else workByPosition.set(key,{quantity:Number(item.quantity||0),unit:normalizeUnit(item.unit),contract_item_id:item.contract_item_id,unit_price:Number(item.unit_price),invalid:!key});
        }
        const intelligenceByPosition=new Map();
        for(const item of intelligenceWork||[]){
          const key=String(item.matched_position_id||"");
          const existing=intelligenceByPosition.get(key);
          if(existing){
            existing.quantity+=Number(item.quantity||0);
            if(existing.contract_item_id!==item.contract_item_id||Math.abs(existing.unit_price-Number(item.unit_price_snapshot))>0.0001)existing.invalid=true;
          }else intelligenceByPosition.set(key,{quantity:Number(item.quantity||0),unit:normalizeUnit(item.unit),contract_item_id:item.contract_item_id,unit_price:Number(item.unit_price_snapshot),invalid:!key});
        }
        let intelligenceWorkMismatch=false;
        if((intelligenceWork||[]).length){
          if(workByPosition.size!==intelligenceByPosition.size)intelligenceWorkMismatch=true;
          for(const [key,line] of intelligenceByPosition){
            const stored=workByPosition.get(key);
            if(!stored||stored.invalid||line.invalid||stored.contract_item_id!==line.contract_item_id
              ||Math.abs(stored.quantity-line.quantity)>0.0001
              ||Math.abs(stored.unit_price-line.unit_price)>0.0001
              ||stored.unit!==line.unit)intelligenceWorkMismatch=true;
          }
        }
        if(invalidIntelligenceWork.length)return res.status(409).json({error:"Analiza EVO ka pozicione pune pa snapshot kontraktual të plotë. Korrigjo lidhjen para miratimit."});
        const workItemsTotal=(workItems||[]).reduce((sum,item)=>sum+Number(item.quantity||0)*Number(item.unit_price),0);
        const intelligenceTotal=(intelligenceWork||[]).reduce((sum,item)=>sum+Number(item.line_total),0);
        if((workItems||[]).length&&report.calculated_total===null)return res.status(409).json({error:"Totali financiar i raportit mungon. Raporti nuk mund të aprovohet."});
        if(report.calculated_total!==null&&Math.abs(workItemsTotal-Number(report.calculated_total))>0.01)return res.status(409).json({error:"Totali i raportit nuk përputhet me pozicionet dhe snapshot-et e çmimeve. Kërkohet auditim."});
        if((intelligenceWork||[]).length&&report.calculated_total!==null&&Math.abs(intelligenceTotal-Number(report.calculated_total))>0.01)return res.status(409).json({error:"Totali i analizës EVO nuk përputhet me totalin e raportit. Kërkohet auditim."});
        if(intelligenceWorkMismatch)return res.status(409).json({error:"Pozicionet e analizës EVO nuk përputhen një për një me pozicionet e faturueshme të raportit. Kërkohet auditim para miratimit."});
      }
      const {data:updated,error}=await admin.from("work_reports")
        .update({status,review_note:note,reviewed_by:userData.user.id,reviewed_at:new Date().toISOString()})
        .eq("id",id).eq("status","pending").select("id").maybeSingle();
      if(error) return res.status(400).json({error:"Miratimi i raportit dështoi: "+error.message});
      if(!updated) return res.status(409).json({error:"Raporti është shqyrtuar nga një administrator tjetër. Rifresko listën."});
      return res.status(200).json({ok:true});
    }
    if(body.action==="resolve_work_report_intelligence_item") {
      const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const itemId=String(body.item_id||"");
      const positionId=String(body.position_id||"");
      const asMaterial=body.as_material===true;
      if(!uuid.test(itemId)) return res.status(400).json({error:"Rreshti i raportit nuk u identifikua."});
      if(!asMaterial&&!uuid.test(positionId)) return res.status(400).json({error:"Zgjidh pozicionin e kontratës ose konfirmo se është material."});
      const {data,error}=await admin.rpc("evo_resolve_work_report_intelligence_item",{
        p_item_id:itemId,
        p_position_id:asMaterial?null:positionId,
        p_as_material:asMaterial,
        p_admin_id:userData.user.id
      });
      if(error) {
        console.warn("[EVO report intelligence resolution]",{code:error.code,message:error.message});
        return res.status(409).json({error:error.message||"Rreshti nuk u klasifikua. Kontrollo kontratën dhe njësinë."});
      }
      return res.status(200).json(data||{ok:true});
    }
    if(body.action==="delete_worker") {
      // Preserve worker identity and all linked operational history.
      // "Delete" is intentionally implemented as deactivation (soft delete).
      const id=String(body.user_id||"");
      if(!id) return res.status(400).json({error:"Punëtori nuk u identifikua."});
      const {data:target,error:targetError}=await admin.from("profiles")
        .select("id,role,is_active,full_name").eq("id",id).maybeSingle();
      if(targetError) return res.status(500).json({error:"Profili nuk u verifikua."});
      if(!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      if(target.is_active===false) return res.status(200).json({ok:true,already_deactivated:true,deactivated_user_id:id});
      const {data:updated,error:updateError}=await admin.from("profiles")
        .update({is_active:false}).eq("id",id).eq("role","worker").eq("is_active",true)
        .select("id").maybeSingle();
      if(updateError) return res.status(500).json({error:"Llogaria nuk u çaktivizua: "+updateError.message});
      if(!updated) return res.status(409).json({error:"Statusi i llogarisë ndryshoi njëkohësisht. Rifresko listën."});
      return res.status(200).json({ok:true,deactivated_user_id:id,history_preserved:true});
    }
    if(body.action==="reset") {
      const id=String(body.user_id||""),password=String(body.password||"");
      if(!id||password.length<8) return res.status(400).json({error:"Fjalëkalimi duhet të ketë së paku 8 karaktere."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {error}=await admin.auth.admin.updateUserById(id,{password});
      if(error) return res.status(400).json({error:error.message});
      return res.status(200).json({ok:true});
    }
    return res.status(400).json({error:"Veprim i panjohur."});
  } catch(e) { console.error("[EVO workers/manage]",{message:e?.message||String(e),name:e?.name||"Error"}); return res.status(500).json({error:"Gabim i brendshëm gjatë kërkesës. Provo përsëri."}); }
};