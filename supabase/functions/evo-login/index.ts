import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const publishableKeys = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); }
  catch { return {}; }
})();
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || publishableKeys.default || "";

const allowedOrigins = new Set([
  "https://evonetwork.vercel.app",
  "https://enms-evonetwork.vercel.app",
  "https://www.evonetwork.net",
  "https://evonetwork.net"
]);

function headersFor(req: Request) {
  const origin = req.headers.get("origin") || "";
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };
  if (!origin) headers["Access-Control-Allow-Origin"] = "*";
  else if (allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: headersFor(req) });
}

function normalizeIdentity(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

const adminDb = serviceKey && supabaseUrl
  ? createClient(supabaseUrl, serviceKey, {
      global: {
        fetch: (input, init = {}) => {
          const timeout = AbortSignal.timeout(8000);
          const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
          return fetch(input, { ...init, signal });
        }
      },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    })
  : null;

Deno.serve(async (req: Request) => {
  const headers = headersFor(req);
  const origin = req.headers.get("origin") || "";
  if (origin && !allowedOrigins.has(origin)) {
    return new Response(JSON.stringify({ error: "Origjina e kërkesës nuk lejohet." }), {
      status: 403, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Origin" }
    });
  }
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);
  if (!supabaseUrl || !anonKey) return json(req, { error: "Konfigurimi i shërbimit të hyrjes nuk është i plotë." }, 503);

  let body: any;
  try { body = await req.json(); }
  catch { return json(req, { error: "Kërkesa e hyrjes nuk është e vlefshme." }, 400); }

  const identity = normalizeIdentity(body?.identity);
  const password = String(body?.password ?? "");
  if (!identity || !password || identity.length > 200 || password.length > 1024) {
    return json(req, { error: "Plotëso emrin/emailin dhe fjalëkalimin." }, 400);
  }

  let email = identity.toLowerCase();
  if (!identity.includes("@")) {
    if (!adminDb) return json(req, { error: "Shërbimi i hyrjes me emër nuk është konfiguruar." }, 503);
    try {
      const pattern = identity.replace(/[\\%_]/g, "\\$&");
      const { data: matches, error } = await adminDb
        .from("profiles")
        .select("email,is_active,role")
        .ilike("full_name", pattern)
        .in("role", ["admin", "worker"])
        .limit(2);
      if (error) {
        console.error("[EVO login] profile lookup failed", { code: error.code || null });
        return json(req, { error: "Nuk u verifikua emri në databazë. Provo përsëri." }, 503);
      }
      if (!matches || matches.length !== 1 || matches[0].is_active === false || !matches[0].email) {
        return json(req, { error: "Emri ose fjalëkalimi nuk përputhet me llogarinë." }, 401);
      }
      email = String(matches[0].email).trim().toLowerCase();
    } catch (error) {
      console.error("[EVO login] profile lookup request failed", { name: (error as Error)?.name || "Error" });
      return json(req, { error: "Databaza nuk u përgjigj gjatë verifikimit të emrit. Provo përsëri." }, 503);
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(supabaseUrl.replace(/\/$/, "") + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": anonKey,
        "Authorization": "Bearer " + anonKey
      },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      signal: controller.signal
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status || 0;
      if (status === 400 || status === 401) {
        return json(req, { error: "Emri/emaili ose fjalëkalimi nuk përputhet me llogarinë." }, 401);
      }
      console.warn("[EVO login] Auth rejected", { status, code: payload?.code || payload?.error_code || "AUTH_REJECTED" });
      return json(req, { error: "Supabase Auth nuk mund ta përfundojë hyrjen tani. Provo përsëri." }, 503);
    }
    if (!payload?.access_token || !payload?.refresh_token) {
      return json(req, { error: "Supabase Auth nuk ktheu sesion të plotë. Provo përsëri." }, 503);
    }
    return json(req, {
      session: {
        access_token: payload.access_token,
        refresh_token: payload.refresh_token,
        token_type: payload.token_type || "bearer",
        expires_in: payload.expires_in || 3600,
        expires_at: payload.expires_at,
        user: payload.user
      }
    });
  } catch (error) {
    console.error("[EVO login] Auth request failed", {
      name: (error as Error)?.name || "Error",
      timedOut: controller.signal.aborted
    });
    return json(req, {
      error: controller.signal.aborted
        ? "Supabase Auth nuk u përgjigj brenda 12 sekondave. Provo përsëri pas pak."
        : "Lidhja me Supabase Auth dështoi. Provo përsëri pas pak."
    }, 503);
  } finally {
    clearTimeout(timeout);
  }
});
