const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed", endpoint: "workers-list-v1" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    console.error("[workers-list] missing env", { url: !!url, anonKey: !!anonKey, serviceKey: !!serviceKey });
    return res.status(503).json({ error: "Konfigurimi i Supabase mungon.", endpoint: "workers-list-v1" });
  }

  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: "Duhet të jeni të kyçur.", endpoint: "workers-list-v1" });

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) {
      return res.status(401).json({ error: "Sesioni nuk është i vlefshëm.", endpoint: "workers-list-v1" });
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: adminProfile, error: adminProfileError } = await admin
      .from("profiles").select("id,role,is_active").eq("id", authData.user.id).maybeSingle();
    if (adminProfileError || !adminProfile || adminProfile.role !== "admin" || adminProfile.is_active === false) {
      console.error("[workers-list] admin authorization failed", {
        code: adminProfileError?.code, message: adminProfileError?.message,
        hasProfile: !!adminProfile, role: adminProfile?.role
      });
      return res.status(403).json({ error: "Autorizimi i administratorit dështoi.", endpoint: "workers-list-v1" });
    }

    const { requireGpsConsent } = require("../_gps");
    const gps = await requireGpsConsent({ url, serviceKey, userId: authData.user.id });
    if (!gps.ok) return res.status(gps.status).json({ error: gps.error });

    const { data: profiles, error } = await admin
      .from("profiles")
      .select("id,email,full_name,role,is_active,created_at")
      .order("full_name", { ascending: true });
    if (error) {
      console.error("[workers-list] profiles query failed", {
        code: error.code, message: error.message, details: error.details, hint: error.hint
      });
      return res.status(500).json({
        error: "Leximi i profileve dështoi: " + error.message,
        diagnostic_code: error.code || "UNKNOWN",
        endpoint: "workers-list-v1"
      });
    }

    const allProfiles = profiles || [];
    const workers = allProfiles
      .filter(p => p.id !== authData.user.id && String(p.role || "").trim().toLowerCase() === "worker")
      .map(p => ({ ...p, role: "worker" }));
    const roleCounts = allProfiles.reduce((acc, p) => {
      const role = String(p.role || "").trim().toLowerCase() || "(bosh)";
      acc[role] = (acc[role] || 0) + 1;
      return acc;
    }, {});

    console.log("[workers-list] success", {
      userId: authData.user.id,
      profileCount: allProfiles.length,
      workerCount: workers.length,
      roleCounts
    });
    return res.status(200).json({
      endpoint: "workers-list-v1",
      workers,
      worker_count: workers.length,
      profile_count: allProfiles.length,
      role_counts: roleCounts
    });
  } catch (error) {
    console.error("[workers-list] unhandled error", error);
    return res.status(500).json({
      error: "Gabim i brendshëm gjatë leximit të punëtorëve.",
      endpoint: "workers-list-v1"
    });
  }
};
