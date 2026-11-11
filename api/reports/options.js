const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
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
      admin.from("work_positions").select("id,name,code,unit,is_active").eq("is_active", true).order("name", { ascending: true })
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
};