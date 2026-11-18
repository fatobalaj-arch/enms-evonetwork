"use strict";

function createSyncQueue(db) {
  function claimBatch(limit = 50, now = new Date().toISOString()) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
    return db.transaction(() => {
      const rows = db.prepare(`
        SELECT event_id,entity_type,entity_id,operation,base_cloud_version,actor_user_id,
               device_id,occurred_at,payload_json,attempts
        FROM evo_sync_outbox
        WHERE state IN ('pending','failed') AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
        ORDER BY occurred_at,event_id LIMIT ?
      `).all(now, safeLimit);
      const update = db.prepare("UPDATE evo_sync_outbox SET state='sending',attempts=attempts+1,last_error_code=NULL,last_error_message=NULL WHERE event_id=? AND state IN ('pending','failed')");
      const claimed = [];
      for (const row of rows) {
        const result = update.run(row.event_id);
        if (result.changes === 1) claimed.push({ ...row, payload: JSON.parse(row.payload_json), idempotencyKey: row.event_id });
      }
      return claimed;
    })();
  }
  function acknowledge(eventId, response, now = new Date().toISOString()) {
    if (!eventId || !response || !Number.isInteger(response.cloud_version)) throw new Error("Përgjigjja e serverit nuk është e vlefshme.");
    return db.transaction(() => {
      const event = db.prepare("SELECT entity_type,entity_id,state FROM evo_sync_outbox WHERE event_id=?").get(eventId);
      if (!event || event.state !== "sending") throw new Error("Ngjarja nuk është në pritje të konfirmimit.");
      db.prepare("UPDATE evo_sync_outbox SET state='synced',acknowledged_at=?,last_error_code=NULL,last_error_message=NULL WHERE event_id=?").run(now, eventId);
      db.prepare("UPDATE evo_local_entities SET cloud_id=COALESCE(?,cloud_id),cloud_version=?,sync_state='clean' WHERE entity_type=? AND entity_id=?")
        .run(response.cloud_id || null, response.cloud_version, event.entity_type, event.entity_id);
      return { eventId, synced: true };
    })();
  }
  function fail(eventId, error, now = new Date().toISOString()) {
    const code = String(error?.code || "SYNC_FAILED").slice(0, 80);
    const message = String(error?.message || "Sinkronizimi dështoi.").slice(0, 500);
    const retryAt = new Date(Date.parse(now) + 60_000).toISOString();
    const result = db.prepare("UPDATE evo_sync_outbox SET state='failed',next_attempt_at=?,last_error_code=?,last_error_message=? WHERE event_id=? AND state='sending'")
      .run(retryAt, code, message, eventId);
    if (result.changes !== 1) throw new Error("Ngjarja nuk mund të shënohet si e dështuar.");
    return { eventId, retryAt };
  }
  function recordConflict(eventId, serverPayload, now = new Date().toISOString()) {
    return db.transaction(() => {
      const event = db.prepare("SELECT entity_type,entity_id,payload_json,state FROM evo_sync_outbox WHERE event_id=?").get(eventId);
      if (!event || event.state !== "sending") throw new Error("Ngjarja nuk është në dërgim.");
      const localPayload = JSON.parse(event.payload_json);
      const serverJson = JSON.stringify(serverPayload);
      db.prepare(`
        INSERT INTO evo_sync_conflicts(conflict_id,event_id,entity_type,entity_id,local_payload_json,server_payload_json,detected_at)
        VALUES(?,?,?,?,?,?,?)
      `).run(require("node:crypto").randomUUID(), eventId, event.entity_type, event.entity_id, JSON.stringify(localPayload), serverJson, now);
      db.prepare("UPDATE evo_sync_outbox SET state='conflict',last_error_code='VERSION_CONFLICT',last_error_message='Kërkohet zgjidhje manuale' WHERE event_id=?").run(eventId);
      db.prepare("UPDATE evo_local_entities SET sync_state='conflict' WHERE entity_type=? AND entity_id=?").run(event.entity_type, event.entity_id);
      return { eventId, conflict: true };
    })();
  }
  return Object.freeze({ claimBatch, acknowledge, fail, recordConflict });
}
module.exports = { createSyncQueue };
