(() => {
  "use strict";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const statusLabel = status => status === "pass" ? "Në rregull" : status === "warning" ? "Kërkon vëmendje" : "Gabim";
  const statusClass = status => status === "pass" ? "green" : status === "warning" ? "amber" : "red";
  let checking = false;

  async function openPanel(button, updateHistory = true) {
    if (button) button.classList.add("active");
    document.querySelectorAll("#nav button[data-page]").forEach(item => item.classList.toggle("active", item.dataset.page === "core"));
    const title = document.getElementById("topTitle");
    const view = document.getElementById("view");
    if (!view) return;
    if (title) title.textContent = "EVO CORE";
    if (updateHistory) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("page", "core");
        history.pushState({ evoPage: "core" }, "", url.pathname + url.search + url.hash);
      } catch (_) {}
    }
    view.innerHTML = '<section class="card"><h2>🧠 EVO CORE</h2><p>Po kontrollohet gjendja e moduleve dhe databazës…</p></section>';
    await refreshPanel();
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
      const rows = checks.map(item => '<article class="card" style="margin:0;padding:13px"><div class="row" style="justify-content:space-between;gap:8px"><b>' + esc(item.label) + '</b><span class="pill ' + statusClass(item.status) + '">' + statusLabel(item.status) + '</span></div><div class="small muted" style="margin-top:7px">' + esc(item.message) + '</div>' + (item.count !== null && item.count !== undefined ? '<div class="stat" style="font-size:22px">' + esc(item.count) + '</div>' : '') + '</article>').join("");
      view.innerHTML = '<section class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2 style="margin:0 0 6px">🧠 EVO CORE</h2></div><button type="button" id="evoCoreRefresh">↻ Kontrollo përsëri</button></div><div class="grid" style="margin-top:18px"><div class="card" style="margin:0"><div class="stat">' + esc(summary.total ?? 0) + '</div><div class="statlabel">Kontrolle</div></div><div class="card" style="margin:0"><div class="stat">' + esc(summary.passed ?? 0) + '</div><div class="statlabel">Në rregull</div></div><div class="card" style="margin:0"><div class="stat">' + esc(summary.failed ?? 0) + '</div><div class="statlabel">Gabime</div></div><div class="card" style="margin:0"><div class="stat">' + esc(summary.warnings ?? 0) + '</div><div class="statlabel">Paralajmërime</div></div></div><p class="small muted" style="margin-top:12px">Kontrolli i fundit: ' + esc(data.generatedAt || "—") + ' · Modaliteti: vetëm-lexim</p></section><section class="card"><h3>Gjendja e moduleve</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px">' + rows + '</div></section><section class="card"><h3>Politika e sigurisë</h3><p class="muted">' + esc(data.repairPolicy?.note || "Asnjë ndryshim automatik nuk lejohet.") + '</p><span class="pill green">Të dhënat nuk ndryshohen nga ky kontroll</span></section>';
    } catch (error) {
      view.innerHTML = '<section class="card"><h2>🧠 EVO CORE</h2><div class="notice error">' + esc(error.message || "Gabim gjatë kontrollit.") + '</div><button type="button" id="evoCoreRetry">Provo përsëri</button></section>';
    } finally {
      checking = false;
    }
  }

  // Delegated capture listener survives every panel re-render and mobile taps.
  document.addEventListener("click", event => {
    const refresh = event.target.closest("#evoCoreRefresh, #evoCoreRetry");
    if (refresh) {
      event.preventDefault();
      event.stopPropagation();
      refreshPanel();
      return;
    }
    const navButton = event.target.closest('#nav button[data-page="core"]');
    if (!navButton) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    document.getElementById("sidebar")?.classList.remove("open");
    document.getElementById("app")?.classList.remove("menu-open");
    document.body.style.overflow = "";
    openPanel(navButton);
  }, true);

  window.evoCoreOpenPanel = () => openPanel(null, false);
})();