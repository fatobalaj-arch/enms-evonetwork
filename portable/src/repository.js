"use strict";
const crypto = require("node:crypto");

const ENTITY_RULES = Object.freeze({
  projects: { read: ["admin", "worker"], write: ["admin"] },
  teams: { read: ["admin", "worker"], write: ["admin"] },
  positions: { read: ["admin", "worker"], write: ["admin"] },
  daily_reports: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["create", "update"] },
  report_items: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["create", "update"] },
  installations: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["action"] },
  interventions: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["action"] },
  priority_tasks: { read: ["admin", "worker"], write: ["admin"] },
  materials: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["create", "update"] },
  gpon_reports: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["create", "update"] },
  work_entries: { read: ["admin", "worker"], write: ["admin", "worker"], workerOperations: ["create", "update"] },
  position_prices: { read: ["admin"], write: ["admin"] },
  project_finance: { read: ["admin"], write: ["admin"] },
  payroll: { read: ["admin"], write: ["admin"] },
  operating_expenses: { read: ["admin"], write: ["admin"] },
  contracts: { read: ["admin"], write: ["admin"] },
  worker_accounts: { read: ["admin"], write: ["admin"] }
});

const FORBIDDEN_WORKER_KEYS = new Set([
  "price", "unit_price", "total_price", "amount", "cost", "margin", "profit",
  "salary", "payroll", "financial", "finance", "admin_note", "service_key",
  "access_token", "refresh_token", "password", "password_hash",
  "created_by_user_id", "worker_user_id", "assigned_worker_id", "claimed_by_user_id"
]);

