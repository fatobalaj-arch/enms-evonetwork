"use strict";

// EVO admin configuration: expose only settings applied to the live navigation.
const CONFIG_GROUPS = Object.freeze([
  { id: "modules", label: "Modulet", fields: ["admin_page_labels"] },
  { id: "projects", label: "Projektet", fields: ["display_name", "visibility"] },
  { id: "reports", label: "Raportet", fields: ["required_fields", "status_labels"] },
  { id: "installations", label: "Instalimet", fields: ["required_fields", "status_labels"] },
  { id: "contracts", label: "Kontratat", fields: ["active_contract_id"] },
  { id: "notifications", label: "Njoftimet", fields: ["enabled", "schedule"] }
]);

const FORBIDDEN_GROUPS = new Set([
  "profiles", "workers", "auth", "roles", "permissions", "rls",
  "work_reports", "work_report_items", "evo_installations",
  "evo_worker_payroll", "evo_project_finance"
]);
const DANGEROUS_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function safeJsonValue(value, depth = 0) {
  if (depth > 5) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "string") return value.length <= 500;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 100 && value.every(item => safeJsonValue(item, depth + 1));
  if (!isPlainObject(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= 100 && entries.every(([key, item]) =>
    key.length > 0 && key.length <= 80 && !DANGEROUS_KEYS.has(key) && safeJsonValue(item, depth + 1)
  );
}

const ADMIN_PAGE_IDS = new Set(["core", "adminconfig", "positions", "workers", "terms", "guidelines", "finances", "buildingbook", "materials"]);

function validateField(group, key, value) {
  if (group === "modules" && key === "admin_page_labels") {
    if (!isPlainObject(value) || !Object.keys(value).length || Object.keys(value).length > ADMIN_PAGE_IDS.size) return false;
    return Object.entries(value).every(([page, label]) => ADMIN_PAGE_IDS.has(page) && typeof label === "string" && label.trim().length > 0 && label.length <= 60);
  }
  if (["modules.enabled", "notifications.enabled"].includes(group + "." + key)) return typeof value === "boolean";
  if (key === "sort_order") return Number.isSafeInteger(value) && value >= 0 && value <= 10000;
  if (key === "display_name") return typeof value === "string" && value.trim().length > 0 && value.length <= 80;
  if (key === "active_contract_id") return value === null || (typeof value === "string" && UUID.test(value));
  if (key === "required_fields") return Array.isArray(value) && value.length <= 100 &&
    value.every(item => typeof item === "string" && item.length > 0 && item.length <= 80);
  if (key === "status_labels") return isPlainObject(value) && safeJsonValue(value);
  if (key === "visibility") return ["all", "active", "hidden"].includes(value);
  if (key === "schedule") return isPlainObject(value) && safeJsonValue(value);
  return false;
}

function validateConfigChange(input) {
  if (!isPlainObject(input)) return { valid: false, error: "Konfigurimi duhet të jetë objekt i thjeshtë." };
  const group = CONFIG_GROUPS.find(item => item.id === input.group);
  if (!group || FORBIDDEN_GROUPS.has(input.group)) {
    return { valid: false, error: "Kategoria nuk lejohet për konfigurim." };
  }
  if (!isPlainObject(input.values)) return { valid: false, error: "Mungojnë vlerat e konfigurimit." };
  const entries = Object.entries(input.values);
  if (!entries.length || entries.some(([key]) => !group.fields.includes(key))) {
    return { valid: false, error: "Fusha e konfigurimit nuk njihet." };
  }
  if (entries.some(([key, value]) => !validateField(group.id, key, value))) {
    return { valid: false, error: "Vlera e konfigurimit nuk është në formatin e lejuar." };
  }
  return { valid: true, group: group.id, values: Object.fromEntries(entries.map(([key, value]) => [key, structuredClone(value)])) };
}

function createMemoryConfigAdapter(seed = {}) {
  if (!isPlainObject(seed) || !safeJsonValue(seed)) throw new Error("Gjendja fillestare nuk është e sigurt.");
  let revision = 0;
  let state = structuredClone(seed);
  const history = [];
  return Object.freeze({
    read() { return { revision, values: structuredClone(state) }; },
    write(input) {
      const checked = validateConfigChange(input);
      if (!checked.valid) throw new Error(checked.error);
      history.push({ revision, values: structuredClone(state) });
      state = { ...state, [checked.group]: { ...(state[checked.group] || {}), ...checked.values } };
      revision += 1;
      return { revision, values: structuredClone(state) };
    },
    rollback(targetRevision) {
      if (!Number.isSafeInteger(targetRevision) || targetRevision < 0) throw new Error("Versioni i kërkuar nuk ekziston.");
      const snapshot = history.find(item => item.revision === targetRevision);
      if (!snapshot) throw new Error("Versioni i kërkuar nuk ekziston.");
      history.push({ revision, values: structuredClone(state) });
      state = structuredClone(snapshot.values);
      revision += 1;
      return { revision, values: structuredClone(state) };
    },
    history() { return history.map(item => ({ revision: item.revision, values: structuredClone(item.values) })); }
  });
}

module.exports = { CONFIG_GROUPS, validateConfigChange, createMemoryConfigAdapter };
