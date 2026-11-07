const { createClient } = require("@supabase/supabase-js");
const { createHash, timingSafeEqual } = require("crypto");

const TIME_ZONE = "Europe/Belgrade";
const START_MINUTES = 8 * 60;
const END_MINUTES = 17 * 60;
const MIN_INTERVAL_MS = 2 * 60 * 60 * 1000;

function localMinutes(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  return Number(parts.find(p => p.type === "hour")?.value) * 60 +
    Number(parts.find(p => p.type === "minute")?.value);
}

function applyMobileCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  res.setHeader("Access-Control-Max-Age", "86400");
}

module.exports = async function handler(req, res) {
  applyMobileCors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return res.status(503).json({ error: "GPS server is not configured." });

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(401).json({ error: "GPS credential is invalid." });

  try {
    const admin = createClient(url, secret, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const { data: consent, error: consentError } = await admin
      .from("evo_worker_location_consents")
      .select("worker_id,consent_granted,gps_token_hash")
      .eq("gps_token_hash", tokenHash).eq("consent_granted", true).maybeSingle();
    if (consentError || !consent || !consent.gps_token_hash) {
      return res.status(401).json({ error: "GPS permission is not active." });
    }
    const stored = Buffer.from(consent.gps_token_hash, "hex");
    const supplied = Buffer.from(tokenHash, "hex");
    if (stored.length !== supplied.length || !timingSafeEqual(stored, supplied)) {
      return res.status(401).json({ error: "GPS credential is invalid." });
    }

    const now = new Date();
    const minutes = localMinutes(now);
    if (minutes < START_MINUTES || minutes >= END_MINUTES) {
      return res.status(403).json({ error: "GPS uploads are accepted only from 08:00 to 17:00." });
    }

    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    const accuracy = req.body?.accuracy == null ? null : Number(req.body.accuracy);
    const timestamp = Number(req.body?.time);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
        (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 10000))) {
      return res.status(400).json({ error: "GPS coordinates are invalid." });
    }
    const recorded = Number.isFinite(timestamp) ? new Date(timestamp) : now;
    if (Number.isNaN(recorded.getTime()) || Math.abs(now.getTime() - recorded.getTime()) > 10 * 60 * 1000) {
      return res.status(400).json({ error: "GPS timestamp is invalid or stale." });
    }

    const { data: latest, error: latestError } = await admin
      .from("evo_worker_locations").select("recorded_at")
      .eq("worker_id", consent.worker_id)
      .order("recorded_at", { ascending: false }).limit(1);
    if (latestError) return res.status(500).json({ error: "Could not verify GPS interval." });
    if (latest?.length && now.getTime() - new Date(latest[0].recorded_at).getTime() < MIN_INTERVAL_MS) {
      return res.status(429).json({ error: "The two-hour GPS interval has not elapsed." });
    }

    const { error: insertError } = await admin.from("evo_worker_locations").insert({
      worker_id: consent.worker_id,
      latitude, longitude, accuracy_m: accuracy,
      recorded_at: recorded.toISOString(),
      source: "native"
    });
    if (insertError) return res.status(500).json({ error: "Could not save GPS location." });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("[EVO native GPS]", error);
    return res.status(500).json({ error: "Native GPS upload failed." });
  }
};
