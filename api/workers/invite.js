const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const publishableKey = process.env.VITE_SUPABASE_ANON_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !publishableKey || !secretKey) {
    return res.status(503).json({
      error: "Konfigurimi i Supabase në Vercel nuk është i plotë."
    });
  }

  const authHeader = req.headers.authorization || "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  if (!accessToken) {
    return res.status(401).json({ error: "Duhet të jeni të kyçur." });
  }

  const body = req.body || {};
  const email = String(body.email || "").trim().toLowerCase();
  const fullName = String(body.full_name || "").trim();
  const phone = String(body.phone || "").trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName) {
    return res.status(400).json({
      error: "Emri dhe emaili i vlefshëm janë të detyrueshëm."
    });
  }

  try {
    const userClient = createClient(supabaseUrl, publishableKey, {
      global: {
        headers: { Authorization: "Bearer " + accessToken }
      },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      }
    });

    const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
    if (userError || !userData.user) {
      return res.status(401).json({ error: "Sesioni nuk është i vlefshëm. Hyni përsëri." });
    }

    const { data: profile, error: profileError } = await userClient
      .from("profiles")
      .select("role,is_active")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      return res.status(403).json({ error: "Profili i administratorit nuk u verifikua." });
    }

    if (profile.role !== "admin" || profile.is_active === false) {
      return res.status(403).json({ error: "Vetëm administratori aktiv mund të dërgojë ftesa." });
    }

    const { requireGpsConsent } = require("../_gps");
    const gps = await requireGpsConsent({ url: supabaseUrl, serviceKey: secretKey, userId: userData.user.id });
    if (!gps.ok) return res.status(gps.status).json({ error: gps.error });

    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      }
    });

    const { count: workerCount, error: countError } = await adminClient
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "worker");

    if (countError) {
      return res.status(500).json({ error: "Nuk mund të verifikohet kufiri i llogarive të punëtorëve." });
    }

    if ((workerCount || 0) >= 20) {
      return res.status(409).json({ error: "Është arritur kufiri fillestar prej 20 llogarive të punëtorëve." });
    }

    const { data: invitedUser, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName, phone }
      });

    if (inviteError) {
      const status = /already|exists|registered/i.test(inviteError.message) ? 409 : 400;
      return res.status(status).json({ error: inviteError.message });
    }

    return res.status(200).json({
      ok: true,
      user_id: invitedUser.user?.id || null,
      email: invitedUser.user?.email || email
    });
  } catch (error) {
    return res.status(500).json({
      error: "Gabim i brendshëm gjatë dërgimit të ftesës."
    });
  }
};
