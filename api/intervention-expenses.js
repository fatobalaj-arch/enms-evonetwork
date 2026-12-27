"use strict";

// Intervention expense and contract-finance workflows were retired from EVO.
// Keep this route as an explicit safe response for stale clients/bookmarks.
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(410).json({ error: "Raportimi financiar i intervenimeve nuk është më pjesë e EVO-s." });
};
