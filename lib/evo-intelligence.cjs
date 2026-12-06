"use strict";

/**
 * EVO Global Intelligence Engine — deterministic, conservative resolver.
 * Safe automatic matches require an exact normalized code/name/approved alias.
 * Fuzzy matches are suggestions only and must never silently alter billing data.
 */

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("sq-AL")
    .replace(/[’'"]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeUnit(value) {
  const unit = normalizeText(value);
  const aliases = {
    m: "meter", metra: "meter", meter: "meter", metre: "meter", meters: "meter", ml: "meter",
    m3: "m3", "meter kub": "m3", "metra kub": "m3", meterkub: "m3", metrakub: "m3",
    m2: "m2", "meter katror": "m2", "metra katror": "m2", meterkatror: "m2", metrakatror: "m2",
    kg: "kg", kilogram: "kg", kilograme: "kg",
    cop: "cope", cope: "cope", copa: "cope", copee: "cope", pcs: "cope", pc: "cope", njesi: "cope",
    fije: "fije", fiber: "fije", fibers: "fije", fibre: "fije", fib: "fije",
    ore: "ore", hour: "ore", hours: "ore", h: "ore",
    konsumator: "konsumator", konsumatore: "konsumator", klient: "konsumator", kliente: "konsumator",
    customer: "konsumator", ont: "konsumator", cpe: "konsumator", stb: "konsumator", gpon: "konsumator", drop: "konsumator"
  };
  return aliases[unit] || unit;
}

function isInterventionDescription(description) {
  return /\bintervenim(?:i|e|et|it)?\b/.test(normalizeText(description));
}

function isGenericInterventionProject(project) {
  return normalizeText(project?.name) === "intervenimet";
}

function matchProjectsFromReport(description, projects) {
  const reportText = normalizeText(description);
  const isIntervention = isInterventionDescription(description);
  const active = Array.isArray(projects)
    ? projects.filter(x => x && x.status === "active" && !(isIntervention && isGenericInterventionProject(x)))
    : [];

  // The MAS ORARI source is authoritative for GPON expansion: its reports belong
  // to Rahovica even when the message's daily location label says Ferizaj.
  if (reportText.includes("mas orari")) {
    return active.filter(project => normalizeText(project.name) === "rahovica");
  }

  return active.filter(project => {
    const name = normalizeText(project.name);
    const locations = String(project.location || "").split(/[,;|\n]+/)
      .map(normalizeText).filter(alias => alias.length >= 4);
    return (name.length >= 4 && reportText.includes(name)) ||
      locations.some(alias => reportText.includes(alias));
  });
}

function tokens(value) {
  return new Set(normalizeText(value).split(" ").filter(token => token.length > 1));
}

function similarity(left, right) {
  const a = tokens(left), b = tokens(right);
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap++;
  return overlap / (a.size + b.size - overlap);
}

function analyzeWorkLine(input, catalog) {
  const description = String(input?.description ?? "").trim();
  const normalized = normalizeText(description);
  const unit = normalizeUnit(input?.unit);
  if (!normalized) return { status: "review", reason: "empty_description", match: null, suggestions: [] };
  if (!Array.isArray(catalog) || !catalog.length) {
    return { status: "review", reason: "catalog_unavailable", match: null, suggestions: [] };
  }

  const candidates = [];
  for (const item of catalog) {
    if (!item || item.active === false) continue;
    const labels = [item.code, item.name, ...(Array.isArray(item.aliases) ? item.aliases : [])]
      .filter(Boolean).map(normalizeText);
    const exact = labels.includes(normalized);
    const score = exact ? 1 : Math.max(0, ...labels.map(label => similarity(normalized, label)));
    const unitMatches = !unit || !item.unit || unit === normalizeUnit(item.unit);
    candidates.push({ item, exact, score, unitMatches });
  }
  candidates.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score);

  const exact = candidates.filter(candidate => candidate.exact);
  if (exact.length === 1) {
    const candidate = exact[0];
    if (!candidate.unitMatches) {
      return { status: "review", reason: "unit_mismatch", match: null, suggestions: [{ id: candidate.item.id, score: 1 }] };
    }
    return { status: "matched", reason: "exact_catalog_match", match: candidate.item, suggestions: [] };
  }
  if (exact.length > 1) {
    return { status: "review", reason: "multiple_exact_matches", match: null,
      suggestions: exact.map(candidate => ({ id: candidate.item.id, score: 1 })) };
  }

  const suggestions = candidates.filter(candidate => candidate.score >= 0.35)
    .slice(0, 3).map(candidate => ({ id: candidate.item.id, score: Number(candidate.score.toFixed(3)),
      unit_matches: candidate.unitMatches }));
  return { status: "review", reason: suggestions.length ? "fuzzy_match_requires_approval" : "no_catalog_match",
    match: null, suggestions };
}

function findDuplicateLines(lines) {
  const seen = new Map();
  const duplicates = [];
  for (const line of Array.isArray(lines) ? lines : []) {
    const key = [line.project_id, line.worker_id, line.report_date,
      line.position_id || normalizeText(line.description), normalizeUnit(line.unit)].join("|");
    if (seen.has(key)) duplicates.push({ duplicate: line, original: seen.get(key), key });
    else seen.set(key, line);
  }
  return duplicates;
}

module.exports = { normalizeText, normalizeUnit, isInterventionDescription, isGenericInterventionProject, matchProjectsFromReport, analyzeWorkLine, findDuplicateLines };
