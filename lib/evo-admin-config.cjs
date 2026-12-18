"use strict";

// EVO admin configuration contract. This registry is intentionally metadata-only:
// it does not persist settings or write to operational tables.
const CONFIG_GROUPS = Object.freeze([
  { id: "modules", label: "Modulet", fields: ["enabled", "display_name", "sort_order"] },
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

function validateConfigChange(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, error: "Konfigurimi duhet të jetë objekt." };
  }
  const group = CONFIG_GROUPS.find(item => item.id === input.group);
  if (!group || FORBIDDEN_GROUPS.has(input.group)) {
    return { valid: false, error: "Kategoria nuk lejohet për konfigurim." };
  }
  if (!input.values || typeof input.values !== "object" || Array.isArray(input.values)) {
    return { valid: false, error: "Mungojnë vlerat e konfigurimit." };
  }
  const keys = Object.keys(input.values);
  if (!keys.length || keys.some(key => !group.fields.includes(key))) {
    return { valid: false, error: "Fusha e konfigurimit nuk njihet." };
  }
  return { valid: true, group: group.id, values: { ...input.values } };
}

function createMemoryConfigAdapter(seed = {}) {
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
