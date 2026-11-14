const { createClient } = require("@supabase/supabase-js");
module.exports = async function (req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Vary", "Authorization");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon, GOOGLE_MAPS_API_KEY: apiKey } = process.env;
  if (!url || !anon) return res.status(503).json({ error: "Autentifikimi i EvoNetwork nuk është konfiguruar." });
  const bearer = String(req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
  if (!bearer) return res.status(401).json({ error: "Duhet të kyçeni në EvoNetwork." });
  try {
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error } = await auth.auth.getUser(bearer);
    if (error || !user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });
    if (!apiKey) return res.status(200).json({ configured: false });
    return res.status(200).json({ configured: true, apiKey });
  } catch (_) {
    return res.status(503).json({ error: "Nuk u verifikua konfigurimi i Google Maps." });
  }
};