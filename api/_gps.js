const { createClient } = require("@supabase/supabase-js");

async function requireGpsConsent({ url, serviceKey, userId }) {
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role,is_active")
    .eq("id", userId)
    .maybeSingle();
  if (profileError || !profile || profile.is_active === false) {
    return { ok: false, status: 403, error: "Llogaria nuk është aktive." };
  }
  // Administratorët nuk kanë nevojë për GPS; pëlqimi kërkohet vetëm nga punëtorët.
  if (profile.role === "admin") return { ok: true };
  if (profile.role !== "worker") {
    return { ok: false, status: 403, error: "Roli i llogarisë nuk lejohet." };
  }
  const { data, error } = await admin
    .from("evo_worker_location_consents")
    .select("consent_granted,consent_revoked_at")
    .eq("worker_id", userId)
    .maybeSingle();
  if (error) return { ok: false, status: 503, error: "Kontrolli i pëlqimit GPS dështoi. Qasja u bllokua." };
  if (!data || data.consent_granted !== true || data.consent_revoked_at) {
    return { ok: false, status: 403, error: "Duhet të japësh pëlqimin GPS para se të përdorësh EVO." };
  }
  return { ok: true };
}

module.exports = { requireGpsConsent };
