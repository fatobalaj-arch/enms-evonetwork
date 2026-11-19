-- EVO Portable local-first foundation.
-- Apply only to a new encrypted local database. Never run against Supabase/Production.
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;

CREATE TABLE IF NOT EXISTS evo_local_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS evo_local_users (
  user_id TEXT PRIMARY KEY,
  cloud_user_id TEXT,
  -- EVO worker accounts are often created with name + password only.
  -- login_name supports that existing workflow; email is optional.
  login_name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  email TEXT COLLATE NOCASE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','worker')),
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  credential_version INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS evo_local_users_email
  ON evo_local_users(email) WHERE email IS NOT NULL AND email <> '';

CREATE TABLE IF NOT EXISTS evo_local_entities (
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  cloud_id TEXT,
  project_id TEXT,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  local_version INTEGER NOT NULL DEFAULT 1 CHECK (local_version > 0),
  cloud_version INTEGER,
  sync_state TEXT NOT NULL DEFAULT 'clean'
    CHECK (sync_state IN ('clean','pending','conflict','failed')),
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (entity_type, entity_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS evo_local_entities_cloud_id
  ON evo_local_entities(entity_type, cloud_id) WHERE cloud_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS evo_local_entities_project
  ON evo_local_entities(project_id, entity_type, updated_at);
CREATE INDEX IF NOT EXISTS evo_local_entities_sync
  ON evo_local_entities(sync_state, updated_at);

-- Immutable local event/outbox. The same event_id is used as the server idempotency key.
CREATE TABLE IF NOT EXISTS evo_sync_outbox (
  event_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('create','update','delete','action')),
  base_cloud_version INTEGER,
  actor_user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending','sending','synced','conflict','failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TEXT,
  last_error_code TEXT,
  last_error_message TEXT,
  acknowledged_at TEXT,
  FOREIGN KEY(actor_user_id) REFERENCES evo_local_users(user_id)
);
CREATE INDEX IF NOT EXISTS evo_sync_outbox_pending
  ON evo_sync_outbox(state, next_attempt_at, occurred_at);

CREATE TABLE IF NOT EXISTS evo_sync_conflicts (
  conflict_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  base_payload_json TEXT CHECK (base_payload_json IS NULL OR json_valid(base_payload_json)),
  local_payload_json TEXT NOT NULL CHECK (json_valid(local_payload_json)),
  server_payload_json TEXT NOT NULL CHECK (json_valid(server_payload_json)),
  detected_at TEXT NOT NULL,
  resolution TEXT CHECK (resolution IN ('keep_local','keep_server','manual_merge')),
  resolution_payload_json TEXT CHECK (resolution_payload_json IS NULL OR json_valid(resolution_payload_json)),
  resolved_by TEXT,
  resolved_at TEXT,
  FOREIGN KEY(event_id) REFERENCES evo_sync_outbox(event_id),
  FOREIGN KEY(resolved_by) REFERENCES evo_local_users(user_id)
);
CREATE INDEX IF NOT EXISTS evo_sync_conflicts_open
  ON evo_sync_conflicts(resolved_at, detected_at);

CREATE TABLE IF NOT EXISTS evo_audit_log (
  audit_id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  device_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details_json)),
  FOREIGN KEY(actor_user_id) REFERENCES evo_local_users(user_id)
);
CREATE INDEX IF NOT EXISTS evo_audit_log_entity
  ON evo_audit_log(entity_type, entity_id, occurred_at);

CREATE TABLE IF NOT EXISTS evo_sync_cursor (
  stream_name TEXT PRIMARY KEY,
  cursor_value TEXT,
  last_success_at TEXT,
  last_attempt_at TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS evo_auth_attempts (
  identity_hash TEXT PRIMARY KEY,
  failed_attempts INTEGER NOT NULL CHECK (failed_attempts >= 0),
  window_started_at TEXT NOT NULL,
  locked_until TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evo_device_activation (
  device_id TEXT PRIMARY KEY,
  activation_id TEXT NOT NULL UNIQUE,
  activation_bundle_id TEXT NOT NULL,
  activated_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  device_label TEXT NOT NULL
);

INSERT OR IGNORE INTO evo_local_meta(key,value)
VALUES ('schema_version','1'), ('sync_protocol_version','1');

-- Important invariants:
-- 1) A synced outbox event is never resent as a new event; retries retain event_id.
-- 2) No hard delete of entity history: use deleted_at + an outbox tombstone.
-- 3) A local installation claim is only a local pending action until server acknowledgement.
-- 4) Never store plaintext passwords, Supabase access/service keys, or database keys here.
