const test = require("node:test");
const vm = require("node:vm");
const supabaseFetch = require("../api/lib/supabase-fetch");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("assets/app.js", "utf8");
const sw = fs.readFileSync("public-sw.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("assets/evo.css", "utf8");
const workerManage = fs.readFileSync("api/workers/manage.js", "utf8");

function createReportParser(positions) {
  const start = app.indexOf("const parseReportDescription=description=>");
  const end = app.indexOf("const applyDescriptionPositions=", start);
  assert.ok(start >= 0 && end > start, "description parser source exists");
  const context = {
    pos: positions,
    workerPositionLabel: p => p.name || p.code,
    normalizeReportText: value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sq").replace(/[^a-z0-9]+/g, " ").trim()
  };
  return vm.runInNewContext(app.slice(start, end) + ";parseReportDescription", context);
}


test("refresh drops stale responses before mutating the shared cache", () => {
  assert.match(app, /let refreshGeneration=0,refreshPromise=null,refreshRequested=false;/);
  assert.match(app, /async function refresh\(\)\{\s*if\(refreshPromise\)\{refreshRequested=true;return refreshPromise;\}/);
  assert.match(app, /async function performRefresh\(\)\{\s*const currentRefresh=\+\+refreshGeneration;/);
  assert.match(app, /if\(currentRefresh!==refreshGeneration\)return;\s*const \[projectsResult,positionsResult,reportsResult,itemsResult\]=baseResults;/);
  assert.match(app, /if\(currentRefresh!==refreshGeneration\)return;\s*cache\.installations=x\.orders/);
});

test("asynchronous panel setup is awaited by the router", () => {
  assert.match(app, /else if\(page==="materials"\)\{\s*await renderMaterialManagement\(\);/);
  assert.match(app, /if\(admin\(\)\)await loadDefaultContractSettings\(\);/);
});

test("intervention register exposes additional records instead of hiding after ten", () => {
  assert.match(app, /let priorityVisibleLimit=10;/);
  assert.match(app, /allVisibleTasks\.slice\(0,priorityVisibleLimit\)/);
  assert.match(app, /id="priorityShowMore"/);
  assert.match(app, /priorityVisibleLimit\+=10/);
});

test("finance rendering ignores stale generations and checks missing form nodes", () => {
  assert.match(app, /let financeRenderGeneration=0;/);
  assert.match(app, /const renderGeneration=\+\+financeRenderGeneration;/);
  assert.match(app, /if\(renderGeneration!==financeRenderGeneration\)return;/);
  assert.match(app, /Formularët financiarë nuk u krijuan saktë/);
});

test("service worker fetches versioned app assets before using offline cache", () => {
  assert.match(sw, /url\.pathname\.startsWith\("\/assets\/"\)/);
  assert.match(sw, /fetch\(request,\{cache:"no-store"\}\)/);
  assert.match(sw, /return cached\|\|Response\.error\(\)/);
  assert.match(html, /\/assets\/app\.js\?v=\d+/);
  assert.match(html, /\/assets\/evo\.css\?v=\d+/);
  assert.doesNotMatch(html, /<style\b/i);
  assert.ok(css.length > 150000, "external stylesheet should contain the preserved EVO styles");
});


test("mobile global header stays compact and preserves hidden notification state", () => {
  assert.ok(html.includes('<header class="top evo-global-header">'));
  assert.ok(html.includes("evo-header-brand-copy"));
  assert.ok(css.includes("@media(max-width:650px)"));
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr) auto!important"));
  assert.ok(css.includes("#enablePushBtn.evo-notification-button:not(.hidden)"));
  assert.ok(css.includes("#evoProfileButton"));
  assert.ok(css.includes("#app>.main>header.evo-global-header #rolepill{display:none!important}"));
  assert.ok(css.includes("#topUser,"));
  assert.ok(css.includes(".evo-top-user-compat{display:none!important}"));
  assert.ok(css.includes("EVO global header — single source of truth"));
  assert.ok(css.includes("FINAL MOBILE/SCROLL BACKGROUND REMOVAL"));
  assert.ok(!css.includes("upload.wikimedia.org/wikipedia/commons/3/36/Flag_of_Albania.svg"));
  assert.ok(!css.includes('body::after{content:"";position:fixed'));
  assert.ok(!css.includes("#evo-flag-watermark{position:fixed"));
  assert.ok(css.includes("body::before,body::after"));
  assert.ok(css.includes("#evo-flag-watermark,#evo-eagle-watermark"));
  assert.ok(!css.includes("Worker header rebuilt from the approved reference"));
  assert.ok(html.includes("/assets/evo.css?v=9"));
  assert.ok(html.includes("/assets/app.js?v=86"));
  assert.ok(sw.includes("evo-shell-v35"));
  assert.match(app, /\.filter\(i=>i\.position_id\|\|i\.quantityRaw\|\|i\.unit\)/);
  assert.match(app, /if\(unit\)\{input\.value=unit;input\.readOnly=true;/);
  assert.match(app, /Njësia plotësohet automatikisht/);
});

test("worker catalog uses clear contract meanings and safe product matching",()=>{
 assert.match(app,/Montimi i kanaletave plastike — 4 × 4 cm/);
 assert.match(app,/Futja e kabllit optik me tërheqje në gypa — 1–12 fije/);
 assert.match(app,/Montimi i Patch Panel — 12 fije/);
 assert.match(app,/const workerPositionSearch=p=>/);
 assert.match(app,/const productCount=m\?null:line\.match/);
 assert.match(app,/candidateIds:candidates\.map\(x=>x\.id\)/);
 assert.match(app,/const normalizeSearch=value=>String\(value\|\|\"\"\)/);
 assert.match(app,/nuk e zgjodhi pozicionin e kabllit/);
});

test("isolated Preview login explains that real-account auth is disabled",()=>{
 const loginApi=fs.readFileSync("api/workers/manage.js","utf8");
 assert.match(loginApi,/preview-disabled\.invalid/);
 assert.match(loginApi,/PREVIEW_DISABLED_NO_DATABASE/);
 assert.match(loginApi,/ambient testues i Preview/);
 assert.match(loginApi,/hyrja me llogarinë reale është çaktivizuar/i);
});

test("every active worker position has a short readable label",()=>{
 const block=app.slice(app.indexOf("const workerPositionLabel=p=>"),app.indexOf("const workerPositionSearch=p=>"));
 const namesStart=block.indexOf("const names={")+12;
 const namesEnd=block.indexOf("\n  };",namesStart);
 assert.ok(namesStart>=12&&namesEnd>namesStart,"worker label map exists");
 const namesText=block.slice(namesStart,namesEnd);
 const labels=Object.fromEntries([...namesText.matchAll(/"([^"]+)":"([^"]+)"/g)].map(m=>[m[1],m[2]]));
 const activeCodes=["1","10","11","12","13","14","15","16","17","18","19.1","19.2","19.3","2","20.1","20.2","21","22","23.1","23.2","23.4","24.1","24.2","25","26.1","26.2","27.1","27.2","27.3","28","29.1","29.2","29.3","3","30.2","30.3","31.2","31.3","32","33.1","33.2","34.1","34.2","35.1","35.2","36","37","38","39","4","40","41","42","44","45","46","48.1","48.2","5","6","7","8","9"];
 for(const code of activeCodes){
  assert.ok(labels[code], "missing worker label for "+code);
  assert.ok(labels[code].length<=70, "worker label too long for "+code);
  assert.doesNotMatch(labels[code],/LOT4-/);
 }
});

test("inactive legacy positions are excluded from worker report selection and matching",()=>{
 assert.ok(app.includes('.from("work_positions").select("id,name,unit,code,qualification_position_id,is_active")'));
 assert.ok(app.includes('reportPositionOptions=projectId=>pos.filter(p=>p.is_active!==false'));
 assert.ok(app.includes('byCode=code=>pos.find(p=>p.is_active!==false'));
 assert.ok(app.includes('const ranked=pos.filter(x=>x.is_active!==false).map'));
});


test("description parser splits channel and splice and prices splice by fiber count",()=>{
 const positions=[
  {id:"channel",code:"LOT4-19.3",name:"Kanaleta 4x4",unit:"m",is_active:true},
  {id:"splice",code:"LOT4-41",name:"Spajsimi i fijeve",unit:"fije",is_active:true},
  {id:"fdb",code:"LOT4-39",name:"FDB",unit:"copë",is_active:true},
  {id:"duct",code:"LOT4-29.1",name:"Kabllo në gyp",unit:"metër",is_active:true},
  {id:"inside",code:"LOT4-31.1",name:"Kabllo brenda",unit:"metër",is_active:true},
  {id:"aerial",code:"LOT4-32",name:"Kabllo ajrore",unit:"metër",is_active:true},
  {id:"patch",code:"LOT4-34.1",name:"Patch Panel 12f",unit:"copë",is_active:true}
 ];
 const parse=createReportParser(positions);
 const result=Array.from(parse("Kemi montu kanaleta 8m 4x4 dhe 1 xhunt 24f"),x=>({
  code:positions.find(p=>p.id===x.position_id)?.code||null,quantity:x.quantity,unit:x.unit,ambiguous:Boolean(x.ambiguous)
 }));
 assert.deepEqual(result,[
  {code:"LOT4-19.3",quantity:8,unit:"m",ambiguous:false},
  {code:"LOT4-41",quantity:24,unit:"fije",ambiguous:false}
 ]);
});

test("description parser recognizes shorthand splice fibers and multiple products",()=>{
 const positions=[
  {id:"fdb",code:"LOT4-39",name:"FDB",unit:"copë",is_active:true},
  {id:"splice",code:"LOT4-41",name:"Spajsimi",unit:"fije",is_active:true}
 ];
 const parse=createReportParser(positions);
 const first=Array.from(parse("spajs 24f"),x=>({code:positions.find(p=>p.id===x.position_id)?.code,quantity:x.quantity,unit:x.unit}));
 assert.deepEqual(first,[{code:"LOT4-41",quantity:24,unit:"fije"}]);
 const second=Array.from(parse("5 FDB dhe 1 xhunt 24f"),x=>({code:positions.find(p=>p.id===x.position_id)?.code,quantity:x.quantity,unit:x.unit}));
 assert.deepEqual(second,[{code:"LOT4-39",quantity:5,unit:"copë"},{code:"LOT4-41",quantity:24,unit:"fije"}]);
});

test("description parser does not guess cable installation method from FLET 12f alone",()=>{
 const positions=[
  {id:"duct",code:"LOT4-29.1",name:"Kabllo në gyp",unit:"metër",is_active:true},
  {id:"inside",code:"LOT4-31.1",name:"Kabllo brenda",unit:"metër",is_active:true},
  {id:"aerial",code:"LOT4-32",name:"Kabllo ajrore",unit:"metër",is_active:true},
  {id:"patch",code:"LOT4-34.1",name:"Patch Panel 12f",unit:"copë",is_active:true}
 ];
 const result=Array.from(createReportParser(positions)("Kabllo 1800m FLET 12f"),x=>x);
 assert.equal(result.length,1);
 assert.equal(result[0].ambiguous,true);
 assert.equal(result[0].quantity,1800);
 assert.ok(result[0].candidateIds.includes("duct"));
 assert.ok(result[0].candidateIds.includes("inside"));
 assert.ok(result[0].candidateIds.includes("aerial"));
 assert.ok(!result[0].candidateIds.includes("patch"));
});

test("worker API imports the shared Supabase fetch wrapper as a function",()=>{
 assert.match(workerManage,/const supabaseFetch = require\("\.\.\/lib\/supabase-fetch"\);/);
 assert.doesNotMatch(workerManage,/const \{\s*supabaseFetch\s*\} = require/);
});

test("Supabase profile GET retries a transient network failure once",async()=>{
 let calls=0;
 const request=supabaseFetch(1000,async(_input,init)=>{
  calls++;
  assert.ok(init.signal);
  if(calls===1)throw new TypeError("fetch failed");
  return {ok:true,status:200};
 });
 const response=await request("https://supabase.example/rest/v1/profiles",{method:"GET"});
 assert.equal(calls,2);
 assert.equal(response.status,200);
});

test("Supabase login POST is not retried after a network failure",async()=>{
 let calls=0;
 const request=supabaseFetch(1000,async()=>{calls++;throw new TypeError("fetch failed")});
 await assert.rejects(request("https://supabase.example/auth/v1/token",{method:"POST"}),/fetch failed/);
 assert.equal(calls,1);
});


test("plain shtrirje FLET 12f maps to aerial cable position 32, not Patch Panel",()=>{
 const positions=[
  {id:"duct",code:"LOT4-29.1",name:"Kabllo optike në gyp",unit:"metër",is_active:true},
  {id:"inside",code:"LOT4-31.1",name:"Kabllo brenda",unit:"metër",is_active:true},
  {id:"aerial",code:"LOT4-32",name:"Shtrirja ajrore 1-72 fije",unit:"metër",is_active:true},
  {id:"patch",code:"LOT4-34.1",name:"Patch Panel 12f",unit:"copë",is_active:true}
 ];
 const result=Array.from(createReportParser(positions)("Jan shtrir 1800m FLET 12f"),x=>({
  code:positions.find(p=>p.id===x.position_id)?.code||null,quantity:x.quantity,unit:x.unit,ambiguous:Boolean(x.ambiguous)
 }));
 assert.deepEqual(result,[{code:"LOT4-32",quantity:1800,unit:"metër",ambiguous:false}]);
});

test("invalid refresh token clears only the local stale session",()=>{
 assert.match(app,/refresh_token_not_found|invalid_refresh_token/);
 assert.match(app,/signOut\(\{scope:"local"\}\)/);
 assert.match(app,/Sesioni u prish gjatë rifreskimit/);
});


test("director daily summary preserves position IDs/codes and does not count missing quantities as zero",()=>{
 const start=app.indexOf("function directorTodayWorkSummaryHtml(){");
 const end=app.indexOf("function directorPremiumSummaryHtml(){",start);
 assert.ok(start>=0&&end>start,"director summary source exists");
 const context={
  cache:{
   reports:[{id:"r1",report_date:"2026-12-02",worker_id:"w1",project_id:"p1",status:"pending",created_at:"2026-12-02T08:00:00Z"}],
   items:[
    {id:"i1",report_id:"r1",position_id:"pos-a",quantity:3,unit:"m"},
    {id:"i2",report_id:"r1",position_id:"pos-b",quantity:5,unit:"m"},
    {id:"i3",report_id:"r1",position_id:"pos-a",quantity:null,unit:"m"}
   ],
   positions:[
    {id:"pos-a",code:"32.0",name:"Kabllo optike",unit:"m"},
    {id:"pos-b",code:"33.0",name:"Kabllo optike",unit:"m"}
   ],historyPositions:[],profiles:[{id:"w1",full_name:"Punëtor Test"}],projects:[{id:"p1",name:"Projekt Test"}]
  },
  reportArchiveToday:()=> "2026-12-02",
  esc:value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"),
  refresh:()=>{}
 };
 const summary=vm.runInNewContext("("+app.slice(start,end).trim()+")",context);
 const html=summary();
 assert.ok(html.includes("Pozicione</small><b>2</b>"));
 assert.ok(html.includes("32.0 · Kabllo optike"));
 assert.ok(html.includes("33.0 · Kabllo optike"));
 assert.ok(html.includes("Rreshta me sasi të lexueshme: <b>2</b>"));
 assert.ok(html.includes("Sasia mungon"));
});


test("mobile installation values wrap inside cards and bottom navigation labels stay compact",()=>{
 assert.match(css,/EVO mobile polish: prevent long status\/client values from escaping their cards/);
 assert.match(css,/#app \.evo-install-data-cell>b\{[^}]*white-space:normal!important;overflow-wrap:anywhere!important;word-break:break-word!important/);
 assert.match(css,/#evoMobileNav button span:last-child\{[^}]*white-space:normal!important/);
 assert.match(html,/<span>Instalim<\/span>/);
 assert.match(html,/<span>Interv\.<\/span>/);
 assert.match(html,/<span>Menu<\/span>/);
 assert.match(html,/assets\/evo\.css\?v=9/);
 assert.match(sw,/evo-shell-v35/);
});


test("short labels are applied only to mobile navigation; desktop sidebar remains clear",()=>{
 const start=html.indexOf('<nav id="evoMobileNav"');
 const end=html.indexOf('</nav>',start);
 const mobile=html.slice(start,end);
 assert.match(mobile,/<span>Instalim<\/span>/);
 assert.match(mobile,/<span>Interv\.<\/span>/);
 assert.match(mobile,/<span>Raport<\/span>/);
 assert.match(mobile,/<span>Projekt<\/span>/);
 assert.match(mobile,/<span>Menu<\/span>/);
 assert.doesNotMatch(mobile,/<span>Intervenimet<\/span>|<span>Projektet<\/span>|<span>Më shumë<\/span>/);
 const sideStart=html.indexOf('<nav class="nav" id="nav">');
 const sideEnd=html.indexOf('</nav>',sideStart);
 const sidebar=html.slice(sideStart,sideEnd);
 assert.match(sidebar,/<span>Instalimet<\/span>/);
 assert.match(sidebar,/<span>Intervenimet<\/span>/);
 assert.match(sidebar,/<span>Projektet<\/span>/);
});
