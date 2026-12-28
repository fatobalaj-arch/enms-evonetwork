const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("assets/evo-one.css", "utf8");

test("login displays the complete work-terms document before authentication", () => {
  assert.ok(html.includes('class="evo-terms-paper"'));
  assert.ok(html.includes("KUSHTET E PUNËS"));
  for (const section of ["ORARI I PUNËS","DETYRAT DHE PËRGJEGJËSITË","DISIPLINA DHE ANGAZHIMET","PAJISJET E PUNËS","AUTOMJETET","RAPORTIMI I PROBLEMEVE","MUNGESAT","DISPOZITAT PËRFUNDIMTARE"]) {
    assert.ok(html.includes(section), "missing terms section: " + section);
  }
});

test("login requires explicit acceptance before submitting username and password", () => {
  assert.match(html, /id="acceptWorkTerms"[^>]*type="checkbox"/);
  assert.doesNotMatch(html, /id="acceptWorkTerms"[^>]*required/);
  assert.ok(html.includes("I kam lexuar dhe pranoj kushtet."));
  assert.ok(html.indexOf('id="acceptWorkTerms"') < html.indexOf('id="loginSubmit"'));
  assert.ok(html.includes('id="email" name="username"'));
  assert.ok(html.includes('id="password" name="password"'));
  assert.ok(html.includes('id="loginSubmit" class="primary login-submit"'));
});

test("login uses a dark red-and-black responsive style without the flag watermark", () => {
  assert.ok(css.includes("#auth.evo-auth-shell"));
  assert.ok(css.includes("body:has(#auth.evo-auth-shell:not(.hidden)) #evo-flag-watermark{display:none!important}"));
  assert.ok(css.includes("@media(max-width:700px)"));
  assert.ok(css.includes(".evo-terms-viewport"));
});

test("work terms acceptance is stored once per version and verified server-side", () => {
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  const app = fs.readFileSync("assets/app.js", "utf8");
  assert.ok(api.includes('body.action==="work_terms_status"'));
  assert.ok(api.includes('body.action==="accept_work_terms"'));
  assert.ok(api.includes('evo_work_terms_acceptances'));
  assert.ok(api.includes('termsVersion="2026-12-13-v1"'));
  assert.ok(app.includes('JSON.stringify({action:"work_terms_status"})'));
  assert.ok(app.includes('JSON.stringify({action:"accept_work_terms"})'));
  assert.ok(app.includes('if(!termsStatus.accepted)'));
  assert.ok(app.includes('async function startSession(s)'));
  assert.ok(app.includes('authMessage("Duhet t’i lexosh dhe pranosh kushtet e punës përpara hyrjes.",true)'));
});


test("login performs work-terms verification only once in the shared session startup", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const loginStart = app.indexOf('$("loginform").onsubmit=');
  const loginEnd = app.indexOf("// Submit once if the worker tapped login", loginStart);
  const loginHandler = app.slice(loginStart, loginEnd);
  const sessionStart = app.indexOf("async function startSession(s)");
  const sessionEnd = app.indexOf("async function start(s)", sessionStart);
  const sessionStartup = app.slice(sessionStart, sessionEnd);
  assert.ok(loginStart >= 0 && loginEnd > loginStart);
  assert.doesNotMatch(loginHandler, /work_terms_status|accept_work_terms/);
  assert.equal((sessionStartup.match(/action:"work_terms_status"/g) || []).length, 1);
  assert.equal((sessionStartup.match(/action:"accept_work_terms"/g) || []).length, 1);
});

test("printable acceptance evidence includes the exact accepted terms content", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const print = app.slice(app.indexOf("function printWorkTermsEvidence()"), app.indexOf("async function renderWorkerGuidelinesAdmin()"));
  assert.ok(print.includes("Përmbajtja e dokumentit që është pranuar"));
  for (const section of ["ORARI I PUNËS","DETYRAT DHE PËRGJEGJËSITË","DISIPLINA DHE ANGAZHIMET","PAJISJET E PUNËS","AUTOMJETET","RAPORTIMI I PROBLEMEVE","MUNGESAT","DISPOZITAT PËRFUNDIMTARE"]) {
    assert.ok(print.includes(section), "missing accepted terms section: " + section);
  }
  assert.ok(print.includes("PRANUAR"));
  assert.ok(print.includes("PA DËSHMI"));
  assert.ok(print.includes("width:100%;max-width:100%"));
  assert.ok(print.includes("main.paper{display:block;width:100%;max-width:210mm"));
  assert.ok(print.includes("@media print{html,body{width:100%;max-width:none"));
  assert.ok(print.includes("window.screen?.availWidth"));
  assert.ok(print.includes("resizeTo"));
  assert.ok(print.includes("width:100vw!important"));
});

