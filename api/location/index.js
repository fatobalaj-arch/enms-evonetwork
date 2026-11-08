const { createClient } = require("@supabase/supabase-js");
const { randomBytes, createHash } = require("crypto");

const TIME_ZONE = "Europe/Belgrade";
const START_MINUTES = 8 * 60;
const END_MINUTES = 17 * 60;

function localMinutes(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const hour = Number(parts.find(p => p.type === "hour")?.value);
  const minute = Number(parts.find(p => p.type === "minute")?.value);
  return hour * 60 + minute;
}

function validDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function applyMobileCors(req, res) {
  const allowedOrigins = new Set([
    "https://localhost",
    "capacitor://localhost",
    "http://localhost",
    "http://localhost:5173"
  ]);
  const origin = req.headers.origin;
  const isEvoVercelOrigin = typeof origin === "string" &&
    /^https:\/\/(?:[a-z0-9-]+-)?evonetwork\.vercel\.app$/i.test(origin);
  res.setHeader("Vary", "Origin");
  if (origin && !allowedOrigins.has(origin) && !isEvoVercelOrigin) {
    return false;
  }
  if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  res.setHeader("Access-Control-Max-Age", "86400");
  return true;
}

module.exports = async function handler(req, res) {
  if (!applyMobileCors(req, res)) return res.status(403).json({ error: "Origin not allowed." });
  if (req.method === "OPTIONS") return res.status(204).end();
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
    return res.status(503).json({ error: "Konfigurimi server-side i Supabase nuk është i plotë." });
  }

  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: "Duhet të jeni të kyçur." });

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id,role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.is_active === false || !["admin", "worker"].includes(profile.role)) {
      return res.status(403).json({ error: "Llogaria nuk është aktive ose nuk ka leje." });
    }

    const body = req.body || {};
    const action = String(body.action || "");

    if (action === "status") {
      if (profile.role !== "worker") return res.status(403).json({ error: "Ky veprim është vetëm për punëtorin." });
      const { data, error } = await admin.from("evo_worker_location_consents").select("consent_granted,consent_granted_at,consent_revoked_at,schedule_start,schedule_end,timezone").eq("worker_id", profile.id).maybeSingle();
      if (error) return res.status(500).json({ error: "Statusi i GPS-it nuk u lexua." });
      return res.status(200).json({ consent: data || { consent_granted: false } });
    }

    if (action === "consent") {
      if (profile.role !== "worker") return res.status(403).json({ error: "Pëlqimi regjistrohet nga llogaria e punëtorit." });
      if (body.granted !== true && body.granted !== false) return res.status(400).json({ error: "Zgjedhja e pëlqimit mungon." });
      const now = new Date().toISOString();
      const nativeToken = body.granted ? randomBytes(32).toString("hex") : null;
      const tokenHash = nativeToken ? createHash("sha256").update(nativeToken).digest("hex") : null;
      const { error } = await admin.from("evo_worker_location_consents").upsert({
        worker_id: profile.id,
        consent_granted: body.granted,
        consent_granted_at: body.granted ? now : undefined,
        consent_revoked_at: body.granted ? null : now,
        gps_token_hash: tokenHash,
        schedule_start: "08:00",
        schedule_end: "17:00",
        timezone: TIME_ZONE,
        updated_at: now
      }, { onConflict: "worker_id" });
      if (error) return res.status(500).json({ error: "Pëlqimi nuk u ruajt: " + error.message });
      return res.status(200).json({ ok: true, consent_granted: body.granted, native_token: nativeToken });
    }

    if (action === "record") {
      if (profile.role !== "worker") return res.status(403).json({ error: "Vetëm punëtori mund të dërgojë lokacionin e vet." });
      const { data: consent, error: consentError } = await admin
        .from("evo_worker_location_consents").select("consent_granted")
        .eq("worker_id", profile.id).maybeSingle();
      if (consentError) return res.status(500).json({ error: "Statusi i pëlqimit nuk u lexua." });
      if (!consent?.consent_granted) return res.status(403).json({ error: "GPS nuk është aktivizuar me pëlqimin tënd." });
      const now = new Date();
      const minutes = localMinutes(now);
      if (minutes < START_MINUTES || minutes >= END_MINUTES) {
        return res.status(403).json({ error: "Regjistrimi i lokacionit lejohet vetëm nga ora 08:00 deri në 17:00." });
      }
      const { data: latestRows, error: latestError } = await admin
        .from("evo_worker_locations").select("recorded_at")
        .eq("worker_id", profile.id).order("recorded_at", { ascending: false }).limit(1);
      if (latestError) return res.status(500).json({ error: "Intervali i GPS-it nuk u verifikua." });
      if (latestRows?.length) {
        const elapsed = now.getTime() - new Date(latestRows[0].recorded_at).getTime();
        const minimumInterval = 2 * 60 * 60 * 1000;
        if (elapsed < minimumInterval) {
          const remainingMinutes = Math.ceil((minimumInterval - elapsed) / 60000);
          return res.status(429).json({ error: "Lokacioni dërgohet çdo 2 orë. Provo përsëri pas rreth " + remainingMinutes + " minutash." });
        }
      }
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      const accuracy = body.accuracy_m == null ? null : Number(body.accuracy_m);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
          (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 10000))) {
        return res.status(400).json({ error: "Koordinatat ose saktësia nuk janë të vlefshme." });
      }
      const recordedAt = validDate(body.recorded_at) || now.toISOString();
      if (Math.abs(now.getTime() - new Date(recordedAt).getTime()) > 10 * 60 * 1000) {
        return res.status(400).json({ error: "Koha e lokacionit është jashtë intervalit të lejuar." });
      }
      const source = ["android", "ios", "mobile"].includes(body.source) ? body.source : "mobile";
      const { error } = await admin.from("evo_worker_locations").insert({
        worker_id: profile.id, latitude, longitude, accuracy_m: accuracy,
        recorded_at: recordedAt, source
      });
      if (error) return res.status(500).json({ error: "Lokacioni nuk u ruajt: " + error.message });
      return res.status(200).json({ ok: true });
    }

    if (action === "diagnostics") {
      if (profile.role !== "admin") return res.status(403).json({ error: "Diagnostika është vetëm për administratorin." });
      const workerId = String(body.worker_id || "");
      if (!workerId) return res.status(400).json({ error: "Zgjidh një punëtor për diagnostikim." });
      const [{ data: worker, error: workerError }, { data: consent, error: consentError }, { data: latest, error: latestError }] = await Promise.all([
        admin.from("profiles").select("id,full_name,is_active,role").eq("id", workerId).maybeSingle(),
        admin.from("evo_worker_location_consents").select("consent_granted,consent_granted_at,consent_revoked_at,schedule_start,schedule_end,timezone,updated_at").eq("worker_id", workerId).maybeSingle(),
        admin.from("evo_worker_locations").select("id,latitude,longitude,accuracy_m,recorded_at,received_at,source").eq("worker_id", workerId).order("recorded_at", { ascending: false }).limit(1).maybeSingle()
      ]);
      if (workerError || consentError || latestError) return res.status(500).json({
        error: "Diagnostika nuk u lexua.",
        details: [workerError, consentError, latestError].filter(Boolean).map(e => e.message)
      });
      return res.status(200).json({ worker, consent: consent || null, latest: latest || null,
        diagnosis: !worker ? "Punëtori nuk u gjet." :
          worker.is_active === false ? "Llogaria e punëtorit është joaktive." :
          !consent ? "Nuk ekziston regjistrim i pëlqimit GPS." :
          !consent.consent_granted ? "Punëtori nuk e ka pëlqimin GPS aktiv." :
          !latest ? "Pëlqimi është aktiv, por nuk ka asnjë lokacion të ruajtur." :
          "Lokacioni i fundit është ruajtur me sukses." });
    }

    if (action === "history" || action === "latest") {
      if (profile.role !== "admin") return res.status(403).json({ error: "Historiku i GPS-it është vetëm për administratorin." });
      const workerId = String(body.worker_id || "");
      const limit = Math.min(Math.max(Number(body.limit) || 500, 1), 2000);
      let query = admin.from("evo_worker_locations")
        .select("id,worker_id,latitude,longitude,accuracy_m,recorded_at,received_at,source")
        .order("recorded_at", { ascending: action !== "latest" })
        .limit(action === "latest" ? 1 : limit);
      if (workerId) query = query.eq("worker_id", workerId);
      const from = validDate(body.from);
      const to = validDate(body.to);
      if (from) query = query.gte("recorded_at", from);
      if (to) query = query.lte("recorded_at", to);
      const { data, error } = await query;
      if (error) return res.status(500).json({ error: "Historiku nuk u lexua: " + error.message });
      return res.status(200).json({ locations: data || [] });
    }

    return res.status(400).json({ error: "Veprimi GPS nuk njihet." });
  } catch (error) {
    console.error("[EVO GPS]", error);
    return res.status(500).json({ error: "Gabim i brendshëm në shërbimin GPS." });
  }
};
