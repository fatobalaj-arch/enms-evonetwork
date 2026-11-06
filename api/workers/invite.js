module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const supabaseUrl = process.env.VITE_SUPABASE_URL || "https://nuuwdhqifawprtdcghkz.supabase.co";
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_-pYlC7eWmxmMNS1EBWa5DQ_2lWqHt8O";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authHeader = req.headers.authorization || "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!accessToken) return res.status(401).json({ error: "Duhet të jeni të kyçur." });
  if (!serviceKey) return res.status(503).json({ error: "Mungon SUPABASE_SERVICE_ROLE_KEY në Vercel Environment Variables." });

  const email = String(req.body && req.body.email || "").trim().toLowerCase();
  const fullName = String(req.body && req.body.full_name || "").trim();
  const phone = String(req.body && req.body.phone || "").trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName) {
    return res.status(400).json({ error: "Emri dhe emaili i vlefshëm janë të detyrueshëm." });
  }

  try {
    const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: anonKey, Authorization: "Bearer " + accessToken }
    });
    if (!userResponse.ok) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });
    const user = await userResponse.json();

    const profileResponse = await fetch(
      supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=role&limit=1",
      { headers: { apikey: anonKey, Authorization: "Bearer " + accessToken } }
    );
    if (!profileResponse.ok) return res.status(403).json({ error: "Nuk mund të verifikohet roli i administratorit." });
    const profiles = await profileResponse.json();
    if (!profiles[0] || profiles[0].role !== "admin") return res.status(403).json({ error: "Vetëm administratori mund të dërgojë ftesa." });

    const inviteResponse = await fetch(supabaseUrl + "/auth/v1/invite", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey
      },
      body: JSON.stringify({ email, data: { full_name: fullName, phone } })
    });
    const inviteResult = await inviteResponse.json().catch(() => ({}));
    if (!inviteResponse.ok) return res.status(inviteResponse.status).json({ error: inviteResult.msg || inviteResult.message || inviteResult.error_description || "Ftesa nuk u dërgua." });
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: "Gabim i brendshëm gjatë dërgimit të ftesës." });
  }
};
