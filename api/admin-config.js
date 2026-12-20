"use strict";

const { createClient } = require("@supabase/supabase-js");
const { requireEvoOwner } = require("../lib/evo-owner-auth.cjs");
const { validateConfigChange } = require("../lib/evo-admin-config.cjs");

function clients(token) {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anon || !secret) return null;
  const authClient = createClient(url, anon, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  const admin = createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  return { authClient, admin };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return res.status(401).json({ error: "Duhet të kyçeni si administrator." });
  const db = clients(token);
  if (!db) return res.status(503).json({ error: "Konfigurimi server-side i Supabase nuk është i plotë." });

  try {
    const { data: authData, error: authError } = await db.authClient.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return res.status(401).json({ error: "Sesioni nuk është i vlefshëm." });

    const { data: profile, error: profileError } = await db.admin
      .from("profiles").select("id,role,is_active").eq("id", user.id).maybeSingle();
    if (profileError || !profile || profile.role !== "admin" || profile.is_active === false) {
      return res.status(403).json({ error: "Vetëm administratori aktiv mund t'i menaxhojë konfigurimet." });
    }
    if (!requireEvoOwner(user.id, res)) return;

    if (req.method === "GET") {
      const { data: current, error } = await db.admin
        .from("evo_admin_config").select("revision,config_json,updated_at").eq("singleton", true).maybeSingle();
      if (error) throw error;
      if (new URL(req.url || "/", "http://localhost").searchParams.get("view") === "history") {
        const { data: history, error: historyError } = await db.admin
          .from("evo_admin_config_history")
          .select("revision,config_json,changed_by,changed_at,change_group")
          .order("revision", { ascending: false }).limit(100);
        if (historyError) throw historyError;
        return res.status(200).json({ revision: Number(current?.revision || 0), history: history || [] });
      }
      return res.status(200).json({
        revision: Number(current?.revision || 0),
        values: current?.config_json || {},
        updated_at: current?.updated_at || null
      });
    }

    const body = req.body || {};
    let expectedRevision = Number(body.expected_revision);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      return res.status(400).json({ error: "Versioni i konfigurimit nuk është i vlefshëm." });
    }

    let nextValues;
    let changeGroup;
    if (body.action === "rollback") {
      const target = Number(body.target_revision);
      if (!Number.isSafeInteger(target) || target < 0) return res.status(400).json({ error: "Versioni i rikthimit nuk është i vlefshëm." });
      const { data: snapshot, error: snapshotError } = await db.admin
        .from("evo_admin_config_history").select("config_json").eq("revision", target).maybeSingle();
      if (snapshotError) throw snapshotError;
      if (!snapshot) return res.status(404).json({ error: "Versioni i kërkuar nuk ekziston në histori." });
      nextValues = snapshot.config_json;
      changeGroup = "rollback:" + target;
    } else {
      const checked = validateConfigChange({ group: body.group, values: body.values });
      if (!checked.valid) return res.status(400).json({ error: checked.error });
      const { data: current, error: readError } = await db.admin
        .from("evo_admin_config").select("revision,config_json").eq("singleton", true).maybeSingle();
      if (readError) throw readError;
      const currentRevision = Number(current?.revision || 0);
      if (currentRevision !== expectedRevision) {
        return res.status(409).json({ error: "Konfigurimi u ndryshua nga një përdorues tjetër. Rifresko faqen.", revision: currentRevision });
      }
      nextValues = {
        ...(current?.config_json || {}),
        [checked.group]: { ...((current?.config_json || {})[checked.group] || {}), ...checked.values }
      };
      changeGroup = checked.group;
    }

    const { data: saved, error: saveError } = await db.admin.rpc("evo_admin_config_apply", {
      p_expected_revision: expectedRevision,
      p_config_json: nextValues,
      p_changed_by: user.id,
      p_change_group: changeGroup
    });
    if (saveError) {
      if (saveError.code === "40001") return res.status(409).json({ error: "Konfigurimi u ndryshua njëkohësisht. Rifresko faqen." });
      throw saveError;
    }
    const row = Array.isArray(saved) ? saved[0] : saved;
    if (!row) throw new Error("Konfigurimi nuk u konfirmua nga databaza.");
    return res.status(200).json({ ok: true, revision: Number(row.revision), values: row.config_json });
  } catch (error) {
    console.error("[EVO admin config]", { code: error?.code || null, message: error?.message || String(error) });
    return res.status(500).json({ error: "Ruajtja e konfigurimit dështoi. Asnjë konfirmim nuk u dha." });
  }
};
