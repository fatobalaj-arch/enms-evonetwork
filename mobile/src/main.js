import { createClient } from "@supabase/supabase-js";
import { BackgroundGeolocation } from "@capgo/background-geolocation";
import "./style.css";

const API_BASE = import.meta.env.VITE_EVO_API_BASE || "https://enms-evonetwork-git-feature-evo-gps-foundation-evonetwork.vercel.app";
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://nuuwdhqifawprtdcghkz.supabase.co";
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_-pYlC7eWmxmMNS1EBWa5DQ_2lWqHt8O";
const db = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.querySelector("#app");
let accessToken = null;
let profile = null;
let tracking = false;

app.innerHTML = `
  <header><div class="brand">EVO <span>GPS</span></div><small>Lokacioni i punës · 08:00–17:00</small></header>
  <main>
    <section class="panel" id="loginPanel">
      <h1>Hyr në EVO</h1>
      <p>Ky aplikacion ndan lokacionin vetëm pas pëlqimit tënd të qartë.</p>
      <form id="loginForm">
        <label>Emri i punëtorit ose emaili<input id="identity" autocomplete="username" required></label>
        <label>Fjalëkalimi<input id="password" type="password" autocomplete="current-password" required></label>
        <button class="primary" type="submit">Hyr</button>
      </form>
    </section>
    <section class="panel hidden" id="workerPanel">
      <h1 id="welcome">EVO GPS</h1>
      <div class="notice">Kur GPS-i është aktiv, telefoni tregon njoftimin e përdorimit të lokacionit. Ndarja bëhet në prapavijë edhe kur aplikacioni largohet nga lista e aplikacioneve të fundit në Android. Në iPhone, mbyllja me forcë mund ta ndërpresë shërbimin.</div>
      <p id="status">GPS nuk është aktivizuar.</p>
      <button id="startBtn" class="primary">Pranoj dhe aktivizo GPS-in</button>
      <button id="stopBtn" class="danger" disabled>Ndalo dhe tërhiq pëlqimin</button>
      <button id="logoutBtn" class="secondary">Dil nga llogaria</button>
    </section>
    <div id="message" role="status" aria-live="polite"></div>
  </main>
`;

const $ = (id) => document.getElementById(id);
function message(text, error = false) {
  $("message").textContent = text;
  $("message").className = error ? "error" : "success";
}
function localMinutes() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Belgrade", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date());
  return Number(parts.find(p => p.type === "hour").value) * 60 +
    Number(parts.find(p => p.type === "minute").value);
}
function inWorkHours() {
  const m = localMinutes();
  return m >= 480 && m < 1020;
}
async function api(path, body, token = accessToken) {
  let response;
  try {
    response = await fetch(API_BASE + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {})
      },
      body: JSON.stringify(body),
      cache: "no-store"
    });
  } catch (networkError) {
    throw new Error("Nuk u lidh me serverin e testimit EVO. Kontrollo internetin ose provo pas rifreskimit.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Gabim në shërbimin EVO.");
  return result;
}

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const login = await api("/api/workers/manage", {
      action: "login",
      identity: $("identity").value.trim(),
      password: $("password").value
    }, null);
    accessToken = login.session.access_token;
    await db.auth.setSession({
      access_token: login.session.access_token,
      refresh_token: login.session.refresh_token
    });
    const result = await api("/api/workers/manage", { action: "get_my_profile" });
    profile = result.profile;
    if (profile.role !== "worker") throw new Error("Aplikacioni GPS është për llogaritë e punëtorëve.");
    $("welcome").textContent = "Përshëndetje, " + (profile.full_name || "punëtor");
    $("loginPanel").classList.add("hidden");
    $("workerPanel").classList.remove("hidden");
    $("status").textContent = "GPS është joaktiv. Aktivizoje vetëm kur je në punë.";
    message("U kyçe me sukses.");
  } catch (error) {
    message(error.message, true);
  } finally {
    button.disabled = false;
  }
});

$("startBtn").addEventListener("click", async () => {
  if (!inWorkHours()) {
    message("GPS mund të aktivizohet vetëm nga ora 08:00 deri në 17:00.", true);
    return;
  }
  if (!confirm("A pranon që EVO të marrë lokacionin tënd çdo 2 orë gjatë orarit të punës, edhe kur aplikacioni është në prapavijë?")) return;
  $("startBtn").disabled = true;
  try {
    const permissions = await BackgroundGeolocation.requestPermissions({ permissions: ["location", "backgroundLocation", "notification"] });
    if (permissions.location !== "granted" || !["granted", "always"].includes(permissions.backgroundLocation)) {
      throw new Error("Leja për lokacion në prapavijë nuk është dhënë. Kontrollo cilësimet e telefonit.");
    }
    const consent = await api("/api/location", { action: "consent", granted: true });
    if (!consent.native_token) throw new Error("Serveri nuk krijoi kredencialin e sigurt GPS.");
    await BackgroundGeolocation.start({
      backgroundTitle: "EVO GPS aktiv",
      backgroundMessage: "EVO po ndan lokacionin tënd të punës. Prek për ta menaxhuar.",
      requestPermissions: false,
      stale: false,
      distanceFilter: 0,
      minIntervalMs: 2 * 60 * 60 * 1000,
      url: API_BASE + "/api/location/native",
      headers: { Authorization: "Bearer " + consent.native_token }
    }, (location, error) => {
      if (error) message("GPS: " + (error.message || error.code), true);
      else if (location) $("status").textContent = "GPS aktiv · përditësimi i fundit: " + new Date(location.time || Date.now()).toLocaleString("sq-AL");
    });
    tracking = true;
    $("status").textContent = "GPS aktiv në prapavijë. Dërgimi bëhet çdo 2 orë.";
    $("startBtn").disabled = true;
    $("stopBtn").disabled = false;
    message("Pëlqimi u regjistrua dhe GPS-i u aktivizua.");
  } catch (error) {
    await api("/api/location", { action: "consent", granted: false }).catch(() => {});
    message(error.message, true);
    $("startBtn").disabled = false;
  }
});

$("stopBtn").addEventListener("click", async () => {
  if (!confirm("A dëshiron ta ndalosh GPS-in dhe ta tërheqësh pëlqimin?")) return;
  $("stopBtn").disabled = true;
  try {
    await BackgroundGeolocation.stop();
    await api("/api/location", { action: "consent", granted: false });
    tracking = false;
    $("status").textContent = "GPS është ndalur. Pëlqimi është tërhequr.";
    $("startBtn").disabled = false;
    message("GPS u ndal.");
  } catch (error) {
    message(error.message, true);
    $("stopBtn").disabled = false;
  }
});

$("logoutBtn").addEventListener("click", async () => {
  if (tracking) {
    message("Ndalo fillimisht GPS-in dhe tërhiq pëlqimin.", true);
    return;
  }
  await db.auth.signOut();
  accessToken = null;
  profile = null;
  $("workerPanel").classList.add("hidden");
  $("loginPanel").classList.remove("hidden");
  $("password").value = "";
  message("Dole nga llogaria.");
});
