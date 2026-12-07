
document.addEventListener("click",e=>{const button=e.target.closest("#loginSubmit");if(!button)return;e.preventDefault();if(typeof window.evoLoginNow==="function")window.evoLoginNow();},true);
window.evoLoginNow=()=>{
 const form=document.getElementById("loginform"),box=document.getElementById("authmsg"),button=document.getElementById("loginSubmit");
 if(!form)return;
 if(typeof form.onsubmit!=="function"||!window.supabase){
  if(box)box.innerHTML='<div class="notice error">Shërbimi i hyrjes ende po inicializohet. Prit pak sekonda dhe provo përsëri. Nëse vazhdon, rifresko faqen.</div>';
  return;
 }
 if(!form.reportValidity())return;
 if(button&&button.disabled)return;
 form.requestSubmit();
};
const ensureEvoServiceWorker=()=>{
 if(!("serviceWorker" in navigator))throw new Error("Service worker nuk mbështetet.");
 if(!window.__evoSwRegistrationPromise){
  window.__evoSwRegistrationPromise=navigator.serviceWorker.register("/public-sw.js",{scope:"/",updateViaCache:"none"})
   .catch(error=>{window.__evoSwRegistrationPromise=null;throw error;});
 }
 return window.__evoSwRegistrationPromise;
};
const bootEvoApp=()=>{
  if(window.__evoBootStarted)return;
  window.__evoBootStarted=true;
 // Register the service worker for offline support and push notifications.
 // Version checks are not polled by the app; updates are picked up on a normal
 // user-initiated app load, without background refresh timers.
 if("serviceWorker" in navigator){
  ensureEvoServiceWorker().catch(error=>console.warn("[EVO SW] Regjistrimi dështoi; aplikacioni vazhdon normalisht.",error));
 }

 // Keep the login screen visible while the authentication library loads.
 const initialAuth=document.getElementById("auth"),initialApp=document.getElementById("app");
 if(initialAuth&&initialApp&&initialApp.classList.contains("hidden"))initialAuth.classList.remove("hidden");
 // Always intercept the login form before loading Supabase from a CDN.
 // If the library/startup fails, the browser must not submit the form natively
 // and reload the page, which looks like a failed login with a blank reset.
 const loginFormGuard=e=>{
  if(e.target?.id!=="loginform")return;
  e.preventDefault();
  if(typeof e.target.onsubmit!=="function"||!window.supabase){
   const box=document.getElementById("authmsg");
   if(box)box.innerHTML='<div class="notice error">Hyrja nuk është inicializuar ende. Biblioteka e autentikimit nuk u ngarkua. Rifresko faqen pas pak; nuk u fshi asnjë e dhënë.</div>';
  }
 };
 document.addEventListener("submit",loginFormGuard,true);
 let supabaseSource=0, libraryTimer=null, libraryAttempt=0, appStarted=false;
 const clearLibraryTimer=()=>{if(libraryTimer){clearTimeout(libraryTimer);libraryTimer=null;}};
 const loadTimeoutMs=6500;
 // Prefer the stable SDK version already supported by this project, with independent CDN fallbacks.
 // The final ESM fallback exposes the same createClient API if a UMD endpoint is blocked.
 const supabaseSources=[
  {url:"/vendor/supabase.js",kind:"umd"},
  {url:"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/dist/umd/supabase.js",kind:"umd"},
  {url:"https://unpkg.com/@supabase/supabase-js@2.57.0/dist/umd/supabase.js",kind:"umd"},
  {url:"https://esm.sh/@supabase/supabase-js@2.57.0?bundle",kind:"esm"}
 ];
 const showLibraryError=(error)=>{
  const auth=document.getElementById("auth"),app=document.getElementById("app"),box=document.getElementById("authmsg");
  if(app)app.classList.add("hidden");
  if(auth)auth.classList.remove("hidden");
  const detail=error?.message||"Supabase SDK nuk u ngarkua nga burimet e konfigurura.";
  const safeDetail=String(detail).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
  if(box)box.innerHTML="<div class=\"notice error\">Aplikacioni nuk arriti të inicializohet. Rifresko faqen; nëse problemi vazhdon, njofto administratorin. Kodi: EVO-STARTUP</div><div class=\"small muted\" role=\"status\">Detaje teknike: "+safeDetail+"</div>";
  console.error("[ENMS startup failure]",error||"Supabase library unavailable");
 };
 const loadSupabaseLibrary=()=>{
  if(supabaseSource>=supabaseSources.length){showLibraryError();return;}
  clearLibraryTimer();
  const attempt=++libraryAttempt;
  const source=supabaseSources[supabaseSource++];
  if(source.kind==="esm"){
   libraryTimer=setTimeout(()=>{if(attempt!==libraryAttempt)return;clearLibraryTimer();console.warn("[EVO SDK timeout]",source.url);loadSupabaseLibrary();},loadTimeoutMs);
   import(source.url).then(mod=>{
    if(attempt!==libraryAttempt||appStarted)return;
    clearLibraryTimer();
    if(typeof mod.createClient!=="function"){console.warn("[EVO SDK missing createClient]",source.url);loadSupabaseLibrary();return;}
    window.supabase={createClient:mod.createClient};
    appStarted=true;
    try{startEnms();}catch(error){showLibraryError(error);}
   }).catch(error=>{
    if(attempt!==libraryAttempt)return;
    clearLibraryTimer();console.warn("[EVO SDK ESM failed]",source.url,error);loadSupabaseLibrary();
   });
   return;
  }
  const loader=document.createElement("script");
  loader.async=true;
  loader.src=source.url;
  loader.onload=()=>{
   if(attempt!==libraryAttempt||appStarted)return;
   clearLibraryTimer();
   if(!window.supabase){loader.remove();console.warn("[EVO SDK missing global]",source.url);loadSupabaseLibrary();return;}
   appStarted=true;
   try{startEnms();}catch(error){showLibraryError(error);}
  };
  loader.onerror=()=>{
   if(attempt!==libraryAttempt)return;
   clearLibraryTimer();
   loader.remove();console.warn("[EVO SDK CDN failed]",source.url);
   loadSupabaseLibrary();
  };
  libraryTimer=setTimeout(()=>{
   if(attempt!==libraryAttempt)return;
   clearLibraryTimer();
   loader.onload=null;loader.onerror=null;
   loader.remove();console.warn("[EVO SDK timeout]",source.url);
   loadSupabaseLibrary();
  },loadTimeoutMs);
  document.head.appendChild(loader);
 };
const startEnms=()=>{
  if(window.__evoAppInitStarted)return;
  window.__evoAppInitStarted=true;
 let completedStartupToken=null,activeStartupToken=null,activeStartupPromise=null;
 if(!window.supabase){const box=document.getElementById("authmsg");if(box)box.innerHTML="<div class=\"notice error\">Shërbimi i hyrjes nuk u ngarkua. Kontrollo lidhjen dhe provo përsëri.</div>";return;}
const SUPABASE_URL="https://nuuwdhqifawprtdcghkz.supabase.co";
const SUPABASE_KEY="sb_publishable_-pYlC7eWmxmMNS1EBWa5DQ_2lWqHt8O";
const evoAuthFetch=async(input,init={})=>{
 const requestUrl=typeof input==="string"?input:(input&&input.url)||String(input||"");
 if(requestUrl.includes("/auth/v1/user")){
  const requestHeaders=new Headers(init.headers||(input&&input.headers)||{});
  const authorization=requestHeaders.get("Authorization")||"";
  if(!authorization)return new Response(JSON.stringify({message:"Missing authorization"}),{status:401,headers:{"Content-Type":"application/json"}});
  const proxyResponse=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Authorization":authorization,"Cache-Control":"no-store"},cache:"no-store",signal:init.signal||(input&&input.signal),body:JSON.stringify({action:"verify_session"})});
  let proxyData={};try{proxyData=await proxyResponse.json()}catch(_){}
  return new Response(JSON.stringify(proxyResponse.ok&&proxyData.user?proxyData.user:proxyData),{status:proxyResponse.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 }
 return fetch(input,init);
};
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{global:{fetch:evoAuthFetch}});
let session=null,profile=null,page="dashboard";
let cache={projects:[],positions:[],historyPositions:[],prices:[],profiles:[],reports:[],items:[],intelligenceItems:[],priorityTasks:[],priorityUpdates:[],priorityWorkers:[],installations:[],installationBatches:[],installationEntries:[],installationWorkers:[],installationError:null};
const applyEvoTheme=()=>{document.documentElement.dataset.evoTheme="midnight";document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#050608");try{localStorage.setItem("evo-theme","midnight")}catch(_){}};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const admin=()=>profile?.role==="admin";
const msg=(s,type="success")=>'<div class="notice '+(type==="error"?"error":"success")+'">'+esc(s)+'</div>';
function authMessage(s,err=false){$("authmsg").innerHTML=s?msg(s,err?"error":"success"):""}
$("showSignup").onclick=()=>{$("loginform").classList.add("hidden");$("showSignup").classList.add("hidden");$("signupform").classList.remove("hidden")};
$("backLogin").onclick=()=>{$("signupform").classList.add("hidden");$("loginform").classList.remove("hidden");$("showSignup").classList.remove("hidden");authMessage("")};
$("loginform").onsubmit=async e=>{e.preventDefault();const btn=$("loginform").querySelector("button[type=submit],button:not([type])");const identity=$("email").value.trim();const password=$("password").value;authMessage("Po kontaktoj shërbimin e hyrjes…");if(btn){btn.disabled=true;btn.textContent="Duke verifikuar..."}try{const loginController=new AbortController(),loginTimeout=setTimeout(()=>loginController.abort(),25000);let response;try{response=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},cache:"no-store",signal:loginController.signal,body:JSON.stringify({action:"login",identity,password})})}catch(networkError){if(networkError?.name==="AbortError")throw new Error("Serveri i hyrjes nuk u përgjigj brenda 25 sekondave. Kontrollo internetin dhe provo përsëri.");throw new Error("Nuk u lidhëm me serverin e hyrjes. Kontrollo internetin dhe provo përsëri.")}finally{clearTimeout(loginTimeout)}let result={};try{result=await response.json()}catch(_){}if(!response.ok||!result.session)throw new Error(result.error||("Hyrja dështoi (HTTP "+response.status+")."));const {data:sessionData,error}=await db.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});if(error)throw new Error("Sesioni nuk u aktivizua: "+error.message);if(!sessionData?.session)throw new Error("Supabase nuk ktheu sesion aktiv pas hyrjes.");await start(sessionData.session);if(!profile){const existingMessage=$("authmsg").textContent.trim();if(!existingMessage)authMessage("Hyrja u verifikua, por profili nuk u hap. Rifresko faqen dhe provo përsëri.",true);}}catch(err){authMessage(err.message||"Hyrja dështoi. Provo përsëri.",true);$("email").value=identity;$("password").value=password}finally{if(btn){btn.disabled=false;btn.textContent="Hyr në sistem"}}};
// Login button click is handled by the early document-level listener above, including while the auth SDK is loading.
$("signupform").onsubmit=async e=>{e.preventDefault();const {error}=await db.auth.signUp({email:$("newemail").value.trim().toLowerCase(),password:$("newpass").value});if(error)authMessage(error.message,true);else authMessage("Regjistrimi u krye. Nëse kërkohet, konfirmo emailin dhe pastaj hyr në sistem.")};
$("logout").onclick=()=>db.auth.signOut();
$("menuBtn").onclick=()=>{const open=$("sidebar").classList.toggle("open");$("app").classList.toggle("menu-open",open);if(open){$("sidebar").scrollTop=0;document.body.style.overflow="hidden"}else{document.body.style.overflow=""}};$("app").addEventListener("click",e=>{if(e.target===$("app")&&$("app").classList.contains("menu-open")){$("sidebar").classList.remove("open");$("app").classList.remove("menu-open");document.body.style.overflow=""}});
applyEvoTheme();
$("nav").onclick=e=>{const b=e.target.closest("button[data-page]");if(b)go(b.dataset.page)};
const mobileNav=$("evoMobileNav");
if(mobileNav)mobileNav.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.page)go(b.dataset.page);else if(b.id==="evoMoreNav")$("menuBtn").click()});
async function go(p,fromPop=false){
 page=p;try{const url=new URL(window.location.href);url.searchParams.set("page",p);const state={evoPage:p};if(fromPop)history.replaceState(state,"",url.pathname+url.search+url.hash);else history.pushState(state,"",url.pathname+url.search+url.hash)}catch(_){}$("sidebar").classList.remove("open");$("app").classList.remove("menu-open");document.body.style.overflow="";
 $("nav").querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));
 $("evoMobileNav")?.querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));
 const names={dashboard:"Paneli kryesor",reports:"Raportet e punës",priorities:"Intervenimet",installations:"Instalimet",projects:"Projektet",gpon:"Rahovica – Zgjerimi GPON",positions:"Katalogu i pozicioneve",workers:"Punëtorët",finances:"Raporti financiar",materials:"Materialet / Depoja"};
 $("topTitle").textContent=names[p]||p;
 try{await render()}catch(error){
  console.error("[EVO render]",error);
  const view=$("view");
  if(view)view.innerHTML='<section class="card"><h2>Paneli nuk u ngarkua plotësisht</h2><p class="muted">U kap një gabim gjatë shfaqjes së faqes. Sesioni dhe të dhënat ruhen.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;color:#fca5a5">'+esc(error?.message||String(error))+'</pre><button class="primary" type="button" onclick="refresh().then(()=>go(page))">Provo ngarkimin përsëri</button></section>';
 }
}
window.addEventListener("popstate",event=>{const target=event.state?.evoPage;if(target){go(target,true)}else{try{const url=new URL(window.location.href);url.searchParams.set("page",page);history.pushState({evoPage:page},"",url.pathname+url.search+url.hash)}catch(_){}}});
async function rows(table,order="created_at"){
 const all=[],pageSize=500,maxPages=100;
 for(let pageIndex=0;pageIndex<maxPages;pageIndex++){
  const sourceTable=table==="work_report_items"&&admin()?"evo_admin_work_report_items":table;
  const columns=table==="work_report_items"&&!admin()?"id,report_id,position_id,quantity,unit,description,created_at":"*";
  let query=db.from(sourceTable).select(columns);
  query=query.order(order||"created_at",{ascending:order?false:true});
  query=query.order(table==="work_position_prices"?"position_id":"id",{ascending:true});
  const {data,error}=await query.range(pageIndex*pageSize,(pageIndex+1)*pageSize-1);
  if(error)throw error;
  const batch=data||[];
  all.push(...batch);
  if(batch.length<pageSize)return all;
 }
 throw new Error("Tabela "+table+" ka më shumë se 50,000 rreshta. Për të shmangur raport financiar jo të plotë, kërkohet arkivim ose ndarje e historikut.");
}
function clearEvoRealtime(){
 const channel=window.__evoRealtimeChannel;
 window.__evoRealtimeChannel=null;window.__evoRealtimeUser=null;window.__evoRealtimeScheduleRefresh=null;
 if(window.__evoRealtimeTimer){clearTimeout(window.__evoRealtimeTimer);window.__evoRealtimeTimer=null}
 window.__evoRealtimePending=false;
 if(channel){try{db.removeChannel(channel).catch(error=>console.warn("[EVO realtime cleanup]",error))}catch(error){console.warn("[EVO realtime cleanup]",error)}}
}
function setupEvoRealtime(){
 if(!window.__evoRealtimeFocusBound){
  window.__evoRealtimeFocusBound=true;
  document.addEventListener("focusout",()=>{if(window.__evoRealtimePending&&window.__evoRealtimeScheduleRefresh)window.__evoRealtimeScheduleRefresh()});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&window.__evoRealtimePending&&window.__evoRealtimeScheduleRefresh)window.__evoRealtimeScheduleRefresh()});
  window.addEventListener("online",()=>{if(session&&profile){setupEvoRealtime();refresh().catch(error=>console.warn("[EVO realtime reconnect]",error))}});
 }
 const owner=session?.user?.id;
 if(!owner||!profile||!navigator.onLine)return;
 if(window.__evoRealtimeUser===owner&&window.__evoRealtimeChannel)return;
 clearEvoRealtime();
 const tables=["projects","work_positions","work_reports","work_report_items","evo_work_report_intelligence_items","profiles","evo_priority_tasks","evo_priority_task_updates","evo_installations","evo_installation_batches","evo_gpon_reports","evo_gpon_report_items","evo_gpon_expansion_records","evo_contracts","evo_contract_items","evo_contract_settings","evo_project_finance","evo_intervention_finance","evo_intervention_finance_items","evo_intervention_expense_reports","evo_intervention_expense_report_items"];
 const scheduleRefresh=()=>{
  if(!navigator.onLine)return;
  if(window.__evoRealtimeTimer)clearTimeout(window.__evoRealtimeTimer);
  window.__evoRealtimeTimer=setTimeout(()=>{
   window.__evoRealtimeTimer=null;
   if(document.visibilityState!=="visible"){window.__evoRealtimePending=true;return}
   const active=document.activeElement;
   if(active&&active.closest("#view")&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)){window.__evoRealtimePending=true;return}
   window.__evoRealtimePending=false;
   refresh().catch(error=>console.warn("[EVO realtime refresh]",error));
  },450);
 };
 window.__evoRealtimeScheduleRefresh=scheduleRefresh;
 const channel=db.channel("evo-live-"+owner);
 for(const table of tables)channel.on("postgres_changes",{event:"*",schema:"public",table},scheduleRefresh);
 window.__evoRealtimeUser=owner;
 window.__evoRealtimeChannel=channel;
 channel.subscribe(status=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("[EVO realtime]",status)});
}
async function refresh(){
 // Administratori po shkruan njoftim: mos e rifresko/rindërto dashboard-in dhe mos humb draftin.
 if(page==="dashboard"&&$("directorNoticeCreate"))return;
 try{
  // Ngarko të dhënat bazë të panelit veçmas nga katalogu opsional.
  // Një problem te katalogu nuk duhet t'i kthejë projektet/raportet në zero.
  const baseResults=await Promise.allSettled([
   rows("projects"),rows("work_positions","name"),rows("work_reports","created_at"),rows("work_report_items"),rows("evo_work_report_intelligence_items")
  ]);
  const [projectsResult,positionsResult,reportsResult,itemsResult,intelligenceResult]=baseResults;
  // Projects are the primary navigation data. A failure in a secondary report
  // table must never make existing projects disappear from a worker's panel.
  if(projectsResult.status!=="fulfilled")throw projectsResult.reason||new Error("Projektet nuk u lexuan.");
  const projects=projectsResult.value||[];
  const allPositions=positionsResult.status==="fulfilled"?(positionsResult.value||[]):[];
  cache.projects=projects;
  if(positionsResult.status==="fulfilled")cache.historyPositions=allPositions;
  else console.error("[EVO positions read]",positionsResult.reason);
  if(reportsResult.status==="fulfilled")cache.reports=reportsResult.value||[];
  else console.error("[EVO reports read]",reportsResult.reason);
  if(itemsResult.status==="fulfilled")cache.items=itemsResult.value||[];
  else console.error("[EVO report items read]",itemsResult.reason);
  if(intelligenceResult.status==="fulfilled")cache.intelligenceItems=intelligenceResult.value||[];
  else {cache.intelligenceItems=[];console.error("[EVO report intelligence read]",intelligenceResult.reason);}
  cache.catalogDiagnostic=null;
  let positions=[];
  if(admin()){
   try{
    const officialCatalog=await db.from("lot4_ferizaj_catalog").select("id").eq("category","Punët ndërtimore dhe profesionale");
    if(officialCatalog.error)throw officialCatalog.error;
    const officialCatalogIds=new Set((officialCatalog.data||[]).map(x=>x.id));
    positions=allPositions.filter(p=>p.is_active!==false&&p.source_catalog_id&&officialCatalogIds.has(p.source_catalog_id));
   }catch(catalogError){
    cache.catalogDiagnostic=String(catalogError?.message||catalogError||"Katalogu nuk u lexua.");
    console.error("[EVO catalog read]",catalogError);
   }
  }else{
   // Workers cannot read the priced official catalog (RLS is admin-only).
   // Their safe work-position list is already protected by work_positions RLS.
   positions=allPositions.filter(p=>p.is_active!==false&&p.source_catalog_id);
  }
  // Keep legacy position labels for historical reports only; they remain inactive and are not offered for new work.
  cache.positions=positions;
  if(profile?.role==="worker"){try{localStorage.setItem("evo_report_options_v1:"+session.user.id,JSON.stringify({projects:projects.filter(p=>p.status==="active"),positions,saved_at:new Date().toISOString()}))}catch(_){} }
  if(admin()){
   const {data:authSession}=await db.auth.getSession();
   if(!authSession?.session?.access_token)throw new Error("Sesioni i administratorit skadoi. Hyr përsëri.");
   const headers={"Content-Type":"application/json","Authorization":"Bearer "+authSession.session.access_token};
   const [contractSettingsResult,workerResponse]=await Promise.all([
    db.from("evo_contract_settings").select("default_contract_id").eq("singleton",true).maybeSingle(),
    fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers,body:JSON.stringify({action:"list_workers"})})
   ]);
   if(contractSettingsResult.error)throw contractSettingsResult.error;
   let workerResult={};try{workerResult=await workerResponse.json()}catch(_){}
   if(!workerResponse.ok)throw new Error(workerResult.error||"Lista e punëtorëve nuk u lexua.");
   cache.profiles=[profile,...(workerResult.workers||[]).map(p=>({...p,role:"worker"}))];
   cache.workerDiagnostic={worker_count:workerResult.worker_count??(workerResult.workers||[]).length,profile_count:workerResult.profile_count??null,source:workerResult.source||null};
   // Prices shown in EVO's active position catalog come only from the default contract.
   // The legacy work_position_prices table is intentionally not read or used.
   const defaultContractId=contractSettingsResult.data?.default_contract_id||null;
   const sourceCatalogIds=[...new Set(positions.map(p=>p.source_catalog_id).filter(Boolean))];
   const contractPriceByCatalog=new Map();
   if(defaultContractId&&sourceCatalogIds.length){
    const {data:mappings,error:mappingError}=await db.from("evo_catalog_contract_mappings").select("catalog_item_id,contract_item_id").eq("contract_id",defaultContractId).in("catalog_item_id",sourceCatalogIds);
    if(mappingError)throw mappingError;
    const contractItemIds=[...new Set((mappings||[]).map(m=>m.contract_item_id).filter(Boolean))];
    if(contractItemIds.length){
     const {data:contractItems,error:contractItemsError}=await db.from("evo_contract_items").select("id,unit_price").eq("contract_id",defaultContractId).in("id",contractItemIds);
     if(contractItemsError)throw contractItemsError;
     const pricesById=new Map((contractItems||[]).map(item=>[item.id,Number(item.unit_price)]));
     for(const mapping of mappings||[])contractPriceByCatalog.set(mapping.catalog_item_id,pricesById.has(mapping.contract_item_id)?pricesById.get(mapping.contract_item_id):null);
    }
   }
   cache.prices=positions.map(position=>({position_id:position.id,price:contractPriceByCatalog.get(position.source_catalog_id)??null}));
  }else{
   cache.profiles=profile?[profile]:[];cache.prices=[];
  }
  try{const pd=await priorityApi({action:"list"});cache.priorityTasks=pd.tasks||[];cache.priorityUpdates=pd.updates||[];cache.priorityWorkers=pd.workers||[];cache.priorityError=null}catch(pe){cache.priorityError=pe.message||"Intervenimet nuk u lexuan.";console.error("[EVO priority refresh]",pe)}
  try{const x=await installationApi({action:"list"});cache.installations=x.orders||[];cache.installationBatches=x.batches||[];cache.installationEntries=x.entries||[];cache.installationWorkers=x.workers||[];cache.installationError=null}catch(x){cache.installationError=x.message||"Gabim";console.error("[EVO installations]",x)}
  if(!(page==="dashboard"&&$("directorNoticeCreate")))render();
 }catch(e){
  // Keep the application usable, but never hide a failed workers API request.
  cache.workerDiagnostic={error:String(e?.message||e||"Gabim i panjohur gjatë ngarkimit.")};
  cache.profiles=profile?[profile]:[];
  console.error("[ENMS refresh]",e);
  if(!(page==="dashboard"&&$("directorNoticeCreate")))render();
 }
}

async function interventionExpenseApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const response=await fetch("/api/intervention-expenses",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok)throw new Error(result.error||"Raporti i shpenzimeve nuk u dërgua.");
 return result;
}

async function priorityApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const response=await fetch("/api/priority-tasks",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok)throw new Error(result.error||"Veprimi me intervenimin dështoi.");
 return result;
}

async function installationApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const options={method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)};
 let r;
 try{r=await fetch("/api/installations",options)}
 catch(firstError){
  await new Promise(resolve=>setTimeout(resolve,650));
  try{r=await fetch("/api/installations",options)}
  catch(secondError){
   console.error("[EVO installations network]",{first:firstError?.message,second:secondError?.message,online:navigator.onLine});
   throw new Error("Nuk u lidhëm me serverin e instalimeve. Kontrollo lidhjen dhe shtyp “Rifresko instalimet”. Të dhënat ekzistuese nuk janë humbur.");
  }
 }
 let x={};try{x=await r.json()}catch(_){}
 if(!r.ok)throw new Error(x.error||"Veprimi me instalimet dështoi.");
 return x;
}
async function directorNoticeApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const response=await fetch("/api/director-notices",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok)throw new Error(result.error||"Veprimi me njoftimin dështoi.");
 return result;
}
async function loadDirectorNotices(force=false){
 const root=$("directorNoticesPanel");if(!root)return;
 // Mos e rindërto panelin gjatë shkrimit: ruaje formularin dhe draftin aktual.
 if(!force&&$("directorNoticeCreate"))return;
 if(!root.dataset.noticeBound){
  root.dataset.noticeBound="true";
  root.addEventListener("click",event=>{
   const toggle=event.target.closest("[data-notice-toggle]");
   if(toggle&&root.contains(toggle)){
    const panel=toggle.nextElementSibling;if(!panel)return;
    panel.hidden=!panel.hidden;
    toggle.setAttribute("aria-expanded",String(!panel.hidden));
    const hint=toggle.querySelector(".small");
    if(hint)hint.textContent=panel.hidden?"Shtyp për ta lexuar ▾":"Shtyp për ta mbyllur ▴";
    return;
   }
   const edit=event.target.closest("[data-notice-edit]");
   if(edit&&root.contains(edit)){const id=edit.dataset.noticeEdit;const article=edit.closest("article");const title=article?.querySelector("[data-notice-title]")?.textContent||"";const body=article?.querySelector("[data-notice-body]")?.textContent||"";editDirectorNotice(id,title,body);return;}
   const claim=event.target.closest("[data-notice-claim]");
   if(claim&&root.contains(claim)){claimDirectorNotice(claim.dataset.noticeClaim,claim);return;}
   const complete=event.target.closest("[data-notice-complete]");
   if(complete&&root.contains(complete))completeDirectorNotice(complete.dataset.noticeComplete);
  });
 }
 try{
  const result=await directorNoticeApi({action:"list"}),notices=result.notices||[];
  if(admin()){
   if(!force&&$("directorNoticeCreate"))return;
   root.innerHTML='<section class="card"><div class="row" style="justify-content:space-between"><div><h3>📢 Njoftime informuese</h3><p class="small muted">Mesazhe informative; nuk janë detyra për marrje përsipër.</p></div><button class="primary" type="button" onclick="showDirectorNoticeForm()">+ Dërgo njoftim informues</button></div><div id="directorNoticeForm"></div><div id="directorNoticeList"></div></section>';
   const groups=new Map();
   notices.forEach(x=>{const n=x.notice;if(!n?.id)return;if(!groups.has(n.id))groups.set(n.id,{notice:n,total:0,completed:0,accepted:0,pending:0});const g=groups.get(n.id);g.total++;if(x.status==="completed")g.completed++;else if(x.status==="accepted")g.accepted++;else g.pending++;});
   const unique=[...groups.values()];
   $("directorNoticeList").innerHTML=unique.length?unique.map(g=>{const worker=cache.profiles.find(p=>p.id===g.notice.claimed_by);const claimed=worker?'<div class="small" style="margin-top:6px;color:var(--green)">✓ E mori përsipër: <b>'+esc(worker.full_name||worker.email||"Punëtor")+'</b></div>':'<div class="small muted" style="margin-top:6px">Ende nuk është marrë përsipër.</div>';return '<article style="padding:14px 0;border-top:1px solid var(--line)"><b data-notice-title>'+esc(g.notice.title)+'</b><div class="small muted">'+g.total+' punëtorë · '+g.accepted+' marrë përsipër · '+g.completed+' përfunduar · '+g.pending+' në pritje</div>'+claimed+'<div class="muted" data-notice-body style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:6px">'+esc(g.notice.body)+'</div><button type="button" data-notice-edit="'+esc(g.notice.id)+'" style="margin-top:10px">✏️ Ndrysho njoftimin</button></article>'}).join(""):'<p class="muted">Nuk ka njoftime të publikuara.</p>';
  }else{
   if(!notices.length){root.innerHTML="";return;}
   root.innerHTML='<section class="card" style="border-width:2px"><h3>📢 Njoftime dhe udhëzime nga drejtori</h3><p class="small muted">Shtyp “Merr përsipër” që drejtori ta shohë se kush do ta kryejë udhëzimin.</p>'+notices.map(x=>{const accepted=x.status==="accepted";const action=accepted?'<div class="notice success">✓ E ke marrë përsipër këtë udhëzim.</div><button type="button" data-notice-complete="'+esc(x.notice.id)+'">Shëno si të përfunduar</button>':'<button class="primary" type="button" data-notice-claim="'+esc(x.notice.id)+'">Merr përsipër</button>';return '<article style="padding:14px 0;border-top:1px solid var(--line)"><button type="button" data-notice-toggle="true" aria-expanded="false" style="display:block;width:100%;text-align:left;background:transparent;border:0;padding:8px 4px;color:inherit"><b>'+esc(x.notice.title)+'</b><div class="small muted">Shtyp për ta lexuar ▾</div></button><div hidden style="padding:12px 10px;white-space:pre-wrap;overflow-wrap:anywhere;border-left:3px solid var(--blue);margin:4px 0 10px">'+esc(x.notice.body)+'</div><div style="margin-top:10px">'+action+'</div></article>'}).join("")+'</section>';
  }
 }catch(error){if(!force&&$("directorNoticeCreate"))return;root.innerHTML='<div class="card">'+msg("Njoftimet nuk u ngarkuan: "+error.message,"error")+'</div>'; }
}
function showDirectorNoticeForm(){
 if(!admin())return;const root=$("directorNoticeForm");if(!root)return;
 const draftKey="evo_director_notice_draft_"+String(profile?.id||session?.user?.id||"admin");
 root.innerHTML='<form id="directorNoticeCreate" class="formgrid"><div class="field full"><label>Subjekti *</label><input name="title" maxlength="160" required placeholder="Shkruaj subjektin e njoftimit"></div><div class="field full"><label>Mesazhi / udhëzimet *</label><textarea name="body" maxlength="12000" rows="5" required placeholder="Shkruaj porosinë që duhet ta lexojnë punëtorët..."></textarea></div><div class="field full"><div class="notice">Drafti ruhet automatikisht edhe nëse faqja rifreskohet. Njoftimi u shfaqet të gjithë punëtorëve aktivë.</div><button class="primary" type="submit">Dërgo njoftimin</button></div></form>';
 const form=$("directorNoticeCreate"),title=form.elements.namedItem("title"),body=form.elements.namedItem("body");
 try{const saved=JSON.parse(localStorage.getItem(draftKey)||"null");if(saved&&typeof saved==="object"){title.value=typeof saved.title==="string"?saved.title:"";body.value=typeof saved.body==="string"?saved.body:"";}}catch(error){console.warn("[EVO notice draft restore]",error)}
 const saveDraft=()=>{try{localStorage.setItem(draftKey,JSON.stringify({title:title.value,body:body.value,saved_at:new Date().toISOString()}))}catch(error){console.warn("[EVO notice draft save]",error)}};
 form.addEventListener("input",saveDraft);
 form.addEventListener("change",saveDraft);
 form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button[type="submit"]'),fd=new FormData(form);button.disabled=true;button.textContent="Duke dërguar...";saveDraft();try{const result=await directorNoticeApi({action:"create",title:fd.get("title"),body:fd.get("body")});try{localStorage.removeItem(draftKey)}catch(_){}alert("Njoftimi iu dërgua "+result.assigned+" punëtorëve.");await loadDirectorNotices(true)}catch(error){alert(error.message||"Njoftimi nuk u dërgua. Drafti është ruajtur.");button.disabled=false;button.textContent="Dërgo njoftimin"}};
}
async function editDirectorNotice(id,currentTitle,currentBody){
 if(!admin()||!id)return;
 const root=$("directorNoticesPanel");if(!root)return;
 root.querySelector("#directorNoticeEditModal")?.remove();
 const modal=document.createElement("div");modal.id="directorNoticeEditModal";
 modal.style.cssText="position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px";
 modal.innerHTML='<section class="card" role="dialog" aria-modal="true" style="width:min(560px,100%);max-height:88dvh;overflow:auto;background:#09090d;border:2px solid #e21c2b;padding:20px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">✏️ Ndrysho njoftimin</h3><button type="button" data-edit-close aria-label="Mbyll">✕</button></div><form id="directorNoticeEditForm" style="display:grid;gap:14px;margin-top:16px"><div class="field"><label for="noticeEditTitle">Subjekti *</label><input id="noticeEditTitle" maxlength="160" required></div><div class="field"><label for="noticeEditBody">Mesazhi / udhëzimet *</label><textarea id="noticeEditBody" rows="7" maxlength="12000" required></textarea></div><div style="display:flex;justify-content:flex-end;gap:10px"><button type="button" data-edit-close>Anulo</button><button class="primary" type="submit">Ruaj ndryshimet</button></div></form></section>';
 document.body.appendChild(modal);
 const title=modal.querySelector("#noticeEditTitle"),body=modal.querySelector("#noticeEditBody"),form=modal.querySelector("form"),save=form.querySelector('[type="submit"]');
 title.value=currentTitle;body.value=currentBody;
 const close=()=>modal.remove();modal.querySelectorAll("[data-edit-close]").forEach(b=>b.addEventListener("click",close));modal.addEventListener("click",e=>{if(e.target===modal)close()});
 form.addEventListener("submit",async e=>{e.preventDefault();const t=title.value.trim(),b=body.value.trim();if(t.length<2||!b){alert("Plotëso subjektin dhe mesazhin.");return}save.disabled=true;save.textContent="Duke ruajtur...";try{await directorNoticeApi({action:"update",report_id:id,title:t,body:b});close();await loadDirectorNotices(true);alert("Njoftimi u ndryshua.")}catch(err){alert(err.message||"Ndryshimi dështoi.");save.disabled=false;save.textContent="Ruaj ndryshimet"}});
 title.focus();
}
async function claimDirectorNotice(reportId,button){
 if(!reportId)return;
 if(button){button.disabled=true;button.textContent="Duke marrë përsipër...";}
 try{
  await directorNoticeApi({action:"claim",report_id:reportId});
  await loadDirectorNotices(true);
  alert("Udhëzimin e more përsipër. Drejtori tani mund ta shohë që je përgjegjës.");
 }catch(error){
  alert(error.message||"Njoftimi nuk u mor përsipër.");
  await loadDirectorNotices(true);
 }
}
async function completeDirectorNotice(reportId){
 if(!confirm("A i ke përfunduar udhëzimet?"))return;
 try{await directorNoticeApi({action:"complete",report_id:reportId});await loadDirectorNotices(true)}catch(error){alert(error.message||"Njoftimi nuk u përfundua.")}
}

function priorityStatus(status){return ({new:"E re",accepted:"E pranuar",in_progress:"Në realizim",completed:"E përfunduar"}[status]||status||"—")}
async function releasePriorityTask(taskId,button){
 if(!taskId||!confirm("Liroje këtë detyrë dhe ktheje në dispozicion për të gjithë punëtorët aktivë?"))return;
 if(button){button.disabled=true;button.textContent="Duke liruar...";}
 try{
  await priorityApi({action:"release",task_id:taskId});
  await refresh();
  if(page==="priorities")renderPriorityTasks();else go("priorities");
  alert("Detyra u lirua dhe tani është në dispozicion të punëtorëve.");
 }catch(error){
  if(button){button.disabled=false;button.textContent="↩ Liro detyrën";}
  alert(error?.message||"Detyra nuk u lirua.");
 }
}
function bindPriorityTaskToggles(root){
 if(!root||root.dataset.priorityHandlersBound==="true")return;
 root.dataset.priorityHandlersBound="true";
 const normalizeExpenseUnit=value=>{const x=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();return ["m","metra","meter","metre"].includes(x)?"meter":["cop","cope","copa"].includes(x)?"cope":x};
 const parseExpenseQuantity=value=>{let raw=String(value??"").trim().replace(/\s/g,"").replace(/[^0-9,.-]/g,"");if(raw.includes(",")&&raw.includes("."))raw=raw.replace(/\./g,"").replace(",",".");else if(raw.includes(","))raw=raw.replace(",",".");else if(/^\d{1,3}(\.\d{3})+$/.test(raw))raw=raw.replace(/\./g,"");const n=raw===""?NaN:Number(raw);return Number.isFinite(n)?n:NaN};
 root.addEventListener("change",event=>{const select=event.target.closest("[data-intervention-item] select[name=\"position_id\"]");if(!select||!root.contains(select))return;const row=select.closest("[data-intervention-item]"),unit=row?.querySelector("input[name=\"unit\"]"),selected=select.selectedOptions?.[0];if(unit&&selected?.dataset.unit)unit.value=selected.dataset.unit;});
 root.addEventListener("invalid",event=>{const control=event.target.closest("[data-intervention-item] select[name=\"position_id\"]");if(control&&root.contains(control)){event.preventDefault();alert("Zgjidh pozicionin nga lista para se ta dërgosh raportin.");control.focus();}},true);
 root.addEventListener("submit",async event=>{
  const expenseForm=event.target.closest("form[data-intervention-expense-form]");
  if(expenseForm&&root.contains(expenseForm)){
   event.preventDefault();
   const button=expenseForm.querySelector('button[type="submit"]');
   const rawItems=[...expenseForm.querySelectorAll("[data-intervention-item]")].map(row=>({position_id:row.querySelector('[name="position_id"]')?.value||"",quantity:Number(row.querySelector('[name="quantity"]')?.value),unit:row.querySelector('[name="unit"]')?.value.trim()||"",description:row.querySelector('[name="description"]')?.value.trim()||""}));
   if(!rawItems.length||rawItems.some(x=>!x.position_id||!Number.isFinite(x.quantity)||x.quantity<=0||!x.unit)){alert("Plotëso pozicionet, sasitë dhe njësitë.");return}
   const grouped=new Map();
   for(const item of rawItems){
    const previous=grouped.get(item.position_id);
    if(previous){
     if(normalizeExpenseUnit(previous.unit)!==normalizeExpenseUnit(item.unit)){alert("I njëjti pozicion ka njësi të ndryshme. Korrigjo njësitë para dërgimit.");return}
     previous.quantity+=item.quantity;
     previous.description=[previous.description,item.description].filter(Boolean).join(" | ").slice(0,1000);
    }else grouped.set(item.position_id,{...item});
   }
   const items=[...grouped.values()];
   if(button){button.disabled=true;button.textContent="Duke dërguar..."}
   try{const result=await interventionExpenseApi({task_id:expenseForm.dataset.taskId,items});expenseForm.innerHTML='<div class="notice success">Raporti i shpenzimeve u dërgua për verifikim. '+(result.duplicate_prevented?'Raporti ekzistonte më parë.':'')+'</div>';}
   catch(error){if(button){button.disabled=false;button.textContent="Dërgo raportin e shpenzimeve"}alert(error.message||"Raporti i shpenzimeve nuk u dërgua.");}
   return;
  }

 });
 root.addEventListener("click",async event=>{
  const readExpense=event.target.closest("[data-intervention-expense-read]");
  if(readExpense&&root.contains(readExpense)){
   event.preventDefault();
   const form=readExpense.closest("form[data-intervention-expense-form]"),file=form?.querySelector("[data-intervention-expense-file]")?.files?.[0],status=form?.querySelector("[data-intervention-expense-status]"),box=form?.querySelector("[data-intervention-items]");
   if(!file){if(status)status.textContent="Zgjidh dokumentin e shpenzimeve.";return}
   if(file.size>3*1024*1024){if(status)status.textContent="Dokumenti duhet të jetë deri 3 MB për përpunim AI.";return}
   readExpense.disabled=true;if(status)status.textContent="EVO po lexon pozicionet dhe sasitë…";
   try{
    const document=await evoReadDocumentWithAI(file,"interventions",{task_id:form.dataset.taskId});
    const rows=window.EVODocumentIntelligence.toInterventionExpenseDraft(document);
    if(!rows.length)throw new Error("Nuk u gjetën pozicione në dokument.");
    const positions=(cache.positions||[]).filter(x=>x.is_active!==false);
    const options='<option value="">Zgjidh pozicionin</option>'+positions.map(x=>'<option value="'+esc(x.id)+'" data-unit="'+esc(x.unit||"")+'" data-code="'+esc(x.code||"")+'">'+esc(admin()?x.name:shortWorkerPositionName(x.name))+'</option>').join("");
    box.innerHTML="";
    let matched=0;
    for(const row of rows){
     box.insertAdjacentHTML("beforeend",interventionItemRow(options));
     const item=box.lastElementChild,select=item.querySelector('[name="position_id"]');
     const codeMatches=positions.filter(position=>row.position_code&&kolaudNormalize(position.code)===kolaudNormalize(row.position_code)&&normalizeExpenseUnit(position.unit)===normalizeExpenseUnit(row.unit));
     const nameMatches=positions.filter(position=>kolaudNormalize(position.name)===kolaudNormalize(row.description)&&String(position.unit||"").trim().toLowerCase()===String(row.unit||"").trim().toLowerCase());
     const match=codeMatches.length===1?codeMatches[0]:codeMatches.length===0&&nameMatches.length===1?nameMatches[0]:null;
     if(match){select.value=match.id;matched++}
     const parsedQuantity=parseExpenseQuantity(row.quantity);item.querySelector('[name="quantity"]').value=Number.isFinite(parsedQuantity)?String(parsedQuantity):row.quantity;
     item.querySelector('[name="unit"]').value=match?.unit||row.unit;
     item.querySelector('[name="description"]').value=[row.description,row.note].filter(Boolean).join(" | ").slice(0,1000);
    }
    if(status)status.textContent="U lexuan "+rows.length+" rreshta; "+matched+" u lidhën automatikisht me pozicionin. Kontrollo lidhjet dhe sasitë. Çmimet nuk merren nga dokumenti.";
   }catch(error){if(status)status.textContent=error.message||"Dokumenti nuk u lexua."}
   finally{readExpense.disabled=false}
   return;
  }
  const addItem=event.target.closest("[data-intervention-add-item]");
  if(addItem&&root.contains(addItem)){const box=addItem.parentElement.querySelector("[data-intervention-items]");if(box){const options='<option value="">Zgjidh pozicionin</option>'+(cache.positions||[]).filter(x=>x.is_active!==false).map(x=>'<option value="'+esc(x.id)+'" data-unit="'+esc(x.unit||"")+'" data-code="'+esc(x.code||"")+'">'+esc(admin()?x.name:shortWorkerPositionName(x.name))+'</option>').join("");box.insertAdjacentHTML("beforeend",interventionItemRow(options));}return}
  const removeItem=event.target.closest("[data-intervention-remove-item]");
  if(removeItem&&root.contains(removeItem)){const box=removeItem.closest("[data-intervention-items]");if(box?.querySelectorAll("[data-intervention-item]").length>1)removeItem.closest("[data-intervention-item]").remove();return}
  const assignProject=event.target.closest("[data-priority-assign-project]");
  if(assignProject&&root.contains(assignProject)){
   event.preventDefault();const detail=assignProject.closest(".evo-intervention-detail"),project_id=detail?.querySelector("[data-priority-project]")?.value||"";
   if(!project_id){alert("Zgjidh projektin.");return}
   assignProject.disabled=true;assignProject.textContent="Duke ruajtur...";
   try{await priorityApi({action:"assign_project",task_id:assignProject.dataset.taskId,project_id});await refresh();if(page==="priorities")renderPriorityTasks();else go("priorities")}
   catch(error){assignProject.disabled=false;assignProject.textContent="Ruaj projektin";alert(error.message||"Projekti nuk u ruajt.")}
   return;
  }
  const release=event.target.closest("[data-priority-release]");
  if(release&&root.contains(release)){
   event.preventDefault();if(release.disabled)return;
   releasePriorityTask(release.dataset.taskId,release);return;
  }
  const claim=event.target.closest("[data-priority-claim]");
  if(claim&&root.contains(claim)){
   event.preventDefault();if(claim.disabled)return;
   claim.disabled=true;claim.textContent="Duke marrë...";
   try{await claimPriorityTask(claim.dataset.taskId)}catch(error){claim.disabled=false;claim.textContent="Merr përsipër";alert(error.message||"Detyra nuk u mor përsipër.");await refresh();}
   return;
  }
  const action=event.target.closest("[data-priority-action]");
  if(action&&root.contains(action)){
   event.preventDefault();
   if(action.disabled)return;
   const taskId=action.dataset.taskId,next=action.dataset.nextStatus,original=action.textContent;
   if(next==="completed"){showPriorityCompletionForm(taskId);return;}
   action.disabled=true;action.textContent="Duke ruajtur...";
   try{await updatePriorityStatus(taskId,next)}
   catch(error){action.disabled=false;action.textContent=original;alert(error.message||"Statusi i detyrës nuk u ndryshua.");}
   return;
  }
  const button=event.target.closest("button[data-priority-toggle]");
  if(!button||!root.contains(button))return;
  const panel=button.nextElementSibling;
  if(!panel)return;
  const opening=panel.hidden;panel.hidden=!opening;
  button.setAttribute("aria-expanded",String(opening));
  const hint=button.querySelector(".small");
  if(hint)hint.textContent=opening?"Shtyp për ta mbyllur ▴":"Shtyp për detajet ▾";
 });
}
function togglePriorityTaskDetails(button){
 const panel=button?.nextElementSibling;if(!panel)return;
 const opening=panel.hidden;panel.hidden=!opening;
 button.setAttribute("aria-expanded",String(opening));
 const hint=button.querySelector(".small");
 if(hint)hint.textContent=opening?"Shtyp për ta mbyllur ▴":"Shtyp për detajet ▾";
}
async function handlePriorityTaskAction(button){
 if(!button||button.disabled)return;
 const taskId=button.dataset.taskId,status=button.dataset.nextStatus;
 if(!taskId||!["accepted","in_progress","completed"].includes(status)){alert("Veprimi i detyrës nuk është i vlefshëm.");return;}
 const original=button.textContent;button.disabled=true;button.textContent="Duke ruajtur...";
 try{await updatePriorityStatus(taskId,status)}
 catch(error){button.disabled=false;button.textContent=original;alert(error?.message||"Statusi nuk u ndryshua. Provo përsëri.");}
}
function dashboardInterventionsHtml(){
 const tasks=cache.priorityTasks;
 if(cache.priorityError)return '<section class="card"><h3>🔴 Intervenimet</h3>'+msg("Nuk u ngarkuan intervenimet: "+esc(cache.priorityError),"error")+'</section>';
 if(!tasks.length)return '<section class="card"><h3>🔴 Intervenimet</h3><p class="muted">Nuk ka intervenime të regjistruara.</p></section>';
 const rows=tasks.map((t,i)=>{
  const updates=cache.priorityUpdates.filter(x=>x.task_id===t.id),closedUpdate=updates.find(x=>x.status==="completed"&&x.completion_comment),person=t.claimed_by?cache.priorityWorkers.find(x=>x.id===t.claimed_by):null;
  const closed=!t.is_active,status=closed?"E mbyllur":"E hapur",tone=closed?"green":"red";
  // ODF-të raportohen te projekti i dedikuar i objekteve banesore, jo te intervenimet.
  const residentialProject=(cache.projects||[]).find(p=>p.status==="active"&&String(p.name||"").trim().toLocaleLowerCase("sq")==="objektet banesore – faza 3");
  const isOdfTask=/\bodf\b/i.test([t.title,t.location,t.description].filter(Boolean).join(" "));
  const form=!admin()&&!closed&&t.claimed_by===profile.id?'<button type="button" data-priority-action="true" data-next-status="completed" data-task-id="'+esc(t.id)+'">Raporto punën dhe mbyll intervenimin</button>':"";
  const expenseForm='';
  return '<article class="card" style="border-left:5px solid '+(closed?"#22c55e":"#ef4444")+';margin:0;padding:12px;min-width:0"><div class="row" style="justify-content:space-between;align-items:center;gap:8px"><b>'+(i+1)+'. '+esc(t.title)+'</b><span class="pill '+tone+'">'+status+'</span></div><div class="small muted">'+esc(t.location||"")+' · '+esc(t.due_date||"")+'</div><div style="white-space:pre-wrap;margin-top:6px">'+esc(t.description||"")+'</div>'+(person?'<div class="small muted" style="margin-top:5px">Përgjegjës: '+esc(person.full_name||"Punëtor")+'</div>':'')+(!admin()&&!closed&&!t.claimed_by?'<button type="button" data-priority-claim="true" data-task-id="'+esc(t.id)+'">Merr përsipër</button>':"")+(isOdfTask&&residentialProject?'<button type="button" class="primary" style="margin-top:8px" onclick="openProjectWork(\''+esc(residentialProject.id)+'\')">Raporto ODF te Objektet banesore – Faza 3</button>':"")+form+expenseForm+'</article>';
 }).join("");
 return '<section class="card"><div class="row" style="justify-content:space-between"><h3>🔴 Intervenimet</h3><span class="pill">'+tasks.length+' gjithsej</span></div><p class="small muted">Lista e përbashkët për drejtorin dhe të gjithë punëtorët. Të gjitha intervenimet shfaqen; statuset janë vetëm të hapura (kuqe) dhe të mbyllura (gjelbër).</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:10px;align-items:start">'+rows+'</div>'+(admin()?'<button class="primary" style="margin-top:12px" onclick="go(\'priorities\')">+ Cakto intervenim</button>':"")+'</section>';
}
function priorityExpenseFormHtml(taskId){
 const options='<option value="">Zgjidh pozicionin</option>'+(cache.positions||[]).filter(x=>x.is_active!==false).map(x=>'<option value="'+esc(x.id)+'" data-unit="'+esc(x.unit||"")+'" data-code="'+esc(x.code||"")+'">'+esc(shortWorkerPositionName(x.name))+'</option>').join("");
 return '<form data-intervention-expense-form="true" data-task-id="'+esc(taskId)+'" style="display:grid;gap:8px;margin-top:10px;border:1px dashed var(--line);padding:10px;border-radius:10px"><b>Raport shpenzimesh (opsional)</b><p class="small muted">Dërgoje vetëm nëse ke pozicione/shpenzime për këtë intervenim. Mund ta mbyllësh intervenimin edhe pa këtë raport.</p><div class="field"><label>Lexo dokumentin e shpenzimeve</label><input type="file" data-intervention-expense-file accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,application/pdf"><button type="button" data-intervention-expense-read>Plotëso nga dokumenti</button><div class="small muted" data-intervention-expense-status>EVO nxjerr sasitë si propozim; çmimet merren nga kontrata.</div></div><div data-intervention-items>'+interventionItemRow(options)+'</div><button type="button" data-intervention-add-item>+ Shto pozicion</button><button class="primary" type="submit">Dërgo raportin e shpenzimeve</button></form>';
}
function interventionItemRow(options){
 return '<div class="row" style="align-items:end;gap:8px;margin:6px 0;flex-wrap:wrap" data-intervention-item><div class="field" style="flex:2;min-width:180px"><label>Pozicioni</label><select name="position_id" required>'+options+'</select></div><div class="field" style="flex:2;min-width:180px"><label>Përshkrimi / shënimi</label><input name="description" maxlength="1000" placeholder="Përshkrimi nga dokumenti"></div><div class="field" style="flex:1;min-width:90px"><label>Sasia</label><input name="quantity" type="number" min="0.001" step="0.001" required placeholder="0"></div><div class="field" style="flex:1;min-width:90px"><label>Njësia</label><input name="unit" maxlength="40" required placeholder="m/copë"></div><button type="button" data-intervention-remove-item>Hiq</button></div>';
}
function workerPriorityPanelHtml(){return dashboardInterventionsHtml();}
function ensureInstallationCompactStyles(){if($("evoInstallationCompactStyles"))return;const style=document.createElement("style");style.id="evoInstallationCompactStyles";style.textContent="#installationCards{display:grid;gap:10px}\n.evo-install-compact-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:center;padding:14px 16px;margin:0;border:1px solid var(--line);border-left:4px solid var(--red);border-radius:14px;background:linear-gradient(110deg,rgba(13,28,47,.96),rgba(7,17,31,.94));min-width:0}\n.evo-install-compact-main{display:grid;grid-template-columns:minmax(190px,1.05fr) minmax(0,1.5fr);gap:18px;align-items:center;min-width:0}\n.evo-install-identity,.evo-install-data,.evo-install-actions{min-width:0}\n.evo-install-identity h3{margin:0 0 6px;font-size:18px;line-height:1.25;overflow-wrap:anywhere}\n.evo-install-identity .evo-install-place,.evo-install-identity .evo-install-phone{font-size:13px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere;white-space:normal}\n.evo-install-data{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 12px}\n.evo-install-data-item{min-width:0}\n.evo-install-data-label{display:block;color:var(--muted);font-size:10px;font-weight:800;letter-spacing:.5px;margin-bottom:3px}\n.evo-install-data-value{display:block;font-size:13px;font-weight:650;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;white-space:normal}\n.evo-install-actions{display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:8px;max-width:260px}\n.evo-install-status{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:800;white-space:normal;text-align:center;line-height:1.2}\n.evo-install-status.available,.evo-install-status.completed{background:rgba(30,170,95,.16);border:1px solid rgba(30,190,110,.55);color:#67e8a4}\n.evo-install-status.claimed,.evo-install-status.in_progress{background:rgba(52,130,220,.16);border:1px solid rgba(52,130,220,.55);color:#8fc7ff}\n.evo-install-status.not_possible{background:rgba(225,50,65,.16);border:1px solid rgba(225,50,65,.55);color:#ff929a}\n.evo-install-action-buttons{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:100%}\n.evo-install-action-buttons button{padding:8px 10px;font-size:12px;white-space:normal;overflow-wrap:anywhere}\n.evo-install-action-buttons .evo-install-claim{background:#07864f;border-color:#18b978;color:white;font-weight:800;min-width:190px}\n.evo-install-card-footer{grid-column:1/-1;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid rgba(100,130,160,.22);padding-top:8px;min-width:0}\n.evo-install-card-footer details{min-width:0;max-width:100%;font-size:12px}\n.evo-install-card-footer summary{cursor:pointer;color:var(--muted);overflow-wrap:anywhere}\n.evo-install-card-footer ul{margin:8px 0 0;padding-left:20px;overflow-wrap:anywhere}\n.evo-install-comment{flex:1;min-width:min(100%,220px);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}\n.evo-installation-panel{padding:16px}\n.evo-installation-panel #installationCounters{line-height:1.6;overflow-wrap:anywhere}\n.evo-install-error-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:170px;padding:24px;text-align:center;border:1px dashed rgba(230,75,88,.5);border-radius:12px;background:rgba(74,28,36,.22)}\n.evo-install-error-state b{font-size:17px;color:#ff9aa4}\n.evo-install-error-state p{max-width:520px;margin:0;color:var(--muted);line-height:1.5}\n.evo-install-error-state button{margin-top:6px}\n@media(max-width:1050px){\n .evo-install-compact-card{grid-template-columns:minmax(0,1fr)}\n .evo-install-compact-main{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}\n .evo-install-actions{grid-column:1/-1;max-width:none;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap}\n .evo-install-action-buttons{justify-content:flex-start}\n}\n@media(max-width:640px){\n .evo-install-compact-card{padding:12px;gap:10px}\n .evo-install-compact-main{grid-template-columns:minmax(0,1fr);gap:10px}\n .evo-install-data{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n .evo-install-actions{grid-column:auto;align-items:stretch;flex-direction:column}\n .evo-install-action-buttons{width:100%;justify-content:stretch}\n .evo-install-action-buttons button{flex:1 1 130px;min-width:0}\n .evo-install-action-buttons .evo-install-claim{flex:1 1 100%;min-width:0}\n .evo-install-card-footer{flex-direction:column}\n .evo-install-comment{min-width:0;width:100%}\n .evo-installation-panel{padding:12px}\n #app #installationSummary.evo-install-summary-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;overflow:visible!important;overflow-x:visible!important;overflow-y:visible!important;scroll-snap-type:none!important;padding:0!important;margin:0 0 12px!important;width:100%;min-width:0}\n #app #installationSummary .evo-install-kpi{display:flex;flex:initial!important;min-width:0!important;min-height:66px;padding:9px 10px!important;gap:7px!important;scroll-snap-align:none!important;align-items:center}\n #app #installationSummary .evo-kpi-icon{display:inline-flex;flex:0 0 20px;width:20px;height:20px;align-items:center;justify-content:center;font-size:15px!important;line-height:1!important;opacity:.9}\n #app #installationSummary .evo-install-kpi>span:last-child{min-width:0;flex:1}\n #app #installationSummary .evo-install-kpi small{font-size:10px!important;line-height:1.2!important;margin-top:0!important;overflow-wrap:anywhere}\n #app #installationSummary .evo-install-kpi b{font-size:21px!important;line-height:1.05;margin-top:3px}\n @media(max-width:380px){\n  #app #installationSummary.evo-install-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}\n  #app #installationSummary .evo-install-kpi{padding:8px!important;gap:5px!important}\n  #app #installationSummary .evo-kpi-icon{flex-basis:17px;width:17px;height:17px;font-size:13px!important}\n  #app #installationSummary .evo-install-kpi b{font-size:20px!important}\n }\n}";document.head.appendChild(style)}
function installationStatus(s){return ({available:"E lirë",claimed:"E marrë",in_progress:"Në proces",completed:"E kryer",not_possible:"S’bëhet instalimi"}[s]||s)}
function confirmInstallationReset(){
 return new Promise(resolve=>{
  const existing=$("installationResetConfirm");
  if(existing)existing.remove();
  const modal=document.createElement("div");
  modal.id="installationResetConfirm";
  modal.style.cssText="position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.72)";
  modal.innerHTML='<section role="alertdialog" aria-modal="true" aria-labelledby="installationResetTitle" aria-describedby="installationResetText" style="width:min(460px,100%);background:var(--card,#171717);color:var(--text,#fff);border:1px solid rgba(239,68,68,.55);border-radius:16px;padding:24px;box-shadow:0 24px 80px rgba(0,0,0,.5)"><h2 id="installationResetTitle" style="margin:0 0 12px;font-size:20px">A jeni të sigurt që dëshironi t’i hiqni instalimet?</h2><p id="installationResetText" style="margin:0 0 22px;line-height:1.55">Ky veprim do t’i fshijë përgjithmonë instalimet e ciklit aktual nga EVO, bashkë me statuset, materialet/shpenzimet dhe historikun. Sigurohuni që raportin A4 e keni ruajtur në PC. Ky veprim nuk mund të zhbëhet.</p><div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap"><button type="button" id="installationResetNo" style="min-width:96px">JO</button><button type="button" id="installationResetYes" class="primary" style="min-width:96px;background:#dc2626;border-color:#dc2626">PO</button></div></section>';
  const finish=value=>{modal.remove();document.removeEventListener("keydown",onKey);resolve(value)};
  const onKey=event=>{if(event.key==="Escape")finish(false)};
  modal.addEventListener("click",event=>{if(event.target===modal)finish(false)});
  document.addEventListener("keydown",onKey);
  document.body.appendChild(modal);
  $("installationResetNo").addEventListener("click",()=>finish(false));
  $("installationResetYes").addEventListener("click",()=>finish(true));
  $("installationResetNo").focus();
 });
}
async function resetInstallationCycle(){
 if(!admin())return;
 const confirmed=await confirmInstallationReset();
 if(!confirmed)return;
 const button=$("resetInstallationsBtn");
 if(button){button.disabled=true;button.textContent="Duke fshirë ciklin…"}
 try{
  const result=await installationApi({action:"reset_cycle",confirmation:"RESET INSTALIMET TELEKOM"});
  await refresh();go("installations");
  const d=result.details||{};
  alert("Cikli i Instalimeve Telekom u pastrua plotësisht nga EVO.\n\nInstalime të fshira: "+(d.deleted_installations??"—")+"\nLista të fshira: "+(d.deleted_batches??"—")+"\nHistorik i fshirë: "+(d.deleted_events??"—")+"\nMateriale/shpenzime të fshira: "+(d.deleted_entries??"—")+"\n\nTani mund të ngarkosh listën e re.");
 }catch(error){alert(error.message||"Reset-i dështoi. Të dhënat nuk u pastruan.");}
 finally{const b=$("resetInstallationsBtn");if(b){b.disabled=false;b.textContent="⟲ Reset ciklin"}}
}
function renderInstallations(){
 ensureInstallationCompactStyles();
 const v=$("view"),isAdmin=admin();
 v.innerHTML=shell("Instalimet",isAdmin?"Një listë e vetme Instalimet Telekom. Shto listat e reja në të njëjtin cikël; reset-i i fshin të dhënat e ciklit nga EVO.":"Zgjedh një instalim të lirë dhe raporto realizimin.",'<div class="row"><button type="button" id="refreshInstallationsBtn">↻ Rifresko instalimet</button>'+(isAdmin?'<button id="newInstallationBtn" class="primary" type="button">＋ Shto instalime</button><button id="resetInstallationsBtn" type="button" style="border:1px solid #ef4444;color:#f87171">⟲ Reset ciklin</button>':"")+'</div>')+
 (isAdmin?'<div id="installationForm"></div><section class="card evo-batch-panel"><div class="evo-section-heading"><div><h3>Instalimet Telekom</h3><p class="small muted">Një listë e vetme. Listat e reja shtohen këtu; nuk krijohen cikle të ndara.</p></div><span class="evo-section-symbol">▤</span></div><div id="installationBatches"></div></section>':"")+
 '<section class="card evo-installation-panel"><div class="evo-section-heading"><div><h3>Gjendja e instalimeve</h3><p class="small muted">Të gjitha instalimet ndahen sipas statusit. Të lirat shfaqen të parat, të kryerat në fund.</p></div></div><div id="installationSummary" class="evo-install-summary-grid"></div><div class="evo-install-filters"><div class="field"><label for="installationSearch">Kërko klientin</label><input id="installationSearch" type="search" placeholder="Emri, telefoni, modemi, username, OTT ose adresa…" autocomplete="off"></div><div class="field"><label for="installationStatusFilter">Statusi</label><select id="installationStatusFilter"><option value="all">Të gjitha statuset</option><option value="available">Të lira</option><option value="taken_progress">Të marra / Në proces</option><option value="completed">Të kryera</option><option value="not_possible">S’bëhet instalimi</option></select></div></div><div id="installationCounters" class="evo-install-counters" aria-live="polite"></div><div id="installationCards"></div></section>';
 const refreshButton=$("refreshInstallationsBtn");
 if(refreshButton)refreshButton.addEventListener("click",async()=>{
  refreshButton.disabled=true;refreshButton.textContent="Duke rifreskuar…";
  try{const x=await installationApi({action:"list"});cache.installations=x.orders||[];cache.installationBatches=x.batches||[];cache.installationEntries=x.entries||[];cache.installationWorkers=x.workers||[];cache.installationError=null;renderInstallations()}
  catch(error){cache.installationError=error.message||"Nuk u rifreskuan instalimet.";renderInstallations()}
  finally{const button=$("refreshInstallationsBtn");if(button){button.disabled=false;button.textContent="↻ Rifresko instalimet"}}
 });
 const countsByBatch={};(cache.installations||[]).forEach(order=>{countsByBatch[order.batch_id]=(countsByBatch[order.batch_id]||0)+1});
 const batches=[...(cache.installationBatches||[])].sort((a,b)=>(countsByBatch[b.id]||0)-(countsByBatch[a.id]||0));
 const singleBatch=batches[0]||null;
 const newButton=$("newInstallationBtn");
 if(newButton)newButton.addEventListener("click",()=>{
  try{const formRoot=$("installationForm");if(!formRoot)throw new Error("Formulari nuk u gjet.");showInstallationForm(singleBatch?.id||null);formRoot.scrollIntoView({behavior:"smooth",block:"start"})}
  catch(error){console.error("[EVO open installation form]",error);alert("Nuk u hap formulari: "+(error?.message||"Gabim i panjohur."))}
 });
 const resetButton=$("resetInstallationsBtn");
 if(resetButton)resetButton.addEventListener("click",resetInstallationCycle);
 if(isAdmin){
  const total=(cache.installations||[]).length,completed=(cache.installations||[]).filter(x=>x.status==="completed").length;
  $("installationBatches").innerHTML='<div class="installation-batch-row"><div class="installation-batch-meta"><b>Instalimet Telekom</b><div class="small muted">'+total+' instalime në listën e vetme · '+completed+'/140 të përfunduara</div>'+(completed>=140?'<div class="pill green">✓ Cikli arriti 140 instalime të përfunduara — gati për mbyllje</div>':"")+'</div><div class="installation-batch-actions">'+(singleBatch?.is_published?'<span class="pill green">✓ Publikuar</span>':'<span class="pill">Lista nuk është publikuar</span>')+'<button type="button" onclick="showInstallationForm('+(singleBatch?"'"+singleBatch.id+"'":"null")+')">＋ Shto instalime</button></div></div>';
 }
 renderInstallationCards();
 const search=$("installationSearch"),filter=$("installationStatusFilter");
 if(search)search.addEventListener("input",renderInstallationCards);
 if(filter)filter.addEventListener("change",renderInstallationCards);
}
function renderInstallationCards(){
 const root=$("installationCards");if(!root)return;
 const isAdmin=admin(),userId=session?.user?.id;
 const normalize=value=>String(value??"").toLocaleLowerCase("sq-AL").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const query=normalize($("installationSearch")?.value||"").trim();
 const statusFilter=$("installationStatusFilter")?.value||"all";
 const matchesStatus=order=>statusFilter==="all"||(statusFilter==="taken_progress"?["claimed","in_progress"].includes(order.status):order.status===statusFilter);
 const projectFilter=$("installationProjectFilter")?.value||"all";
 const allOrders=(cache.installations||[]).filter(order=>isAdmin||order.status==="available"||order.claimed_by===userId);
 const orders=allOrders.filter(order=>{
  if(!matchesStatus(order))return false;
  if(projectFilter!=="all"&&order.project_id!==projectFilter)return false;
  if(!query)return true;
  const worker=(cache.installationWorkers||[]).find(item=>item.id===order.claimed_by);
  const project=(cache.projects||[]).find(item=>item.id===order.project_id);
  const hay=[order.customer_name,order.area,order.address,order.phone,order.modem_code,order.ott_username,order.ott_code,worker?.full_name,project?.name,order.comment].map(normalize).join(" ");
  return hay.includes(query);
 });
 const counts={
  available:allOrders.filter(x=>x.status==="available").length,
  claimed:allOrders.filter(x=>x.status==="claimed").length,
  in_progress:allOrders.filter(x=>x.status==="in_progress").length,
  completed:allOrders.filter(x=>x.status==="completed").length,
  not_possible:allOrders.filter(x=>x.status==="not_possible").length
 };
 const total=allOrders.length;
 const summary=$("installationSummary"),counters=$("installationCounters");
 if(cache.installationError&&allOrders.length===0){
  if(summary)summary.innerHTML='<div class="evo-install-kpi total"><span class="evo-kpi-icon">!</span><span><small>Gjendja</small><b>—</b></span></div>';
  if(counters)counters.textContent="Të dhënat nuk u morën nga serveri; numri real i instalimeve nuk mund të shfaqet.";
  root.innerHTML='<div class="evo-install-error-state" role="alert"><b>Nuk u lidhëm me serverin e instalimeve</b><p>Instalimet ekzistuese nuk janë fshirë. Provo përsëri lidhjen për t’i ngarkuar në panel.</p><button type="button" id="installationRetryBtn" class="primary">↻ Provo përsëri</button></div>';
  const retry=$("installationRetryBtn");if(retry)retry.addEventListener("click",()=>{$("refreshInstallationsBtn")?.click()});
  return;
 }
 const summaryItems=[
  ["Gjithsej instalime",total,"▱","total"],
  ["Të lira",counts.available,"◉","available"],
  ["Të marra / Në proces",counts.claimed+counts.in_progress,"▶","progress"],
  ["Të kryera",counts.completed,"✓","completed"],
  ["S’bëhet",counts.not_possible,"×","notpossible"]
 ];
 if(summary){const statusForTone={total:"all",available:"available",progress:"taken_progress",completed:"completed",notpossible:"not_possible"};summary.innerHTML=summaryItems.map(([label,count,icon,tone])=>'<div class="evo-install-kpi '+tone+'" role="button" tabindex="0" data-install-status="'+statusForTone[tone]+'" aria-label="Shfaq instalimet: '+esc(label)+'" title="Shtyp për të parë instalimet"><span class="evo-kpi-icon">'+icon+'</span><span><small>'+label+'</small><b>'+count+'</b></span></div>').join("");summary.querySelectorAll("[data-install-status]").forEach(tile=>{const activate=()=>{const select=$("installationStatusFilter");if(select){select.value=tile.dataset.installStatus;renderInstallationCards();$("installationCards")?.scrollIntoView({behavior:"smooth",block:"start"});}};tile.addEventListener("click",activate);tile.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();activate();}});});}
 if(counters)counters.textContent="Duke shfaqur "+orders.length+" nga "+total+" instalime të disponueshme për këtë llogari."+(cache.installationError?" Të dhënat mund të mos jenë të përditësuara.":"");
 const statusLabel={available:"E lirë",claimed:"E marrë përsipër",in_progress:"Në proces",completed:"E kryer",not_possible:"S’bëhet instalimi"};
 // Format phone for display only; never write back to the installation record.
 const localCustomerPhone=raw=>{
  const digits=String(raw||"").replace(/\D/g,"");
  if(!digits)return null;
  let local=digits;
  if((digits.startsWith("383")||digits.startsWith("377"))&&digits.length===11)local="0"+digits.slice(3);
  else if(digits.length===8&&digits.startsWith("4"))local="0"+digits;
  if(!/^0[34][0-9]{7}$/.test(local))return {display:String(raw).trim(),dial:String(raw).trim().replace(/[^0-9+]/g,"")};
  const display=local.replace(/^(\d{3})(\d{3})(\d{3})$/,"$1 $2 $3");
  const dial="+383"+local.slice(1);
  return {display,dial};
 };
 const card=order=>{
  const own=order.claimed_by===userId,worker=(cache.installationWorkers||[]).find(x=>x.id===order.claimed_by),project=(cache.projects||[]).find(x=>x.id===order.project_id);
  const entries=(cache.installationEntries||[]).filter(x=>x.installation_id===order.id);
  const dataItem=(label,value)=>'<div class="evo-install-data-cell"><small>'+label+'</small><b>'+esc(value||"—")+'</b></div>';
  const statusClass=["available","claimed","in_progress","completed","not_possible"].includes(order.status)?order.status:"available";
  const statusChip='<span class="evo-install-status '+statusClass+'">'+(statusLabel[statusClass]||"Status i panjohur")+'</span>';
  const action=isAdmin
   ?'<button type="button" onclick="editInstall(\''+order.id+'\')">✎ Ndrysho</button>'+((order.status==="claimed"||order.status==="in_progress")?'<button class="danger" type="button" onclick="releaseInstall(\''+order.id+'\')">Liro</button>':((order.status==="completed"||order.status==="not_possible")?'<button type="button" onclick="reopenInstall(\''+order.id+'\')">Rikthe në listë</button>':""))
   :(order.status==="available"?'<button type="button" class="primary evo-install-claim" onclick="claimInstall(\''+order.id+'\')">✓ Merr përsipër</button>':own&&![ "completed","not_possible"].includes(order.status)?'<button type="button" class="primary" onclick="openInstallUpdate(\''+order.id+'\')">💬 Koment / Përditëso statusin</button><button type="button" onclick="addInstallEntry(\''+order.id+'\')">＋ Material</button>':"");
  const place=[order.area,order.address].filter(Boolean).map(esc).join(" · ");
  const phone=localCustomerPhone(order.phone);
  const phoneMarkup=phone?'<a href="tel:'+esc(phone.dial)+'" aria-label="Thirr klientin '+esc(phone.display)+'" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(148,163,184,.45);text-underline-offset:3px;display:inline-block;min-height:28px;padding:3px 0;touch-action:manipulation">'+esc(phone.display)+'</a>':"Pa telefon";
  const footer=(entries.length?'<details><summary>Materialet / shpenzimet ('+entries.length+')</summary><ul>'+entries.map(item=>'<li>'+esc(item.description)+' — '+esc(item.quantity)+' '+esc(item.unit)+(item.amount!=null?' · '+esc(item.amount)+' €':"")+'</li>').join("")+'</ul></details>':'<span class="small muted">Materialet / shpenzimet: 0</span>')+
   (order.comment?'<div class="notice evo-install-comment">'+esc(order.comment)+'</div>':"")+
   (project?'<span class="small muted">Projekti: '+esc(project.name)+'</span>':"")+
   (worker?'<div class="evo-install-claimed-by" style="padding:8px 10px;border:1px solid rgba(34,197,94,.35);border-radius:9px;background:rgba(34,197,94,.08);color:#8ee5bd">👤 E mori përsipër: <b>'+esc(worker.full_name||"Punëtor")+'</b></div>':(order.status==="claimed"||order.status==="in_progress"?'<span class="small muted">Përgjegjësi nuk u ngarkua.</span>':""));
  return '<article class="evo-install-list-row"><span class="evo-install-row-number"></span><div class="evo-install-customer"><span class="evo-install-person-icon">♙</span><span class="evo-install-customer-main"><b>'+esc(order.customer_name||"Klient pa emër")+'</b><small>'+ (place||"Lokacioni nuk është shënuar")+'</small></span></div><div class="evo-install-phone">'+phoneMarkup+'</div>'+dataItem("MODEMI",order.modem_code)+dataItem("USERNAME",order.ott_username)+dataItem("KODI OTT",order.ott_code)+'<div class="evo-install-row-actions">'+statusChip+action+'</div><div class="evo-install-row-meta">'+footer+'</div></article>';
 };
 const group=(key,title,icon,className,items)=>{
  if(statusFilter!=="all"&&items.every(item=>!matchesStatus(item)))return "";
  const filtered=items.filter(item=>orders.includes(item));
  if(statusFilter!=="all"&&!filtered.length)return "";
  const display=filtered;
  return '<details class="evo-install-group '+className+'" open><summary><span aria-hidden="true">'+icon+'</span><span>'+title+'</span><span class="evo-group-count">'+display.length+'</span></summary><div class="evo-install-group-body">'+(display.map((item,index)=>{const markup=card(item);return markup.replace('class="evo-install-row-number"></span>','class="evo-install-row-number">'+(index+1)+'</span>')}).join("")||'<div class="empty">Nuk ka instalime në këtë kategori.</div>')+'</div></details>';
 };
 const available=allOrders.filter(x=>x.status==="available");
 const inProgress=allOrders.filter(x=>x.status==="claimed"||x.status==="in_progress");
 const completed=allOrders.filter(x=>x.status==="completed");
 const notPossible=allOrders.filter(x=>x.status==="not_possible");
 const html=group("progress","Të marra / në proces","▶","is-progress",inProgress)
  +group("available","Të lira për marrje","◉","is-available",available)
  +group("completed","Të kryera","✓","is-completed",completed)
  +group("notpossible","S’bëhet instalimi","×","is-notpossible",notPossible);
 root.innerHTML=html||empty("Nuk ka instalime që përputhen me filtrat.");
}

function installImportScript(url,globalName){
 return new Promise((resolve,reject)=>{
  if(window[globalName])return resolve(window[globalName]);
  const script=document.createElement("script");script.src=url;script.async=true;
  script.onload=()=>window[globalName]?resolve(window[globalName]):reject(Error("Biblioteka nuk u ngarkua."));
  script.onerror=()=>reject(Error("Nuk u ngarkua biblioteka. Kontrollo internetin."));
  document.head.appendChild(script);
 });
}
function installNormalizeHeader(value){return String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
function installMapRecords(rows){
 const aliases={
  customer_name:["emri dhe mbiemri","emri mbiemri","emri i klientit","emri klientit","klienti","abonenti","customer name","customer","full name","name","emri"],
  address:["adresa e instalimit","adresa","address","rruga","lokacioni","installation address"],
  area:["fshati","zona","qyteti","vendbanimi","area","region","municipality","komuna"],
  phone:["nr telefoni","nr tel","telefoni","telefon","phone","mobile","contact","kontakt","msisdn"],
  external_order_no:["id e porosise","id porosise","nr porosise","numri i porosise","order id","order number","order no","external order no","reference"],
  lc:["lc","lc code","kodi lc","kod lc","contract lc","user id","user id code","userid","id perdoruesit"],
  username:["username","user name","user","login","account username","user email","llogaria"],
  ott_username:["ott username","username ott","ott user","ott user name","ott login","ott account","ott email","email ott"],
  ott_code:["kodi ott","ott code","ott password","password ott","password","pin","activation code","activation pin","kodi","user ott","user ott id"],
  modem_code:["modemi","modem","modem code","serial modem","model modem","router code"],
  comment:["comment","comments","note","notes","koment","shënim","shenim","vërejtje","verejtje","remarks","shënime"]
 };
 const normalize=installNormalizeHeader;
 const normalized=(rows||[]).map(row=>Object.fromEntries(Object.entries(row||{}).map(([key,value])=>[normalize(key),String(value??"").trim()])));
 return normalized.filter(row=>Object.values(row).some(Boolean)).map(row=>{
  const order={};for(const [key,names] of Object.entries(aliases)){
   const match=names.map(normalize).find(name=>row[name]!==undefined&&row[name]!=="");
   order[key]=match?row[match]:"";
  }
  return order;
 }).filter(x=>x.customer_name.length>1);
}
function installTelekomRow(b,c,e,f){
 const raw=String(e||"").trim();
 if(!raw)return null;
 const normalized=raw.replace(/[‐‑‒–—]/g,"-").replace(/\s+/g," ").trim();
 const match=normalized.match(/^(.*?)\s*-\s*(\+?\d[\d\s()-]{6,18})\s*-\s*(.+)$/i);
 const parts=String(f||"").split(",").map(x=>x.trim()).filter(Boolean);
 const name=match?match[1].trim():normalized;
 const phone=match?match[2].replace(/\D/g,""):"";
 let modem="",ott="";
 if(match){
  const tail=match[3].replace(/\s+/g,"").replace(/\s*-\s*OTT\s*-\s*/ig,"-OTT-");
  const ottMatch=tail.match(/^(.*?)-OTT-([A-Z0-9]{4,})$/i);
  if(ottMatch){modem=ottMatch[1].replace(/-+$/,"");ott=ottMatch[2]}

 }
 return {customer_name:name,address:String(b||"").trim(),area:String(c||"").trim(),phone,modem_code:modem,ott_username:parts[0]||"",ott_code:ott};
}
function installParseTelekomSheet(sheet,XLSX){
 const matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:"",raw:false});
 if(!matrix.length)return [];
 const norm=installNormalizeHeader;
 const headerAliases=["customer name","full name","emri i klientit","emri","ott username","username","ott code","kodi ott","phone","telefoni","address","adresa"];
 let headerIndex=-1,bestScore=0;
 for(let i=0;i<Math.min(matrix.length,15);i++){
  const cells=(matrix[i]||[]).map(norm);
  const score=headerAliases.filter(h=>cells.includes(norm(h))).length;
  if(score>bestScore){bestScore=score;headerIndex=i}
 }
 if(bestScore>=2){
  const headers=matrix[headerIndex].map((h,i)=>String(h||"Kolona "+(i+1)).trim());
  const records=matrix.slice(headerIndex+1).filter(row=>(row||[]).some(v=>String(v??"").trim())).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row?.[i]??""])));
  const mapped=installMapRecords(records);
  if(mapped.length)return mapped;
 }
 // Legacy Telekom export: keep the historic layout as a fallback only when no usable header row exists.
 const data=matrix.map(r=>installTelekomRow(r[1],r[2],r[4],r[5])).filter(Boolean);
 if(data.length)return data;
 return installMapRecords(XLSX.utils.sheet_to_json(sheet,{defval:"",raw:false}));
}
function installParseLabeledOcr(text){
 const lines=String(text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const find=re=>{for(const line of lines){const m=line.match(re);if(m&&m[1])return m[1].replace(/^[:：= -]+|[:：= -]+$/g,"").trim()}return ""};
 const name=find(/^(?:EMRI(?:\s+I\s+KLIENTIT)?|KLIENTI|CUSTOMER(?:\s+NAME)?|FULL\s+NAME)\s*[:：= -]?\s*(.+)$/i);
 const area=find(/^(?:ZONA|FSHATI|QYTETI|VENDBANIMI|AREA)\s*[:：= -]?\s*(.+)$/i);
 const phoneRaw=find(/^(?:NUMRI(?:\s+I)?|NR(?:\s+TEL)?|TELEFONI|PHONE|MOBILE)\s*[:：= -]?\s*(.+)$/i);
 const modem=find(/^(?:MODEMI|MODEM(?:\s+CODE)?)\s*[:：= -]?\s*(.+)$/i);
 const ott=find(/^(?:OTT(?:\s+CODE)?|KODI\s+OTT)\s*[:：= -]?\s*(.+)$/i);
 const username=find(/^(?:USERNAME(?:\s+OTT)?|OTT\s+USERNAME|USER\s+NAME)\s*[:：= -]?\s*(.+)$/i);
 const phone=phoneRaw.replace(/[^\d+]/g,"");
 if(name.length<3||phone.replace(/\D/g,"").length<8)return [];
 return [{customer_name:name,area,phone,modem_code:modem,ott_code:ott,ott_username:username,_ocr_line:"Verifiko të gjitha fushat e lexuara nga formulari para ruajtjes."}];
}
function installParseTelekomOcr(words,width,boundaries){
 if(window.EVOInstallationOCR){
  const parsed=window.EVOInstallationOCR.parseWords(words,width,boundaries);
  if(parsed.length)return parsed;
 }
 const valid=(words||[]).filter(w=>w.text&&w.text.trim()&&w.confidence>=35&&w.bbox);
 const normalized=valid.map(w=>({text:w.text.trim(),x:(w.bbox.x0+w.bbox.x1)/2,y:(w.bbox.y0+w.bbox.y1)/2,h:w.bbox.y1-w.bbox.y0})).sort((a,b)=>a.y-b.y);
 const heights=normalized.map(w=>w.h).filter(h=>h>0).sort((a,b)=>a-b);
 const medianH=heights.length?heights[Math.floor(heights.length/2)]:18;
 const tolerance=Math.max(4,Math.min(9,medianH*.34));
 const rows=[];
 for(const word of normalized){
  let row=null,best=Infinity;
  for(const candidate of rows){
   const delta=Math.abs(candidate.y-word.y);
   if(delta<=tolerance&&delta<best){row=candidate;best=delta}
  }
  if(!row){row={y:word.y,words:[]};rows.push(row)}
  row.words.push(word);
  const ys=row.words.map(w=>w.y).sort((a,b)=>a-b);
  row.y=ys[Math.floor(ys.length/2)];
 }
 const orders=[];
 for(const row of rows.sort((a,b)=>a.y-b.y)){
  const cells=["","","",""];
  for(const w of row.words.sort((a,b)=>a.x-b.x)){
   const p=w.x/width,idx=p<.268?0:p<.325?1:p<.735?2:3;
   cells[idx]+=(cells[idx]?" ":"")+w.text;
  }
  const parsed=installTelekomRow("",[cells[0],cells[1]].filter(Boolean).join(" "),cells[2],cells[3]);
  if(parsed&&parsed.customer_name.length>2&&parsed.phone.length>=8){
   parsed.customer_name=parsed.customer_name.replace(/^[-–\s]+|[-–\s]+$/g,"").trim();
   orders.push(parsed);
  }
 }
 return orders;
}
function installParseCsv(text){
 const records=[],rows=[];let field="",row=[],quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted}else if(ch===','&&!quoted){row.push(field);field=""}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=""}else field+=ch}
 row.push(field);if(row.some(x=>x.trim()))rows.push(row);
 const head=rows.shift()||[];for(const cells of rows)records.push(Object.fromEntries(head.map((key,i)=>[key,cells[i]||""])));return records;
}
async function installPrepareUploadCanvas(source){
 let drawable=source,bitmap=null;
 if(!(source&&typeof source.getContext==="function")){
  if(typeof createImageBitmap==="function")bitmap=drawable=await createImageBitmap(source);
  else{
   const url=URL.createObjectURL(source);
   try{const image=new Image();image.src=url;await image.decode();drawable=image}
   finally{URL.revokeObjectURL(url)}
  }
 }
 const sourceWidth=drawable.width||drawable.naturalWidth,sourceHeight=drawable.height||drawable.naturalHeight;
 if(!sourceWidth||!sourceHeight)throw Error("Fotografia ose faqja e PDF-së nuk mund të lexohet.");
 const scale=Math.min(2.4,2600/sourceWidth);
 const canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(sourceWidth*scale));canvas.height=Math.max(1,Math.round(sourceHeight*scale));
 const context=canvas.getContext("2d",{willReadFrequently:true});
 context.filter="grayscale(1) contrast(1.35)";
 context.drawImage(drawable,0,0,canvas.width,canvas.height);
 context.filter="none";
 if(bitmap&&typeof bitmap.close==="function")bitmap.close();
 return canvas;
}
async function evoReadDocumentWithAI(file,targetModule,context={}){
 if(file.size>3*1024*1024||!session?.access_token)return null;
 const bytes=new Uint8Array(await file.arrayBuffer());let binary="";
 for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
 let response;
 try{
  response=await fetch("/api/document-intelligence",{
   method:"POST",
   headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
   body:JSON.stringify({filename:file.name,mime_type:file.type,content_base64:btoa(binary),target_module:targetModule,task_id:context.task_id||null})
  });
 }catch(error){console.warn("[EVO AI document fallback]",error?.message||"network_error");return null}
 const payload=await response.json().catch(()=>({}));
 if(!response.ok){
  if([422,502,503,413].includes(response.status)){
   console.warn("[EVO AI document fallback]",response.status,payload.error||"fallback");
   if(["installations","contract_catalog"].includes(targetModule))return null;
   throw Error(payload.error||"Dokumenti nuk u përpunua në këtë mjedis.");
  }
  throw Error(payload.error||"Dokumenti nuk u përpunua.");
 }
 if(!payload.document||payload.document.document_type!==targetModule){
  if(["installations","contract_catalog"].includes(targetModule))return null;
  throw Error("Dokumenti nuk u identifikua si "+targetModule+". Kontrollo skedarin dhe provo përsëri.");
 }
 return payload.document;
}
async function installReadWithAI(file,targetModule){
 const document=await evoReadDocumentWithAI(file,targetModule);
 if(!document)return null;
 if(window.EVODocumentIntelligence)return window.EVODocumentIntelligence.toInstallationOrders(document);
 return Array.isArray(document.orders)?document.orders:null;
}
async function installReadUpload(file){
 const name=file.name.toLowerCase();
 if(file.size>12*1024*1024)throw Error("Skedari duhet të jetë më i vogël se 12 MB.");
 const aiRows=await installReadWithAI(file,"installations");
 if(aiRows?.length)return aiRows;
 if(/\.(xlsx|xls)$/.test(name)){
  const XLSX=await installImportScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js","XLSX");
  const wb=XLSX.read(await file.arrayBuffer(),{type:"array",raw:true});
  const parsed=wb.SheetNames.flatMap(n=>installParseTelekomSheet(wb.Sheets[n],XLSX));
  return parsed;
 }
 if(/\.csv$/.test(name))return installMapRecords(installParseCsv(await file.text()));
 if(!(/\.(png|jpg|jpeg|webp|pdf)$/.test(name)))throw Error("Lejohen JPG, PNG, WEBP, PDF, XLSX dhe CSV.");
 let imageFiles=[file];
 if(name.endsWith(".pdf")){
  const pdfjs=await installImportScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js","pdfjsLib");
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  if(pdf.numPages>8)throw Error("PDF mund të ketë maksimum 8 faqe për një ngarkim.");
  imageFiles=[];for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n),viewport=page.getViewport({scale:2}),canvas=document.createElement("canvas");canvas.width=viewport.width;canvas.height=viewport.height;await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;imageFiles.push(canvas)}
 }
 const Tesseract=await installImportScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js","Tesseract");
 const worker=await Tesseract.createWorker("sqi+eng");
 let text="",orders=[];
 try{for(const image of imageFiles){
  const canvas=await installPrepareUploadCanvas(image);
  const result=await worker.recognize(canvas);
  text+="\n"+result.data.text;
  const width=canvas.width||1400;
  let boundaries=null;
  if(window.EVOInstallationOCR){
   try{const ctx=canvas.getContext("2d",{willReadFrequently:true});boundaries=window.EVOInstallationOCR.detectVerticalBoundaries(ctx.getImageData(0,0,canvas.width,canvas.height))}catch(error){console.warn("[EVO OCR grid detection]",error)}
  }
  orders.push(...installParseTelekomOcr(result.data.words,width,boundaries));
 }}finally{await worker.terminate()}
 const preview=document.getElementById("installOcrText");
 if(preview){preview.value=text.trim();preview.closest(".field").classList.remove("hidden")}
 const labeled=installParseLabeledOcr(text);
 if(labeled.length)return labeled;
 if(orders.length)return orders;
 throw Error("Teksti u lexua, por fushat e formularit nuk u identifikuan me siguri. Kontrollo fotografinë ose provo Excel-in origjinal.");
}
async function importInstallationFile(input){
 const file=input.files?.[0];if(!file||installImportBusy)return;
 installImportBusy=true;const status=document.getElementById("installImportStatus");if(status)status.textContent="Duke analizuar "+file.name+" me EVO AI dhe OCR rezervë…";
 try{
  const rows=await installReadUpload(file);
  if(!rows.length)throw Error("Nuk u gjet asnjë rresht.");
  const root=document.getElementById("installRows");root.innerHTML="";installationDraftRows=0;
  if(rows.length===1&&rows[0]._ocr_text){
   const note=document.createElement("div");note.className="notice";
   note.textContent="Teksti u lexua dhe ruhet më sipër. Ndarja automatike e klientëve nga fotografia nuk është e verifikuar; nuk u krijuan porosi bosh ose të pasakta. Përdor Excel/CSV për import me kolona të sakta.";
   root.appendChild(note);
   if(status)status.textContent="U lexua teksti nga fotografia. Asnjë porosi nuk u krijua pa identifikim të sigurt.";
   return;
  }
  const cap=Math.min(rows.length,300);
  for(const order of rows.slice(0,cap)){
   addInstallRow();const fields=root.lastElementChild;
   for(const [key,value] of Object.entries(order)){const el=fields.querySelector('[name="'+key+'"]');if(el){if(el.tagName==="SELECT"&&![...el.options].some(o=>o.value===value))el.add(new Option(value,value));el.value=value}}
   if(order._ocr_line){const note=document.createElement("div");note.className="notice";note.textContent="Teksti i lexuar (kontrollo dhe plotëso emrin): "+order._ocr_line;fields.appendChild(note)}
  }
  if(status)status.textContent="U lexuan "+rows.length+" klientë. Kontrollo emrin, zonën, telefonin, modemin, OTT dhe username-in para ruajtjes."+(rows.length>cap?" U shfaqën vetëm 300 të parët.":"")+(rows.some(x=>x._ocr_line)?" Kërkohet verifikimi yt para regjistrimit.":"");
 }catch(e){if(status)status.textContent="Ngarkimi dështoi: "+(e.message||e)}
 finally{installImportBusy=false}
}
function showInstallationForm(batchId=null){
 if(!admin())return;installationDraftRows=0;const existingBatch=batchId?cache.installationBatches.find(x=>x.id===batchId):null;if(batchId&&!existingBatch){alert("Lista ekzistuese nuk u gjet. Rifresko faqen.");return}
 $("installationForm").innerHTML='<div class="card"><h3>'+(existingBatch?"Shto instalime në listën ekzistuese":"Listë e re / instalime shtesë")+'</h3><form id="if" class="formgrid"><input type="hidden" name="batch_id" value="'+(existingBatch?existingBatch.id:"")+'"><div class="field"><label>Projekti i instalimeve</label><select name="project_id" required><option value="">Zgjidh projektin</option>'+((cache.projects||[]).filter(p=>p.status==="active").map(p=>'<option value="'+p.id+'" '+(existingBatch&&existingBatch.project_id===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join(""))+'</select></div><div class="field"><label>Emri i listës</label><input name="title" value="Instalimet Telekom" readonly required></div><div class="field"><label>Burimi</label><input name="source" value="Telekomi"></div><div class="field"><label>Data</label><input name="received_on" type="date" value="'+(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")})()+'"></div><div class="field full"><label>Ngarko fotografi, PDF ose Excel</label><input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.xlsx,.xls,.csv,image/*,application/pdf" onchange="importInstallationFile(this)"><div class="small muted" id="installImportStatus">Dokumenti lexohet automatikisht. Rreshtat e paqartë shënohen për kontroll; asgjë nuk ruhet pa shtypur Ruaj listën.</div></div><div class="field full hidden"><label>Teksti origjinal i lexuar nga foto/PDF</label><textarea id="installOcrText" rows="6" readonly></textarea></div><div class="field full"><div id="installRows"></div><button type="button" onclick="addInstallRow()">+ Shto klient</button></div><div class="field"><button class="primary">Ruaj listën</button></div></form></div>';
 // Do not create a required blank customer row before any verified import.
 const installationDraftKey="evo_installation_draft_v2:"+(existingBatch?existingBatch.id:"new");
 const readInstallationDraft=()=>{try{return JSON.parse(localStorage.getItem(installationDraftKey)||"null")}catch(_){return null}};
 const saveInstallationDraft=()=>{try{const rows=[...$("if").querySelectorAll(".install-row")].map(row=>Object.fromEntries([...row.querySelectorAll("input,select,textarea")].filter(field=>field.name).map(field=>[field.name,field.value])));const meta=Object.fromEntries([...$("if").querySelectorAll("[name]")].filter(field=>!field.closest(".install-row")).map(field=>[field.name,field.value]));localStorage.setItem(installationDraftKey,JSON.stringify({meta,rows,saved_at:new Date().toISOString()}))}catch(error){console.warn("[EVO installation draft]",error)}};
 const draft=readInstallationDraft();
 if(draft&&Array.isArray(draft.rows)&&draft.rows.length){const root=$("installRows");root.innerHTML="";for(const row of draft.rows){addInstallRow();const el=root.lastElementChild;for(const field of el.querySelectorAll("[name]"))if(Object.prototype.hasOwnProperty.call(row,field.name))field.value=row[field.name]}for(const field of $("if").querySelectorAll("[name]"))if(draft.meta&&Object.prototype.hasOwnProperty.call(draft.meta,field.name))field.value=draft.meta[field.name]}
 $("if").addEventListener("input",saveInstallationDraft);
 $("if").addEventListener("change",saveInstallationDraft);
 $("if").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector("button.primary");saveInstallationDraft();b.disabled=true;try{const fields=new Map([...form.querySelectorAll("[name]")].map(field=>[field.name,field.value]));const orders=[...form.querySelectorAll(".install-row")].map(row=>Object.fromEntries([...row.querySelectorAll("input,select,textarea")].filter(field=>field.name).map(field=>[field.name,field.value]))).filter(row=>row.customer_name?.trim());if(!orders.length)throw Error("Shto së paku një klient.");const check=await installationApi({action:"check_duplicates",orders});if(check.new_count===0){alert("Asnjë instalim i ri. Të gjitha "+check.duplicate_count+" rreshtat janë dublikata të instalimeve ekzistuese ose brenda kësaj liste. Drafti mbetet i ruajtur në këtë pajisje.");b.disabled=false;return;}if(!confirm("Kontrolli i dublikatave përfundoi.\\n\\nInstalime të reja: "+check.new_count+"\\nDublikata që nuk do të shtohen: "+check.duplicate_count+"\\n\\nTë vazhdohet me ruajtjen e instalimeve të reja?")){b.disabled=false;return;}let targetBatchId=String(fields.get("batch_id")||"").trim();if(!targetBatchId){const batch=await installationApi({action:"create_batch",project_id:fields.get("project_id"),title:fields.get("title"),source:fields.get("source"),received_on:fields.get("received_on")});targetBatchId=batch.batch.id;}const saved=await installationApi({action:"add_orders",batch_id:targetBatchId,orders});try{localStorage.removeItem(installationDraftKey)}catch(_){}alert("Kontrolli përfundoi.\\n\\nU shtuan: "+saved.inserted+" instalime të reja.\\nU anashkaluan: "+saved.skipped+" dublikata.\\n\\nAsnjë instalim ekzistues nuk u mbishkrua.");await refresh();go("installations")}catch(x){alert((x.message||"Gabim")+"\\n\\nTë dhënat mbeten të ruajtura si draft në këtë pajisje.");b.disabled=false}};
}
function addInstallRow(){const root=$("installRows");if(!root)return;const f=document.createElement("fieldset");f.className="install-row";f.style.cssText="border:1px solid var(--line);padding:10px;margin:10px 0;border-radius:10px";f.innerHTML='<legend>Porosi e re</legend><div class="formgrid"><div class="field"><label>Emri *</label><input name="customer_name" required></div><div class="field"><label>ID e porosisë</label><input name="external_order_no"></div><div class="field"><label>Lloji i shërbimit</label><input name="service_type" value="Internet + TV"></div><div class="field"><label>Zona / fshati</label><input name="area"></div><div class="field"><label>Adresa</label><input name="address"></div><div class="field"><label>Telefoni</label><input name="phone"></div><div class="field"><label>LC</label><input name="lc"></div><div class="field"><label>Username</label><input name="username"></div><div class="field"><label>Modemi</label><input name="modem_code"></div><div class="field"><label>OTT username</label><input name="ott_username"></div><div class="field"><label>Kodi OTT</label><input name="ott_code"></div><div class="field full"><label>Shënim nga dokumenti</label><textarea name="comment" rows="2"></textarea></div></div><button type="button" onclick="this.closest(\'fieldset\').remove()">Hiq klientin</button>';root.appendChild(f)}
async function publishInstallations(id){if(!confirm("Publiko listën për të gjithë punëtorët?"))return;try{const r=await installationApi({action:"publish",batch_id:id});alert("U publikuan "+r.published+" instalime.");await refresh();go("installations")}catch(e){alert(e.message)}}
async function editInstall(id){
 if(!admin())return;
 const order=cache.installations.find(x=>x.id===id);if(!order){alert("Instalimi nuk u gjet. Rifresko listën.");return}
 document.getElementById("evoInstallEditModal")?.remove();
 const modal=document.createElement("div");modal.id="evoInstallEditModal";
 modal.style.cssText="position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.84);display:flex;align-items:center;justify-content:center;padding:14px";
 const fields=[["external_order_no","ID e porosisë",120],["customer_name","Emri i klientit *",200],["service_type","Lloji i shërbimit",120],["area","Zona / fshati",200],["address","Adresa",500],["phone","Telefoni",60],["lc","LC",200],["username","Username",200],["modem_code","Kodi i modemit",100],["ott_username","OTT username",200],["ott_code","Kodi OTT",200]];
 modal.innerHTML='<section class="card" role="dialog" aria-modal="true" style="width:min(620px,100%);max-height:92dvh;overflow:auto;background:#09090d;border:2px solid #e21c2b;padding:18px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">✏️ Ndrysho instalimin</h3><button type="button" data-close>✕</button></div><p class="small muted">ID i porosisë dhe statusi i punëtorit ruhen. Instalimi nuk hiqet dhe nuk publikohet përsëri.</p><form id="evoInstallEditForm" class="formgrid" style="margin-top:14px">'+fields.map(([name,label,max])=>'<div class="field"><label for="evoEdit_'+name+'">'+label+'</label><input id="evoEdit_'+name+'" name="'+name+'" maxlength="'+max+'"></div>').join("")+'<div class="field full"><div class="notice">Ndryshimet ruhen në të njëjtën porosi dhe regjistrohen në historik.</div><div class="row" style="justify-content:flex-end"><button type="button" data-close>Anulo</button><button class="primary" type="submit">Ruaj ndryshimet</button></div></div></form></section>';
 document.body.appendChild(modal);
 for(const [name] of fields)modal.querySelector('[name="'+name+'"]').value=order[name]||"";
 const close=()=>modal.remove();modal.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",close));modal.addEventListener("click",e=>{if(e.target===modal)close()});
 const form=modal.querySelector("form"),save=form.querySelector('[type="submit"]');
 form.addEventListener("submit",async e=>{
  e.preventDefault();const payload={action:"update_order",installation_id:id};
  for(const [name] of fields)payload[name]=form.elements.namedItem(name).value.trim();
  if(payload.customer_name.length<2){alert("Shkruaj emrin e klientit.");return}
  save.disabled=true;save.textContent="Duke ruajtur...";
  try{const result=await installationApi(payload);close();await refresh();go("installations");alert(result.history_saved===false?"Instalimi u ndryshua, por historiku nuk u regjistrua.":"Instalimi u korrigjua me sukses. Porosia, punëtori dhe statusi mbetën të pandryshuar.")}
  catch(error){alert(error.message||"Ndryshimi nuk u ruajt.");save.disabled=false;save.textContent="Ruaj ndryshimet"}
 });
 modal.querySelector("#evoEdit_customer_name").focus();
}
async function claimInstall(id){try{await installationApi({action:"claim",installation_id:id});await refresh();go("installations")}catch(e){alert(e.message);await refresh();go("installations")}}
function openInstallUpdate(id){
 const existing=$("evoInstallUpdateModal");if(existing)existing.remove();
 const modal=document.createElement("div");modal.id="evoInstallUpdateModal";
 modal.style.cssText="position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72)";
 modal.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="evoInstallUpdateTitle" style="width:min(480px,100%);max-height:90dvh;overflow:auto;background:var(--card,#102238);color:var(--text,#fff);border:1px solid rgba(148,163,184,.28);border-radius:18px;padding:20px;box-shadow:0 24px 80px rgba(0,0,0,.45)"><h2 id="evoInstallUpdateTitle" style="margin:0 0 8px;font-size:21px">Koment / Përditëso statusin</h2><p style="margin:0 0 14px;color:var(--muted,#aab8c8);line-height:1.5">Shkruaj koment ose arsyen, pastaj zgjidh si do ta dërgosh.</p><label for="evoInstallUpdateComment" style="display:block;font-weight:600;margin-bottom:7px">Koment / Arsyeja</label><textarea id="evoInstallUpdateComment" rows="4" placeholder="Shkruaj çfarë ndodhi te klienti…" style="box-sizing:border-box;width:100%;resize:vertical;min-height:110px;padding:12px;border-radius:12px;border:1px solid rgba(148,163,184,.35);background:var(--input,#080f1a);color:inherit;font:inherit;margin-bottom:14px"></textarea><div style="display:grid;grid-template-columns:1fr;gap:9px"><button type="button" data-install-update="in_progress" class="evo-action-blue" style="min-height:46px">▶ Në proces</button><button type="button" data-install-update="completed" class="primary" style="min-height:46px">✓ U kry</button><button type="button" data-install-update="not_possible" class="danger" style="min-height:46px">✕ Nuk kryhet</button><button type="button" id="evoInstallUpdateCancel" style="min-height:42px">Anulo</button></div></section>';
 document.body.appendChild(modal);
 const textarea=modal.querySelector("#evoInstallUpdateComment");
 modal.querySelector("#evoInstallUpdateCancel").addEventListener("click",()=>modal.remove());
 modal.addEventListener("click",event=>{if(event.target===modal)modal.remove()});
 modal.querySelectorAll("[data-install-update]").forEach(button=>button.addEventListener("click",async()=>{
  const status=button.dataset.installUpdate,comment=textarea.value.trim();
  if(status==="not_possible"&&!comment){textarea.focus();textarea.style.borderColor="#ef4444";textarea.placeholder="Shkruaj arsyen pse instalimi nuk kryhet…";return}
  modal.querySelectorAll("button").forEach(item=>item.disabled=true);button.textContent="Duke dërguar…";
  try{await installationApi({action:"update_status",installation_id:id,status,comment});modal.remove();await refresh();go("installations")}
  catch(error){modal.querySelectorAll("button").forEach(item=>item.disabled=false);button.textContent=status==="in_progress"?"▶ Në proces":status==="completed"?"✓ U kry":"✕ Nuk kryhet";alert(error.message||"Komenti/statusi nuk u ruajt.")}
 }));
 textarea.focus();
}
async function addInstallEntry(id){const description=prompt("Materiali / puna / shpenzimi (p.sh. Drop 150m, pigtail, splicing):");if(description===null)return;const quantity=prompt("Sasia:","1");if(quantity===null)return;const unit=prompt("Njësia:","m");if(unit===null)return;const type=prompt("Lloji: material, work ose expense","material");if(type===null)return;const amount=type==="expense"?prompt("Shuma në euro:","0"):null;try{await installationApi({action:"add_entry",installation_id:id,description,quantity,unit,entry_type:type,amount});await refresh();go("installations")}catch(e){alert(e.message)}}
async function reopenInstall(id){if(!confirm("Riktheje instalimin në listën e lirë?"))return;try{await installationApi({action:"reopen",installation_id:id});await refresh();go("installations")}catch(e){alert(e.message)}}
async function releaseInstall(id){if(!admin())return;if(!confirm("Liroje këtë instalim dhe ktheje te lista e lirë për të gjithë punëtorët? Punëtori aktual hiqet nga caktimi, ndërsa historiku ruhet."))return;try{await installationApi({action:"release",installation_id:id,note:"Drejtori e liroi instalimin nga paneli i instalimeve."});await refresh();go("installations");alert("Instalimi u lirua dhe është përsëri i disponueshëm.")}catch(e){alert(e.message||"Instalimi nuk u lirua.")}}

function renderPriorityTasks(){
 const v=$("view"),adminMode=admin();
 const taskStage=task=>!task.is_active?2:(task.claimed_by?1:0);
 const allVisibleTasks=[...(cache.priorityTasks||[])].sort((a,b)=>taskStage(a)-taskStage(b)||String(b.due_date||"").localeCompare(String(a.due_date||"")));
 const visibleTasks=allVisibleTasks.slice(0,10);
 const pendingCount=allVisibleTasks.filter(x=>taskStage(x)===0).length;
 const progressCount=allVisibleTasks.filter(x=>taskStage(x)===1).length;
 const completedCount=allVisibleTasks.filter(x=>taskStage(x)===2).length;
 v.innerHTML=shell("Intervenimet",adminMode?"Regjistri teknik i intervenimeve dhe riparimeve.":"Regjistri i intervenimeve. Shto koment dhe raporto punën e kryer.")
  +(adminMode?'<button class="primary evo-create-intervention-cta" type="button" onclick="showPriorityTaskForm()" style="display:flex;width:100%;box-sizing:border-box;justify-content:center;align-items:center;gap:8px;margin:16px 0;padding:16px 18px;min-height:56px;border-radius:16px;font-size:16px;font-weight:800;white-space:normal;text-align:center">＋ HAP INTERVENIM TË RI</button><div id="priorityTaskForm"></div>':"")
  +(cache.priorityError?msg(cache.priorityError,"error"):"")
  +'<section class="card evo-intervention-board" style="padding:14px">'
  +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:9px;margin-bottom:16px">'
  +'<div style="border:1px solid #ef4444;border-radius:14px;padding:11px;background:rgba(239,68,68,.09)"><div style="color:#f87171;font-weight:700">Në pritje</div><div style="font-size:25px;font-weight:800">'+pendingCount+'</div></div>'
  +'<div style="border:1px solid #f59e0b;border-radius:14px;padding:11px;background:rgba(245,158,11,.09)"><div style="color:#fbbf24;font-weight:700">Në proces</div><div style="font-size:25px;font-weight:800">'+progressCount+'</div></div>'
  +'<div style="border:1px solid #22c55e;border-radius:14px;padding:11px;background:rgba(34,197,94,.09)"><div style="color:#4ade80;font-weight:700">Të përfunduara</div><div style="font-size:25px;font-weight:800">'+completedCount+'</div></div>'
  +'</div><div class="small muted" style="margin:0 0 12px">Intervenimet ndahen sipas statusit. Të përfunduarat qëndrojnë gjithmonë në fund.'+(allVisibleTasks.length>10?' Shfaqen 10 nga '+allVisibleTasks.length+' intervenime.':'')+'</div>'
  +'<div id="priorityRegisterRows" class="evo-intervention-register" style="display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0"></div></section>';
 const root=$("priorityRegisterRows");
 if(!visibleTasks.length){root.innerHTML='<div class="muted" style="padding:24px;text-align:center">Nuk ka intervenime të regjistruara.</div>';return;}
 const positionOptions='<option value="">Zgjidh pozicionin</option>'+(cache.positions||[]).filter(x=>x.is_active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(adminMode?x.name:shortWorkerPositionName(x.name))+'</option>').join("");
 const sections=[
  {stage:0,title:"NË PRITJE",count:pendingCount,color:"#ef4444",soft:"rgba(239,68,68,.10)",icon:"◷"},
  {stage:1,title:"NË PROCES",count:progressCount,color:"#f59e0b",soft:"rgba(245,158,11,.10)",icon:"⚙"},
  {stage:2,title:"TË PËRFUNDUARA",count:completedCount,color:"#22c55e",soft:"rgba(34,197,94,.10)",icon:"✓"}
 ];
 root.innerHTML=sections.filter(section=>section.count>0).map(section=>{
  const cards=visibleTasks.filter(task=>taskStage(task)===section.stage).map((task,index)=>{
   const updates=(cache.priorityUpdates||[]).filter(x=>x.task_id===task.id);
   const claimant=task.claimed_by?(cache.priorityWorkers||[]).find(p=>p.id===task.claimed_by):null;
   const claimantUpdate=task.claimed_by?updates.find(x=>x.worker_id===task.claimed_by):null;
   const closed=!task.is_active,person=claimant?.full_name||"—";
   const statusLabel=update=>({new:"Në pritje",accepted:"E marrë përsipër",in_progress:"Në proces",completed:"E përfunduar"}[update.status]||update.status||"Përditësim");
   const updateHistory=updates.length?'<div class="evo-intervention-history"><b>Historiku i intervenimit</b>'+updates.map(update=>{
    const worker=(cache.priorityWorkers||[]).find(x=>x.id===update.worker_id);
    const when=update.completed_at||update.started_at||update.accepted_at||update.updated_at;
    return '<div class="evo-intervention-history-item"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc(worker?.full_name||"Punëtor")+'</b><span class="small muted">'+esc(statusLabel(update))+(when?' · '+esc(new Date(when).toLocaleString("sq-AL")):"")+'</span></div>'+(update.completion_comment?'<div style="white-space:pre-wrap;margin-top:5px">'+esc(update.completion_comment)+'</div>':"")+'</div>';
   }).join("")+'</div>':"";
   const detailId="intervention-detail-"+task.id;
   const details='<div class="evo-intervention-detail" id="'+esc(detailId)+'" hidden style="padding:13px;border-top:1px solid var(--line);background:rgba(127,127,127,.045);display:none;gap:10px">'
    +'<div style="white-space:pre-wrap">'+esc(task.description||"Pa përshkrim shtesë.")+'</div>'
    +(task.resolution_note?'<div class="notice success"><b>Shënimi i mbylljes:</b><div style="white-space:pre-wrap;margin-top:5px">'+esc(task.resolution_note)+'</div></div>':"")
    +updateHistory
    +(!adminMode&&!closed&&!task.claimed_by?'<button type="button" data-priority-claim="true" data-task-id="'+esc(task.id)+'">Merr përsipër</button>':"")
    +(!adminMode&&!closed&&task.claimed_by&&task.claimed_by!==profile.id?'<div class="notice">E mori përsipër: '+esc(person)+'</div>':"")
    +(!adminMode&&!closed&&task.claimed_by===profile.id?'<button type="button" class="primary" data-priority-action="true" data-task-id="'+esc(task.id)+'" data-next-status="completed">Raporto punën dhe mbyll intervenimin</button>':"")
    +(adminMode?'<div class="small muted">'+(task.claimed_by?'Përgjegjës: '+esc(person):"Ende pa përgjegjës")+(claimantUpdate?.completed_at?' · Përfunduar: '+new Date(claimantUpdate.completed_at).toLocaleString("sq-AL"):"")+'</div>':"")
    +(adminMode&&!task.project_id?'<div class="field"><label>Lidhe me projektin</label><select data-priority-project><option value="">Zgjidh projektin</option>'+(cache.projects||[]).filter(x=>x.status==="active"&&String(x.name||"").trim().toLocaleLowerCase("sq-AL")==="intervenimet").map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")+'</select><button type="button" data-priority-assign-project="true" data-task-id="'+esc(task.id)+'">Ruaj projektin</button></div>':(task.project_id?'<div class="small muted">Projekti: '+esc((cache.projects||[]).find(x=>x.id===task.project_id)?.name||"I lidhur")+'</div>':""))
    +(adminMode&&task.is_active?'<button type="button" data-priority-release="true" data-task-id="'+esc(task.id)+'">↩ Liro intervenimin</button>':"")
    +'</div>';
   return '<article class="evo-intervention-card" style="border:1px solid var(--line);border-left:5px solid '+section.color+';border-radius:15px;overflow:hidden;background:var(--card,rgba(8,24,45,.72));box-shadow:0 4px 14px rgba(0,0,0,.10)">'
    +'<div style="padding:13px;display:grid;gap:9px">'
    +'<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap"><div style="min-width:0;flex:1"><div style="font-weight:800;font-size:16px;line-height:1.35">'+(index+1)+'. '+esc(task.title)+'</div><div class="small muted" style="margin-top:4px">'+esc(task.client_name||"")+'</div></div><span class="pill" style="background:'+section.soft+';color:'+section.color+';border:1px solid '+section.color+'">'+(section.stage===2?"E përfunduar":section.stage===1?"Në proces":"Në pritje")+'</span></div>'
    +'<div style="display:flex;gap:8px 16px;flex-wrap:wrap;font-size:13px"><span>⌖ '+esc(task.location||"Lokacion pa shënuar")+'</span><span>▦ '+esc(task.due_date||"—")+'</span><span>♙ '+(task.claimed_by?'Përgjegjës: '+esc(person):"Pa përgjegjës")+'</span></div>'
    +(section.stage===2&&claimantUpdate?.completion_comment?'<div style="padding:10px;border:1px solid #22c55e;border-radius:11px;background:rgba(34,197,94,.08)"><b style="color:#4ade80">Koment i përfundimit:</b><div style="white-space:pre-wrap;margin-top:4px">'+esc(claimantUpdate.completion_comment)+'</div></div>':"")
    +'<div><button type="button" data-intervention-detail="'+esc(task.id)+'" aria-expanded="false" style="width:100%">Hap detajet ▾</button></div></div>'+details+'</article>';
  }).join("");
  return '<section class="evo-intervention-section" data-intervention-stage="'+section.stage+'" style="border:1px solid '+section.color+';border-radius:17px;padding:10px;background:'+section.soft+';min-width:0;overflow:hidden">'
   +'<div style="display:flex;align-items:center;gap:10px;padding:4px 4px 12px;color:'+section.color+';font-weight:850"><span style="font-size:23px">'+section.icon+'</span><span>'+section.title+'</span><span aria-label="'+section.count+' intervenime" style="margin-left:auto;min-width:32px;text-align:center;border-radius:999px;padding:4px 10px;background:'+section.color+'22;border:1px solid '+section.color+';font-weight:900">'+section.count+'</span></div>'
   +'<div class="evo-intervention-card-list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:10px;align-items:start">'+cards+'</div></section>';
 }).join("");
 bindPriorityTaskToggles(v);
 if(!v.dataset.interventionRegisterBound){
  v.dataset.interventionRegisterBound="true";
  v.addEventListener("click",event=>{
   const button=event.target.closest("[data-intervention-detail]");
   if(!button||!v.contains(button))return;
   const detail=document.getElementById("intervention-detail-"+button.dataset.interventionDetail);
   if(!detail)return;
   const opening=detail.hidden;
   detail.hidden=!opening;
   detail.style.display=opening?"grid":"none";
   button.setAttribute("aria-expanded",String(opening));
   button.textContent=opening?"Mbyll detajet ▴":"Hap detajet ▾";
  });
 }
}
function showPriorityTaskForm(){
 if(!admin())return;const root=$("priorityTaskForm");if(!root)return;
 const interventionProject=(cache.projects||[]).find(x=>x.status==="active"&&String(x.name||"").trim().toLocaleLowerCase("sq-AL")==="intervenimet");
 if(!interventionProject){root.innerHTML='<div class="card">'+msg('Projekti aktiv "Intervenimet" nuk u gjet. Krijo ose aktivizo projektin para hapjes së intervenimit.',"error")+'</div>';return;}
 root.innerHTML='<div class="card"><h3>Intervenim i ri</h3><p class="small muted">Regjistro një ndërhyrje në rrjet, defekt, montim FDB-je ose punë tjetër që duhet të merret përsipër nga një punëtor.</p><form id="priorityTaskCreate" class="formgrid"><div class="field full"><label>Projekti</label><div class="notice">Ky intervenim lidhet automatikisht me projektin <b>Intervenimet</b>.</div></div><div class="field full"><label>Emri i klientit *</label><input name="client_name" maxlength="200" required placeholder="Emri dhe mbiemri i klientit"></div><div class="field full"><label>Titulli i intervenimit *</label><input name="title" maxlength="160" required placeholder="P.sh. Montimi i FDB-së"></div><div class="field full"><label>Lokacioni *</label><input name="location" maxlength="300" required placeholder="Fshati, rruga, FDB/ODF ose pika e defektit"></div><div class="field full"><label>Përshkrimi dhe udhëzimet *</label><textarea name="description" maxlength="4000" required placeholder="Shkruaj çfarë duhet të kryhet, materialet dhe udhëzimet..."></textarea></div><div class="field full"><label>Lexo dokumentin e intervenimit (opsionale)</label><input id="priorityDocumentFile" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,application/pdf,image/*"><div class="row"><button type="button" id="priorityDocumentRead">Plotëso formularin nga dokumenti</button></div><div id="priorityDocumentStatus" class="small muted">EVO nxjerr të dhënat si propozim. Kontrolloji dhe ndryshoji para se t’ua dërgosh punëtorëve.</div></div><div class="field full"><div class="notice">Intervenimi shfaqet për të gjithë punëtorët. Pas riparimit, punëtori shkruan komentin dhe e mbyll intervenimin.</div><div class="row"><button class="primary" type="submit">Dërgo ndërhyrjen te punëtorët</button><button type="button" onclick="document.getElementById(\'priorityTaskForm\').innerHTML=\'\'">Anulo</button></div></div></form></div>';
 const documentReadButton=$("priorityDocumentRead");
 if(documentReadButton)documentReadButton.onclick=async()=>{
  const file=$("priorityDocumentFile")?.files?.[0],status=$("priorityDocumentStatus");
  if(!file){status.textContent="Zgjidh dokumentin e intervenimit.";return}
  if(file.size>3*1024*1024){status.textContent="Dokumenti duhet të jetë deri 3 MB për përpunim AI.";return}
  documentReadButton.disabled=true;status.textContent="EVO po lexon dokumentin…";
  try{
   const document=await evoReadDocumentWithAI(file,"interventions");
   if(!document?.rows?.length)throw new Error("Nuk u identifikuan të dhëna të intervenimit në dokument.");
   const draft=window.EVODocumentIntelligence.toInterventionDraft(document),form=$("priorityTaskCreate");
   form.querySelector('[name="client_name"]').value=draft.client_name;
   form.querySelector('[name="title"]').value=draft.title;
   form.querySelector('[name="location"]').value=draft.location;
   form.querySelector('[name="description"]').value=draft.description;
   status.textContent="U lexuan "+document.rows.length+" rreshta. Kontrollo klientin, titullin, lokacionin dhe përshkrimin. Asnjë intervenim nuk u dërgua ende.";
  }catch(error){status.textContent=error.message||"Dokumenti nuk u lexua."}
  finally{documentReadButton.disabled=false}
 };
 $("priorityTaskCreate").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),fd=new FormData(form);button.disabled=true;button.textContent="Duke dërguar...";try{const result=await priorityApi({action:"create",project_id:interventionProject.id,client_name:fd.get("client_name"),title:fd.get("title"),location:fd.get("location"),description:fd.get("description")});alert("Ndërhyrja iu caktua "+result.assigned+" punëtorëve. Njoftime të dërguara: "+result.sent+". Pa njoftime aktive: "+result.withoutSubscription+".");await refresh();go("priorities")}catch(error){alert(error.message||"Ndërhyrja nuk u dërgua.");button.disabled=false;button.textContent="Dërgo ndërhyrjen te punëtorët"}};
}
async function claimPriorityTask(taskId){
 try{
  await priorityApi({action:"claim",task_id:taskId});
  await refresh();
  if(page!=="dashboard")go("priorities");
 }catch(error){
  await refresh().catch(()=>{});
  throw error;
 }
}
async function updatePriorityStatus(taskId,status,completionComment=""){await priorityApi({action:"update_status",task_id:taskId,status,completion_comment:completionComment});await refresh();if(page!=="dashboard")go("priorities")}
async function showPriorityCompletionForm(taskId){
 const prior=document.getElementById("priorityCompletionModal");if(prior)prior.remove();
 const task=(cache.priorityTasks||[]).find(x=>x.id===taskId);
 const activeProjects=(cache.projects||[]).filter(x=>x.status==="active"&&String(x.name||"").trim().toLocaleLowerCase("sq-AL")!=="intervenimet");
 const residential=activeProjects.find(x=>String(x.name||"").trim().toLocaleLowerCase("sq-AL")==="objektet banesore – faza 3");
 const {data:subprojects,error:subprojectLoadError}=await db.from("evo_project_subprojects").select("id,project_id,name,location_aliases").eq("is_active",true).order("name");
 if(subprojectLoadError){alert("Nënprojektet nuk u ngarkuan: "+subprojectLoadError.message);return}
 const activeSubprojects=subprojects||[];
 const isOdf=/\bodf\b/i.test([task?.title,task?.location,task?.description].filter(Boolean).join(" "));
 const normalizeProjectText=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/[^a-z0-9]+/g," ").trim();
 const stopWords=new Set(["dhe","per","nga","ne","te","me","nga","projekt","pune","punet","faza","objekt","objekti"]);
 const inferProject=text=>{
  const source=normalizeProjectText(text),tokens=new Set(source.split(/\s+/).filter(x=>x.length>2&&!stopWords.has(x)));
  const ranked=activeProjects.map(project=>{
   const name=normalizeProjectText(project.name),locationAliases=String(project.location||"").split(/[,;|]+/).map(normalizeProjectText).filter(x=>x.length>3),description=normalizeProjectText(project.description);
   let score=0;
   if(name&&source.includes(name))score+=10;
   if(locationAliases.some(alias=>source.includes(alias)))score+=6;
   for(const token of tokens){if(name.split(/\s+/).includes(token))score+=2;if(locationAliases.some(alias=>alias.split(/\s+/).includes(token)))score+=1.5;if(description.split(/\s+/).includes(token))score+=0.5;}
   return {id:project.id,score};
  }).sort((a,b)=>b.score-a.score);
  return ranked[0]?.score>=4&&ranked[0].score-(ranked[1]?.score||0)>=2?ranked[0].id:"";
 };
 const preferred=isOdf&&residential?residential.id:inferProject([task?.title,task?.location,task?.description].filter(Boolean).join(" "))||(activeProjects.some(x=>x.id===task?.project_id)?task.project_id:"");
 const projectOptions='<option value="">Zgjidh projektin…</option>'+activeProjects.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===preferred?'selected':'')+'>'+esc(x.name)+'</option>').join("");
 const subprojectOptions=projectId=>'<option value="">Zgjidh nënprojektin / lokacionin…</option>'+activeSubprojects.filter(x=>x.project_id===projectId).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");
 const modal=document.createElement("div");modal.id="priorityCompletionModal";
 modal.style.cssText="position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px";
 modal.innerHTML='<section class="card" role="dialog" aria-modal="true" aria-labelledby="priorityCompletionTitle" style="width:min(620px,100%);max-height:90dvh;overflow:auto;background:var(--card,#09090d);border:2px solid var(--accent,#e21c2b);padding:20px"><h3 id="priorityCompletionTitle">Raporto punën e kryer</h3><p class="small muted">Shkruaj lirshëm çfarë u realizua. EVO e lidh raportin me projektin dhe i identifikon pozicionet e kontratës automatikisht.</p><form id="priorityCompletionForm" style="display:grid;gap:12px"><label>Projekti (EVO e propozon automatikisht)<select id="priorityCompletionProject" required>'+projectOptions+'</select></label><label>Nënprojekti / lokacioni<select id="priorityCompletionSubproject">'+subprojectOptions(preferred)+'</select></label><textarea id="priorityCompletionComment" rows="5" maxlength="3000" required minlength="3" placeholder="P.sh. Sot kemi shtrirë 180m FLET 12 fije, montuar 2 FDB dhe kryer 24 fije spajsim..." style="width:100%;box-sizing:border-box"></textarea><p class="small muted">Nuk ke nevojë të zgjedhësh pozicione, njësi apo çmime. EVO i kontrollon sipas kontratës. Çdo paqartësi dërgohet për verifikim, pa shpikur çmime.</p><div class="row" style="justify-content:flex-end;gap:10px"><button type="button" id="priorityCompletionCancel">Anulo</button><button class="primary" type="submit">Ruaj raportin dhe mbyll intervenimin</button></div></form></section>';
 document.body.appendChild(modal);
 const form=modal.querySelector("#priorityCompletionForm"),field=modal.querySelector("#priorityCompletionComment"),projectField=modal.querySelector("#priorityCompletionProject"),subprojectField=modal.querySelector("#priorityCompletionSubproject"),save=form.querySelector('[type="submit"]');
 const close=()=>modal.remove();modal.querySelector("#priorityCompletionCancel").addEventListener("click",close);modal.addEventListener("click",e=>{if(e.target===modal)close()});
 projectField.addEventListener("change",()=>{projectField.dataset.userSelected="true";subprojectField.innerHTML=subprojectOptions(projectField.value)});
 field.addEventListener("input",()=>{
  if(projectField.dataset.userSelected!=="true"){
   const suggestion=inferProject([task?.title,task?.location,task?.description,field.value].filter(Boolean).join(" "));
   if(suggestion)projectField.value=suggestion;
  }
 });
 form.addEventListener("submit",async e=>{
  e.preventDefault();const comment=field.value.trim(),projectId=projectField.value;
  if(comment.length<3){alert("Përshkruaj punën e kryer.");field.focus();return}
  if(!projectId){alert("EVO nuk e identifikoi projektin. Zgjidhe projektin ku u krye puna.");projectField.focus();return}
  save.disabled=true;save.textContent="EVO po analizon raportin...";
  try{
   const result=await priorityApi({action:"close",task_id:taskId,project_id:projectId,project_subproject_id:subprojectField.value,completion_comment:comment,items:[]});
   if(result.classification_status==="review"){
    alert("Intervenimi u mbyll dhe raporti u ruajt. Disa rreshta kërkojnë verifikim të kontratës; vlera përfundimtare nuk është llogaritur ende.");
   }else if(result.classification_status==="unparsed"){
    alert("Raporti u ruajt për shqyrtim. EVO nuk identifikoi pozicione të mjaftueshme për llogaritje.");
   }else{
    alert("Raporti u ruajt dhe intervenimi u mbyll. Vlera sipas kontratës: "+Number(result.calculated_total||0).toFixed(2)+" €");
   }
   close();await refresh();
  }catch(error){save.disabled=false;save.textContent="Ruaj raportin dhe mbyll intervenimin";alert(error.message||"Raporti nuk u ruajt; intervenimi mbetet i hapur.")}
 });
 field.focus();
}

function shell(title,desc,action=""){
 const icons={"Paneli kryesor":"⌂","Instalimet":"⌁","Intervenimet":"⚒","Projektet":"▣","Katalogu i pozicioneve":"▦","Punëtorët":"♙","Raportet e punës":"▤","Raporti ditor":"▤","Financat":"€","Materialet / Depoja":"▤","GPON":"⌁"};
 const icon=icons[title]||"▧";
 return '<div class="pagehead"><div class="pagehead-main"><span class="evo-page-icon" aria-hidden="true">'+icon+'</span><div class="pagehead-copy"><h1>'+title+'</h1><div class="muted">'+desc+'</div></div></div>'+(action?'<div class="pagehead-action">'+action+'</div>':"")+'</div>';
}
function stat(label,value,sub="",detailKey=""){
 if(!detailKey)return '<div class="card"><div class="statlabel">'+label+'</div><div class="stat">'+value+'</div><div class="small muted">'+sub+'</div></div>';
 return '<button type="button" class="card stat-card" aria-label="Hap detajet: '+esc(label)+'" aria-expanded="'+(dashboardOpenDetail===detailKey?'true':'false')+'" onclick="toggleDashboardDetail(this.dataset.detail)" data-detail="'+detailKey+'"><div class="statlabel">'+label+'</div><div class="stat">'+value+'</div><div class="small muted">'+sub+'</div><div class="stat-hint">Shiko detajet ›</div></button>';
}
function empty(s){return '<div class="empty">'+s+'</div>'}
function pill(s){const c=s==="approved"||s===true?"green":s==="rejected"||s===false?"red":"amber";return '<span class="pill '+c+'">'+esc(s===true?"Aktiv":s===false?"Joaktiv":({pending:"Në pritje",approved:"Miratuar",rejected:"Refuzuar",active:"Aktiv",inactive:"Joaktiv",paused:"Pezulluar",completed:"Përfunduar",archived:"Arkivuar"}[s]||s||"—"))+'</span>'}
function priceFor(id){const x=cache.prices.find(p=>p.position_id===id);return x&&x.price!=null?Number(x.price):null}

function isDropPosition(p){
 const name=String(p?.name||"").trim().toLowerCase();
 const s=(name+" "+String(p?.category||"")+" "+String(p?.code||"")).toLowerCase();
 return /\bdrop\b|ftth.?drop/.test(s)
  || name==="instalime"
  || /\binstalim(?:i|e)?\s+(?:i\s+)?klient(?:it|eve)?\b/.test(s);
}
let selectedFinanceMonth=new Date().toISOString().slice(0,7);
function setFinanceMonth(value){if(/^\d{4}-\d{2}$/.test(value)){selectedFinanceMonth=value;render()}}

let financeSection="overview";

async function ensureEvoXlsx(){
 if(window.XLSX)return window.XLSX;
 if(window.__evoXlsxPromise)return window.__evoXlsxPromise;
 window.__evoXlsxPromise=new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  s.onload=()=>window.XLSX?resolve(window.XLSX):reject(new Error("Biblioteka Excel nuk u inicializua."));
  s.onerror=()=>reject(new Error("Nuk u ngarkua biblioteka Excel. Kontrollo internetin."));
  document.head.appendChild(s);
 });
 return window.__evoXlsxPromise;
}
const kolaudNormalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
const kolaudUnit=s=>{const x=kolaudNormalize(s);return ({m:"metër",meter:"metër",metra:"metër",metër:"metër",cop:"copë","cope":"copë","m2":"m2","m3":"m3","km":"km"})[x]||x};
async function renderProjectKolaudim(root,eur){
 root.innerHTML='<section class="card"><h3>Kolaudimi final i projektit</h3><p class="muted">Përmbledh pozicionet e aprovuara, importet historike dhe instalimet e faturuara për projektin e zgjedhur. Çdo vlerë financiare përdor çmimin e ruajtur; evidenca operative dhe pozicionet jo të faturueshme paraqiten veçmas.</p><div class="field"><label>Projekti</label><select id="kolaudProject">'+cache.projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div id="kolaudResult" class="small muted">Duke lexuar punët e projektit…</div></section>';
 const projectSelect=$("kolaudProject"),out=$("kolaudResult");
 if(admin())root.insertAdjacentHTML("beforeend",'<section class="card" id="historicalDocImport"><h3>Importo punët historike</h3><p class="muted">Dokumenti ruhet fillimisht si draft. Para se të hyjë në kolaudim, çdo rresht duhet lidhur me një pozicion të kontratës ose me një kod ekzistues të materialeve. Çmimet merren vetëm nga kontrata.</p><div class="formgrid"><div class="field"><label>Dokumenti (deri 3 MB)</label><input id="historicalDocumentFile" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,application/pdf,image/*"></div><div class="field"><label>Titulli i importit</label><input id="historicalDocumentTitle" maxlength="240" placeholder="Kolaudimi / evidenca historike"></div><div class="field"><label>Lokacioni i parazgjedhur (nëse mungon në rreshta)</label><input id="historicalDocumentLocation" maxlength="300" placeholder="Paldenic, Seqisht, Goranc..."></div></div><div class="row"><button type="button" id="historicalDocumentRead">Lexo dokumentin</button><button type="button" class="primary" id="historicalDocumentCreate" disabled>Ruaj si draft historik</button></div><div id="historicalDocumentStatus" class="small muted">Asnjë rresht nuk hyn në kolaudim pa u lidhur me kontratën ose katalogun e materialeve.</div><div id="historicalDocumentPreview"></div><div class="divider"></div><h4>Draftet që presin lidhje</h4><div id="historicalDraftList" class="small muted">Duke lexuar draftet historike…</div></section>');
 let historicalRows=[],historicalContractItems=[],historicalMaterialItems=[];
 const historicalApi=async payload=>{
  if(!session?.access_token)throw new Error("Sesioni ka skaduar. Kyçu përsëri.");
  const response=await fetch("/api/historical-work-imports",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify(payload)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||"Veprimi i importit historik dështoi.");
  return result;
 };
 const historicalUnit=value=>{const x=String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("sq").replace(/\s+/g," ");return x==="cop"||x==="cope"?"copë":x};
 const historicalNumber=value=>{
  let raw=String(value??"").trim().replace(/\s/g,"").replace(/[^0-9,.-]/g,"");
  if(raw.includes(",")&&raw.includes("."))raw=raw.replace(/\./g,"").replace(",",".");
  else if(raw.includes(","))raw=raw.replace(",",".");
  else if(/^\d{1,3}(\.\d{3})+$/.test(raw))raw=raw.replace(/\./g,"");
  const n=raw===""?NaN:Number(raw);return Number.isFinite(n)?n:NaN;
 };
 const renderHistoricalPreview=()=>{
  const preview=$("historicalDocumentPreview"),create=$("historicalDocumentCreate");
  if(!preview)return;
  preview.innerHTML=historicalRows.length?'<div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Kodi</th><th>Përshkrimi</th><th>Lokacioni</th><th>Sasia</th><th>Njësia</th><th>Punëtori / shënim</th></tr></thead><tbody>'+historicalRows.map((row,index)=>'<tr><td><input data-historical-field="work_code" data-index="'+index+'" value="'+esc(row.work_code)+'" maxlength="100"></td><td><input data-historical-field="description" data-index="'+index+'" value="'+esc(row.description)+'" maxlength="1000"></td><td><input data-historical-field="client_location" data-index="'+index+'" value="'+esc(row.client_location)+'" maxlength="500"></td><td><input data-historical-field="quantity" data-index="'+index+'" value="'+esc(Number.isFinite(numberValue(row.quantity))?String(numberValue(row.quantity)):row.quantity)+'" maxlength="40"></td><td><input data-historical-field="unit" data-index="'+index+'" value="'+esc(row.unit)+'" maxlength="40"></td><td><input data-historical-field="worker_name" data-index="'+index+'" value="'+esc(row.worker_name)+'" maxlength="200"><textarea data-historical-field="note" data-index="'+index+'" rows="2">'+esc(row.note)+'</textarea></td></tr>').join("")+'</tbody></table></div>':'';
  const validate=()=>{
   if(!historicalRows.length){create.disabled=true;return false}
   let valid=true;
   for(const input of preview.querySelectorAll("[data-historical-field]"))historicalRows[Number(input.dataset.index)][input.dataset.historicalField]=input.value.trim();
   const fallback=$("historicalDocumentLocation")?.value.trim()||"";
   for(const row of historicalRows)if(!row.description||(!row.client_location&&!fallback)||!Number.isFinite(historicalNumber(row.quantity))||historicalNumber(row.quantity)<0||!row.unit)valid=false;
   create.disabled=!valid;
   return valid;
  };
  preview.querySelectorAll("[data-historical-field]").forEach(input=>input.addEventListener("input",validate));
  create.disabled=!validate();
 };
 const renderHistoricalDrafts=async projectId=>{
  const root=$("historicalDraftList");if(!root)return;
  try{
   const data=await historicalApi({action:"list_drafts",project_id:projectId});
   if(!data.imports?.length){root.innerHTML='<p class="muted">Nuk ka drafte historike në pritje për këtë projekt.</p>';return}
   root.innerHTML=data.imports.map(importRow=>{
    const lines=(data.lines||[]).filter(line=>line.import_id===importRow.id);
    const rows=lines.map(line=>{
     const sameUnit=historicalContractItems.filter(item=>historicalUnit(item.unit)===historicalUnit(line.unit)&&item.unit_price!==null&&item.unit_price!==undefined&&String(item.item_code||"").trim());
     const materialMatches=historicalMaterialItems.filter(item=>kolaudNormalize(item.code)===kolaudNormalize(line.work_code)&&historicalUnit(item.unit)===historicalUnit(line.unit));
     const exactContract=sameUnit.find(item=>kolaudNormalize(item.item_code)===kolaudNormalize(line.work_code));
     const exactMaterial=materialMatches[0];
     const selected=exactContract?"C:"+exactContract.id:exactMaterial?"M:"+exactMaterial.code:"";
     const options='<option value="">Zgjidh pozicionin / materialin…</option><optgroup label="Pozicionet e kontratës">'+sameUnit.map(item=>'<option value="C:'+esc(item.id)+'" '+(selected==="C:"+item.id?"selected":"")+'>'+esc(item.item_code+" · "+item.description+" · "+item.unit+" · "+Number(item.unit_price||0).toFixed(4)+" €")+'</option>').join("")+'</optgroup><optgroup label="Materialet ekzistuese">'+historicalMaterialItems.filter(item=>historicalUnit(item.unit)===historicalUnit(line.unit)).map(item=>'<option value="M:'+esc(item.code)+'" '+(selected==="M:"+item.code?"selected":"")+'>'+esc(item.code+" · "+item.name+" · "+item.unit)+'</option>').join("")+'</optgroup>';
     return '<tr><td>'+esc(line.work_code||"—")+'</td><td>'+esc(line.description)+'</td><td>'+esc(line.client_location)+'</td><td>'+esc(line.quantity)+'</td><td>'+esc(line.unit)+'</td><td><select data-historical-map="'+esc(line.id)+'">'+options+'</select></td></tr>';
    }).join("");
    return '<div class="card" style="margin:12px 0"><h4>'+esc(importRow.title)+'</h4><p class="small muted">'+esc(importRow.source_filename)+' · '+lines.length+' rreshta · Draft</p><div class="tablewrap"><table><thead><tr><th>Kodi burimor</th><th>Përshkrimi</th><th>Lokacioni</th><th>Sasia</th><th>Njësia</th><th>Lidhja me kontratë/material</th></tr></thead><tbody>'+rows+'</tbody></table></div><button type="button" class="primary" data-historical-post="'+esc(importRow.id)+'">Posto në kolaudim pas verifikimit</button></div>';
   }).join("");
   root.querySelectorAll("[data-historical-post]").forEach(button=>button.onclick=async()=>{
    const importId=button.dataset.historicalPost,lines=(data.lines||[]).filter(line=>line.import_id===importId);
    const mappings=lines.map(line=>{
     const value=root.querySelector('[data-historical-map="'+line.id+'"]')?.value||"";
     if(value.startsWith("C:"))return {line_id:line.id,mode:"billable",contract_item_id:value.slice(2)};
     if(value.startsWith("M:"))return {line_id:line.id,mode:"material",material_code:value.slice(2)};
     return {line_id:line.id,mode:""};
    });
    if(mappings.some(row=>!row.mode)){alert("Lidh çdo rresht me një pozicion kontraktual ose me një material ekzistues.");return}
    if(!confirm("Posto "+mappings.length+" rreshta historikë? Çmimet do të merren nga kontrata e projektit; materialet mbeten evidencë jo e faturueshme. Kolaudimi do të rifreskohet. "))return;
    button.disabled=true;
    try{
     await historicalApi({action:"post",project_id:projectId,import_id:importId,mappings});
     let refreshNote="";
     try{const refreshed=await db.functions.invoke("evo-project-closeout-worker",{body:{project_id:projectId}});if(refreshed.error||!refreshed.data?.ok)refreshNote=" Kolaudimi mbeti në pritje të rifreskimit: "+(refreshed.error?.message||refreshed.data?.error||"kontrollo pozicionet pa lidhje dhe çmimet.");}
     catch(refreshError){refreshNote=" Importi u postua, por rifreskimi i kolaudimit kërkon kontroll: "+(refreshError.message||refreshError);}
     alert("Importi historik u postua. "+mappings.length+" rreshta u lidhën me kontratën ose katalogun e materialeve."+refreshNote);
     await load();
    }catch(error){alert(error.message||"Importi nuk u postua.");button.disabled=false}
   });
  }catch(error){root.innerHTML='<div class="notice error">'+esc(error.message||error)+'</div>'}
 };
 const historicalRead=$("historicalDocumentRead");
 if(historicalRead)historicalRead.onclick=async()=>{
  const file=$("historicalDocumentFile")?.files?.[0],status=$("historicalDocumentStatus"),create=$("historicalDocumentCreate");
  if(!file){status.textContent="Zgjidh dokumentin historik.";return}
  if(file.size>3*1024*1024){status.textContent="Dokumenti duhet të jetë deri 3 MB për përpunim AI.";return}
  historicalRead.disabled=true;create.disabled=true;status.textContent="EVO po lexon evidencën historike…";
  try{
   const document=await evoReadDocumentWithAI(file,"historical_work");
   if(!document?.rows?.length)throw new Error("Nuk u identifikuan pozicione historike në dokument.");
   historicalRows=window.EVODocumentIntelligence.toHistoricalWorkDraft(document);
   $("historicalDocumentTitle").value=document.title||file.name;
   renderHistoricalPreview();
   status.textContent="U lexuan "+historicalRows.length+" rreshta. Kontrollo lokacionin, kodin, sasinë dhe njësinë. Ende nuk janë ruajtur.";
  }catch(error){status.textContent=error.message||"Dokumenti nuk u lexua."}
  finally{historicalRead.disabled=false}
 };
 const historicalCreate=$("historicalDocumentCreate");
 if(historicalCreate)historicalCreate.onclick=async()=>{
  const file=$("historicalDocumentFile")?.files?.[0],status=$("historicalDocumentStatus"),projectId=projectSelect.value;
  const preview=$("historicalDocumentPreview");
  if(!file||!historicalRows.length){status.textContent="Lexo dokumentin para krijimit të draftit.";return}
  for(const input of preview.querySelectorAll("[data-historical-field]"))historicalRows[Number(input.dataset.index)][input.dataset.historicalField]=input.value.trim();
  const defaultLocation=$("historicalDocumentLocation")?.value.trim()||"";
  const rows=historicalRows.map(row=>({...row,client_location:row.client_location||defaultLocation}));
  if(rows.some(row=>!row.description||!row.client_location||!Number.isFinite(historicalNumber(row.quantity))||historicalNumber(row.quantity)<0||!row.unit)){status.textContent="Plotëso përshkrimin, lokacionin, sasinë dhe njësinë në çdo rresht.";return}
  historicalCreate.disabled=true;status.textContent="Duke ruajtur draftin historik…";
  try{
   const result=await historicalApi({action:"create_draft",project_id:projectId,title:$("historicalDocumentTitle").value.trim()||file.name,source_filename:file.name,source_reference:file.name,default_location:defaultLocation,rows});
   historicalRows=[];renderHistoricalPreview();status.textContent="Drafti u ruajt me "+result.rows+" rreshta. Lidhe çdo rresht me kontratën ose katalogun e materialeve para postimit.";
   try{const refreshed=await db.functions.invoke("evo-project-closeout-worker",{body:{project_id:projectId}});if(refreshed.error||!refreshed.data?.ok)status.textContent+=" Kolaudimi kërkon rifreskim manual.";}
   catch(_){status.textContent+=" Drafti është ruajtur; kolaudimi kërkon rifreskim manual."}
   await load();
  }catch(error){status.textContent=error.message||"Drafti nuk u ruajt.";historicalCreate.disabled=false}
  finally{if(!historicalRows.length)historicalCreate.disabled=true}
 };
 if(window.__evoCloseoutProjectId){projectSelect.value=window.__evoCloseoutProjectId;window.__evoCloseoutProjectId=null;}
 const load=async()=>{
  out.innerHTML='<p class="muted">Duke mbledhur raportet, sasitë dhe çmimet…</p>';
  const projectId=projectSelect.value,project=cache.projects.find(p=>p.id===projectId);
  const projectIds=[projectId];
  try{
   const {data:loadState,error:loadStateError}=await db.from("evo_project_closeout_state").select("source_revision,refreshed_revision,status,contract_id").eq("project_id",projectId).maybeSingle();
   if(loadStateError)throw loadStateError;
   const loadRevision=Number(loadState?.source_revision||0);
   const contractId=project?.contract_id||null;
   if(!contractId)throw new Error("Projekti nuk ka kontratë të lidhur. Kolaudimi nuk mund të vazhdojë me kontratë globale.");
   const [wr,wi,wbe,gp,gi,wp,ci,ib,ins,pwe,ppos,cm,hi,priorityTasks,lot4,contractMappings]=await Promise.all([
    db.from("work_reports").select("*").in("project_id",projectIds).eq("status","approved"),
    db.from("evo_admin_work_report_items").select("*"),
    db.from("evo_billing_entries").select("source_record_id,source_line_key,contract_item_id,item_code,description_snapshot,unit_snapshot,quantity,unit_price_snapshot").eq("project_id",projectId).eq("source_module","work_report").eq("billing_status","posted"),
    db.from("evo_gpon_reports").select("*").in("project_id",projectIds).eq("status","approved"),
    db.from("evo_admin_gpon_report_items").select("*"),
    db.from("work_positions").select("id,name,unit,code,qualification_position_id,source_catalog_id"),
    db.from("evo_contract_items").select("*").order("item_code"),
    db.from("evo_installation_batches").select("*").in("project_id",projectIds),
    db.from("evo_installations").select("*"),
    db.from("project_work_entries").select("*").in("project_id",projectIds),
    db.from("project_positions").select("id,name,unit,code,category,source_catalog_id,planned_quantity,qualification_position_id,contract_item_id").in("project_id",projectIds),
    db.from("evo_project_closeout_mappings").select("*").eq("project_id",projectId),
    db.from("evo_historical_work_imports").select("id,source_filename").eq("project_id",projectId).eq("import_status","posted"),
    db.from("evo_priority_tasks").select("id,closed_at").eq("project_id",projectId),
    db.from("lot4_ferizaj_catalog").select("id,code,name,category,unit,quantity,price_with_vat,sort_order").order("sort_order"),
    db.from("evo_catalog_contract_mappings").select("catalog_item_id,contract_item_id").eq("contract_id",contractId)
   ]);
   const err=[wr,wi,wbe,gp,gi,wp,ci,ib,ins,pwe,ppos,cm,hi,priorityTasks,lot4,contractMappings].find(x=>x.error);if(err)throw err.error;
   const priorityTaskIds=(priorityTasks.data||[]).map(x=>x.id);
   const interventionReportsResult=priorityTaskIds.length?await db.from("evo_intervention_expense_reports").select("*").in("priority_task_id",priorityTaskIds).eq("status","approved"):{data:[],error:null};
   if(interventionReportsResult.error)throw interventionReportsResult.error;
   const interventionReports=interventionReportsResult.data||[];
   const interventionReportIds=new Set(interventionReports.map(x=>x.id));
   const interventionReportItemsResult=interventionReportIds.size?await db.from("evo_intervention_expense_report_items").select("*").in("report_id",[...interventionReportIds]):{data:[],error:null};
   if(interventionReportItemsResult.error)throw interventionReportItemsResult.error;
   const closedPriorityTaskIds=new Set((priorityTasks.data||[]).filter(x=>x.closed_at!=null).map(x=>x.id));
   const approvedExpenseTaskIds=new Set(interventionReports.filter(x=>closedPriorityTaskIds.has(x.priority_task_id)).map(x=>x.priority_task_id));
   const legacyFinanceResult=priorityTaskIds.length?await db.from("evo_intervention_finance").select("id,priority_task_id").in("priority_task_id",priorityTaskIds):{data:[],error:null};
   if(legacyFinanceResult.error)throw legacyFinanceResult.error;
   const legacyFinanceIds=new Set((legacyFinanceResult.data||[]).filter(x=>closedPriorityTaskIds.has(x.priority_task_id)&&!approvedExpenseTaskIds.has(x.priority_task_id)).map(x=>x.id));
   const legacyItemsResult=legacyFinanceIds.size?await db.from("evo_intervention_finance_items").select("id,intervention_finance_id,position_id,quantity,unit,unit_price,line_total").in("intervention_finance_id",[...legacyFinanceIds]):{data:[],error:null};
   if(legacyItemsResult.error)throw legacyItemsResult.error;
   const legacyInterventionItems=legacyItemsResult.data||[];
   const contractItems=(ci.data||[]).filter(x=>x.contract_id===contractId);
   const catalogItems=lot4.data||[],catalogById=new Map(catalogItems.map(x=>[x.id,x]));
   historicalContractItems=contractItems;historicalMaterialItems=catalogItems.filter(x=>x.category==="Materiali");
   await renderHistoricalDrafts(projectId);
   const catalogContractMap=new Map((contractMappings.data||[]).map(x=>[x.catalog_item_id,x.contract_item_id]));
   const historicalImportIds=(hi.data||[]).map(x=>x.id);
   const historicalResult=historicalImportIds.length?await db.from("evo_historical_work_import_lines").select("id,import_id,line_no,work_code,description,quantity,unit,contract_item_id,item_code,unit_price,is_billable,estimated_quantity,section_title").in("import_id",historicalImportIds):{data:[],error:null};
   if(historicalResult.error)throw historicalResult.error;
   const interventionTaskIds=new Set(interventionReports.map(x=>x.priority_task_id));
   const interventionWorkReportIds=new Set((wr.data||[]).filter(x=>interventionTaskIds.has(x.source_intervention_task_id)).map(x=>x.id));
   const reports=(wr.data||[]).filter(x=>!x.source_intervention_task_id),reportIds=new Set(reports.map(x=>x.id)),gponReports=gp.data||[],gponIds=new Set(gponReports.map(x=>x.id));
   const gponItems=(gi.data||[]).filter(x=>gponIds.has(x.report_id));
   const projectEntries=pwe.data||[],projectPositionMap=new Map((ppos.data||[]).map(x=>[x.id,x]));
   const projectContractPlan=new Map();
   (ppos.data||[]).filter(p=>p.contract_item_id||(p.source_catalog_id&&catalogContractMap.has(p.source_catalog_id))).forEach(p=>{const contractItemId=p.contract_item_id||catalogContractMap.get(p.source_catalog_id),c=contractItems.find(x=>x.id===contractItemId);if(!c)return;const key=c.id+"|"+kolaudUnit(p.unit||c.unit),q=Number(p.planned_quantity);if(Number.isFinite(q))projectContractPlan.set(key,(projectContractPlan.get(key)||0)+q);});
   const linkedSourceIds=new Set([...gponItems.map(x=>x.source_report_item_id),...projectEntries.map(x=>x.source_report_item_id)].filter(Boolean));
   const positions=new Map((wp.data||[]).map(x=>[x.id,x]));
   const source=[];
   legacyInterventionItems.forEach(x=>{
    const p=positions.get(x.position_id);
    const codeMatch=String(p?.code||"").match(/^LOT4-(\d+(?:\.\d+)?)$/i);
    const codePosition=codeMatch?String(Number(codeMatch[1].split(".")[0])):null;
    const mapped=codePosition?contractItems.find(c=>Number(c.position_no)===Number(codePosition)&&kolaudUnit(c.unit)===kolaudUnit(x.unit||p?.unit||"")&&kolaudNormalize(c.description).includes("degezuese")&&kolaudNormalize(p?.name||"").includes("degezuese")):null;
    source.push({key:"intervention:"+x.id,source:"Intervenimet e mbyllura",name:p?.name||"Pozicion intervenimi",unit:x.unit||p?.unit||"",contractItemId:mapped?.id||null,contractItemCode:mapped?.item_code||null,contractItemCodes:mapped?[mapped.item_code]:[],quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});
   });
   const billedWorkLineIds=new Set((wbe.data||[]).filter(x=>!interventionWorkReportIds.has(x.source_record_id)).map(x=>x.source_line_key));
   (wbe.data||[]).filter(x=>!interventionWorkReportIds.has(x.source_record_id)).forEach(x=>{
    source.push({key:"work-billing:"+x.source_line_key,source:"Raportet e punës",name:x.description_snapshot||("Pozicioni kontraktual "+(x.item_code||"")),unit:x.unit_snapshot||"",contractItemId:x.contract_item_id||null,contractItemCode:x.item_code||null,contractItemCodes:x.item_code?[x.item_code]:[],quantity:Number(x.quantity||0),price:x.unit_price_snapshot==null?null:Number(x.unit_price_snapshot),sourceId:x.source_line_key});
   });
   (wi.data||[]).filter(x=>reportIds.has(x.report_id)&&!linkedSourceIds.has(x.id)&&!billedWorkLineIds.has(x.id)).forEach(x=>{
    const p=positions.get(x.position_id),name=p?.name||x.description||"Pozicion pa përshkrim";
    source.push({key:"work:"+x.id,source:"Raportet e punës",name,unit:x.unit||p?.unit||"",catalogItemId:p?.source_catalog_id||null,contractItemId:x.contract_item_id||null,qualificationPositionId:p?.qualification_position_id||null,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});
   });
   (interventionReportItemsResult.data||[]).forEach(x=>{
    source.push({key:"intervention-expense:"+x.id,source:"Intervenimet e aprovuara",name:x.contract_description_snapshot||x.description||("Pozicioni kontraktual "+(x.contract_item_code_snapshot||"")),unit:x.unit||"",contractItemId:x.contract_item_id||null,contractItemCode:x.contract_item_code_snapshot||null,contractItemCodes:x.contract_item_code_snapshot?[x.contract_item_code_snapshot]:[],quantity:Number(x.quantity||0),price:x.unit_price_snapshot==null?null:Number(x.unit_price_snapshot),sourceId:x.id});
   });
   gponItems.forEach(x=>{
    const pp=projectPositionMap.get(x.position_id);
    source.push({key:"gpon:"+x.id,source:"Raportet GPON",name:pp?.name||x.position_name||x.position_code||"Pozicion GPON",unit:pp?.unit||x.unit||"",catalogItemId:pp?.source_catalog_id||null,contractItemId:x.contract_item_id||pp?.contract_item_id||null,qualificationPositionId:pp?.qualification_position_id||null,note:x.note||"",category:x.category||"",quantity:Number(x.approved_quantity??x.quantity??0),price:x.approved_unit_price==null?(x.unit_price==null?null:Number(x.unit_price)):Number(x.approved_unit_price),sourceId:x.id});
   });
   projectEntries.filter(x=>!x.source_report_item_id).forEach(x=>{
    const p=projectPositionMap.get(x.project_position_id);
    source.push({key:"project-entry:"+x.id,source:"Evidenca e projektit",name:p?.name||"Pozicion i projektit",unit:p?.unit||"",catalogItemId:p?.source_catalog_id||null,contractItemId:p?.contract_item_id||null,qualificationPositionId:p?.qualification_position_id||null,quantity:Number(x.quantity||0),price:x.approved_unit_price_snapshot==null?null:Number(x.approved_unit_price_snapshot),sourceId:x.id});
   });
   for(const x of historicalResult.data||[]){
    if(x.is_billable){
     source.push({key:"historical-import:"+x.id,source:"Importi historik PDF – Punë",name:x.description||"Pozicion nga importi historik",unit:x.unit||"",contractItemId:x.contract_item_id||null,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});
    }else{
     const importedCode=String(x.item_code||"").trim();
     const materialItem=catalogItems.find(item=>item.category==="Materiali"&&String(item.code||"").trim()===importedCode&&kolaudUnit(item.unit)===kolaudUnit(x.unit));
     const noChargeEvidence=!materialItem&&/pa pages[eë]/.test(kolaudNormalize(x.description||""));
     source.push({key:"historical-material:"+importedCode+"|"+kolaudUnit(x.unit),source:"Materiali nga importi historik PDF",name:materialItem?.name||x.description||"Material i importuar",unit:materialItem?.unit||x.unit||"",catalogItemId:materialItem?.id||null,materialCode:importedCode,materialName:materialItem?.name||x.description||"Material i importuar",isMaterial:true,isNonBillableEvidence:noChargeEvidence,nonBillableReason:noChargeEvidence?"Material i evidentuar pa pagesë – pa faturim":null,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});
    }
   }
   const batches=ib.data||[],batchIds=new Set(batches.map(x=>x.id)),completed=(ins.data||[]).filter(x=>batchIds.has(x.batch_id)&&x.status==="completed");
   const completedIds=completed.map(x=>x.id);
   const installationBillingResult=completedIds.length?await db.from("evo_billing_entries").select("source_record_id,contract_item_id,item_code,description_snapshot,unit_snapshot,quantity,unit_price_snapshot").eq("project_id",projectId).eq("source_module","installation").eq("billing_status","posted").in("source_record_id",completedIds):{data:[],error:null};
   if(installationBillingResult.error)throw installationBillingResult.error;
   const {data:latestLoadState,error:latestLoadStateError}=await db.from("evo_project_closeout_state").select("source_revision,refreshed_revision,status,contract_id").eq("project_id",projectId).maybeSingle();
   if(latestLoadStateError)throw latestLoadStateError;
   if(Number(latestLoadState?.source_revision||0)!==loadRevision)throw new Error("Të dhënat e projektit ndryshuan gjatë leximit. Rifresko kolaudimin para eksportit.");
   window.__evoCloseoutLoadedRevision=loadRevision;window.__evoCloseoutExportedRevision=null;window.__evoCloseoutExportedProjectId=null;
   const billedInstallationIds=new Set((installationBillingResult.data||[]).map(x=>x.source_record_id));
   for(const x of installationBillingResult.data||[]){
    source.push({key:"installation:"+x.source_record_id+":"+x.item_code,source:"Instalimet e përfunduara",name:x.description_snapshot||("Pozicioni kontraktual "+x.item_code),unit:x.unit_snapshot||"konsumator",contractItemId:x.contract_item_id||null,contractItemCode:x.item_code||null,contractItemCodes:x.item_code?[x.item_code]:[],quantity:Number(x.quantity||0),price:x.unit_price_snapshot==null?null:Number(x.unit_price_snapshot),sourceId:x.source_record_id});
   }
   for(const x of completed.filter(x=>!billedInstallationIds.has(x.id))){
    source.push({key:"installation-unbilled:"+x.id,source:"Instalimet e përfunduara",name:"Instalim i përfunduar – faturim i paregjistruar",unit:"konsumator",quantity:1,price:null,sourceId:x.id});
   }
   const grouped=new Map();
   source.forEach(x=>{
    const unitKey=kolaudUnit(x.unit);
    const cableType=/^(?:adss|flet)\s+\d+\s*f$/i.test(kolaudNormalize(x.name))?kolaudNormalize(x.name):null;
    const key=cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?"catalog:"+x.catalogItemId+"|"+unitKey:x.contractItemId?"contract:"+x.contractItemId+"|"+unitKey:x.qualificationPositionId?"qualification:"+x.qualificationPositionId+"|"+unitKey:kolaudNormalize(x.name)+"|"+unitKey;
    const row=grouped.get(key)||{key,name:x.name,unit:x.unit,quantity:0,price:null,sources:[],sourceIds:[],catalogItemIds:[],contractItemIds:[],contractItemCodes:[],notes:[],categories:[],isMaterial:false,isNonBillableEvidence:false,nonBillableReason:null,materialCode:null,materialName:null};
    row.quantity+=x.quantity;
    if(x.isMaterial){row.isMaterial=true;if(x.materialCode&&!row.materialCode)row.materialCode=x.materialCode;if(x.materialName&&!row.materialName)row.materialName=x.materialName;}
    if(x.price!==null&&Number.isFinite(x.price)){if(row.price===null)row.price=x.price;else if(Math.abs(row.price-x.price)>0.000001)row.price="CONFLICT";}
    row.sources.push(x.source);
    if(x.isNonBillableEvidence){row.isNonBillableEvidence=true;row.nonBillableReason=x.nonBillableReason||"Evidencë operative pa faturim";}
    if(x.note)row.notes.push(String(x.note));
    if(x.category)row.categories.push(String(x.category));
    if(x.sourceId)row.sourceIds.push(x.sourceId);
    if(x.catalogItemId&&!row.catalogItemIds.includes(x.catalogItemId))row.catalogItemIds.push(x.catalogItemId);
    if(x.contractItemId&&!row.contractItemIds.includes(x.contractItemId))row.contractItemIds.push(x.contractItemId);
    if(x.contractItemCode&&!row.contractItemCode)row.contractItemCode=x.contractItemCode;
    if(Array.isArray(x.contractItemCodes))for(const code of x.contractItemCodes)if(code&&!row.contractItemCodes.includes(code))row.contractItemCodes.push(code);
    if(x.isComposite)row.isComposite=true;
    grouped.set(key,row);
   });
   const rows=[...grouped.values()].sort((a,b)=>a.name.localeCompare(b.name,"sq"));
   const exactMatch=row=>contractItems.find(c=>kolaudNormalize(c.description)===kolaudNormalize(row.name)&&kolaudUnit(c.unit)===kolaudUnit(row.unit))
     ||contractItems.find(c=>kolaudNormalize(c.position_no)===kolaudNormalize(row.name)&&kolaudUnit(c.unit)===kolaudUnit(row.unit));
   const savedMappings=new Map((cm.data||[]).map(x=>[x.source_key,x]));
   const cableContractItem=contractItems.find(c=>String(c.item_code)==="32.0"&&kolaudUnit(c.unit)==="metër");
   rows.forEach(r=>{
    const mappedItems=r.contractItemIds.map(id=>contractItems.find(c=>c.id===id)).filter(Boolean);
    const exact=mappedItems[0]||exactMatch(r);
    const saved=savedMappings.get(r.key);
    const normalizedMaterialName=kolaudNormalize(r.name);
    // "Hallka" is the worker shorthand for the metallic PKV-22 pole ring, size 130–150 mm.
    // Keep it as material-contract evidence (catalog item 31.1), never as a billable work item.
    const isMetalPoleRing=/\bhallka\b|\bunaza metalike\b|\bunaze metalike\b/.test(normalizedMaterialName);
    const metalPoleRingCatalogItem=isMetalPoleRing?[...catalogById.values()].find(item=>{const catalogName=kolaudNormalize(item.name);return item.category==="Materiali"&&String(item.code)==="31.1"&&kolaudUnit(item.unit)==="copë"&&catalogName.includes("pkv 22")&&catalogName.includes("130 150");}):null;
    const fundoreDefaultMaterial=normalizedMaterialName==="fundore"?catalogItems.find(item=>item.category==="Materiali"&&String(item.code).trim()==="24.2"&&kolaudUnit(item.unit)==="copë"&&kolaudNormalize(item.name).includes("9.6mm")&&kolaudNormalize(item.name).includes("10.5mm")):null;
    const materialItem=r.catalogItemIds.map(id=>catalogById.get(id)).find(item=>item&&item.category==="Materiali")||metalPoleRingCatalogItem||fundoreDefaultMaterial;
    if(materialItem){
     r.isMaterial=true;r.materialCatalogItem=materialItem;r.materialCatalogId=materialItem.id;
     r.name=materialItem.name;r.unit=materialItem.unit;r.materialCode=materialItem.code;
     const catalogPrice=Number(materialItem.price_with_vat);
     if(materialItem.price_with_vat==null||!Number.isFinite(catalogPrice)||r.price==="CONFLICT")r.price="CONFLICT";
     else if(r.price!==null&&(!Number.isFinite(Number(r.price))||Math.abs(Number(r.price)-catalogPrice)>0.000001))r.price="CONFLICT";
     else r.price=catalogPrice;
     r.match="";r.isExtra=false;r.contractItemCode=materialItem.code;r.contractItemCodes=[materialItem.code];
     return;
    }
    if(r.isMaterial){
     r.materialCatalogItem=null;r.materialCatalogId=null;r.materialCode=r.materialCode||"—";r.name=r.materialName||r.name;r.match="";r.isExtra=false;r.contractItemCode=null;r.contractItemCodes=[];
     return;
    }
    const catalogContractItemId=r.catalogItemIds.map(id=>catalogContractMap.get(id)).find(Boolean);
    const savedContractItem=contractItems.find(c=>c.id===saved?.contract_item_id);
    const mappedCatalogContractItem=contractItems.find(c=>c.id===catalogContractItemId);
    const resolved=saved?.is_extra?"":(savedContractItem||mappedCatalogContractItem||exact);
    r.match=saved?.is_extra?"":(resolved?.id||"");
    r.isExtra=!!saved?.is_extra;
    r.contractItemCode=r.contractItemCode||resolved?.item_code||null;
    r.contractItemCodes=r.contractItemCodes.length?r.contractItemCodes:(resolved?.item_code?[resolved.item_code]:[]);
    if(resolved?.unit_price!=null&&r.price!==null&&r.price!=="CONFLICT"&&Math.abs(Number(r.price)-Number(resolved.unit_price))>0.000001)r.price="CONFLICT";
    const normalizedName=kolaudNormalize(r.name);
    const accessoryNames=new Set(["kapse flat","pajisje ankoruese adss","pajisje ankoruese per flet"]);
    if(accessoryNames.has(normalizedName)){
     r.match=cableContractItem?.id||r.match;r.contractItemCode="32.0";r.contractItemCodes=["32.0"];r.price=null;r.includedInContractItem=cableContractItem?.id||null;r.isIncluded=true;r.materialStatus="included_in_cable_laying";
    }
    const patchCable=/^sc\/upc\s*-\s*sc\/apc,\s*\d+\s*m$/i.test(String(r.name||"").trim());
    if(patchCable){r.match="";r.price=null;r.isNonBillableEvidence=true;r.materialStatus="non_billable";r.nonBillableReason="Patch cable – evidencë operative pa faturim";}
    const evidenceNote=kolaudNormalize((r.notes||[]).join(" "));
    const evidenceLabel=kolaudNormalize(r.name+" "+(r.categories||[]).join(" "));
    const nonBillableTestEvidence=!r.match&&r.price===null&&/testim|matje sinjali/.test(evidenceLabel)&&/nuk lidhet me financa|pa faturim kontraktual|pa pozicion kontraktual/.test(evidenceNote);
    if(nonBillableTestEvidence){r.match="";r.price=null;r.isNonBillableEvidence=true;r.materialStatus="non_billable";r.nonBillableReason="Testim/matje sinjali – evidencë operative pa faturim";}
    if(normalizedName==="flet 12f")r.materialStatus="implemented";
   });
   const materialRows=rows.filter(r=>r.isMaterial&&!r.isNonBillableEvidence);
   const includedAccessoryNamesForPlan=new Set(["fundore","kapse flat","pajisje ankoruese adss","pajisje ankoruese per flet"]);
   const unresolvedProjectPositions=(ppos.data||[]).filter(p=>{if(p.is_active===false)return false;const contractItemId=p.contract_item_id||(p.source_catalog_id?catalogContractMap.get(p.source_catalog_id):null);if(contractItemId&&contractItems.some(c=>c.id===contractItemId))return false;const catalogItem=p.source_catalog_id?catalogById.get(p.source_catalog_id):null;if(catalogItem?.category==="Materiali")return false;if(kolaudNormalize(p.name)==="fundore"&&catalogItems.some(item=>item.category==="Materiali"&&String(item.code).trim()==="24.2"&&kolaudUnit(item.unit)==="copë"))return false;if(includedAccessoryNamesForPlan.has(kolaudNormalize(p.name)))return false;return true;});
   const unknown=rows.filter(r=>!r.isMaterial&&!r.isIncluded&&!r.isNonBillableEvidence&&(r.price===null||r.price==="CONFLICT")).length;
   const extras=rows.filter(r=>!r.isMaterial&&!r.match&&!r.isIncluded&&!r.isNonBillableEvidence).length;
   const billableRows=rows.filter(r=>!r.isMaterial&&!r.isIncluded&&!r.isNonBillableEvidence);
   const operationalRows=rows.filter(r=>r.isIncluded||r.isNonBillableEvidence);
   out.innerHTML='<div class="grid">'+
    stat("Pozicione të bashkuara",String(rows.length),"Pas heqjes së lidhjeve të dyfishta")+
    stat("Raporte pune",String(reports.length),"Të aprovuara")+
    stat("Raporte GPON",String(gponReports.length),"Të aprovuara")+
    stat("Importe historike PDF",String(historicalResult.data?.length||0),"Punë dhe materiale nga dokumenti origjinal")+
    stat("Instalime të përfunduara",String(completed.length),"Të lidhura me projektin")+
    stat("Pa çmim / çmime në konflikt",String(unknown),"Kërkojnë kontroll")+
    stat("Pa lidhje automatike",String(extras),"Duhet zgjedhur pozicioni ose shtesë")+
    stat("Pozicione plani pa kontratë/katalog",String(unresolvedProjectPositions.length),"Pa raportim nuk hyjnë në kolaudim")+
    '</div><div class="notice">Punët profesionale lidhen vetëm me kontratën e projektit. Materialet lidhen me katalogun kur kodi përputhet; rreshtat origjinalë pa kod katalogu ruhen si material i importuar. Çmimet e paqarta ose konfliktuale ndalojnë eksportin zyrtar. Pozicionet e planit pa raportim ruhen në projekt dhe nuk hyjnë në kolaudim; çdo punë e realizuar pa lidhje kontraktuale e bllokon eksportin. Patchkabllot ruhen si evidencë pa faturim shtesë.</div>'+
    (materialRows.length?'<section class="card"><h3>Materiali i realizuar – katalogu dhe importi origjinal</h3><div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Pozicioni material</th><th>Njësia</th><th>Sasia</th><th>Çmimi me TVSh</th><th>Kontrolli</th></tr></thead><tbody>'+materialRows.map(r=>'<tr><td>'+esc(r.materialCatalogItem?.code||r.materialCode||"—")+'</td><td>'+esc(r.materialCatalogItem?.name||r.name)+'</td><td>'+esc(r.materialCatalogItem?.unit||r.unit)+'</td><td>'+r.quantity.toLocaleString("sq-AL")+'</td><td>'+(r.price==="CONFLICT"?"KONFLIKT":eur(r.price))+'</td><td>'+(r.price==="CONFLICT"?"Kontrollo çmimin":(r.materialCatalogItem?"Pozicion katalogu":"Pozicion nga importi origjinal"))+'</td></tr>').join("")+'</tbody></table></div></section>':'')+'<section class="card"><h3>Pozicionet e realizuara – kontrolli para kolaudimit</h3><div class="tablewrap"><table><thead><tr><th>Pozicioni i realizuar</th><th>Njësia</th><th>Sasia</th><th>Burimi</th><th>Çmimi i ruajtur</th><th>Pozicioni i kontratës</th></tr></thead><tbody>'+billableRows.map((r,i)=>'<tr><td><b>'+esc(r.name)+'</b></td><td>'+esc(r.unit)+'</td><td>'+r.quantity.toLocaleString("sq-AL")+'</td><td>'+esc([...new Set(r.sources)].join(", "))+'</td><td>'+(r.price==="CONFLICT"?"KONFLIKT":r.price===null?"Pa çmim":eur(r.price))+'</td><td><select data-kolaud-match="'+i+'" style="min-width:220px">'+opts+'</select></td></tr>').join("")+'</tbody></table></div><p class="small muted">Përshkrimet që nuk përputhen automatikisht nuk lidhen me hamendje. Zgjidh pozicionin përkatës të kontratës ose lëri si pozicione shtesë për verifikim.</p><button class="secondary" type="button" id="kolaudPrint">Printo raportin A4</button><button class="primary" type="button" id="kolaudExport">Përgatit Excel-in zyrtar</button>'+(window.__evoCloseAfterExportProjectId===projectId?'<button class="danger" type="button" id="kolaudCloseProject" disabled>Mbyll projektin pas Excel-it</button>':"")+'</section>'+
    (operationalRows.length?'<section class="card"><h3>Evidenca operative – pa faturim shtesë</h3><div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Njësia</th><th>Sasia</th><th>Klasifikimi</th></tr></thead><tbody>'+operationalRows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.unit)+'</td><td>'+r.quantity.toLocaleString("sq-AL")+'</td><td>'+(r.isIncluded?"Përfshirë në pozicionin 32.0":(r.nonBillableReason||"Evidencë operative – pa faturim"))+'</td></tr>').join("")+'</tbody></table></div></section>':'');
   const printButton=$("kolaudPrint");
   if(printButton)printButton.onclick=()=>{
    const popup=window.open("","_blank");
    if(!popup){alert("Lejo hapjen e dritares së printimit për raportin A4.");return;}
    const money=value=>Number(value||0).toLocaleString("sq-AL",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";
    const billableTotal=billableRows.reduce((sum,row)=>sum+(row.price!==null&&row.price!=="CONFLICT"?Number(row.quantity||0)*Number(row.price||0):0),0);
    const materialTotalA4=materialRows.reduce((sum,row)=>sum+(row.price!==null&&row.price!=="CONFLICT"?Number(row.quantity||0)*Number(row.price||0):0),0);
    const billableHtml=billableRows.map(row=>{const contract=contractItems.find(item=>item.id===row.match);return "<tr><td>"+esc(row.name)+"</td><td>"+esc(row.unit)+"</td><td class='num'>"+esc(row.quantity.toLocaleString("sq-AL"))+"</td><td>"+esc(contract?.item_code||"Pa lidhje")+"</td><td>"+(row.price===null?"Pa çmim":row.price==="CONFLICT"?"KONFLIKT":money(row.price))+"</td><td class='num'>"+(row.price===null||row.price==="CONFLICT"?"—":money(Number(row.quantity||0)*Number(row.price||0)))+"</td></tr>";}).join("");
    const materialHtml=materialRows.map(row=>"<tr><td>"+esc(row.materialCatalogItem?.code||row.materialCode||"—")+"</td><td>"+esc(row.materialCatalogItem?.name||row.name)+"</td><td>"+esc(row.materialCatalogItem?.unit||row.unit)+"</td><td class='num'>"+esc(row.quantity.toLocaleString("sq-AL"))+"</td><td>"+(row.price===null?"Pa çmim":row.price==="CONFLICT"?"KONFLIKT":money(row.price))+"</td><td class='num'>"+(row.price===null||row.price==="CONFLICT"?"—":money(Number(row.quantity||0)*Number(row.price||0)))+"</td></tr>").join("");
    const operationalHtml=operationalRows.map(row=>"<tr><td>"+esc(row.name)+"</td><td>"+esc(row.unit)+"</td><td class='num'>"+esc(row.quantity.toLocaleString("sq-AL"))+"</td><td>"+esc(row.isIncluded?"Përfshirë në pozicionin 32.0":row.nonBillableReason||"Evidencë operative – pa faturim")+"</td></tr>").join("");
    popup.document.write("<!doctype html><html lang='sq'><head><meta charset='utf-8'><title>Raporti A4 – "+esc(project?.name||"EVO")+"</title><style>@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font:11px Arial,sans-serif;color:#171717;margin:0}h1{font-size:19px;margin:0 0 4px}h2{font-size:13px;margin:18px 0 6px}.muted{color:#555}.meta{display:flex;justify-content:space-between;border-bottom:1px solid #aaa;padding:7px 0 10px;margin-bottom:12px}table{width:100%;border-collapse:collapse;margin:0 0 10px;page-break-inside:auto}thead{display:table-header-group}tr{page-break-inside:avoid}th,td{border:1px solid #bbb;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eee}.num{text-align:right;white-space:nowrap}.total{font-weight:bold;text-align:right;margin:8px 0 14px}.note{margin-top:16px;border-top:1px solid #aaa;padding-top:8px;font-size:10px}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><h1>EVO – Raport i kolaudimit</h1><div class='meta'><span>Projekti: <b>"+esc(project?.name||"")+"</b></span><span>Data: "+new Date().toLocaleDateString("sq-AL")+"</span></div><p class='muted'>Dokument për kontroll dhe printim. Excel-i zyrtar mbetet dokumenti financiar i kolaudimit.</p><h2>Punët ndërtimore dhe profesionale</h2><table><thead><tr><th>Pozicioni</th><th>Njësia</th><th>Sasia</th><th>Kodi i kontratës</th><th>Çmimi/njësi</th><th>Vlera</th></tr></thead><tbody>"+(billableHtml||"<tr><td colspan='6'>Nuk ka rreshta pune.</td></tr>")+"</tbody></table><div class='total'>Totali i punëve: "+money(billableTotal)+"</div><h2>Materialet</h2><table><thead><tr><th>Kodi</th><th>Materiali</th><th>Njësia</th><th>Sasia</th><th>Çmimi/njësi</th><th>Vlera</th></tr></thead><tbody>"+(materialHtml||"<tr><td colspan='6'>Nuk ka materiale të faturueshme.</td></tr>")+"</tbody></table><div class='total'>Totali i materialeve: "+money(materialTotalA4)+"</div><h2>Evidenca operative – pa faturim shtesë</h2><table><thead><tr><th>Pozicioni</th><th>Njësia</th><th>Sasia</th><th>Klasifikimi</th></tr></thead><tbody>"+(operationalHtml||"<tr><td colspan='4'>Nuk ka evidencë operative shtesë.</td></tr>")+"</tbody></table><div class='total'>Gjithsej i llogaritur: "+money(billableTotal+materialTotalA4)+"</div><div class='note'>Ky raport nuk zëvendëson Excel-in zyrtar. Rreshtat pa çmim ose në konflikt shënohen për kontroll dhe nuk marrin çmim të sajuar.</div></body></html>");
    popup.document.close();popup.focus();popup.print();
   };
   out.querySelectorAll("[data-kolaud-match]").forEach(sel=>{
    const row=billableRows[Number(sel.dataset.kolaudMatch)];sel.value=row.match||"";
    sel.addEventListener("change",async()=>{
     row.match=sel.value;row.isExtra=!sel.value;sel.disabled=true;
     try{const {error}=await db.from("evo_project_closeout_mappings").upsert({project_id:projectId,source_key:row.key,contract_item_id:sel.value||null,is_extra:!sel.value,updated_by:session.user.id,updated_at:new Date().toISOString()},{onConflict:"project_id,source_key"});if(error)throw error;}
     catch(e){alert("Lidhja e pozicionit nuk u ruajt: "+(e.message||e));}
     finally{sel.disabled=false;}
    });
   });
   $("kolaudExport").onclick=async()=>{
    const btn=$("kolaudExport");btn.disabled=true;
    try{
     const unlinkedRows=billableRows.filter(row=>!row.match||row.isExtra);
     const invalidPriceRows=billableRows.filter(row=>row.price===null||row.price==="CONFLICT");
     const invalidMaterialRows=materialRows.filter(row=>(!row.materialCatalogItem&&!row.materialCode)||row.price===null||row.price==="CONFLICT");
     if(unlinkedRows.length||invalidPriceRows.length||invalidMaterialRows.length){
      alert("Excel-i zyrtar nuk u krijua. "+unlinkedRows.length+" punë të realizuara nuk janë lidhur me kontratën, "+invalidPriceRows.length+" punë kanë çmim të munguar/konflikt dhe "+invalidMaterialRows.length+" materiale kanë kod/çmim të paqartë. Pozicionet pa raportim mbeten në plan dhe nuk futen në kolaudim.");
      return;
     }
     const {data:refreshResult,error:refreshError}=await db.functions.invoke("evo-project-closeout-worker",{body:{project_id:projectId}});
     if(refreshError)throw new Error("Kolaudimi nuk u rifreskua para Excel-it: "+(refreshError.message||refreshError));
     if(!refreshResult?.ok)throw new Error("Kolaudimi nuk është gati. Kontrollo pozicionet pa lidhje ose çmimet konfliktuale.");
     const {data:exportState,error:exportStateError}=await db.from("evo_project_closeout_state").select("status,source_revision,refreshed_revision,contract_id,last_error").eq("project_id",projectId).maybeSingle();
     if(exportStateError)throw exportStateError;
     if(!exportState||exportState.contract_id!==project?.contract_id||exportState.status!=="ready"||Number(exportState.source_revision)!==Number(exportState.refreshed_revision)||Number(exportState.source_revision)!==Number(window.__evoCloseoutLoadedRevision)||exportState.last_error)throw new Error("Të dhënat ndryshuan ose kolaudimi nuk është gati. Rifresko projektin dhe përgatit Excel-in përsëri.");
     const XLSX=await ensureEvoXlsx(),used=new Map(),materialUsed=new Map();
     billableRows.forEach(row=>{
      const c=contractItems.find(x=>x.id===row.match);
      if(!c)throw new Error("Pozicioni i raportuar nuk gjendet në kontratën e projektit.");
      const key=c.id+"|"+kolaudUnit(c.unit);
      const prev=used.get(key)||{contract:c,quantity:0,plannedQuantity:projectContractPlan.get(key)??null,price:null,sources:[]};
      prev.quantity+=row.quantity;
      if(row.price==="CONFLICT")prev.price="CONFLICT";
      else if(row.price!==null){if(prev.price===null)prev.price=Number(row.price);else if(prev.price!=="CONFLICT"&&Math.abs(Number(prev.price)-Number(row.price))>0.000001)prev.price="CONFLICT";}
      prev.sources.push(row);used.set(key,prev);
     });
     materialRows.forEach(row=>{
      const item=row.materialCatalogItem,key=item?item.id+"|"+kolaudUnit(item.unit):"import:"+String(row.materialCode||row.key)+"|"+kolaudUnit(row.unit);
      const sourcePrice=Number(row.price);
      const prev=materialUsed.get(key)||{catalog:item||null,code:item?.code||row.materialCode||"—",name:item?.name||row.name,unit:item?.unit||row.unit,quantity:0,plannedQuantity:null,price:item?Number(item.price_with_vat):sourcePrice,sources:[]};
      prev.quantity+=row.quantity;
      if(row.price==="CONFLICT"||!Number.isFinite(sourcePrice)||(item&&Math.abs(sourcePrice-Number(item.price_with_vat))>0.000001))prev.price="CONFLICT";
      else if(!item&&prev.price!==null&&Math.abs(Number(prev.price)-sourcePrice)>0.000001)prev.price="CONFLICT";
      prev.sources.push(row);materialUsed.set(key,prev);
     });
     (ppos.data||[]).filter(p=>p.contract_item_id||(p.source_catalog_id&&catalogContractMap.has(p.source_catalog_id))).forEach(p=>{
      const contractItemId=p.contract_item_id||catalogContractMap.get(p.source_catalog_id),c=contractItems.find(x=>x.id===contractItemId);if(!c)return;
      const key=c.id+"|"+kolaudUnit(c.unit),prev=used.get(key)||{contract:c,quantity:0,plannedQuantity:projectContractPlan.get(key)??null,price:Number(c.unit_price),sources:[]};
      if(prev.plannedQuantity==null)prev.plannedQuantity=projectContractPlan.get(key)??null;
      if(prev.price==null)prev.price=Number(c.unit_price);
      used.set(key,prev);
     });
     (ppos.data||[]).filter(p=>p.source_catalog_id).forEach(p=>{
      const item=catalogById.get(p.source_catalog_id);if(!item||item.category!=="Materiali")return;
      const key=item.id+"|"+kolaudUnit(item.unit),prev=materialUsed.get(key)||{catalog:item,quantity:0,plannedQuantity:null,price:Number(item.price_with_vat),sources:[]};
      const q=Number(p.planned_quantity);if(Number.isFinite(q))prev.plannedQuantity=(prev.plannedQuantity||0)+q;
      materialUsed.set(key,prev);
     });
     let total=0,materialTotal=0,workTotal=0,materialContractTotal=0,workContractTotal=0;
     const officialImportIds=new Set((hi.data||[]).filter(x=>String(x.source_filename||"").toLowerCase().includes("kolaudimi ub 24-paldenic")).map(x=>x.id));
     const officialLines=(historicalResult.data||[]).filter(x=>officialImportIds.has(x.import_id)).sort((a,b)=>Number(a.line_no)-Number(b.line_no));
     const useOfficialWorkbookLayout=project?.name==="Hani i Elezit"&&officialLines.length===46;
     const appendOfficialRows=(rows)=>{let currentSection=null;for(const line of rows){const section=String(line.section_title||"").trim();if(section&&section!==currentSection){currentSection=section;data.push(["","",section,"","","","","","","",""]);}const price=Number(line.unit_price||0),estimated=Number(line.estimated_quantity||0),realized=Number(line.quantity||0);data.push(["",line.work_code||line.item_code||"—","",line.description||"—",line.unit||"",estimated,price,estimated*price,realized,realized*price,""]);}};
     let data;
     if(useOfficialWorkbookLayout){
      const materials=officialLines.filter(x=>x.is_billable===false),works=officialLines.filter(x=>x.is_billable===true);
      const estimatedTotal=rows=>rows.reduce((n,x)=>n+Number(x.estimated_quantity||0)*Number(x.unit_price||0),0),realizedTotal=rows=>rows.reduce((n,x)=>n+Number(x.quantity||0)*Number(x.unit_price||0),0);
      data=[["","Nr.","","Titulli","Njësia \\nmatëse","Sasia e vleresuar","Çmimi (me TVSh)","Totali \\nme TVSh","Sasia e realizuar","Totali \\nme TVSh",""],["","Pune dhe material per shtrirjen e rrjetit optik në fshatrat Paldenic, Seqisht, Rezhanc dhe Goranc-Hani Elezit","","","","","","","","",""],["","","","Materiali","","","","","","",""],["","Nr.","","Titulli","Njësia \\nmatëse","Sasia e vleresuar","Çmimi (me TVSh)","Totali \\nme TVSh","Sasia e realizuar","Totali \\nme TVSh",""]];
      appendOfficialRows(materials);
      materialContractTotal=estimatedTotal(materials);materialTotal=realizedTotal(materials);total+=materialTotal;
      data.push(["","Gjithsej","","","","","",materialContractTotal,"",materialTotal,""],["","","","","","","","","","",""],["","","","Punët ndërtimore dhe profesionale","","","","","Sasia e realizuar","Totali \\nme TVSh",""]);
      appendOfficialRows(works);
      workContractTotal=estimatedTotal(works);workTotal=realizedTotal(works);total+=workTotal;
      data.push(["","Gjithsej","","","","","",workContractTotal,"",workTotal,""]);
      if(operationalRows.length){data.push(["","","","","","","","","","",""],["","EVIDENCA OPERATIVE","","Pozicione pa faturim shtesë","","","","","","",""]);operationalRows.forEach(row=>data.push(["","EVIDENCË","",row.name+" — "+(row.isIncluded?"Përfshirë në pozicionin 32.0; pa faturim shtesë":(row.nonBillableReason||"Evidencë operative – pa faturim")),row.unit,"","—","",row.quantity,"NUK FATUROHET",""]));}
      data.push(["","","","","","","","","","",""],["","","","Kolaudimi- UB 24","","","","","","",""],["","","","Materiali",materialTotal,"","","","","",""],["","","","Punët ndërtimore dhe profesionale",workTotal,"","","","","",""],["","","","Totali me TVSh",total,"","","","","",""],["","","","","","","","","","",""],["","","","Operatori Ekonomik","","","","","","",""],["","","","Emri i Kompanisë:","KOSPROD SHPK","","","","","",""],["","","","Adresa:","Rr.Nena Tereze 12000 Fushe Kosove","","","","","",""],["","","","Personi përgjegjës","Qendrim Jashanica","","","","","",""]);
     }else{
      data=[["","Nr.","","Titulli","Njësia matëse","Sasia e vlerësuar","Çmimi (me TVSh)","Totali me TVSh","Sasia e realizuar","Totali me TVSh",""],["","Kolaudimi – "+(project?.name||"Projekti"),"","","","","","","","",""],["","MATERIALI","","Pozicionet materiale nga katalogu zyrtar","","","","","","",""]];
      [...materialUsed.values()].sort((a,b)=>Number(a.catalog?.sort_order||999999)-Number(b.catalog?.sort_order||999999)||String(a.code||"").localeCompare(String(b.code||""),"sq",{numeric:true})).forEach(x=>{const price=Number(x.price),amount=x.quantity*price,planned=x.plannedQuantity;total+=amount;materialTotal+=amount;if(planned!=null)materialContractTotal+=Number(planned)*price;data.push(["",x.catalog?.code||x.code||"—","",x.catalog?.name||x.name,x.catalog?.unit||x.unit,planned??"",price,planned==null?"":Number(planned)*price,x.quantity,amount,""]);});
      data.push(["","","","","","","TOTALI MATERIALI",materialContractTotal,"",materialTotal,""],["","","","","","","","","","",""],["","PUNËT NDËRTIMORE DHE PROFESIONALE","","Pozicionet e lidhura me kontratën e projektit","","","","","","",""]);
      [...used.values()].sort((a,b)=>String(a.contract.item_code).localeCompare(String(b.contract.item_code),"sq",{numeric:true})).forEach(x=>{const price=Number(x.price),amount=x.quantity*price,planned=x.plannedQuantity??projectContractPlan.get(x.contract.id+"|"+kolaudUnit(x.contract.unit));total+=amount;workTotal+=amount;if(planned!=null)workContractTotal+=Number(planned)*Number(x.contract.unit_price||0);data.push(["",x.contract.item_code,"",x.contract.description,x.contract.unit,planned??"",Number(x.contract.unit_price),planned==null?"":Number(planned)*Number(x.contract.unit_price||0),x.quantity,amount,""]);});
      data.push(["","","","","","","TOTALI PUNËT",workContractTotal,"",workTotal,""]);
      if(operationalRows.length){data.push(["","","","","","","","","","",""],["","EVIDENCA OPERATIVE","","Pozicione pa faturim shtesë","","","","","","",""]);operationalRows.forEach(row=>data.push(["","EVIDENCË","",row.name+" — "+(row.isIncluded?"Përfshirë në pozicionin 32.0; pa faturim shtesë":(row.nonBillableReason||"Evidencë operative – pa faturim")),row.unit,"","—","",row.quantity,"NUK FATUROHET",""]));}
      data.push(["","","","","","","TOTALI I PROJEKTIT",materialContractTotal+workContractTotal,"",total,""]);
     }
     const ws=XLSX.utils.aoa_to_sheet(data);ws["!cols"]=[{wch:7},{wch:12},{wch:4},{wch:72},{wch:16},{wch:18},{wch:18},{wch:18},{wch:18},{wch:18},{wch:4}];
     ws["!merges"]=[{s:{r:0,c:3},e:{r:0,c:4}},{s:{r:1,c:1},e:{r:1,c:9}}];
     const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Kolaudimi");
     XLSX.writeFile(wb,"Kolaudimi_"+(project?.name||"Projekt").replace(/[^a-z0-9]+/gi,"_")+".xlsx");
     window.__evoCloseoutExportedProjectId=projectId;window.__evoCloseoutExportedRevision=Number(exportState.source_revision);
     const closeBtn=$("kolaudCloseProject");if(closeBtn){closeBtn.disabled=false;closeBtn.textContent="Konfirmo mbylljen e projektit";}
     alert("Excel-i u përgatit me pozicionet materiale të katalogut dhe punët e kontratës së projektit. "+operationalRows.length+" evidenca operative mbeten veçmas pa faturim shtesë.");
    }catch(e){alert("Excel-i nuk u përgatit: "+(e.message||e))}finally{btn.disabled=false}
   };
   const closeBtn=$("kolaudCloseProject");
   if(closeBtn)closeBtn.onclick=async()=>{
    if(window.__evoCloseoutExportedProjectId!==projectId){alert("Përpara mbylljes duhet të përgatitet dhe shkarkohet Excel-i zyrtar.");return;}
    if(!confirm("Excel-i u përgatit. Konfirmo mbylljen përfundimtare të projektit "+(project?.name||"")+"?"))return;
    closeBtn.disabled=true;
    try{
     const {data:refreshResult,error:refreshError}=await db.functions.invoke("evo-project-closeout-worker",{body:{project_id:projectId}});
     if(refreshError)throw new Error("Kolaudimi nuk u rifreskua: "+(refreshError.message||refreshError));
     if(!refreshResult?.ok)throw new Error("Kolaudimi ka pozicione pa lidhje ose çmime në konflikt. Kontrolloji në tabelën e kolaudimit para mbylljes.");
     const {data:state,error:stateError}=await db.from("evo_project_closeout_state").select("status,source_revision,refreshed_revision,contract_id,last_error,snapshot").eq("project_id",projectId).maybeSingle();
     if(stateError)throw stateError;
     const summary=state?.snapshot?.summary||{};
     if(!state||state.contract_id!==project?.contract_id||state.status!=="ready"||Number(state.source_revision)!==Number(state.refreshed_revision)||Number(state.source_revision)!==Number(window.__evoCloseoutExportedRevision)||state.last_error||Number(summary.unmatched||0)>0||Number(summary.unpriced_or_conflicting||0)>0){
      window.__evoCloseoutExportedProjectId=null;window.__evoCloseoutExportedRevision=null;
      throw new Error("Snapshot-i i kolaudimit nuk është i freskët ose ka pozicione pa lidhje/çmim. Rifresko kolaudimin dhe zgjidhi mospërputhjet para mbylljes.");
     }
     const {data:closedProject,error}=await db.from("projects").update({status:"completed"}).eq("id",projectId).select("id,closed_at").maybeSingle();
     if(error||!closedProject)throw new Error(error?.message||"Mbyllja nuk u konfirmua nga databaza.");
     window.__evoCloseAfterExportProjectId=null;window.__evoCloseoutExportedProjectId=null;window.__evoCloseoutExportedRevision=null;
     await refresh();go("projects");alert("Projekti u mbyll. Excel-i i kolaudimit u përgatit dhe historiku u ruajt.");
    }catch(e){alert("Projekti nuk u mbyll: "+(e.message||e));closeBtn.disabled=false;}
   };
  }catch(e){out.innerHTML='<div class="notice error">Nuk u përgatit kolaudimi: '+esc(e.message||e)+'</div>'}
 };
 projectSelect.onchange=()=>{window.__evoCloseoutExportedProjectId=null;load();};await load();
}
window.openEvoContractSettings=()=>{financeSection="contracts";go("finances")};
function evoContractNorm(v){return String(v??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
function evoReadContractExcel(wb,XLSX){
 const aliases={code:["kodi","kodi i pozicionit","nr pozicionit","item code","code","position code"],position:["poz","poz nr","position","position no"],description:["pershkrimi","pershkrimi i pozicionit","description","item description","emertimi"],specification:["specifikimi","specification"],unit:["njesia","njesia matese","unit"],quantity:["sasia","quantity","estimated quantity"],price:["cmimi","cmimi njesi","cmimi per njesi","unit price","price"]};
 const norm=evoContractNorm,items=[];
 for(const sheetName of wb.SheetNames){const matrix=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:"",raw:false});let header=-1,cols={};
  for(let i=0;i<Math.min(matrix.length,20);i++){const cells=(matrix[i]||[]).map(norm),found={};for(const [k,a] of Object.entries(aliases)){const ix=cells.findIndex(x=>a.some(y=>norm(y)===x));if(ix>=0)found[k]=ix}if(["code","description","unit","price"].filter(k=>found[k]!=null).length===4){header=i;cols=found;break}}
  if(header<0)continue;
  for(const row of matrix.slice(header+1)){const get=k=>cols[k]==null?"":String(row?.[cols[k]]??"").trim();const code=get("code")||get("position"),description=get("description"),unit=get("unit");if(!code&&!description)continue;const parse=v=>{let x=String(v||"").replace(/[^0-9,.-]/g,"");if(x.includes(",")&&x.includes("."))x=x.replace(/\./g,"").replace(",",".");else x=x.replace(",",".");return x?Number(x):null};const price=parse(get("price")),quantity=parse(get("quantity"));if(!code||!description||!unit||price==null||!Number.isFinite(price)||price<0)throw Error("Rresht jo i vlefshëm në fletën "+sheetName+": "+(code||description));items.push({item_code:code,position_no:get("position")||null,description,specification:get("specification")||null,unit,estimated_quantity:quantity,unit_price:price,sheet:sheetName})}
 }
 const seen=new Set();for(const x of items){const k=evoContractNorm(x.item_code);if(seen.has(k))throw Error("Kodi i dyfishtë: "+x.item_code);seen.add(k)}if(!items.length)throw Error("Nuk u gjetën kolona Kodi, Përshkrimi, Njësia dhe Çmimi.");return items;
}
async function renderFinanceManagement(){
 if(!admin()){$("view").innerHTML=msg("Vetëm administratori ka qasje.","error");return}
 const v=$("view"),eur=n=>Number(n||0).toLocaleString("sq-AL",{style:"currency",currency:"EUR"}),today=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Belgrade"}),month=today.slice(0,7);
 v.innerHTML=shell("Financat","Kontratat, shpenzimet operative dhe pagat — të ndara.",'<button id="finRefresh">↻ Rifresko</button>')+
 '<div class="row" style="gap:8px;flex-wrap:wrap;margin:12px 0"><button type="button" data-fin-tab="overview">Përmbledhja financiare</button><button type="button" data-fin-tab="contracts">Kontratat</button><button type="button" data-fin-tab="payments">Pagesat e projekteve</button><button type="button" data-fin-tab="expenses">Shpenzimet operative</button><button type="button" data-fin-tab="payroll">Pagat mujore</button><button type="button" data-fin-tab="interventions">Financat e intervenimeve</button><button type="button" data-fin-tab="expense_reports">Raportet e shpenzimeve</button><button type="button" data-fin-tab="settlement">Kolaudimi final</button></div><div id="finBody"></div>';
 const root=$("finBody");
 $("finRefresh").onclick=()=>renderFinanceManagement();
 v.querySelectorAll("[data-fin-tab]").forEach(b=>{b.classList.toggle("primary",b.dataset.finTab===financeSection);b.onclick=()=>{financeSection=b.dataset.finTab;renderFinanceManagement()}});
 const financeSettled=await Promise.allSettled([
  db.from("evo_project_finance").select("*"),
  db.from("evo_project_payments").select("*").order("paid_on",{ascending:false}),
  db.from("evo_operating_expenses").select("*").order("expense_date",{ascending:false}),
  db.from("evo_worker_payroll").select("*").order("payroll_month",{ascending:false}),
  db.from("evo_intervention_finance").select("*").order("closed_at",{ascending:false}),
  db.from("evo_intervention_finance_items").select("*"),
  db.from("evo_gpon_reports").select("*"),
  db.from("evo_admin_gpon_report_items").select("*"),
  db.from("project_work_entries").select("*"),
  db.from("evo_billing_entries").select("id,source_module,project_id,source_record_id,source_line_key,item_code,description_snapshot,unit_snapshot,quantity,unit_price_snapshot,total_amount,billing_status,posted_at").eq("billing_status","posted")
 ]);
 const financeResults=financeSettled.map(x=>x.status==="fulfilled"?x.value:{data:[],error:x.reason});
 const [fr,pr,er,wr,ir,iir,gponReportsResult,gponItemsResult,projectEntriesResult,billingResult]=financeResults;
 const financeFailures=["Financat e projektit","Pagesat","Shpenzimet operative","Pagat","Financat e intervenimeve","Pozicionet e intervenimeve","Raportet GPON","Pozicionet GPON","Regjistri i punëve","Faturimi"].flatMap((name,i)=>financeResults[i]?.error?[name+": "+financeResults[i].error.message]:[]);
 const financeWarning=financeFailures.length?'<div class="notice error"><b>Disa burime financiare nuk u lexuan.</b><br>'+financeFailures.map(esc).join("<br>")+'<br>Të dhënat e tjera të lexuara shfaqen më poshtë; kontrollo burimet e shënuara.</div>':"";

 let interventionExpenseReports=[],interventionExpenseItems=[],interventionExpenseTasks=[],interventionExpenseWorkers=[],interventionExpensePositions=[];
 try{
  const expenseResult=await interventionExpenseApi({action:"list"});
  interventionExpenseReports=expenseResult.reports||[];
  interventionExpenseItems=expenseResult.items||[];
  interventionExpenseTasks=expenseResult.tasks||[];
  interventionExpenseWorkers=expenseResult.workers||[];
  interventionExpensePositions=expenseResult.positions||[];
 }catch(expenseLoadError){console.error("[EVO intervention finance reports]",expenseLoadError)}
 const finance=fr.data||[],payments=pr.data||[],expenses=er.data||[],payroll=wr.data||[],interventionFinance=ir.data||[],interventionItems=iir.data||[];
 const interventionWorkReportByTask=new Map((cache.reports||[]).filter(report=>!!report.source_intervention_task_id).map(report=>[report.source_intervention_task_id,report]));
 const interventionFinanceApproved=financeRow=>{const report=interventionWorkReportByTask.get(financeRow.priority_task_id);return !report||report.status==="approved";};
 const gponReports=gponReportsResult.data||[],gponItems=gponItemsResult.data||[],projectEntries=projectEntriesResult.data||[],interventionReportIds=new Set((cache.reports||[]).filter(r=>!!r.source_intervention_task_id).map(r=>r.id)),workReportBilling=(billingResult.data||[]).filter(x=>x.source_module==="work_report"&&!interventionReportIds.has(x.source_record_id)),installationBilling=(billingResult.data||[]).filter(x=>x.source_module==="installation");
 const pname=id=>cache.projects.find(p=>p.id===id)?.name||"Projekt";
 const workerName=id=>cache.profiles.find(p=>p.id===id)?.full_name||cache.profiles.find(p=>p.id===id)?.email||"Punëtor";
 const activeProjects=cache.projects.filter(p=>p.status==="active");
 const opts=activeProjects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("");
 const workers=cache.profiles.filter(p=>p.role==="worker"&&p.is_active!==false).map(p=>'<option value="'+esc(p.id)+'">'+esc(workerName(p.id))+'</option>').join("");
 const tabs=v.querySelectorAll("[data-fin-tab]");tabs.forEach(b=>b.classList.toggle("primary",b.dataset.finTab===financeSection));
 if(financeSection==="settlement"){await renderProjectKolaudim(root,eur);return;}else if(financeSection==="overview"){
  const settingsResult=await db.from("evo_contract_settings").select("default_contract_id").eq("singleton",true).maybeSingle();
  if(settingsResult.error){root.innerHTML=financeWarning+msg("Cilësimet e kontratës nuk u lexuan: "+settingsResult.error.message,"error");return}
  const defaultContractId=settingsResult.data?.default_contract_id||null;
  let contractResult=defaultContractId?await db.from("evo_contracts").select("*").eq("id",defaultContractId).maybeSingle():await db.from("evo_contracts").select("*").eq("status","active").order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(contractResult.error){root.innerHTML=financeWarning+msg("Kontrata qendrore nuk u lexua: "+contractResult.error.message,"error");return}
  const contract=contractResult.data;
  // Project-position finance is a live derived summary: every admin add/edit/deactivate
  // is reflected on the next finance refresh without rewriting approved contract terms.
  const [projectPositionsResult,contractPlanItemsResult]=await Promise.all([
   db.from("project_positions").select("id,project_id,planned_quantity,is_active,contract_item_id"),
   contract?db.from("evo_contract_items").select("id,unit_price").eq("contract_id",contract.id):Promise.resolve({data:[],error:null})
  ]);
  if(projectPositionsResult.error)throw projectPositionsResult.error;
  if(contractPlanItemsResult.error)throw contractPlanItemsResult.error;
  const liveProjectPositions=projectPositionsResult.data||[];
  const liveProjectPositionPrices=new Map((contractPlanItemsResult.data||[]).map(x=>[x.id,Number(x.unit_price)]));
  const accessoryContractResult=await db.from("evo_contract_items").select("item_code,unit,unit_price").eq("id","a40660b1-d9f6-461a-b1a1-9b201d3d577a").maybeSingle();
  const accessoryContractItem=accessoryContractResult.data||null;
  const accessoryContractRate=accessoryContractItem&&Number.isFinite(Number(accessoryContractItem.unit_price))?eur(accessoryContractItem.unit_price)+"/"+(accessoryContractItem.unit==="metër"?"m":esc(accessoryContractItem.unit))+" · poz. "+esc(accessoryContractItem.item_code):"Përfshihet në çmimin e kabllos ajrore";
  const approvedGponReports=gponReports.filter(r=>r.status==="approved");
  const approvedGponIds=new Set(approvedGponReports.map(r=>r.id));
  const approvedGponItems=gponItems.filter(x=>approvedGponIds.has(x.report_id));
  const linkedSourceIds=new Set([...approvedGponItems.map(x=>x.source_report_item_id),...projectEntries.map(x=>x.source_report_item_id)].filter(Boolean));
  const independentProjectEntries=projectEntries.filter(x=>!x.source_report_item_id);
  const gponPrice=x=>{const p=x.approved_unit_price??x.unit_price;return p===null||p===undefined||p===""?null:Number(p)};
  // Kapse FLAT, fundore dhe pajisjet ankoruese janë evidencë e materialit të implementuar,
  // jo pozicione të veçanta të faturueshme. Mos i paraqit si mungesë çmimi dhe mos i faturo dy herë:
  // pozicioni 32.0 i kontratës përfshin pajisjet ankoruese në çmimin e kabllos ajrore.
  const isGponImplementedAccessory=x=>/^(fundore|kapse flat|pajisje ankoruese adss|pajisje ankoruese për flet)$/i.test(String(x.position_name||"").trim());
  const implementedGponAccessories=approvedGponItems.filter(isGponImplementedAccessory);
  const contractReviewGponItems=approvedGponItems.filter(x=>!isGponImplementedAccessory(x));
  const pricedGponItems=contractReviewGponItems.filter(x=>!!x.contract_item_id&&gponPrice(x)!==null&&Number.isFinite(gponPrice(x)));
  const unpricedGponItems=contractReviewGponItems.filter(x=>!x.contract_item_id||gponPrice(x)===null||!Number.isFinite(gponPrice(x)));
  const gponReportById=new Map(approvedGponReports.map(r=>[r.id,r]));
  const unpricedGponRows=unpricedGponItems.map(x=>{const r=gponReportById.get(x.report_id);return '<tr><td>'+esc(r?.report_date||"")+'</td><td>'+esc(r?.location||"")+'</td><td>'+esc(x.position_name||"")+'</td><td>'+Number(x.approved_quantity??x.quantity??0).toLocaleString("sq-AL")+' '+esc(x.unit||"")+'</td><td><span class="badge warning">Kërkon lidhje me kontratën</span></td></tr>';}).join("");
  const implementedGponRows=implementedGponAccessories.map(x=>{const r=gponReportById.get(x.report_id);return '<tr><td>'+esc(r?.report_date||"")+'</td><td>'+esc(r?.location||"")+'</td><td>'+esc(x.position_name||"")+'</td><td>'+Number(x.approved_quantity??x.quantity??0).toLocaleString("sq-AL")+' '+esc(x.unit||"")+'</td><td><span class="badge">Material i implementuar · i përfshirë në kontratë</span></td><td><b>'+accessoryContractRate+'</b><div class="small muted">Nuk llogaritet çmim për copë</div></td></tr>';}).join("");
  const gponTotal=pricedGponItems.reduce((sum,x)=>sum+Number(x.approved_quantity??x.quantity??0)*gponPrice(x),0);
  const approved=cache.reports.filter(r=>r.status==="approved"&&!r.source_intervention_task_id);
  const approvedIds=new Set(approved.map(r=>r.id));
  const approvedItems=cache.items.filter(x=>approvedIds.has(x.report_id)&&!linkedSourceIds.has(x.id));
  const isMaterialEvidenceOnlyWorkItem=x=>{const name=String(cache.positions.find(p=>p.id===x.position_id)?.name||x.description||"").trim();return /^1x8,\s*sc\/upc$/i.test(name)||/^sc\/upc\s*-\s*sc\/apc,\s*\d+\s*m$/i.test(name)};
  const financeApprovedItems=approvedItems.filter(x=>!isMaterialEvidenceOnlyWorkItem(x));
  const billedWorkLineIds=new Set(workReportBilling.map(x=>x.source_line_key));
  const priced=workReportBilling;
  const unlinkedPricedWorkItems=financeApprovedItems.filter(x=>!x.contract_item_id&&x.unit_price!==null&&Number.isFinite(Number(x.unit_price)));
  const unlinkedPricedWorkRows=unlinkedPricedWorkItems.map(x=>{const r=approved.find(y=>y.id===x.report_id),p=cache.projects.find(y=>y.id===r?.project_id),pos=cache.positions.find(y=>y.id===x.position_id);return '<tr><td>'+esc(r?.report_date||"")+'</td><td>'+esc(p?.name||"")+'</td><td>'+esc(pos?.name||x.description||"Pozicion pa emër")+'</td><td>'+Number(x.quantity||0).toLocaleString("sq-AL")+' '+esc(x.unit||"")+'</td><td>'+eur(x.unit_price)+'</td><td><span class="badge warning">Pa lidhje kontraktuale</span></td></tr>'}).join("");
  const pricedProjectEntries=independentProjectEntries.filter(x=>x.approved_unit_price_snapshot!==null&&x.approved_unit_price_snapshot!==undefined);
  const unpricedProjectEntries=independentProjectEntries.filter(x=>x.approved_unit_price_snapshot===null||x.approved_unit_price_snapshot===undefined);
  const unpriced=financeApprovedItems.filter(x=>!x.contract_item_id||x.unit_price===null||!Number.isFinite(Number(x.unit_price))).concat(unpricedGponItems,unpricedProjectEntries);
  const projectEntryTotal=pricedProjectEntries.reduce((sum,x)=>sum+Number(x.quantity||0)*Number(x.approved_unit_price_snapshot||0),0);
  const historicalImportBilling=(billingResult.data||[]).filter(x=>x.source_module==="historical_pdf_import");
  const historicalImportTotal=historicalImportBilling.reduce((sum,x)=>sum+Number(x.total_amount||0),0);
  const workTotal=workReportBilling.reduce((sum,x)=>sum+Number(x.quantity||0)*Number(x.unit_price_snapshot||0),0)+gponTotal+projectEntryTotal+historicalImportTotal;
  const installationTotal=installationBilling.reduce((sum,x)=>sum+Number(x.total_amount||0),0);
  const expenseTaskIds=new Set(interventionExpenseReports.map(x=>x.priority_task_id));
  const legacyInterventionFinance=interventionFinance.filter(x=>!expenseTaskIds.has(x.priority_task_id));
  const approvedLegacyInterventionFinance=legacyInterventionFinance.filter(interventionFinanceApproved);
  const approvedInterventionExpenseReports=interventionExpenseReports.filter(x=>x.status==="approved");
  const approvedInterventionReportIds=new Set(approvedInterventionExpenseReports.map(x=>x.id));
  const approvedInterventionExpenseItems=interventionExpenseItems.filter(x=>approvedInterventionReportIds.has(x.report_id));
  const interventionTotal=approvedLegacyInterventionFinance.reduce((sum,x)=>sum+Number(x.total_amount||0),0)+approvedInterventionExpenseReports.reduce((sum,x)=>sum+Number(x.calculated_total||0),0);
  const expenseTotal=expenses.reduce((sum,x)=>sum+Number(x.amount||0),0);
  const payrollTotal=payroll.reduce((sum,x)=>sum+Number(x.total_amount||0),0);
  const payrollPaid=payroll.reduce((sum,x)=>sum+Number(x.paid_amount||0),0);
  const paidTotal=payments.reduce((sum,x)=>sum+Number(x.amount||0),0);
  const completedInstallations=cache.installations.filter(x=>x.status==="completed");
  const installationProjectRows=[...new Set(completedInstallations.map(x=>x.batch_id))].map(batchId=>{const batch=cache.installationBatches.find(b=>b.id===batchId);const project=cache.projects.find(p=>p.id===batch?.project_id);const count=completedInstallations.filter(x=>x.batch_id===batchId).length;return '<tr><td>'+esc(project?.name||batch?.title||"Projekt pa emër")+'</td><td>'+count+'</td></tr>';}).join("");
  const linked=contract?cache.projects.filter(p=>p.contract_id===contract.id&&p.status!=="archived"):[];
  const interventionTaskProject=new Map([...(cache.priorityTasks||[]),...(interventionExpenseTasks||[])].map(t=>[t.id,t.project_id||null]));
  const projectRows=cache.projects.filter(p=>p.status!=="archived").map(p=>{
   const gpReports=approvedGponReports.filter(r=>r.project_id===p.id),gpIds=new Set(gpReports.map(r=>r.id));
   const gpItems=approvedGponItems.filter(x=>gpIds.has(x.report_id));
   const gpAmount=gpItems.filter(x=>!!x.contract_item_id&&gponPrice(x)!==null&&Number.isFinite(gponPrice(x))).reduce((sum,x)=>sum+Number(x.approved_quantity??x.quantity??0)*gponPrice(x),0);
   const gpUnknown=gpItems.filter(x=>!isGponImplementedAccessory(x)&&(!x.contract_item_id||gponPrice(x)===null||!Number.isFinite(gponPrice(x)))).length;
   const reps=approved.filter(r=>r.project_id===p.id),ids=new Set(reps.map(r=>r.id));
   const its=approvedItems.filter(x=>ids.has(x.report_id));
   const financialIts=its.filter(x=>!isMaterialEvidenceOnlyWorkItem(x));
   const projectWorkBilling=workReportBilling.filter(x=>x.project_id===p.id);
   const ledger=independentProjectEntries.filter(x=>x.project_id===p.id),ledgerAmount=ledger.reduce((sum,x)=>sum+Number(x.quantity||0)*Number(x.approved_unit_price_snapshot||0),0);
   const unknown=financialIts.filter(x=>!billedWorkLineIds.has(x.id)).length+gpUnknown+ledger.filter(x=>x.approved_unit_price_snapshot===null||x.approved_unit_price_snapshot===undefined).length;
   const historicalRows=historicalImportBilling.filter(x=>x.project_id===p.id);
   const historicalAmount=historicalRows.reduce((sum,x)=>sum+Number(x.total_amount||0),0);
   const installationRows=installationBilling.filter(x=>x.project_id===p.id);
   const installationAmount=installationRows.reduce((sum,x)=>sum+Number(x.total_amount||0),0);
   const projectInterventions=approvedLegacyInterventionFinance.filter(x=>interventionTaskProject.get(x.priority_task_id)===p.id);
   const projectExpenseReports=approvedInterventionExpenseReports.filter(x=>interventionTaskProject.get(x.priority_task_id)===p.id);
   const projectExpenseReportIds=new Set(projectExpenseReports.map(x=>x.id));
   const projectExpenseItems=approvedInterventionExpenseItems.filter(x=>projectExpenseReportIds.has(x.report_id));
   const projectInterventionAmount=projectInterventions.reduce((sum,x)=>sum+Number(x.total_amount||0),0)+projectExpenseReports.reduce((sum,x)=>sum+Number(x.calculated_total||0),0);
   const projectInterventionUnknown=projectExpenseItems.filter(x=>x.unit_price_snapshot===null||x.unit_price_snapshot===undefined||!Number.isFinite(Number(x.unit_price_snapshot))).length;
   const workBillingAmount=projectWorkBilling.reduce((sum,x)=>sum+Number(x.quantity||0)*Number(x.unit_price_snapshot||0),0);
   const amount=workBillingAmount+gpAmount+ledgerAmount+historicalAmount+installationAmount+projectInterventionAmount;
   const activeProjectPositions=liveProjectPositions.filter(x=>x.project_id===p.id&&x.is_active!==false);
   const pricedPlan=activeProjectPositions.filter(x=>x.contract_item_id&&liveProjectPositionPrices.has(x.contract_item_id));
   const plannedPositionValue=pricedPlan.reduce((sum,x)=>sum+Number(x.planned_quantity||0)*liveProjectPositionPrices.get(x.contract_item_id),0);
   const unpricedPlan=activeProjectPositions.length-pricedPlan.length;
   return '<tr><td>'+esc(p.name)+'</td><td>'+ (reps.length+projectInterventions.length+projectExpenseReports.length) +'</td><td>'+ (its.length+projectExpenseItems.length) +'</td><td>'+ (unknown+projectInterventionUnknown) +'</td><td>'+eur(plannedPositionValue)+'</td><td>'+unpricedPlan+'</td><td>'+eur(historicalAmount)+'</td><td>'+eur(installationAmount)+'</td><td>'+eur(projectInterventionAmount)+'</td><td>'+eur(amount)+'</td></tr>';
  }).join("");
  root.innerHTML=financeWarning+'<div class="grid">'+
   stat("Kontrata Telekom",eur(contract?.contract_total_gross||0),"Vlera e kontratës kryesore")+
   stat("Raporte pune të aprovuara",String(approved.length+approvedGponReports.length),"Të gjitha projektet")+
   stat("Instalime të përfunduara",String(completedInstallations.length),"Sipas listave të Telekomit")+
   stat("Importe historike (PDF)",eur(historicalImportTotal),historicalImportBilling.length+" rreshta të faturuar")+
   stat("Faturimi i instalimeve",eur(installationTotal),installationBilling.length+" pozicione 42.0 / 43.0")+
   stat("Realizim me çmim të regjistruar",eur(workTotal+installationTotal),(priced.length+pricedGponItems.length+installationBilling.length+historicalImportBilling.length)+" pozicione me çmim")+
   stat("Pozicione për verifikim",String(unpriced.length),"Pa çmim ose pa lidhje kontraktuale")+
   stat("Intervenime të mbyllura",eur(interventionTotal),(approvedLegacyInterventionFinance.length+approvedInterventionExpenseReports.length)+" raporte financiare të aprovuara")+
   stat("Shpenzime operative",eur(expenseTotal),"Regjistri i shpenzimeve")+
   stat("Paga të papaguara",eur(payrollTotal-payrollPaid),"Paga totale minus pagesat")+
   stat("Pagesa të pranuara",eur(paidTotal),"Pagesat e regjistruara për projekte")+
   '</div><section class="card"><h3>Instalimet e përfunduara</h3><p class="small muted">Numërohen veçmas nga realizimi i punëve ndërtimore, që të mos llogariten dy herë.</p><div class="tablewrap"><table><thead><tr><th>Projekti / lista</th><th>Instalime të përfunduara</th></tr></thead><tbody>'+installationProjectRows+'</tbody></table></div></section><section class="card"><h3>Gjendja sipas projekteve të kontratës</h3><p class="small muted">Vlera e planifikuar e pozicioneve aktive rillogaritet drejtpërdrejt nga katalogu dhe çmimet e projektit pas çdo shtimi, ndryshimi ose çaktivizimi. Kjo është vlerë planifikuese, jo faturim. Vlera e realizimit përfshin vetëm pozicionet e aprovuara që kanë çmim të ruajtur. Pozicionet pa çmim shfaqen veçmas dhe nuk vlerësohen me hamendje.</p><div class="tablewrap"><table><thead><tr><th>Projekti</th><th>Raporte</th><th>Pozicione</th><th>Pa çmim / lidhje</th><th>Vlera e planifikuar e pozicioneve aktive</th><th>Pozicione aktive pa çmim</th><th>Importe historike (PDF)</th><th>Instalimet (42.0 + 43.0)</th><th>Intervenimet</th><th>Vlera e njohur</th></tr></thead><tbody>'+projectRows+'</tbody></table></div></section>'+
   '<section class="card"><h3>Përmbledhja e llogaritjes</h3><p>Realizimi i punëve me çmime të ruajtura (përfshirë importet historike): <b>'+eur(workTotal)+'</b></p><p>Importet historike nga PDF: <b>'+eur(historicalImportTotal)+'</b></p><p>Faturimi i instalimeve të mbyllura: <b>'+eur(installationTotal)+'</b> (42.0 + 43.0, pa drop)</p><p>Financat e intervenimeve: <b>'+eur(interventionTotal)+'</b></p><p>Shpenzimet operative të regjistruara: <b>'+eur(expenseTotal)+'</b></p><p>Pagat e papaguara: <b>'+eur(payrollTotal-payrollPaid)+'</b></p><p class="small muted">Këto kategori mbahen të ndara për të mos numëruar dy herë të njëjtën punë. Realizimi i kontratës do të plotësohet kur pozicionet pa çmim të lidhen saktë me listën zyrtare të kontratës.</p></section>'+(implementedGponAccessories.length?'<section class="card"><h3>Materiale GPON të implementuara</h3><p class="small muted">Kapse FLAT, fundore dhe pajisjet ankoruese shfaqen me tarifën kontraktuale ku përfshihen: pozicioni 32.0 për kabllon ajrore. Tarifa është për metër kabllo, jo për copë pajisjeje; vlera nuk shtohet përsëri në total që të shmanget faturimi i dyfishtë.</p><div class="tablewrap"><table><thead><tr><th>Data</th><th>Lokacioni</th><th>Pozicioni</th><th>Sasia</th><th>Klasifikimi</th><th>Tarifa kontraktuale</th></tr></thead><tbody>'+implementedGponRows+'</tbody></table></div></section>':'')+(unpricedGponItems.length?'<section class="card"><h3>Pozicionet GPON pa çmim ose lidhje – kërkojnë verifikim</h3><p class="small muted">Këto rreshta janë të aprovuar, por nuk kanë një çmim dhe lidhje kontraktuale të konfirmuar. Nuk futen në realizimin e kontratës.</p><div class="tablewrap"><table><thead><tr><th>Data</th><th>Lokacioni</th><th>Pozicioni</th><th>Sasia</th><th>Gjendja</th></tr></thead><tbody>'+unpricedGponRows+'</tbody></table></div></section>':'')+'<p class="small muted">Çmimet e vjetra dhe rreshtat historikë pa lidhje nuk përdoren më si burim financiar. Për raportet e reja përdoret vetëm çmimi i kontratës bazë; evidenca historike ruhet e pandryshuar.</p>';
 }else if(financeSection==="contracts"){
  const [contractsResult,settingsResult,itemsResult]=await Promise.all([
   db.from("evo_contracts").select("*").eq("category","Punët ndërtimore dhe profesionale").order("created_at",{ascending:false}),
   db.from("evo_contract_settings").select("default_contract_id").eq("singleton",true).maybeSingle(),
   db.from("evo_contract_items").select("*").order("item_code")
  ]);
  const readError=[contractsResult,settingsResult,itemsResult].find(x=>x.error);
  if(readError){root.innerHTML=financeWarning+msg("Kontratat nuk u lexuan: "+readError.error.message,"error");return}
  const contracts=contractsResult.data||[],defaultContractId=settingsResult.data?.default_contract_id||null;
  const contract=contracts.find(x=>x.id===defaultContractId)||contracts.find(x=>x.status==="active")||null;
  if(!contract){root.innerHTML=financeWarning+msg("Nuk ka kontratë aktive. Regjistro kontratën e parë për ta lidhur me projektet.","error");return}
  const contractItems=(itemsResult.data||[]).filter(x=>x.contract_id===contract.id);
  const linked=cache.projects.filter(p=>p.contract_id===contract.id&&p.status!=="archived");
  const estimated=contractItems.reduce((sum,x)=>sum+Number(x.estimated_quantity||0)*Number(x.unit_price||0),0);
  const contractOptions=contracts.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===defaultContractId?'selected':'')+' '+(c.status!=="active"?'disabled':'')+'>'+esc(c.client_name+' · '+c.title+' ('+c.contract_code+')'+(c.status!=="active"?' · Joaktive':''))+'</option>').join("");
  root.innerHTML=financeWarning+'<section class="card"><h3>Regjistro kontratë të re nga Excel</h3><p class="small muted">Ngarko kontratën tënde. EVO lexon kodin, përshkrimin, njësinë, sasinë dhe çmimin. Kontrata e re ruhet veçmas derisa ta aktivizosh.</p><div class="grid"><div class="field"><label>Klienti</label><input id="evoImportClient" placeholder="IPKO / Telekom"></div><div class="field"><label>Kodi i kontratës</label><input id="evoImportCode" placeholder="p.sh. IPKO-2027"></div><div class="field"><label>Emri i kontratës</label><input id="evoImportTitle" placeholder="Punët ndërtimore dhe profesionale"></div><div class="field"><label>Skedari Excel</label><input id="evoImportFile" type="file" accept=".xlsx,.xls"></div></div><div id="evoImportStatus" class="small muted">Zgjidh skedarin dhe kontrolloje para ruajtjes.</div><div id="evoImportRows"></div><button type="button" id="evoImportPreview">Kontrollo Excel-in</button><button type="button" id="evoImportSave" class="primary" disabled>Ruaje kontratën</button></section><section class="card"><h3>Kontrata qendrore e EVO-s</h3><p class="muted">Kontrata e zgjedhur këtu bëhet burimi automatik i çmimeve për çdo projekt aktiv dhe çdo projekt të ri. Ndërrimi i kontratës ruhet në historik.</p><div class="field"><label>Kontrata aktive për të gjitha projektet</label><select id="evoDefaultContract">'+contractOptions+'</select></div><div class="field"><label>Shënim për ndryshimin (opsional)</label><input id="evoContractChangeNote" maxlength="500" placeholder="p.sh. Kalim nga Telekomi në IPKO"></div><button type="button" class="primary" id="evoApplyDefaultContract">Vendos kontratën për të gjitha projektet aktive</button><p class="small muted">Projektet e mbyllura dhe raportet historike nuk ndryshohen nga ky veprim.</p></section>'+
   '<div class="grid">'+stat("Kontrata e parazgjedhur",esc(contract.client_name),"Burimi qendror i çmimeve")+stat("Linja kontraktuale",String(contractItems.length),"48 pozicione kryesore / "+contractItems.length+" nënpozicione")+stat("Projekte aktive të lidhura",String(linked.filter(p=>p.status==="active").length),"Nga "+cache.projects.filter(p=>p.status==="active").length+" projekte aktive")+'</div>'+
   '<section class="card"><h3>'+esc(contract.title)+'</h3><p class="muted">Kategoria: '+esc(contract.category)+' · '+(contract.vat_included?'Çmimet me TVSH':'Çmimet pa TVSH')+' · '+esc(contract.currency||"EUR")+'</p><h2>'+eur(contract.contract_total_gross)+'</h2><p class="small muted">Vlera e kontratës ruhet vetëm një herë. Sasia e vlerësuar është kufiri kontraktual, jo realizimi i projektit.</p></section>'+
   '<section class="card"><h3>Projektet e lidhura me kontratën</h3><div class="tablewrap"><table><thead><tr><th>Nr.</th><th>Projekti</th><th>Statusi</th><th>Hapur më</th><th>Mbyllur më</th></tr></thead><tbody>'+linked.map(p=>'<tr><td>'+esc(p.project_number??"—")+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.status||"—")+'</td><td>'+esc(p.opened_at?new Date(p.opened_at).toLocaleDateString("sq-AL"):"—")+'</td><td>'+esc(p.closed_at?new Date(p.closed_at).toLocaleDateString("sq-AL"):"—")+'</td></tr>').join("")+'</tbody></table></div></section>'+
   '<section class="card"><h3>Lista e çmimeve të kontratës</h3><p class="small muted">Çmimet importohen nga kontrata e zgjedhur. Raportet lidhen me kodin kontraktual dhe njësinë përkatëse.</p><div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Poz.</th><th>Përshkrimi</th><th>Specifikimi</th><th>Njësia</th><th>Sasia</th><th>Çmimi / njësi</th></tr></thead><tbody>'+contractItems.map(x=>'<tr><td>'+esc(x.item_code)+'</td><td>'+esc(x.position_no||"—")+'</td><td>'+esc(x.description)+'</td><td>'+esc(x.specification||"—")+'</td><td>'+esc(x.unit)+'</td><td>'+Number(x.estimated_quantity||0).toLocaleString("sq-AL")+'</td><td>'+eur(x.unit_price)+'</td></tr>').join("")+'</tbody></table></div></section>';
  let importRows=null,importFilename="";
  const renderContractImportRows=()=>{
   const root=$("evoImportRows"),save=$("evoImportSave"),status=$("evoImportStatus");
   if(!root)return false;
   root.innerHTML=importRows?.length?'<div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Kodi</th><th>Përshkrimi</th><th>Njësia</th><th>Sasia</th><th>Çmimi / njësi (€)</th></tr></thead><tbody>'+importRows.map((row,index)=>'<tr><td><input data-contract-field="item_code" data-index="'+index+'" value="'+esc(row.item_code||"")+'" maxlength="80"></td><td><input data-contract-field="description" data-index="'+index+'" value="'+esc(row.description||"")+'" maxlength="1000"></td><td><input data-contract-field="unit" data-index="'+index+'" value="'+esc(row.unit||"")+'" maxlength="40"></td><td><input data-contract-field="estimated_quantity" data-index="'+index+'" type="number" min="0" step="0.001" value="'+(row.estimated_quantity??"")+'"></td><td><input data-contract-field="unit_price" data-index="'+index+'" type="number" min="0" step="0.0001" value="'+(row.unit_price??"")+'"></td></tr>').join("")+'</tbody></table></div>':'';
   const validate=()=>{
    if(!importRows?.length){save.disabled=true;return false}
    const keys=new Set();let valid=true;
    for(const input of root.querySelectorAll("[data-contract-field]")){
     const index=Number(input.dataset.index),field=input.dataset.contractField,value=input.value.trim();
     if(field==="estimated_quantity"||field==="unit_price"){const n=value===""?(field==="estimated_quantity"?null:NaN):Number(value);importRows[index][field]=n;if(field==="unit_price"&&(!Number.isFinite(n)||n<0))valid=false;if(field==="estimated_quantity"&&n!==null&&(!Number.isFinite(n)||n<0))valid=false}
     else importRows[index][field]=value;
    }
    for(const row of importRows){
     if(!row.item_code||!row.description||!row.unit||!Number.isFinite(row.unit_price)||row.unit_price<0)valid=false;
     const key=String(row.item_code||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL")+"|"+String(row.unit||"").toLowerCase();
     if(keys.has(key))valid=false;keys.add(key);
    }
    save.disabled=!valid;
    status.textContent=valid?"Rreshtat janë të vlefshëm. Kontrollo përshkrimet dhe çmimet para ruajtjes.":"Ka fusha të paplotësuara, çmime jo valide ose kode të përsëritura. Korrigjo rreshtat para ruajtjes.";
    return valid;
   };
   root.querySelectorAll("[data-contract-field]").forEach(input=>input.addEventListener("input",validate));
   return validate();
  };
  $("evoImportPreview").onclick=async()=>{const file=$("evoImportFile").files?.[0],status=$("evoImportStatus"),save=$("evoImportSave");save.disabled=true;importRows=null;if(!file){status.textContent="Zgjidh Excel-in.";return}if(!/\.xlsx?$/i.test(file.name)||file.size>12*1024*1024){status.textContent="Lejohet .xlsx ose .xls deri në 12 MB.";return}try{
   status.textContent="Duke analizuar kontratën me EVO AI…";
   const aiDocument=await evoReadDocumentWithAI(file,"contract_catalog");
   if(aiDocument?.rows?.length){
    const parseNumber=value=>{let x=String(value??"").replace(/[^0-9,.-]/g,"");if(x.includes(",")&&x.includes("."))x=x.replace(/\./g,"").replace(",",".");else x=x.replace(",",".");const n=x?Number(x):null;return Number.isFinite(n)?n:null};
    importRows=aiDocument.rows.map(row=>({item_code:row.position_code||row.external_order_no,position_no:row.position_code||null,description:row.description,specification:row.note||null,unit:row.unit,estimated_quantity:parseNumber(row.quantity),unit_price:parseNumber(row.unit_price),sheet:"EVO AI"}));
   }else{
    const XLSX=await installImportScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js","XLSX");
    const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});
    importRows=evoReadContractExcel(wb,XLSX);
   }
   importFilename=file.name;const valid=renderContractImportRows();status.textContent="U lexuan "+importRows.length+" pozicione. "+(valid?"Kontrollo të dhënat para ruajtjes.":"Plotëso fushat e paqarta dhe korrigjo kodet e përsëritura.");
  }catch(e){status.textContent="Gabim në dokument: "+(e.message||e)}};
  $("evoImportSave").onclick=async()=>{const client=$("evoImportClient").value.trim(),code=$("evoImportCode").value.trim(),title=$("evoImportTitle").value.trim(),btn=$("evoImportSave");if(!importRows?.length||!client||!code||!title||!renderContractImportRows()){alert("Plotëso të gjitha fushat dhe korrigjo rreshtat e kontratës.");return}if(!confirm("Ruhet kontratë e re me "+importRows.length+" pozicione. Kontrata aktuale nuk ndryshohet. Vazhdo?"))return;btn.disabled=true;let id=null;try{const {data,error}=await db.from("evo_contracts").insert({contract_code:code,title,client_name:client,category:"Punët ndërtimore dhe profesionale",source_file:importFilename,currency:"EUR",vat_included:true,status:"active"}).select("id").single();if(error)throw error;id=data.id;const rows=importRows.map(({sheet,...x})=>({...x,contract_id:id}));for(let i=0;i<rows.length;i+=100){const result=await db.from("evo_contract_items").insert(rows.slice(i,i+100));if(result.error)throw result.error}const [catalogResult,positionsResult,itemsResult]=await Promise.all([db.from("lot4_ferizaj_catalog").select("id,code,unit"),db.from("work_positions").select("id,source_catalog_id,unit,is_active").eq("is_active",true),db.from("evo_contract_items").select("id,item_code,unit").eq("contract_id",id)]);if(catalogResult.error||positionsResult.error||itemsResult.error)throw (catalogResult.error||positionsResult.error||itemsResult.error);const catalogByCode=new Map(catalogResult.data.map(x=>[evoContractNorm(x.code),x]));const importedByCode=new Map(itemsResult.data.map(x=>[evoContractNorm(x.item_code),x]));const mappings=[];const missing=[];for(const pos of positionsResult.data){const cat=catalogResult.data.find(x=>x.id===pos.source_catalog_id);const ci=cat?importedByCode.get(evoContractNorm(cat.code)):null;if(!cat||!ci||evoContractNorm(ci.unit)!==evoContractNorm(pos.unit||cat.unit)){missing.push(cat?.code||pos.id);continue}mappings.push({catalog_item_id:cat.id,contract_id:id,contract_item_id:ci.id})}if(missing.length)throw Error("Kontrata u lexua, por nuk mund të aktivizohet: "+missing.length+" pozicione aktive nuk përputhen saktësisht me kodin dhe njësinë. Mungesat: "+missing.slice(0,12).join(", "));for(let i=0;i<mappings.length;i+=100){const result=await db.from("evo_catalog_contract_mappings").insert(mappings.slice(i,i+100));if(result.error)throw result.error}alert("Kontrata u importua dhe "+mappings.length+" pozicione aktive u lidhën automatikisht me katalogun EVO. Tani mund ta zgjedhësh te Kontrata qendrore dhe ta aktivizosh.");await renderFinanceManagement()}catch(e){if(id){await db.from("evo_catalog_contract_mappings").delete().eq("contract_id",id);await db.from("evo_contract_items").delete().eq("contract_id",id);await db.from("evo_contracts").delete().eq("id",id)}alert("Importimi dështoi: "+(e.message||e))}finally{btn.disabled=false}};  $("evoApplyDefaultContract").onclick=async()=>{
   const btn=$("evoApplyDefaultContract"),nextId=$("evoDefaultContract").value,note=$("evoContractChangeNote").value.trim();
   if(!nextId||nextId===defaultContractId){alert("Zgjidh një kontratë tjetër aktive.");return}
   if(!confirm("Kontrata e re do të caktohet për të gjitha projektet aktive. Raportet historike dhe projektet e mbyllura nuk ndryshohen. Vazhdo?"))return;
   btn.disabled=true;
   try{const {data,error}=await db.rpc("evo_set_default_contract",{p_contract_id:nextId,p_note:note||null});if(error)throw error;alert("Kontrata u ndryshua. Projekte të përditësuara: "+Number(data?.projects_updated||0));await renderFinanceManagement()}
   catch(e){alert("Kontrata nuk u ndryshua: "+(e.message||e))}
   finally{btn.disabled=false}
  };
 }else if(financeSection==="payments"){
  const projectFinanceMap=new Map(finance.map(x=>[x.project_id,x]));
  const projectPaymentRows=cache.projects.map(p=>{
   const pf=projectFinanceMap.get(p.id),rows=payments.filter(x=>x.project_finance_id===pf?.id);
   const paid=rows.reduce((sum,x)=>sum+Number(x.amount||0),0);
   const net=Number(pf?.net_amount||0),gross=Number(pf?.contract_gross||0),balance=net-paid,termsReady=gross>0&&net>0;
   const netDisplay=termsReady?eur(net):'<span class="muted">Në pritje të vlerës së konfirmuar</span>';
   const balanceDisplay=termsReady?eur(balance):'<span class="muted">Nuk llogaritet</span>';
   const termsStatus=termsReady?'<span class="pill green">Vlerat e regjistruara</span>':'<span class="pill amber">Në pritje të vlerave</span>';
   return '<tr><td>'+esc(p.name)+'</td><td>'+rows.length+'</td><td>'+eur(paid)+'</td><td>'+netDisplay+'</td><td>'+balanceDisplay+'</td><td>'+termsStatus+'</td></tr>';
  }).join("");
  const initialFinanceProject=cache.projects[0]?.id||"",initialFinance=projectFinanceMap.get(initialFinanceProject);
  const financeField=(name,label,value,required=false)=>'<div class="field"><label>'+label+'</label><input name="'+name+'" type="number" min="0" step="0.01" inputmode="decimal" value="'+esc(value==null?"":String(value))+'" '+(required?"required":"")+'></div>';
  root.innerHTML=financeWarning+'<div class="grid">'+stat("Pagesa të pranuara",eur(paidTotal),"Të gjitha projektet")+stat("Regjistrime pagesash",String(payments.length),"Historiku i pagesave")+stat("Llogari financiare",String(finance.length),"Regjistra të krijuar për projekte")+stat("Kushte financiare të plotësuara",String(finance.filter(x=>Number(x.contract_gross)>0&&Number(x.net_amount)>0).length)+"/"+cache.projects.length,"Vlerat bruto dhe neto të konfirmuara")+'</div>'+
   '<section class="card"><h3>Regjistro vlerat financiare të projektit</h3><form id="projectFinanceTermsForm" class="formgrid"><div class="field full"><label>Projekti</label><select name="project_id" id="projectFinanceTermsProject" required>'+cache.projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===initialFinanceProject?"selected":"")+'>'+esc(p.name)+'</option>').join("")+'</select></div>'+financeField("contract_gross","Vlera bruto e kontratës (€)",Number(initialFinance?.contract_gross||0)>0?initialFinance.contract_gross:null,true)+financeField("deduction_1_18","Zbritja 1.18 – shuma (€)",Number(initialFinance?.deduction_1_18||0)>0?initialFinance.deduction_1_18:null)+financeField("agreement_20","Marrëveshja 20% – shuma (€)",Number(initialFinance?.agreement_20||0)>0?initialFinance.agreement_20:null)+financeField("net_amount","Vlera neto kontraktuale (€)",Number(initialFinance?.net_amount||0)>0?initialFinance.net_amount:null,true)+'<div class="field full"><label>Shënime / referencë marrëveshjeje</label><input name="notes" maxlength="2000" value="'+esc(initialFinance?.notes||"")+'"></div><button class="primary">Ruaj vlerat financiare</button></form><p class="small muted">Llogaria financiare krijohet automatikisht si strukturë bosh. Vlerat 0 nuk nënkuptojnë kontratë të konfirmuar. Plotëso vetëm shumat bruto/neto të miratuara për atë projekt; kontrata kryesore ruhet veçmas dhe nuk kopjohet në çdo projekt. EVO nuk supozon formulën e zbritjeve. Pa vlerë neto të regjistruar, mbetja e pagesave nuk llogaritet.</p></section>'+
   '<section class="card"><h3>Regjistro pagesë të projektit</h3><form id="projectPaymentForm" class="formgrid"><div class="field"><label>Projekti</label><select name="project_id" required><option value="">Zgjidh projektin</option>'+cache.projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div class="field"><label>Data e pagesës</label><input name="paid_on" type="date" value="'+today+'" required></div><div class="field"><label>Shuma (€)</label><input name="amount" type="number" min="0.01" step="0.01" required></div><div class="field"><label>Referenca</label><input name="reference" maxlength="160" placeholder="Nr. transaksionit / faturës"></div><div class="field full"><label>Shënime</label><input name="notes" maxlength="1000"></div><button class="primary">Ruaj pagesën</button></form><p class="small muted">Çdo pagesë ruhet si regjistrim më vete. Pagesat e pjesshme lejohen; historiku nuk mbishkruhet.</p></section>'+
   '<section class="card"><h3>Gjendja e pagesave sipas projekteve</h3><div class="tablewrap"><table><thead><tr><th>Projekti</th><th>Pagesa</th><th>Shuma e pranuar</th><th>Netto kontraktuale</th><th>Mbetja / teprica</th><th>Kushtet financiare</th></tr></thead><tbody>'+projectPaymentRows+'</tbody></table></div></section>'+
   '<section class="card"><h3>Historiku i pagesave</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Projekti</th><th>Shuma</th><th>Referenca</th><th>Shënime</th></tr></thead><tbody>'+payments.map(x=>{const pf=finance.find(y=>y.id===x.project_finance_id),p=cache.projects.find(y=>y.id===pf?.project_id);return '<tr><td>'+esc(x.paid_on||"—")+'</td><td>'+esc(p?.name||"Projekt i arkivuar")+'</td><td>'+eur(x.amount)+'</td><td>'+esc(x.reference||"—")+'</td><td>'+esc(x.notes||"—")+'</td></tr>'}).join("")+'</tbody></table></div>'+(payments.length?"":'<p class="muted">Nuk ka ende pagesa të regjistruara.</p>')+'</section>';
  const termsForm=$("projectFinanceTermsForm"),termsProject=$("projectFinanceTermsProject");
  const populateTerms=()=>{const pf=projectFinanceMap.get(termsProject.value);for(const key of ["contract_gross","deduction_1_18","agreement_20","net_amount","notes"]){const field=termsForm.elements.namedItem(key);if(field)field.value=pf?.[key]==null||(["contract_gross","deduction_1_18","agreement_20","net_amount"].includes(key)&&Number(pf[key])===0)?"":String(pf[key])}};
  termsProject.addEventListener("change",populateTerms);
  termsForm.onsubmit=async ev=>{
   ev.preventDefault();const form=ev.currentTarget,btn=ev.submitter||form.querySelector("button");if(btn)btn.disabled=true;
   try{
    const fd=new FormData(form),projectId=String(fd.get("project_id")||"");
    if(!cache.projects.some(p=>p.id===projectId))throw Error("Zgjidh një projekt ekzistues.");
    const money=(key,label,required=false)=>{const raw=String(fd.get(key)||"").trim();if(!raw){if(required)throw Error("Plotëso "+label+".");return null;}const n=Number(raw);if(!Number.isFinite(n)||n<0||Math.round(n*100)!==n*100)throw Error(label+" duhet të jetë vlerë pozitive me maksimum dy shifra dhjetore.");return n;};
    const gross=money("contract_gross","vlerën bruto",true),deduction=money("deduction_1_18","zbritjen 1.18"),agreement=money("agreement_20","marrëveshjen 20%"),net=money("net_amount","vlerën neto",true);
    if(gross<=0||net<=0)throw Error("Vlera bruto dhe vlera neto duhet të jenë më të mëdha se zero.");
    const {data,error}=await db.from("evo_project_finance").update({contract_gross:gross,deduction_1_18:deduction,agreement_20:agreement,net_amount:net,notes:String(fd.get("notes")||"").trim()||null,updated_at:new Date().toISOString()}).eq("project_id",projectId).select("id").maybeSingle();
    if(error)throw error;if(!data)throw Error("Llogaria financiare e projektit mungon. Rifresko EVO-n dhe kontrollo krijimin automatik të financës.");
    alert("Vlerat financiare të projektit u ruajtën.");await renderFinanceManagement();
   }catch(error){alert("Vlerat financiare nuk u ruajtën: "+(error.message||error));if(btn)btn.disabled=false}
  };
  $("projectPaymentForm").onsubmit=async ev=>{
   ev.preventDefault();const form=ev.currentTarget,btn=ev.submitter||form.querySelector("button[type=submit],button:not([type])");if(btn)btn.disabled=true;
   try{
    const fd=new FormData(form),projectId=String(fd.get("project_id")||""),amount=Number(fd.get("amount")),paidOn=String(fd.get("paid_on")||"");
    if(!cache.projects.some(p=>p.id===projectId))throw Error("Zgjidh një projekt ekzistues.");
    if(!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100)throw Error("Shuma duhet të jetë pozitive dhe me maksimum dy shifra dhjetore.");
    const dateParts=paidOn.split("-").map(Number),validDate=/^\\d{4}-\\d{2}-\\d{2}$/.test(paidOn)&&dateParts.length===3&&dateParts.every(Number.isInteger)&&new Date(Date.UTC(dateParts[0],dateParts[1]-1,dateParts[2])).toISOString().slice(0,10)===paidOn;
    if(!validDate)throw Error("Data e pagesës nuk është e vlefshme.");
    const pf=projectFinanceMap.get(projectId);if(!pf?.id)throw Error("Llogaria financiare e projektit nuk u gjet. Rifresko EVO-n dhe provo përsëri.");
    const {error}=await db.from("evo_project_payments").insert({project_finance_id:pf.id,amount,paid_on:paidOn,reference:String(fd.get("reference")||"").trim()||null,notes:String(fd.get("notes")||"").trim()||null,created_by:session.user.id});
    if(error)throw error;
    alert("Pagesa u regjistrua me sukses.");await renderFinanceManagement();
   }catch(error){alert("Pagesa nuk u ruajt: "+(error.message||error));if(btn)btn.disabled=false}
  };
 }else if(financeSection==="expenses"){
  const monthExpenses=expenses.filter(x=>String(x.expense_date||"").startsWith(month)),sum=monthExpenses.reduce((s,x)=>s+Number(x.amount),0);
  root.innerHTML=financeWarning+'<div class="grid">'+stat("Shpenzime këtë muaj",eur(sum),"Vetëm regjistrimet e muajit")+stat("Regjistrime",String(monthExpenses.length),"Këtë muaj")+stat("Shpenzime gjithsej",eur(expenses.reduce((s,x)=>s+Number(x.amount),0)),"Historiku")+'</div><section class="card"><h3>Regjistro shpenzim</h3><form id="fe" class="formgrid"><div class="field"><label>Data</label><input name="expense_date" type="date" value="'+today+'" required></div><div class="field"><label>Kategoria</label><select name="category"><option value="">Pa kategori</option><option>Karburant</option><option>Material</option><option>Qira</option><option>Servis / mirëmbajtje</option><option>Transport</option><option>Tjetër</option></select></div><div class="field"><label>Përshkrimi</label><input name="description" maxlength="500" required></div><div class="field"><label>Shuma (€)</label><input name="amount" type="number" min=".01" step=".01" required></div><div class="field full"><label>Shënime</label><input name="notes" maxlength="1000"></div><button class="primary">Ruaj shpenzimin</button></form></section><section class="card"><h3>Historiku i shpenzimeve</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Kategoria</th><th>Përshkrimi</th><th>Shuma</th><th>Shënime</th></tr></thead><tbody>'+expenses.map(x=>'<tr><td>'+esc(x.expense_date)+'</td><td>'+esc(x.category||"—")+'</td><td>'+esc(x.description)+'</td><td>'+eur(x.amount)+'</td><td>'+esc(x.notes||"—")+'</td></tr>').join("")+'</tbody></table></div></section>';
  $("fe").onsubmit=async ev=>{ev.preventDefault();const btn=ev.submitter;btn.disabled=true;try{const fd=new FormData(ev.currentTarget),amount=Number(fd.get("amount")),description=String(fd.get("description")||"").trim();if(!(amount>0)||description.length<2)throw Error("Kontrollo përshkrimin dhe shumën.");const {error}=await db.from("evo_operating_expenses").insert({expense_date:String(fd.get("expense_date")),category:String(fd.get("category")||"").trim()||null,description,amount,notes:String(fd.get("notes")||"").trim()||null,created_by:session.user.id});if(error)throw error;await renderFinanceManagement()}catch(x){alert("Shpenzimi nuk u ruajt: "+x.message)}finally{btn.disabled=false}};
 }else if(financeSection==="expense_reports"){
  root.innerHTML=financeWarning+'<p class="muted">Duke ngarkuar raportet e shpenzimeve...</p>';
  try{
   const data=await interventionExpenseApi({action:"list"});
   const reports=data.reports||[],items=data.items||[],tasks=data.tasks||[],workers=data.workers||[],positions=data.positions||[];
   const taskMap=new Map(tasks.map(x=>[x.id,x])),workerMap=new Map(workers.map(x=>[x.id,x.full_name||"Punëtor"])),positionMap=new Map(positions.map(x=>[x.id,x.name]));
   const rows=reports.map(report=>{
    const task=taskMap.get(report.priority_task_id),lines=items.filter(x=>x.report_id===report.id);
    const detail=lines.map(x=>'<tr><td>'+esc(positionMap.get(x.position_id)||"Pozicion i arkivuar")+'</td><td>'+esc(String(x.quantity))+' '+esc(x.unit)+'</td><td>'+eur(x.unit_price_snapshot)+'</td><td>'+eur(x.line_total)+'</td></tr>').join("");
    const state=({pending:"Në pritje",approved:"Aprovuar",rejected:"Refuzuar",review_required:"Kërkon lidhje manuale"}[report.status]||report.status);
    const actions=["pending","review_required"].includes(report.status)?'<button type="button" data-expense-review="approved" data-report-id="'+esc(report.id)+'">Kontrollo dhe aprovo</button><button type="button" data-expense-review="rejected" data-report-id="'+esc(report.id)+'">Refuzo</button>':"";
    return '<tr><td>'+esc(new Date(report.submitted_at).toLocaleString("sq-AL"))+'</td><td>'+esc(workerMap.get(report.worker_id)||"Punëtor")+'</td><td>'+esc(task?.title||"Intervenim")+' · '+esc(task?.location||"")+'</td><td>'+esc(state)+'</td><td>'+eur(report.calculated_total)+'</td><td><details><summary>Shiko '+lines.length+' pozicione</summary><div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Sasia</th><th>Çmimi</th><th>Totali</th></tr></thead><tbody>'+detail+'</tbody></table></div></details>'+actions+(report.review_note?'<div class="small muted">'+esc(report.review_note)+'</div>':"")+'</td></tr>';
   }).join("");
   root.innerHTML=financeWarning+'<section class="card"><h3>Raportet e shpenzimeve të intervenimeve</h3><p class="small muted">Raportet krijohen vetëm kur punëtori i dërgon. Mbyllja e intervenimit pa shpenzime nuk krijon raport financiar.</p><div class="tablewrap"><table><thead><tr><th>Data</th><th>Punëtori</th><th>Intervenimi</th><th>Statusi</th><th>Totali</th><th>Detajet / Veprimet</th></tr></thead><tbody>'+ (rows||"")+'</tbody></table></div>'+(reports.length?"":'<p class="muted">Nuk ka raporte shpenzimesh të dërguara.</p>')+'</section>';
   root.querySelectorAll("[data-expense-review]").forEach(button=>button.addEventListener("click",async()=>{
    const decision=button.dataset.expenseReview;
    const note=decision==="rejected"?prompt("Arsyeja e refuzimit (opsionale):")||"":prompt(decision==="approved"?"Shënim për aprovimin (opsionale):":"Shënim:")||"";
    button.disabled=true;
    try{const result=await interventionExpenseApi({action:"review",report_id:button.dataset.reportId,decision,note});if(result.status==="review_required")alert("Raporti u ruajt për verifikim manual. Nuk u postua në financa sepse pozicionet nuk kanë lidhje unike me kontratën.");await renderFinanceManagement();}
    catch(error){button.disabled=false;alert(error.message||"Raporti nuk u verifikua.");}
   }));
  }catch(error){root.innerHTML=financeWarning+msg("Raportet nuk u ngarkuan: "+esc(error.message||error),"error")}
 }else if(financeSection==="interventions"){
  const expenseTaskIds=new Set(interventionExpenseReports.map(x=>x.priority_task_id));
  const legacyFinance=interventionFinance.filter(x=>!expenseTaskIds.has(x.priority_task_id));
  const approvedExpenseReports=interventionExpenseReports.filter(x=>x.status==="approved");
  const total=legacyFinance.reduce((s,x)=>s+Number(x.total_amount||0),0)+approvedExpenseReports.reduce((s,x)=>s+Number(x.calculated_total||0),0);
  const taskMap=new Map(cache.priorityTasks.map(x=>[x.id,x]));
  const expenseTaskMap=new Map(interventionExpenseTasks.map(x=>[x.id,x]));
  const expenseWorkerMap=new Map(interventionExpenseWorkers.map(x=>[x.id,x]));
  const expensePositionMap=new Map(interventionExpensePositions.map(x=>[x.id,x]));
  const legacyRows=legacyFinance.map(f=>{
   const task=taskMap.get(f.priority_task_id),items=interventionItems.filter(x=>x.intervention_finance_id===f.id);
   const report=interventionWorkReportByTask.get(f.priority_task_id),needsReview=!!report&&report.status!=="approved";
   const detail=items.map(x=>{const position=cache.historyPositions.find(p=>p.id===x.position_id);return '<div class="intervention-print-item">'+esc(position?.name||"Pozicion i arkivuar")+': '+esc(x.quantity)+' '+esc(x.unit)+' × '+eur(x.unit_price)+' = <b>'+eur(x.line_total)+'</b></div>'}).join("");
   const worker=cache.profiles.find(p=>p.id===f.worker_id);
   const date=f.closed_at?new Date(f.closed_at).toLocaleDateString("sq-AL"):"—";
   const client=task?.client_name||"Emri i klientit nuk është regjistruar";
   const totalCell=needsReview?'<span class="badge warning">'+(report?.status==="rejected"?"Refuzuar":"Në shqyrtim")+'</span>':eur(f.total_amount);
   return '<tr><td>'+esc(date)+'</td><td>'+esc(client)+'</td><td><b>'+esc(task?.title||"Intervenim i arkivuar")+'</b><div class="small muted">'+esc(task?.resolution_note||report?.review_note||"")+'</div></td><td>'+esc(task?.location||"—")+'</td><td>'+esc(worker?.full_name||"Punëtor")+'</td><td>'+(detail||'<span class="muted">Pa pozicione të detajuara</span>')+'</td><td class="money">'+totalCell+'</td></tr>';
  });
  const approvedExpenseRows=approvedExpenseReports.map(report=>{
   const task=expenseTaskMap.get(report.priority_task_id),worker=expenseWorkerMap.get(report.worker_id);
   const items=interventionExpenseItems.filter(x=>x.report_id===report.id);
   const detail=items.map(x=>'<div class="intervention-print-item">'+esc(expensePositionMap.get(x.position_id)?.name||"Pozicion i arkivuar")+': '+esc(x.quantity)+' '+esc(x.unit)+' × '+eur(x.unit_price_snapshot)+' = <b>'+eur(x.line_total)+'</b></div>').join("");
   const date=task?.closed_at?new Date(task.closed_at).toLocaleDateString("sq-AL"):new Date(report.submitted_at).toLocaleDateString("sq-AL");
   const client=task?.client_name||"Emri i klientit nuk është regjistruar";
   return '<tr><td>'+esc(date)+'</td><td>'+esc(client)+'</td><td><b>'+esc(task?.title||"Intervenim")+'</b><div class="small muted">'+esc(task?.resolution_note||"")+'</div></td><td>'+esc(task?.location||"—")+'</td><td>'+esc(worker?.full_name||"Punëtor")+'</td><td>'+(detail||'<span class="muted">Pa pozicione të detajuara</span>')+'</td><td class="money">'+eur(report.calculated_total)+'</td></tr>';
  });
  const printRows=[...legacyRows,...approvedExpenseRows].join("");
  root.innerHTML=financeWarning+'<div class="grid no-print">'+stat("Vlera e intervenimeve",eur(total),"Financa të ndara nga projektet")+stat("Intervenime të mbyllura",String(approvedLegacyFinance.length+approvedExpenseReports.length),"Me regjistrim financiar të aprovuar")+stat("Pozicione të llogaritura",String(interventionItems.filter(x=>approvedLegacyFinanceIds.has(x.intervention_finance_id)).length+interventionExpenseItems.filter(x=>approvedExpenseReports.some(r=>r.id===x.report_id)).length),"Sipas sasive të aprovuara")+'</div><section class="card no-print"><div class="row" style="justify-content:space-between;align-items:center"><div><h3>Financat e intervenimeve</h3><p class="small muted">Regjistër i veçantë vetëm për administratorin. Çmimet ruhen sipas regjistrimit financiar të intervenimit.</p></div><button type="button" class="primary" id="printInterventionFinance">Shtyp A4 / Ruaj PDF</button></div><div class="tablewrap"><table><thead><tr><th>Data</th><th>Klienti / shënimi</th><th>Intervenimi</th><th>Lokacioni</th><th>Punëtori</th><th>Detajet e punimeve</th><th>Totali</th></tr></thead><tbody>'+printRows+'</tbody></table></div></section><section id="interventionFinancePrint" class="intervention-print"><header><h1>EVONETWORK — FINANCAT E INTERVENIMEVE</h1><p>Regjistër i intervenimeve të mbyllura dhe vlerave financiare</p><p>Data e printimit: '+esc(new Date().toLocaleDateString("sq-AL"))+'</p></header><table><thead><tr><th>Data e intervenimit</th><th>Emri i klientit / shënimi</th><th>Intervenimi</th><th>Lokacioni</th><th>Punëtori</th><th>Pozicionet dhe çmimet</th><th>Gjithsej</th></tr></thead><tbody>'+printRows+'</tbody><tfoot><tr><th colspan="6">TOTALI I INTERVENIMEVE</th><th class="money">'+eur(total)+'</th></tr></tfoot></table><footer><span>Përgatiti: Administratori</span><span>Nënshkrimi: __________________</span></footer></section>';
  if(!document.getElementById("evoInterventionPrintStyles")){const style=document.createElement("style");style.id="evoInterventionPrintStyles";style.textContent='@media screen{.intervention-print{display:none}}@media print{@page{size:A4 landscape;margin:12mm}body *{visibility:hidden!important}#interventionFinancePrint,#interventionFinancePrint *{visibility:visible!important}#interventionFinancePrint{display:block!important;position:absolute;left:0;top:0;width:100%;color:#111;background:#fff;font:10px Arial,sans-serif}#interventionFinancePrint h1{font-size:16px;margin:0 0 5px}#interventionFinancePrint header{margin-bottom:12px}#interventionFinancePrint header p{margin:3px 0}#interventionFinancePrint table{width:100%;border-collapse:collapse;table-layout:fixed}#interventionFinancePrint th,#interventionFinancePrint td{border:1px solid #555;padding:6px 5px;vertical-align:top;overflow-wrap:anywhere}#interventionFinancePrint th{background:#eee!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left}#interventionFinancePrint .money{text-align:right;white-space:nowrap;font-weight:bold}#interventionFinancePrint .intervention-print-item{margin:0 0 3px}#interventionFinancePrint footer{display:flex;justify-content:space-between;margin-top:24px}.no-print{display:none!important}}';document.head.appendChild(style)}
  const printButton=root.querySelector("#printInterventionFinance");if(printButton)printButton.onclick=()=>window.print();
 }else if(financeSection==="payroll"){
  const payrollMonth=month+"-01",monthRows=payroll.filter(x=>x.payroll_month===payrollMonth),owed=monthRows.reduce((s,x)=>s+Number(x.total_amount),0),paid=monthRows.reduce((s,x)=>s+Number(x.paid_amount),0);
  root.innerHTML=financeWarning+'<div class="grid">'+stat("Paga për muajin",eur(owed),"Bazë + shtesa − zbritje")+stat("Të paguara",eur(paid),"Pagesat e regjistruara")+stat("Mbetur pa paguar",eur(owed-paid),"Për muajin aktual")+'</div><section class="card"><h3>Regjistro / përditëso pagën mujore</h3><form id="fw" class="formgrid"><div class="field"><label>Punëtori</label><select name="worker_id" required>'+workers+'</select></div><div class="field"><label>Muaji</label><input name="payroll_month" type="month" value="'+month+'" required></div><div class="field"><label>Paga bazë (€)</label><input name="base_amount" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Shtesa (€)</label><input name="additions" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Zbritje (€)</label><input name="deductions" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Paguar (€)</label><input name="paid_amount" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Data e pagesës</label><input name="paid_on" type="date"></div><div class="field full"><label>Shënime</label><input name="notes" maxlength="1000"></div><button class="primary">Ruaj pagën</button></form></section><section class="card"><h3>Pagat e muajit aktual</h3><div class="tablewrap"><table><thead><tr><th>Punëtori</th><th>Bazë</th><th>Shtesa</th><th>Zbritje</th><th>Gjithsej</th><th>Paguar</th><th>Mbetur</th></tr></thead><tbody>'+monthRows.map(x=>'<tr><td>'+esc(workerName(x.worker_id))+'</td><td>'+eur(x.base_amount)+'</td><td>'+eur(x.additions)+'</td><td>'+eur(x.deductions)+'</td><td>'+eur(x.total_amount)+'</td><td>'+eur(x.paid_amount)+'</td><td>'+eur(Number(x.total_amount)-Number(x.paid_amount))+'</td></tr>').join("")+'</tbody></table></div></section>';
  $("fw").onsubmit=async ev=>{ev.preventDefault();const btn=ev.submitter;btn.disabled=true;try{const fd=new FormData(ev.currentTarget),base=Number(fd.get("base_amount")),add=Number(fd.get("additions")),ded=Number(fd.get("deductions")),paidAmount=Number(fd.get("paid_amount")),total=base+add-ded;if([base,add,ded,paidAmount].some(n=>!Number.isFinite(n)||n<0))throw Error("Vlerat duhet të jenë zero ose pozitive.");if(ded>base+add)throw Error("Zbritjet nuk mund të tejkalojnë pagën bazë dhe shtesat.");if(paidAmount>total)throw Error("Pagesa nuk mund të jetë më e madhe se paga totale.");const {error}=await db.from("evo_worker_payroll").upsert({worker_id:String(fd.get("worker_id")),payroll_month:String(fd.get("payroll_month"))+"-01",base_amount:base,additions:add,deductions:ded,paid_amount:paidAmount,paid_on:String(fd.get("paid_on")||"")||null,notes:String(fd.get("notes")||"").trim()||null,created_by:session.user.id,updated_at:new Date().toISOString()},{onConflict:"worker_id,payroll_month"});if(error)throw error;await renderFinanceManagement()}catch(x){alert("Paga nuk u ruajt: "+x.message)}finally{btn.disabled=false}};
 }
}
function financeSummary(){
 const todayLocal=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const approved=cache.reports.filter(r=>r.status==="approved"&&(r.report_date||"").startsWith(selectedFinanceMonth)&&r.report_date<=todayLocal);
 const ids=new Set(approved.map(r=>r.id));
 const daily=new Map();
 let total=0,unpriced=0,invalid=0;
 for(const report of approved){if(report.report_date)daily.set(report.report_date,{amount:0,items:0,unpriced:0});}
 for(const item of cache.items.filter(i=>ids.has(i.report_id))){
  const report=approved.find(r=>r.id===item.report_id);
  const price=item.unit_price==null?null:Number(item.unit_price);
  const quantity=Number(item.quantity);
  if(price===null||!Number.isFinite(price)){unpriced++;if(report?.report_date&&daily.has(report.report_date))daily.get(report.report_date).unpriced++;continue}
  if(!Number.isFinite(quantity)){invalid++;continue}
  const amount=quantity*price;
  total+=amount;
  if(report?.report_date&&daily.has(report.report_date)){const row=daily.get(report.report_date);row.amount+=amount;row.items++;}
 }
 const euro=n=>Number(n||0).toLocaleString("sq-AL",{style:"currency",currency:"EUR"});
 const dates=[...daily.keys()].sort();
 const dailyRows=dates.map(date=>{
  const row=daily.get(date);
  return '<tr><td>'+date+'</td><td>'+row.items+'</td><td>'+euro(row.amount)+'</td><td>'+row.unpriced+'</td></tr>';
 }).join("");
 return '<div class="card"><div class="row" style="justify-content:space-between"><div><h3>Vlera e punimeve të aprovuara</h3><p class="small muted">Përmbledhje e realizimeve sipas raporteve të aprovuara. Kjo nuk është llogaritje e financave të kontratës së projektit.</p></div><div class="field" style="min-width:170px"><label>Muaji i raportit</label><input type="month" value="'+selectedFinanceMonth+'" onchange="setFinanceMonth(this.value)"></div></div>'+
 '<div class="grid">'+stat("Vlera e punimeve",euro(total),"Vetëm raportet e aprovuara")+
 stat("Raporte të aprovuara",String(approved.length),"Për muajin e zgjedhur")+
 stat("Pozicione pa çmim",String(unpriced),"Nuk përfshihen në vlerë")+
 stat("Sasi të pavlefshme",String(invalid),"Duhet kontrolluar në raport")+'</div>'+
 (unpriced?'<div class="notice">Kujdes: '+unpriced+' pozicione të aprovuara nuk kanë çmim historik dhe nuk janë përfshirë në vlerën e punimeve.</div>':"")+
 (invalid?'<div class="notice error">Kujdes: '+invalid+' pozicione kanë sasi të pavlefshme dhe kërkojnë kontroll.</div>':"")+
 '<h3>Detajet ditore</h3><div class="tablewrap">'+(dates.length?'<table><thead><tr><th>Data</th><th>Pozicione me çmim</th><th>Vlera e punimeve</th><th>Pa çmim</th></tr></thead><tbody>'+dailyRows+'</tbody></table>':empty("Nuk ka raporte të miratuara për këtë muaj."))+'</div>'+
 '<div class="small muted" style="margin-top:12px">TVSH-ja, zbritja 1.18%, zbritja 20%, pagesat e pranuara, bilanci i kontratës, shpenzimet operative dhe pagat nuk llogariten këtu. Ato do të paraqiten në modulet e tyre të ndara, sipas të dhënave reale të secilit projekt.</div></div>';
}

let dashboardOpenDetail=null;
function toggleDashboardDetail(key){dashboardOpenDetail=dashboardOpenDetail===key?null:key;render()}
function dashboardDetailHtml(){
 if(!admin()||!dashboardOpenDetail)return "";
 const key=dashboardOpenDetail;
 const headings={projects:"Projektet aktive",positions:"Pozicionet në katalog",reports:"Raportet në pritje"};
 let body="";
 if(key==="projects"){
  const active=cache.projects.filter(p=>p.status==="active").sort((x,y)=>String(x.name||"").localeCompare(String(y.name||""),"sq"));
  body=active.length?'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px">'+active.map(p=>'<article class="card" style="margin:0"><div class="row" style="justify-content:space-between"><b>'+esc(p.name||"Projekt pa emër")+'</b>'+pill(p.status||"active")+'</div><p class="small muted" style="margin:8px 0">'+esc(p.client_name||"Pa klient të caktuar")+'</p><div class="small">Lokacioni: <b>'+esc(p.location||"—")+'</b></div>'+(p.description?'<p class="small muted">'+esc(p.description)+'</p>':"")+'</article>').join("")+'</div>':empty("Nuk ka projekte aktive.");
 }else if(key==="positions"){
  const active=cache.positions.filter(p=>p.is_active!==false).sort((x,y)=>String(x.name||"").localeCompare(String(y.name||""),"sq"));
  body=active.length?'<div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Çmimi</th></tr></thead><tbody>'+active.map(p=>'<tr><td>'+esc(p.code||"—")+'</td><td><b>'+esc(p.name||"—")+'</b></td><td>'+esc(p.category||"—")+'</td><td>'+esc(p.unit||"—")+'</td><td>'+(priceFor(p.id)==null?"—":priceFor(p.id).toFixed(2)+" €")+'</td></tr>').join("")+'</tbody></table></div>':empty("Nuk ka pozicione aktive në katalog.");
 }else if(key==="reports"){
  const pending=cache.reports.filter(r=>r.status==="pending").sort((x,y)=>String(y.report_date||"").localeCompare(String(x.report_date||"")));
  body=reportTable(pending);
 }
 return '<section class="card dashboard-detail"><div class="dashboard-detail-head"><h3>'+headings[key]+'</h3><button type="button" onclick="toggleDashboardDetail(this.dataset.detail)" data-detail="'+key+'" aria-label="Mbyll detajet">Mbyll ✕</button></div>'+body+'</section>';
}
let dashboardRefreshTimer=null;

async function gponApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const r=await fetch("/api/gpon/reports",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 if(payload.action==="export"&&r.ok)return r.blob();
 let x={};try{x=await r.json()}catch(_){}
 if(!r.ok)throw new Error(x.error||"Veprimi GPON dështoi.");
 return x;
}
async function renderGponPage(){
 const v=$("view");v.innerHTML=shell("Rahovica – Zgjerimi GPON","Raporte të veçanta nga terreni · Aprovim administrativ · Kolaudim final",'<button type="button" id="gponManualRefresh">↻ Rifresko</button>');
 const gponManualRefresh=$("gponManualRefresh");
 if(gponManualRefresh)gponManualRefresh.onclick=async()=>{gponManualRefresh.disabled=true;gponManualRefresh.textContent="Duke rifreskuar…";try{await renderGponPage();}finally{const current=$("gponManualRefresh");if(current){current.disabled=false;current.textContent="↻ Rifresko";}}};
 try{
  const data=await gponApi({action:"list"}),reports=data.reports||[],positions=data.positions||[];
  // GPON approved price snapshots remain immutable; never fall back to legacy project prices.
  const gponPriceMap=new Map();
  const gponItemPrice=item=>{
   const saved=item.approved_unit_price??item.unit_price;
   if(saved!==null&&saved!==undefined&&saved!=="")return Number(saved);
   const sameUnit=p=>normalizeGponUnit(item.unit)===normalizeGponUnit(p.unit);
   let position=positions.find(p=>p.id===item.position_id&&sameUnit(p));
   // Historical GPON rows may have no position_id. Resolve only a unique exact
   // name + unit match; never guess from partial names or a different unit.
   if(!position){
    const normName=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("sq-AL").replace(/\s+/g," ");
    const matches=positions.filter(p=>sameUnit(p)&&normName(p.name)===normName(item.position_name));
    if(matches.length===1)position=matches[0];
   }
   return position&&gponPriceMap.has(position.id)?gponPriceMap.get(position.id):null;
  };
  const statuses={submitted:"Në pritje",approved:"Aprovuar",returned:"Kthyer për korrigjim"};
  const quantitySummary=new Map();
   const normalizeGponProduct=(item)=>{
    const identity=[item.position_code,item.position_name].filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
    const raw=[identity,item.category||""].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
    const fiber=(identity.match(/\b(\d{1,3})\s*(?:fije|f|fib(?:er|re))\b/)||identity.match(/\b(?:xhunt|flet|flat|adss)\s*(\d{1,3})\b/)||[])[1];
    if(/spl[ae]is|spaj(?:sim|sime)|splice|splicing/.test(identity))return "Splaisime";
    if(/\bhallka\b|\bunaza metalike\b/.test(identity))return "HALLKA – UNAZË METALIKE PKV-22 130–150MM";
    if(/\badss\b/.test(identity)&&/ankor|mbajt|fundore/.test(identity))return "PAJISJE ANKORUESE ADSS";
    if(/pajisje ankoruese per flet|\bkapse\s*flat\b/.test(identity))return "PAJISJE ANKORUESE PËR FLET";
    if(/\bfundore\b/.test(identity))return "PAJISJE ANKORUESE – LLOJI PËR VERIFIKIM";
    if(/\b(?:xhunt|xhunte)\b/.test(identity))return fiber?("XHUNT "+fiber+"F"):"XHUNT";
    if(/\bfdb\b|\bf\s*\.?d\s*\.?b\b|\bftb\s*1x8\b|1x8.{0,30}sc\s*\/\s*upc|kuti\s+shperndares.{0,80}spliter\s+te\s+integruar|16\s*fije.*(?:kuti|shperndar|distribut)|(?:kuti|shperndar|distribut).*16\s*fije/.test(identity+" "+raw))return "FDB";
    if(/\bsplitter\b|\bspliter\b/.test(identity))return "SPLITER";
    if(/gjetja.*pastrimi.*puset|pastrimi.*puset/.test(identity))return "PASTRIMI I PUSETEVE";
    // Legacy generic 12F optical-cable labels in GPON reports are FLET 12F, not an unspecified cable type. Apply this rule to every report before aggregation.
    if(/\bkabllo(?:\s+optike)?\s+12\s*(?:f|fije|fib(?:er|re))\b/.test(identity))return "Flet 12F";
    if(/\bkabllo optike 12f\b/.test(identity))return "Flet 12F";
    if(/\b(?:flet|flat)\b/.test(identity))return fiber&&["2","4","8","12"].includes(fiber)?("Flet "+fiber+"F"):"Flet (kapaciteti për verifikim)";
    if(/\bkabllo optike 72f\b/.test(identity))return "ADSS 72F";
    if(/\badss\b/.test(identity)||(/kabllot optike ajrore adss/.test(raw)&&fiber))return fiber==="18"?"ADSS (kapaciteti për verifikim)":fiber?("ADSS "+fiber+"F"):"ADSS (lloji për verifikim)";
    if(/\bkaset(?:e|a)?\b/.test(identity))return "Kasetë";
    return String(item.position_name||item.position_code||"Pozicion pa emër").trim().replace(/\s+/g," ");
   };
   const normalizeGponUnit=(unit)=>{
    const value=String(unit||"").trim().toLocaleLowerCase("sq-AL");
    if(["cop","copë","cope","copë.","cop."].includes(value))return "copë";
    if(["m","metër","meter","metra"].includes(value))return "m";
    if(["fije","fijë"].includes(value))return "fije";
    return String(unit||"").trim();
   };
   for(const report of reports){
    // Only approved worker reports feed the official project quantities and financial total.
    if(report.status!=="approved")continue;
    for(const item of report.evo_gpon_report_items||[]){
     const rawProductLabel=[item.position_code,item.position_name,item.category].filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
     if(/statusi i segmentit|segment status|segment infrastructure status/.test(rawProductLabel))continue;
     const sourceLabel=[item.position_code,item.position_name,item.category].filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
     if(/splitter|spliter/.test(sourceLabel)&&/test|testim|testu/.test(sourceLabel))continue;
     const name=normalizeGponProduct(item),unit=normalizeGponUnit(item.unit),rawCategory=String(item.category||"").trim(),identityLabel=[name,rawCategory,sourceLabel].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
     const category=/^ADSS /.test(name)&&(/verifikim/i.test(name)||unit!=="m")?"Për verifikim":/^Flet /.test(name)||/^ADSS /.test(name)?"Kabllo":name==="FDB"||/(^| )(XHUNT|GJUNT|JUNT)/.test(identityLabel)?"FDB dhe gjuntat":/splais|splaisim|spajs|splice|otdr|matje.*fije|fije.*matje/.test(identityLabel)?"Splaisime dhe matje OTDR":/testim.*gyp|test.*gyp|pastrim.*puset|puset.*pastrim/.test(identityLabel)?"Testimi i gypit dhe pastrimi i pusetës":name==="PAJISJE ANKORUESE ADSS"?"Pajisje ankoruese ADSS":name==="PAJISJE ANKORUESE PËR FLET"?"Pajisje ankoruese për FLET":rawCategory;
     const productKey=name.toLocaleLowerCase("sq-AL").replace(/\s+/g," ").trim();
     const key=[productKey,unit.toLocaleLowerCase("sq-AL")].join("|");
     const line=quantitySummary.get(key)||{name,category,unit,reported:0,approved:0,value:0,missingPrice:false,reports:new Set()};
     line.reported+=Number(item.quantity)||0;
     const approved=Number(item.approved_quantity??0)||0,price=gponItemPrice(item);
     line.approved+=approved;
     if(approved>0){if(price==null||price==="")line.missingPrice=true;else line.value+=approved*price;}
     line.reports.add(report.id);
     quantitySummary.set(key,line);
    }
   }
   const summaryRows=[...quantitySummary.values()].sort((x,y)=>(x.category||"").localeCompare(y.category||"","sq")||x.name.localeCompare(y.name,"sq"));
   const fmtQty=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  let html='<div class="grid"><div class="card"><div class="stat">'+reports.length+'</div><div class="statlabel">Raporte të dorëzuara</div></div><div class="card"><div class="stat">'+reports.filter(x=>x.status==="submitted").length+'</div><div class="statlabel">Në pritje të aprovimit</div></div><div class="card"><div class="stat">'+reports.filter(x=>x.status==="approved").length+'</div><div class="statlabel">Të aprovuara</div></div><div class="card"><div class="stat">'+(data.finalization?"Përfunduar":"Në vazhdim")+'</div><div class="statlabel">Kolaudimi final</div></div></div>';
  if(admin()){
   const pendingClassification=[];
   for(const report of reports){
    if(!["submitted","returned"].includes(report.status))continue;
    for(const item of report.evo_gpon_report_items||[]){
     const raw=String(item.position_name||"").trim();
     if(/^(flet|flat)$/i.test(raw)||/^flet\\s*\\(lloji për verifikim\\)$/i.test(raw)||/^kabllo\\s+flat\\s*[–-]\\s*tipi i fijeve i paspecifikuar$/i.test(raw)){
      pendingClassification.push({report,item});
     }
    }
   }
   if(pendingClassification.length){
    html+='<div class="card" id="gponVerifyQueue"><h3>Verifikimi dhe korrigjimi i pozicioneve</h3><p class="muted">Pozicionet e paspecifikuara qëndrojnë këtu derisa t’u caktohet lloji i saktë. Zgjidh pozicionin dhe shtyp “Në rregull”. Vetëm pas konfirmimit kalojnë në rubrikën përkatëse.</p>';
    for(const entry of pendingClassification){
     const it=entry.item,report=entry.report;
     const options=positions.filter(p=>/^(flet|flat|kabllo)$/i.test(String(p.category||""))||/\b(flet|flat)\b/i.test(String(p.name||"")));
     html+='<div class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between"><b>'+esc(it.position_name)+'</b><span class="pill amber">Në verifikim</span></div><p class="muted small">'+esc(report.report_date)+' · '+esc(report.submitter_name)+' · '+esc(report.location||"Pa lokacion")+' · Sasia: <b>'+fmtQty(it.quantity)+' '+esc(it.unit)+'</b></p><div class="formgrid"><div class="field"><label>Korrigjo emërtimin</label><select data-gpon-classify-select="'+it.id+'"><option value="">Zgjedh llojin e saktë</option>'+options.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ('+esc(p.unit)+')</option>').join("")+'</select></div><div class="field"><label>Veprimi</label><button type="button" class="primary" data-gpon-classify="'+it.id+'">Në rregull – konfirmo</button></div></div></div>';
    }
    html+='</div>';
   }else{
    html+='<div class="card"><h3>Verifikimi dhe korrigjimi</h3><p class="muted">Nuk ka pozicione të paspecifikuara në pritje të verifikimit.</p></div>';
   }
   const approvedPositionCount=summaryRows.filter(x=>x.approved>0).length;
   html+='<div class="card gpon-position-summary"><h3>Përmbledhja e projektit – vetëm sasitë e miratuara</h3><p class="muted">Në këtë përmbledhje hyjnë vetëm raportet që administratori i ka aprovuar. Raportet e papërpunuara të punëtorëve nuk përfshihen në sasitë ose vlerën e projektit.</p><div class="grid gpon-summary-stats"><div class="card"><div class="stat">'+summaryRows.length+'</div><div class="statlabel">Pozicione të evidentuara</div></div><div class="card"><div class="stat">'+approvedPositionCount+'</div><div class="statlabel">Pozicione me sasi të aprovuar</div></div></div>';
   if(summaryRows.length){
    const cableRows=summaryRows.filter(x=>x.category==="Kabllo");
    const verifyRows=summaryRows.filter(x=>x.category==="Për verifikim");
    const categoryOrder=["FDB dhe gjuntat","Splaisime dhe matje OTDR","Testimi i gypit dhe pastrimi i pusetës","Pajisje ankoruese ADSS","Pajisje ankoruese për FLET"];
    const renderSummaryTable=(rows)=>{
     if(!rows.length)return "";
     let out='<div class="tablewrap gpon-summary-table"><table class="gpon-summary-grid"><thead><tr><th>Përshkrimi i pozicionit</th><th>Njësia</th><th>Sasia totale e raportuar</th><th>Sasia e aprovuar</th><th>Vlera e aprovuar (€)</th><th>Raporte</th></tr></thead><tbody>';
     for(const x of rows)out+='<tr><td data-label="Pozicioni"><b>'+esc(x.name)+'</b></td><td data-label="Njësia">'+esc(x.unit)+'</td><td data-label="Sasia e raportuar">'+fmtQty(x.reported)+'</td><td data-label="Sasia e aprovuar"><b>'+fmtQty(x.approved)+'</b></td><td data-label="Vlera e aprovuar (€)">'+(x.missingPrice?'Çmimi mungon':x.value.toLocaleString('sq-AL',{minimumFractionDigits:2,maximumFractionDigits:2}))+'</td><td data-label="Raporte">'+x.reports.size+'</td></tr>';
     return out+'</tbody></table></div>';
    };
    if(cableRows.length)html+='<h3>Rubrika: Kabllot</h3><p class="muted">Të gjitha llojet e kabllove në një tabelë të vetme; secili tip dhe njësi ruhet në rreshtin e vet.</p>'+renderSummaryTable(cableRows);
    for(const categoryName of categoryOrder){
     const rows=summaryRows.filter(x=>x.category===categoryName);
     if(rows.length)html+='<h3>Rubrika: '+esc(categoryName)+'</h3>'+renderSummaryTable(rows);
    }
    const knownCategories=["Kabllo","Për verifikim",...categoryOrder];
    const otherRows=summaryRows.filter(x=>!knownCategories.includes(x.category));
    if(otherRows.length)html+='<h3>Rubrika: Pozicionet e tjera</h3>'+renderSummaryTable(otherRows);
    if(verifyRows.length)html+='<h3>Dosja: Për verifikim (jashtë totalit të projektit)</h3><p class="muted">Këto pozicione presin kontrollin tënd dhe nuk përfshihen në totalet e projektit.</p>'+renderSummaryTable(verifyRows);
   }else html+='<p class="muted">Sasitë do të shfaqen pasi të dorëzohet raporti i parë.</p>';

   const projectValue=summaryRows.reduce((sum,row)=>sum+row.value,0);
   const missingPriceRows=summaryRows.filter(row=>row.missingPrice&&row.approved>0);
   html+='<section class="card" style="margin-top:16px;border:1px solid rgba(41,199,223,.45)"><h3>Përmbledhja financiare e projektit</h3><p class="muted">Llogaritja bazohet vetëm në sasitë e aprovuara × çmimin për njësi.</p><div class="stat">'+projectValue.toLocaleString('sq-AL',{minimumFractionDigits:2,maximumFractionDigits:2})+' €</div><div class="statlabel">Vlera e pozicioneve me çmim të regjistruar</div>'+(missingPriceRows.length?'<p class="notice">Kujdes: '+missingPriceRows.length+' pozicione të aprovuara kanë çmim që mungon. Ato nuk janë llogaritur në shumën e mësipërme.</p>':'<p class="muted">Të gjitha pozicionet e aprovuara kanë çmim të regjistruar.</p>')+'</section>';
   html+='</div>';
  }
  if(!admin()){
   html+='<div class="card"><h3>Dërgo raportin e realizimit</h3><p class="muted">Raporti regjistrohet me emrin tënd dhe i dërgohet administratorit për aprovim.</p><form id="gponReportForm"><div class="formgrid"><div class="field"><label>Data e punimeve</label><input name="report_date" type="date" required value="'+new Date().toISOString().slice(0,10)+'"></div><div class="field"><label>Lokacioni / fshati</label><input name="location" placeholder="Rahovicë, Talinoc, Sazli..." required></div><div class="field"><label>Nënprojekti / lokacioni</label><select name="project_subproject_id"><option value="">Zgjidhe nënprojektin…</option>'+(data.subprojects||[]).map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("")+'</select></div><div class="field full"><label>Vërejtje</label><textarea name="description" placeholder="Shënime për punimet..."></textarea></div></div><div id="gponItemRows"></div><div class="row"><button type="button" id="gponAddItem">+ Shto pozicion</button><button type="submit" class="primary">Dërgo raportin si të dorëzuar</button></div><div id="gponFormMsg"></div></form></div>';
  }else{
   html+='<div class="card"><h3>Kontrolli i raporteve</h3><p class="muted">Mund t’i ndryshosh emërtimin, rubrikën, njësinë, sasinë e raportuar, sasinë e aprovuar dhe çmimin në çdo evidencë. Çdo ndryshim ruhet në historik. Pas kolaudimit final, ndryshimet bllokohen.</p></div>';
   html+='<section class="card" id="gponDocumentImport"><h3>Importo dokument GPON</h3><p class="muted">Ngarko Excel, PDF ose fotografi. EVO nxjerr lokacionin dhe pozicionet, pastaj ti i kontrollon para se të krijohet raporti në pritje. Asnjë sasi nuk aprovohet automatikisht.</p><div class="formgrid"><div class="field"><label>Dokumenti (deri 3 MB)</label><input id="gponDocumentFile" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,application/pdf,image/*"></div><div class="field"><label>Data e punimeve</label><input id="gponDocumentDate" type="date" value="'+new Date().toISOString().slice(0,10)+'"></div><div class="field"><label>Lokacioni / fshati</label><input id="gponDocumentLocation" placeholder="Rahovicë, Talinoc, Sazli..." required></div><div class="field"><label>Nënprojekti</label><select id="gponDocumentSubproject"><option value="">Zgjidhe nënprojektin…</option>'+(data.subprojects||[]).map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("")+'</select></div></div><div class="row"><button type="button" id="gponDocumentPreview">Lexo dokumentin</button><button type="button" class="primary" id="gponDocumentImport" disabled>Krijo raport në pritje</button></div><div id="gponDocumentStatus" class="small muted">Dokumenti nuk ruhet derisa ta kontrollosh dhe të konfirmosh importin.</div><div id="gponDocumentRows"></div></section>';
  }
  if(data.finalization&&admin())html+='<div class="card"><h3>Kolaudimi final është krijuar</h3><p class="muted">Raporte të përfshira: '+data.finalization.report_count+' · '+new Date(data.finalization.finalized_at).toLocaleString("sq-AL")+'</p><button type="button" class="primary" id="gponExport">Eksporto Excel – UB 21</button></div>';
  else if(admin())html+='<div class="card"><h3>Kolaudimi final</h3><p class="muted">Butoni aktivizohet vetëm kur të gjitha raportet janë aprovuar. Krijon një përmbledhje të vetme, pa dublikuar raportet.</p><button type="button" class="primary" id="gponFinalize" '+(!reports.length||reports.some(x=>x.status!=="approved")?"disabled":"")+'>Kryej kolaudimin final me një klikim</button><div id="gponFinalizeMsg"></div></div>';
  const approvedReports=reports.filter(r=>r.status==="approved");
  html+='<details class="card" open><summary style="cursor:pointer;font-weight:800;font-size:18px">Dosja: Raportet e projektit ('+approvedReports.length+')</summary><p class="muted">Këtu shfaqen vetëm raportet e aprovuara dhe të përfshira në projekt.</p>';
  if(!approvedReports.length)html+='<p class="muted">Ende nuk ka raporte të aprovuara për projektin.</p>';
  approvedReports.forEach(r=>{html+='<article class="card" style="margin:10px 0"><b>'+esc(r.submitter_name)+'</b><div class="muted small">'+esc(r.report_date)+' · '+esc(r.location||"Pa lokacion")+'</div><span class="pill green">Aprovuar</span><ul>'+(r.evo_gpon_report_items||[]).map(it=>'<li>'+esc(normalizeGponProduct(it))+' — '+fmtQty(it.approved_quantity??0)+' '+esc(normalizeGponUnit(it.unit))+'</li>').join("")+'</ul></article>';});
  html+='</details>';
  html+='<details class="card" open><summary style="cursor:pointer;font-weight:800;font-size:18px">Dosja: Raportet e punëtorëve – origjinale ('+reports.length+')</summary><p class="muted">Këtu ruhen të gjitha raportet e dërguara nga punëtorët, me sasitë origjinale dhe statusin e kontrollit. Këto nuk hyjnë në projekt derisa të aprovohen.</p>';
  if(!reports.length)html+='<p class="muted">Ende nuk ka raporte të dorëzuara.</p>';
  for(const r of reports){
   html+='<article class="card" style="margin:12px 0"><div class="row" style="justify-content:space-between"><div><b>'+esc(r.submitter_name)+'</b><div class="muted small">'+esc(r.report_date)+' · '+esc(r.location||"Lokacion i papërcaktuar")+'</div></div><span class="pill '+(r.status==="approved"?"green":r.status==="returned"?"red":"amber")+'">'+statuses[r.status]+'</span></div><p>'+esc(r.description||"")+'</p><div class="tablewrap"><table><thead><tr><th>Pozicioni / Burimi</th><th>Rubrika</th><th>Njësia</th><th>Sasia raportuar</th><th>Sasia e ofruar</th><th>Sasia e aprovuar</th><th>Çmimi</th>'+(admin()?'<th>Ndrysho</th>':'')+'</tr></thead><tbody>';
   const reportItems=r.evo_gpon_report_items||[];
   for(const it of reportItems){
    const shownName=normalizeGponProduct(it);
    html+='<tr><td><input type="text" value="'+esc(shownName)+'" data-gpon-edit-name="'+it.id+'" '+(!admin()||data.finalization?'disabled':'')+' style="min-width:170px"><div class="small muted" style="max-width:420px;white-space:normal">'+esc(it.note||"")+'</div></td><td><input type="text" value="'+esc(it.category||"")+'" data-gpon-edit-category="'+it.id+'" '+(!admin()||data.finalization?'disabled':'')+' style="min-width:110px"></td><td><input type="text" value="'+esc(it.unit||"")+'" data-gpon-edit-unit="'+it.id+'" '+(!admin()||data.finalization?'disabled':'')+' style="min-width:65px"></td><td><input type="number" min="0" step="0.001" value="'+Number(it.quantity)+'" data-gpon-edit-quantity="'+it.id+'" '+(!admin()||data.finalization?'disabled':'')+' style="min-width:90px"></td><td>'+(it.offered_quantity??"—")+'</td><td><input type="number" min="0" step="0.001" value="'+Number(it.approved_quantity??it.quantity)+'" data-gpon-edit-approved="'+it.id+'" '+(!admin()||data.finalization?'disabled':'')+' style="min-width:90px"></td><td><input type="number" min="0" step="0.0001" value="'+(gponItemPrice(it)??"")+'" data-gpon-edit-price="'+it.id+'" '+(!admin()||data.finalization?'disabled':'')+' style="min-width:85px"></td>'+(admin()?'<td><button type="button" class="primary" data-gpon-edit-item="'+it.id+'" '+(data.finalization?'disabled':'')+'>Ruaj</button></td>':'')+'</tr>';
   }
   html+='</tbody></table></div>';
   if(admin()&&r.status!=="approved")html+='<div class="row" style="margin-top:12px"><button type="button" class="primary" data-gpon-approve="'+r.id+'">Aprovo raportin</button><button type="button" data-gpon-return="'+r.id+'">Kthe për korrigjim</button></div>';
   if(r.review_note)html+='<p class="notice">'+esc(r.review_note)+'</p>';
   html+='</article>';
  }
  html+='</details>';v.insertAdjacentHTML("beforeend",html);
  if(admin()){
   let gponDocumentRows=[];
   const previewButton=$("gponDocumentPreview"),importButton=$("gponDocumentImport"),status=$("gponDocumentStatus"),rowsRoot=$("gponDocumentRows");
   const numberValue=value=>{let x=String(value??"").trim().replace(/\s/g,"").replace(/[^0-9,.-]/g,"");if(x.includes(",")&&x.includes("."))x=x.replace(/\./g,"").replace(",",".");else if(x.includes(","))x=x.replace(",",".");else if(/^\d{1,3}(\.\d{3})+$/.test(x))x=x.replace(/\./g,"");const n=x?Number(x):NaN;return Number.isFinite(n)?n:NaN};
   const renderDocumentRows=()=>{
    rowsRoot.innerHTML='<div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Përshkrimi</th><th>Sasia</th><th>Njësia</th><th>Kategoria</th><th>Shënim / kontroll</th></tr></thead><tbody>'+gponDocumentRows.map((row,index)=>'<tr><td><input data-gpon-doc-name="'+index+'" value="'+esc(row.name)+'" maxlength="180"></td><td><input data-gpon-doc-qty="'+index+'" type="number" min="0.001" step="0.001" value="'+esc(row.quantity)+'"></td><td><input data-gpon-doc-unit="'+index+'" value="'+esc(row.unit)+'" maxlength="30"></td><td><input data-gpon-doc-category="'+index+'" value="'+esc(row.category)+'" maxlength="100"></td><td><textarea data-gpon-doc-note="'+index+'" rows="2">'+esc(row.note)+'</textarea><div class="small muted">'+esc(row.issue)+'</div></td></tr>').join("")+'</tbody></table></div>';
    importButton.disabled=!gponDocumentRows.length;
   };
   if(previewButton)previewButton.onclick=async()=>{
    const file=$("gponDocumentFile")?.files?.[0];importButton.disabled=true;gponDocumentRows=[];
    if(!file){status.textContent="Zgjidh dokumentin GPON.";return}
    if(file.size>3*1024*1024){status.textContent="Dokumenti duhet të jetë deri 3 MB për përpunim AI.";return}
    previewButton.disabled=true;status.textContent="EVO po lexon dokumentin dhe po nxjerr pozicionet…";
    try{
     const document=await evoReadDocumentWithAI(file,"gpon");
     if(!document?.rows?.length)throw new Error("Nuk u identifikuan pozicione GPON. Kontrollo formatin ose provo dokument më të qartë.");
     if(document.rows.length>100)throw new Error("Dokumenti ka më shumë se 100 pozicione. Ndaje në disa dokumente që të ruhet kontrolli i çdo raporti.");
     gponDocumentRows=window.EVODocumentIntelligence.toGponReportItems(document).map(row=>({
      name:row.position_name,quantity:row.quantity,unit:row.unit,category:row.category,note:row.note,issue:row.issue
     }));
     renderDocumentRows();
     status.textContent="U lexuan "+gponDocumentRows.length+" rreshta. Kontrollo përshkrimin, sasinë, njësinë dhe lokacionin. Importi krijon vetëm raport në pritje.";
    }catch(error){status.textContent=error.message||"Dokumenti nuk u lexua."}
    finally{previewButton.disabled=false}
   };
   if(importButton)importButton.onclick=async()=>{
    const date=$("gponDocumentDate")?.value,location=$("gponDocumentLocation")?.value?.trim(),subproject=$("gponDocumentSubproject")?.value||"";
    if(!date||!location||location.length<2||((data.subprojects||[]).length>0&&!subproject)){status.textContent="Plotëso datën, lokacionin dhe nënprojektin e saktë.";return}
    const items=gponDocumentRows.map((row,index)=>({
     position_name:rowsRoot.querySelector("[data-gpon-doc-name='"+index+"']")?.value?.trim()||"",
     quantity:numberValue(rowsRoot.querySelector("[data-gpon-doc-qty='"+index+"']")?.value),
     unit:rowsRoot.querySelector("[data-gpon-doc-unit='"+index+"']")?.value?.trim()||"",
     category:rowsRoot.querySelector("[data-gpon-doc-category='"+index+"']")?.value?.trim()||"",
     note:rowsRoot.querySelector("[data-gpon-doc-note='"+index+"']")?.value?.trim()||""
    }));
    if(items.some(item=>!item.position_name||!Number.isFinite(item.quantity)||item.quantity<=0||!item.unit)){
     status.textContent="Çdo rresht duhet të ketë përshkrim, sasi pozitive dhe njësi. Korrigjo rreshtat para importit.";return;
    }
    const keys=new Set();
    for(const item of items){const key=item.position_name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/\s+/g," ").trim()+"|"+item.unit.toLocaleLowerCase("sq-AL");if(keys.has(key)){status.textContent="Ka pozicione të përsëritura me të njëjtën njësi. Bashkoji manualisht para importit.";return}keys.add(key)}
    if(!confirm("Krijohet një raport GPON në pritje me "+items.length+" pozicione. Asnjë sasi nuk aprovohet dhe kolaudimi nuk ndryshohet. Vazhdo?"))return;
    importButton.disabled=true;status.textContent="Duke krijuar raportin GPON në pritje…";
    try{
     await gponApi({action:"submit",report_date:date,location,project_subproject_id:subproject,description:"Import dokumenti nga EVO AI. Kontrolluar nga administratori para dorëzimit.",items});
     status.textContent="Raporti u krijua në pritje të aprovimit. Sasitë nuk janë përfshirë në përmbledhjen finale.";
     gponDocumentRows=[];rowsRoot.innerHTML="";await renderGponPage();
    }catch(error){status.textContent=error.message||"Raporti nuk u importua.";importButton.disabled=false}
   };
  }
  if(!admin()){
   const list=$("gponItemRows"),add=()=>{const row=document.createElement("div");row.className="card";row.style.margin="10px 0";row.innerHTML='<div class="formgrid"><div class="field"><label>Pozicioni</label><select class="gpon-position"><option value="">Zgjedh nga katalogu ose shkruaj vetë</option>'+positions.map(p=>'<option value="'+esc(p.id)+'" data-code="'+esc(p.code||"")+'" data-name="'+esc(p.name)+'" data-cat="'+esc(p.category||"")+'" data-unit="'+esc(p.unit)+'">'+esc((p.code?p.code+" · ":"")+p.name)+'</option>').join("")+'</select><input class="gpon-custom-name" placeholder="Pozicion tjetër (nëse nuk gjendet)"></div><div class="field"><label>Sasia e realizuar</label><input class="gpon-quantity" type="number" min="0.001" step="0.001" required></div><div class="field"><label>Njësia</label><input class="gpon-unit" value="copë" required></div><div class="field"><label>Kategoria</label><input class="gpon-category" placeholder="Kabllo, xhunta, spajsime..."></div></div><button type="button" class="danger gpon-remove">Hiq pozicionin</button>';list.appendChild(row);
    row.querySelector(".gpon-position").onchange=e=>{const o=e.target.selectedOptions[0];if(o.value){row.querySelector(".gpon-custom-name").value="";row.querySelector(".gpon-unit").value=o.dataset.unit||"copë";row.querySelector(".gpon-category").value=o.dataset.cat||"";}};
    row.querySelector(".gpon-remove").onclick=()=>row.remove();
   };
   $("gponAddItem").onclick=add;add();
   $("gponReportForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,items=[...list.children].map(row=>{const o=row.querySelector(".gpon-position").selectedOptions[0],custom=row.querySelector(".gpon-custom-name").value.trim();return {position_id:o?.value||null,position_code:o?.dataset.code||"",position_name:custom||o?.dataset.name||"",unit:row.querySelector(".gpon-unit").value.trim(),category:row.querySelector(".gpon-category").value.trim(),quantity:Number(row.querySelector(".gpon-quantity").value)}});if(items.some(x=>!x.position_name||!x.unit||!x.quantity)){ $("gponFormMsg").innerHTML=msg("Plotëso të gjitha pozicionet dhe sasitë.","error");return;}const b=form.querySelector('button[type="submit"]');b.disabled=true;try{const fd=new FormData(form);await gponApi({action:"submit",report_date:fd.get("report_date"),location:fd.get("location"),project_subproject_id:fd.get("project_subproject_id"),description:fd.get("description"),items});$("gponFormMsg").innerHTML=msg("Raporti u dërgua me sukses për aprovim.");await renderGponPage();}catch(err){$("gponFormMsg").innerHTML=msg(err.message,"error");}finally{b.disabled=false;}};
  }
  if(admin()){
   document.querySelectorAll("[data-gpon-edit-item]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.gponEditItem;
    const get=key=>document.querySelector('[data-gpon-edit-'+key+'="'+id+'"]')?.value??"";
    const payload={action:"edit_item",item_id:id,position_name:get("name"),category:get("category"),unit:get("unit"),quantity:Number(get("quantity")),approved_quantity:Number(get("approved")),approved_unit_price:get("price")};
    if(!payload.position_name.trim()||!payload.unit.trim()||!Number.isFinite(payload.quantity)||!Number.isFinite(payload.approved_quantity)){alert("Kontrollo emërtimin, njësinë dhe sasitë.");return;}
    b.disabled=true;
    try{await gponApi(payload);alert("Ndryshimet u ruajtën dhe u regjistruan në historik.");await renderGponPage();}
    catch(e){alert(e.message);b.disabled=false;}
   });
   document.querySelectorAll("[data-gpon-classify]").forEach(b=>b.onclick=async()=>{
    const itemId=b.dataset.gponClassify,select=document.querySelector('[data-gpon-classify-select="'+itemId+'"]'),positionId=select?.value;
    if(!positionId){alert("Së pari zgjedh llojin e saktë të pozicionit.");return;}
    b.disabled=true;
    try{await gponApi({action:"classify",item_id:itemId,position_id:positionId});await renderGponPage();}
    catch(e){alert(e.message);b.disabled=false;}
   });
   document.querySelectorAll("[data-gpon-approve]").forEach(b=>b.onclick=async()=>{if(!confirm("A t’i aprovosh sasitë e këtij raporti?"))return;b.disabled=true;try{const card=b.closest("article"),items=[...card.querySelectorAll("[data-gpon-qty]")].map(x=>({id:x.dataset.gponQty,approved_quantity:Number(x.value),offered_quantity:card.querySelector(`[data-gpon-offered="${x.dataset.gponQty}"]`)?.value??"",approved_unit_price:card.querySelector(`[data-gpon-price="${x.dataset.gponQty}"]`)?.value??""}));await gponApi({action:"review",report_id:b.dataset.gponApprove,status:"approved",items});await renderGponPage();}catch(e){alert(e.message);b.disabled=false;}});
   document.querySelectorAll("[data-gpon-return]").forEach(b=>b.onclick=async()=>{const note=prompt("Arsyeja e kthimit për korrigjim:");if(!note?.trim())return;try{await gponApi({action:"review",report_id:b.dataset.gponReturn,status:"returned",note});await renderGponPage();}catch(e){alert(e.message);}});
   const fin=$("gponFinalize");if(fin)fin.onclick=async()=>{if(!confirm("Konfirmo kolaudimin final të të gjitha raporteve të aprovuara? Ky veprim krijon snapshot final."))return;fin.disabled=true;try{await gponApi({action:"finalize"});await renderGponPage();}catch(e){$("gponFinalizeMsg").innerHTML=msg(e.message,"error");fin.disabled=false;}};
   const ex=$("gponExport");if(ex)ex.onclick=async()=>{try{const blob=await gponApi({action:"export"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Rahovica-GPON-Kolaudimi.xlsx";a.click();URL.revokeObjectURL(url);}catch(e){alert(e.message);}};
  }
  const rahovicaProject=cache.projects.find(p=>/rahovic/i.test(p.name||"")&&/gpon/i.test(p.name||""));
  if(rahovicaProject)await renderProjectDailyReports(rahovicaProject.id,v);
 }catch(e){v.insertAdjacentHTML("beforeend",msg(e.message,"error"));}
}

async function openProjectFromDashboard(projectId){
 if(!admin()){alert("Vetëm administratori mund të menaxhojë projektet.");return}
 try{
  await go("projects");
  const root=$("projectWorkPanel");
  const project=(cache.projects||[]).find(p=>p.id===projectId);
  if(!root||!project)throw new Error("Projekti ose paneli i menaxhimit nuk u gjet. Rifresko faqen dhe provo përsëri.");
  await openProjectWork(projectId);
  root.scrollIntoView({behavior:"smooth",block:"start"});
 }catch(error){alert("Projekti nuk u hap: "+(error?.message||String(error)));}
}
window.openProjectFromDashboard=openProjectFromDashboard;

function dashboardProjectsHtml(){
 if(!admin())return "";
 const projects=[...(cache.projects||[])].sort((a,b)=>{
  const activeA=a.status==="active"?0:1,activeB=b.status==="active"?0:1;
  return activeA-activeB||String(a.name||"").localeCompare(String(b.name||""),"sq");
 });
 const reports=cache.reports||[],items=cache.items||[];
 const euro=n=>Number(n||0).toLocaleString("sq-AL",{style:"currency",currency:"EUR"});
 let totalApprovedValue=0,totalApprovedReports=0,totalPendingReports=0,totalUnpriced=0;
 const unpricedDetails=[];
 const positionById=new Map((cache.positions||[]).map(p=>[p.id,p]));
 const cards=projects.map(project=>{
  const projectReports=reports.filter(r=>r.project_id===project.id);
  const approved=projectReports.filter(r=>r.status==="approved");
  const pending=projectReports.filter(r=>r.status==="pending");
  const approvedIds=new Set(approved.map(r=>r.id));
  let value=0,pricedLines=0,unpriced=0;
  for(const item of items){
   if(!approvedIds.has(item.report_id))continue;
   const quantity=Number(item.quantity),price=item.unit_price==null?NaN:Number(item.unit_price);
   if(!Number.isFinite(quantity)||!Number.isFinite(price)){
    unpriced++;
    const report=projectReports.find(r=>r.id===item.report_id),position=positionById.get(item.position_id);
    unpricedDetails.push({project:project.name||"Projekt pa emër",date:report?.report_date||report?.created_at||"",position:position?.name||item.description||"Pozicion pa përshkrim",quantity:item.quantity,unit:item.unit||position?.unit||""});
    continue;
   }
   value+=quantity*price;pricedLines++;
  }
  totalApprovedValue+=value;totalApprovedReports+=approved.length;totalPendingReports+=pending.length;totalUnpriced+=unpriced;
  const active=project.status==="active";
  return '<article class="card" style="margin:0;min-width:0;border-left:4px solid '+(active?'#16a34a':'#64748b')+'">'+
   '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px"><b style="font-size:15px;line-height:1.35">'+esc(project.name||"Projekt pa emër")+'</b>'+pill(active?"Aktiv":"Arkivuar")+'</div>'+
   '<div class="small muted" style="margin:7px 0 12px">'+esc(project.location||"Lokacioni nuk është përcaktuar")+'</div>'+
   '<div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">'+
    '<div class="stat"><div class="statlabel">Raporte</div><div class="statvalue">'+projectReports.length+'</div></div>'+
    '<div class="stat"><div class="statlabel">Të aprovuara</div><div class="statvalue">'+approved.length+'</div></div>'+
    '<div class="stat"><div class="statlabel">Në pritje</div><div class="statvalue">'+pending.length+'</div></div>'+
    '<div class="stat"><div class="statlabel">Pozicione pa çmim</div><div class="statvalue">'+unpriced+'</div></div>'+
   '</div>'+
   '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line,rgba(255,255,255,.12))"><div class="small muted">Vlera e pozicioneve të aprovuara me çmim</div><b style="font-size:18px">'+euro(value)+'</b></div>'+
   '<button type="button" style="margin-top:12px;width:100%" onclick="openProjectFromDashboard(\''+esc(project.id)+'\')">Hap detajet dhe menaxho projektin</button>'+
   (unpriced?'<div class="small muted" style="margin-top:6px">Disa pozicione të aprovuara nuk kanë çmim historik dhe nuk përfshihen në vlerë.</div>':"")+
  '</article>';
 }).join("");
 return '<section class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h3 style="margin:0">Paneli qendror – Projektet e Telekomit</h3><p class="small muted" style="margin:5px 0 0">Gjendja e raporteve dhe vlera e punimeve për secilin projekt.</p></div><button type="button" onclick="go(\'projects\')">Hap menaxhimin e projekteve</button></div>'+
 (cache.catalogDiagnostic?'<div class="notice" style="margin-top:12px">Katalogu i pozicioneve nuk u lexua: '+esc(cache.catalogDiagnostic)+'. Projektet dhe raportet shfaqen nga të dhënat bazë.</div>':"")+
 '<div class="grid" style="margin-top:14px">'+
  stat("Projekte aktive",String(projects.filter(p=>p.status==="active").length),"Të gjitha projektet aktive")+
  stat("Raporte të aprovuara",String(totalApprovedReports),"Në të gjitha projektet")+
  stat("Raporte në pritje",String(totalPendingReports),"Kërkojnë verifikim")+
  stat("Vlera e punimeve",euro(totalApprovedValue),"Vetëm pozicionet me çmim historik")+
 '</div>'+
 (totalUnpriced?'<div class="notice" style="margin-top:12px"><b>Kujdes: '+totalUnpriced+' pozicione të aprovuara nuk kanë çmim historik.</b><div class="small" style="margin-top:6px">Këto rreshta nuk përfshihen në totalin financiar. Çmimet nuk ndryshohen automatikisht.</div><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Projekti</th><th>Data</th><th>Pozicioni</th><th>Sasia</th></tr></thead><tbody>'+unpricedDetails.map(x=>'<tr><td>'+esc(x.project)+'</td><td>'+esc(String(x.date).slice(0,10))+'</td><td>'+esc(x.position)+'</td><td>'+esc(String(x.quantity))+' '+esc(x.unit)+'</td></tr>').join("")+'</tbody></table></div></div>':"")+
 '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:12px;margin-top:14px">'+(cards||empty("Nuk ka projekte të regjistruara."))+'</div>'+
 '<p class="small muted" style="margin:12px 0 0">Kjo përmbledhje nuk është bilanci i kontratës. TVSH-ja, pagesat e pranuara, shpenzimet operative dhe pagat nuk përfshihen.</p></section>';
}



function directorTodayWorkSummaryHtml(){
 const today=reportArchiveToday();
 const reports=(Array.isArray(cache.reports)?cache.reports:[]).filter(r=>String(r.report_date||"").slice(0,10)===today&&!r.source_intervention_task_id);
 const reportIds=new Set(reports.map(r=>r.id));
 const items=(Array.isArray(cache.items)?cache.items:[]).filter(x=>reportIds.has(x.report_id));
 const positionMap=new Map([...(cache.historyPositions||[]),...(cache.positions||[])].map(p=>[p.id,p]));
 const workerMap=new Map((cache.profiles||[]).map(p=>[p.id,p]));
 const positionTotals=new Map();
 const reportGroups=new Map();
 let validQuantityLines=0;
 for(const item of items){
  const position=positionMap.get(item.position_id);
  const baseName=String(position?.name||item.description||"Pozicion pa emër");
  const name=(position?.code?String(position.code)+" · ":"")+baseName;
  const unit=String(item.unit||position?.unit||"");
  const positionIdentity=String(item.position_id||position?.id||name);
  const key=positionIdentity+"::"+unit;
  const rawQuantity=item.quantity;
  const quantity=Number(rawQuantity);
  const valid=rawQuantity!==null&&rawQuantity!==undefined&&String(rawQuantity).trim()!==""&&Number.isFinite(quantity);
  if(valid)validQuantityLines++;
  const current=positionTotals.get(key)||{name,unit,quantity:0,lines:0,validLines:0};
  if(valid){current.quantity+=quantity;current.validLines++;}
  current.lines++;
  positionTotals.set(key,current);
 }
 for(const report of reports){
  const workerId=report.worker_id||report.user_id||report.created_by||"unknown";
  const project=(cache.projects||[]).find(p=>p.id===report.project_id);
  const worker=workerMap.get(workerId);
  const key=workerId+"::"+(report.project_id||"");
  const group=reportGroups.get(key)||{worker:worker?.full_name||worker?.email||"Punëtor pa emër",project:project?.name||"Pa projekt",reports:[]};
  group.reports.push(report);
  reportGroups.set(key,group);
 }
 const approved=reports.filter(r=>r.status==="approved").length;
 const pending=reports.filter(r=>r.status==="pending").length;
 const rejected=reports.filter(r=>r.status==="rejected").length;
 const number=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:2});
 const positionRows=[...positionTotals.values()].sort((a,b)=>a.name.localeCompare(b.name,"sq")).map(x=>
  '<div class="evo-today-position-row"><span><b>'+esc(x.name)+'</b><small>'+esc(x.lines+' rreshta'+(x.unit?' · '+x.unit:""))+'</small></span><strong>'+(x.validLines?number(x.quantity)+(x.unit?' '+esc(x.unit):"")+(x.lines>x.validLines?' · '+(x.lines-x.validLines)+' sasi mungon':""):'Sasia mungon')+'</strong></div>'
 ).join("");
 const reportCards=[...reportGroups.values()].sort((a,b)=>a.worker.localeCompare(b.worker,"sq")||a.project.localeCompare(b.project,"sq")).map(group=>{
  const reportDetails=group.reports.sort((a,b)=>String(a.created_at||"").localeCompare(String(b.created_at||""))).map(report=>{
   const details=items.filter(x=>x.report_id===report.id).map(item=>{
    const p=positionMap.get(item.position_id),baseName=p?.name||item.description||"Pozicion";
    const name=(p?.code?String(p.code)+" · ":"")+baseName;
    const rawQuantity=item.quantity,quantity=Number(rawQuantity);
    const validQuantity=rawQuantity!==null&&rawQuantity!==undefined&&String(rawQuantity).trim()!==""&&Number.isFinite(quantity);
    return esc(name)+": "+(validQuantity?"<b>"+number(quantity)+" "+esc(item.unit||p?.unit||"")+"</b>":"<i>Sasia mungon</i>");
   }).join(" · ");
   const status=report.status==="approved"?"Aprovuar":report.status==="rejected"?"Refuzuar":"Në pritje";
   return '<div class="evo-today-report-detail"><span>'+esc(status)+'</span><p>'+(details||esc(report.description||"Pa pozicione të regjistruara"))+'</p></div>';
  }).join("");
  return '<article class="evo-today-worker-card"><header><b>'+esc(group.worker)+'</b><span>'+group.reports.length+' raport(e)</span></header><div class="evo-today-project">'+esc(group.project)+'</div>'+reportDetails+'</article>';
 }).join("");
 return '<section class="card evo-today-work-summary" aria-labelledby="evoTodayWorkTitle"><div class="evo-today-work-head"><div><h2 id="evoTodayWorkTitle">Përmbledhja e punëve të sotme</h2><p class="muted small">Raportet ditore të punëtorëve · '+esc(today)+'</p></div><button type="button" onclick="refresh()" aria-label="Rifresko përmbledhjen e punëve të sotme">↻ Rifresko</button></div>'+
 '<div class="evo-today-work-stats"><div><small>Raporte</small><b>'+reports.length+'</b></div><div><small>Punëtorë</small><b>'+new Set(reports.map(r=>r.worker_id||r.user_id||r.created_by).filter(Boolean)).size+'</b></div><div><small>Të aprovuara</small><b>'+approved+'</b></div><div><small>Në pritje</small><b>'+pending+'</b></div><div><small>Pozicione</small><b>'+positionTotals.size+'</b></div></div>'+
 (reports.length?'<div class="evo-today-work-columns"><section><h3>Sasitë e realizuara sipas pozicionit</h3>'+(positionRows||'<p class="muted">Nuk ka pozicione në raportet e sotme.</p>')+'<p class="evo-today-work-total">Rreshta me sasi të lexueshme: <b>'+validQuantityLines+'</b><span class="muted small"> · Totali i sasive paraqitet veçmas sipas pozicionit dhe njësisë.</span></p></section><section><h3>Raportet sipas punëtorit dhe projektit</h3>'+(reportCards||'<p class="muted">Nuk ka raporte për sot.</p>')+'</section></div>':'<div class="evo-today-work-empty">Nuk ka raporte ditore të dërguara për sot ('+esc(today)+'). Raportet e intervenimeve nuk përfshihen këtu.</div>')+
 (rejected?'<p class="small muted">Raporte të refuzuara: '+rejected+'</p>':"")+'</section>';
}

function directorPremiumSummaryHtml(){
 const tasks=Array.isArray(cache.priorityTasks)?cache.priorityTasks:[];
 const pending=tasks.filter(t=>t.is_active&&!t.claimed_by).length;
 const progress=tasks.filter(t=>t.is_active&&t.claimed_by).length;
 const done=tasks.filter(t=>!t.is_active).length;
 const total=tasks.length;
 const date=new Date().toLocaleDateString("sq-AL",{weekday:"long",day:"2-digit",month:"long",year:"numeric"});
 const rows=tasks.slice().sort((a,b)=>(a.is_active===b.is_active?0:a.is_active?-1:1)).map((t,i)=>{
  const closed=!t.is_active,claimed=!!t.claimed_by,person=claimed?cache.priorityWorkers.find(x=>x.id===t.claimed_by):null;
  const label=closed?"Të përfunduara":claimed?"Në proces":"Në pritje";
  const tone=closed?"done":claimed?"progress":"pending";
  const d=t.due_date?String(t.due_date).slice(0,10):"—";
  return '<button type="button" class="evo-intervention-row '+tone+'" onclick="go(\'priorities\')" aria-label="Hap intervenimin '+esc(t.title||"")+'"><span class="evo-intervention-accent"></span><span class="evo-intervention-main"><b>'+(i+1)+'. '+esc(t.title||"Intervenim")+'</b><span class="evo-intervention-meta"><span>⌖ '+esc(t.location||"Lokacioni nuk është caktuar")+'</span><span>▦ '+esc(d)+'</span><span>♙ '+esc(person?.full_name||"Pa përgjegjës")+'</span></span></div><span class="evo-intervention-status">'+label+'</span><span class="evo-intervention-arrow">›</span></button>';
 }).join("");
 return '<section class="evo-director-dashboard">'+
  '<div class="evo-dashboard-greeting"><div class="evo-greeting-person"><span class="evo-user-outline">♙</span><div><h1>Përmbledhja e EVO Network</h1><p>Paneli i menaxhimit dhe gjendja e punëve</p></div></div><span class="evo-date-chip">▦ &nbsp;'+date+'</span></div>'+
  '<div class="evo-status-grid">'+
   '<div class="evo-status-card pending"><span class="evo-status-icon">⚒</span><span><small>Në pritje</small><b>'+pending+'</b></span></div>'+
   '<div class="evo-status-card progress"><span class="evo-status-icon">⚙</span><span><small>Në proces</small><b>'+progress+'</b></span></div>'+
   '<div class="evo-status-card done"><span class="evo-status-icon">✓</span><span><small>Të përfunduara</small><b>'+done+'</b></span></div>'+
   '<div class="evo-status-card total"><span class="evo-status-icon">▱</span><span><small>Totali</small><b>'+total+'</b></span></div>'+
  '</div>'+
  '<div class="evo-dashboard-actions">'+
   '<button class="evo-action-primary" type="button" onclick="go(\'priorities\')"><span>＋</span>Cakto intervenim</button>'+
   '<button type="button" onclick="go(\'installations\')"><span>⚒</span>Instalimet</button>'+
   '<button type="button" onclick="go(\'reports\')"><span>▤</span>Raportet</button>'+
   '<button type="button" onclick="openEvoContractSettings()"><span>▱</span>Kontratat &amp; Çmimet</button>'+
  '</div>'+
  directorTodayWorkSummaryHtml()+
  '<section class="evo-interventions-section"><div class="evo-interventions-heading"><h2>Intervenimet</h2><button type="button" onclick="go(\'priorities\')">Të gjitha statuset⌄</button></div>'+
   (rows||'<div class="evo-empty-interventions">Nuk ka intervenime të regjistruara.</div>')+
  '</section>'+
 '</section>';
}

function workerWelcomeHtml(){
 const fullName=String(profile?.full_name||"").trim();
 const firstName=fullName.split(/\s+/)[0]||"Punëtor";
 return '<section class="evo-worker-welcome" aria-label="Përshëndetja personale"><span class="evo-worker-welcome-label">PANELI PERSONAL</span><h2>Mirë se erdhe, '+esc(firstName)+'!</h2><p>Ky është paneli yt personal EVO.</p></section>';
}

function workerPremiumDashboardHtml(){
 const myId=profile?.id;
 const tasks=Array.isArray(cache.priorityTasks)?cache.priorityTasks:[];
 const assigned=tasks.filter(t=>t.claimed_by===myId&&t.is_active);
 const available=tasks.filter(t=>!t.claimed_by&&t.is_active);
 const allTasks=[...assigned,...available].slice(0,4);
 const installations=Array.isArray(cache.installations)?cache.installations:[];
 const myInstallations=installations.filter(x=>x.claimed_by===myId||x.worker_id===myId||x.assigned_worker_id===myId);
 const pendingInstallations=myInstallations.filter(x=>!["completed","done","E kryer"].includes(String(x.status||"").toLowerCase()));
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const todayReports=(Array.isArray(cache.reports)?cache.reports:[]).filter(r=>{
  const owner=r.worker_id||r.user_id||r.created_by;
  const reportDate=r.report_date||r.work_date;
  const date=reportDate?String(reportDate).slice(0,10):(r.created_at?new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(r.created_at)):"");
  return owner===myId&&date===today;
 });
 const tasksHtml=allTasks.map(t=>{
  const mine=t.claimed_by===myId;
  return '<article class="evo-approved-task">'+
   '<div class="evo-approved-task-main"><h3>'+esc(t.title||"Detyrë")+'</h3><div class="evo-approved-location"><span aria-hidden="true">📍</span>'+esc(t.location||"Lokacion i pacaktuar")+'</div></div>'+
   '<p class="evo-approved-description">'+esc(t.description||"Detajet e detyrës shfaqen te rubrika e intervenimeve.")+'</p>'+
   '<span class="evo-approved-status '+(mine?"inprogress":"waiting")+'">'+(mine?"Në proces":"Në pritje")+'</span>'+
   '<button class="evo-approved-task-action" type="button" onclick="go(\'priorities\')">'+(mine?"Hap detyrën":"Shiko dhe merr përsipër")+' <span aria-hidden="true">→</span></button>'+
  '</article>';
 }).join("");
 return '<div class="evo-approved-dashboard">'+
  '<div class="evo-approved-heading"><div><h1>Mirë se erdhe, '+esc(String(profile?.full_name||"Punëtor").trim().split(/\s+/)[0]||"Punëtor")+'!</h1><p><b>EVO</b> / Paneli kryesor</p></div></div>'+
  '<section class="evo-approved-stats" aria-label="Përmbledhje ditore">'+
   '<button class="evo-approved-stat red" type="button" onclick="go(\'priorities\')"><span class="evo-approved-stat-icon">☑</span><span class="evo-approved-stat-value">'+assigned.length+'</span><span class="evo-approved-stat-label">Detyrat e mia</span></button>'+
   '<button class="evo-approved-stat blue" type="button" onclick="go(\'priorities\')"><span class="evo-approved-stat-icon">⚒</span><span class="evo-approved-stat-value">'+(assigned.length+available.length)+'</span><span class="evo-approved-stat-label">Intervenimet</span></button>'+
   '<button class="evo-approved-stat green" type="button" onclick="go(\'reports\')"><span class="evo-approved-stat-icon">▤</span><span class="evo-approved-stat-value">'+todayReports.length+'</span><span class="evo-approved-stat-label">Raporti ditor</span></button>'+
   '<button class="evo-approved-stat orange" type="button" onclick="go(\'installations\')"><span class="evo-approved-stat-icon">⌂</span><span class="evo-approved-stat-value">'+pendingInstallations.length+'</span><span class="evo-approved-stat-label">Instalimet aktive</span></button>'+
  '</section>'+
  '<section class="evo-approved-task-section"><div class="evo-approved-section-head"><div><h2><span aria-hidden="true">⚒</span> Detyrat dhe intervenimet</h2><p>Detyrat e tua dhe intervenimet që mund t’i marrësh përsipër.</p></div><button type="button" class="evo-approved-seeall" onclick="go(\'priorities\')">☷ <span>Shiko të gjitha</span></button></div>'+
  (tasksHtml?'<div class="evo-approved-task-list">'+tasksHtml+'</div>':'<div class="evo-approved-empty">Nuk ka detyra aktive për momentin.</div>')+
  '</section>'+
 '</div>';
}
async function render(){
 if(!profile)return;const v=$("view");
 if(page==="dashboard"){
  if(admin()){
   v.innerHTML=directorPremiumSummaryHtml();
  }else{
   v.innerHTML=workerPremiumDashboardHtml();
  }
  // No background dashboard refresh: data changes only when the user requests a refresh
  // or performs an action that explicitly reloads the relevant section.
  if(dashboardRefreshTimer){clearInterval(dashboardRefreshTimer);dashboardRefreshTimer=null;}
 }else if(page==="priorities"){
  renderPriorityTasks();
 }else if(page==="installations"){
  renderInstallations();
 }else if(page==="materials"){
  renderMaterialManagement();
  }else if(page==="gpon"){
  const rahovica=(cache.projects||[]).find(p=>p.id==="e047440d-f683-40c8-9922-662f6a185c93"||/^rahovica$/i.test(p.name||""));
  page="projects";
  try{const url=new URL(window.location.href);url.searchParams.set("page","projects");history.replaceState({evoPage:"projects"},"",url.pathname+url.search+url.hash)}catch(_){}
  v.innerHTML=shell("Projektet","Rahovica është projekt i zakonshëm; evidenca GPON hapet brenda projektit.")+(admin()?'<div id="projectform"></div>':"")+'<div class="evo-project-list">'+projectTable()+'</div><div id="projectWorkPanel"></div>';
  if(rahovica)await openProjectWork(rahovica.id);
 }else if(page==="projects"){
  v.innerHTML=shell("Projektet","Të gjitha projektet menaxhohen në të njëjtën listë. GPON, instalimet dhe intervenimet janë kategori pune brenda projektit.",admin()?'<button class="primary" onclick="formProject()">+ Projekt i ri</button>':"")+
   (admin()?'<div id="defaultContractSettings"></div><div id="projectform"></div><div id="projectSubprojectManagement"></div>':"")+'<div class="evo-project-list">'+projectTable()+'</div><div id="projectWorkPanel"></div>';
  if(admin()){loadDefaultContractSettings();await renderProjectSubprojectManagement();}
 }else if(page==="positions"){
  v.innerHTML=shell("Katalogu i pozicioneve","Katalog qendror me kode, njësi dhe çmime të menaxhuara në sistem.",admin()?'<button class="primary" onclick="formPosition()">+ Shto pozicion</button>':"")+
   (admin()?'<div id="positionform"></div>':"")+'<div class="card"><div class="field" style="max-width:480px;margin-bottom:14px"><label for="positionSearch">Kërko pozicionin</label><input id="positionSearch" type="search" placeholder="Shkruaj shkronjën e parë ose emrin..." oninput="filterPositions(this.value)" autocomplete="off"></div><div class="tablewrap position-catalog-wrap">'+positionTable()+'</div></div>';
  // Historical LOT 4 price catalog is no longer shown here; the active contract is the sole price source.
 }else if(page==="workers"){
  if(!admin()){v.innerHTML=msg("Nuk keni leje për këtë faqe.","error");return}
  v.innerHTML=shell("Punëtorët","Lista e plotë e punëtorëve aktivë dhe joaktivë. Mund t’i shtosh, ndryshosh ose çaktivizosh.",'<div class="row"><button type="button" id="workerRefreshBtn">↻ Rifresko listën</button><button type="button" class="primary" id="workerRegisterBtn">+ Regjistro punëtor</button></div>')+
   '<div id="workerform"></div><div class="card worker-card">'+workerTable()+'</div>';
  $("workerRegisterBtn").addEventListener("click",()=>formWorker());
  $("workerRefreshBtn").addEventListener("click",async()=>{await refresh();go("workers")});
 }else if(page==="reports"){
  v.innerHTML=shell("Raportet e punës",admin()?"Historiku i raporteve sipas datës, punëtorit ose projektit. Çmimet e reja llogariten nga kontrata bazë.":"Regjistro realizimet ditore. Pas dërgimit, raporti kalon te administratori.",admin()?'<div class="row"><button class="primary" onclick="formReport()">+ Raport i ri</button><button class="danger" onclick="resetWorkReports()">Reset punimet</button></div>':'<button class="primary" onclick="formReport()">+ Raport i ri</button>')+
   '<div id="reportform"></div>'+(admin()?reportArchiveHtml():'<div class="card"><h3>Raportet e dërguara</h3><p class="muted">Raportet e konfirmuara dërgohen te administratori. Për historikun dhe miratimin, kontakto administratorin.</p></div>');
  if(admin())renderReportArchive();else formReport();
 }else if(page==="finances"){
  if(!admin()){go("dashboard");return}
  await renderFinanceManagement()


 }
}


let gponExpansionRecords=[];
async function renderProjectDailyReports(projectId,root){
 const {data:reports,error}=await db.from("work_reports").select("id,worker_id,project_id,project_subproject_id,report_date,description,status,review_note,created_at").eq("project_id",projectId).is("source_intervention_task_id",null).order("report_date",{ascending:false}).order("created_at",{ascending:false});
 if(error)throw error;
 const list=reports||[],ids=list.map(x=>x.id);
  const {data:subprojects,error:subprojectError}=await db.from("evo_project_subprojects").select("id,name").eq("project_id",projectId);
  if(subprojectError)throw subprojectError;
  const subprojectById=new Map((subprojects||[]).map(x=>[x.id,x.name]));
 let items=[],positions=[];
 if(ids.length){
  const [ir,pr]=await Promise.all([
   db.from("evo_admin_work_report_items").select("report_id,position_id,quantity,unit,description,unit_price").in("report_id",ids),
   db.from("work_positions").select("id,name,unit")
  ]);
  if(ir.error)throw ir.error;if(pr.error)throw pr.error;
  items=ir.data||[];positions=pr.data||[];
 }
 const pm=new Map(positions.map(p=>[p.id,p]));
 const approvedReports=list.filter(r=>r.status==="approved");
 const approvedIds=new Set(approvedReports.map(r=>r.id));
 const approvedItems=items.filter(i=>approvedIds.has(i.report_id));
 const unpricedItems=approvedItems.filter(i=>i.unit_price===null||i.unit_price===undefined||!Number.isFinite(Number(i.unit_price)));
 const approvedValue=approvedItems.reduce((sum,i)=>sum+(i.unit_price===null||i.unit_price===undefined||!Number.isFinite(Number(i.unit_price))?0:Number(i.quantity||0)*Number(i.unit_price)),0);
 const euro=n=>Number(n||0).toLocaleString("sq-AL",{style:"currency",currency:"EUR"});
 const statusLabel={submitted:"Në pritje",approved:"Aprovuar",returned:"Kthyer për korrigjim"};
 const cards=list.map(report=>{
  const worker=cache.profiles.find(p=>p.id===report.worker_id);
  const detail=items.filter(x=>x.report_id===report.id).map(x=>{
   const p=pm.get(x.position_id);
   return '<li>'+esc(p?.name||"Pozicion")+' — '+Number(x.quantity||0).toLocaleString("sq-AL",{maximumFractionDigits:3})+' '+esc(x.unit||p?.unit||"")+(x.description?' · '+esc(x.description):"")+'</li>';
  }).join("");
  return '<article class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between"><b>'+esc(report.report_date)+'</b><span class="pill">'+esc(statusLabel[report.status]||report.status||"Pa status")+'</span></div><div class="small muted">'+esc(worker?.full_name||worker?.email||"Punëtor")+(report.project_subproject_id?' · Nënprojekti: '+esc(subprojectById.get(report.project_subproject_id)||"—"):"")+'</div>'+(report.description?'<p>'+esc(report.description)+'</p>':"")+(detail?'<ul>'+detail+'</ul>':'<p class="small muted">Pa pozicione të regjistruara.</p>')+(report.review_note?'<p class="small muted">Shënim i administratorit: '+esc(report.review_note)+'</p>':"")+'</article>';
 }).join("");
 root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Raportet ditore nga terreni</h3><p class="small muted">Shfaqen vetëm raportet e dërguara për këtë projekt.</p>'+(cards||'<p class="muted">Nuk ka ende raporte ditore për këtë projekt.</p>')+'</section>');
 root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Vlera e projektit – raportet e aprovuara</h3><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px"><div class="card" style="margin:0"><div class="small muted">Vlera e aprovuar</div><h2>'+euro(approvedValue)+'</h2></div><div class="card" style="margin:0"><div class="small muted">Raporte të aprovuara</div><h2>'+approvedReports.length+'</h2></div><div class="card" style="margin:0"><div class="small muted">Rreshta pa çmim</div><h2>'+unpricedItems.length+'</h2></div></div><p class="small muted">Llogaritja përfshin vetëm raportet e aprovuara dhe çmimin e ruajtur në momentin e dërgimit. Rreshtat pa çmim nuk përfshihen në vlerë dhe shfaqen veçmas për korrigjim.</p></section>');
}
async function renderProjectInterventions(projectId,root){
 try{
  const taskResult=await priorityApi({action:"list"});
  const {data:reportRows,error:reportError}=await db.from("work_reports").select("id,worker_id,project_id,project_subproject_id,source_intervention_task_id,status,report_date,description,calculated_total,review_note").eq("project_id",projectId).not("source_intervention_task_id","is",null);
  if(reportError)throw reportError;
  const reportByTaskId=new Map((reportRows||[]).map(x=>[x.source_intervention_task_id,x]));
  const linkedReportTaskIds=new Set(reportByTaskId.keys());
  const currentProject=(cache.projects||[]).find(x=>x.id===projectId);
  const isInterventionInbox=String(currentProject?.name||"").trim().toLocaleLowerCase("sq-AL")==="intervenimet";
  const tasks=(taskResult.tasks||[]).filter(task=>{
   const report=reportByTaskId.get(task.id);
   if(task.project_id===projectId)return !(isInterventionInbox&&report&&report.project_id!==projectId);
   return linkedReportTaskIds.has(task.id);
  }).sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||"")));
  const reports=new Map((reportRows||[]).map(x=>[x.source_intervention_task_id,x]));
  const reportIds=(reportRows||[]).map(x=>x.id);
  let reportItems=[],financeRows=[];
  if(reportIds.length){
   const itemView=admin()?"evo_admin_work_report_items":"evo_worker_work_report_items";
   const itemFields=admin()?"report_id,position_id,quantity,unit,description,unit_price":"report_id,position_id,quantity,unit,description";
   const {data,error}=await db.from(itemView).select(itemFields).in("report_id",reportIds);
   if(error)throw error;
   reportItems=data||[];
  }
  if(admin()&&closedTasks.length){
   const {data,error}=await db.from("evo_intervention_finance").select("priority_task_id,total_amount,closed_at").in("priority_task_id",closedTasks.map(x=>x.id));
   if(error)throw error;
   financeRows=data||[];
  }
  const finance=new Map(financeRows.map(x=>[x.priority_task_id,x]));
  const workers=taskResult.workers||[],updates=taskResult.updates||[];
  const taskStatus=task=>{if(!task.is_active)return "completed";const update=updates.find(x=>x.task_id===task.id&&x.worker_id===task.claimed_by);return update?.status==="in_progress"?"in_progress":"pending"};
  const pendingTasks=tasks.filter(x=>taskStatus(x)==="pending"),inProgressTasks=tasks.filter(x=>taskStatus(x)==="in_progress"),closedTasks=tasks.filter(x=>taskStatus(x)==="completed");
  const positionById=new Map((cache.historyPositions||[]).map(x=>[x.id,x]));
  const reportLabel={pending:"Arkivuar · në pritje të shqyrtimit",approved:"Arkivuar",rejected:"Raporti u refuzua",returned:"Raporti u kthye për korrigjim"};
  const renderTaskCards=list=>list.map(task=>{
   const worker=workers.find(x=>x.id===task.claimed_by);
   const update=updates.find(x=>x.task_id===task.id&&x.worker_id===task.claimed_by);
   const state=taskStatus(task),closed=state==="completed",stateLabel=closed?"E përfunduar":state==="in_progress"?"Në proces":"Në pritje";
   const stateColor=closed?"green":state==="in_progress"?"amber":"red";
   const report=reports.get(task.id);
   const label=report?(reportLabel[report.status]||("Raporti: "+report.status)):(closed?"Raporti i arkivit mungon":"Raporti krijohet gjatë mbylljes");
   const ledger=finance.get(task.id);
   const amount=admin()&&closed&&report&&ledger?(report.status==="approved"?" · "+Number(ledger.total_amount||0).toFixed(2)+" €":" · Në shqyrtim"):"";
   const intelligence=admin()&&report?cache.intelligenceItems.filter(line=>line.report_id===report.id).sort((a,b)=>Number(a.line_no)-Number(b.line_no)):[];
   const unresolved=intelligence.filter(line=>line.match_status==="needs_review");
   const intelligenceHtml=intelligence.length?'<details class="small" style="margin-top:8px"><summary>Analiza EVO · '+intelligence.length+' rreshta</summary><div style="display:grid;gap:8px;margin-top:8px">'+intelligence.map(line=>{
    const lineLabel=line.item_type==="material"?"Material · pa faturim":line.match_status==="needs_review"?"Kërkon kontroll":"Punë e lidhur me kontratën";
    const qty=line.quantity==null?"":String(line.quantity)+" "+String(line.unit||"");
    const price=line.line_total==null?"":' · '+Number(line.line_total).toLocaleString("sq-AL",{style:"currency",currency:"EUR"});
    const options=cache.positions.filter(position=>position.is_active!==false&&reportUnitKey(position.unit)===reportUnitKey(line.unit)).map(position=>'<option value="'+esc(position.id)+'" '+(line.matched_position_id===position.id?'selected':'')+'>'+esc((position.code?position.code+" · ":"")+position.name)+'</option>').join("");
    const resolver=admin()&&line.match_status==="needs_review"&&line.quantity!=null&&line.unit?'<div class="actions" style="display:flex;flex-wrap:wrap;gap:6px"><select id="evoResolvePosition_'+esc(line.id)+'" aria-label="Pozicioni i kontratës" style="max-width:340px"><option value="">Zgjidh pozicionin e kontratës…</option>'+options+'</select><button type="button" onclick="resolveWorkReportIntelligenceItem(\''+esc(line.id)+'\',false)">Lidhe me kontratën</button><button type="button" class="secondary" onclick="resolveWorkReportIntelligenceItem(\''+esc(line.id)+'\',true)">Shëno material</button></div>':"";
    return '<div style="border-top:1px solid var(--border,#333);padding-top:7px"><b>'+esc(line.item_name||line.source_text||"Rresht")+'</b> · '+esc(qty)+' · '+esc(lineLabel)+esc(price)+(line.match_status==="needs_review"?'<div class="muted">'+esc(line.match_reason||"Kontrollo lidhjen me pozicionin e kontratës.")+'</div>':"")+resolver+'</div>';
   }).join("")+'</div></details>':"";
   const billedItems=report?reportItems.filter(item=>item.report_id===report.id):[];
   const billedHtml=billedItems.length?'<ul class="small">'+billedItems.map(item=>'<li>'+esc(positionById.get(item.position_id)?.name||"Pozicion")+' — '+esc(item.quantity)+' '+esc(item.unit||"")+'</li>').join("")+'</ul>':"";
   const unresolvedNote=unresolved.length?'<div class="small" style="color:var(--warning,#d97706)">Nuk mund të miratohet: '+unresolved.length+' rreshta presin klasifikim.</div>':"";
   const reviewActions=admin()&&report?.status==="pending"&&!unresolved.length?'<div class="actions"><button type="button" onclick="reviewReport(\''+esc(report.id)+'\',\'approved\')">Mirato raportin</button><button type="button" class="danger" onclick="reviewReport(\''+esc(report.id)+'\',\'rejected\')">Refuzo</button></div>':"";
   return '<article class="card evo-intervention-card" style="margin:0"><div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap"><b>'+esc(task.title||"Intervenim")+'</b><span class="pill '+stateColor+'">'+stateLabel+'</span></div><div class="small muted">'+esc(task.due_date||task.created_at||"—")+' · '+esc(task.client_name||"")+' · '+esc(task.location||"—")+'</div><div class="small">Përgjegjësi: '+esc(worker?.full_name||"Pa caktim")+'</div><div class="small muted">'+esc(label)+amount+'</div>'+(update?.completion_comment?'<p style="white-space:pre-wrap;margin:8px 0 0"><b>Komenti i mbylljes:</b> '+esc(update.completion_comment)+'</p>':(task.resolution_note?'<p style="white-space:pre-wrap;margin:8px 0 0"><b>Shënimi i mbylljes:</b> '+esc(task.resolution_note)+'</p>':""))+(report?.review_note?'<p class="small muted">'+esc(report.review_note)+'</p>':"")+billedHtml+intelligenceHtml+unresolvedNote+reviewActions+'</article>';
  }).join("");
  const cards='<div class="evo-intervention-register" style="display:grid;gap:14px">'+
   '<section class="evo-intervention-section"><div class="row" style="justify-content:space-between"><b style="color:#ff6b73">Në pritje · '+pendingTasks.length+'</b></div><div class="evo-intervention-card-list" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">'+(renderTaskCards(pendingTasks)||'<p class="small muted">Nuk ka intervenime në pritje.</p>')+'</div></section>'+
   '<section class="evo-intervention-section"><div class="row" style="justify-content:space-between"><b style="color:#f3b84b">Në proces · '+inProgressTasks.length+'</b></div><div class="evo-intervention-card-list" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">'+(renderTaskCards(inProgressTasks)||'<p class="small muted">Nuk ka intervenime në proces.</p>')+'</div></section>'+
   '<section class="evo-intervention-section"><div class="row" style="justify-content:space-between"><b style="color:#39c58b">Të përfunduara · '+closedTasks.length+'</b></div><div class="evo-intervention-card-list" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">'+(renderTaskCards(closedTasks)||'<p class="small muted">Nuk ka intervenime të përfunduara.</p>')+'</div></section></div>';
  const archivedTasks=closedTasks.filter(t=>reports.has(t.id));
  const archiveTotal=archivedTasks.reduce((sum,t)=>sum+Number(finance.get(t.id)?.total_amount||0),0);
  const archiveRows=archivedTasks.flatMap(task=>{
   const report=reports.get(task.id),worker=workers.find(x=>x.id===(report?.worker_id||task.claimed_by));
   const lines=reportItems.filter(x=>x.report_id===report.id);
   if(!lines.length)return ['<tr><td>'+esc(report.report_date||task.due_date||"—")+'</td><td>'+esc(task.title)+'</td><td>'+esc(worker?.full_name||"—")+'</td><td colspan="'+(admin()?4:2)+'" class="muted">Raporti u ruajt, por nuk ka pozicione të lidhura.</td></tr>'];
   return lines.map(item=>{
    const position=positionById.get(item.position_id),name=position?.name||"Pozicion";
    const quantity=Number(item.quantity||0),price=admin()?item.unit_price:null;
    const lineTotal=price!==null&&price!==undefined?quantity*Number(price):null;
    return '<tr><td>'+esc(report.report_date||task.due_date||"—")+'</td><td>'+esc(task.title)+'</td><td>'+esc(worker?.full_name||"—")+'</td><td>'+esc(name)+'</td><td>'+quantity.toLocaleString("sq-AL",{maximumFractionDigits:3})+' '+esc(item.unit||position?.unit||"")+'</td>'+(admin()?'<td>'+(price==null?"Pa çmim":Number(price).toFixed(2)+" €")+'</td><td>'+(lineTotal==null?"—":lineTotal.toFixed(2)+" €")+'</td>':"")+'</tr>';
   });
  });
  const archiveHead='<section class="card"><div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap"><div><h3>Arkivi i intervenimeve të përfunduara</h3><p class="small muted">Vetëm raportet e lidhura drejtpërdrejt me intervenimet e mbyllura. Raportet ditore, GPON dhe instalimet nuk përfshihen.</p></div>'+(admin()?'<div><div class="small muted">Totali i intervenimeve të arkivuara</div><h2 style="margin:4px 0">'+archiveTotal.toLocaleString("sq-AL",{style:"currency",currency:"EUR"})+'</h2></div>':"")+'</div>';
  const archiveTable='<div class="tablewrap"><table><thead><tr><th>Data</th><th>Intervenimi</th><th>Punëtori</th><th>Pozicioni</th><th>Sasia</th>'+(admin()?'<th>Çmimi</th><th>Vlera</th>':"")+'</tr></thead><tbody>'+(archiveRows.join("")||'<tr><td colspan="'+(admin()?7:5)+'" class="muted">Nuk ka ende intervenime të përfunduara të arkivuara.</td></tr>')+'</tbody></table></div>';
  const missingArchive=closedTasks.filter(t=>!reports.has(t.id));
  root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Intervenimet e këtij projekti</h3><div class="row" style="gap:10px;flex-wrap:wrap"><span class="pill red">Në pritje: '+pendingTasks.length+'</span><span class="pill amber">Në proces: '+inProgressTasks.length+'</span><span class="pill green">Të përfunduara: '+closedTasks.length+'</span></div>'+(tasks.length?cards:'<p class="muted">Nuk ka intervenime të regjistruara për këtë projekt.</p>')+(missingArchive.length?'<p class="small muted">Kujdes: '+missingArchive.length+' intervenim(e) të mbyllura ende nuk kanë raport të arkivuar; nuk përfshihen në total.</p>':"")+'</section>'+archiveHead+archiveTable+'</section>');
 }catch(error){
  root.insertAdjacentHTML("beforeend",'<section class="card">'+msg("Regjistri i intervenimeve nuk u ngarkua: "+(error?.message||String(error)),"error")+'</section>');
 }
}
async function openGponExpansion(projectId){
 if(!admin()){alert("Evidenca e zgjerimit GPON është vetëm për administratorin.");return}
 const root=$("projectWorkPanel"),project=cache.projects.find(p=>p.id===projectId);
 if(!root||!project)return;
 root.innerHTML='<div class="card"><p class="muted">Duke ngarkuar evidencën GPON…</p></div>';
 root.scrollIntoView({behavior:"smooth",block:"start"});
 try{
  const {data,error}=await db.from("evo_gpon_expansion_records").select("*").eq("project_id",projectId).order("work_date",{ascending:false}).order("category",{ascending:true});
  if(error)throw error;
  gponExpansionRecords=data||[];
  const labels={cable:"Kabllo",joint:"Xhunta",splice:"Splaisime",fdb:"FDB",ftb:"FDB",splitter:"Splitter",infrastructure:"Infrastrukturë",equipment:"Pajisje ankoruese / përforcuese"};
  const statuses={completed:"E kryer",pending:"Në pritje",verify:"Për verifikim"};
  const done=gponExpansionRecords.filter(x=>x.status==="completed");
  const meters=done.filter(x=>x.category==="cable"&&x.unit==="m").reduce((n,x)=>n+Number(x.quantity||0),0);
  const joints=done.filter(x=>x.category==="joint").reduce((n,x)=>n+Number(x.quantity||0),0);
  const fibers=done.filter(x=>x.category==="splice").reduce((n,x)=>n+Number(x.quantity||0),0);
  const fdbs=done.filter(x=>x.category==="fdb"||x.category==="ftb").reduce((n,x)=>n+Number(x.quantity||0),0);
  const equipmentCount=done.filter(x=>x.category==="equipment").reduce((n,x)=>n+Number(x.quantity||0),0);
  const pending=gponExpansionRecords.filter(x=>x.status!=="completed").length;
  const fmt=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  root.innerHTML=
   '<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><div><h2 style="margin:0">'+esc(project.name)+'</h2><p class="small muted" style="margin:6px 0 0">Evidencë e rrjetit GPON · vetëm punime infrastrukture dhe rrjeti</p></div><button type="button" onclick="go(\'projects\')">Kthehu te projektet</button></div>'+
   '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));margin-top:16px">'+
   '<div class="card" style="margin:0"><div class="small muted">Metrazh kabllosh i raportuar</div><h2>'+fmt(meters)+' m</h2><div class="small muted">Shuma e rreshtave të kryer; jo domosdoshmërisht trase unike</div></div>'+
   '<div class="card" style="margin:0"><div class="small muted">Xhunta</div><h2>'+fmt(joints)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">Fije të spajsuara</div><h2>'+fmt(fibers)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">FDB</div><h2>'+fmt(fdbs)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">Pajisje ankoruese / përforcuese</div><h2>'+fmt(equipmentCount)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">Në pritje / verifikim</div><h2>'+fmt(pending)+'</h2></div></div>'+
   '<div class="notice" style="margin-top:14px">Nuk përfshihen instalimet e klientëve, Drop, Dakoni apo punët e projekteve të tjera. Flet 4F nuk ka metrazh të konfirmuar në eksportin e bisedës.</div></div>'+
   '<div class="card"><div class="row" style="justify-content:space-between;align-items:end;flex-wrap:wrap"><div class="field" style="min-width:180px;flex:1"><label for="gponCategoryFilter">Kategoria</label><select id="gponCategoryFilter"><option value="all">Të gjitha kategoritë</option>'+Object.keys(labels).map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join("")+'</select></div><div class="field" style="min-width:220px;flex:2"><label for="gponSearch">Kërko lokacionin / punimin</label><input id="gponSearch" type="search" placeholder="p.sh. ADSS, Talinoc, 72F…"></div><div class="small muted" id="gponCount"></div></div>'+
   '<div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Data</th><th>Kategoria</th><th>Punimi / tipi</th><th>Sasia</th><th>Lokacioni</th><th>Gjendja</th><th>Detaje</th></tr></thead><tbody id="gponExpansionRows"></tbody></table></div></div>';
  const draw=()=>{
   const cat=$("gponCategoryFilter")?.value||"all",q=String($("gponSearch")?.value||"").trim().toLocaleLowerCase("sq");
   const list=gponExpansionRecords.filter(x=>(cat==="all"||x.category===cat)&&(!q||[x.item_name,x.cable_type,x.location,x.details,x.status].join(" ").toLocaleLowerCase("sq").includes(q)));
   $("gponCount").textContent=list.length+" / "+gponExpansionRecords.length+" evidenca";
   $("gponExpansionRows").innerHTML=list.map(x=>'<tr><td>'+esc(x.work_date)+'</td><td>'+esc(labels[x.category]||x.category)+'</td><td><b>'+esc(x.item_name)+'</b>'+(x.cable_type?'<div class="small muted">'+esc(x.cable_type)+'</div>':"")+'</td><td>'+fmt(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+esc(x.location||"—")+'</td><td><span class="pill '+(x.status==="completed"?"green":x.status==="pending"?"amber":"")+'">'+esc(statuses[x.status]||x.status)+'</span></td><td>'+esc(x.details||x.source_excerpt||"—")+'</td></tr>').join("")||'<tr><td colspan="7" class="muted">Nuk ka evidenca për këtë filtër.</td></tr>';
  };
  $("gponCategoryFilter").onchange=draw;
  $("gponSearch").oninput=draw;
  draw();
  const {data:textReports,error:textReportError}=await db.from("evo_project_text_reports").select("*").eq("project_id",projectId).order("work_date",{ascending:false}).limit(250);
  if(textReportError)throw textReportError;
  const reportRows=textReports||[];
  root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Raportet me përshkrim të lirë</h3>'+(reportRows.length?'<div class="tablewrap"><table><thead><tr><th>Data</th><th>Punëtori</th><th>Lokacioni</th><th>Përshkrimi</th><th>Statusi</th>'+(admin()?'<th>Shqyrtimi</th>':'')+'</tr></thead><tbody>'+reportRows.map(r=>{const w=cache.profiles.find(x=>x.id===r.worker_id);return '<tr><td>'+esc(r.work_date)+'</td><td>'+esc(w?.full_name||w?.email||"Punëtor")+'</td><td>'+esc(r.location||"—")+'</td><td style="white-space:pre-wrap;min-width:240px">'+esc(r.description)+'</td><td>'+esc(r.status==="approved"?"Aprovuar":r.status==="returned"?"Kthyer për korrigjim":r.status==="reviewed"?"Në shqyrtim":"Në pritje")+'</td>'+(admin()?'<td><button type="button" onclick="reviewProjectTextReport(\''+r.id+'\',\'approved\')">Aprovo</button> <button type="button" onclick="reviewProjectTextReport(\''+r.id+'\',\'returned\')">Kthe për korrigjim</button></td>':'')+'</tr>'}).join("")+'</tbody></table></div>':'<p class="muted">Nuk ka ende raporte me përshkrim të lirë.</p>')+'</div>');
  // GPON expansion records are rendered above; do not append unrelated generic daily-report/approval totals.
 }catch(error){
  root.innerHTML='<div class="card">'+msg("Evidenca GPON nuk u ngarkua: "+(error?.message||String(error)),"error")+'<button type="button" onclick="openGponExpansion(\''+projectId+'\')">Provo përsëri</button></div>';
 }
}

async function openProjectWork(projectId){
 const root=$("projectWorkPanel"),project=cache.projects.find(p=>p.id===projectId);if(!root||!project)return;
 const {data:projectSubprojects,error:projectSubprojectsError}=await db.from("evo_project_subprojects").select("id,name,location_aliases").eq("project_id",projectId).eq("is_active",true).order("name");
 if(projectSubprojectsError)throw projectSubprojectsError;
 
 root.innerHTML='<div class="card"><p class="muted">Duke ngarkuar pozicionet…</p></div>';
 root.scrollIntoView({behavior:"smooth",block:"start"});
 try{
  const entriesTable=admin()?"project_work_entries":"evo_worker_project_work_entries";const [a,b,c]=await Promise.all([db.from("project_positions").select("*").eq("project_id",projectId).order("sort_order"),db.from(entriesTable).select("*").eq("project_id",projectId).order("work_date",{ascending:false}),admin()?db.from("lot4_ferizaj_catalog").select("id,code,name,category,unit,quantity,price_with_vat,sort_order").eq("category","Materiali").order("sort_order"):{data:[],error:null}]);if(a.error)throw a.error;if(b.error)throw b.error;if(c.error)throw c.error;
  const ps=a.data||[],es=b.data||[],materialCatalog=c.data||[],materialCatalogById=new Map(materialCatalog.map(x=>[x.id,x]));let contractItems=[];
  let officialWorkbookLines=[];
  if(admin()){
   const importsResult=await db.from("evo_historical_work_imports").select("id,source_filename,import_status").eq("project_id",projectId).eq("import_status","posted");
   if(importsResult.error)throw importsResult.error;
   const importIds=(importsResult.data||[]).map(x=>x.id);
   if(importIds.length){
    const linesResult=await db.from("evo_historical_work_import_lines").select("id,line_no,client_location,work_code,description,quantity,unit,item_code,unit_price,is_billable,worker_name,note,estimated_quantity,section_title").in("import_id",importIds).order("line_no",{ascending:true});
    if(linesResult.error)throw linesResult.error;
    officialWorkbookLines=linesResult.data||[];
   }
  }
  if(admin()&&project.contract_id){const x=await db.from("evo_contract_items").select("id,item_code,description,unit,unit_price").eq("contract_id",project.contract_id).order("position_no",{ascending:true});if(x.error)throw x.error;contractItems=x.data||[]}
  const contractPriceById=new Map(contractItems.map(x=>[x.id,Number(x.unit_price)]));
  const active=ps.filter(p=>p.is_active!==false);
  const isMaterialPosition=p=>!!(p.source_catalog_id&&materialCatalogById.has(p.source_catalog_id))||["material","materiali"].includes(String(p.category||"").toLowerCase());
  const isBillableProjectPosition=p=>!!p&&(!!p.contract_item_id||isMaterialPosition(p));
  const pm=new Map(ps.filter(p=>p.contract_item_id&&contractPriceById.has(p.contract_item_id)).map(p=>[p.id,{unit_price:contractPriceById.get(p.contract_item_id)}]));ps.filter(p=>p.source_catalog_id&&materialCatalogById.has(p.source_catalog_id)).forEach(p=>{const price=materialCatalogById.get(p.source_catalog_id).price_with_vat;if(price!==null&&price!==undefined&&Number.isFinite(Number(price)))pm.set(p.id,{unit_price:Number(price)});});
  const missingProjectPrices=active.filter(p=>isBillableProjectPosition(p)&&!pm.has(p.id)),fmt=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  const categoryLabel=value=>({cable:"Kabllo",fdb:"FDB",equipment:"Pajisje",infrastructure:"Infrastrukturë",splice:"Spajsim",splitter:"Ndarës optik",joint:"Xhunt",material:"Material",construction:"Punë ndërtimore",ftb:"FTB"}[String(value||"").toLowerCase()]||value||"—");
  const unitLabel=value=>({m:"metër",meter:"metër",metër:"metër",cope:"copë",copë:"copë",piece:"copë",pieces:"copë",fiber:"fije",fije:"fije"}[String(value||"").toLowerCase()]||value||"—");
  const isIncludedAccessory=p=>["fundore","kapse flat","pajisje ankoruese adss","pajisje ankoruese per flet"].includes(kolaudNormalize(p.name));
  const materialPositions=active.filter(isMaterialPosition),workPositions=active.filter(p=>!isMaterialPosition(p)&&!!p.contract_item_id),includedAccessories=active.filter(p=>!isMaterialPosition(p)&&!p.contract_item_id&&isIncludedAccessory(p)),unlinkedPositions=active.filter(p=>!isMaterialPosition(p)&&!p.contract_item_id&&!isIncludedAccessory(p)),displayPositions=[{__section:"MATERIALI"} ,...materialPositions,{__section:"PUNËT KONTRAKTUALE"},...workPositions,{__section:"PAJISJE NDIHMËSE — TË PËRFSHIRA NË SHËTRIRJEN E KABLLËS"},...includedAccessories,{__section:"EVIDENCË OPERATIVE — PA FATURIM AUTOMATIK"},...unlinkedPositions];let positionRowNumber=0;
  const money=n=>Number(n||0).toLocaleString("sq-AL",{minimumFractionDigits:2,maximumFractionDigits:2}),sourceTotal=rows=>rows.reduce((sum,line)=>sum+Number(line.quantity||0)*Number(line.unit_price||0),0),sourceEstimatedTotal=rows=>rows.reduce((sum,line)=>sum+Number(line.estimated_quantity||0)*Number(line.unit_price||0),0),sourceCode=line=>line.is_billable?(line.work_code||line.item_code||"—"):(line.item_code||line.work_code||"—"),sourceTable=(title,rows)=>{let currentSection=null;const body=rows.map(line=>{const section=String(line.section_title||"").trim(),heading=section&&section!==currentSection?(currentSection=section,'<tr class="section-row"><th colspan="8">'+esc(section)+'</th></tr>'):"";const estimated=Number(line.estimated_quantity||0),realized=Number(line.quantity||0),price=Number(line.unit_price||0);return heading+'<tr><td data-label="Kodi">'+esc(sourceCode(line))+'</td><td data-label="Pozicioni">'+esc(line.description||"—")+'</td><td data-label="Njësia matëse">'+esc(unitLabel(line.unit))+'</td><td data-label="Sasia e vlerësuar">'+fmt(estimated)+'</td><td data-label="Çmimi me TVSh">'+money(price)+' €</td><td data-label="Totali i vlerësuar">'+money(estimated*price)+' €</td><td data-label="Sasia e realizuar">'+fmt(realized)+'</td><td data-label="Totali i realizuar">'+money(realized*price)+' €</td></tr>'}).join("");return '<div class="card"><h3>'+title+'</h3><div class="tablewrap"><table class="official-kolaudim-table"><thead><tr><th>Kodi</th><th>Titulli</th><th>Njësia matëse</th><th>Sasia e vlerësuar</th><th>Çmimi (me TVSh)</th><th>Totali me TVSh</th><th>Sasia e realizuar</th><th>Totali me TVSh</th></tr></thead><tbody>'+body+'</tbody><tfoot><tr><th colspan="5">Gjithsej</th><th>'+money(sourceEstimatedTotal(rows))+' €</th><th></th><th>'+money(sourceTotal(rows))+' €</th></tr></tfoot></table></div></div>'};
  const officialMaterials=officialWorkbookLines.filter(line=>line.is_billable===false),officialWorks=officialWorkbookLines.filter(line=>line.is_billable===true),hasOfficialWorkbook=admin()&&officialWorkbookLines.length>0;
  if(hasOfficialWorkbook){
   root.innerHTML='<div class="card"><h3>'+esc(project.name)+' · Kolaudimi sipas Excel-it zyrtar</h3><p class="small muted">Burimi: '+esc(project.name==='Hani i Elezit'?'Kolaudimi UB 24-Paldenic, Seqisht dhe Goranc.xlsx':'Dokumenti origjinal i importuar')+' · Pozicionet, renditja, njësitë, sasitë dhe çmimet merren nga importi origjinal.</p></div>'+sourceTable("MATERIALI",officialMaterials)+sourceTable("PUNËT NDËRTIMORE DHE PROFESIONALE",officialWorks)+'<div class="card"><h3>Përmbledhja zyrtare</h3><div class="tablewrap"><table><thead><tr><th>Rubrika</th><th>Totali i vlerësuar me TVSh</th><th>Totali i realizuar me TVSh</th></tr></thead><tbody><tr><td>Materiali</td><td>'+money(sourceEstimatedTotal(officialMaterials))+' €</td><td>'+money(sourceTotal(officialMaterials))+' €</td></tr><tr><td>Punët ndërtimore dhe profesionale</td><td>'+money(sourceEstimatedTotal(officialWorks))+' €</td><td>'+money(sourceTotal(officialWorks))+' €</td></tr></tbody><tfoot><tr><th>Totali i projektit</th><th>'+money(sourceEstimatedTotal(officialMaterials)+sourceEstimatedTotal(officialWorks))+' €</th><th>'+money(sourceTotal(officialMaterials)+sourceTotal(officialWorks))+' €</th></tr></tfoot></table></div></div>'+(unlinkedPositions.length?'<div class="card"><h3>Pozicionet operative të projektit</h3><p class="small muted">Këto janë pozicione pune të projektit, jo rreshta të Excel-it zyrtar. Ruhen veçmas dhe nuk përzihen me materialet ose punët kontraktuale.</p><div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Sasia e planifikuar</th></tr></thead><tbody>'+unlinkedPositions.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(categoryLabel(p.category))+'</td><td>'+esc(unitLabel(p.unit))+'</td><td>'+fmt(p.planned_quantity)+'</td></tr>').join("")+'</tbody></table></div></div>':"");
  }else{
   root.innerHTML='<div class="card"><h3>'+esc(project.name)+' · Pozicionet</h3>'+(admin()&&missingProjectPrices.length?'<div class="notice error">Kujdes: '+missingProjectPrices.length+' pozicione kontraktuale/materiale kanë çmim të munguar. Këto kontrollohen veçmas para llogaritjes financiare.</div>':"")+(admin()&&unlinkedPositions.length?'<div class="notice">Pozicionet operative pa lidhje kontraktuale ruhen si evidencë pune. Nuk marrin çmim automatik dhe nuk bllokojnë kolaudimin nëse nuk kanë realizim të faturueshëm.</div>':"")+'<div class="tablewrap"><table><thead><tr><th>Nr.</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Sasia</th>'+(admin()?"<th>Çmimi</th><th>Veprime</th>":"")+'</tr></thead><tbody>'+displayPositions.map((p,i)=>p.__section?'<tr><th colspan="'+(admin()?7:5)+'">'+esc(p.__section)+'</th></tr>':'<tr><td>'+String(++positionRowNumber)+'</td><td>'+esc(p.name)+'</td><td>'+esc(categoryLabel(p.category))+'</td><td>'+esc(unitLabel(p.unit))+'</td><td>'+fmt(p.planned_quantity)+'</td>'+(admin()?'<td>'+(pm.has(p.id)?fmt(pm.get(p.id).unit_price)+' €':'Jashtë kontratës së projektit')+'</td><td><button onclick="editProjectPosition(\''+p.id+'\')">Ndrysho</button> <button class="danger" onclick="deactivateProjectPosition(\''+p.id+'\')">Hiq</button></td>':"")+'</tr>').join("")+'</tbody></table></div></div>';
  }
  if(admin()&&!hasOfficialWorkbook)root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Shto pozicion</h3><p class="small muted">Çmimi nuk caktohet manualisht. Për llogaritje përdoret vetëm pozicioni i lidhur me kontratën bazë.</p><form id="projectPosForm" class="formgrid"><div class="field full"><label>Pozicioni nga kontrata bazë *</label><select name="contract_item_id" required><option value="">Zgjedh pozicionin zyrtar të kontratës</option>'+contractItems.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.item_code)+' · '+esc(x.description)+' · '+esc(x.unit)+' · '+fmt(x.unit_price)+' €</option>').join("")+'</select><small class="muted">Çmimi merret automatikisht nga kontrata aktive e projektit.</small></div><div class="field"><label>Kodi në projekt</label><input name="code"></div><div class="field"><label>Emërtimi në projekt *</label><input name="name" required></div><div class="field"><label>Kategoria</label><input name="category" value="Punët ndërtimore dhe profesionale"></div><div class="field"><label>Njësia</label><input value="Merret automatikisht nga kontrata" disabled></div><div class="field"><label>Sasia e planifikuar</label><input name="qty" type="number" min="0" step=".001"></div><button class="primary">Ruaj pozicionin me çmimin e kontratës</button></form></div></div>');
  if(admin()&&!hasOfficialWorkbook)root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Shto material në projekt</h3><p class="small muted">Materialet ruhen veçmas nga punët kontraktuale. Pozicionet e katalogut nuk krijojnë pozicione të reja të kontratës.</p><form id="projectMaterialForm" class="formgrid"><div class="field full"><label>Materiali nga katalogu *</label><select name="source_catalog_id" required><option value="">Zgjidh materialin</option>'+materialCatalog.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.code)+' · '+esc(x.name)+' · '+esc(x.unit)+' · '+(x.price_with_vat==null?"Pa çmim":fmt(x.price_with_vat)+" €")+'</option>').join("")+'</select></div><div class="field"><label>Sasia e planifikuar</label><input name="qty" type="number" min="0" step=".001"></div><button class="primary" type="submit">Shto materialin</button></form></div>');
  if(admin()&&!hasOfficialWorkbook&&unlinkedPositions.length){const linkOptions='<option value="">Zgjidh lidhjen zyrtare…</option>'+contractItems.map(x=>'<option value="work:'+esc(x.id)+'">Punë · '+esc(x.item_code)+' · '+esc(x.description)+' · '+esc(x.unit)+'</option>').join("")+materialCatalog.map(x=>'<option value="material:'+esc(x.id)+'">Material · '+esc(x.code)+' · '+esc(x.name)+' · '+esc(x.unit)+'</option>').join("");root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Lidhje opsionale me kontratën</h3><p class="small muted">Vetëm nëse njëri prej këtyre pozicioneve është punë e faturueshme sipas kontratës, lidhe me pozicionin zyrtar. Përndryshe mbetet evidencë operative dhe nuk i caktohet çmim me hamendje.</p>'+unlinkedPositions.map(p=>'<div class="row" data-project-position-link-row="'+esc(p.id)+'" style="align-items:end;gap:8px;margin:10px 0"><div style="flex:1;min-width:0"><b>'+esc(p.name)+'</b><div class="small muted">'+esc(p.category||"Pa kategori")+' · '+esc(p.unit||"")+' · Sasia '+fmt(p.planned_quantity)+'</div><select data-project-position-link style="width:100%;margin-top:6px">'+linkOptions+'</select></div><button type="button" data-project-position-link-save>Ruaj lidhjen</button></div>').join("")+'</div>');}
  if(!admin()&&project.status==="active")root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Raporto punën e kryer</h3><p class="muted">Shkruaj lirshëm çfarë pune është kryer, sasitë, njësitë dhe lokacionin. Nuk ke nevojë të zgjedhësh pozicione nga katalogu.</p><form id="projectTextReportForm" class="formgrid"><div class="field"><label>Data e punës</label><input name="work_date" type="date" value="'+new Date().toISOString().slice(0,10)+'" required></div><div class="field"><label>Lokacioni / objekti</label><input name="location" placeholder="Lokacioni"></div><div class="field"><label>Nënprojekti / lokacioni</label><select name="project_subproject_id"><option value="">Zgjidh nënprojektin…</option>'+(projectSubprojects||[]).map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("")+'</select></div><div class="field full"><label>Përshkrimi i punës *</label><textarea name="description" rows="5" maxlength="10000" required placeholder="Shembull: Sot kemi shtrirë 1800 metra FLET 12 fije, montuar 5 FDB dhe 58 fundore..."></textarea></div><button class="primary">Dërgo raportin</button></form></div>');
  const total=es.reduce((n,e)=>{const p=ps.find(x=>x.id===e.project_position_id);return n+(isBillableProjectPosition(p)&&pm.has(e.project_position_id)?Number(e.quantity)*Number(pm.get(e.project_position_id).unit_price):0)},0),unpricedEntries=es.filter(e=>{const p=ps.find(x=>x.id===e.project_position_id);return isBillableProjectPosition(p)&&!pm.has(e.project_position_id)}).length,operationalEntries=es.filter(e=>{const p=ps.find(x=>x.id===e.project_position_id);return p&&!isBillableProjectPosition(p)}).length;
  root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Realizimet e regjistruara</h3>'+(admin()?'<b>Vlera e llogaritur e punëve kontraktuale/materialeve: '+total.toFixed(2)+' €</b><div class="small muted">Realizime kontraktuale/materiale pa tarifë të miratuar: '+unpricedEntries+' · Evidenca operative pa faturim automatik: '+operationalEntries+'</div>':"")+'<div class="tablewrap"><table><thead><tr><th>Data</th><th>Pozicioni</th><th>Sasia</th><th>Lokacioni</th><th>Punëtori</th><th>Shënim</th>'+(admin()?"<th>Çmimi</th><th>Vlera</th>":"")+'</tr></thead><tbody>'+es.map(e=>{const p=ps.find(x=>x.id===e.project_position_id),w=cache.profiles.find(x=>x.id===e.worker_id),price=pm.get(e.project_position_id),isOperational=p&&!isBillableProjectPosition(p),savedPrice=price?.unit_price,savedTotal=price?Number(e.quantity)*Number(price.unit_price):null;return '<tr><td>'+esc(e.work_date)+'</td><td>'+esc(p?.name||"—")+'</td><td>'+fmt(e.quantity)+' '+esc(p?.unit||"")+'</td><td>'+esc(e.location||"—")+'</td><td>'+esc(w?.full_name||w?.email||"Punëtor")+'</td><td>'+esc(e.note||"—")+'</td>'+(admin()?'<td>'+(isOperational?"Operative":(savedPrice!==null&&savedPrice!==undefined?fmt(savedPrice)+" €":"Pa çmim"))+'</td><td>'+(isOperational?"—":(savedTotal!==null&&savedTotal!==undefined?Number(savedTotal).toFixed(2)+" €":"Pa çmim"))+'</td>':"")+'</tr>'}).join("")+'</tbody></table></div></div>');
  await renderProjectDailyReports(projectId,root);
  await renderProjectInterventions(projectId,root);
  await renderProjectTextReports(projectId,root);
  // Unifikuar: ngarko edhe burimet e tjera që lidhen me projektin, jo vetëm raportet e zakonshme.
  const [gponRes,gponReportRes,batchRes,materialRes,billingRes]=await Promise.all([
   db.from("evo_gpon_expansion_records").select("*").eq("project_id",projectId).order("work_date",{ascending:false}).limit(1000),
   db.from("evo_gpon_reports").select("id,report_date,location,submitter_name,description,status,submitted_at,review_note").eq("project_id",projectId).order("report_date",{ascending:false}).limit(500),
   db.from("evo_installation_batches").select("id,title,source,received_on,is_published,created_at").eq("project_id",projectId).order("created_at",{ascending:false}),
   db.from("evo_material_movements").select("id,material_id,movement_type,quantity,unit,unit_price,worker_id,note,created_at").eq("project_id",projectId).order("created_at",{ascending:false}).limit(500),
   admin()?db.from("evo_billing_entries").select("id,item_code,description_snapshot,quantity,unit_snapshot,unit_price_snapshot,total_amount,billing_status,posted_at").eq("project_id",projectId).order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null})
  ]);
  for(const result of [gponRes,gponReportRes,batchRes,materialRes,billingRes])if(result.error)throw result.error;
  const gponRows=gponRes.data||[],gponReports=gponReportRes.data||[],batches=batchRes.data||[],materialRows=materialRes.data||[],billingRows=billingRes.data||[];
  if(gponReports.length){
   const reportIds=gponReports.map(x=>x.id);
   const reportItemQuery=admin()?db.from("evo_admin_gpon_report_items").select("report_id,position_code,position_name,category,unit,quantity,approved_quantity,approved_unit_price,note").in("report_id",reportIds):db.from("evo_worker_gpon_report_items").select("report_id,position_code,position_name,category,unit,quantity,approved_quantity,note").in("report_id",reportIds);const {data:reportItems,error:itemError}=await reportItemQuery;
   if(itemError)throw itemError;
   const itemRows=reportItems||[],reportStatus={submitted:"Në pritje",approved:"Aprovuar",returned:"Kthyer për korrigjim"};
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Raportet GPON të dërguara</h3><p class="small muted">'+gponReports.length+' raporte nga punëtorët.</p>'+gponReports.map(r=>{const rows=itemRows.filter(x=>x.report_id===r.id);return '<article class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between"><b>'+esc(r.report_date||"—")+' · '+esc(r.location||"Pa lokacion")+'</b><span class="pill">'+esc(reportStatus[r.status]||r.status||"—")+'</span></div><div class="small muted">'+esc(r.submitter_name||"Punëtor")+'</div>'+(r.description?'<p>'+esc(r.description)+'</p>':"")+(rows.length?'<div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Kategoria</th><th>Sasia e raportuar</th><th>Sasia e aprovuar</th>'+(admin()?'<th>Çmimi i aprovuar</th><th>Vlera</th>':'')+'</tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.position_code||"")+' '+esc(x.position_name||"—")+'</td><td>'+esc(x.category||"—")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+fmtProject(x.approved_quantity)+' '+esc(x.unit||"")+'</td>'+(admin()?'<td>'+(x.approved_unit_price==null?"Pa çmim":fmtProject(x.approved_unit_price)+" €")+'</td><td>'+(x.approved_unit_price==null||x.approved_quantity==null?"—":fmtProject(Number(x.approved_quantity)*Number(x.approved_unit_price))+" €")+'</td>':'')+'</tr>').join("")+'</tbody></table></div>':'<p class="small muted">Raporti nuk ka pozicione të ndara.</p>')+(r.review_note?'<p class="small muted">Shënim: '+esc(r.review_note)+'</p>':"")+'</article>'}).join("")+'</section>');
  }
  const fmtProject=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  if(gponRows.length){
   const cats={cable:"Kabllo",joint:"Xhunta",splice:"Splaisime",fdb:"FDB",ftb:"FDB",splitter:"Splitter",infrastructure:"Infrastrukturë",equipment:"Pajisje"};
   const sts={completed:"E kryer",pending:"Në pritje",verify:"Për verifikim"};
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Evidenca e punimeve GPON</h3><p class="small muted">'+gponRows.length+' evidenca nga regjistri GPON i këtij projekti.</p><div class="tablewrap"><table><thead><tr><th>Data</th><th>Kategoria</th><th>Punimi</th><th>Sasia</th><th>Lokacioni</th><th>Statusi</th></tr></thead><tbody>'+gponRows.map(x=>'<tr><td>'+esc(x.work_date||"—")+'</td><td>'+esc(cats[x.category]||x.category||"—")+'</td><td>'+esc(x.item_name||"—")+(x.cable_type?'<div class="small muted">'+esc(x.cable_type)+'</div>':"")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+esc(x.location||"—")+'</td><td>'+esc(sts[x.status]||x.status||"—")+'</td></tr>').join("")+'</tbody></table></div></section>');
  }
  if(batches.length){
   const batchIds=batches.map(x=>x.id);
   const {data:installRows,error:installError}=await db.from("evo_installations").select("id,batch_id,external_order_no,customer_name,address,area,status,claimed_by,completed_at").in("batch_id",batchIds).order("created_at",{ascending:false}).limit(1000);
   if(installError)throw installError;
   const status={completed:"E kryer",done:"E kryer",pending:"Në pritje",in_progress:"Në proces",open:"E hapur",cancelled:"Anuluar"};
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Lotet dhe instalimet e lidhura me projektin</h3><p class="small muted">'+batches.length+' lote · '+(installRows||[]).length+' instalime.</p><div class="tablewrap"><table><thead><tr><th>Loti</th><th>Data</th><th>Burimi</th><th>Klienti</th><th>Adresa</th><th>Statusi</th></tr></thead><tbody>'+(installRows||[]).map(x=>{const b=batches.find(y=>y.id===x.batch_id);return '<tr><td>'+esc(b?.title||"—")+'</td><td>'+esc(b?.received_on||"—")+'</td><td>'+esc(b?.source||"—")+'</td><td>'+esc(x.customer_name||"—")+'</td><td>'+esc(x.address||x.area||"—")+'</td><td>'+esc(status[x.status]||x.status||"—")+'</td></tr>'}).join("")+'</tbody></table></div></section>');
  }
  if(materialRows.length){
   const materialIds=[...new Set(materialRows.map(x=>x.material_id).filter(Boolean))];
   const {data:materialCatalog,error:mcError}=await db.from("evo_materials").select("id,name").in("id",materialIds);
   if(mcError)throw mcError;
   const materialNames=new Map((materialCatalog||[]).map(x=>[x.id,x.name]));
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Lëvizjet e materialeve në projekt</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Materiali</th><th>Lëvizja</th><th>Sasia</th><th>Çmimi</th><th>Punëtori</th><th>Shënim</th></tr></thead><tbody>'+materialRows.map(x=>'<tr><td>'+esc(x.created_at?new Date(x.created_at).toLocaleDateString("sq-AL"):"—")+'</td><td>'+esc(materialNames.get(x.material_id)||"—")+'</td><td>'+esc(x.movement_type==="in"?"Hyrje":x.movement_type==="return"?"Kthim":"Dalje")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+ (admin()?fmtProject(x.unit_price)+' €':"—")+'</td><td>'+esc(workerName(x.worker_id))+'</td><td>'+esc(x.note||"—")+'</td></tr>').join("")+'</tbody></table></div></section>');
  }
  if(admin()&&billingRows.length){
   const posted=billingRows.filter(x=>x.billing_status==="posted"),sum=posted.reduce((n,x)=>n+Number(x.total_amount||0),0);
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Faturimi i kontratës</h3><b>Vlera aktive: '+sum.toLocaleString("sq-AL",{style:"currency",currency:"EUR"})+'</b><div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Përshkrimi</th><th>Sasia</th><th>Çmimi</th><th>Vlera</th><th>Statusi</th></tr></thead><tbody>'+billingRows.map(x=>'<tr><td>'+esc(x.item_code||"—")+'</td><td>'+esc(x.description_snapshot||"—")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit_snapshot||"")+'</td><td>'+fmtProject(x.unit_price_snapshot)+' €</td><td>'+fmtProject(x.total_amount)+' €</td><td>'+esc(x.billing_status||"—")+'</td></tr>').join("")+'</tbody></table></div></section>');
  }
  if(admin())root.querySelectorAll("[data-project-position-link-save]").forEach(button=>button.onclick=async()=>{const row=button.closest("[data-project-position-link-row]"),select=row?.querySelector("[data-project-position-link]"),value=select?.value||"",positionId=row?.dataset.projectPositionLinkRow;if(!positionId||!value){alert("Zgjidh lidhjen zyrtare për pozicionin.");return}button.disabled=true;button.textContent="Duke ruajtur…";try{let payload;if(value.startsWith("work:")){const item=contractItems.find(x=>x.id===value.slice(5));if(!item)throw new Error("Pozicioni nuk gjendet në kontratën e projektit.");payload={contract_item_id:item.id,source_catalog_id:null,code:item.item_code,unit:item.unit,category:"Punët ndërtimore dhe profesionale"}}else if(value.startsWith("material:")){const item=materialCatalogById.get(value.slice(9));if(!item)throw new Error("Materiali nuk gjendet në katalogun zyrtar.");payload={contract_item_id:null,source_catalog_id:item.id,code:item.code,name:item.name,unit:item.unit,category:"Materiali"}}else throw new Error("Lidhja e zgjedhur nuk është e vlefshme.");const {data,error}=await db.from("project_positions").update(payload).eq("id",positionId).eq("project_id",projectId).select("id").maybeSingle();if(error)throw error;if(!data)throw new Error("Lidhja nuk u konfirmua nga databaza.");await openProjectWork(projectId)}catch(error){alert("Lidhja nuk u ruajt: "+(error.message||error));button.disabled=false;button.textContent="Ruaj lidhjen"}});
  if(admin()&&$("projectPosForm"))$("projectPosForm").onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),name=String(d.get("name")||"").trim(),qtyRaw=String(d.get("qty")||"").trim(),qty=qtyRaw===""?null:Number(qtyRaw),contractItem=contractItems.find(x=>x.id===String(d.get("contract_item_id")||""));if(!contractItem){alert("Zgjedh një pozicion nga kontrata bazë.");return}if(name.length<2||(qty!==null&&(!Number.isFinite(qty)||qty<0))){alert("Kontrollo përshkrimin dhe sasinë. Sasia nuk mund të jetë negative.");return}try{const {error}=await db.from("project_positions").insert({project_id:projectId,contract_item_id:contractItem.id,code:String(d.get("code")||contractItem.item_code||"").trim()||null,name,category:String(d.get("category")||"Punët ndërtimore dhe profesionale").trim()||"Punët ndërtimore dhe profesionale",unit:contractItem.unit,planned_quantity:qty});if(error)throw error;await openProjectWork(projectId)}catch(x){alert(x.message||"Pozicioni nuk u ruajt.")}};
  if(admin()&&$("projectMaterialForm"))$("projectMaterialForm").onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),catalogId=String(d.get("source_catalog_id")||""),qtyRaw=String(d.get("qty")||"").trim(),qty=qtyRaw===""?null:Number(qtyRaw),item=materialCatalogById.get(catalogId);if(!item){alert("Zgjidh material nga katalogu zyrtar.");return}if(qty!==null&&(!Number.isFinite(qty)||qty<0)){alert("Sasia nuk mund të jetë negative.");return}if(ps.some(p=>p.is_active!==false&&(p.source_catalog_id===item.id||(["material","materiali"].includes(String(p.category||"").toLowerCase())&&String(p.name||"").trim().toLocaleLowerCase("sq")===String(item.name||"").trim().toLocaleLowerCase("sq"))))){alert("Ky material është shtuar tashmë. Ndrysho sasinë te pozicioni ekzistues.");return}try{const {error}=await db.from("project_positions").insert({project_id:projectId,source_catalog_id:item.id,contract_item_id:null,code:item.code,name:item.name,category:"Materiali",unit:item.unit,planned_quantity:qty});if(error)throw error;await openProjectWork(projectId)}catch(error){alert("Materiali nuk u shtua: "+(error.message||error))}};
  if($("projectTextReportForm"))$("projectTextReportForm").onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),description=String(d.get("description")||"").trim();if(description.length<5){alert("Shkruaj përshkrimin e punës.");return}const submit=e.currentTarget.querySelector("button[type=submit],button:not([type])");if(submit)submit.disabled=true;try{const {error}=await db.from("evo_project_text_reports").insert({project_id:projectId,worker_id:session.user.id,work_date:String(d.get("work_date")||new Date().toISOString().slice(0,10)),location:String(d.get("location")||"").trim()||null,project_subproject_id:String(d.get("project_subproject_id")||"")||null,description});if(error)throw error;await openProjectWork(projectId);alert("Raporti u dërgua për shqyrtim.");}catch(x){alert(x.message||"Raporti nuk u dërgua.");if(submit)submit.disabled=false}};
  if($("projectEntryForm"))$("projectEntryForm").onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{const {error}=await db.from("project_work_entries").insert({project_id:projectId,project_position_id:String(d.get("position")),quantity:Number(d.get("quantity")),location:String(d.get("location")||"").trim()||null,note:String(d.get("note")||"").trim()||null});if(error)throw error;await openProjectWork(projectId);alert("Realizimi u regjistrua.")}catch(x){alert(x.message)}};
 }catch(x){root.innerHTML='<div class="card">'+msg("Gabim: "+x.message,"error")+'</div>'}
}
async function reviewProjectTextReport(id,status){
 if(!admin())return;
 const note=prompt(status==="approved"?"Shënim i aprovimit (opsional):":"Shkruaj çfarë duhet korrigjuar:");
 if(note===null)return;
 try{
  const {data:report,error:re}=await db.from("evo_project_text_reports").select("*").eq("id",id).single();if(re)throw re;
  if(status==="approved"){
   const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/[^a-z0-9]+/g," ").trim();
   const {data:positions,error:pe}=await db.from("project_positions").select("id,name,category,unit,is_active,contract_item_id").eq("project_id",report.project_id).eq("is_active",true);if(pe)throw pe;
   const projectContractId=cache.projects.find(p=>p.id===report.project_id)?.contract_id;
   const {data:contractItems,error:contractPriceError}=projectContractId?await db.from("evo_contract_items").select("id,unit_price").eq("contract_id",projectContractId):{data:[],error:null};if(contractPriceError)throw contractPriceError;
   const contractPriceById=new Map((contractItems||[]).map(item=>[item.id,Number(item.unit_price)]));
   const priceMap=new Map((positions||[]).filter(p=>p.contract_item_id&&contractPriceById.has(p.contract_item_id)).map(p=>[p.id,contractPriceById.get(p.contract_item_id)]));
   if(!window.EVOReportIntelligence)throw new Error("Motori i inteligjencës EVO nuk u ngarkua. Rifresko aplikacionin.");
   const parsed=window.EVOReportIntelligence.parse(report.description,positions,priceMap);
   if(!parsed.length)throw new Error("Nuk u identifikuan sasi të qarta në raport. Korrigjo përshkrimin para aprovimit.");
   const {data:existingItems,error:existingError}=await db.from("evo_project_text_report_items").select("*").eq("report_id",id).order("line_no");if(existingError)throw existingError;
   let stored=existingItems||[];
   if(!stored.some(x=>x.match_status==="approved")){
    const {error:del}=await db.from("evo_project_text_report_items").delete().eq("report_id",id);if(del)throw del;
    const rows=parsed.map((x,i)=>({...x,report_id:id,line_no:i+1}));
    const {data:inserted,error:ins}=await db.from("evo_project_text_report_items").insert(rows).select("*");if(ins)throw ins;stored=inserted||[];
   }
   let unresolved=stored.filter(x=>x.match_status!=="matched"||x.item_type==="unknown"||(x.item_type==="work"&&(x.approved_unit_price===null||x.approved_unit_price===undefined)));
   for(const item of unresolved){
    const d=norm(item.item_name),terms=d.split(" ").filter(x=>x.length>2);
    let options=(positions||[]).filter(p=>{
     const combined=norm(p.name)+" "+norm(p.category);
     if(norm(p.unit)!==norm(item.unit))return false;
     if(item.dimensions&&!combined.includes(norm(item.dimensions)))return false;
     if(/fundore/.test(d))return /fundore/.test(combined);
     if(/hallka/.test(d))return /hallka/.test(combined);
     if(/fdb/.test(d))return /fdb/.test(combined);
     if(/xhunt/.test(d))return /xhunt/.test(combined);
     if(/spais|spajs|splais|splice/.test(d))return /spais|spajs|splais|splice/.test(combined);
     if(/flet|flat/.test(d))return /flet|flat/.test(combined);
     if(/adss/.test(d))return /adss/.test(combined);
     return terms.length>0&&terms.filter(t=>combined.includes(t)).length>=Math.min(2,terms.length);
    });
    let chosen=options.length===1?options[0]:null;
    if(options.length>1){
     const choice=prompt("Raporti: "+item.source_text+"\\nZgjidh pozicionin e saktë (numrin):\\n"+options.slice(0,20).map((p,i)=>(i+1)+". "+p.name+" ["+p.unit+"]"+(priceMap.has(p.id)?" · "+priceMap.get(p.id)+" €":" · PA ÇMIM")).join("\\n"));
     const n=Number(choice);if(Number.isInteger(n)&&n>=1&&n<=Math.min(20,options.length))chosen=options[n-1];
    }
    if(chosen){
     const cat=norm(chosen.category),price=priceMap.get(chosen.id)??null;
     let kind=window.EVOReportIntelligence.classify(chosen);
     if(kind==="unknown"){
      const answer=prompt("Pozicioni: "+chosen.name+"\\nShkruaj 1 për PUNË (llogaritet në të ardhura) ose 2 për MATERIAL (nuk llogaritet si e ardhur).");
      kind=answer==="1"?"work":answer==="2"?"material":"unknown";
     }
     await db.from("evo_project_text_report_items").update({matched_position_id:chosen.id,item_type:kind,match_status:"matched",approved_unit_price:price}).eq("id",item.id);
    }
   }
   const {data:resolvedItems,error:resolvedError}=await db.from("evo_project_text_report_items").select("*").eq("report_id",id).order("line_no");if(resolvedError)throw resolvedError;
   stored=resolvedItems||[];
   unresolved=stored.filter(x=>x.match_status!=="matched"||x.item_type==="unknown"||(x.item_type==="work"&&(x.approved_unit_price===null||x.approved_unit_price===undefined)));
   if(unresolved.length){
    await db.from("evo_project_text_reports").update({status:"reviewed",reviewed_by:session.user.id,reviewed_at:new Date().toISOString(),review_note:"Kërkohet verifikim manual: "+unresolved.map(x=>x.source_text).join("; "),updated_at:new Date().toISOString()}).eq("id",id);
    alert("Raporti u analizua, por nuk u aprovua. "+unresolved.length+" rreshta ende kërkojnë pozicion, kategori ose çmim të konfirmuar. Nuk u llogaritën në financa.");return;
   }
   for(const item of stored){
    const unitPrice=item.approved_unit_price;
    const total=item.item_type==="work"?Number(item.quantity)*Number(unitPrice):null;
    const {error:up}=await db.from("evo_project_text_report_items").update({match_status:"approved",approved_total:total,approved_by:session.user.id,approved_at:new Date().toISOString()}).eq("id",item.id);if(up)throw up;
    if(item.item_type==="work"){
     const {error:we}=await db.from("project_work_entries").upsert({project_id:report.project_id,project_position_id:item.matched_position_id,worker_id:report.worker_id,work_date:report.work_date,quantity:item.quantity,location:report.location,note:report.description,source_report_item_id:item.id,approved_unit_price_snapshot:unitPrice,approved_total_snapshot:total},{onConflict:"source_report_item_id"});if(we)throw we;
    }
   }
  }
  const {error}=await db.from("evo_project_text_reports").update({status,reviewed_by:session.user.id,reviewed_at:new Date().toISOString(),review_note:note,updated_at:new Date().toISOString()}).eq("id",id);if(error)throw error;
  alert(status==="approved"?"Raporti u analizua dhe u aprovua. Vetëm puna me çmim të konfirmuar hyri në financa; materiali mbeti jashtë të ardhurave.":"Raporti u kthye për korrigjim.");
  const projectRoot=$("projectWorkPanel");if(projectRoot)await openProjectWork(report.project_id);
 }catch(error){alert("Shqyrtimi dështoi: "+(error?.message||String(error)))}
}
window.reviewProjectTextReport=reviewProjectTextReport;
async function renderProjectTextReports(projectId,root){
 if(!root.dataset.textReportReviewBound){
  root.dataset.textReportReviewBound="true";
  root.addEventListener("click",event=>{
   const button=event.target.closest("[data-review-report]");
   if(button&&root.contains(button))reviewProjectTextReport(button.dataset.reviewReport,button.dataset.reviewStatus);
  });
 }
 const {data,error}=await db.from("evo_project_text_reports").select("*").eq("project_id",projectId).order("work_date",{ascending:false}).order("created_at",{ascending:false}).limit(250);if(error)throw error;
 const reports=data||[],statusLabel={submitted:"Në pritje",reviewed:"Në shqyrtim",approved:"Aprovuar",returned:"Kthyer për korrigjim"};
 const {data:subprojects,error:subprojectError}=await db.from("evo_project_subprojects").select("id,name").eq("project_id",projectId);
 if(subprojectError)throw subprojectError;
 const subprojectById=new Map((subprojects||[]).map(x=>[x.id,x.name]));
 let itemRows=[];
 if(admin()&&reports.length){
  const {data:items,error:itemError}=await db.from("evo_project_text_report_items").select("report_id,line_no,source_text,item_name,quantity,unit,item_type,match_status,approved_unit_price,approved_total").in("report_id",reports.map(r=>r.id)).order("line_no",{ascending:true});
  if(itemError)throw itemError;itemRows=items||[];
 }
 const html=reports.map(r=>{
  const w=cache.profiles.find(x=>x.id===r.worker_id);
  const actions=admin()&&r.status!=="approved"?'<div class="row"><button type="button" data-review-report="'+esc(r.id)+'" data-review-status="approved">Analizo dhe aprovo</button> <button type="button" data-review-report="'+esc(r.id)+'" data-review-status="returned">Kthe për korrigjim</button></div>':"";
  const details=admin()?itemRows.filter(x=>x.report_id===r.id):[];
  const detailHtml=details.length?'<div class="tablewrap"><table><thead><tr><th>Përshkrimi i identifikuar</th><th>Kategoria</th><th>Sasia</th><th>Statusi</th><th>Çmimi / Vlera</th></tr></thead><tbody>'+details.map(x=>{
   const kind=x.item_type==="work"?"Punë kontraktuale":x.item_type==="material"?"Material i implementuar":"Për shqyrtim";
   const state=x.match_status==="approved"?"Aprovuar":x.match_status==="matched"?"Përputhur":"Kontroll";
   const amount=x.item_type==="work"&&x.approved_unit_price!=null?Number(x.approved_unit_price).toFixed(2)+" € / "+(x.approved_total==null?"—":Number(x.approved_total).toFixed(2)+" €"):"—";
   return '<tr><td>'+esc(x.item_name||x.source_text||"—")+'</td><td>'+kind+'</td><td>'+esc(x.quantity??"—")+' '+esc(x.unit||"")+'</td><td>'+state+'</td><td>'+amount+'</td></tr>';
  }).join("")+'</tbody></table></div>':"";
  return '<article class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between"><b>'+esc(r.work_date)+'</b><span class="pill">'+esc(statusLabel[r.status]||r.status)+'</span></div><div class="small muted">'+esc(w?.full_name||w?.email||"Punëtor")+(r.project_subproject_id?' · Nënprojekti: '+esc(subprojectById.get(r.project_subproject_id)||"—"):"")+(r.location?' · '+esc(r.location):"")+'</div><p style="white-space:pre-wrap">'+esc(r.description)+'</p>'+detailHtml+(r.review_note?'<p class="small muted">Shënim: '+esc(r.review_note)+'</p>':"")+actions+'</article>';
 }).join("");
 root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Raportet me përshkrim të lirë</h3><p class="small muted">EVO i ndan automatikisht punët kontraktuale nga materiali i implementuar. Çmimet merren vetëm nga kontrata e projektit.</p>'+(html||'<p class="muted">Nuk ka ende raporte me përshkrim të lirë.</p>')+'</section>');
}

async function editProjectPosition(id){
 if(!admin())return;
 const {data,error}=await db.from('project_positions').select('*').eq('id',id).single();if(error){alert(error.message);return}
 const n=prompt('Përshkrimi',data.name);if(n===null)return;const q=prompt('Sasia e planifikuar',data.planned_quantity??'');if(q===null)return;
 const name=n.trim(),qty=q.trim()===''?null:Number(q);
 if(name.length<2||(qty!==null&&(!Number.isFinite(qty)||qty<0))){alert('Të dhënat nuk janë të vlefshme. Sasia nuk mund të jetë negative. Çmimi merret vetëm nga kontrata bazë.');return}
 const {error:ue}=await db.from('project_positions').update({name,planned_quantity:qty}).eq('id',id);
 if(ue){alert(ue.message);return}
 await openProjectWork(data.project_id)
}
async function deactivateProjectPosition(id){if(!admin()||!confirm("Hiqe nga pozicionet aktive? Historiku ruhet."))return;const {data,error}=await db.from("project_positions").update({is_active:false}).eq("id",id).select("project_id").single();if(error){alert(error.message);return}await openProjectWork(data.project_id)}
async function importLot4ToProject(){
 if(!admin())return;
 alert("Importimi i katalogut historik LOT 4 është çaktivizuar. Përdor vetëm pozicionet e lidhura me kontratën bazë.");
}
async function exportProjectCollation(projectId){
  if(!admin())return;
  const target=cache.projects.find(p=>p.id===projectId);if(String(target?.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon")){alert("Për GPON përdor kolaudimin e veçantë GPON.");return;}
  try{
   const {data:p,error}=await db.from("projects").select("*").eq("id",projectId).single();if(error)throw error;
   const [a,b]=await Promise.all([db.from("project_positions").select("*").eq("project_id",projectId).order("sort_order"),db.from("project_work_entries").select("*").eq("project_id",projectId).order("work_date")]);
   if(a.error)throw a.error;if(b.error)throw b.error;
   const ps=a.data||[],es=b.data||[];
   const contractItems=p.contract_id?await db.from("evo_contract_items").select("id,unit_price").eq("contract_id",p.contract_id):{data:[],error:null};
   if(contractItems.error)throw contractItems.error;
   const contractPriceById=new Map((contractItems.data||[]).map(x=>[x.id,Number(x.unit_price)]));
   const pm=new Map(ps.filter(x=>x.contract_item_id&&contractPriceById.has(x.contract_item_id)).map(x=>[x.id,contractPriceById.get(x.contract_item_id)]));
   const totals=new Map();es.forEach(e=>totals.set(e.project_position_id,(totals.get(e.project_position_id)||0)+Number(e.quantity)));const missingPricePositions=ps.filter(x=>x.is_active!==false&&!pm.has(x.id)).length;
   const XLSX=await installImportScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js","XLSX");
   const wb=XLSX.utils.book_new();
   const rows=[["EVONETWORK – KOLAUDIMI I PROJEKTIT"],["Projekti",p.name],["Klienti",p.client_name||""],["Lokacioni",p.location||""],["Data e eksportit",new Date().toLocaleDateString("sq-AL")],["Pozicione aktive pa çmim",missingPricePositions],[],["Kodi","Pozicioni / Përshkrimi","Kategoria","Njësia","Sasia planifikuar","Sasia realizuar","Diferenca","Çmimi për njësi (€)","Vlera e realizuar (€)"]];
   let sum=0;
   ps.forEach(x=>{const done=totals.get(x.id)||0,price=pm.has(x.id)?pm.get(x.id):null,value=price===null?"PA ÇMIM":done*price;if(price!==null)sum+=value;rows.push([x.code||"",x.name,x.category||"",x.unit||"",x.planned_quantity??"",done,x.planned_quantity!==null&&x.planned_quantity!==""?Number(x.planned_quantity)-done:"",price===null?"PA ÇMIM":price,value])});
   const sheet=XLSX.utils.aoa_to_sheet(rows);
   sheet["!cols"]=[{wch:12},{wch:55},{wch:20},{wch:12},{wch:18},{wch:18},{wch:14},{wch:20},{wch:22}];
   XLSX.utils.sheet_add_aoa(sheet,[["","","","","","","","TOTALI",sum]],{origin:-1});
   sheet["!autofilter"]={ref:"A8:I"+(rows.length-1)};
   XLSX.utils.book_append_sheet(wb,sheet,"Kolaudimi");
   const detail=[["Data","Kodi","Pozicioni","Sasia","Njësia","Lokacioni","Punëtori","Shënim"]];
   es.forEach(e=>{const pos=ps.find(x=>x.id===e.project_position_id),worker=cache.profiles.find(x=>x.id===e.worker_id);detail.push([e.work_date,pos?.code||"",pos?.name||"Pozicion joaktiv",Number(e.quantity),pos?.unit||"",e.location||"",worker?.full_name||worker?.email||"Punëtor",e.note||""])});
   const detailSheet=XLSX.utils.aoa_to_sheet(detail);detailSheet["!cols"]=[{wch:14},{wch:12},{wch:50},{wch:14},{wch:12},{wch:32},{wch:28},{wch:45}];
   XLSX.utils.book_append_sheet(wb,detailSheet,"Realizimet");
   XLSX.writeFile(wb,"Kolaudimi_"+String(p.name||"Projekt").replace(/[^a-z0-9-_]+/gi,"_")+".xlsx");
  }catch(x){alert("Eksporti Excel dështoi: "+x.message)}
 }
 async function loadDefaultContractSettings(){
 const root=$("defaultContractSettings");if(!root||!admin())return;
 root.innerHTML='<div class="card"><p class="muted">Duke lexuar kontratën aktive…</p></div>';
 try{
  const [{data:settings,error:settingsError},{data:contracts,error:contractsError}]=await Promise.all([
   db.from("evo_contract_settings").select("default_contract_id,updated_at").eq("singleton",true).maybeSingle(),
   db.from("evo_contracts").select("id,title,contract_code,status,category").eq("status","active").eq("category","Punët ndërtimore dhe profesionale").order("created_at",{ascending:false})
  ]);
  if(settingsError)throw settingsError;if(contractsError)throw contractsError;
  const active=contracts||[];
  const current=active.find(x=>x.id===settings?.default_contract_id);
  if(!settings?.default_contract_id||!current)throw new Error("Nuk u gjet kontrata aktive e parazgjedhur. Kontrollo konfigurimin e kontratës.");
  root.innerHTML='<div class="card" style="border-color:rgba(226,28,43,.55)"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h3 style="margin:0 0 6px">Kontrata automatike për projektet e reja</h3><div class="small muted">Çdo projekt i ri e merr këtë kontratë automatikisht. Projektet ekzistuese e ruajnë kontratën me të cilën janë krijuar.</div></div><span class="pill green">Aktive</span></div><form id="defaultContractForm" class="row" style="margin-top:14px;align-items:flex-end"><div class="field" style="flex:1;min-width:240px"><label for="defaultContractSelect">Kontrata e parazgjedhur</label><select id="defaultContractSelect" required>'+active.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===settings.default_contract_id?'selected':'')+'>'+esc(x.title||x.contract_code||"Kontratë pa emër")+(x.contract_code?' · '+esc(x.contract_code):'')+'</option>').join("")+'</select></div><button class="primary" type="submit">Ruaj kontratën për projektet e reja</button></form><div class="small muted" style="margin-top:8px">Aktualisht: <b>'+esc(current.title)+'</b> · '+esc(current.contract_code||"Pa kod")+'</div></div>';
  const form=$("defaultContractForm");
  form?.addEventListener("submit",async e=>{
   e.preventDefault();
   const select=$("defaultContractSelect"),button=form.querySelector('button[type="submit"]');
   if(!select||!button||select.value===settings.default_contract_id)return;
   if(!confirm("Kontrata e zgjedhur do të përdoret për projektet që krijohen nga ky moment. Projektet ekzistuese dhe historiku i tyre financiar nuk ndryshojnë. A vazhdojmë?"))return;
   button.disabled=true;button.textContent="Duke ruajtur…";
   try{
    const {data,error}=await db.rpc("evo_set_default_contract",{p_contract_id:select.value,p_note:"Ndryshuar nga paneli i projekteve në EVO"});
    if(error)throw error;
    if(!data?.success)throw new Error("Ndryshimi i kontratës nuk u konfirmua.");
    alert("Kontrata automatike u ndryshua. Projektet e reja do ta marrin kontratën e re; projektet ekzistuese mbeten të pandryshuara.");
    await refresh();go("projects");
   }catch(error){
    alert("Kontrata nuk u ndryshua: "+(error?.message||"Gabim i panjohur."));
    button.disabled=false;button.textContent="Ruaj kontratën për projektet e reja";
   }
  });
 }catch(error){
  root.innerHTML='<div class="card"><div class="notice error">Kontrata automatike nuk u ngarkua: '+esc(error?.message||error)+'</div></div>';
 }
}
function projectTable(){
 const all=(cache.projects||[]).filter(project=>project.status!=="archived").sort((a,b)=>Number(a.project_number||999999)-Number(b.project_number||999999));
 if(!all.length)return '<section class="card evo-empty-state"><span class="evo-empty-icon">▣</span><b>Nuk ka projekte të regjistruara.</b><span class="small muted">Projektet e reja do të shfaqen këtu pasi të krijohen.</span></section>';
 const active=all.filter(x=>x.status==="active"),paused=all.filter(x=>x.status==="paused"),completed=all.filter(x=>x.status==="completed"),inactive=all.filter(x=>!["active","paused"].includes(x.status));
 const date=value=>value?new Date(value).toLocaleDateString("sq-AL"):"—";
 const statusLabel={active:"Aktiv",paused:"Pezulluar",completed:"Përfunduar",archived:"Arkivuar"};
 const statusClass={active:"green",paused:"amber",completed:"",archived:""};
 const card=project=>{
  const state=project.status||"active";
  const buttons=admin()?'<button class="primary evo-project-primary" type="button" onclick="openProjectWork(\''+project.id+'\')">Hap projektin <span aria-hidden="true">→</span></button><div class="evo-project-actions"><button type="button" onclick="formProject(\''+project.id+'\')">Ndrysho</button>'+(state==="completed"?'<button type="button" onclick="reopenProject(\''+project.id+'\')">Rihap projektin</button>':(state==="active"||state==="paused"?'<button type="button" class="danger" onclick="closeProject(\''+project.id+'\')">Mbyll projektin</button>':""))+'<button type="button" class="danger" onclick="deleteProject(\''+project.id+'\')">Fshij</button></div>':"";
  return '<article class="evo-project-card card"><div class="evo-project-card-head"><span class="evo-project-number">PROJEKTI #'+esc(project.project_number??"—")+'</span><span class="pill '+(statusClass[state]||"")+'">'+esc(statusLabel[state]||state)+'</span></div><h3>'+esc(project.name||"Projekt pa emër")+'</h3><p class="evo-project-client">'+esc(project.client_name||"Pa klient të caktuar")+'</p><div class="evo-project-meta"><div><small>LOKACIONI</small><b>'+esc(project.location||"—")+'</b></div><div><small>HAPUR MË</small><b>'+date(project.opened_at||project.created_at)+'</b></div>'+(project.closed_at?'<div><small>MBYLLUR MË</small><b>'+date(project.closed_at)+'</b></div>':"")+'</div>'+(project.description?'<p class="evo-project-description">'+esc(project.description)+'</p>':"")+buttons+'</article>';
 };
 const stats='<div class="evo-project-summary"><div class="evo-project-stat"><small>Gjithsej</small><b>'+all.length+'</b></div><div class="evo-project-stat active"><small>Aktive</small><b>'+active.length+'</b></div><div class="evo-project-stat paused"><small>Pezulluar</small><b>'+paused.length+'</b></div><div class="evo-project-stat completed"><small>Të përfunduara</small><b>'+completed.length+'</b></div></div>';
 return stats+(active.length?'<section class="evo-project-section"><div class="evo-project-section-title"><h2>Projektet aktive</h2><span>'+active.length+'</span></div><div class="evo-project-grid">'+active.map(card).join("")+'</div></section>':"")+(paused.length?'<section class="evo-project-section"><div class="evo-project-section-title"><h2>Projektet e pezulluara</h2><span>'+paused.length+'</span></div><div class="evo-project-grid">'+paused.map(card).join("")+'</div></section>':"")+(inactive.length?'<section class="evo-project-section"><div class="evo-project-section-title"><h2>Projektet e përfunduara</h2><span>'+inactive.length+'</span></div><div class="evo-project-grid">'+inactive.map(card).join("")+'</div></section>':"");
}
async function loadLot4Catalog(){
 const root=$("lot4CatalogBody");if(!root)return;
 root.innerHTML='<p class="muted">Duke ngarkuar pozicionet e kontratës bazë…</p>';
 try{
  const [{data:catalog,error:catalogError},{data:settings,error:settingsError}]=await Promise.all([
   db.from("lot4_ferizaj_catalog").select("id,code,name,category,unit,quantity").eq("category","Punët ndërtimore dhe profesionale").order("code").limit(500),
   db.from("evo_contract_settings").select("default_contract_id").eq("singleton",true).maybeSingle()
  ]);
  if(catalogError)throw catalogError;if(settingsError)throw settingsError;
  const contractId=settings?.default_contract_id;
  if(!contractId)throw new Error("Nuk është caktuar kontrata bazë.");
  const catalogIds=(catalog||[]).map(x=>x.id);
  const {data:mappings,error:mappingError}=catalogIds.length?await db.from("evo_catalog_contract_mappings").select("catalog_item_id,contract_item_id").eq("contract_id",contractId).in("catalog_item_id",catalogIds):{data:[],error:null};
  if(mappingError)throw mappingError;
  const itemIds=[...new Set((mappings||[]).map(x=>x.contract_item_id).filter(Boolean))];
  const {data:items,error:itemError}=itemIds.length?await db.from("evo_contract_items").select("id,unit_price").eq("contract_id",contractId).in("id",itemIds):{data:[],error:null};
  if(itemError)throw itemError;
  const priceByItem=new Map((items||[]).map(x=>[x.id,Number(x.unit_price)]));
  const priceByCatalog=new Map((mappings||[]).map(x=>[x.catalog_item_id,priceByItem.has(x.contract_item_id)?priceByItem.get(x.contract_item_id):null]));
  cache.lot4Catalog=(catalog||[]).map(x=>({...x,contract_price:priceByCatalog.get(x.id)??null}));
  const draw=(q="")=>{
   const query=String(q||"").trim().toLocaleLowerCase("sq");
   const list=cache.lot4Catalog.filter(x=>!query||[x.code,x.name,x.unit].join(" ").toLocaleLowerCase("sq").includes(query));
   root.querySelector("#lot4Count").textContent=list.length+" / "+cache.lot4Catalog.length+" pozicione";
   root.querySelector("#lot4Rows").innerHTML=list.map(x=>'<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.unit)+'</td><td style="text-align:right">'+Number(x.quantity).toLocaleString("sq-AL")+'</td><td style="text-align:right">'+(x.contract_price==null?'<span class="muted">Pa lidhje me kontratën</span>':Number(x.contract_price).toFixed(4)+' €')+'</td></tr>').join("")||'<tr><td colspan="5">Nuk u gjet asnjë pozicion.</td></tr>';
  };
  root.innerHTML='<div class="field" style="max-width:480px;margin:12px 0"><label for="lot4Search">Kërko në pozicionet e kontratës bazë</label><input id="lot4Search" type="search" placeholder="Kodi, emri ose kategoria..." autocomplete="off"></div><div id="lot4Count" class="small muted"></div><div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Përshkrimi</th><th>Njësia</th><th>Sasia</th><th>Çmimi i kontratës bazë</th></tr></thead><tbody id="lot4Rows"></tbody></table></div>';
  root.querySelector("#lot4Search").addEventListener("input",e=>draw(e.target.value));
  draw();
 }catch(error){root.innerHTML='<div class="notice error">Pozicionet e kontratës bazë nuk u ngarkuan: '+esc(error.message||error)+'</div>';}
}
function filterPositions(value){
 const query=String(value||"").trim().toLocaleLowerCase("sq");
 const rows=document.querySelectorAll("#view .tablewrap tbody tr");
 let visible=0;
 rows.forEach(row=>{const match=!query||row.textContent.toLocaleLowerCase("sq").includes(query);row.style.display=match?"":"none";if(match)visible++;});
 let emptyRow=document.getElementById("positionSearchEmpty");
 if(!visible&&rows.length){if(!emptyRow){emptyRow=document.createElement("div");emptyRow.id="positionSearchEmpty";emptyRow.className="empty";const wrap=document.querySelector("#view .tablewrap");if(wrap)wrap.appendChild(emptyRow);}emptyRow.textContent="Nuk u gjet asnjë pozicion me këtë kërkim.";}else if(emptyRow)emptyRow.remove();
}
function positionTable(){
 if(!cache.positions.length)return empty("Katalogu është bosh.");
 const sorted=[...cache.positions].sort((a,b)=>(a.is_active===false)-(b.is_active===false)||String(a.name||"").localeCompare(String(b.name||""),"sq"));
 const rows=sorted.map(x=>'<tr><td>'+esc(x.code||"—")+'</td><td><b>'+esc(x.name)+'</b></td><td>'+esc(x.category||"—")+'</td><td>'+esc(x.unit||"—")+'</td>'+
 (admin()?"<td>"+(priceFor(x.id)==null?"—":priceFor(x.id).toFixed(2)+" €")+"</td>":"")+
 '<td>'+pill(x.is_active!==false)+'</td>'+(admin()?'<td><button type="button" class="'+(x.is_active===false?"primary":"danger")+'" onclick="togglePositionActive(\''+x.id+'\','+(x.is_active===false?'true':'false')+')">'+(x.is_active===false?"Aktivizo":"Çaktivizo")+'</button></td>':"")+'</tr>').join("");
 const cards=sorted.map(x=>'<article class="position-mobile-card"><div class="position-mobile-name">'+esc(x.name)+'</div><dl>'+
 '<div><dt>Kodi</dt><dd>'+esc(x.code||"—")+'</dd></div><div><dt>Kategoria</dt><dd>'+esc(x.category||"—")+'</dd></div><div><dt>Njësia</dt><dd>'+esc(x.unit||"—")+'</dd></div>'+
 (admin()?'<div><dt>Çmimi</dt><dd>'+(priceFor(x.id)==null?"—":priceFor(x.id).toFixed(2)+" €")+'</dd></div>':"")+
 '<div><dt>Statusi</dt><dd>'+pill(x.is_active!==false)+'</dd></div></dl>'+
 (admin()?'<div class="actions"><button type="button" class="'+(x.is_active===false?"primary":"danger")+'" onclick="togglePositionActive(\''+x.id+'\','+(x.is_active===false?'true':'false')+')">'+(x.is_active===false?"Aktivizo":"Çaktivizo")+'</button></div>':"")+'</article>').join("");
 return '<div class="position-desktop-table"><table><thead><tr><th>Kodi</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th>'+(admin()?"<th>Çmimi</th>":"")+'<th>Statusi</th>'+(admin()?"<th>Veprime</th>":"")+'</tr></thead><tbody>'+rows+'</table></div><div class="position-mobile-list">'+cards+'</div>';
}
async function togglePositionActive(id,activate){
 if(!admin()){alert("Ky veprim lejohet vetëm për administratorin.");return}
 const position=cache.positions.find(x=>x.id===id);if(!position)return;
 const detail=activate?"Pozicioni do të shfaqet përsëri në listën e punëtorëve.":"Pozicioni nuk do të shfaqet më për raportime të reja. Raportet historike dhe të dhënat financiare ruhen.";
 if(!confirm("A dëshiron ta "+(activate?"aktivizosh":"çaktivizosh")+" pozicionin “"+position.name+"”? "+detail))return;
 const result=await db.from("work_positions").update({is_active:activate}).eq("id",id);
 if(result.error){alert("Statusi nuk u ndryshua: "+result.error.message);return}
 await refresh();go("positions");
}
function workerTable(){
 const workers=cache.profiles.filter(x=>x.role==="worker").sort((a,b)=>String(a.full_name||"").localeCompare(String(b.full_name||""),"sq"));
 const active=workers.filter(x=>x.is_active!==false).length;
 const inactive=workers.length-active;
 if(!workers.length){const d=cache.workerDiagnostic||{};if(d.error)return empty("Gabim gjatë leximit të listës së punëtorëve: "+esc(d.error)+". Asnjë llogari nuk është fshirë. Ky është mesazhi real i serverit.");const detail=d.profile_count!==null&&d.profile_count!==undefined?" API lexoi "+d.profile_count+" profile dhe "+(d.worker_count??0)+" punëtorë. Rolet: "+JSON.stringify(d.role_counts||{}):" API nuk dha numër diagnostik.";return empty("Nuk ka punëtorë në listën e marrë nga API."+detail+" Kjo na tregon nëse problemi është te leximi nga databaza apo te shfaqja.");}
 return '<div class="row worker-summary" style="justify-content:space-between;margin:4px 0 14px"><span class="muted">Gjithsej: <b>'+workers.length+'</b> · Aktivë: <b>'+active+'</b> · Joaktivë: <b>'+inactive+'</b></span><span class="small muted">Llogaritë ruhen edhe kur çaktivizohen.</span></div><div class="worker-table"><table><thead><tr><th>Emri dhe mbiemri</th><th>Statusi</th><th>Veprime</th></tr></thead><tbody>'+
 workers.map(x=>'<tr><td><b>'+esc(x.full_name||"—")+'</b></td><td>'+pill(x.is_active!==false)+'</td><td><div class="actions"><button onclick="editWorker(\''+x.id+'\')">Ndrysho emrin</button><button onclick="resetWorkerPassword(\''+x.id+'\')">Ndrysho fjalëkalimin</button><button onclick="toggleWorker(\''+x.id+'\','+(x.is_active===false?'true':'false')+')">'+(x.is_active===false?"Rikthe në listë":"Hiq nga lista")+'</button><button class="danger" onclick="deleteWorker(\''+x.id+'\',\''+esc(x.full_name||"Punëtori")+'\')">Çaktivizo llogarinë</button></div></td></tr>').join("")+'</tbody></table></div>';
}
function shortWorkerPositionName(name){
 let s=String(name||"Pozicion").trim();
 const rules=[
  [/spllasjimi|splajsimi|spajsimi|splicimi/gi,"Spajs."],
  [/instalimi|instalime/gi,"Inst."],
  [/montimi|montime/gi,"Mont."],
  [/shtrirja|shtrirje/gi,"Shtr."],
  [/kabllove|kabllot|kabllo/gi,"K."],
  [/përforcuese|perforcuese/gi,"Përf."],
  [/shpërndarëse|shperndarese/gi,"Shp."],
  [/degëzuese|degezuese/gi,"Deg."],
  [/identifikimin/gi,"Ident."],
  [/vendosja/gi,"Vend."],
  [/përfundimtare|perfundimtare/gi,"Përf."],
  [/fibër optike|fiber optike/gi,"fibër opt."],
  [/fijeve në xhunta/gi,"fije në xhuntë"]
 ];
 for(const [re,rep] of rules)s=s.replace(re,rep);
 s=s.replace(/\s+/g," ").trim();
 if(s.length>46)s=s.slice(0,43).replace(/[\s,;:.\-]+$/,"")+"…";
 return s;
}

let reportArchiveFrom="",reportArchiveTo="",reportArchiveWorker="",reportArchiveQuery="";
function reportPosition(positionId){return cache.positions.find(p=>p.id===positionId)||cache.historyPositions.find(p=>p.id===positionId)||null;}
function reportArchiveHtml(){
 const workers=cache.profiles.filter(p=>p.role==="worker").sort((a,b)=>String(a.full_name||a.email||"").localeCompare(String(b.full_name||b.email||""),"sq"));
 return '<section class="card report-archive-card"><div class="report-archive-title"><div><h3>Historiku i raporteve</h3><p class="muted small">Raportet ruhen sipas datës dhe punëtorit për evidencë. Nuk përdoren si burim çmimesh për punët e reja.</p></div><span class="pill green">'+cache.reports.length+' raporte</span></div><div class="report-archive-filters"><div class="field"><label for="reportArchiveFrom">Nga data</label><input id="reportArchiveFrom" type="date" value="'+esc(reportArchiveFrom)+'" onchange="reportArchiveFrom=this.value;renderReportArchive()"></div><div class="field"><label for="reportArchiveTo">Deri më</label><input id="reportArchiveTo" type="date" value="'+esc(reportArchiveTo)+'" onchange="reportArchiveTo=this.value;renderReportArchive()"></div><div class="field"><label for="reportArchiveWorker">Punëtori</label><select id="reportArchiveWorker" onchange="reportArchiveWorker=this.value;renderReportArchive()"><option value="">Të gjithë punëtorët</option>'+workers.map(w=>'<option value="'+esc(w.id)+'" '+(reportArchiveWorker===w.id?'selected':'')+'>'+esc(w.full_name||w.email||"Punëtor")+'</option>').join("")+'</select></div><div class="field"><label for="reportArchiveQuery">Kërko projekt / pozicion</label><input id="reportArchiveQuery" type="search" value="'+esc(reportArchiveQuery)+'" placeholder="p.sh. Rahovica, ADSS..." oninput="reportArchiveQuery=this.value;renderReportArchive()"></div></div><div class="report-archive-quick"><button type="button" onclick="setReportArchiveRange(7)">7 ditët e fundit</button><button type="button" onclick="setReportArchiveRange(30)">30 ditët e fundit</button><button type="button" onclick="clearReportArchiveFilters()">Pastro filtrat</button></div><div id="reportArchiveResults" aria-live="polite"></div></section>';
}
function reportArchiveToday(){
 return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
function setReportArchiveRange(days){
 const end=reportArchiveToday(),d=new Date(end+"T12:00:00+01:00");d.setDate(d.getDate()-Math.max(0,days-1));
 reportArchiveFrom=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 reportArchiveTo=end;renderReportArchive();
}
function clearReportArchiveFilters(){reportArchiveFrom="";reportArchiveTo="";reportArchiveWorker="";reportArchiveQuery="";renderReportArchive()}
function renderReportArchive(){
 const root=document.getElementById("reportArchiveResults");if(!root)return;
 const q=reportArchiveQuery.trim().toLocaleLowerCase("sq");
 const filtered=cache.reports.filter(r=>{
  const date=String(r.report_date||"");
  if(reportArchiveFrom&&date<reportArchiveFrom)return false;
  if(reportArchiveTo&&date>reportArchiveTo)return false;
  if(reportArchiveWorker&&r.worker_id!==reportArchiveWorker)return false;
  if(q){
   const worker=cache.profiles.find(p=>p.id===r.worker_id),project=cache.projects.find(p=>p.id===r.project_id);
   const details=cache.items.filter(i=>i.report_id===r.id).map(i=>reportPosition(i.position_id)?.name||"").join(" ");
   const intelligenceDetails=cache.intelligenceItems.filter(i=>i.report_id===r.id).map(i=>i.item_name||i.source_text||"").join(" ");
   const hay=[worker?.full_name,worker?.email,project?.name,r.description,details,intelligenceDetails,r.report_date].join(" ").toLocaleLowerCase("sq");
   if(!hay.includes(q))return false;
  }
  return true;
 }).sort((a,b)=>String(b.report_date||"").localeCompare(String(a.report_date||""))||String(b.created_at||"").localeCompare(String(a.created_at||"")));
 root.innerHTML='<div class="report-archive-result-head"><b>'+filtered.length+' raport(e) të gjetura</b><span class="small muted">'+(reportArchiveFrom||"Fillimi")+' – '+(reportArchiveTo||"Sot")+'</span></div>'+reportTable(filtered);
}
function reportUnitKey(value){
 const unit=String(value||"").normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").trim().toLocaleLowerCase("sq");
 if(["m","meter","metra","metre","meters"].includes(unit))return "m";
 if(["m3","meter kub","metra kub","meterkub","metrakub"].includes(unit))return "m3";
 if(["m2","meter katror","metra katror","meterkatror","metrakatror"].includes(unit))return "m2";
 if(["kg","kilogram","kilograme"].includes(unit))return "kg";
 if(["ore","hour","hours","h"].includes(unit))return "ore";
 if(["konsumator","konsumatore","klient","kliente","customer","ont","cpe","stb","gpon","drop"].includes(unit))return "konsumator";
 if(["cope","copa","pcs","pc","njesi","njësi"].includes(unit))return "cope";
 if(["fije","fiber","fibers","fibre","fibra","f"].includes(unit))return "fije";
 return unit;
}
function reportTable(list){
 if(!list.length)return empty("Nuk ka raporte ende.");
 return '<div class="report-list"><table class="report-table"><thead><tr><th>Data</th><th>Punëtori</th><th>Projekti</th><th>Përshkrimi / pozicionet</th><th>Statusi</th><th>Veprime</th></tr></thead><tbody>'+
 list.map(r=>{
  const items=cache.items.filter(i=>i.report_id===r.id);
  const intelligence=cache.intelligenceItems.filter(i=>i.report_id===r.id).sort((a,b)=>Number(a.line_no)-Number(b.line_no));
  const unresolved=intelligence.filter(i=>i.match_status==="needs_review");
  const project=cache.projects.find(p=>p.id===r.project_id);
  const worker=cache.profiles.find(p=>p.id===r.worker_id);
  const detail=items.map(i=>{const p=reportPosition(i.position_id);const rawName=p?.name||"Pozicion";const shownName=admin()?rawName:shortWorkerPositionName(rawName);return shownName+": "+i.quantity+" "+(i.unit||p?.unit||"");}).join("; ");
  const intelligenceHtml=intelligence.length?'<details class="small" style="margin-top:6px"><summary>Analiza EVO · '+intelligence.length+' rreshta</summary><div style="display:grid;gap:8px;margin-top:8px">'+intelligence.map(line=>{
   const label=line.item_type==="material"?"Material · pa faturim":line.match_status==="needs_review"?"Kërkon kontroll":"Punë e lidhur me kontratën";
   const qty=line.quantity==null?"":String(line.quantity)+" "+String(line.unit||"");
   const price=line.line_total==null?"":' · '+Number(line.line_total).toLocaleString("sq-AL",{style:"currency",currency:"EUR"});
   const reason=({indoor_only_residential_buildings:"Indoor lejohet vetëm në projektet banesore.",contract_price_missing:"Çmimi kontraktual mungon.",cable_operation_or_fiber_range_missing:"Duhet sqaruar lloji i vendosjes ose numri i fijeve."}[line.match_reason]||"Kontrollo lidhjen me pozicionin e kontratës.");
   const options=cache.positions.filter(p=>p.is_active!==false&&reportUnitKey(p.unit)===reportUnitKey(line.unit)).map(p=>'<option value="'+esc(p.id)+'" '+(line.matched_position_id===p.id?'selected':'')+'>'+esc((p.code?p.code+" · ":"")+p.name)+'</option>').join("");
   const resolver=admin()&&line.match_status==="needs_review"&&line.quantity!=null&&line.unit?'<div class="actions" style="display:flex;flex-wrap:wrap;gap:6px"><select id="evoResolvePosition_'+esc(line.id)+'" aria-label="Pozicioni i kontratës" style="max-width:340px"><option value="">Zgjidh pozicionin e kontratës…</option>'+options+'</select><button type="button" onclick="resolveWorkReportIntelligenceItem(\''+esc(line.id)+'\',false)">Lidhe me kontratën</button><button type="button" class="secondary" onclick="resolveWorkReportIntelligenceItem(\''+esc(line.id)+'\',true)">Shëno material</button></div>':"";
   return '<div style="border-top:1px solid var(--border,#333);padding-top:7px"><div><b>'+esc(line.item_name||line.source_text||"Rresht")+'</b> · '+esc(qty)+' · '+esc(label)+esc(price)+'</div>'+(line.match_status==="needs_review"?'<div class="muted">'+esc(reason)+'</div>':"")+resolver+'</div>';
  }).join("")+'</div></details>':"";
  const rawDescription=r.description?'<div class="small muted">Raporti origjinal: '+esc(r.description)+'</div>':"";
  const reviewNote=admin()&&r.review_note?'<div class="small muted">'+esc(r.review_note)+'</div>':"";
  const total=admin()&&r.calculated_total!=null?'<div class="small"><b>Vlera e kalkuluar: '+Number(r.calculated_total).toLocaleString("sq-AL",{style:"currency",currency:"EUR"})+'</b></div>':"";
  const unresolvedNote=admin()&&unresolved.length?'<div class="small" style="color:var(--warning,#d97706)">Nuk mund të miratohet: '+unresolved.length+' rreshta presin klasifikim.</div>':"";
  const legacyUnmapped=items.filter(i=>!i.contract_item_id).length;
  const legacyUnpriced=items.filter(i=>i.unit_price==null).length;
  const legacyAudit=admin()&&r.status==="approved"&&(r.calculated_total==null||legacyUnmapped||legacyUnpriced)?'<div class="small muted">Audit financiar i nevojshëm: '+(legacyUnmapped?legacyUnmapped+' pozicione pa lidhje kontraktuale; ':"")+(legacyUnpriced?legacyUnpriced+' pozicione pa çmim; ':"")+(r.calculated_total==null?'totali mungon; ':"")+'të dhënat nuk janë ndryshuar.</div>':"";
  const reviewActions=admin()&&r.status==="pending"&&!unresolved.length?'<button onclick="reviewReport(\''+r.id+'\',\'approved\')">Mirato</button><button class="danger" onclick="reviewReport(\''+r.id+'\',\'rejected\')">Refuzo</button>':"";
  return '<tr class="report-row"><td data-label="Data">'+esc(r.report_date||"—")+'</td><td data-label="Punëtori">'+esc(worker?.full_name||worker?.email||"—")+'</td><td data-label="Projekti">'+esc(project?.name||"—")+'</td><td data-label="Përshkrimi / pozicionet" class="report-detail">'+(detail?'<div>'+esc(detail)+'</div>':"")+rawDescription+intelligenceHtml+total+reviewNote+unresolvedNote+legacyAudit+'</td><td data-label="Statusi">'+pill(r.status||"pending")+'</td><td data-label="Veprime"><div class="actions">'+reviewActions+'</div></td></tr>';
 }).join("")+'</tbody></table></div>';
}

async function resolveWorkReportIntelligenceItem(itemId,asMaterial){
 if(!admin()){alert("Vetëm administratori mund t’i klasifikojë rreshtat.");return}
 const line=cache.intelligenceItems.find(item=>item.id===itemId);
 if(!line||line.match_status!=="needs_review"){alert("Rreshti nuk është më në pritje të klasifikimit. Rifresko raportet.");return}
 const positionId=asMaterial?null:document.getElementById("evoResolvePosition_"+itemId)?.value||"";
 if(!asMaterial&&!positionId){alert("Zgjidh pozicionin përkatës nga kontrata.");return}
 const question=asMaterial
  ?"Konfirmo që ky rresht është material dhe nuk duhet të faturohet si punë."
  :"EVO do ta lidhë këtë rresht me pozicionin dhe çmimin e kontratës aktive. Vazhdon?";
 if(!confirm(question))return;
 const ok=await adminAction({action:"resolve_work_report_intelligence_item",item_id:itemId,position_id:positionId,as_material:!!asMaterial});
 if(ok)alert(asMaterial?"Rreshti u klasifikua si material pa çmim pune.":"Rreshti u lidh me pozicionin dhe çmimin e kontratës.");
}

async function saveReportItemPrice(itemId){
 if(!admin()){alert("Vetëm administratori mund ta plotësojë çmimin.");return}
 const input=document.getElementById("reportItemPrice_"+itemId);
 const value=Number(input?.value);
 if(!input||input.value.trim()===""||!Number.isFinite(value)||value<0){alert("Shëno një çmim të vlefshëm.");return}
 if(!confirm("Ky çmim do të ruhet vetëm në këtë pozicion të raportit. Katalogu zyrtar nuk ndryshon. Vazhdon?"))return;
 try{
  const {data}=await db.auth.getSession();
  const token=data?.session?.access_token;
  if(!token)throw new Error("Sesioni skadoi. Hyr përsëri.");
  const response=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({action:"set_report_item_price",item_id:itemId,unit_price:value})});
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||"Çmimi nuk u ruajt.");
  await refresh();
  const reportId=cache.items.find(x=>x.id===itemId)?.report_id;
  if(reportId)showRecentReport(reportId);
  alert("Çmimi u ruajt vetëm në këtë raport.");
 }catch(error){alert(error?.message||"Gabim gjatë ruajtjes së çmimit.");}
}
function showRecentReport(id){
 const r=cache.reports.find(x=>x.id===id);
 if(!r){alert("Raporti nuk u gjet. Rifresko listën dhe provo përsëri.");return}
 const items=cache.items.filter(i=>i.report_id===r.id);
 const project=cache.projects.find(p=>p.id===r.project_id);
 const worker=cache.profiles.find(p=>p.id===r.worker_id);
 const rows=items.map(i=>{const p=reportPosition(i.position_id);return '<div class="evo-report-modal-item"><b>'+esc(p?.name||"Pozicion")+'</b><div class="muted small">'+esc(String(i.quantity??"—"))+' '+esc(i.unit||p?.unit||"")+'</div><div class="small muted">Çmimi për raportet e reja merret nga kontrata bazë. Vlera historike e këtij raporti nuk ndryshohet.</div></div>'}).join("");
 document.getElementById("evoRecentReportModal")?.remove();
 const modal=document.createElement("div");modal.id="evoRecentReportModal";modal.className="evo-report-modal";
 modal.innerHTML='<section class="evo-report-modal-panel" role="dialog" aria-modal="true" aria-labelledby="evoRecentReportTitle"><div class="evo-report-modal-head"><div><h3 id="evoRecentReportTitle">Detajet e raportit</h3><div class="muted small">'+esc(r.report_date||"—")+' · '+esc(project?.name||"Pa projekt")+'</div></div><button type="button" aria-label="Mbyll" id="evoRecentReportClose">✕</button></div><div class="recent-report-worker"><span>PUNËTORI</span><b>'+esc(worker?.full_name||worker?.email||"—")+'</b></div><div><b>Statusi:</b> '+pill(r.status||"pending")+'</div><h4>Pozicionet e realizuara</h4><div class="evo-report-modal-items">'+(rows||'<p class="muted">Nuk ka pozicione të regjistruara.</p>')+'</div>'+(r.description?'<h4>Përshkrimi / shënimi</h4><p>'+esc(r.description)+'</p>':"")+'<div class="evo-report-modal-actions">'+(admin()&&r.status==="pending"?'<button type="button" class="primary" id="evoRecentApprove">Mirato raportin</button><button type="button" class="danger" id="evoRecentReject">Refuzo raportin</button>':"")+'<button type="button" id="evoRecentReportDone">Mbyll</button></div></section>';
 document.body.appendChild(modal);
 const close=()=>modal.remove();
 modal.querySelector("#evoRecentReportClose").onclick=close;modal.querySelector("#evoRecentReportDone").onclick=close;
 modal.addEventListener("click",e=>{if(e.target===modal)close()});
 modal.querySelector("#evoRecentApprove")?.addEventListener("click",()=>reviewRecentReport(id,"approved"));
 modal.querySelector("#evoRecentReject")?.addEventListener("click",()=>reviewRecentReport(id,"rejected"));
}
function reviewRecentReport(id,statusValue){
 document.getElementById("evoRecentReportModal")?.remove();
 reviewReport(id,statusValue);
}
function recentReportCards(list){
 if(!list.length)return empty("Nuk ka raporte të fundit.");
 return '<div class="recent-reports">'+list.map(r=>{
  const items=cache.items.filter(i=>i.report_id===r.id);
  const project=cache.projects.find(p=>p.id===r.project_id);
  const worker=cache.profiles.find(p=>p.id===r.worker_id);
  const detail=items.map(i=>{const p=reportPosition(i.position_id);return (p?.name||"Pozicion")+": "+i.quantity+" "+(i.unit||p?.unit||"");}).join(" • ");
  const actions='<div class="recent-report-actions"><button type="button" onclick="showRecentReport(\''+r.id+'\')">Lexo raportin</button>'+(admin()&&r.status==="pending"?'<button type="button" class="primary" onclick="reviewRecentReport(\''+r.id+'\',\'approved\')">Mirato</button><button type="button" class="danger" onclick="reviewRecentReport(\''+r.id+'\',\'rejected\')">Refuzo</button>':"")+'</div>';
  return '<article class="recent-report"><div class="recent-report-head"><div><div class="recent-report-date">'+esc(r.report_date||"—")+'</div><div class="recent-report-project">'+esc(project?.name||"Pa projekt")+'</div></div>'+pill(r.status||"pending")+'</div><div class="recent-report-worker"><span>PUNËTORI</span><b>'+esc(worker?.full_name||worker?.email||"—")+'</b></div><div class="recent-report-detail">'+esc(detail||r.description||"Pa përshkrim")+'</div>'+actions+'</article>';
 }).join("")+'</div>';
}


async function renderProjectSubprojectManagement(){
 const root=$("projectSubprojectManagement");if(!root||!admin())return;
 const projects=(cache.projects||[]).filter(p=>p.status==="active");
 const {data:rows,error}=await db.from("evo_project_subprojects").select("id,project_id,name,location_aliases,is_active").order("name");
 if(error){root.innerHTML='<div class="card">'+msg("Nënprojektet nuk u ngarkuan: "+error.message,"error")+'</div>';return;}
 const opts=projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("");
 root.innerHTML='<section class="card"><h3>Menaxhimi i nënprojekteve</h3><p class="small muted">Nënprojektet ndajnë raportet dhe intervenimet sipas lokacionit. Çaktivizimi nuk fshin historikun.</p><form id="evoSubprojectForm" class="formgrid"><div class="field"><label>Projekti *</label><select name="project_id" required>'+opts+'</select></div><div class="field"><label>Nënprojekti / lokacioni *</label><input name="name" required maxlength="160"></div><div class="field full"><label>Emra alternativë (me presje)</label><input name="aliases" maxlength="1000" placeholder="Talinoc, Talinovc"></div><button class="primary">Shto nënprojektin</button><div id="evoSubprojectFeedback" class="field full"></div></form><div class="tablewrap"><table><thead><tr><th>Projekti</th><th>Nënprojekti</th><th>Emra alternativë</th><th>Statusi</th><th></th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(projects.find(p=>p.id===x.project_id)?.name||"—")+'</td><td>'+esc(x.name)+'</td><td>'+esc((x.location_aliases||[]).join(", "))+'</td><td>'+(x.is_active?"Aktiv":"Joaktiv")+'</td><td>'+(x.is_active?'<button type="button" class="danger" data-subproject-disable="'+x.id+'">Çaktivizo</button>':"—")+'</td></tr>').join("")+'</tbody></table></div></section>';
 const form=$("evoSubprojectForm");
 form.onsubmit=async e=>{e.preventDefault();const d=new FormData(form),name=String(d.get("name")||"").trim(),projectId=String(d.get("project_id")||"");const aliases=[...new Set([name,...String(d.get("aliases")||"").split(",").map(x=>x.trim()).filter(Boolean)])];const normalized=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/[^a-z0-9]+/g," ").trim();if(name.length<2)return alert("Emri duhet të ketë së paku 2 karaktere.");const b=form.querySelector("button");b.disabled=true;try{const {error}=await db.from("evo_project_subprojects").insert({project_id:projectId,name,normalized_name:normalized,location_aliases:aliases,created_by:session.user.id});if(error)throw error;await renderProjectSubprojectManagement()}catch(x){$("evoSubprojectFeedback").innerHTML=msg(x.message,"error");b.disabled=false}};
 root.querySelectorAll("[data-subproject-disable]").forEach(b=>b.onclick=async()=>{if(!confirm("Çaktivizo nënprojektin? Historiku mbetet i paprekur."))return;const {error}=await db.from("evo_project_subprojects").update({is_active:false,updated_at:new Date().toISOString()}).eq("id",b.dataset.subprojectDisable);if(error)alert(error.message);else await renderProjectSubprojectManagement()});
}

function formProject(projectId=null){
 const project=projectId?cache.projects.find(p=>p.id===projectId):null;
 const val=k=>esc(project?.[k]||"");
 $("projectform").innerHTML='<div class="card"><h3>'+(project?"Ndrysho projektin":"Projekt i ri")+'</h3><form id="fproject" class="formgrid"><div class="field"><label>Emri i projektit *</label><input name="name" required maxlength="160" value="'+val("name")+'" placeholder="Zgjerimi GPON – Talinoc"></div><div class="field"><label>Klienti</label><input name="client_name" maxlength="160" value="'+val("client_name")+'" placeholder="Vala / IPKO / tjetër"></div><div class="field"><label>Lokacioni</label><input name="location" maxlength="200" value="'+val("location")+'" placeholder="Fshati / zona"></div><div class="field"><label>Statusi</label><select name="status"><option value="active" '+(project?.status==="active"||!project?"selected":"")+'>Aktiv</option><option value="paused" '+(project?.status==="paused"?"selected":"")+'>Pezulluar</option><option value="completed" '+(project?.status==="completed"?"selected":"")+'>Përfunduar</option></select></div><div class="field full"><label>Përshkrimi</label><textarea name="description" maxlength="2000">'+val("description")+'</textarea></div><div class="field"><button class="primary" type="submit">'+(project?"Ruaj ndryshimet":"Ruaj projektin")+'</button> <button type="button" onclick="go(\'projects\')">Anulo</button></div></form></div>';
 const form=$("fproject");
 $("projectform")?.scrollIntoView({behavior:"smooth",block:"start"});
 form.querySelector('input[name="name"]')?.focus({preventScroll:true});
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type="submit"]');
  if(!button||button.disabled)return;
  const values=new FormData(form);
  const payload={name:String(values.get("name")||"").trim(),client_name:String(values.get("client_name")||"").trim()||null,location:String(values.get("location")||"").trim()||null,status:String(values.get("status")||"active"),description:String(values.get("description")||"").trim()||null};
  if(payload.name.length<2){alert("Emri i projektit duhet të ketë së paku 2 karaktere.");return}
  const norm=value=>String(value||"").trim().toLocaleLowerCase("sq");
  const duplicate=cache.projects.find(p=>p.id!==project?.id&&norm(p.name)===norm(payload.name)&&norm(p.location)===norm(payload.location));
  if(duplicate){alert("Ekziston tashmë projekti “"+duplicate.name+"” në këtë lokacion. Hape projektin ekzistues për të shtuar raportet e reja.");return}
  button.disabled=true;button.textContent="Duke ruajtur...";
  try{
   if(project){
    const {data:updated,error}=await db.from("projects").update(payload).eq("id",project.id).select("id").maybeSingle();
    if(error)throw error;
    if(!updated)throw new Error("Projekti nuk u ndryshua. Kontrollo hyrjen si administrator dhe lejet e projektit.");
   }else{
    const {error}=await db.from("projects").insert(payload);
    if(error)throw error;
   }
   await refresh();go("projects");
  }catch(error){alert("Projekti nuk u ruajt: "+(error?.message||"Gabim i panjohur."))}
  finally{if(button.isConnected){button.disabled=false;button.textContent=project?"Ruaj ndryshimet":"Ruaj projektin"}}
 };
}
async function closeProject(id){
 const project=cache.projects.find(p=>p.id===id);if(!project)return;
 if(!confirm("Mbyllja finale e projektit "+project.name+" fillon me kolaudimin. EVO do të përgatisë Excel-in zyrtar; vetëm pas eksportit dhe kontrollit të kontratës do të mbyllet projekti. Vazhdon?"))return;
 window.__evoCloseAfterExportProjectId=id;
 window.__evoCloseoutProjectId=id;
 window.__evoCloseoutExportedProjectId=null;
 financeSection="settlement";
 go("finances");
}
async function reopenProject(id){
 const project=cache.projects.find(p=>p.id===id);if(!project)return;
 if(!confirm("A dëshiron ta rihapësh projektin “"+project.name+"”? Numri rendor dhe historiku ruhen."))return;
 const {data,error}=await db.from("projects").update({status:"active"}).eq("id",id).select("id").maybeSingle();
 if(error||!data){alert("Projekti nuk u rihap: "+(error?.message||"Ndryshimi nuk u konfirmua."));return}
 await refresh();go("projects");
}
async function toggleProject(id,active){
 const {error}=await db.from("projects").update({status:active?"active":"paused"}).eq("id",id);
 if(error){alert("Statusi i projektit nuk u ndryshua: "+error.message);return}
 await refresh();go("projects");
}
async function deleteProject(id){
 const project=cache.projects.find(p=>p.id===id);if(!project)return;
 if(!confirm("A dëshiron ta fshish projektin '"+(project.name||"")+"'?"))return;
 const {count,error:countError}=await db.from("work_reports").select("id",{count:"exact",head:true}).eq("project_id",id);
 if(countError){alert("Nuk u verifikua historiku i projektit. Për siguri nuk u fshi.");return}
 if((count||0)>0){
  const archive=confirm("Ky projekt ka "+count+" raport(e) pune. Për të ruajtur historikun, projekti nuk mund të fshihet fizikisht. Dëshiron ta heqësh nga paneli? Projekti do të arkivohet dhe raportet historike do të mbeten të paprekura.");
  if(!archive)return;
  const {data:updated,error}=await db.from("projects").update({status:"archived"}).eq("id",id).select("id").maybeSingle();
  if(error){alert("Projekti nuk u arkivua: "+error.message);return}
  if(!updated){alert("Projekti nuk u arkivua. Kontrollo hyrjen si administrator.");return}
  await refresh();go("projects");alert("Projekti u hoq nga paneli dhe u arkivua. "+count+" raportet historike u ruajtën.");
  return;
 }
 const {error}=await db.from("projects").delete().eq("id",id);
 if(error){alert("Projekti nuk u fshi: "+error.message);return}
 await refresh();go("projects");
}
function formPosition(){
 $("positionform").innerHTML='<div class="card"><h3>Pozicion i ri në katalog</h3><form id="fpos" class="formgrid"><div class="field"><label>Kodi</label><input name="code" placeholder="p.sh. GPON-001"></div><div class="field"><label>Emri i pozicionit *</label><input name="name" required maxlength="160"></div><div class="field"><label>Kategoria</label><input name="category" maxlength="80"></div><div class="field"><label>Njësia</label><input name="unit" maxlength="40" placeholder="m, copë, fibër, instalim"></div><div class="field full"><label>Përshkrimi</label><textarea name="description" maxlength="1000"></textarea></div><div class="field"><button class="primary" type="submit">Ruaj pozicionin</button></div></form></div>';
 const form=$("fpos");
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type="submit"]');
  if(button.disabled)return;
  const f=new FormData(form),name=String(f.get("name")||"").trim();
  if(!name){alert("Shkruaj emrin e pozicionit.");return}
  const payload={name,code:String(f.get("code")||"").trim()||null,category:String(f.get("category")||"").trim()||null,unit:String(f.get("unit")||"").trim()||null,description:String(f.get("description")||"").trim()||null,is_active:true};
  button.disabled=true;button.textContent="Duke ruajtur…";
  try{
   const {error}=await db.from("work_positions").insert(payload);
   if(error){alert(error.code==="23505"?"Ky pozicion ose kod ekziston në katalog.":error.message);return}
   await refresh();go("positions");
  }catch(err){alert("Gabim gjatë ruajtjes së pozicionit: "+(err?.message||String(err)))}
  finally{button.disabled=false;button.textContent="Ruaj pozicionin"}
 };
}

function openEvoQueueDb(){
 return new Promise((resolve,reject)=>{
  if(!("indexedDB" in window)){reject(new Error("IndexedDB nuk mbështetet"));return}
  const request=indexedDB.open(evoQueueDbName,1);
  request.onupgradeneeded=()=>{const database=request.result;if(!database.objectStoreNames.contains("reports"))database.createObjectStore("reports",{keyPath:"client_submission_id"})};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("Nuk u hap ruajtja lokale"));
 });
}
async function readEvoReportQueue(){
 const legacyOwnerId=session?.user?.id||null;
 const legacyQueueKey=legacyOwnerId?"evo_pending_reports_v1:"+legacyOwnerId:null;
 try{
  const database=await openEvoQueueDb();
  const records=await new Promise((resolve,reject)=>{
   const tx=database.transaction("reports","readonly"),request=tx.objectStore("reports").getAll();
   request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error);
  });
  database.close();
  // Migrate reports queued by older app versions from localStorage into IndexedDB.
  let legacy=[];try{const parsed=JSON.parse(legacyQueueKey?localStorage.getItem(legacyQueueKey)||"[]":"[]");if(Array.isArray(parsed))legacy=parsed}catch(_){}
  if(legacy.length){
   // The legacy localStorage key is scoped to the signed-in user, so its
   // entries can safely inherit that owner while migrating into IndexedDB.
   legacy=legacy.map(entry=>({...entry,queued_by_user_id:entry.queued_by_user_id||legacyOwnerId}));
   await saveEvoReportQueue([...records,...legacy],legacyOwnerId);
   try{if(legacyQueueKey)localStorage.removeItem(legacyQueueKey)}catch(_){}
   return await readEvoReportQueue();
  }
  return records;
 }catch(error){
  console.warn("[EVO offline queue] IndexedDB unavailable; using localStorage fallback.",error);
  try{const q=JSON.parse(legacyQueueKey?localStorage.getItem(legacyQueueKey)||"[]":"[]");return Array.isArray(q)?q.map(entry=>({...entry,queued_by_user_id:entry.queued_by_user_id||legacyOwnerId})):[]}catch(_){return[]}
 }
}
async function saveEvoReportQueue(q,queueOwnerId=session?.user?.id||null){
 const ownerId=queueOwnerId;
 const ownerQueueKey=ownerId?"evo_pending_reports_v1:"+ownerId:null;
 try{
  const database=await openEvoQueueDb();
  await new Promise((resolve,reject)=>{
   const tx=database.transaction("reports","readwrite"),store=tx.objectStore("reports");
   store.clear();for(const entry of q)store.put(entry);
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Ruajtja lokale u ndërpre"));
  });
  database.close();
  try{if(ownerQueueKey)localStorage.removeItem(ownerQueueKey)}catch(_){}
 }catch(error){
  console.error("[EVO offline queue storage]",error);
  try{if(ownerQueueKey)localStorage.setItem(ownerQueueKey,JSON.stringify(q.filter(entry=>entry.queued_by_user_id===ownerId)))}
  catch(fallbackError){throw new Error("Raporti nuk u ruajt në këtë pajisje. Mos e mbyll faqen; provo përsëri pasi të lirohet hapësira.")}
 }
}
async function enqueueEvoReport(payload){
 const ownerId=session?.user?.id;
 if(!ownerId)throw new Error("Sesioni mungon; raporti nuk u vendos në radhën offline.");
 const q=await readEvoReportQueue();
 if(session?.user?.id!==ownerId)throw new Error("Llogaria ndryshoi gjatë ruajtjes. Hyr përsëri dhe provo sinkronizimin.");
 if(!q.some(x=>x.client_submission_id===payload.client_submission_id&&x.queued_by_user_id===ownerId)){
  let draftSavedAt=null;try{draftSavedAt=JSON.parse(localStorage.getItem("evo_work_report_draft_v1:"+ownerId)||"null")?.saved_at||null}catch(_){}
  q.push({client_submission_id:payload.client_submission_id,payload,queued_by_user_id:ownerId,draft_saved_at:draftSavedAt,queued_at:new Date().toISOString()});
  await saveEvoReportQueue(q,ownerId);
 }
}
async function flushEvoReportQueue(){
 const ownerId=session?.user?.id;
 if(!ownerId||!navigator.onLine||window.__evoQueueSyncing)return;
 window.__evoQueueSyncing=true;
 try{
  const allQueued=await readEvoReportQueue();
  if(session?.user?.id!==ownerId)return;
  const q=allQueued.filter(entry=>entry.queued_by_user_id===ownerId);
  const unassigned=allQueued.filter(entry=>!entry.queued_by_user_id);
  if(unassigned.length&&page==="reports"){
   const fb=$("reportFeedback");
   if(fb)fb.innerHTML='<div class="notice" role="status">'+unassigned.length+' raport(e) të vjetra offline nuk kanë pronar të identifikueshëm. Për siguri nuk dërgohen automatikisht; kërko verifikim manual.</div>';
  }
  if(!q.length)return;
  const {data,error}=await db.auth.getSession();if(error||!data?.session?.access_token||data.session.user?.id!==ownerId)return;
  let sent=0;
  for(const entry of q){
   try{
    const response=await fetch("/api/reports",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(entry.payload)});
    const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{}}catch(_){}
    if(!response.ok||!result.ok||!result.report_id){console.warn("[EVO offline queue] Sinkronizimi u ndal; raporti mbetet në radhë.",response.status,result.error||"Pa konfirmim");break}
    const left=(await readEvoReportQueue()).filter(x=>!(x.client_submission_id===entry.client_submission_id&&x.queued_by_user_id===ownerId));await saveEvoReportQueue(left,ownerId);
    try{const draftKey="evo_work_report_draft_v1:"+ownerId;const currentDraft=JSON.parse(localStorage.getItem(draftKey)||"null");if(entry.draft_saved_at&&currentDraft?.saved_at===entry.draft_saved_at)localStorage.removeItem(draftKey)}catch(_){}
    sent++;
   }catch(error){console.warn("[EVO offline queue] Lidhja u ndërpre; raporti mbetet në radhë.",error);break}
  }
  if(sent){const fb=$("reportFeedback");if(fb)fb.innerHTML='<div class="notice success" role="status">'+sent+' raport(e) u sinkronizuan me sukses.</div>';if(page==="reports")await refresh()}
 }finally{window.__evoQueueSyncing=false}
}
if(!window.__evoQueueOnlineBound){window.__evoQueueOnlineBound=true;window.addEventListener("online",()=>flushEvoReportQueue())}

async function formReport(){
 const reportForm=$("reportform");
 if(!reportForm)return;
 reportForm.innerHTML=msg("Duke ngarkuar projektet...","info");
 let optionsWarning="";
 try{
  const {data:authState,error:sessionError}=await db.auth.getSession();
  if(sessionError||!authState?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
  const optionsResponse=await fetch("/api/reports",{method:"GET",cache:"no-store",headers:{"Authorization":"Bearer "+authState.session.access_token}});
  const options=await optionsResponse.json().catch(()=>({}));
  if(!optionsResponse.ok||!options.ok)throw new Error(options.error||"Lista e projekteve nuk u ngarkua.");
  cache.projects=options.projects||[];
  cache.positions=options.positions||[];cache.subprojects=options.subprojects||[];
  try{localStorage.setItem("evo_report_options_v1:"+session.user.id,JSON.stringify({projects:cache.projects,positions:cache.positions,subprojects:cache.subprojects,saved_at:new Date().toISOString()}))}catch(_){}
 }catch(error){
  let restored=false;
  try{
   const saved=JSON.parse(localStorage.getItem("evo_report_options_v1:"+session.user.id)||"null");
   if(saved&&Array.isArray(saved.projects)){cache.projects=saved.projects;if(Array.isArray(saved.positions))cache.positions=saved.positions;if(Array.isArray(saved.subprojects))cache.subprojects=saved.subprojects;restored=true}
  }catch(_){}
  if(!restored&&!cache.projects.length)optionsWarning="Lista e projekteve nuk u ngarkua. Mund ta përshkruash projektin në raport; EVO do të provojë ta identifikojë.";
  else if(!navigator.onLine)optionsWarning="Je jashtë internetit. Raporti ruhet në telefon dhe dërgohet automatikisht kur rikthehet lidhja.";
  console.warn("[EVO report options]",error);
 }
 const projects=cache.projects.filter(p=>p.status==="active");
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 const projectOpts=projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+(p.location?" — "+esc(p.location):"")+'</option>').join("");const subprojectOpts='<option value="">EVO ta identifikojë nga lokacioni</option>'+((cache.subprojects||[]).map(s=>'<option value="'+esc(s.id)+'" data-project="'+esc(s.project_id)+'">'+esc(s.name)+'</option>').join(""));
 reportForm.innerHTML='<div class="card"><h3>Raport i ri i punës</h3><p class="small muted">Mund të dërgosh disa raporte gjatë së njëjtës ditë. Shkruaje punën me fjalët e tua, ashtu si e ke kryer në terren.</p><form id="fr" class="formgrid" novalidate><div class="field"><label>Projekti (opsional)</label><select name="project_id"><option value="">EVO ta identifikojë nga raporti</option>'+projectOpts+'</select><small class="muted">Zgjidhe nëse dëshiron ta caktosh vetë projektin.</small></div><div class="field"><label>Nënprojekti / lokacioni</label><select name="project_subproject_id">'+subprojectOpts+'</select><small class="muted">Në paqartësi, EVO të kërkon zgjedhjen.</small></div><div class="field"><label>Data e punës *</label><input type="date" name="report_date" value="'+today+'" required></div><div class="field full"><label>Lexo dokumentin e punës (opsionale)</label><input id="workReportDocumentFile" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,application/pdf,image/*"><div class="row"><button type="button" id="workReportDocumentRead">Plotëso raportin nga dokumenti</button></div><div id="workReportDocumentStatus" class="small muted">EVO nxjerr tekstin si propozim. Kontrolloje para dërgimit.</div></div><div class="field full"><label>Raporti i punës *</label><textarea name="description" maxlength="5000" minlength="3" placeholder="Shembull: Sot kemi shtrirë 1800 m FLET 12 fije në Rahovicë, montuar 5 FDB, bërë 5 fije spajsim dhe vendosur 58 fundore." required></textarea></div><div class="field full"><p class="small muted">Nuk ke nevojë të zgjedhësh pozicione, njësi të katalogut ose çmime. EVO i analizon raportin, projektin dhe kontratën. Nëse diçka është e paqartë, e lë për verifikim dhe nuk shpik çmim.</p></div><div id="reportFeedback" class="field full" role="status" aria-live="polite"></div><div class="field full"><button class="primary" type="submit" id="submitWorkReport">Dërgo raportin për miratim</button></div></form></div>';
 const reportDraftKey="evo_work_report_draft_v1:"+session.user.id;
 const form=$("fr");
 const subprojectField=form.elements.namedItem("project_subproject_id");
 const projectField=form.elements.namedItem("project_id");
 const refreshSubprojectOptions=()=>{const selected=subprojectField.value,projectId=projectField.value;subprojectField.innerHTML='<option value="">EVO ta identifikojë nga lokacioni</option>'+(cache.subprojects||[]).filter(x=>!projectId||x.project_id===projectId).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");if([...subprojectField.options].some(o=>o.value===selected))subprojectField.value=selected};
 projectField.addEventListener("change",refreshSubprojectOptions);refreshSubprojectOptions();
 const workReportRead=$("workReportDocumentRead");
 if(workReportRead)workReportRead.onclick=async()=>{
  const file=$("workReportDocumentFile")?.files?.[0],status=$("workReportDocumentStatus");
  if(!file){status.textContent="Zgjidh dokumentin e raportit.";return}
  if(file.size>3*1024*1024){status.textContent="Dokumenti duhet të jetë deri 3 MB për përpunim AI.";return}
  workReportRead.disabled=true;status.textContent="EVO po lexon raportin dhe po nxjerr punët e kryera…";
  try{
   const parsedDocument=await evoReadDocumentWithAI(file,"work_reports");
   if(!parsedDocument?.rows?.length)throw new Error("Nuk u identifikuan rreshta të raportit të punës.");
   const draft=window.EVODocumentIntelligence.toWorkReportDraft(parsedDocument);
   form.elements.description.value=draft.description;
   if(draft.report_date)form.elements.report_date.value=draft.report_date;
   if(draft.project_name){
    const normalizeProject=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/\s+/g," ").trim();
    const matches=projects.filter(project=>normalizeProject(project.name)===normalizeProject(draft.project_name));
    if(matches.length===1){projectField.value=matches[0].id;refreshSubprojectOptions()}
   }
   status.textContent="U lexuan "+parsedDocument.rows.length+" rreshta. Kontrollo projektin, datën dhe përshkrimin; EVO nuk e ka dërguar raportin.";
  }catch(error){status.textContent=error.message||"Dokumenti nuk u lexua."}
  finally{workReportRead.disabled=false}
 };
 const feedback=$("reportFeedback");
 const showFeedback=(message,isError)=>{feedback.innerHTML='<div class="notice '+(isError?"error":"success")+'" style="margin:0">'+esc(message)+'</div>';};
 const saveReportDraft=()=>{
  try{
   localStorage.setItem(reportDraftKey,JSON.stringify({
    project_id:form.elements.namedItem("project_id")?.value||"",
    project_subproject_id:form.elements.namedItem("project_subproject_id")?.value||"",
     report_date:form.elements.namedItem("report_date")?.value||"",
    description:form.elements.namedItem("description")?.value||"",
    saved_at:new Date().toISOString()
   }));
  }catch(error){console.warn("[EVO report draft]",error)}
 };
 try{
  const saved=JSON.parse(localStorage.getItem(reportDraftKey)||"null");
  if(saved&&typeof saved==="object"){
   if(saved.project_id)form.elements.namedItem("project_id").value=saved.project_id;
   if(saved.project_subproject_id)form.elements.namedItem("project_subproject_id").value=saved.project_subproject_id;
   if(saved.report_date)form.elements.namedItem("report_date").value=saved.report_date;
   if(typeof saved.description==="string")form.elements.namedItem("description").value=saved.description;
   showFeedback("U rikthye drafti i fundit i raportit nga kjo pajisje.",false);
  }
 }catch(error){console.warn("[EVO report draft restore]",error)}
 if(optionsWarning)showFeedback(optionsWarning,false);
 form.addEventListener("input",saveReportDraft);
 form.addEventListener("change",saveReportDraft);
 form.addEventListener("submit",async event=>{
  event.preventDefault();
  const projectId=String(new FormData(form).get("project_id")||"").trim();
  const reportDate=String(new FormData(form).get("report_date")||"").trim();
  const freeText=String(new FormData(form).get("description")||"").trim();
  if(!reportDate){showFeedback("Zgjidh datën e punës.",true);form.elements.namedItem("report_date").focus();return}
  if(freeText.length<3){showFeedback("Përshkruaje punën që është kryer. Nuk kërkohen pozicione apo çmime.",true);form.elements.namedItem("description").focus();return}
  const {data:authData,error:authError}=await db.auth.getSession();
  if(authError||!authData.session){showFeedback("Sesioni ka skaduar. Hyr përsëri dhe provo ruajtjen.",true);return}
  const submitButton=$("submitWorkReport");
  if(submitButton){submitButton.disabled=true;submitButton.textContent="Duke ruajtur raportin..."}
  const payload={client_submission_id:crypto.randomUUID(),project_id:projectId,project_subproject_id:String(new FormData(form).get("project_subproject_id")||""),report_date:reportDate,description:freeText,items:[]};
  saveReportDraft();
  try{
   if(!navigator.onLine){
    await enqueueEvoReport(payload);
    showFeedback("Pa internet: raporti u ruajt në këtë telefon dhe do të dërgohet automatikisht kur të rikthehet lidhja.",false);
    return;
   }
   showFeedback("Raporti po dërgohet në databazë...",false);
   const response=await fetch("/api/reports",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+authData.session.access_token},body:JSON.stringify(payload)});
   const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{}}catch(_){}
   if(!response.ok){
    if(response.status>=500){
     await enqueueEvoReport(payload);
     showFeedback("Serveri është përkohësisht i paarritshëm. Raporti u vendos në radhë dhe do të provohet përsëri automatikisht.",false);
     return;
    }
    const diagnostic=result.diagnostic_code?" (Kodi: "+result.diagnostic_code+")":"";
    showFeedback((result.error||"Serveri nuk e ruajti raportin. Kodi HTTP: "+response.status)+diagnostic,true);
    return;
   }
   if(!result.ok||!result.report_id){
    await enqueueEvoReport(payload);
    showFeedback("Nuk erdhi konfirmimi nga serveri. Raporti u ruajt në radhë dhe do të verifikohet pa krijuar dublikatë.",false);
    return;
   }
   try{localStorage.removeItem(reportDraftKey)}catch(_){}
   const successMessage=result.classification_status==="review"
    ?"Raporti u dërgua. Rreshtat e paqartë mbeten pa çmim deri në verifikim."
    :result.classification_status==="unparsed"
      ?"Raporti u dërgua dhe përshkrimi u ruajt. Sasitë do të kontrollohen nga administratori."
      :"Raporti u dërgua. EVO do ta kontrollojë sipas projektit dhe kontratës.";
   alert(successMessage);
   await refresh();
   go("reports");
  }catch(error){
   console.error("[EVO report submit]",error);
   try{
    await enqueueEvoReport(payload);
    showFeedback("Lidhja u ndërpre. Raporti u ruajt në telefon dhe do të sinkronizohet automatikisht kur të kthehet interneti.",false);
   }catch(storageError){
    showFeedback(storageError.message||"Raporti nuk u ruajt lokalisht. Mos e mbyll këtë faqe.",true);
   }
  }finally{
   if(submitButton&&submitButton.isConnected){submitButton.disabled=false;submitButton.textContent="Dërgo raportin për miratim"}
  }
 });
 flushEvoReportQueue();
}

function formWorker(){
 $("workerform").innerHTML='<div class="card"><h3>Krijo llogari të re për punëtor</h3><form id="fw" class="formgrid"><div class="field full"><label>Emri dhe mbiemri *</label><input name="full_name" required autocomplete="off"></div><div class="field full"><label>Fjalëkalimi fillestar *</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div><div class="field"><button class="primary">Krijo llogarinë</button></div></form><p class="small muted">Punëtori hyn me emrin dhe fjalëkalimin. Mund ta ndryshojë vetë fjalëkalimin pas hyrjes.</p></div>';
 $("fw").onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector('button[type="submit"],button:not([type])');
  const values=new FormData(form),fullName=String(values.get("full_name")||"").trim(),password=String(values.get("password")||"");
  if(button){button.disabled=true;button.textContent="Duke krijuar llogarinë...";}
  try{
   const {data,error}=await db.auth.getSession();
   if(error||!data.session)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
   const response=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify({action:"create",full_name:fullName,password})});
   let result={};try{result=await response.json()}catch(_){}
   if(!response.ok){
    const diagnostic=result.diagnostic_code||result.diagnostic_message?("\\nKodi: "+(result.diagnostic_code||"—")+"\\nDetaji: "+(result.diagnostic_message||"—")):"";
    throw new Error((result.error||"Llogaria nuk u krijua.")+diagnostic);
   }
   alert("Llogaria u krijua me sukses. Punëtori mund të hyjë me emrin dhe fjalëkalimin e vendosur.");
   form.reset();
   await refresh();
   go("workers");
  }catch(error){
   alert("Regjistrimi dështoi: "+(error?.message||"Gabim i panjohur. Provo përsëri."));
  }finally{
   if(button){button.disabled=false;button.textContent="Krijo llogarinë";}
  }
 };
}
async function editWorker(id){
 const worker=cache.profiles.find(p=>p.id===id&&p.role==="worker");
 if(!worker)return;
 const name=prompt("Emri dhe mbiemri i punëtorit:",worker.full_name||"");
 if(name===null)return;
 if(name.trim().length<2){alert("Emri duhet të ketë së paku 2 karaktere.");return}
 await adminAction({action:"update_worker",user_id:id,full_name:name.trim()});
}
async function resetWorkerPassword(id){
 const password=prompt("Shkruaj fjalëkalimin e ri (minimum 8 karaktere):");
 if(password===null)return;
 if(password.length<8){alert("Fjalëkalimi duhet të ketë së paku 8 karaktere.");return}
 const {data,error}=await db.auth.getSession();if(error||!data.session){alert("Sesioni ka skaduar.");return}
 const response=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify({action:"reset",user_id:id,password})});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok){alert(result.error||"Nuk u rivendos fjalëkalimi.");return}
 alert("Fjalëkalimi u rivendos me sukses.");
}
async function changeMyPassword(){
 const password=prompt("Shkruaj fjalëkalimin e ri (minimum 8 karaktere):");
 if(password===null)return;
 if(password.length<8){alert("Fjalëkalimi duhet të ketë së paku 8 karaktere.");return}
 const {error}=await db.auth.updateUser({password});
 if(error)alert("Fjalëkalimi nuk u ndryshua: "+error.message);else alert("Fjalëkalimi u ndryshua me sukses.");
}
async function adminAction(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data.session){alert("Sesioni ka skaduar. Hyr përsëri.");return false}
 const response=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok){alert(result.error||"Veprimi nuk u krye.");return false}
 await refresh();return true;
}
async function toggleWorker(id,active){
 await adminAction({action:"toggle_worker",user_id:id,is_active:active==="true"});
}
async function deleteWorker(id,name){
 if(!confirm("A dëshiron ta çaktivizosh llogarinë e punëtorit "+name+"? Ai nuk do të mund të hyjë më në aplikacion. Raportet, instalimet dhe historiku ruhen dhe llogaria mund të riaktivizohet."))return;
 await adminAction({action:"delete_worker",user_id:id});
}
async function resetWorkReports(){
 if(!admin()){alert("Ky veprim lejohet vetëm për administratorin.");return}
 const now=new Date();
 const defaultPeriod=now.toLocaleDateString("sq-AL",{month:"long",year:"numeric"});
 const period=prompt("Shëno muajin që po mbyllim:",defaultPeriod);
 if(period===null)return;
 if(!period.trim()){alert("Shëno emrin e muajit.");return}
 if(!confirm("Do të arkivohen dhe pastrohen TË GJITHA raportet e punës të të gjithë punëtorëve, edhe raportet e miratuara. Llogaritë, projektet dhe çmimet nuk preken. Vazhdon?"))return;
 const second=prompt("Për konfirmimin përfundimtar shkruaj saktësisht: RESET EVO");
 if(second!=="RESET EVO"){alert("Reset-i u anulua. Asnjë raport nuk u ndryshua.");return}
 const button=document.getElementById("evoResetReportsBtn");
 if(button){button.disabled=true;button.textContent="Duke arkivuar…"}
 try{
  const {data,error}=await db.rpc("evo_reset_work_reports",{p_period_label:period.trim()});
  if(error)throw error;
  await refresh();go("dashboard");
  alert("Arkivimi u krye me sukses. U arkivuan "+(data?.report_count||0)+" raporte dhe "+(data?.item_count||0)+" pozicione. Paneli i punimeve tani është zero.");
 }catch(error){
  alert("Reset-i nuk u krye. Detajet: "+(error?.message||"Gabim i panjohur")+". Kontrollo nëse është ekzekutuar migrimi në Supabase.");
  if(button){button.disabled=false;button.textContent="Mbyll muajin & Reset punimet"}
 }
}
async function reviewReport(id,statusValue){
 const note=prompt(statusValue==="approved"?"Shënim për miratimin (opsional):":"Arsyeja e refuzimit:");
 if(note===null)return;
 if(statusValue==="rejected"&&!note.trim()){alert("Arsyeja e refuzimit është e detyrueshme.");return}
 await adminAction({action:"review_report",report_id:id,status:statusValue,note});
}
// Inline HTML handlers must resolve in the global scope; the application runs inside startEnms().
Object.assign(window,{
 saveReportItemPrice, openProjectWork,editProjectPosition,deactivateProjectPosition,importLot4ToProject,exportProjectCollation,
 syncWorkerPush,enablePushNotifications,importInstallationFile,go,changeMyPassword,editInstall,formProject,renderInstallations,showInstallationForm,addInstallRow,publishInstallations,claimInstall,addInstallEntry,reopenInstall,releaseInstall,formPosition,formReport,filterPositions,showPriorityTaskForm,updatePriorityStatus,showDirectorNoticeForm,completeDirectorNotice,toggleDashboardDetail,togglePriorityTaskDetails,handlePriorityTaskAction,
togglePositionActive,editWorker,resetWorkerPassword,toggleWorker,deleteWorker,toggleProject,deleteProject,reviewReport,resolveWorkReportIntelligenceItem,showRecentReport,reviewRecentReport,resetWorkReports,setFinanceMonth
});
async function syncWorkerPush(){
 if(!profile||!["worker","admin"].includes(profile.role))return;
 const pushButton=$("enablePushBtn");if(pushButton){pushButton.classList.remove("hidden");pushButton.disabled=false;pushButton.textContent="🔔 Aktivizo njoftimet"}
 if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)||Notification.permission!=="granted")return;
 try{
  const keyResponse=await fetch("/api/push/subscribe",{cache:"no-store"});const keyData=await keyResponse.json();
  if(!keyResponse.ok||!keyData.publicKey)return;
  await ensureEvoServiceWorker();const ready=await navigator.serviceWorker.ready;
  const decode=value=>{const padding="=".repeat((4-value.length%4)%4);const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,ch=>ch.charCodeAt(0))};
  let subscription=await ready.pushManager.getSubscription();
  if(!subscription)subscription=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(keyData.publicKey)});
  const response=await fetch("/api/push/subscribe",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({subscription:subscription.toJSON()})});
  if(!response.ok)throw new Error("Regjistrimi i njoftimeve dështoi.");
  const button=$("enablePushBtn");if(button){button.textContent="✓ Njoftimet aktive";button.dataset.pushActive="true";button.disabled=true;button.classList.remove("hidden")}
 }catch(e){console.error("[ENMS push]",e)}
}
async function enablePushNotifications(){
 const button=$("enablePushBtn");
 if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){alert("Ky shfletues nuk i mbështet njoftimet Push. Hape Chrome dhe provo përsëri.");return}
 if(!session?.access_token){alert("Sesioni ka skaduar. Hyr përsëri.");return}
 if(button){button.disabled=true;button.textContent="Duke aktivizuar..."}
 try{
  const permission=await Notification.requestPermission();
  if(permission!=="granted")throw new Error("Lejo njoftimet për ENMS në cilësimet e telefonit.");
  const keyResponse=await fetch("/api/push/subscribe",{cache:"no-store"});const keyData=await keyResponse.json();
  if(!keyResponse.ok||!keyData.publicKey)throw new Error(keyData.error||"Çelësi publik i njoftimeve nuk është konfiguruar.");
  await ensureEvoServiceWorker();const ready=await navigator.serviceWorker.ready;
  const decode=value=>{const padding="=".repeat((4-value.length%4)%4);const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0))};
  let subscription=await ready.pushManager.getSubscription();
  if(!subscription)subscription=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(keyData.publicKey)});
  const response=await fetch("/api/push/subscribe",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({subscription:subscription.toJSON()})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"Abonimi nuk u ruajt.");
  if(button){button.textContent="✓ Njoftimet aktive";button.dataset.pushActive="true";button.disabled=true}
  alert("Njoftimet u aktivizuan. Rikujtimi ditor dërgohet në ora 18:00.");
 }catch(error){alert(error?.message||"Nuk u aktivizuan njoftimet.");if(button){button.disabled=false;button.textContent="🔔 Aktivizo njoftimet"}}
}
function evoLandingPage(){const requested=new URLSearchParams(window.location.search).get("page");const allowed=["dashboard","reports","priorities","installations","projects","positions","workers","finances","materials"];return allowed.includes(requested)?requested:"dashboard"}
async function startSession(s){
 session=s;
 if(!s){clearEvoRealtime();profile=null;$("app").classList.add("hidden");$("auth").classList.remove("hidden");return}
 try{
  // First read the signed-in user's own profile through the authenticated
  // Supabase client. The profiles_select RLS policy explicitly allows id=auth.uid().
  // This avoids making every login depend on a second Vercel serverless request.
  let result={profile:null},profileReadError=null;
  try{
   const direct=await db.from("profiles").select("*").eq("id",s.user.id).maybeSingle();
   if(!direct.error&&direct.data)result.profile=direct.data;
   else profileReadError=direct.error||new Error("Profili nuk u gjet në databazë.");
  }catch(error){profileReadError=error}
  // Keep the verified server-side lookup as a fallback for temporary Data API/RLS issues.
  if(!result.profile){
   const profileController=new AbortController();
   const profileTimeout=setTimeout(()=>profileController.abort(),18000);
   let response;
   try{
    response=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Cache-Control":"no-cache","Authorization":"Bearer "+s.access_token},signal:profileController.signal,body:JSON.stringify({action:"get_my_profile"})});
   }catch(profileFetchError){
    if(profileFetchError?.name==="AbortError")throw new Error("Profili nuk u përgjigj. Provo përsëri; sesioni është ruajtur.");
    throw new Error("Nuk u lexua profili nga databaza. Kontrollo internetin dhe provo përsëri.");
   }finally{clearTimeout(profileTimeout)}
   let rawResponse="";
   try{rawResponse=await response.clone().text();const parsed=JSON.parse(rawResponse);if(response.ok&&parsed.profile)result=parsed;else throw new Error(parsed.error||rawResponse.slice(0,300)||"Profili nuk u kthye nga serveri.");}
   catch(error){
    if(!response.ok)throw new Error(error?.message||"Profili nuk u lexua (HTTP "+response.status+").");
    if(!result.profile)throw new Error(profileReadError?.message||error?.message||"Profili nuk u gjet.");
   }
  }
  if(session?.access_token!==s.access_token)return;
  const data=result.profile;
  if(data.is_active===false){authMessage("Kjo llogari është çaktivizuar. Kontakto administratorin.",true);await db.auth.signOut();return}
  if(!["admin","worker"].includes(data.role)){authMessage("Roli i llogarisë nuk është i vlefshëm.",true);await db.auth.signOut();return}
  profile=data;
  setupEvoRealtime();
  $("app").dataset.role=data.role;
  try{localStorage.setItem("evo_cached_profile_v1:"+s.user.id,JSON.stringify({id:data.id,role:data.role,full_name:data.full_name,is_active:data.is_active}))}catch(_){}
  $("auth").classList.add("hidden");$("app").classList.remove("hidden");
  $("who").textContent=admin()?s.user.email:"";
  const headerName=String(data.full_name||(admin()?s.user.email:"")).trim();
  const headerFirstName=headerName.split(/\s+/)[0]||"";
  $("topUser").textContent="";
  $("rolepill").className="evo-header-greeting";
  $("rolepill").dataset.role=data.role;
  $("rolepill").textContent=data.role==="worker"?(headerFirstName+" ⌄"):(headerFirstName?"Mirë se erdhe, "+headerFirstName+"!":"Mirë se erdhe!");
  $("enablePushBtn").classList.remove("hidden");
  $("evoContractShortcut")?.classList.toggle("hidden",!admin());
  $("adminnav").classList.toggle("hidden",!admin());$("positionsNav").classList.toggle("hidden",!admin());
  go(evoLandingPage());
  refresh().catch(error=>console.error("[EVO session refresh]",error));
  syncWorkerPush().catch(error=>console.error("[EVO push]",error));
 }catch(err){console.error("[EVO startSession]",err);
  if(!navigator.onLine&&s?.user?.id){
   let savedProfile=null,savedOptions=null;
   try{savedProfile=JSON.parse(localStorage.getItem("evo_cached_profile_v1:"+s.user.id)||"null");savedOptions=JSON.parse(localStorage.getItem("evo_report_options_v1:"+s.user.id)||"null")}catch(_){}
   if(savedProfile?.id===s.user.id&&savedProfile.role==="worker"&&savedProfile.is_active!==false&&Array.isArray(savedOptions?.projects)&&Array.isArray(savedOptions?.positions)){
    profile=savedProfile;cache.projects=savedOptions.projects;cache.positions=savedOptions.positions;setupEvoRealtime();
    $("auth").classList.add("hidden");$("app").classList.remove("hidden");
    const offlineFirstName=String(profile.full_name||"").trim().split(/\s+/)[0]||"";
    $("topUser").textContent="";$("rolepill").className="evo-header-greeting";$("rolepill").dataset.role="worker";$("rolepill").textContent=offlineFirstName?"Mirë se erdhe, "+offlineFirstName+"!":"Mirë se erdhe!";
    $("adminnav").classList.add("hidden");$("positionsNav").classList.add("hidden");
    go("reports");const view=$("view");if(view)view.insertAdjacentHTML("afterbegin",'<div class="notice" role="status">Je jashtë linje. EVO po përdor të dhënat e ruajtura në këtë telefon. Raportet do të sinkronizohen kur të rikthehet interneti.</div>');
    flushEvoReportQueue().catch(()=>{});return;
   }
  }
  if(profile){
   $("auth").classList.add("hidden");$("app").classList.remove("hidden");
   const view=$("view");
   if(view)view.innerHTML='<section class="card"><h2>Gabim gjatë hapjes së EVO</h2><p class="muted">Hyrja u verifikua, por paneli hasi një gabim. Sesioni dhe të dhënat nuk janë fshirë.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;color:#fca5a5">'+esc(err?.message||String(err))+'</pre><button class="primary" type="button" onclick="refresh().then(()=>go(page))">Provo përsëri</button></section>';
  }else{$("app").classList.add("hidden");$("auth").classList.remove("hidden");authMessage("Gabim gjatë hapjes së profilit: "+String(err?.message||err||"Gabim i panjohur")+". Të dhënat nuk janë prekur. Provo përsëri.",true);}
 }
}

async function start(s){
 if(!s){activeStartupToken=null;activeStartupPromise=null;completedStartupToken=null;return startSession(null)}
 const token=s.access_token;
 if(token===completedStartupToken&&profile)return;
 if(token===activeStartupToken&&activeStartupPromise)return activeStartupPromise;
 activeStartupToken=token;
 activeStartupPromise=startSession(s).then(()=>{
  if(activeStartupToken===token&&profile&&session?.access_token===token){
   completedStartupToken=token;
   // A stale/expired email-link fragment must not remain in the URL after
   // an already-valid stored session has authenticated successfully.
   if(location.hash.includes("otp_expired")||location.hash.includes("access_denied")){
    history.replaceState(history.state,"",location.pathname+location.search);
   }
  }
 }).finally(()=>{if(activeStartupToken===token)activeStartupPromise=null;});
 return activeStartupPromise;
}
// Queue auth events until the initial stored session is read. This prevents a late
 // empty getSession() result from overriding a successful sign-in on mobile.
 let authBootstrapped=false,queuedAuthEvent=false,queuedAuthSession=null;
 db.auth.onAuthStateChange((event,s)=>{
  if(event==="INITIAL_SESSION")return;
  if(!authBootstrapped){queuedAuthEvent=true;queuedAuthSession=s;return;}
  if(event==="SIGNED_OUT"||!s){profile=null;session=null;start(null);return;}
  // Use the single-flight startup coordinator. Auth callbacks and the initial
  // session lookup can fire close together on mobile; never run two profile
  // profile checks or two dashboard refreshes for the same access token.
  start(s);
 });
 db.auth.getSession().then(({data,error})=>{
  authBootstrapped=true;
  if(error){console.error("[EVO auth bootstrap]",error);start(null);authMessage("Sesioni i ruajtur nuk u verifikua. Hyr përsëri; të dhënat e punës nuk preken.",true);return;}
  start(queuedAuthEvent?queuedAuthSession:(data?.session||null));
 }).catch(error=>{
  authBootstrapped=true;console.error("[EVO auth bootstrap]",error);start(null);
  authMessage("Nuk u verifikua sesioni. Kontrollo lidhjen dhe provo përsëri.",true);
 });
 // Expose shared application dependencies for the remaining secondary panels.
 Object.defineProperties(window,{
  $:{value:$,configurable:true},
  db:{value:db,configurable:true},
  admin:{value:admin,configurable:true},
  esc:{value:esc,configurable:true},
  msg:{value:msg,configurable:true},
  shell:{value:shell,configurable:true},
  stat:{value:stat,configurable:true},
  go:{value:go,configurable:true},
  refresh:{value:refresh,configurable:true},
  session:{configurable:true,get:()=>session},
  profile:{configurable:true,get:()=>profile},
  cache:{configurable:true,get:()=>cache},
  page:{configurable:true,get:()=>page}
 });
 };
 // Startup failsafe: never leave the installed app stuck on its splash screen.
 setTimeout(()=>{
  const auth=document.getElementById("auth"),app=document.getElementById("app"),box=document.getElementById("authmsg");
  if(auth&&app&&app.classList.contains("hidden")&&auth.classList.contains("hidden")){
   auth.classList.remove("hidden");
   if(box&&!box.textContent.trim())box.innerHTML="<div class=\"notice error\">Aplikacioni nuk u inicializua plotësisht. Rifresko faqen dhe provo përsëri. Kodi: EVO-STARTUP-TIMEOUT</div>";
  }else if(auth&&app&&app.classList.contains("hidden")&&!window.supabase&&box&&!box.textContent.trim()){
   box.innerHTML="<div class=\"notice error\">Biblioteka e hyrjes ende nuk u ngarkua. Kontrollo lidhjen dhe rifresko faqen.</div>";
  }
 },16000);
 loadSupabaseLibrary();
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bootEvoApp,{once:true});else bootEvoApp();

async function renderMaterialManagement(){
 const v=$("view");if(!admin()){v.innerHTML=msg("Nuk keni leje për këtë faqe.","error");return}
 v.innerHTML=shell("Materialet / Depoja","Katalogu, çmimi unik, hyrjet, daljet, kthimet dhe materiali i dhënë për punëtorë.",'<button type="button" id="materialRefreshBtn">↻ Rifresko</button>')+
 '<div class="grid" id="materialStats"></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">'+
 '<section class="card"><h3>+ Regjistro material</h3><form id="materialCreateForm"><div class="field"><label>Emri i materialit</label><input name="name" required maxlength="160" placeholder="p.sh. ADSS 48F"></div><div class="field"><label>Kategoria</label><select name="category"><option>Kabllo optike</option><option>FDB / ODB</option><option>Splitter</option><option>FTB</option><option>Aksesorë</option><option>Pajisje</option><option>Tjetër</option></select></div><div class="field"><label>Kodi / SKU (opsional)</label><input name="sku" maxlength="80"></div><div class="field"><label>Njësia</label><select name="unit"><option>m</option><option>copë</option><option>set</option><option>paketë</option><option>km</option></select></div><div class="field"><label>Çmimi (€) për njësi</label><input name="unit_price" type="number" min="0" step="0.0001" value="0" required></div><div class="field"><label>Stoku minimal</label><input name="min_stock" type="number" min="0" step="0.001" value="0"></div><div class="field"><label>Sasia fillestare në depo</label><input name="opening_stock" type="number" min="0" step="0.001" value="0"></div><button class="primary" type="submit">Ruaj materialin</button></form></section>'+
 '<section class="card"><h3>↔ Hyrje / Dalje / Kthim</h3><form id="materialMovementForm"><div class="field"><label>Materiali</label><select name="material_id" id="materialMovementSelect" required></select></div><div class="field"><label>Lëvizja</label><select name="movement_type"><option value="in">Hyrje në depo</option><option value="out">Dalje / Dhënie në punë</option><option value="return">Kthim në depo</option></select></div><div class="field"><label>Sasia</label><input name="quantity" type="number" min="0.001" step="0.001" required></div><div class="field"><label>Projekti</label><select name="project_id"><option value="">Pa projekt</option>'+cache.projects.filter(p=>p.status==="active").map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div class="field"><label>Punëtori (për dalje/kthim)</label><select name="worker_id"><option value="">Pa punëtor të caktuar</option>'+cache.profiles.filter(p=>p.role==="worker").map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full_name||p.name||p.email||"Punëtor")+'</option>').join("")+'</select></div><div class="field"><label>Shënim</label><input name="note" maxlength="1000" placeholder="P.sh. material i dorëzuar për punë"></div><button class="primary" type="submit">Regjistro lëvizjen</button></form><p class="small muted">Dalja bllokohet kur stoku nuk mjafton. Kthimi e shton sasinë përsëri në depo.</p></section></div>'+
 '<section class="card"><h3>Gjendja e depos</h3><div class="field"><input id="materialSearch" type="search" placeholder="Kërko materialin..."></div><div class="tablewrap"><table><thead><tr><th>Materiali</th><th>Kategoria</th><th>Stoku</th><th>Min.</th><th>Çmimi / njësi</th><th>Vlera e stokut</th><th>Statusi</th><th>Veprim</th></tr></thead><tbody id="materialRows"></tbody></table></div></section>'+
 '<section class="card"><h3>Historiku i lëvizjeve</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Materiali</th><th>Lëvizja</th><th>Sasia</th><th>Çmimi i ruajtur</th><th>Vlera</th><th>Projekti</th><th>Punëtori</th><th>Shënimi</th></tr></thead><tbody id="materialMovementRows"></tbody></table></div></section>';
 const [mr,hr]=await Promise.all([db.from("evo_materials").select("*").order("name"),db.from("evo_material_movements").select("*").order("created_at",{ascending:false}).limit(300)]);
 if(mr.error||hr.error){v.insertAdjacentHTML("afterbegin",'<div class="card">'+msg("Nuk u lexuan materialet: "+esc((mr.error||hr.error).message),"error")+'</div>');return}
 const materials=mr.data||[],moves=hr.data||[],low=materials.filter(x=>x.is_active&&Number(x.current_stock)<=Number(x.min_stock)).length;
 const money=n=>Number(n||0).toLocaleString("sq-AL",{minimumFractionDigits:2,maximumFractionDigits:4})+" €";
 const workerName=id=>{const w=cache.profiles.find(p=>p.id===id);return w?.full_name||w?.name||w?.email||"—"};
 $("materialStats").innerHTML=stat("Materiale aktive",materials.filter(x=>x.is_active).length,"Në katalog")+stat("Nën stokun minimal",low,"Kërkojnë furnizim")+stat("Vlera aktuale e depos",money(materials.reduce((s,x)=>s+Number(x.current_stock)*Number(x.unit_price||0),0)),"Sipas çmimit aktual")+stat("Lëvizje të regjistruara",moves.length,"300 të fundit");
 $("materialMovementSelect").innerHTML=materials.filter(x=>x.is_active).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' ('+esc(x.current_stock)+' '+esc(x.unit)+')</option>').join("");
 const draw=q=>{q=(q||"").toLocaleLowerCase("sq");const list=materials.filter(x=>(x.name+" "+x.category+" "+(x.sku||"")).toLocaleLowerCase("sq").includes(q));$("materialRows").innerHTML=list.map(x=>'<tr><td><b>'+esc(x.name)+'</b><div class="small muted">'+esc(x.sku||"")+'</div></td><td>'+esc(x.category)+'</td><td>'+esc(x.current_stock)+' '+esc(x.unit)+'</td><td>'+esc(x.min_stock)+' '+esc(x.unit)+'</td><td>'+money(x.unit_price)+'</td><td>'+money(Number(x.current_stock)*Number(x.unit_price||0))+'</td><td>'+(x.is_active?(Number(x.current_stock)<=Number(x.min_stock)?'<span class="pill amber">Stok i ulët</span>':'<span class="pill green">Në rregull</span>'):'Joaktiv')+'</td><td><button type="button" data-material-price="'+esc(x.id)+'">Ndrysho çmimin</button></td></tr>').join("")||'<tr><td colspan="8">Nuk u gjet material.</td></tr>'};draw("");$("materialSearch").oninput=e=>draw(e.target.value);
 $("materialRows").onclick=async e=>{const b=e.target.closest("[data-material-price]");if(!b)return;const m=materials.find(x=>x.id===b.dataset.materialPrice);if(!m)return;const raw=prompt("Çmimi i ri për njësi (€):",String(m.unit_price||0));if(raw===null)return;const price=Number(raw.replace(",","."));if(!Number.isFinite(price)||price<0){alert("Çmimi duhet të jetë numër zero ose më i madh.");return}b.disabled=true;try{const {error}=await db.from("evo_materials").update({unit_price:price,updated_at:new Date().toISOString()}).eq("id",m.id);if(error)throw error;await renderMaterialManagement()}catch(err){alert("Çmimi nuk u ndryshua: "+(err.message||"Gabim"))}finally{b.disabled=false}};
 $("materialMovementRows").innerHTML=moves.map(x=>{const m=materials.find(z=>z.id===x.material_id),p=cache.projects.find(z=>z.id===x.project_id),type=x.movement_type==="in"?"Hyrje":x.movement_type==="return"?"Kthim":"Dalje";return '<tr><td>'+esc(new Date(x.created_at).toLocaleString("sq-AL"))+'</td><td>'+esc(m?.name||"—")+'</td><td>'+type+'</td><td>'+esc(x.quantity)+' '+esc(x.unit)+'</td><td>'+money(x.unit_price)+'</td><td>'+money(Number(x.quantity)*Number(x.unit_price||0))+'</td><td>'+esc(p?.name||"—")+'</td><td>'+esc(workerName(x.worker_id))+'</td><td>'+esc(x.note||"")+'</td></tr>'}).join("")||'<tr><td colspan="9">Nuk ka ende lëvizje.</td></tr>';
 $("materialRefreshBtn").onclick=()=>renderMaterialManagement();
 $("materialCreateForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const fd=new FormData(e.currentTarget),opening=Number(fd.get("opening_stock")||0),min=Number(fd.get("min_stock")||0),price=Number(fd.get("unit_price")||0);if(opening<0||min<0||price<0)throw Error("Sasia dhe çmimi nuk mund të jenë negative.");const {data,error}=await db.from("evo_materials").insert({name:String(fd.get("name")).trim(),category:fd.get("category"),sku:String(fd.get("sku")||"").trim()||null,unit:fd.get("unit"),unit_price:price,min_stock:min,created_by:session.user.id}).select("*").single();if(error)throw error;if(opening>0){const {error:me}=await db.from("evo_material_movements").insert({material_id:data.id,movement_type:"in",quantity:opening,unit:data.unit,unit_price:price,note:"Gjendja fillestare",created_by:session.user.id});if(me)throw me}await refresh();go("materials")}catch(err){alert("Materiali nuk u ruajt: "+(err.message||"Gabim"))}finally{b.disabled=false}};
 $("materialMovementForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const fd=new FormData(e.currentTarget),id=String(fd.get("material_id")),type=String(fd.get("movement_type")),m=materials.find(x=>x.id===id),project=String(fd.get("project_id")||""),worker=String(fd.get("worker_id")||"");const {error}=await db.from("evo_material_movements").insert({material_id:id,movement_type:type,quantity:Number(fd.get("quantity")),unit:m?.unit||"copë",unit_price:Number(m?.unit_price||0),project_id:project||null,worker_id:worker||null,note:String(fd.get("note")||"").trim(),created_by:session.user.id});if(error)throw error;await refresh();go("materials")}catch(err){alert("Lëvizja nuk u regjistrua: "+(err.message||"Gabim"))}finally{b.disabled=false}};
 // Bridge legacy inline HTML handlers to this app's private boot scope.
 // Without this, mobile taps call undefined global functions and appear inert.
 Object.assign(window,{addInstallEntry,addInstallRow,claimInstall,clearReportArchiveFilters,closeProject,deactivateProjectPosition,deleteProject,deleteWorker,editInstall,editProjectPosition,editWorker,exportProjectCollation,filterPositions,formPosition,formProject,formReport,go,importInstallationFile,importLot4ToProject,openGponExpansion,openProjectFromDashboard,openProjectWork,publishInstallations,refresh,releaseInstall,renderReportArchive,reopenInstall,reopenProject,resetWorkReports,resetWorkerPassword,reviewProjectTextReport,reviewRecentReport,reviewReport,saveReportItemPrice,setFinanceMonth,setReportArchiveRange,showDirectorNoticeForm,showInstallationForm,showPriorityTaskForm,showRecentReport,toggleDashboardDetail,togglePositionActive,toggleWorker,changeMyPassword,enablePushNotifications});
 Object.defineProperties(window,{page:{configurable:true,get:()=>page,set:value=>{page=value}},reportArchiveFrom:{configurable:true,get:()=>reportArchiveFrom,set:value=>{reportArchiveFrom=value}},reportArchiveTo:{configurable:true,get:()=>reportArchiveTo,set:value=>{reportArchiveTo=value}},reportArchiveWorker:{configurable:true,get:()=>reportArchiveWorker,set:value=>{reportArchiveWorker=value}},reportArchiveQuery:{configurable:true,get:()=>reportArchiveQuery,set:value=>{reportArchiveQuery=value}}});

}
