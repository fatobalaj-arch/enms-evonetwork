"use strict";

const { createClient } = require("@supabase/supabase-js");
const { requireEvoOwner } = require("../lib/evo-owner-auth.cjs");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey || !serviceKey) {
    return res.status(503).json({ error: "Konfigurimi i EVO nuk është i plotë." });
  }

  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
    if (!token) return res.status(401).json({ error: "Duhet të jeni të kyçur." });

    const user = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: auth, error: authError } = await user.auth.getUser(token);
    if (authError || !auth?.user) {
      return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });
    }

    const db = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    });
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("id,role,is_active").eq("id", auth.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.is_active === false || profile.role !== "admin") {
      return res.status(403).json({ error: "Arkivi mujor lejohet vetëm për administratorin." });
    }
    if (!requireEvoOwner(auth.user.id, res)) return;

    const rawLimit = Number.parseInt(String(req.query?.limit || "24"), 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : 24;
    const search = String(req.query?.search || "").trim().replace(/[%_]/g, "").slice(0, 80);

    let query = db.from("work_reports_archive")
      .select("id,period_label,report_count,item_count,archived_by,archived_at,archive_data")
      .order("archived_at", { ascending: false })
      .limit(limit);
    if (search) query = query.ilike("period_label", "%" + search + "%");

    const { data, error } = await query;
    if (error) throw error;
    return res.status(200).json({ ok: true, archives: data || [] });
  } catch (error) {
    console.error("[EVO report archives] ", { code: error?.code, message: error?.message });
    return res.status(500).json({ error: "Arkivat mujore nuk mund të ngarkohen." });
  }
};
