"use strict";

function extractImplementedMaterials(comment) {
  const text = String(comment ?? "");
  const patterns = [
    { name: "Fundore", pattern: /\bfundore\b/gi },
    { name: "Kapse FLAT", pattern: /\bkapse\s*flat\b/gi }
  ];
  const items = [];
  for (const material of patterns) {
    for (const match of text.matchAll(material.pattern)) {
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 24);
      const quantityMatch =
        after.match(/^[^0-9]{0,12}(\d+(?:[.,]\d+)?)/) ||
        before.match(/(\d+(?:[.,]\d+)?)\s*(?:cop[eë])?\s*$/i);
      if (!quantityMatch) continue;
      const quantity = Number(quantityMatch[1].replace(",", "."));
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      items.push({
        source_text: match[0] + " " + quantity,
        item_name: material.name,
        quantity: String(quantity),
        unit: "copë",
        dimensions: null,
        item_type: "material",
        match_status: "matched",
        match_reason: "non_billable_implemented_material"
      });
    }
  }
  return items;
}

module.exports = { extractImplementedMaterials };
