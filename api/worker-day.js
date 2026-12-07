const { createClient } = require("@supabase/supabase-js");

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function send(res, status, body) {
  return res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");

  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return send(res, 405, { error: "Method not allowed" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey || !serviceKey) {
    return send(res, 503, { error: "Konfigurimi i Supabase në Vercel nuk është i plotë." });
  }

  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return send(res, 401, { error: "Duhet të jeni të kyçur." });

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });

    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData?.user) return send(res, 401, { error: "Sesioni nuk është i vlefshëm." });

    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id,role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.is_active === false || !["admin", "worker"].includes(profile.role)) {
      return send(res, 403, { error: "Llogaria nuk është aktive ose nuk ka leje." });
    }

    const body = req.method === "POST" ? (req.body || {}) : req.query || {};
    const action = req.method === "GET" ? "status" : String(body.action || "");
    const reportDate = String(body.report_date || "");
    if (!validDate(reportDate)) return send(res, 400, { error: "Data e raportit nuk është e vlefshme." });

    if (action === "status") {
      const workerId = profile.role === "admin" ? String(body.worker_id || "") : authData.user.id;
      if (!uuid.test(workerId)) return send(res, 400, { error: "Zgjidh punëtorin për kontrollin e ditës." });
      const [closureResult, countResult] = await Promise.all([
        admin.from("evo_worker_day_closures")
          .select("id,worker_id,report_date,is_closed,closed_at,closed_by,reopened_at,reopened_by,reopen_note")
          .eq("worker_id", workerId).eq("report_date", reportDate).maybeSingle(),
        admin.from("work_reports").select("id", { count: "exact", head: true })
          .eq("worker_id", workerId).eq("report_date", reportDate).is("source_intervention_task_id", null)
      ]);
      if (closureResult.error) throw closureResult.error;
      if (countResult.error) throw countResult.error;
      return send(res, 200, {
        ok: true,
        worker_id: workerId,
        report_date: reportDate,
        is_closed: closureResult.data?.is_closed === true,
        closure: closureResult.data || null,
        reports_count: countResult.count || 0
      });
    }

    if (action === "close") {
      if (profile.role !== "worker") return send(res, 403, { error: "Vetëm punëtori mund ta mbyllë ditën e vet." });
      const { count, error: countError } = await admin.from("work_reports")
        .select("id", { count: "exact", head: true })
        .eq("worker_id", authData.user.id).eq("report_date", reportDate)
        .is("source_intervention_task_id", null);
      if (countError) throw countError;
      if (!count) return send(res, 409, { error: "Dërgo së paku një raport pune për këtë datë para se ta mbyllësh ditën." });

      const { data: existingClosure, error: existingClosureError } = await admin
        .from("evo_worker_day_closures")
        .select("id,is_closed,closed_at")
        .eq("worker_id", authData.user.id)
        .eq("report_date", reportDate)
        .maybeSingle();
      if (existingClosureError) throw existingClosureError;
      if (existingClosure?.is_closed === true) {
        return send(res, 200, { ok: true, is_closed: true, already_closed: true, closure: existingClosure });
      }

      const now = new Date().toISOString();
      const { data: closure, error } = await admin.from("evo_worker_day_closures")
        .upsert({
          worker_id: authData.user.id,
          report_date: reportDate,
          is_closed: true,
          closed_at: now,
          closed_by: authData.user.id,
          reopened_at: null,
          reopened_by: null,
          reopen_note: null
        }, { onConflict: "worker_id,report_date" })
        .select("id,worker_id,report_date,is_closed,closed_at")
        .single();
      if (error) throw error;
      return send(res, 200, { ok: true, is_closed: true, closure });
    }

    if (action === "reopen") {
      if (profile.role !== "admin") return send(res, 403, { error: "Vetëm administratori mund ta rihapë ditën." });
      const workerId = String(body.worker_id || "");
      const note = String(body.reopen_note || "").trim().slice(0, 1000);
      if (!uuid.test(workerId)) return send(res, 400, { error: "Punëtori nuk është i vlefshëm." });
      if (note.length < 3) return send(res, 400, { error: "Shkruaj arsyen e rihapjes." });
      const { data: closure, error } = await admin.from("evo_worker_day_closures")
        .update({
          is_closed: false,
          reopened_at: new Date().toISOString(),
          reopened_by: authData.user.id,
          reopen_note: note
        })
        .eq("worker_id", workerId).eq("report_date", reportDate).eq("is_closed", true)
        .select("id,worker_id,report_date,is_closed,closed_at,reopened_at,reopened_by,reopen_note")
        .maybeSingle();
      if (error) throw error;
      if (!closure) return send(res, 404, { error: "Nuk u gjet një ditë e mbyllur për këtë punëtor dhe datë." });
      return send(res, 200, { ok: true, is_closed: false, closure });
    }

    return send(res, 400, { error: "Veprimi nuk është i vlefshëm." });
  } catch (error) {
    console.error("[EVO worker day close]", { code: error?.code, message: error?.message });
    return send(res, 500, { error: "Veprimi për mbylljen e ditës nuk u realizua. Provo përsëri." });
  }
};