test("work-terms acceptance evidence has a dedicated administrator-only navigation page", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const html = fs.readFileSync("index.html", "utf8");
  const termsPage = app.slice(app.indexOf('}else if(page==="terms"){'), app.indexOf('}else if(page==="reports"){'));
  assert.ok(html.includes('<button data-page="terms">'));
  assert.match(app, /const evoAdminOnlyPages=new Set\(\[[^\]]*"terms"/);
  assert.match(termsPage, /if\(!admin\(\)\).*return/);
  assert.ok(termsPage.includes('id="workTermsEvidence"'));
  assert.ok(termsPage.includes('workTermsEvidenceRefresh'));
  assert.ok(termsPage.includes('workTermsEvidencePrint'));
  assert.ok(termsPage.includes("await renderWorkTermsEvidence()"));
  assert.ok(!app.slice(app.indexOf('}else if(page==="workers"){'), app.indexOf('}else if(page==="terms"){')).includes('id="workTermsEvidence"'));
  assert.ok(css.includes("Admin worker management: prevent action controls"));
});


test("mobile report archive cards fit the viewport and keep all report fields readable", () => {
  const css = fs.readFileSync("assets/evo-one.css", "utf8");
  assert.ok(css.includes("#app #view .report-list"));
  assert.ok(css.includes("tr.report-row"));
  assert.ok(css.includes("content:attr(data-label)"));
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr)"));
  assert.ok(css.includes("#evoMobileNav button{min-height:48px"));
});


test("worker account controls use delegated click handling rather than inline globals", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const table = app.slice(app.indexOf("function workerTable()"), app.indexOf("function openWorkerAbsences("));
  const page = app.slice(app.indexOf('}else if(page==="workers"){'), app.indexOf('}else if(page==="terms"){'));
  for (const action of ["edit", "absences", "password", "toggle"]) {
    assert.ok(table.includes('data-worker-action="'+action+'"'), "missing worker action: "+action);
  }
  assert.ok(page.includes('v.querySelector(".worker-table")'));
  assert.ok(page.includes('workerActionRoot.addEventListener("click"'));
  assert.ok(page.includes('button.dataset.active==="true"'));
  assert.doesNotMatch(table, /onclick="(?:editWorker|openWorkerAbsences|resetWorkerPassword|toggleWorker)/);
});

test("payroll loads worker absences and monthly absence archives before rendering", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const start = app.indexOf('}else if(financeSection==="payroll"){');
  const end = app.indexOf('let dashboardOpenDetail=', start);
  const payroll = app.slice(start, end);
  assert.ok(payroll.includes('db.from("evo_worker_absences").select("*")'));
  assert.ok(payroll.includes('db.from("evo_worker_absence_monthly_closeouts").select("*")'));
  assert.ok(payroll.includes("const workerAbsences=absenceRowsRead.data||[]"));
  assert.ok(payroll.includes("const workerAbsenceArchives=absenceArchivesRead.data||[]"));
  assert.ok(payroll.includes("const workerAbsenceLoadError="));
  assert.ok(payroll.indexOf("const workerAbsences=") < payroll.indexOf("const activeMonthAbsences="));
  assert.ok(payroll.indexOf("const workerAbsenceArchives=") < payroll.indexOf("const absenceMonthIsArchived="));
});

test("worker list actions preserve boolean state and can reactivate inactive accounts", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const api = fs.readFileSync("api/workers/manage.js", "utf8");
  const workerList = app.slice(app.indexOf("function workerTable()"), app.indexOf("function openWorkerAbsences("));
  const toggle = app.slice(app.indexOf("async function toggleWorker("), app.indexOf("async function deleteWorker("));
  assert.ok(workerList.includes("Ndrysho emrin"));
  assert.ok(workerList.includes("Mungesat"));
  assert.ok(workerList.includes("Ndrysho fjalëkalimin"));
  assert.ok(workerList.includes("Rikthe në listë"));
  assert.equal(workerList.split("Çaktivizo llogarinë").length - 1, 1);
  assert.ok(workerList.includes("Çaktivizo llogarinë"));
  assert.ok(workerList.includes("is_active===false?'true':'false'"));
  assert.ok(toggle.includes('typeof active!=="boolean"'));
  assert.ok(toggle.includes("is_active:active"));
  assert.doesNotMatch(toggle, /active==="true"/);
  assert.ok(api.includes('if(body.action==="toggle_worker")'));
  assert.ok(api.includes('.update({is_active}).eq("id",id)'));
  assert.ok(api.includes("history_preserved:true"));
});


test("session startup bounds work-terms requests and the initial profile read", () => {
  const app = fs.readFileSync("assets/app.js", "utf8");
  const start = app.indexOf("async function startSession(s)");
  const end = app.indexOf("async function start(s)", start);
  const sessionStartup = app.slice(start, end);
  assert.ok(sessionStartup.includes("const fetchSessionStep=async(action,timeoutMs=15000)=>"));
  assert.ok(sessionStartup.includes("signal:controller.signal"));
  assert.ok(sessionStartup.includes('fetchSessionStep("work_terms_status")'));
  assert.ok(sessionStartup.includes('fetchSessionStep("accept_work_terms")'));
  assert.ok(sessionStartup.includes("Promise.race(["));
  assert.ok(sessionStartup.includes("12000"));
  assert.ok(sessionStartup.includes("finally{clearTimeout(profileTimer)}"));
});
