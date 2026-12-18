(() => {
  "use strict";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const statusLabel = status => status === "pass" ? "Në rregull" : status === "warning" ? "Kërkon vëmendje" : "Gabim";
  const statusClass = status => status === "pass" ? "green" : status === "warning" ? "amber" : "red";
  let checking = false;

  async function openPanel(button) {
    if (button) button.classList.add("active");
    document.querySelectorAll("#nav button[data-page]").forEach(item => item.classList.toggle("active", item.dataset.page === "core"));
    const title = document.getElementById("topTitle");
    const view = document.getElementById("view");
    if (!view) return;
    if (title) title.textContent = "EVO CORE";
    view.innerHTML = '<section class="card"><h2>🧠 EVO CORE</h2><p>Po kontrollohet gjendja e moduleve dhe databazës…</p></section>';
    await refreshPanel();
  }

  function adminHubHtml() {
    const links = [
      ["workers", "Punëtorët", "Llogaritë dhe qasja e stafit", "👥"],
      ["projects", "Projektet", "Projektet aktive dhe konfigurimi i tyre", "📁"],
      ["installations", "Instalimet", "Listat, caktimet dhe statuset", "🧰"],
      ["priorities", "Intervenimet", "Detyrat prioritare dhe ndërhyrjet", "🛠️"],
      ["finances", "Financat dhe kontratat", "Kontratat, pozicionet, pagesat dhe pagat", "€"],
      ["materials", "Materialet", "Menaxhimi i materialeve", "📦"],
      ["guidelines", "Njoftimet dhe kushtet", "Mesazhet që shfaqen te punëtorët", "🔔"],
      ["buildingbook", "Kolaudimi", "Evidenca dhe libri ndërtimor", "📋"]
    ];
    const cards = links.map(([page, title, description, icon]) =>
      '<button type="button" class="card" data-evo-admin-go="' + esc(page) + '" style="text-align:left;cursor:pointer;min-height:108px"><div style="font-size:22px">' + icon + '</div><b>' + esc(title) + '</b><div class="small muted" style="margin-top:5px">' + esc(description) + '</div></button>'
    ).join("");
    return '<section class="card"><div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px"><div><h2 style="margin:0 0 6px">Qendra e Administrimit EVO</h2><p class="muted" style="margin:0">Hyrje e përbashkët në modulet ekzistuese të drejtorit.</p></div><span class="pill green">Qasje administratori</span></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px;margin-top:16px">' + cards + '</div><p class="small muted" style="margin:12px 0 0">Këto lidhje hapin modulet ekzistuese. Konfigurimi pa programim, versionimi dhe rikthimi do të aktivizohen vetëm pasi të ndërtohen kontrollet e sigurta në server.</p></section>';
  }

  async function refreshPanel() {
    if (checking) return;
    checking = true;
    const view = document.getElementById("view");
    const refreshButton = document.getElementById("evoCoreRefresh") || document.getElementById("evoCoreRetry");
    if (!view) { checking = false; return; }
    if (refreshButton) {
      refreshButton.disabled = true;
      refreshButton.textContent = "Duke kontrolluar…";
      refreshButton.setAttribute("aria-busy", "true");
    }
    try {
      const sessionProvider = window.evoCoreGetSession;
      if (typeof sessionProvider !== "function") throw new Error("Sesioni i aplikacionit nuk u inicializua. Rifresko faqen.");
      const session = await sessionProvider();
      const token = session?.access_token;
      if (!token) throw new Error("Sesioni ka skaduar. Hyr përsëri.");
      const response = await fetch("/api/evo-core", {
        method: "GET",
        cache: "no-store",
        headers: { Authorization: "Bearer " + token, "Cache-Control": "no-store" }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Kontrolli nuk u krye.");
      const summary = data.summary || {};
      const checks = Array.isArray(data.checks) ? data.checks : [];
      const rows = checks.map(item => {
        const findings = Array.isArray(item.findings) ? item.findings : [];
        const evidence = findings.length
          ? '<details style="margin-top:9px"><summary class="small" style="cursor:pointer">Shfaq evidencën (' + findings.length + ')</summary><ul class="small" style="margin:8px 0 0;padding-left:20px">' +
            findings.map(finding => '<li style="margin:5px 0"><b>' + esc(finding.name) + '</b> — ' + esc(finding.issue) + '<div class="muted">ID: ' + esc(finding.id) + '</div></li>').join("") +
            '</ul><p class="small muted">Evidenca është vetëm për lexim. Korrigjimi kërkon kontroll dhe miratim të veçantë.</p></details>'
          : "";
        return '<article class="card" style="margin:0;padding:13px"><div class="row" style="justify-content:space-between;gap:8px"><b>' + esc(item.label) + '</b><span class="pill ' + statusClass(item.status) + '">' + statusLabel(item.status) + '</span></div><div class="small muted" style="margin-top:7px">' + esc(item.message) + '</div>' + (item.count !== null && item.count !== undefined ? '<div class="stat" style="font-size:22px">' + esc(item.count) + '</div>' : '') + evidence + '</article>';
      }).join("");
      view.innerHTML = adminHubHtml() + '<section class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2 style="margin:0 0 6px">🧠 EVO CORE</h2></div><button type="button" id="evoCoreRefresh">↻ Kontrollo përsëri</button></div><div class="grid" style="margin-top:18px"><div class="card" style="margin:0"><div class="stat">' + esc(summary.total ?? 0) + '</div><div class="statlabel">Kontrolle</div></div><div class="card" style="margin:0"><div class="stat">' + esc(summary.passed ?? 0) + '</div><div class="statlabel">Në rregull</div></div><div class="card" style="margin:0"><div class="stat">' + esc(summary.failed ?? 0) + '</div><div class="statlabel">Gabime</div></div><div class="card" style="margin:0"><div class="stat">' + esc(summary.warnings ?? 0) + '</div><div class="statlabel">Paralajmërime</div></div></div><p class="small muted" style="margin-top:12px">Kontrolli i fundit: ' + esc(data.generatedAt || "—") + ' · Modaliteti: vetëm-lexim</p></section><section class="card"><h3>Gjendja e moduleve</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px">' + rows + '</div></section><section class="card"><h3>Politika e sigurisë</h3><p class="muted">' + esc(data.repairPolicy?.note || "Asnjë ndryshim automatik nuk lejohet.") + '</p><span class="pill green">Të dhënat nuk ndryshohen nga ky kontroll</span></section>';
    } catch (error) {
      view.innerHTML = adminHubHtml() + '<section class="card"><h2>🧠 EVO CORE</h2><div class="notice error">' + esc(error.message || "Gabim gjatë kontrollit.") + '</div><button type="button" id="evoCoreRetry">Provo përsëri</button></section>';
    } finally {
      checking = false;
    }
  }

  // The app router owns navigation/history; this module owns only its panel actions.
  document.addEventListener("click", event => {
    const goButton = event.target.closest("[data-evo-admin-go]");
    if (goButton) {
      event.preventDefault();
      event.stopPropagation();
      const page = goButton.getAttribute("data-evo-admin-go");
      const navButton = document.querySelector('#nav button[data-page="' + page + '"]');
      if (navButton) navButton.click();
      return;
    }
    const refresh = event.target.closest("#evoCoreRefresh, #evoCoreRetry");
    if (!refresh) return;
    event.preventDefault();
    event.stopPropagation();
    refreshPanel();
  }, true);

  window.EvoCorePanel = Object.freeze({
    open: openPanel,
    refresh: refreshPanel
  });
})();