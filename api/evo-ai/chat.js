const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }

  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!url || !anon || !service) return res.status(503).json({ error: "Shërbimi EVO AI nuk është konfiguruar plotësisht në server." });

  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: "Duhet të jeni të kyçur." });
    const auth = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } }, auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    if (authError || !authData.user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const [{ data: profile, error: profileError }, { data: consent, error: consentError }] = await Promise.all([
      admin.from("profiles").select("id,full_name,role,is_active").eq("id", authData.user.id).maybeSingle(),
      admin.from("evo_worker_location_consents").select("consent_granted,consent_revoked_at").eq("worker_id", authData.user.id).maybeSingle()
    ]);
    if (profileError || !profile || profile.role !== "admin" || profile.is_active === false) return res.status(403).json({ error: "EVO AI është i disponueshëm vetëm për administratorin aktiv." });
    if (consentError || !consent?.consent_granted || consent.consent_revoked_at) return res.status(403).json({ error: "Duhet të jetë aktiv pëlqimi GPS për të përdorur EVO." });

    const question = String(req.body?.message || "").trim().slice(0, 5000);
    if (!question) return res.status(400).json({ error: "Shkruaj një pyetje." });
    if (!openaiKey) return res.status(503).json({ error: "Moduli EVO AI është gati, por mungon OPENAI_API_KEY në Vercel. Shto çelësin privat në Environment Variables dhe ridisloko Preview." });

    const [projects, workers, reports, items, positions, teams] = await Promise.all([
      admin.from("projects").select("id,name,status,location").limit(100),
      admin.from("profiles").select("id,full_name,is_active").eq("role", "worker").limit(100),
      admin.from("work_reports").select("id,worker_id,project_id,team_id,report_date,status,description,created_at").order("report_date", { ascending: false }).limit(250),
      admin.from("work_report_items").select("report_id,position_id,quantity,unit,unit_price").limit(1500),
      admin.from("work_positions").select("id,name,code,category,unit,description,is_active").limit(1000),
      admin.from("teams").select("id,name").limit(100)
    ]);
    const failed = [projects, workers, reports, items, positions, teams].find(x => x.error);
    if (failed) return res.status(503).json({ error: "Nuk u lexuan të gjitha të dhënat e EVO-s. Kontrollo lidhjen me databazën." });

    const normalizeSearch = value => String(value || "").toLocaleLowerCase("sq")
      .normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
    const queryTerms = normalizeSearch(question).split(/\\s+/).filter(term => term.length > 1);
    const positionSynonyms = {
      splice: ["spajsim", "splicing", "bashkim", "fuzion"],
      spajsim: ["splice", "splicing", "bashkim", "fuzion"],
      kabllo: ["kabel", "cable", "adss", "flat", "flet"],
      montim: ["instalim", "vendosje"],
      instalim: ["montim", "vendosje"],
      fdb: ["kasete", "kuti", "ftb", "odb"],
      kasete: ["fdb", "ftb", "odb", "kuti"],
      shtrirje: ["terheqje", "vendosje", "kabllo"],
      terheqje: ["shtrirje", "kabllo"]
    };
    const expandedTerms = new Set(queryTerms);
    queryTerms.forEach(term => (positionSynonyms[term] || []).forEach(syn => expandedTerms.add(syn)));
    const activePositions = (positions.data || []).filter(position => position.is_active !== false);
    const positionMatches = activePositions.map(position => {
      const haystack = normalizeSearch([position.name, position.code, position.category, position.unit, position.description].join(" "));
      let score = 0;
      expandedTerms.forEach(term => {
        if (haystack.split(" ").includes(term)) score += 4;
        else if (haystack.includes(term)) score += 2;
      });
      const normalizedName = normalizeSearch(position.name);
      const normalizedQuestion = normalizeSearch(question);
      if (normalizedName && normalizedQuestion.includes(normalizedName)) score += 12;
      return { position, score };
    }).filter(item => item.score > 0)
      .sort((a,b) => b.score-a.score || String(a.position.name).localeCompare(String(b.position.name), "sq"))
      .slice(0, 12)
      .map(item => ({ id:item.position.id, name:item.position.name, code:item.position.code, category:item.position.category, unit:item.position.unit, score:item.score }));
    const isPositionSearch = /pozicion|katalog|kerko|gjej|spaj|splice|fdb|ftb|odb|adss|kabll|fiber|fibr|shtrir|montim|instalim/i.test(question);
    const context = {
      generated_at: new Date().toISOString(),
      rules: "Të dhënat janë lexuar vetëm për analizë. Mos shpik shifra, çmime, kode, njësi apo realizime. Nëse mungojnë të dhëna, thuaje qartë. Mos ekzekuto ndryshime, SQL, fshirje apo veprime; jep vetëm analizë dhe propozime. Për kërkesat për pozicione përdor vetëm katalogun work_positions dhe listën position_search_matches; mos propozo emra, kode ose njësi që nuk figurojnë aty. Nëse nuk ka përputhje, thuaj se nuk u gjet në katalog dhe kërko një term tjetër.",
      projects: projects.data || [],
      workers: workers.data || [],
      teams: teams.data || [],
      reports: reports.data || [],
      positions: activePositions,\n      position_search_query: isPositionSearch ? question : null,\n      position_search_matches: isPositionSearch ? positionMatches : [],
      report_items: items.data || []
    };
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10).map(m => ({
      role: m?.role === "assistant" ? "assistant" : "user",
      content: String(m?.content || "").slice(0, 4000)
    })) : [];

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": "Bearer " + openaiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        instructions: "Ti je EVO AI, asistenti privat i administratorit të EvoNetwork. Përgjigju në shqip, qartë dhe praktikisht. Përdor vetëm kontekstin e dhënë për shifrat reale. Dallo faktet nga sugjerimet. Kur kërkohet gjetja e një pozicioni, kontrollo fillimisht position_search_matches dhe kthe rezultatet me emër, kod dhe njësi saktësisht si në katalog; mos shpik asnjë pozicion. Nëse ka disa rezultate, renditi sipas përputhjes dhe shpjego dallimet. Nëse nuk ka rezultate, thuaj qartë se nuk u gjet në katalog dhe kërko fjalë kyçe tjetër. Mos pretendo se ke ndryshuar aplikacionin ose databazën. Nuk ke leje të ekzekutosh ndryshime; për çdo përmirësim përshkruaj planin dhe kërko miratim të qartë para zbatimit. Respekto privatësinë dhe mos zbulo të dhëna jashtë kërkesës së administratorit.",
        input: [
          { role: "developer", content: "Konteksti aktual i EvoNetwork (JSON):\n" + JSON.stringify(context).slice(0, 90000) },
          ...history,
          { role: "user", content: question }
        ],
        max_output_tokens: 1200
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("[EVO AI provider]", response.status, result?.error?.code || result?.error?.type || "provider_error");
      return res.status(502).json({ error: "EVO AI nuk mori përgjigje nga shërbimi inteligjent. Provo përsëri." });
    }
    const answer = (result.output || []).flatMap(item => item.content || []).filter(item => item.type === "output_text").map(item => item.text).join("\n").trim();
    if (!answer) return res.status(502).json({ error: "Përgjigjja e EVO AI ishte bosh. Provo përsëri." });
    return res.status(200).json({ answer, model: "gpt-4.1-mini", context: { reports: reports.data?.length || 0, workers: workers.data?.length || 0, projects: projects.data?.length || 0, positions: activePositions.length, position_matches: isPositionSearch ? positionMatches.length : 0 } });
  } catch (error) {
    console.error("[EVO AI]", error?.message || "unknown_error");
    return res.status(500).json({ error: "Gabim i brendshëm në EVO AI. Të dhënat nuk u ndryshuan." });
  }
};