function assertRole(user, entityType, operation, writeOperation = null) {
  if (!user || !["admin", "worker"].includes(user.role)) throw new Error("Sesioni nuk është valid.");
  const rule = ENTITY_RULES[entityType];
  if (!rule || !rule[operation].includes(user.role)) throw new Error("Nuk ke autorizim për këtë veprim.");
  if (user.role === "worker" && operation === "write" && !rule.workerOperations?.includes(writeOperation)) throw new Error("Punëtori nuk ka autorizim për këtë lloj ndryshimi.");
}
function containsPrivateFields(value) {
  if (Array.isArray(value)) return value.some(containsPrivateFields);
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, item]) => FORBIDDEN_WORKER_KEYS.has(key.toLowerCase()) || containsPrivateFields(item));
}
const OWNER_FIELDS = ["claimed_by_user_id", "assigned_worker_id", "worker_user_id", "created_by_user_id"];
function assertInstallationClaim(actor, currentPayload, payload) {
  if (payload?.action !== "claim") throw new Error("Punëtori mund të kryejë vetëm veprimin e marrjes së instalimit.");
  const owners = ["claimed_by_user_id", "assigned_worker_id", "worker_user_id"]
    .map(key => currentPayload?.[key])
    .filter(value => typeof value === "string" && value.length);
  if (owners.some(owner => owner !== actor.user_id)) {
    throw new Error("Ky instalim tashmë është marrë nga një punëtor tjetër.");
  }
  const status = String(currentPayload?.status || currentPayload?.claim_status || "").trim().toLowerCase();
  const terminalStatuses = new Set(["completed", "closed", "done", "e kryer", "cancelled", "canceled", "anuluar"]);
  if (terminalStatuses.has(status)) {
    throw new Error("Instalimi është përfunduar ose anuluar dhe nuk mund të merret.");
  }
  if (status && !owners.includes(actor.user_id) &&
      !["open", "unclaimed", "hapur", "e hapur", "pending"].includes(status)) {
    throw new Error("Instalimi nuk është në gjendje të hapur për t'u marrë.");
  }
  const allowed = new Set(["action", "comment"]);
  if (Object.keys(payload).some(key => !allowed.has(key))) throw new Error("Veprimi i instalimit përmban fusha të palejuara.");
}
function assertInterventionAction(actor, currentPayload, payload) {
  const action = payload?.action;
  if (action === "claim") {
    if (currentPayload?.is_active === false || currentPayload?.closed_at) {
      throw new Error("Intervenimi është i mbyllur dhe nuk mund të merret.");
    }
    const owner = currentPayload?.claimed_by_user_id || currentPayload?.claimed_by;
    if (owner && owner !== actor.user_id) throw new Error("Intervenimin e ka marrë një punëtor tjetër.");
    if (Object.keys(payload).some(key => !["action", "comment"].includes(key))) {
      throw new Error("Veprimi i intervenimit përmban fusha të palejuara.");
    }
    return "claim";
  }
  if (action === "close") {
    const owner = currentPayload?.claimed_by_user_id || currentPayload?.claimed_by;
    if (!owner || owner !== actor.user_id) throw new Error("Vetëm punëtori që e ka marrë intervenimin mund ta mbyllë.");
    if (currentPayload?.is_active === false || currentPayload?.closed_at) throw new Error("Intervenimi është mbyllur tashmë.");
    const comment = String(payload.comment || "").trim();
    if (comment.length < 3 || comment.length > 3000) throw new Error("Komenti i mbylljes duhet të ketë 3 deri në 3000 karaktere.");
    if (Object.keys(payload).some(key => !["action", "comment"].includes(key))) {
      throw new Error("Veprimi i intervenimit përmban fusha të palejuara.");
    }
    return "close";
  }
  throw new Error("Punëtori mund të marrë ose të mbyllë intervenimin vetëm me veprim të autorizuar.");
}
function assertWorkerOwnership(actor, currentPayload) {
  const owners = OWNER_FIELDS
    .map(key => currentPayload?.[key])
    .filter(value => typeof value === "string" && value.length);
  // Accept legacy records whose ownership is stored under any supported field,
  // but fail closed if metadata contains conflicting owners.
  if (!owners.length || owners.some(owner => owner !== actor.user_id)) {
    throw new Error("Punëtori mund të ndryshojë vetëm regjistrimet që i përkasin llogarisë së tij.");
  }
}
function stripPrivateFields(value) {
  if (Array.isArray(value)) return value.map(stripPrivateFields);
  if (!value || typeof value !== "object") return value;
  const clean = {};
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_WORKER_KEYS.has(key.toLowerCase())) continue;
    clean[key] = stripPrivateFields(item);
  }
  return clean;
}
function createLocalRepository(db, { deviceId }) {
  const getUser = db.prepare("SELECT user_id, display_name, role, active FROM evo_local_users WHERE user_id=?");
  const insertEntity = db.prepare(`
    INSERT INTO evo_local_entities
      (entity_type, entity_id, cloud_id, project_id, payload_json, local_version, cloud_version, sync_state, created_at, updated_at)
    VALUES (@entity_type,@entity_id,NULL,@project_id,@payload_json,1,NULL,'pending',@created_at,@updated_at)
    ON CONFLICT(entity_type,entity_id) DO UPDATE SET
      project_id=COALESCE(excluded.project_id,evo_local_entities.project_id),payload_json=excluded.payload_json,
      local_version=evo_local_entities.local_version+1,sync_state='pending',updated_at=excluded.updated_at
  `);
  const addOutbox = db.prepare(`
    INSERT INTO evo_sync_outbox
      (event_id,entity_type,entity_id,operation,base_cloud_version,actor_user_id,device_id,occurred_at,payload_json,state)
    VALUES (?,?,?,?,?,?,?,?,?,'pending')
  `);
  const audit = db.prepare(`
    INSERT INTO evo_audit_log(audit_id,actor_user_id,action,entity_type,entity_id,device_id,occurred_at,details_json)
    VALUES (?,?,?,?,?,?,?,?)
  `);
  function resolveActor(userId) {
    const actor = getUser.get(userId);
    if (!actor || !actor.active) throw new Error("Llogaria është joaktive ose sesioni ka përfunduar.");
    return actor;
  }
  function list(userId, entityType, options = {}) {
    const actor = resolveActor(userId);
    assertRole(actor, entityType, "read");
    const limit = Math.max(1, Math.min(Number(options.limit) || 200, 1000));
    const ownedReadTypes = new Set(["daily_reports", "report_items", "work_entries", "gpon_reports"]);
    let rows;
    if (actor.role === "worker" && ownedReadTypes.has(entityType)) {
      // Apply ownership filtering before LIMIT so records belonging to this worker
      // cannot disappear behind newer records created by other workers.
      const ownerPaths = OWNER_FIELDS.map(key => `json_extract(payload_json, '$.${key}')`);
      const anyOwned = ownerPaths.map(path => `${path}=?`).join(" OR ");
      const noConflictingOwner = ownerPaths.map(path => `(${path} IS NULL OR ${path}='' OR ${path}=?)`).join(" AND ");
      const sql = `
        SELECT entity_id,project_id,payload_json,local_version,cloud_version,sync_state,created_at,updated_at
        FROM evo_local_entities
        WHERE entity_type=? AND deleted_at IS NULL
          AND (${anyOwned})
          AND ${noConflictingOwner}
        ORDER BY updated_at DESC LIMIT ?
      `;
      rows = db.prepare(sql).all(entityType, ...OWNER_FIELDS.map(() => actor.user_id),
        ...OWNER_FIELDS.map(() => actor.user_id), limit);
    } else {
      rows = db.prepare(`
        SELECT entity_id,project_id,payload_json,local_version,cloud_version,sync_state,created_at,updated_at
        FROM evo_local_entities WHERE entity_type=? AND deleted_at IS NULL
        ORDER BY updated_at DESC LIMIT ?
      `).all(entityType, limit);
    }
    const visibleRows = rows;
    return actor.role === "worker" ? visibleRows.map(row => ({ ...row, payload: stripPrivateFields(JSON.parse(row.payload_json)) })) :
      visibleRows.map(row => ({ ...row, payload: JSON.parse(row.payload_json) }));
  }
  function save(userId, entityType, entityId, payload, operation = "create", projectId = null) {
    const actor = resolveActor(userId);
    if (!["create", "update", "action", "delete"].includes(operation)) throw new Error("Operacion i pavlefshëm.");
    assertRole(actor, entityType, "write", operation);
    if (!entityId || typeof entityId !== "string" || entityId.length > 128) throw new Error("ID e regjistrimit është e pavlefshme.");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Të dhënat duhet të jenë objekt.");
    if (actor.role === "worker" && containsPrivateFields(payload)) {
      throw new Error("Punëtori nuk mund të dërgojë fusha financiare, sekrete ose fusha pronësie.");
    }
    const now = new Date().toISOString();
    const eventId = crypto.randomUUID();
    const storedPayload = JSON.stringify(payload);
    const transaction = db.transaction(() => {
      const current = db.prepare("SELECT cloud_version,created_at,project_id,payload_json FROM evo_local_entities WHERE entity_type=? AND entity_id=?").get(entityType, entityId);
      if (operation === "create" && current) throw new Error("Ky regjistrim ekziston. Nuk lejohet dublimi.");
      if (operation !== "create" && !current) throw new Error("Regjistrimi nuk u gjet për përditësim.");
      let safePayload = payload;
      if (actor.role === "worker") {
        if (current) {
          const existingPayload = JSON.parse(current.payload_json);
          if (entityType === "installations" && operation === "action") {
            assertInstallationClaim(actor, existingPayload, payload);
            safePayload = { ...existingPayload, claimed_by_user_id: actor.user_id, claim_status: "pending_sync", claim_requested_at: now,
              ...(payload.comment ? { worker_comment: String(payload.comment).slice(0, 1000) } : {}) };
          } else if (entityType === "interventions" && operation === "action") {
            const interventionAction = assertInterventionAction(actor, existingPayload, payload);
            safePayload = interventionAction === "claim"
              ? { ...existingPayload, claimed_by_user_id: actor.user_id, claim_status: "pending_sync",
                  ...(payload.comment ? { worker_comment: String(payload.comment).slice(0, 1000) } : {}) }
              : { ...existingPayload, is_active: false, closed_at: now, completion_comment: String(payload.comment).trim() };
          } else {
            assertWorkerOwnership(actor, existingPayload);
            safePayload = { ...existingPayload, ...payload };
          }
        } else safePayload = { ...payload, created_by_user_id: actor.user_id };
      }
      const finalPayloadJson = JSON.stringify(safePayload);
      const effectiveProjectId = projectId || current?.project_id || null;
      insertEntity.run({ entity_type: entityType, entity_id: entityId, project_id: effectiveProjectId,
        payload_json: finalPayloadJson, created_at: current?.created_at || now, updated_at: now });
      if (operation === "delete") db.prepare("UPDATE evo_local_entities SET deleted_at=?,sync_state='pending' WHERE entity_type=? AND entity_id=?").run(now, entityType, entityId);
      addOutbox.run(eventId, entityType, entityId, operation, current?.cloud_version ?? null,
        actor.user_id, deviceId, now, JSON.stringify({ payload: safePayload, project_id: effectiveProjectId }));
      audit.run(crypto.randomUUID(), actor.user_id, `entity.${operation}`, entityType, entityId, deviceId, now,
        JSON.stringify({ event_id: eventId }));
    });
    transaction();
    return { entityId, eventId, syncState: "pending" };
  }
  return Object.freeze({ list, save });
}
module.exports = { ENTITY_RULES, assertRole, stripPrivateFields, containsPrivateFields, assertWorkerOwnership, assertInstallationClaim, assertInterventionAction, createLocalRepository };
