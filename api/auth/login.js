const { createClient } = require("@supabase/supabase-js");

const LOGIN_TIMEOUT_MS = 9000;

function timedFetch(input, init = {}) {
  const timeoutSignal = AbortSignal.timeout(LOGIN_TIMEOUT_MS);
  const signal = init.signal
    ? AbortSignal.any([init.signal, timeoutSignal])
    : timeoutSignal;
  return fetch(input, { ...init, signal });
}

function reply(res, status, payload) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(status).json(payload);
}

module.exports = async function loginHandler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: "Method not allowed." });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey) {
    return reply(res, 503, { error: "Konfigurimi i Supabase në Vercel nuk është i plotë.", code: "LOGIN_CONFIG" });
  }
  try {
    const hostname = new URL(url).hostname;
    if (anonKey === "PREVIEW_DISABLED_NO_DATABASE" || hostname.endsWith(".invalid")) {
      return reply(res, 503, { error: "Ky version Preview nuk ka qasje në databazën reale. Përdor EVO Production.", code: "PREVIEW_DATABASE_DISABLED" });
    }
  } catch (_) {
    return reply(res, 503, { error: "Adresa e Supabase nuk është e vlefshme.", code: "LOGIN_CONFIG" });
  }

  const identity = String(req.body?.identity || "").trim().replace(/\s+/g, " ");
  const password = String(req.body?.password || "");
  if (!identity || !password) {
    return reply(res, 400, { error: "Plotëso emrin/emailin dhe fjalëkalimin." });
  }

  const startedAt = Date.now();
  let email = identity.toLowerCase();

  try {
    if (!identity.includes("@")) {
      if (!serviceKey) {
        return reply(res, 503, { error: "Hyrja me emër nuk është konfiguruar në server.", code: "LOGIN_NAME_CONFIG" });
      }
      const admin = createClient(url, serviceKey, {
        global: { fetch: timedFetch },
        auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
      });
      const { data, error } = await admin.from("profiles")
        .select("email,is_active,role")
        .ilike("full_name", identity)
        .in("role", ["admin", "worker"])
        .limit(2);

      if (error) {
        console.error("[EVO dedicated login profile lookup]", {
          code: error.code || null,
          message: error.message || "Unknown lookup error",
          elapsedMs: Date.now() - startedAt
        });
        return reply(res, 503, { error: "Databaza nuk u përgjigj gjatë verifikimit të emrit. Provo përsëri.", code: "LOGIN_PROFILE_LOOKUP" });
      }
      if (!data || data.length !== 1 || data[0].is_active === false || !data[0].email) {
        return reply(res, 401, { error: "Emri ose fjalëkalimi nuk përputhet me llogarinë." });
      }
      email = String(data[0].email).trim().toLowerCase();
    }

    const auth = createClient(url, anonKey, {
      global: { fetch: timedFetch },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !data?.session) {
      if (error && /fetch failed|network|timeout|timed out|aborted|econnreset|enotfound|eai_again|socket hang up/i.test(String(error.message || ""))) {
        console.error("[EVO dedicated login auth unavailable]", {
          message: error.message,
          elapsedMs: Date.now() - startedAt
        });
        return reply(res, 503, { error: "Shërbimi i autentikimit nuk u përgjigj në kohë. Provo përsëri pas pak.", code: "LOGIN_AUTH_TIMEOUT" });
      }
      return reply(res, 401, { error: "Emri/emaili ose fjalëkalimi nuk përputhet me llogarinë." });
    }

    return reply(res, 200, { session: data.session });
  } catch (error) {
    console.error("[EVO dedicated login failure]", {
      name: error?.name || "Error",
      message: error?.message || String(error),
      elapsedMs: Date.now() - startedAt
    });
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return reply(res, 503, {
      error: timedOut
        ? "Lidhja me Supabase zgjati tepër. Provo përsëri."
        : "Shërbimi i hyrjes hasi një gabim të përkohshëm. Provo përsëri.",
      code: timedOut ? "LOGIN_TIMEOUT" : "LOGIN_UNAVAILABLE"
    });
  }
};
