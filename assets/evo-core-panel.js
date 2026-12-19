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
    const registryButtons = '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:14px"><button type="button" id="evoCoreLoadProjects">Shfaq regjistrin e projekteve</button><button type="button" id="evoCoreLoadPositions">Shfaq katalogun e pozicioneve</button><button type="button" id="evoCoreLoadChanges">Shfaq historikun e ndryshimeve</button></div><div id="evoCoreRegistry" style="margin-top:12px"></div>';
    return '<section class="card"><div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px"><div><h2 style="margin:0 0 6px">Qendra e Administrimit EVO</h2><p class="muted" style="margin:0">Hyrje e përbashkët në modulet ekzistuese të drejtorit.</p></div><span class="pill green">Qasje administratori</span></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px;margin-top:16px">' + cards + '</div><section style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border,#334155)"><h3 style="margin:0 0 8px">Komanda e drejtorit</h3><p class="small muted">Provo komandë të sigurt për emrin e një moduli. EVO CORE e shfaq ndryshimin para ruajtjes.</p><div class="row" style="gap:8px;flex-wrap:wrap"><input id="evoCoreCommand" type="text" maxlength="160" placeholder="p.sh. Ndrysho emrin e Projekteve në Projektet aktive" style="flex:1;min-width:240px"><button type="button" id="evoCorePreviewCommand">Kontrollo komandën</button></div><div id="evoCoreCommandPreview" class="small" style="margin-top:10px" aria-live="polite"></div></section><p class="small muted" style="margin:12px 0 0">Komandat e aktivizuara aktualisht ndryshojnë vetëm etiketat e menusë së drejtorit. Nuk ndryshojnë qasjen e punëtorëve, të dhënat, kontratat apo çmimet.</p>' + registryButtons + '</section>';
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
            '</ul>' + (item.findingsTruncated ? '<p class="small muted">Shfaqen 50 rastet e para; numri total është ' + esc(item.count) + '.</p>' : '') + '<p class="small muted">Evidenca është vetëm për lexim. Korrigjimi kërkon kontroll dhe miratim të veçantë.</p></details>'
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

  const COMMAND_PAGES = {
    "evo core": "core", "konfigurimi evo": "adminconfig", "katalogu i pozicioneve": "positions",
    "punetoret": "workers", "punëtorët": "workers", "punetoreve": "workers",
    "pranimi i kushteve": "terms", "kushtet e punes": "guidelines", "kushtet e punës": "guidelines",
    "raportet financiare": "finances", "financat": "finances", "kolaudimi": "buildingbook",
    "materialet": "materials"
  };
  const DEFAULT_LABELS = {
    core: "EVO CORE", adminconfig: "Konfigurimi EVO", positions: "Katalogu i pozicioneve",
    workers: "Punëtorët", terms: "Pranimi i kushteve", guidelines: "Kushtet e punës",
    finances: "Raportet financiare", buildingbook: "Kolaudimi dhe Libri Ndërtimor", materials: "Materialet / Depoja"
  };
  let pendingCommand = null;

  function parseSafeCommand(raw) {
    const match = String(raw || "").trim().match(/^ndrysho\s+emrin\s+e\s+(.+?)\s+n[ëe]\s+(.{1,60})$/i);
    if (!match) return null;
    const key = match[1].trim().toLocaleLowerCase("sq");
    const page = COMMAND_PAGES[key];
    const label = match[2].trim();
    if (!page || !label || label.length > 60) return null;
    return { page, label, current: DEFAULT_LABELS[page] };
  }

  async function applySafeCommand(command) {
    const provider = window.evoCoreGetSession;
    if (typeof provider !== "function") throw new Error("Sesioni nuk u inicializua.");
    const session = await provider();
    if (!session?.access_token) throw new Error("Sesioni ka skaduar. Hyr përsëri.");
    const headers = { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token };
    const read = await fetch("/api/admin-config", { method: "GET", cache: "no-store", headers });
    const current = await read.json().catch(() => ({}));
    if (!read.ok) throw new Error(current.error || "Konfigurimi nuk u lexua.");
    const values = current.values || {};
    const labels = { ...(values.modules?.admin_page_labels || {}), [command.page]: command.label };
    const save = await fetch("/api/admin-config", {
      method: "POST", cache: "no-store", headers,
      body: JSON.stringify({ expected_revision: Number(current.revision || 0), group: "modules", values: { admin_page_labels: labels } })
    });
    const result = await save.json().catch(() => ({}));
    if (!save.ok) throw new Error(result.error || "Ndryshimi nuk u ruajt.");
    if (typeof window.loadEvoAdminLabels === "function") await window.loadEvoAdminLabels();
    return result;
  }

  // The app router owns navigation/history; this module owns only its panel actions.
  document.addEventListener("click", event => {
    const registryButton = event.target.closest("#evoCoreLoadProjects, #evoCoreLoadPositions, #evoCoreLoadChanges");
    if (registryButton) {
      event.preventDefault();
      const kind = registryButton.id === "evoCoreLoadProjects" ? "projects" : registryButton.id === "evoCoreLoadPositions" ? "positions" : "changes";
      const area = document.getElementById("evoCoreRegistry");
      area.textContent = "Duke lexuar regjistrin…";
      registryButton.disabled = true;
      (async () => {
        const provider = window.evoCoreGetSession;
        if (typeof provider !== "function") throw new Error("Sesioni nuk u inicializua.");
        const session = await provider();
        if (!session?.access_token) throw new Error("Sesioni ka skaduar. Hyr përsëri.");
        const response = await fetch("/api/evo-core?view=" + kind, { method: "GET", cache: "no-store", headers: { Authorization: "Bearer " + session.access_token } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Regjistri nuk u lexua.");
        if (kind === "changes") {
          const rows = (data.changes || []).map(item => '<tr><td>' + esc(item.changed_at || "—") + '</td><td>' + esc(item.table_name === "public.projects" ? "Projekt" : "Pozicion") + '</td><td>' + esc(item.operation || "—") + '</td><td><code>' + esc(item.record_id || "—") + '</code></td><td><details><summary>Para / pas</summary><pre class="small" style="white-space:pre-wrap;max-width:420px;overflow:auto">' + esc(JSON.stringify({para: item.old_data, pas: item.new_data}, null, 2)) + '</pre></details></td></tr>').join("");
          area.innerHTML = '<h3>Historiku i ndryshimeve (' + esc(data.total) + ')</h3><div style="overflow:auto"><table class="table"><thead><tr><th>Data</th><th>Regjistri</th><th>Veprimi</th><th>ID</th><th>Evidenca</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">Nuk ka ndryshime të regjistruara.</td></tr>') + '</tbody></table></div><p class="small muted">Vetëm lexim. Shfaqen deri në 100 ndryshimet e fundit në projekte dhe pozicione. Historia origjinale nuk ndryshohet.</p>';
        } else if (kind === "projects") {
          const rows = (data.projects || []).map(item => '<tr><td>' + esc(item.name) + '<div class="small muted">' + esc(item.location || "") + '</div></td><td>' + esc(item.client_name || "—") + '</td><td>' + esc(item.status || "—") + '</td><td>' + esc(item.contract?.title || (item.contractIssue ? "Kërkon kontroll" : "—")) + '</td></tr>').join("");
          area.innerHTML = '<h3>Projektet (' + esc(data.total) + ')</h3><div style="overflow:auto"><table class="table"><thead><tr><th>Projekti</th><th>Klienti</th><th>Statusi</th><th>Kontrata</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4">Nuk ka projekte.</td></tr>') + '</tbody></table></div><p class="small muted">Vetëm lexim. Nuk ndryshohen statuset, kontratat apo dukshmëria për punëtorët.</p>';
        } else {
          const rows = (data.positions || []).map(item => '<tr><td>' + esc(item.code || "—") + '</td><td>' + esc(item.name) + '</td><td>' + esc(item.category || "—") + '</td><td>' + esc(item.unit || "Mungon") + '</td><td>' + esc(item.is_active === false ? "Joaktiv" : "Aktiv") + '</td></tr>').join("");
          area.innerHTML = '<h3>Katalogu i pozicioneve (' + esc(data.total) + ')</h3><div style="overflow:auto"><table class="table"><thead><tr><th>Kodi</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Statusi</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">Nuk ka pozicione.</td></tr>') + '</tbody></table></div><p class="small muted">Vetëm lexim. Çmimet e kontratave nuk shfaqen dhe nuk ndryshohen.</p>';
        }
      })().catch(error => { area.textContent = error.message || "Gabim gjatë leximit."; }).finally(() => { registryButton.disabled = false; });
      return;
    }
    const goButton = event.target.closest("[data-evo-admin-go]");
    if (goButton) {
      event.preventDefault();
      event.stopPropagation();
      const page = goButton.getAttribute("data-evo-admin-go");
      const navButton = document.querySelector('#nav button[data-page="' + page + '"]');
      if (navButton) {
        navButton.click();
      } else {
        const view = document.getElementById("view");
        if (view) {
          const notice = document.createElement("div");
          notice.className = "notice";
          notice.textContent = "Ky modul ende nuk është i lidhur si faqe e veçantë në menynë aktuale. Nuk u krye asnjë ndryshim.";
          view.prepend(notice);
        }
      }
      return;
    }
    const preview = event.target.closest("#evoCorePreviewCommand");
    if (preview) {
      event.preventDefault();
      const area = document.getElementById("evoCoreCommandPreview");
      const command = parseSafeCommand(document.getElementById("evoCoreCommand")?.value);
      pendingCommand = null;
      if (!command) {
        area.textContent = "Komanda nuk njihet. Formati i lejuar: Ndrysho emrin e [modulit] në [emri i ri].";
        return;
      }
      area.textContent = "Duke lexuar konfigurimin aktual për parapamje…";
      (async () => {
        const provider = window.evoCoreGetSession;
        if (typeof provider !== "function") throw new Error("Sesioni nuk u inicializua.");
        const session = await provider();
        if (!session?.access_token) throw new Error("Sesioni ka skaduar. Hyr përsëri.");
        const response = await fetch("/api/admin-config", { method: "GET", cache: "no-store", headers: { Authorization: "Bearer " + session.access_token } });
        const current = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(current.error || "Konfigurimi nuk u lexua.");
        command.current = current.values?.modules?.admin_page_labels?.[command.page] || command.current;
        pendingCommand = command;
        area.innerHTML = '<div class="notice">Parapamje: <b>' + esc(command.current) + '</b> → <b>' + esc(command.label) + '</b><div class="small muted">Versioni aktual: ' + esc(current.revision || 0) + '. Ndryshohet vetëm etiketa e menusë së drejtorit.</div><button type="button" id="evoCoreApplyCommand" class="primary" style="margin-top:8px">Konfirmo dhe ruaj</button></div>';
      })().catch(error => { area.textContent = error.message || "Parapamja dështoi."; });
      return;
    }
    const apply = event.target.closest("#evoCoreApplyCommand");
    if (apply) {
      event.preventDefault();
      if (!pendingCommand || !confirm("A dëshiron ta ruash këtë ndryshim në konfigurimin e EVO CORE?")) return;
      apply.disabled = true;
      applySafeCommand(pendingCommand).then(result => {
        const area = document.getElementById("evoCoreCommandPreview");
        if (area) area.textContent = "Ndryshimi u ruajt. Versioni i ri: " + result.revision + ".";
        pendingCommand = null;
      }).catch(error => {
        const area = document.getElementById("evoCoreCommandPreview");
        if (area) area.textContent = error.message || "Ruajtja dështoi.";
      }).finally(() => { apply.disabled = false; });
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