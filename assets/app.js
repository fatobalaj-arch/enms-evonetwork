// Global startup recovery: surface uncaught boot errors instead of leaving a black screen.
(()=>{
 const showStartupFailure=(error,code)=>{
  const auth=document.getElementById("auth"),app=document.getElementById("app"),box=document.getElementById("authmsg");
  if(!auth||!app||!app.classList.contains("hidden"))return;
  auth.classList.remove("hidden");
  if(box&&!box.textContent.trim()){
   const detail=String(error?.message||error||"Gabim i panjohur").slice(0,240);
   const safe=detail.replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
   box.innerHTML='<div class="notice error">EVO nuk u inicializua plotësisht. Rifresko faqen ose provo përsëri. Kodi: '+code+'</div><div class="small muted" role="status">Detaje: '+safe+'</div>';
  }
 };
 window.addEventListener("error",event=>showStartupFailure(event.error||event.message,"EVO-RUNTIME"));
 window.addEventListener("unhandledrejection",event=>showStartupFailure(event.reason,"EVO-PROMISE"));
 window.setTimeout(()=>{
  const auth=document.getElementById("auth"),app=document.getElementById("app"),box=document.getElementById("authmsg");
  if(auth&&app&&app.classList.contains("hidden")&&auth.classList.contains("hidden")){
   auth.classList.remove("hidden");
   if(box&&!box.textContent.trim())box.innerHTML='<div class="notice error">EVO nuk u inicializua brenda afatit. Rifresko faqen dhe provo përsëri. Kodi: EVO-BOOT-TIMEOUT</div>';
  }
 },9000);
})();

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
window.evoCoreGetSession=async()=>{const result=await db.auth.getSession();if(result.error)throw result.error;let current=result.data?.session||null;if(!current?.access_token)return null;const verified=await db.auth.getUser(current.access_token);if(!verified.error&&verified.data?.user)return current;const renewed=await db.auth.refreshSession();if(renewed.error||!renewed.data?.session?.access_token)throw new Error("Sesioni nuk u rifreskua. Dil nga EVO dhe hyr përsëri.");const checked=await db.auth.getUser(renewed.data.session.access_token);if(checked.error||!checked.data?.user)throw new Error("Sesioni nuk u verifikua pas rifreskimit. Hyr përsëri.");return renewed.data.session;};
let session=null,profile=null,page="dashboard";
let cache={projects:[],subprojects:[],positions:[],historyPositions:[],prices:[],profiles:[],reports:[],items:[],intelligenceItems:[],priorityTasks:[],priorityUpdates:[],priorityWorkers:[],installations:[],installationBatches:[],installationEntries:[],installationWorkers:[],installationError:null};
const applyEvoTheme=(requested)=>{const allowed=["midnight","light","classic"];let saved=requested;try{saved=saved||localStorage.getItem("evo-theme")}catch(_){}const theme=allowed.includes(saved)?saved:"midnight";document.documentElement.dataset.evoTheme=theme;const colors={midnight:"#050608",light:"#f1f4f8",classic:"#101010"};document.querySelector('meta[name="theme-color"]')?.setAttribute("content",colors[theme]);try{localStorage.setItem("evo-theme",theme)}catch(_){}const selector=document.getElementById("evoThemeSelect");if(selector&&selector.value!==theme)selector.value=theme;return theme;};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const admin=()=>profile?.role==="admin";
window.evoAdminPageLabels=window.evoAdminPageLabels||{};
const msg=(s,type="success")=>'<div class="notice '+(type==="error"?"error":"success")+'">'+esc(s)+'</div>';
function authMessage(s,err=false){$("authmsg").innerHTML=s?msg(s,err?"error":"success"):""}
$("showSignup").onclick=()=>{$("loginform").classList.add("hidden");$("showSignup").classList.add("hidden");$("signupform").classList.remove("hidden")};
$("backLogin").onclick=()=>{$("signupform").classList.add("hidden");$("loginform").classList.remove("hidden");$("showSignup").classList.remove("hidden");authMessage("")};
$("loginform").onsubmit=async e=>{e.preventDefault();const btn=$("loginform").querySelector("button[type=submit],button:not([type])");const identity=$("email").value.trim();const password=$("password").value;authMessage("Po kontaktoj shërbimin e hyrjes…");if(btn){btn.disabled=true;btn.textContent="Duke verifikuar..."}try{const loginController=new AbortController(),loginTimeout=setTimeout(()=>loginController.abort(),25000);let response;try{response=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},cache:"no-store",signal:loginController.signal,body:JSON.stringify({action:"login",identity,password})})}catch(networkError){if(networkError?.name==="AbortError")throw new Error("Serveri i hyrjes nuk u përgjigj brenda 25 sekondave. Kontrollo internetin dhe provo përsëri.");throw new Error("Nuk u lidhëm me serverin e hyrjes. Kontrollo internetin dhe provo përsëri.")}finally{clearTimeout(loginTimeout)}let result={};try{result=await response.json()}catch(_){}if(!response.ok||!result.session)throw new Error(result.error||("Hyrja dështoi (HTTP "+response.status+")."));const {data:sessionData,error}=await db.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});if(error)throw new Error("Sesioni nuk u aktivizua: "+error.message);if(!sessionData?.session)throw new Error("Supabase nuk ktheu sesion aktiv pas hyrjes.");const termsHeaders={"Content-Type":"application/json","Cache-Control":"no-cache","Authorization":"Bearer "+sessionData.session.access_token};const termsStatusResponse=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:termsHeaders,body:JSON.stringify({action:"work_terms_status"})});const termsStatus=await termsStatusResponse.json().catch(()=>({}));if(!termsStatusResponse.ok)throw new Error(termsStatus.error||"Nuk u verifikua pranimi i kushteve.");if(!termsStatus.accepted){if(!$("acceptWorkTerms").checked){await db.auth.signOut();throw new Error("Duhet t’i lexosh dhe pranosh kushtet e punës përpara hyrjes.");}const termsAcceptResponse=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:termsHeaders,body:JSON.stringify({action:"accept_work_terms"})});const termsAccept=await termsAcceptResponse.json().catch(()=>({}));if(!termsAcceptResponse.ok||!termsAccept.accepted){await db.auth.signOut();throw new Error(termsAccept.error||"Pranimi i kushteve nuk u ruajt.");}}await start(sessionData.session);if(!profile){const existingMessage=$("authmsg").textContent.trim();if(!existingMessage)authMessage("Hyrja u verifikua, por profili nuk u hap. Rifresko faqen dhe provo përsëri.",true);}}catch(err){authMessage(err.message||"Hyrja dështoi. Provo përsëri.",true);$("email").value=identity;$("password").value=password}finally{if(btn){btn.disabled=false;btn.textContent="Hyr në sistem"}}};
// Login button click is handled by the early document-level listener above, including while the auth SDK is loading.
$("signupform").onsubmit=async e=>{e.preventDefault();const {error}=await db.auth.signUp({email:$("newemail").value.trim().toLowerCase(),password:$("newpass").value});if(error)authMessage(error.message,true);else authMessage("Regjistrimi u krye. Nëse kërkohet, konfirmo emailin dhe pastaj hyr në sistem.")};
$("logout").onclick=()=>db.auth.signOut();
$("menuBtn").onclick=()=>{const open=$("sidebar").classList.toggle("open");$("app").classList.toggle("menu-open",open);if(open){$("sidebar").scrollTop=0;document.body.style.overflow="hidden"}else{document.body.style.overflow=""}};$("app").addEventListener("click",e=>{if(e.target===$("app")&&$("app").classList.contains("menu-open")){$("sidebar").classList.remove("open");$("app").classList.remove("menu-open");document.body.style.overflow=""}});
applyEvoTheme();
const evoThemeSelect=$("evoThemeSelect");if(evoThemeSelect)evoThemeSelect.addEventListener("change",()=>applyEvoTheme(evoThemeSelect.value));
$("nav").onclick=e=>{const b=e.target.closest("button[data-page]");if(b)go(b.dataset.page)};
const mobileNav=$("evoMobileNav");
if(mobileNav)mobileNav.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.page)go(b.dataset.page);else if(b.id==="evoMoreNav")$("menuBtn").click()});
function renderEvoGlobalSearch(rawQuery){
 const root=$("evoGlobalSearchResults"),input=$("evoGlobalSearch");
 if(!root||!input)return;
 const normalize=value=>String(value??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("sq-AL").trim();
 const query=normalize(rawQuery);
 if(!query){root.innerHTML="";root.classList.add("hidden");return;}
 const results=[];
 const add=(type,title,detail,page,id,haystack)=>{
  if(results.length>=12||!normalize(haystack).includes(query))return;
  results.push({type,title,detail,page,id});
 };
 const userId=session?.user?.id;
 const visibleInstallations=(cache.installations||[]).filter(order=>admin()||order.status==="available"||order.claimed_by===userId);
 visibleInstallations.forEach(order=>{
  const project=(cache.projects||[]).find(item=>item.id===order.project_id);
  add("Instalim",order.customer_name||"Klient pa emër",[order.area,order.address,project?.name,order.phone,order.ott_username].filter(Boolean).join(" · "),"installations",order.id,[order.customer_name,order.area,order.address,project?.name,order.phone,order.modem_code,order.ott_username,order.ott_code].join(" "));
 });
 (cache.projects||[]).forEach(project=>{
  add("Projekt",project.name||"Projekt pa emër",project.location||project.client_name||"Hap projektet","projects",project.id,[project.name,project.location,project.client_name,project.description].join(" "));
 });
 if(admin())(cache.profiles||[]).filter(worker=>worker.role==="worker").forEach(worker=>{
  add("Punëtor",worker.full_name||worker.email||"Punëtor",worker.email||"Llogaria e punëtorit","workers",worker.id,[worker.full_name,worker.email,worker.phone].join(" "));
 });
 (cache.positions||[]).forEach(position=>{
  add("Pozicion",position.name||"Pozicion",position.code||position.unit||"Katalogu i pozicioneve","positions",position.id,[position.name,position.code,position.unit].join(" "));
 });
 (cache.priorityTasks||[]).forEach(task=>{
  add("Intervenim",task.title||"Intervenim",task.location||"Intervenimet","priorities",task.id,[task.title,task.location,task.description].join(" "));
 });
 const visible=results.slice(0,8);
 if(!visible.length){root.innerHTML='<div class="evo-search-empty">Nuk u gjet asnjë rezultat për “'+esc(rawQuery)+'”.</div>';root.classList.remove("hidden");return;}
 root.innerHTML=visible.map((item,index)=>'<button type="button" class="evo-global-search-result" role="option" aria-selected="false" data-evo-search-index="'+index+'" data-evo-search-type="'+item.type+'" data-evo-search-page="'+item.page+'" data-evo-search-id="'+esc(item.id||"")+'"><span class="evo-global-search-kind">'+esc(item.type)+'</span><span class="evo-global-search-copy"><b>'+esc(item.title)+'</b><small>'+esc(item.detail)+'</small></span><span class="evo-global-search-arrow">↗</span></button>').join("");
 root.classList.remove("hidden");
 root.querySelectorAll("[data-evo-search-page]").forEach(button=>button.addEventListener("click",async()=>{
  const type=button.dataset.evoSearchType,pageName=button.dataset.evoSearchPage,id=button.dataset.evoSearchId;
  const term=input.value;
  root.classList.add("hidden");input.value="";
  if(type==="Projekt"&&id&&admin()){await openProjectFromDashboard(id);return;}
  await go(pageName);
  if(type==="Instalim"){
   const field=$("installationSearch");
   if(field){field.value=term;field.dispatchEvent(new Event("input",{bubbles:true}));}
  }else if(type==="Pozicion"){
   const field=$("positionSearch");
   if(field){field.value=term;filterPositions(term);}
  }else if(type==="Projekt"&&id&&admin()){
   try{await openProjectWork(id)}catch(error){console.error("[EVO global search project]",error)}
  }
 }));
}
const evoGlobalSearchInput=$("evoGlobalSearch"),evoGlobalSearchResults=$("evoGlobalSearchResults");
if(evoGlobalSearchInput){
 evoGlobalSearchInput.addEventListener("input",()=>renderEvoGlobalSearch(evoGlobalSearchInput.value));
 evoGlobalSearchInput.addEventListener("keydown",event=>{
  if(event.key==="Escape"){evoGlobalSearchInput.value="";renderEvoGlobalSearch("");evoGlobalSearchInput.blur();}
  if(event.key==="Enter")evoGlobalSearchResults?.querySelector("button[data-evo-search-page]")?.click();
 });
 document.addEventListener("click",event=>{
  if(!event.target.closest(".evo-global-search"))evoGlobalSearchResults?.classList.add("hidden");
 });
}
function evoWorkerCanOpenPage(target){
 return ["dashboard","priorities","installations","projects","reports","annualleave"].includes(String(target||""));
}
const evoAdminOnlyPages=new Set(["core","workers","terms","finances","buildingbook","materials","guidelines","adminconfig"]);
async function go(p,fromPop=false){
 if(admin()&&!window.__evoAdminLabelsLoaded&&typeof window.loadEvoAdminLabels==="function"){try{await window.loadEvoAdminLabels()}catch(error){console.warn("[EVO admin labels] Konfigurimi nuk u ngarkua.",error)}}
 // Enforce role-based navigation centrally, including deep links and browser history.
 if(!admin()&&(!evoWorkerCanOpenPage(p)||evoAdminOnlyPages.has(p)))p="dashboard";
 page=p;try{const url=new URL(window.location.href);url.searchParams.set("page",p);const state={evoPage:p};if(fromPop)history.replaceState(state,"",url.pathname+url.search+url.hash);else history.pushState(state,"",url.pathname+url.search+url.hash)}catch(_){}$("sidebar").classList.remove("open");$("app").classList.remove("menu-open");document.body.style.overflow="";
 $("nav").querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));
 $("evoMobileNav")?.querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));
 const names={dashboard:"Paneli kryesor",core:"EVO CORE",reports:"Raportet e punës",priorities:"Intervenimet",installations:"Instalimet",projects:"Projektet",gpon:"Rahovica – Zgjerimi GPON",positions:"Katalogu i pozicioneve",workers:"Punëtorët",terms:"Pranimi i kushteve",finances:"Raporti financiar",buildingbook:"Kolaudimi dhe Libri Ndërtimor",materials:"Materialet / Depoja",guidelines:"Kushtet e punës",adminconfig:"Konfigurimi EVO",annualleave:admin()?"Pushimet vjetore":"Pushimet e mia"};
 $("topTitle").textContent=admin()?(window.evoAdminPageLabels?.[p]||names[p]||p):(names[p]||p);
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
  const sourceTable=table==="work_report_items"&&admin()?"evo_admin_work_report_items":table==="work_reports"&&admin()?"evo_admin_work_reports":table;
  const columns=table==="work_report_items"&&!admin()?"id,report_id,position_id,quantity,unit,description,created_at":table==="work_reports"&&!admin()?"id,worker_id,project_id,project_subproject_id,report_date,description,status,created_at,client_submission_id,source_intervention_task_id":"*";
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
 const workerRealtimeTables=["projects","work_positions","evo_worker_guidelines","profiles","evo_priority_tasks","evo_priority_task_updates","evo_installations","evo_installation_events","evo_installation_batches","evo_gpon_reports","evo_gpon_expansion_records"];
 const adminRealtimeTables=["evo_work_report_intelligence_items","evo_gpon_report_items","evo_contracts","evo_contract_items","evo_contract_settings","evo_project_finance","evo_intervention_finance","evo_intervention_finance_items","evo_intervention_expense_reports","evo_intervention_expense_report_items"];
 const tables=admin()?[...workerRealtimeTables,...adminRealtimeTables]:workerRealtimeTables;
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
   rows("projects"),rows("work_positions","name"),rows("work_reports","created_at"),rows("work_report_items"),admin()?rows("evo_work_report_intelligence_items"):Promise.resolve([]),
   admin()?rows("evo_project_subprojects","name"):Promise.resolve([])
  ]);
  const [projectsResult,positionsResult,reportsResult,itemsResult,intelligenceResult,subprojectsResult]=baseResults;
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
  cache.subprojects=subprojectsResult.status==="fulfilled"?(subprojectsResult.value||[]):[];
  if(admin()&&subprojectsResult.status!=="fulfilled")console.error("[EVO report subprojects read]",subprojectsResult.reason);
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
  try{const x=await installationApi({action:"list"});cache.installations=x.orders||[];cache.installationBatches=x.batches||[];cache.installationEntries=x.entries||[];cache.installationWorkers=x.workers||[];cache.installationEvents=x.events||[];cache.installationError=null}catch(x){cache.installationError=x.message||"Gabim";console.error("[EVO installations]",x)}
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
 root.addEventListener("change",event=>{const select=event.target.closest("[data-intervention-item] select[name=\"position_id\"]");if(!select||!root.contains(select))return;const row=select.closest("[data-intervention-item]"),unit=row?.querySelector("input[name=\"unit\"]"),selected=select.selectedOptions?.[0];if(unit&&selected?.dataset.unit)unit.value=selected.dataset.unit;});
 root.addEventListener("invalid",event=>{const control=event.target.closest("[data-intervention-item] select[name=\"position_id\"]");if(control&&root.contains(control)){event.preventDefault();alert("Zgjidh pozicionin nga lista para se ta dërgosh raportin.");control.focus();}},true);
 root.addEventListener("submit",async event=>{
  const expenseForm=event.target.closest("form[data-intervention-expense-form]");
  if(expenseForm&&root.contains(expenseForm)){
   event.preventDefault();
   const button=expenseForm.querySelector('button[type="submit"]');
   const items=[...expenseForm.querySelectorAll("[data-intervention-item]")].map(row=>({position_id:row.querySelector('[name="position_id"]')?.value||"",quantity:Number(row.querySelector('[name="quantity"]')?.value),unit:row.querySelector('[name="unit"]')?.value.trim()||"",description:row.querySelector('[name="description"]')?.value.trim()||""}));
   if(!items.length||items.some(x=>!x.position_id||!Number.isFinite(x.quantity)||x.quantity<=0||!x.unit)){alert("Plotëso pozicionet, sasitë dhe njësitë.");return}
   if(button){button.disabled=true;button.textContent="Duke dërguar..."}
   try{const result=await interventionExpenseApi({task_id:expenseForm.dataset.taskId,items});expenseForm.innerHTML='<div class="notice success">Raporti i shpenzimeve u dërgua për verifikim. '+(result.duplicate_prevented?'Raporti ekzistonte më parë.':'')+'</div>';}
   catch(error){if(button){button.disabled=false;button.textContent="Dërgo raportin e shpenzimeve"}alert(error.message||"Raporti i shpenzimeve nuk u dërgua.");}
   return;
  }

 });
 root.addEventListener("click",async event=>{
  const addItem=event.target.closest("[data-intervention-add-item]");
  if(addItem&&root.contains(addItem)){const box=addItem.parentElement.querySelector("[data-intervention-items]");if(box){const options='<option value="">Zgjidh pozicionin</option>'+(cache.positions||[]).filter(x=>x.is_active!==false).map(x=>'<option value="'+esc(x.id)+'" data-unit="'+esc(x.unit||"")+'">'+esc(admin()?x.name:shortWorkerPositionName(x.name))+'</option>').join("");box.insertAdjacentHTML("beforeend",interventionItemRow(options));}return}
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
 const options='<option value="">Zgjidh pozicionin</option>'+(cache.positions||[]).filter(x=>x.is_active!==false).map(x=>'<option value="'+esc(x.id)+'" data-unit="'+esc(x.unit||"")+'">'+esc(shortWorkerPositionName(x.name))+'</option>').join("");
 return '<form data-intervention-expense-form="true" data-task-id="'+esc(taskId)+'" style="display:grid;gap:8px;margin-top:10px;border:1px dashed var(--line);padding:10px;border-radius:10px"><b>Raport shpenzimesh (opsional)</b><p class="small muted">Dërgoje vetëm nëse ke pozicione/shpenzime për këtë intervenim. Mund ta mbyllësh intervenimin edhe pa këtë raport.</p><div data-intervention-items>'+interventionItemRow(options)+'</div><button type="button" data-intervention-add-item>+ Shto pozicion</button><button class="primary" type="submit">Dërgo raportin e shpenzimeve</button></form>';
}
function interventionItemRow(options){
 return '<div class="row" style="align-items:end;gap:8px;margin:6px 0" data-intervention-item><div class="field" style="flex:2"><label>Pozicioni</label><select name="position_id" required>'+options+'</select></div><div class="field" style="flex:1"><label>Sasia</label><input name="quantity" type="number" min="0.001" step="0.001" required placeholder="0"></div><div class="field" style="flex:1"><label>Njësia</label><input name="unit" maxlength="40" required placeholder="m/copë"></div><button type="button" data-intervention-remove-item>Hiq</button></div>';
}
function workerPriorityPanelHtml(){return dashboardInterventionsHtml();}
function ensureInstallationCompactStyles(){if($("evoInstallationCompactStyles"))return;const style=document.createElement("style");style.id="evoInstallationCompactStyles";style.textContent="#installationCards{display:grid;gap:10px}\n.evo-install-toolbar{display:flex;align-items:center;gap:8px;margin:12px 0 16px;min-width:0}\n.evo-install-toolbar .evo-install-add{flex:1;min-width:0;min-height:46px;padding:10px 16px;font-weight:800}\n.evo-install-icon-btn,.evo-install-more>summary{display:flex;align-items:center;justify-content:center;width:46px;height:46px;min-width:46px;padding:0;border:1px solid var(--line);border-radius:13px;background:rgba(17,31,49,.9);color:var(--text);font-size:22px;font-weight:800;cursor:pointer;list-style:none}\n.evo-install-more{position:relative;flex:0 0 auto}\n.evo-install-more>summary::-webkit-details-marker{display:none}\n.evo-install-more[open]>summary{border-color:var(--red);color:var(--red)}\n.evo-install-more-menu{position:absolute;right:0;top:calc(100% + 7px);z-index:30;min-width:175px;padding:6px;border:1px solid var(--line);border-radius:12px;background:#101b2a;box-shadow:0 12px 28px rgba(0,0,0,.38)}\n.evo-install-more-menu button{width:100%;padding:10px 12px;text-align:left;border-color:rgba(239,68,68,.35);color:#ff929a;background:rgba(80,20,30,.25)}\n.evo-batch-compact{padding:13px 15px;margin:0 0 14px}\n.evo-batch-compact .evo-section-heading{margin-bottom:8px}\n.evo-batch-compact .evo-section-heading h3{margin:0 0 3px}\n.evo-batch-compact .evo-section-heading p{margin:0}\n.evo-batch-row-compact{padding:8px 0 0;margin:0;border-top:1px solid rgba(100,130,160,.18)}\n.evo-batch-row-compact .installation-batch-meta b{font-size:15px}\n.evo-batch-row-compact .installation-batch-actions{gap:6px}\n.evo-install-compact-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:center;padding:14px 16px;margin:0;border:1px solid var(--line);border-left:4px solid var(--red);border-radius:14px;background:linear-gradient(110deg,rgba(13,28,47,.96),rgba(7,17,31,.94));min-width:0}\n.evo-install-compact-main{display:grid;grid-template-columns:minmax(190px,1.05fr) minmax(0,1.5fr);gap:18px;align-items:center;min-width:0}\n.evo-install-identity,.evo-install-data,.evo-install-actions{min-width:0}\n.evo-install-identity h3{margin:0 0 6px;font-size:18px;line-height:1.25;overflow-wrap:anywhere}\n.evo-install-identity .evo-install-place,.evo-install-identity .evo-install-phone{font-size:13px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere;white-space:normal}\n.evo-install-data{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 12px}\n.evo-install-data-item{min-width:0}\n.evo-install-data-label{display:block;color:var(--muted);font-size:10px;font-weight:800;letter-spacing:.5px;margin-bottom:3px}\n.evo-install-data-value{display:block;font-size:13px;font-weight:650;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;white-space:normal}\n.evo-install-actions{display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:8px;max-width:260px}\n.evo-install-status{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:800;white-space:normal;text-align:center;line-height:1.2}\n.evo-install-status.available,.evo-install-status.completed{background:rgba(30,170,95,.16);border:1px solid rgba(30,190,110,.55);color:#67e8a4}\n.evo-install-status.claimed,.evo-install-status.in_progress{background:rgba(52,130,220,.16);border:1px solid rgba(52,130,220,.55);color:#8fc7ff}\n.evo-install-status.not_possible{background:rgba(225,50,65,.16);border:1px solid rgba(225,50,65,.55);color:#ff929a}\n.evo-install-action-buttons{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:100%}\n.evo-install-action-buttons button{padding:8px 10px;font-size:12px;white-space:normal;overflow-wrap:anywhere}\n.evo-install-action-buttons .evo-install-claim{background:#07864f;border-color:#18b978;color:white;font-weight:800;min-width:190px}\n.evo-install-card-footer{grid-column:1/-1;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid rgba(100,130,160,.22);padding-top:8px;min-width:0}\n.evo-install-card-footer details{min-width:0;max-width:100%;font-size:12px}\n.evo-install-card-footer summary{cursor:pointer;color:var(--muted);overflow-wrap:anywhere}\n.evo-install-card-footer ul{margin:8px 0 0;padding-left:20px;overflow-wrap:anywhere}\n.evo-install-comment{flex:1;min-width:min(100%,220px);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}\n.evo-installation-panel{padding:16px}\n.evo-installation-panel #installationCounters{line-height:1.6;overflow-wrap:anywhere}\n.evo-install-error-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:170px;padding:24px;text-align:center;border:1px dashed rgba(230,75,88,.5);border-radius:12px;background:rgba(74,28,36,.22)}\n.evo-install-error-state b{font-size:17px;color:#ff9aa4}\n.evo-install-error-state p{max-width:520px;margin:0;color:var(--muted);line-height:1.5}\n.evo-install-error-state button{margin-top:6px}\n@media(max-width:1050px){\n .evo-install-compact-card{grid-template-columns:minmax(0,1fr)}\n .evo-install-compact-main{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}\n .evo-install-actions{grid-column:1/-1;max-width:none;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap}\n .evo-install-action-buttons{justify-content:flex-start}\n}\n@media(max-width:640px){\n .evo-install-compact-card{padding:12px;gap:10px}\n .evo-install-compact-main{grid-template-columns:minmax(0,1fr);gap:10px}\n .evo-install-data{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n .evo-install-actions{grid-column:auto;align-items:stretch;flex-direction:column}\n .evo-install-action-buttons{width:100%;justify-content:stretch}\n .evo-install-action-buttons button{flex:1 1 130px;min-width:0}\n .evo-install-action-buttons .evo-install-claim{flex:1 1 100%;min-width:0}\n .evo-install-card-footer{flex-direction:column}\n .evo-install-comment{min-width:0;width:100%}\n .evo-installation-panel{padding:12px}\n #app #installationSummary.evo-install-summary-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;overflow:visible!important;overflow-x:visible!important;overflow-y:visible!important;scroll-snap-type:none!important;padding:0!important;margin:0 0 12px!important;width:100%;min-width:0}\n #app #installationSummary .evo-install-kpi{display:flex;flex:initial!important;min-width:0!important;min-height:66px;padding:9px 10px!important;gap:7px!important;scroll-snap-align:none!important;align-items:center}\n #app #installationSummary .evo-kpi-icon{display:inline-flex;flex:0 0 20px;width:20px;height:20px;align-items:center;justify-content:center;font-size:15px!important;line-height:1!important;opacity:.9}\n #app #installationSummary .evo-install-kpi>span:last-child{min-width:0;flex:1}\n #app #installationSummary .evo-install-kpi small{font-size:10px!important;line-height:1.2!important;margin-top:0!important;overflow-wrap:anywhere}\n #app #installationSummary .evo-install-kpi b{font-size:21px!important;line-height:1.05;margin-top:3px}\n @media(max-width:380px){\n  #app #installationSummary.evo-install-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}\n  #app #installationSummary .evo-install-kpi{padding:8px!important;gap:5px!important}\n  #app #installationSummary .evo-kpi-icon{flex-basis:17px;width:17px;height:17px;font-size:13px!important}\n  #app #installationSummary .evo-install-kpi b{font-size:20px!important}\n }\n}";document.head.appendChild(style)}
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
 v.innerHTML=shell("Instalimet",isAdmin?"Menaxho listën e vetme të instalimeve Telekom.":"Zgjedh një instalim të lirë dhe raporto realizimin.")+
 '<div class="evo-install-toolbar">'+(isAdmin?'<button id="newInstallationBtn" class="primary evo-install-add" type="button">＋ Shto instalime</button>':"")+'<button type="button" id="refreshInstallationsBtn" class="evo-install-icon-btn" aria-label="Rifresko instalimet" title="Rifresko instalimet">↻</button>'+(isAdmin?'<details class="evo-install-more"><summary aria-label="Veprime të tjera" title="Veprime të tjera">⋮</summary><div class="evo-install-more-menu"><button id="resetInstallationsBtn" type="button">⟲ Reset ciklin</button></div></details>':"")+'</div>'+
 (isAdmin?'<div id="installationForm"></div><div id="installationBatches" class="hidden" aria-hidden="true"></div>':"")+
 '<section class="card evo-installation-panel"><div class="evo-section-heading"><div><h3>Gjendja e instalimeve</h3><p class="small muted">Të gjitha instalimet ndahen sipas statusit. Të lirat shfaqen të parat, të kryerat në fund.</p></div></div><div id="installationSummary" class="evo-install-summary-grid"></div><div class="evo-install-filters"><div class="field"><label for="installationSearch">Kërko klientin</label><input id="installationSearch" type="search" placeholder="Emri, telefoni, modemi, username, OTT ose adresa…" autocomplete="off"></div><div class="field"><label for="installationStatusFilter">Statusi</label><select id="installationStatusFilter"><option value="all">Të gjitha statuset</option><option value="available">Të lira</option><option value="taken_progress">Të marra / Në proces</option><option value="completed">Të kryera</option><option value="not_possible">S’bëhet instalimi</option></select></div></div><div id="installationCounters" class="evo-install-counters" aria-live="polite"></div><div id="installationCards"></div></section>';
 const refreshButton=$("refreshInstallationsBtn");
 if(refreshButton)refreshButton.addEventListener("click",async()=>{
  refreshButton.disabled=true;refreshButton.textContent="Duke rifreskuar…";
  try{const x=await installationApi({action:"list"});cache.installations=x.orders||[];cache.installationBatches=x.batches||[];cache.installationEntries=x.entries||[];cache.installationWorkers=x.workers||[];cache.installationEvents=x.events||[];cache.installationError=null;renderInstallations()}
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
  $("installationBatches").innerHTML='<div class="installation-batch-row evo-batch-row-compact"><div class="installation-batch-meta"><b>'+total+' instalime</b><div class="small muted">'+completed+'/140 të përfunduara</div>'+(completed>=140?'<div class="pill green">✓ Cikli arriti 140 instalime të përfunduara — gati për mbyllje</div>':"")+'</div><div class="installation-batch-actions">'+(singleBatch?.is_published?'<span class="pill green">✓ Publikuar</span>':'<span class="pill">Lista nuk është publikuar</span>')+'</div></div>';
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
   ?'<button type="button" onclick="editInstall(\''+order.id+'\')">✎ Ndrysho</button>'+((order.status==="claimed"||order.status==="in_progress")?'<button class="danger" type="button" onclick="releaseInstall(\''+order.id+'\')">Liro</button>':((order.status==="completed"||order.status==="not_possible")?'<button type="button" onclick="reopenInstall(\''+order.id+'\')">Rikthe në listë</button>':""))+'<button class="danger" type="button" onclick="deleteInstall(\''+order.id+'\')">Fshi klientin</button>'
   :(order.status==="available"?'<button type="button" class="primary evo-install-claim" onclick="claimInstall(\''+order.id+'\')">✓ Merr përsipër</button>':own&&![ "completed","not_possible"].includes(order.status)?'<button type="button" class="primary" onclick="openInstallUpdate(\''+order.id+'\')">Hap klientin</button>':"");
  const place=[order.area,order.address].filter(Boolean).map(esc).join(" · ");
  const phone=localCustomerPhone(order.phone);
  const phoneMarkup=phone?'<a href="tel:'+esc(phone.dial)+'" aria-label="Thirr klientin '+esc(phone.display)+'" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(148,163,184,.45);text-underline-offset:3px;display:inline-block;min-height:28px;padding:3px 0;touch-action:manipulation">'+esc(phone.display)+'</a>':"Pa telefon";
  const footer=(entries.length?'<details><summary>Materialet / shpenzimet ('+entries.length+')</summary><ul>'+entries.map(item=>'<li>'+esc(item.description)+' — '+esc(item.quantity)+' '+esc(item.unit)+(isAdmin&&item.amount!=null?' · '+esc(item.amount)+' €':"")+'</li>').join("")+'</ul></details>':'<span class="small muted">Materialet / shpenzimet: 0</span>')+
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
 if(query){
  const results=orders.slice();
  root.innerHTML=results.length
   ?'<section class="evo-install-group is-search-results" open><summary style="display:flex;align-items:center;gap:10px;padding:15px 17px;font-weight:800"><span aria-hidden="true">⌕</span><span>Rezultatet e kërkimit</span><span class="evo-group-count">'+results.length+'</span></summary><div class="evo-install-group-body">'+results.map((item,index)=>{const markup=card(item);return markup.replace('class="evo-install-row-number"></span>','class="evo-install-row-number">'+(index+1)+'</span>')}).join("")+'</div></section>'
   :empty("Nuk u gjet klient me këtë kërkim.");
  return;
 }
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
  lc:["lc","lc code","kodi lc","kod lc","contract lc"],
  username:["username","user name","user","login","account username"],
  ott_username:["ott username","username ott","ott user","ott user name","ott login","ott account","ott email","email ott"],
  ott_code:["kodi ott","ott code","ott password","password ott","password","pin","activation code","activation pin","kodi"],
  modem_code:["modemi","modem","modem code","serial modem","model modem","router code"]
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
function installParseTelekomOcr(words,width){
 const valid=(words||[]).filter(w=>w&&w.text&&String(w.text).trim()&&Number(w.confidence??100)>=25&&w.bbox);
 if(!valid.length||!Number(width))return [];
 const normalized=valid.map(w=>({text:String(w.text).trim().replace(/\s+/g," "),x:(Number(w.bbox.x0)+Number(w.bbox.x1))/2,y:(Number(w.bbox.y0)+Number(w.bbox.y1))/2,h:Math.max(1,Number(w.bbox.y1)-Number(w.bbox.y0))})).sort((a,b)=>a.y-b.y||a.x-b.x);
 const heights=normalized.map(w=>w.h).sort((a,b)=>a-b),medianH=heights[Math.floor(heights.length/2)]||16;
 const tolerance=Math.max(4,Math.min(10,medianH*.42)),lines=[];
 for(const word of normalized){
  let line=null,best=Infinity;
  for(const candidate of lines){const delta=Math.abs(candidate.y-word.y);if(delta<=tolerance&&delta<best){line=candidate;best=delta}}
  if(!line){line={y:word.y,words:[]};lines.push(line)}
  line.words.push(word);const ys=line.words.map(w=>w.y).sort((a,b)=>a-b);line.y=ys[Math.floor(ys.length/2)];
 }
 const leftEdge=Math.min(...normalized.map(w=>w.x))/width;
 const cuts=leftEdge>.13?[.22,.31,.445,.54,.72,.786,.862,.985]:[.105,.204,.336,.431,.61,.674,.75,.955];
 const lineRows=lines.sort((a,b)=>a.y-b.y).map(line=>{
  const cells=Array.from({length:9},()=>[]);
  for(const w of line.words.sort((a,b)=>a.x-b.x)){
   const p=w.x/width;let idx=cuts.findIndex(c=>p<c);if(idx<0)idx=8;
   cells[idx].push(w.text);
  }
  return {cells:cells.map(c=>c.join(" ").replace(/\s+/g," ").trim()),y:line.y};
 });
 const records=[];let current=null;
 for(const row of lineRows){
  const cells=row.cells,lineY=row.y;
  const serial=String(cells[0]||"").replace(/\D/g,"");
  const name=String(cells[1]||"").trim();let nameAdded=false;
  if(serial){
   if(name){
    // Join only tightly wrapped serial/name fragments; distinct customer rows
    // are separated by a larger vertical gap and must start a new record.
    if(current&&current.name&&lineY-current.serialY<=18&&current.serial.length===1&&serial.length===1){
     current.serial+=serial;
     current.name+=(current.name?" ":"")+name;
     current.serialY=lineY;
     current.lastY=lineY;
     nameAdded=true;
    }else{
     current={serial,name,address:"",phone:"",service:"",initials:"",technician:"",credentials:"",lastY:lineY,serialY:lineY};
     records.push(current);
    }
   }else if(current&&current.name.length===0){
    current.serial+=serial;current.lastY=lineY;
    continue;
   }else{
    current={serial,name:"",address:"",phone:"",service:"",initials:"",technician:"",credentials:"",lastY:lineY};
    records.push(current);
    continue;
   }
  }
  if(!current)continue;
  if(name&&!nameAdded&&!(serial&&current.name===name))current.name+=(current.name?" ":"")+name;
  current.lastY=lineY;
  const fields=["address","phone","service","initials","technician","credentials"];
  for(let i=0;i<fields.length;i++)if(cells[i+2])current[fields[i]]+=(current[fields[i]]?" ":"")+cells[i+2];
 }
 const orders=[];
 for(const r of records){
  const customer=String(r.name||"").replace(/\s+/g," ").trim();
  if(customer.length<3)continue;
  const phone=String(r.phone||"").replace(/[^\d+]/g,"");
  const credentials=String(r.credentials||"").replace(/\s+/g," ").trim();
  const intMatch=credentials.match(/\bINT[-\s]?([A-Z0-9]+)/i);
  const ottMatch=credentials.match(/\bOTT[-\s]?([A-Z0-9]+)/i);
  const email=(credentials.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+/i)||[])[0]||"";
  const issues=[];
  if(phone.replace(/\D/g,"").length<8)issues.push("Telefoni duhet kontrolluar.");
  if(!intMatch&&!ottMatch)issues.push("Mungon kodi INT/OTT; kontrollo manualisht.");
  orders.push({
   customer_name:customer,
   address:String(r.address||"").trim(),
   area:String(r.technician||"").trim(),
   phone,
   ott_username:email,
   modem_code:intMatch?("INT-"+intMatch[1]):"",
   ott_code:ottMatch?ottMatch[1]:"",
   service_type:String(r.service||"").trim(),
   _ocr_line:issues.join(" ")
  });
 }
 return orders;
}
function installParseCsv(text){
 const records=[],rows=[];let field="",row=[],quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted}else if(ch===','&&!quoted){row.push(field);field=""}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=""}else field+=ch}
 row.push(field);if(row.some(x=>x.trim()))rows.push(row);
 const head=rows.shift()||[];for(const cells of rows)records.push(Object.fromEntries(head.map((key,i)=>[key,cells[i]||""])));return records;
}
async function installReadUpload(file){
 const name=file.name.toLowerCase();
 if(file.size>12*1024*1024)throw Error("Skedari duhet të jetë më i vogël se 12 MB.");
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
  const result=await worker.recognize(image);
  text+="\n"+result.data.text;
  const width=image.width||image.naturalWidth||1400;
  orders.push(...installParseTelekomOcr(result.data.words,width));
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
 installImportBusy=true;const status=document.getElementById("installImportStatus");if(status)status.textContent="Duke lexuar "+file.name+" me njohje shqip/anglisht…";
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
 $("installationForm").innerHTML='<div class="card"><h3>'+(existingBatch?"Shto instalime në listën ekzistuese":"Listë e re / instalime shtesë")+'</h3><form id="if" class="formgrid"><input type="hidden" name="batch_id" value="'+(existingBatch?existingBatch.id:"")+'"><div class="field"><label>Projekti i instalimeve</label><select name="project_id" required><option value="">Zgjidh projektin</option>'+((cache.projects||[]).filter(p=>p.status==="active").map(p=>'<option value="'+p.id+'" '+(existingBatch&&existingBatch.project_id===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join(""))+'</select></div><div class="field"><label>Emri i listës</label><input name="title" value="Instalimet Telekom" readonly required></div><div class="field"><label>Burimi</label><input name="source" value="Telekomi"></div><div class="field"><label>Data</label><input name="received_on" type="date" value="'+(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")})()+'"></div><div class="field full"><label>Ngarko fotografi, PDF ose Excel</label><input type="file" id="installationImportFile" accept=".jpg,.jpeg,.png,.webp,.pdf,.xlsx,.xls,.csv,image/*,application/pdf"><div class="small muted" id="installImportStatus">Leximi nga fotografia kërkon kontroll manual. Asgjë nuk ruhet pa shtypur Ruaj listën.</div></div><div class="field full hidden"><label>Teksti origjinal i lexuar nga foto/PDF</label><textarea id="installOcrText" rows="6" readonly></textarea></div><div class="field full"><div id="installRows"></div><button type="button" onclick="addInstallRow()">+ Shto klient</button></div><div class="field"><button class="primary">Ruaj listën</button></div></form></div>';
 const importInput=$("installationImportFile");
 if(importInput){
  importInput.addEventListener("click",()=>{importInput.value="";});
  importInput.addEventListener("change",()=>{if(importInput.files&&importInput.files.length)void importInstallationFile(importInput);});
 }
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
function addInstallRow(){const root=$("installRows");if(!root)return;const f=document.createElement("fieldset");f.className="install-row";f.style.cssText="border:1px solid var(--line);padding:10px;margin:10px 0;border-radius:10px";f.innerHTML='<legend>Porosi e re</legend><div class="formgrid"><div class="field"><label>Emri *</label><input name="customer_name" required></div><div class="field"><label>ID e porosisë</label><input name="external_order_no"></div><div class="field"><label>Lloji i shërbimit</label><input name="service_type" value="Internet + TV"></div><div class="field"><label>Zona / fshati</label><input name="area"></div><div class="field"><label>Adresa</label><input name="address"></div><div class="field"><label>Telefoni</label><input name="phone"></div><div class="field"><label>LC</label><input name="lc"></div><div class="field"><label>Username</label><input name="username"></div><div class="field"><label>Modemi</label><input name="modem_code"></div><div class="field"><label>OTT username</label><input name="ott_username"></div><div class="field"><label>Kodi OTT</label><input name="ott_code"></div></div><button type="button" onclick="this.closest(\'fieldset\').remove()">Hiq klientin</button>';root.appendChild(f)}
async function publishInstallations(id){if(!confirm("Publiko listën për të gjithë punëtorët?"))return;try{const r=await installationApi({action:"publish",batch_id:id});alert("U publikuan "+r.published+" instalime.");await refresh();go("installations")}catch(e){alert(e.message)}}
async function deleteInstall(id){
 if(!admin())return;
 const order=(cache.installations||[]).find(x=>x.id===id);
 if(!order){alert("Klienti nuk u gjet. Rifresko listën.");return}
 if(!confirm("Të hiqet klienti "+(order.customer_name||"")+" nga lista?\\n\\nAi do të largohet menjëherë edhe nga llogaria e punëtorit. Historiku ruhet për auditim."))return;
 try{
  await installationApi({action:"delete_order",installation_id:id});
  await refresh();go("installations");
  alert("Klienti u hoq nga lista dhe nga llogaria e punëtorit.");
 }catch(error){alert(error.message||"Klienti nuk u fshi. Të dhënat nuk u ndryshuan.");}
}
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
 const order=(cache.installations||[]).find(item=>item.id===id);
 if(!order)return alert("Klienti nuk u gjet. Rifresko listën.");
 const modal=document.createElement("div");modal.id="evoInstallUpdateModal";
 modal.style.cssText="position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72)";
 modal.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="evoInstallUpdateTitle" style="width:min(440px,100%);max-height:90dvh;overflow:auto;background:var(--card,#102238);color:var(--text,#fff);border:1px solid rgba(148,163,184,.28);border-radius:18px;padding:20px"><h2 id="evoInstallUpdateTitle">Klienti: '+esc(order.customer_name||"")+'</h2><label for="evoInstallUpdateStatus">Statusi</label><select id="evoInstallUpdateStatus" style="width:100%;min-height:46px;margin:8px 0 14px"><option value="completed" '+(order.status==="completed"?"selected":"")+'>E kryer</option><option value="in_progress" '+(["claimed","in_progress"].includes(order.status)?"selected":"")+'>Në proces</option><option value="not_possible" '+(order.status==="not_possible"?"selected":"")+'>S\u2019bëhet</option></select><label for="evoInstallUpdateComment">Komenti</label><textarea id="evoInstallUpdateComment" rows="3" maxlength="4000" placeholder="Shkruaj koment nëse ka…" style="box-sizing:border-box;width:100%;min-height:82px;margin:8px 0 14px;padding:12px">'+esc(order.comment||"")+'</textarea><div style="display:grid;gap:9px"><button type="button" id="evoInstallCloseClient" class="primary" style="min-height:46px">Mbyll klientin</button><button type="button" id="evoInstallUpdateCancel">Anulo</button></div></section>';
 document.body.appendChild(modal);
 const statusField=modal.querySelector("#evoInstallUpdateStatus"),textarea=modal.querySelector("#evoInstallUpdateComment"),closeButton=modal.querySelector("#evoInstallCloseClient");
 const close=()=>modal.remove();
 modal.querySelector("#evoInstallUpdateCancel").addEventListener("click",close);
 modal.addEventListener("click",event=>{if(event.target===modal)close()});
 closeButton.addEventListener("click",async()=>{
  const status=statusField.value,comment=textarea.value.trim();
  if(status==="not_possible"&&!comment){textarea.focus();alert("Shkruaj arsyen pse nuk bëhet.");return}
  closeButton.disabled=true;closeButton.textContent="Duke ruajtur…";
  try{await installationApi({action:"update_status",installation_id:id,status,comment});close();await refresh();go("installations")}
  catch(error){closeButton.disabled=false;closeButton.textContent="Mbyll klientin";alert(error.message||"Ndryshimi nuk u ruajt.")}
 });
 statusField.focus();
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
    +(!adminMode&&!closed&&task.claimed_by===profile.id?priorityExpenseFormHtml(task.id):"")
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
 root.innerHTML='<div class="card"><h3>Intervenim i ri</h3><p class="small muted">Regjistro një ndërhyrje në rrjet, defekt, montim FDB-je ose punë tjetër që duhet të merret përsipër nga një punëtor.</p><form id="priorityTaskCreate" class="formgrid"><div class="field full"><label>Projekti</label><div class="notice">Ky intervenim lidhet automatikisht me projektin <b>Intervenimet</b>.</div></div><div class="field full"><label>Emri i klientit *</label><input name="client_name" maxlength="200" required placeholder="Emri dhe mbiemri i klientit"></div><div class="field full"><label>Titulli i intervenimit *</label><input name="title" maxlength="160" required placeholder="P.sh. Montimi i FDB-së"></div><div class="field full"><label>Lokacioni *</label><input name="location" maxlength="300" required placeholder="Fshati, rruga, FDB/ODF ose pika e defektit"></div><div class="field full"><label>Përshkrimi dhe udhëzimet *</label><textarea name="description" maxlength="4000" required placeholder="Shkruaj çfarë duhet të kryhet, materialet dhe udhëzimet..."></textarea></div><div class="field full"><div class="notice">Intervenimi shfaqet për të gjithë punëtorët. Pas riparimit, punëtori shkruan komentin dhe e mbyll intervenimin.</div><div class="row"><button class="primary" type="submit">Dërgo ndërhyrjen te punëtorët</button><button type="button" onclick="document.getElementById(\'priorityTaskForm\').innerHTML=\'\'">Anulo</button></div></div></form></div>';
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
    alert(admin()?"Raporti u ruajt dhe intervenimi u mbyll. Vlera sipas kontratës: "+Number(result.calculated_total||0).toFixed(2)+" €":"Raporti u ruajt dhe intervenimi u mbyll me sukses.");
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
async function renderFinanceManagement(){
 if(!admin()){$("view").innerHTML=msg("Vetëm administratori ka qasje.","error");return}
 const v=$("view"),eur=n=>Number(n||0).toLocaleString("sq-AL",{style:"currency",currency:"EUR"}),today=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Belgrade"}),month=today.slice(0,7);
 v.innerHTML=shell("Financat","Kontratat, shpenzimet operative dhe pagat — të ndara.",'<button id="finRefresh">↻ Rifresko</button>')+
 '<div class="row" style="gap:8px;flex-wrap:wrap;margin:12px 0"><button type="button" data-fin-tab="overview">Përmbledhja financiare</button><button type="button" data-fin-tab="contracts">Kontratat</button><button type="button" data-fin-tab="payments">Pagesat e projekteve</button><button type="button" data-fin-tab="expenses">Shpenzimet operative</button><button type="button" data-fin-tab="payroll">Pagat mujore</button><button type="button" data-fin-tab="interventions">Financat e intervenimeve</button><button type="button" data-fin-tab="expense_reports">Raportet e shpenzimeve</button></div><div id="finBody"></div>';
 const root=$("finBody");
 const selectedPayrollMonth=String(window.__evoPayrollMonth||month);
 const requestedAbsenceWorkerId=String(window.__evoAbsenceWorkerId||"");
 window.__evoAbsenceWorkerId=null;
 const payrollEnsureResult=financeSection==="payroll"?await db.rpc("evo_ensure_monthly_payroll",{p_month:selectedPayrollMonth+"-01"}):{error:null};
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
 if(payrollEnsureResult.error)financeFailures.push("Gjenerimi automatik i pagave: "+payrollEnsureResult.error.message);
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
 let workerAbsences=[],workerAbsenceArchives=[],workerAbsenceLoadError=null;
 if(financeSection==="payroll"){
  const absenceMonthStart=selectedPayrollMonth+"-01";
  const absenceMonthEnd=new Date(Date.UTC(Number(selectedPayrollMonth.slice(0,4)),Number(selectedPayrollMonth.slice(5,7)),1)).toISOString().slice(0,10);
  const [absenceRowsResult,absenceArchiveResult]=await Promise.all([
   db.from("evo_worker_absences").select("*").gte("absence_date",absenceMonthStart).lt("absence_date",absenceMonthEnd).order("absence_date",{ascending:false}),
   db.from("evo_worker_absence_monthly_closeouts").select("*").order("absence_month",{ascending:false})
  ]);
  if(absenceRowsResult.error||absenceArchiveResult.error){
   workerAbsenceLoadError=[absenceRowsResult.error?.message,absenceArchiveResult.error?.message].filter(Boolean).join("; ");
  }else{
   workerAbsences=absenceRowsResult.data||[];
   workerAbsenceArchives=absenceArchiveResult.data||[];
  }
 }
 const interventionWorkReportByTask=new Map((cache.reports||[]).filter(report=>!!report.source_intervention_task_id).map(report=>[report.source_intervention_task_id,report]));
 const interventionFinanceApproved=financeRow=>{const report=interventionWorkReportByTask.get(financeRow.priority_task_id);return !report||report.status==="approved";};
 const gponReports=gponReportsResult.data||[],gponItems=gponItemsResult.data||[],projectEntries=projectEntriesResult.data||[],interventionReportIds=new Set((cache.reports||[]).filter(r=>!!r.source_intervention_task_id).map(r=>r.id)),workReportBilling=(billingResult.data||[]).filter(x=>x.source_module==="work_report"&&!interventionReportIds.has(x.source_record_id)),installationBilling=(billingResult.data||[]).filter(x=>x.source_module==="installation");
 const pname=id=>cache.projects.find(p=>p.id===id)?.name||"Projekt";
 const workerName=id=>cache.profiles.find(p=>p.id===id)?.full_name||cache.profiles.find(p=>p.id===id)?.email||"Punëtor";
 const activeProjects=cache.projects.filter(p=>p.status==="active");
 const opts=activeProjects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("");
 const workers=cache.profiles.filter(p=>p.role==="worker"&&p.is_active!==false).map(p=>'<option value="'+esc(p.id)+'">'+esc(workerName(p.id))+'</option>').join("");
 const tabs=v.querySelectorAll("[data-fin-tab]");tabs.forEach(b=>b.classList.toggle("primary",b.dataset.finTab===financeSection));
 if(financeSection==="overview"){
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
  const isTelekomLot4Contract=contract?.contract_code==="TK-LOT4-FERIZAJ";
  const accessoryContractResult=isTelekomLot4Contract?await db.from("evo_contract_items").select("item_code,unit,unit_price,description").eq("contract_id",contract.id).eq("item_code","32.0").ilike("description","%ankoruese%").maybeSingle():{data:null,error:null};
  const accessoryContractItem=accessoryContractResult.data||null;
  const hasTelekomAccessoryRule=isTelekomLot4Contract&&!!accessoryContractItem;
  const accessoryContractRate=hasTelekomAccessoryRule&&Number.isFinite(Number(accessoryContractItem.unit_price))?eur(accessoryContractItem.unit_price)+"/"+(accessoryContractItem.unit==="metër"?"m":esc(accessoryContractItem.unit))+" · poz. "+esc(accessoryContractItem.item_code):"Kërkon verifikim të kontratës";
  const approvedGponReports=gponReports.filter(r=>r.status==="approved");
  const approvedGponIds=new Set(approvedGponReports.map(r=>r.id));
  const approvedGponItems=gponItems.filter(x=>approvedGponIds.has(x.report_id));
  const linkedSourceIds=new Set([...approvedGponItems.map(x=>x.source_report_item_id),...projectEntries.map(x=>x.source_report_item_id)].filter(Boolean));
  const independentProjectEntries=projectEntries.filter(x=>!x.source_report_item_id);
  const gponPrice=x=>{const p=x.approved_unit_price??x.unit_price;return p===null||p===undefined||p===""?null:Number(p)};
  // Kapse FLAT, fundore dhe pajisjet ankoruese janë evidencë e materialit të implementuar,
  // jo pozicione të veçanta të faturueshme. Mos i paraqit si mungesë çmimi dhe mos i faturo dy herë:
  // pozicioni 32.0 i kontratës përfshin pajisjet ankoruese në çmimin e kabllos ajrore.
  const isGponImplementedAccessory=x=>hasTelekomAccessoryRule&&/^(fundore|kapse flat|pajisje ankoruese adss|pajisje ankoruese për flet)$/i.test(String(x.position_name||"").trim());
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
  const isMaterialEvidenceOnlyWorkItem=x=>{if(!hasTelekomAccessoryRule)return false;const name=String(cache.positions.find(p=>p.id===x.position_id)?.name||x.description||"").trim();return /^1x8,\s*sc\/upc$/i.test(name)||/^sc\/upc\s*-\s*sc\/apc,\s*\d+\s*m$/i.test(name)};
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
  root.innerHTML=financeWarning+'<section class="card"><h3>Regjistro kontratë të re nga Excel</h3><p class="small muted">Ngarko kontratën tënde. EVO lexon kodin, përshkrimin, njësinë, sasinë dhe çmimin. Kontrata e re ruhet veçmas derisa ta aktivizosh.</p><div class="grid"><div class="field"><label>Klienti</label><input id="evoImportClient" placeholder="IPKO / Telekom"></div><div class="field"><label>Kodi i kontratës</label><input id="evoImportCode" placeholder="p.sh. IPKO-2027"></div><div class="field"><label>Emri i kontratës</label><input id="evoImportTitle" placeholder="Punët ndërtimore dhe profesionale"></div><div class="field"><label>Skedari Excel</label><input id="evoImportFile" type="file" accept=".xlsx,.xls"></div></div><div id="evoImportStatus" class="small muted">Zgjidh skedarin dhe kontrolloje para ruajtjes.</div><button type="button" id="evoImportPreview">Kontrollo Excel-in</button><button type="button" id="evoImportSave" class="primary" disabled>Ruaje kontratën</button></section><section class="card"><h3>Kontrata qendrore e EVO-s</h3><p class="muted">Kontrata e zgjedhur këtu përdoret vetëm për projektet e reja. Projektet ekzistuese dhe raportet historike nuk ndryshohen. Ndërrimi i parazgjedhjes ruhet në historik.</p><div class="field"><label>Kontrata bazë për projektet e reja</label><select id="evoDefaultContract">'+contractOptions+'</select></div><div class="field"><label>Shënim për ndryshimin (opsional)</label><input id="evoContractChangeNote" maxlength="500" placeholder="p.sh. Kalim nga Telekomi në IPKO"></div><button type="button" class="primary" id="evoApplyDefaultContract">Vendos kontratën për projektet e reja</button><p class="small muted">Projektet e mbyllura dhe raportet historike nuk ndryshohen nga ky veprim.</p></section>'+
   '<div class="grid">'+stat("Kontrata e parazgjedhur",esc(contract.client_name),"Burimi qendror i çmimeve")+stat("Linja kontraktuale",String(contractItems.length),"48 pozicione kryesore / "+contractItems.length+" nënpozicione")+stat("Projekte aktive të lidhura",String(linked.filter(p=>p.status==="active").length),"Nga "+cache.projects.filter(p=>p.status==="active").length+" projekte aktive")+'</div>'+
   '<section class="card"><h3>'+esc(contract.title)+'</h3><p class="muted">Kategoria: '+esc(contract.category)+' · '+(contract.vat_included?'Çmimet me TVSH':'Çmimet pa TVSH')+' · '+esc(contract.currency||"EUR")+'</p><h2>'+eur(contract.contract_total_gross)+'</h2><p class="small muted">Vlera e kontratës ruhet vetëm një herë. Sasia e vlerësuar është kufiri kontraktual, jo realizimi i projektit.</p></section>'+
   '<section class="card"><h3>Projektet e lidhura me kontratën</h3><div class="tablewrap"><table><thead><tr><th>Nr.</th><th>Projekti</th><th>Statusi</th><th>Hapur më</th><th>Mbyllur më</th></tr></thead><tbody>'+linked.map(p=>'<tr><td>'+esc(p.project_number??"—")+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.status||"—")+'</td><td>'+esc(p.opened_at?new Date(p.opened_at).toLocaleDateString("sq-AL"):"—")+'</td><td>'+esc(p.closed_at?new Date(p.closed_at).toLocaleDateString("sq-AL"):"—")+'</td></tr>').join("")+'</tbody></table></div></section>'+
   '<section class="card"><h3>Lista e çmimeve të kontratës</h3><p class="small muted">Çmimet importohen nga kontrata e zgjedhur. Raportet lidhen me kodin kontraktual dhe njësinë përkatëse.</p><div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Poz.</th><th>Përshkrimi</th><th>Specifikimi</th><th>Njësia</th><th>Sasia</th><th>Çmimi / njësi</th></tr></thead><tbody>'+contractItems.map(x=>'<tr><td>'+esc(x.item_code)+'</td><td>'+esc(x.position_no||"—")+'</td><td>'+esc(x.description)+'</td><td>'+esc(x.specification||"—")+'</td><td>'+esc(x.unit)+'</td><td>'+Number(x.estimated_quantity||0).toLocaleString("sq-AL")+'</td><td>'+eur(x.unit_price)+'</td></tr>').join("")+'</tbody></table></div></section>';
  let importRows=null,importFilename="";
  $("evoImportPreview").onclick=async()=>{const file=$("evoImportFile").files?.[0],status=$("evoImportStatus"),save=$("evoImportSave");save.disabled=true;importRows=null;if(!file){status.textContent="Zgjidh Excel-in.";return}if(!/\.xlsx?$/i.test(file.name)||file.size>12*1024*1024){status.textContent="Lejohet .xlsx ose .xls deri në 12 MB.";return}try{const XLSX=await installImportScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js","XLSX");const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});importRows=evoReadContractExcel(wb,XLSX);importFilename=file.name;status.textContent="U lexuan "+importRows.length+" pozicione në "+wb.SheetNames.length+" fletë. Kontrollo të dhënat para ruajtjes.";save.disabled=false}catch(e){status.textContent="Gabim në Excel: "+(e.message||e)}};
  $("evoImportSave").onclick=async()=>{const client=$("evoImportClient").value.trim(),code=$("evoImportCode").value.trim(),title=$("evoImportTitle").value.trim(),btn=$("evoImportSave");if(!importRows?.length||!client||!code||!title){alert("Plotëso të gjitha fushat dhe kontrollo Excel-in.");return}if(!confirm("Ruhet kontratë e re me "+importRows.length+" pozicione. Kontrata aktuale nuk ndryshohet. Vazhdo?"))return;btn.disabled=true;let id=null;try{const {data,error}=await db.from("evo_contracts").insert({contract_code:code,title,client_name:client,category:"Punët ndërtimore dhe profesionale",source_file:importFilename,currency:"EUR",vat_included:true,status:"active"}).select("id").single();if(error)throw error;id=data.id;const rows=importRows.map(({sheet,...x})=>({...x,contract_id:id}));for(let i=0;i<rows.length;i+=100){const result=await db.from("evo_contract_items").insert(rows.slice(i,i+100));if(result.error)throw result.error}const [catalogResult,positionsResult,itemsResult]=await Promise.all([db.from("lot4_ferizaj_catalog").select("id,code,unit"),db.from("work_positions").select("id,source_catalog_id,unit,is_active").eq("is_active",true),db.from("evo_contract_items").select("id,item_code,unit").eq("contract_id",id)]);if(catalogResult.error||positionsResult.error||itemsResult.error)throw (catalogResult.error||positionsResult.error||itemsResult.error);const catalogByCode=new Map(catalogResult.data.map(x=>[evoContractNorm(x.code),x]));const importedByCode=new Map(itemsResult.data.map(x=>[evoContractNorm(x.item_code),x]));const mappings=[];const missing=[];for(const pos of positionsResult.data){const cat=catalogResult.data.find(x=>x.id===pos.source_catalog_id);const ci=cat?importedByCode.get(evoContractNorm(cat.code)):null;if(!cat||!ci||evoContractNorm(ci.unit)!==evoContractNorm(pos.unit||cat.unit)){missing.push(cat?.code||pos.id);continue}mappings.push({catalog_item_id:cat.id,contract_id:id,contract_item_id:ci.id})}if(missing.length)throw Error("Kontrata u lexua, por nuk mund të aktivizohet: "+missing.length+" pozicione aktive nuk përputhen saktësisht me kodin dhe njësinë. Mungesat: "+missing.slice(0,12).join(", "));for(let i=0;i<mappings.length;i+=100){const result=await db.from("evo_catalog_contract_mappings").insert(mappings.slice(i,i+100));if(result.error)throw result.error}alert("Kontrata u importua dhe "+mappings.length+" pozicione aktive u lidhën automatikisht me katalogun EVO. Tani mund ta zgjedhësh te Kontrata qendrore dhe ta aktivizosh.");await renderFinanceManagement()}catch(e){if(id){await db.from("evo_catalog_contract_mappings").delete().eq("contract_id",id);await db.from("evo_contract_items").delete().eq("contract_id",id);await db.from("evo_contracts").delete().eq("id",id)}alert("Importimi dështoi: "+(e.message||e))}finally{btn.disabled=false}};  $("evoApplyDefaultContract").onclick=async()=>{
   const btn=$("evoApplyDefaultContract"),nextId=$("evoDefaultContract").value,note=$("evoContractChangeNote").value.trim();
   if(!nextId||nextId===defaultContractId){alert("Zgjidh një kontratë tjetër aktive.");return}
   if(!confirm("Kontrata e re do të përdoret vetëm për projektet e reja. Projektet ekzistuese, raportet dhe historiku financiar nuk ndryshohen. Vazhdo?"))return;
   btn.disabled=true;
   try{const {data,error}=await db.rpc("evo_set_default_contract",{p_contract_id:nextId,p_note:note||null});if(error)throw error;if(data?.success===false)throw new Error("Serveri nuk e konfirmoi ruajtjen.");if(data?.applies_to&&data.applies_to!=="new_projects_only")throw new Error("Serveri ktheu një mënyrë zbatimi të papritur. Verifiko cilësimet para vazhdimit.");alert("Kontrata bazë u ruajt për projektet e reja. Projektet ekzistuese nuk u ndryshuan.");await renderFinanceManagement()}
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
  const payrollMonth=selectedPayrollMonth+"-01",monthRows=payroll.filter(x=>x.payroll_month===payrollMonth),owed=monthRows.reduce((s,x)=>s+Number(x.total_amount),0),paid=monthRows.reduce((s,x)=>s+Number(x.paid_amount),0);
  const closeoutResult=await db.from("evo_worker_payroll_closeouts").select("*").eq("payroll_month",payrollMonth).maybeSingle();
  if(closeoutResult.error){root.innerHTML=financeWarning+msg("Gjendja e mbylljes së pagave nuk u lexua: "+esc(closeoutResult.error.message),"error");return;}
  const payrollCloseout=closeoutResult.data||null;
  const salarySettingsResult=await db.from("evo_worker_salary_settings").select("*").order("effective_from",{ascending:true});
  if(salarySettingsResult.error){root.innerHTML=financeWarning+msg("Pagat fikse nuk u lexuan: "+esc(salarySettingsResult.error.message),"error");return;}
  const salarySettings=salarySettingsResult.data||[];
  const settingFor=(workerId,monthStart)=>salarySettings.filter(x=>x.worker_id===workerId&&x.effective_from<=monthStart).sort((a,b)=>String(a.effective_from).localeCompare(String(b.effective_from))).pop()||null;
  root.innerHTML=financeWarning+'<div class="grid">'+stat("Paga për muajin",eur(owed),"Bazë fikse + shtesa − zbritje")+stat("Të paguara",eur(paid),"Pagesat e regjistruara")+stat("Mbetur pa paguar",eur(owed-paid),"Për muajin e zgjedhur")+stat("Zbritje mungesash",eur(monthRows.reduce((s,x)=>s+Number(x.absence_deduction||0),0)),"50 € për ditë mungese")+'</div><section class="card"><h3>Paga fikse mujore</h3><p class="small muted">Paga bazë ruhet si pagë fikse dhe bartet automatikisht në çdo muaj. Ndryshimi vlen nga muaji i zgjedhur e tutje; pagat e muajve të kaluar ruhen të pandryshuara. Shtesat, zbritjet dhe pagesat regjistrohen veçmas për secilin muaj.</p><form id="fw" class="formgrid"><div class="field"><label>Punëtori</label><select name="worker_id" required>'+workers+'</select></div><div class="field"><label>Muaji</label><input name="payroll_month" type="month" value="'+selectedPayrollMonth+'" required></div><div class="field"><label>Paga bazë fikse (€)</label><input name="base_amount" type="number" min="0" step=".01" placeholder="Pa pagë të caktuar" required></div><div class="field"><label>Shtesa (€)</label><input name="additions" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Zbritje tjera (€)</label><input name="deductions" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Paguar (€)</label><input name="paid_amount" type="number" min="0" step=".01" value="0" required></div><div class="field"><label>Data e pagesës</label><input name="paid_on" type="date"></div><div class="field full"><label>Shënime</label><input name="notes" maxlength="1000"></div><button class="primary">Ruaj pagën / ndryshimin</button></form></section><section class="card"><h3>Pagat e muajit '+esc(selectedPayrollMonth)+'</h3><div class="tablewrap"><table><thead><tr><th>Punëtori</th><th>Bazë fikse</th><th>Shtesa</th><th>Zbritje tjera</th><th>Mungesa</th><th>Gjithsej</th><th>Paguar</th><th>Mbetur</th></tr></thead><tbody>'+monthRows.map(x=>'<tr><td>'+esc(workerName(x.worker_id))+'</td><td>'+eur(x.base_amount)+'</td><td>'+eur(x.additions)+'</td><td>'+eur(x.deductions)+'</td><td>'+eur(x.absence_deduction||0)+'</td><td>'+eur(x.total_amount)+'</td><td>'+eur(x.paid_amount)+'</td><td>'+eur(Number(x.total_amount)-Number(x.paid_amount))+'</td></tr>').join("")+'</tbody></table></div>'+(monthRows.length?"":'<p class="muted">Nuk ka paga të caktuara për këtë muaj. Punëtorët pa pagë fikse nuk gjenerohen automatikisht.</p>')+'</section>';
  const absenceMonthIsArchived=!!payrollCloseout||workerAbsenceArchives.some(x=>String(x.absence_month).slice(0,7)===selectedPayrollMonth);
  const absenceMonthIsFuture=selectedPayrollMonth>today.slice(0,7);
  const absenceDefaultDate=selectedPayrollMonth===today.slice(0,7)?today:selectedPayrollMonth+"-01";
  const activeMonthAbsences=workerAbsences.filter(x=>!x.is_voided);
  const absenceAmount=activeMonthAbsences.reduce((sum,x)=>sum+Number(x.deduction_amount||50),0);
  const absenceTableRows=workerAbsences.map(x=>'<tr><td>'+esc(x.absence_date)+'</td><td>'+esc(workerName(x.worker_id))+'</td><td>'+eur(x.deduction_amount)+'</td><td>'+esc(x.note||"—")+'</td><td>'+(x.is_voided||absenceMonthIsArchived?'<span class="muted">Arkivuar / korrigjuar</span>':'<button type="button" data-void-worker-absence="'+esc(x.id)+'">Korrigjo</button>')+'</td></tr>').join("");
  root.insertAdjacentHTML("beforeend",
   '<section class="card"><h3>Mungesat pa arsye — '+esc(selectedPayrollMonth)+'</h3>'+
   (workerAbsenceLoadError?msg("Evidenca e mungesave nuk u lexua: "+esc(workerAbsenceLoadError),"error"):
    '<p class="small muted">Çdo ditë e regjistruar zbrit 50 €. Regjistrimi dhe korrigjimi bëhen vetëm nga administratori.</p>'+
    '<div class="grid">'+stat("Ditë mungese",String(activeMonthAbsences.length),"Pa arsye")+stat("Zbritja mujore",eur(absenceAmount),"Llogaritje automatike")+'</div>'+
    (absenceMonthIsArchived?'<p class="notice">Ky muaj është arkivuar ose paga është finalizuar. Regjistrimet nuk mund të ndryshohen.</p>':absenceMonthIsFuture?'<p class="notice">Nuk mund të regjistrohen mungesa për muaj të ardhshëm.</p>':'<form id="workerAbsenceForm" class="formgrid"><div class="field"><label>Punëtori</label><select name="worker_id" required>'+workers+'</select></div><div class="field"><label>Data e mungesës</label><input name="absence_date" type="date" value="'+absenceDefaultDate+'" max="'+today+'" required></div><div class="field full"><label>Shënim (opsional)</label><input name="note" maxlength="500" placeholder="Shënim për administratorin"></div><button class="primary">Regjistro mungesën — 50 €</button></form>')+
    '<div class="tablewrap"><table><thead><tr><th>Data</th><th>Punëtori</th><th>Zbritja</th><th>Shënimi</th><th>Veprimi</th></tr></thead><tbody>'+absenceTableRows+'</tbody></table></div>'+
    (workerAbsences.length?"":'<p class="muted">Nuk ka mungesa të regjistruara për këtë muaj.</p>'))+
   '</section>');
  const absenceForm=$("workerAbsenceForm");
  if(absenceForm&&requestedAbsenceWorkerId)absenceForm.elements.worker_id.value=requestedAbsenceWorkerId;
  if(absenceForm)absenceForm.onsubmit=async ev=>{
   ev.preventDefault();const btn=ev.submitter;if(btn)btn.disabled=true;
   try{
    const fd=new FormData(ev.currentTarget);
    const {error}=await db.rpc("evo_record_worker_absence",{p_worker_id:String(fd.get("worker_id")),p_absence_date:String(fd.get("absence_date")),p_note:String(fd.get("note")||"").trim()||null});
    if(error)throw error;
    await renderFinanceManagement();
   }catch(error){alert("Mungesa nuk u regjistrua: "+error.message);if(btn)btn.disabled=false;}
  };
  root.querySelectorAll("[data-void-worker-absence]").forEach(button=>button.onclick=async()=>{
   if(!confirm("A dëshiron ta korrigjosh këtë mungesë? Regjistrimi mbetet në histori."))return;
   button.disabled=true;
   try{
    const {error}=await db.rpc("evo_void_worker_absence",{p_absence_id:button.dataset.voidWorkerAbsence,p_void_note:"Korrigjim nga administratori"});
    if(error)throw error;
    await renderFinanceManagement();
   }catch(error){alert("Mungesa nuk u korrigjua: "+error.message);button.disabled=false;}
  });
  if(workerAbsenceArchives.length){
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Arkiva e mungesave</h3><p class="small muted">Arkiva mbyllet automatikisht më datën 05. Muajt e arkivuar nuk mund të ndryshohen.</p><div class="tablewrap"><table><thead><tr><th>Muaji</th><th>Punëtorë</th><th>Ditë mungese</th><th>Zbritja</th><th>Arkivuar</th><th>Detajet</th></tr></thead><tbody>'+workerAbsenceArchives.map(x=>'<tr><td>'+esc(String(x.absence_month).slice(0,7))+'</td><td>'+esc(x.worker_count)+'</td><td>'+esc(x.absence_count)+'</td><td>'+eur(x.total_deduction)+'</td><td>'+esc(new Date(x.closed_at).toLocaleString("sq-AL"))+'</td><td><details><summary>Shiko</summary><ul>'+((Array.isArray(x.snapshot)?x.snapshot:[]).map(a=>'<li>'+esc(a.absence_date)+' · '+esc(workerName(a.worker_id))+' · '+eur(a.deduction_amount)+(a.is_voided?' (e korrigjuar)':'')+(a.void_note?' — '+esc(a.void_note):'')+'</li>').join(""))+'</ul></details></td></tr>').join("")+'</tbody></table></div></section>');
  }
  if(payrollCloseout){
   root.insertAdjacentHTML("afterbegin",'<section class="card"><h3>Muaji u përfundua</h3><p class="small muted">Ky muaj është finalizuar më '+esc(new Date(payrollCloseout.closed_at).toLocaleString("sq-AL"))+'. Pagat ruhen në histori dhe nuk mund të ndryshohen.</p><p><b>Punëtorë:</b> '+esc(payrollCloseout.worker_count)+' · <b>Gjithsej:</b> '+eur(payrollCloseout.total_amount)+' · <b>Data e pagesës:</b> '+esc(payrollCloseout.paid_on)+'</p></section>');
   const closedForm=$("fw");if(closedForm&&closedForm.closest(".card"))closedForm.closest(".card").style.display="none";
  }else if(monthRows.length&&monthRows.every(x=>Number(x.paid_amount)>=Number(x.total_amount))){
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Përfundimi i muajit</h3><p class="small muted">Përfundimi regjistron pagesën e plotë për të gjithë punëtorët e këtij muaji, ruan historinë dhe bllokon ndryshimet e mëvonshme.</p><button type="button" class="primary" id="finalizePayrollMonth">Përfundo pagat e muajit</button></section>');
   const finalizeButton=$("finalizePayrollMonth");
   if(finalizeButton)finalizeButton.onclick=async()=>{
    if(!confirm("A i ke shpërndarë të gjitha pagat për "+selectedPayrollMonth+"? Pas përfundimit ky muaj nuk mund të ndryshohet."))return;
    finalizeButton.disabled=true;
    try{const result=await db.rpc("evo_finalize_monthly_payroll",{p_month:payrollMonth,p_paid_on:new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Belgrade"}),p_notes:null});if(result.error)throw result.error;await renderFinanceManagement();}
    catch(error){alert("Muaji nuk u përfundua: "+error.message);finalizeButton.disabled=false;}
   };
  }else if(monthRows.length){
   root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Përfundimi i muajit</h3><p class="notice">Muaji nuk mund të përfundohet ende. Regjistro pagesat e plota për të gjithë punëtorët.</p></section>');
  }

  const payrollForm=$("fw");
  if(payrollForm){
  const syncPayrollForm=()=>{
   const workerId=payrollForm.elements.worker_id.value,selectedMonth=payrollForm.elements.payroll_month.value,monthStart=selectedMonth+"-01";
   const row=payroll.find(x=>x.worker_id===workerId&&x.payroll_month===monthStart),setting=settingFor(workerId,monthStart);
   const workerAbsenceDeduction=workerAbsences.filter(x=>x.worker_id===workerId&&!x.is_voided).reduce((sum,x)=>sum+Number(x.deduction_amount||50),0);
   payrollForm.dataset.absenceDeduction=String(row?Number(row.absence_deduction||0):workerAbsenceDeduction);
   payrollForm.elements.base_amount.value=row?row.base_amount:(setting?setting.base_amount:"");
   payrollForm.elements.additions.value=row?row.additions:0;
   payrollForm.elements.deductions.value=row?row.deductions:0;
   payrollForm.elements.paid_amount.value=row?row.paid_amount:0;
   payrollForm.elements.paid_on.value=row?.paid_on||"";
   payrollForm.elements.notes.value=row?.notes||"";
  };
  payrollForm.elements.worker_id.onchange=syncPayrollForm;
  payrollForm.elements.payroll_month.onchange=async()=>{
   const selected=payrollForm.elements.payroll_month.value;
   if(!/^\d{4}-\d{2}$/.test(selected))return;
   window.__evoPayrollMonth=selected;
   const ensured=await db.rpc("evo_ensure_monthly_payroll",{p_month:selected+"-01"});
   if(ensured.error){alert("Pagat e muajit nuk u krijuan: "+ensured.error.message);return;}
   await renderFinanceManagement();
  };
  if(requestedAbsenceWorkerId)payrollForm.elements.worker_id.value=requestedAbsenceWorkerId;
  syncPayrollForm();
  payrollForm.onsubmit=async ev=>{
   ev.preventDefault();const btn=ev.submitter;btn.disabled=true;
   try{
    const fd=new FormData(ev.currentTarget),base=Number(fd.get("base_amount")),add=Number(fd.get("additions")),ded=Number(fd.get("deductions")),paidAmount=Number(fd.get("paid_amount")),absenceDeduction=Number(payrollForm.dataset.absenceDeduction||0),total=Math.max(0,base+add-ded-absenceDeduction);
    if([base,add,ded,paidAmount].some(n=>!Number.isFinite(n)||n<0))throw Error("Vlerat duhet të jenë zero ose pozitive.");
    if(ded>base+add)throw Error("Zbritjet nuk mund të tejkalojnë pagën bazë dhe shtesat.");
    if(paidAmount>total)throw Error("Pagesa nuk mund të jetë më e madhe se paga totale.");
    const {error}=await db.rpc("evo_save_monthly_payroll",{
     p_worker_id:String(fd.get("worker_id")),p_month:String(fd.get("payroll_month"))+"-01",
     p_base_amount:base,p_additions:add,p_deductions:ded,p_paid_amount:paidAmount,
     p_paid_on:String(fd.get("paid_on")||"")||null,p_notes:String(fd.get("notes")||"").trim()||null
    });
    if(error)throw error;
    await renderFinanceManagement();
   }catch(x){alert("Paga nuk u ruajt: "+x.message)}
   finally{btn.disabled=false}
  };
  }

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
 const id=String(projectId||"").trim();
 if(!id){alert("Nuk u përcaktua identifikuesi i projektit.");return}
 try{
  // Capture the project before navigation. Rendering another page must not
  // make a dashboard-selected project disappear from the open operation.
  let project=(cache.projects||[]).find(p=>String(p.id)===id)||null;
  if(!project){
   await refresh();
   project=(cache.projects||[]).find(p=>String(p.id)===id)||null;
  }
  if(!project)throw new Error("Projekti nuk u gjet në të dhënat e ngarkuara. Rifresko listën e projekteve.");
  await go("projects");
  let root=$("projectWorkPanel");
  // Recover the standard project workspace if the page renderer did not
  // mount its panel, instead of showing a generic missing-panel alert.
  if(!root){
   const view=$("view");
   if(!view)throw new Error("Pamja e projekteve nuk është inicializuar.");
   view.innerHTML=shell("Projektet",admin()?"Të gjitha projektet menaxhohen në të njëjtën listë. GPON, instalimet dhe intervenimet janë kategori pune brenda projektit.":"",'<button class="primary" onclick="formProject()">+ Projekt i ri</button>')+
    '<div id="defaultContractSettings"></div><div id="projectform"></div><div id="projectSubprojectManagement"></div><div class="evo-project-list">'+projectTable()+'</div><div id="projectWorkPanel"></div>';
   root=$("projectWorkPanel");
   await renderProjectSubprojectManagement();
  }
  if(!root)throw new Error("Paneli i projektit nuk mund të inicializohet.");
  if(!(cache.projects||[]).some(p=>String(p.id)===id))cache.projects=[...(cache.projects||[]),project];
  await openProjectWork(id);
  root=$("projectWorkPanel")||root;
  root.scrollIntoView({behavior:"smooth",block:"start"});
 }catch(error){
  console.error("[EVO open project]",{projectId:id,error});
  alert("Projekti nuk u hap: "+(error?.message||String(error)));
 }
}
window.openProjectFromDashboard=openProjectFromDashboard;

async function loadDefaultContractSettings(){
 const root=$("defaultContractSettings");
 if(!root||!admin())return;
 root.innerHTML='<section class="card"><h3>Kontrata bazë e EVO-s</h3><p class="small muted">Po ngarkohen kontrata aktive dhe cilësimet qendrore…</p></section>';
 try{
  const [settingsResult,contractsResult]=await Promise.all([
   db.from("evo_contract_settings").select("default_contract_id").eq("singleton",true).maybeSingle(),
   db.from("evo_contracts").select("id,client_name,title,contract_code,status,category").eq("category","Punët ndërtimore dhe profesionale").eq("status","active").order("created_at",{ascending:false})
  ]);
  if(settingsResult.error)throw settingsResult.error;
  if(contractsResult.error)throw contractsResult.error;
  const contracts=contractsResult.data||[],selectedId=settingsResult.data?.default_contract_id||null;
  if(!contracts.length){
   root.innerHTML='<section class="card"><h3>Kontrata bazë e EVO-s</h3><p class="muted">Nuk ka kontratë aktive në kategorinë Punët ndërtimore dhe profesionale. Regjistro ose aktivizo një kontratë te Financat → Kontratat.</p><button type="button" id="evoOpenContractManagement">Hap menaxhimin e kontratave</button></section>';
   $("evoOpenContractManagement").onclick=()=>window.openEvoContractSettings();
   return;
  }
  const options=contracts.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===selectedId?'selected':'')+'>'+esc((c.client_name||"Klient")+' · '+(c.title||"Kontratë")+' ('+(c.contract_code||"—")+')')+'</option>').join("");
  const selected=contracts.find(c=>c.id===selectedId)||null;
  root.innerHTML='<section class="card"><h3>Kontrata bazë e EVO-s</h3><p class="small muted">Zgjedhja e kontratës bazë zbatohet vetëm për projektet e reja. Projektet ekzistuese e ruajnë kontratën me të cilën janë krijuar. Raportet historike nuk ndryshohen.</p>'+
   '<div class="field"><label for="evoProjectDefaultContract">Kontrata aktive</label><select id="evoProjectDefaultContract">'+options+'</select></div>'+
   '<div class="field"><label for="evoProjectContractNote">Shënim për ndryshimin (opsional)</label><input id="evoProjectContractNote" maxlength="500" placeholder="p.sh. Kalim në kontratën e re"></div>'+
   '<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="primary" id="evoSaveProjectDefaultContract" '+(!selected?'disabled':'')+'>Ruaj kontratën bazë</button><button type="button" id="evoOpenContractManagement">Menaxho kontratat dhe çmimet</button></div>'+
   '<p class="small muted" id="evoProjectContractStatus">'+(selected?'Kontrata aktuale: '+esc(selected.client_name||selected.title||""):'Nuk është caktuar kontratë bazë.')+'</p></section>';
  $("evoOpenContractManagement").onclick=()=>window.openEvoContractSettings();
  $("evoSaveProjectDefaultContract").onclick=async()=>{
   const button=$("evoSaveProjectDefaultContract"),nextId=$("evoProjectDefaultContract")?.value,note=$("evoProjectContractNote")?.value.trim()||"";
   if(!nextId){alert("Zgjidh një kontratë aktive.");return;}
   if(nextId===selectedId){$("evoProjectContractStatus").textContent="Kjo kontratë është tashmë kontrata bazë.";return;}
   if(!confirm("Kontrata e zgjedhur do të bëhet kontrata bazë vetëm për projektet e reja. Projektet ekzistuese dhe raportet historike nuk ndryshohen. Vazhdo?"))return;
   button.disabled=true;
   try{
    const {data,error}=await db.rpc("evo_set_default_contract",{p_contract_id:nextId,p_note:note||null});
    if(error)throw error;
    $("evoProjectContractStatus").textContent="Kontrata bazë u ruajt për projektet e reja. Projektet ekzistuese nuk u ndryshuan.";
    await refresh();
    await loadDefaultContractSettings();
   }catch(error){
    $("evoProjectContractStatus").textContent="Kontrata nuk u ndryshua: "+(error?.message||String(error));
    button.disabled=false;
   }
  };
 }catch(error){
  console.error("[EVO default contract settings]",error);
  root.innerHTML='<section class="card"><h3>Kontrata bazë e EVO-s</h3><div class="notice error">Cilësimet e kontratës nuk u ngarkuan: '+esc(error?.message||String(error))+'</div><button type="button" id="evoRetryDefaultContract">Provo përsëri</button></section>';
  $("evoRetryDefaultContract").onclick=()=>loadDefaultContractSettings();
 }
}
window.openEvoContractSettings=async function(){
 await go("finances");
 document.querySelector('[data-fin-tab="contracts"]')?.click();
};

function archivedProjectsCleanupHtml(){
 if(!admin())return "";
 const archived=(cache.projects||[]).filter(p=>p.status==="archived").sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"sq"));
 if(!archived.length)return "";
 return '<section class="card" style="margin-bottom:14px"><h3>Arkivat e vjetra — pastrim</h3><p class="small muted">Këto projekte nuk paraqiten në listën aktive. Fshirja përdor procedurën e sigurt dhe prek vetëm projektin e zgjedhur. Projektet e tjera nuk ndryshohen.</p>'+archived.map(p=>'<article class="row" style="justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)"><div style="min-width:0"><b>'+esc(p.name||"Projekt i arkivuar")+'</b><div class="small muted">Arkivuar · jashtë listës aktive</div></div><button type="button" class="danger" onclick="deleteProjectFromAdmin(\''+esc(p.id)+'\')">Fshi arkivin përgjithmonë</button></article>').join("")+'</section>';
}
function projectTable(){
 const projects=[...(cache.projects||[])].filter(p=>p.status!=="archived").sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"sq"));
 if(!projects.length)return empty("Nuk ka projekte të regjistruara.");
 return '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px">'+projects.map(project=>
  '<article class="card" style="margin:0;min-width:0">'+
   '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px"><b>'+esc(project.name||"Projekt pa emër")+'</b>'+pill(project.status==="active"?"Aktiv":"Joaktiv")+'</div>'+
   '<div class="small muted" style="margin:7px 0 12px">'+esc(project.location||"Lokacioni nuk është përcaktuar")+'</div>'+
   '<button type="button" style="width:100%" onclick="openProjectWork(\''+esc(project.id)+'\')">Hap projektin</button>'+
   (admin()?'<button type="button" class="danger" style="width:100%;margin-top:8px" onclick="deleteProjectFromAdmin(\''+esc(project.id)+'\')">Fshi projektin përgjithmonë</button>':"")+
  '</article>'
 ).join("")+'</div>';
}
window.deleteProjectFromAdmin=async function(projectId){
 if(!admin()){alert("Vetëm administratori mund ta fshijë projektin.");return;}
 const project=(cache.projects||[]).find(p=>String(p.id)===String(projectId));
 if(!project){alert("Projekti nuk u gjet. Rifresko listën.");return;}
 const name=String(project.name||"Projekt pa emër");
 const typed=prompt("KUJDES: Ky veprim fshin përgjithmonë projektin dhe të dhënat e tij.\n\nPër të vazhduar, shkruaj saktësisht emrin e projektit:\n"+name);
 if(typed!==name){if(typed!==null)alert("Emri nuk përputhet. Projekti nuk u fshi.");return;}
 if(!confirm("Konfirmimi i fundit: të fshihet përgjithmonë projekti “"+name+"” bashkë me raportet, instalimet, intervenimet, financat dhe lëvizjet e materialeve që i përkasin? Ky veprim nuk mund të zhbëhet."))return;
 try{
  const {data,error}=await db.rpc("evo_delete_project",{p_project_id:projectId});
  if(error)throw error;
  if(data!==true)throw new Error("Serveri nuk konfirmoi fshirjen.");
  alert("Projekti “"+name+"” u fshi përgjithmonë.");
  await refresh();
  await go("projects");
 }catch(error){
  console.error("[EVO project deletion]",{projectId,error});
  alert("Projekti nuk u fshi.\nArsyeja: "+(error?.message||String(error)));
 }
}
function dashboardProjectsHtml(){
 if(!admin())return "";
 const projects=[...(cache.projects||[])].filter(p=>p.status!=="archived").sort((a,b)=>{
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

function directorTodayInstallationActivityHtml(){
 const today=reportArchiveToday();
 const events=(Array.isArray(cache.installationEvents)?cache.installationEvents:[]).filter(event=>{
  if(!event?.created_at)return false;
  const eventDay=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(event.created_at));
  return eventDay===today&&["claimed","status_changed"].includes(String(event.event_type||""));
 });
 const orders=new Map((cache.installations||[]).map(order=>[order.id,order]));
 const workers=new Map((cache.installationWorkers||[]).map(worker=>[worker.id,worker]));
 const groups=new Map();
 const touchedIds=new Set();
 const countIds={claimed:new Set(),completed:new Set(),inProgress:new Set(),notPossible:new Set()};
 for(const event of events){
  if(!event.installation_id)continue;
  touchedIds.add(event.installation_id);
  const order=orders.get(event.installation_id);
  const workerId=event.actor_id||"unknown";
  const group=groups.get(workerId)||{worker:workers.get(workerId)?.full_name||"Punëtor pa emër",ids:new Set(),claimed:new Set(),completed:new Set(),inProgress:new Set(),notPossible:new Set(),latestByInstallation:new Map()};
  group.ids.add(event.installation_id);
  if(event.event_type==="claimed"||event.new_status==="claimed")group.claimed.add(event.installation_id);
  if(event.new_status==="completed")group.completed.add(event.installation_id);
  if(event.new_status==="not_possible")group.notPossible.add(event.installation_id);
  if(["claimed","in_progress"].includes(String(order?.status||event.new_status||"")))group.inProgress.add(event.installation_id);
  const previous=group.latestByInstallation.get(event.installation_id);
  if(!previous||String(event.created_at)>String(previous.event.created_at))group.latestByInstallation.set(event.installation_id,{event,order});
  groups.set(workerId,group);
  if(event.event_type==="claimed"||event.new_status==="claimed")countIds.claimed.add(event.installation_id);
  if(event.new_status==="completed")countIds.completed.add(event.installation_id);
  if(event.new_status==="not_possible")countIds.notPossible.add(event.installation_id);
  if(["claimed","in_progress"].includes(String(order?.status||event.new_status||"")))countIds.inProgress.add(event.installation_id);
 }
 const fmt=n=>Number(n||0).toLocaleString("sq-AL");
 const rows=[...groups.values()].sort((a,b)=>a.worker.localeCompare(b.worker,"sq")).map(group=>{
  const latest=[...group.latestByInstallation.values()].sort((a,b)=>String(b.event.created_at).localeCompare(String(a.event.created_at))).slice(0,5);
  const recent=latest.map(({event,order})=>{
   const label=order?.customer_name||"Instalim";
   const location=order?.area||order?.address||"";
   const status=order?.status==="completed"?"E kryer":order?.status==="not_possible"?"S'bëhet":order?.status==="in_progress"?"Në proces":order?.status==="claimed"?"E marrë përsipër":"E lirë";
   const time=new Intl.DateTimeFormat("sq-AL",{timeZone:"Europe/Belgrade",hour:"2-digit",minute:"2-digit"}).format(new Date(event.created_at));
   return '<li><b>'+esc(label)+'</b>'+(location?' · '+esc(location):"")+' <span class="muted">· '+esc(status)+' · '+time+'</span></li>';
  }).join("");
  return '<article class="evo-today-worker-card"><header><b>'+esc(group.worker)+'</b><span>'+fmt(group.ids.size)+' instalime të prekura</span></header><div class="evo-today-project">Marrë: <b>'+fmt(group.claimed.size)+'</b> · Përfunduar: <b>'+fmt(group.completed.size)+'</b> · Në proces: <b>'+fmt(group.inProgress.size)+'</b> · S’bëhet: <b>'+fmt(group.notPossible.size)+'</b></div>'+(recent?'<ul class="evo-today-install-list">'+recent+'</ul>':"")+'</article>';
 }).join("");
 return '<section class="card evo-today-work-summary" aria-labelledby="evoTodayInstallTitle"><div class="evo-today-work-head"><div><h2 id="evoTodayInstallTitle">Instalimet e prekura sot nga punëtorët</h2><p class="muted small">Veprimet e regjistruara në EVO · '+esc(today)+'</p></div><button type="button" onclick="refresh()" aria-label="Rifresko instalimet e prekura sot">↻ Rifresko</button></div><div class="evo-today-work-stats"><div><small>Të prekura</small><b>'+fmt(touchedIds.size)+'</b></div><div><small>Të marra sot</small><b>'+fmt(countIds.claimed.size)+'</b></div><div><small>Të përfunduara sot</small><b>'+fmt(countIds.completed.size)+'</b></div><div><small>Në proces</small><b>'+fmt(countIds.inProgress.size)+'</b></div><div><small>S’bëhet</small><b>'+fmt(countIds.notPossible.size)+'</b></div></div>'+(rows?'<div class="evo-today-work-columns"><section><h3>Aktiviteti sipas punëtorit</h3>'+rows+'</section></div>':'<div class="evo-today-work-empty">Nuk ka instalime të prekura nga punëtorët sot ('+esc(today)+').</div>')+'</section>';
}

function directorPremiumSummaryHtml(){
 const tasks=Array.isArray(cache.priorityTasks)?cache.priorityTasks:[];
 const installations=Array.isArray(cache.installations)?cache.installations:[];
 const projects=Array.isArray(cache.projects)?cache.projects:[];
 const reports=Array.isArray(cache.reports)?cache.reports:[];
 const workers=(Array.isArray(cache.profiles)?cache.profiles:[]).filter(p=>p.role==="worker"&&p.is_active!==false&&p.active!==false&&String(p.status||"").toLowerCase()!=="inactive");
 const pending=tasks.filter(t=>t.is_active&&!t.claimed_by).length;
 const progress=tasks.filter(t=>t.is_active&&t.claimed_by).length;
 const done=tasks.filter(t=>!t.is_active).length;
 const activeProjects=projects.filter(p=>String(p.status||"").toLowerCase()==="active");
 const approvedReports=reports.filter(r=>r.status==="approved").length;
 const completedInstallations=installations.filter(x=>x.status==="completed").length;
 const openInstallations=installations.filter(x=>["available","claimed","in_progress"].includes(String(x.status||"").toLowerCase())).length;
 const todayKey=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const [year,month,day]=todayKey.split("-").map(Number);
 const weeklyActivity=Array.from({length:7},(_,index)=>{
  const dateValue=new Date(Date.UTC(year,month-1,day-(6-index),12));
  const key=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(dateValue);
  const label=new Intl.DateTimeFormat("sq-AL",{timeZone:"Europe/Belgrade",day:"2-digit",month:"2-digit"}).format(dateValue);
  const count=reports.filter(report=>!report.source_intervention_task_id&&String(report.report_date||"").slice(0,10)===key).length;
  return {key,label,count};
 });
 const weeklyMax=Math.max(1,...weeklyActivity.map(item=>item.count));
 const weeklyTotal=weeklyActivity.reduce((sum,item)=>sum+item.count,0);
 const weeklyBars=weeklyActivity.map(item=>{
  const height=item.count?Math.max(8,Math.round(item.count/weeklyMax*100)):3;
  return '<div class="evo-weekly-day" title="'+esc(item.label+": "+item.count+" raporte")+'"><div class="evo-weekly-bar-track"><span class="evo-weekly-bar" style="height:'+height+'%"></span></div><b>'+item.count+'</b><small>'+esc(item.label)+'</small></div>';
 }).join("");
 const monthKey=todayKey.slice(0,7);
 const monthReports=reports.filter(report=>!report.source_intervention_task_id&&String(report.report_date||"").slice(0,7)===monthKey);
 const monthApproved=monthReports.filter(report=>report.status==="approved");
 const monthPending=monthReports.filter(report=>report.status==="pending").length;
 const approvedMonthIds=new Set(monthApproved.map(report=>report.id));
 const positionMap=new Map([...(cache.historyPositions||[]),...(cache.positions||[])].map(position=>[position.id,position]));
 const monthlyPositionTotals=new Map();
 for(const item of (cache.items||[])){
  if(!approvedMonthIds.has(item.report_id))continue;
  const position=positionMap.get(item.position_id);
  const name=String(position?.name||item.description||"Pozicion pa emër");
  const unit=String(item.unit||position?.unit||"");
  const quantity=Number(item.quantity);
  if(item.quantity===null||item.quantity===undefined||String(item.quantity).trim()===""||!Number.isFinite(quantity))continue;
  const key=String(item.position_id||name)+"::"+unit;
  const current=monthlyPositionTotals.get(key)||{name,unit,quantity:0};
  current.quantity+=quantity;monthlyPositionTotals.set(key,current);
 }
 const quantityFormat=value=>Number(value||0).toLocaleString("sq-AL",{maximumFractionDigits:2});
 const monthlyPositionRows=[...monthlyPositionTotals.values()].sort((a,b)=>a.name.localeCompare(b.name,"sq")).slice(0,7).map(item=>'<div class="evo-monthly-position-row"><span>'+esc(item.name)+'</span><b>'+quantityFormat(item.quantity)+(item.unit?' '+esc(item.unit):"")+'</b></div>').join("");
 const monthLabel=new Intl.DateTimeFormat("sq-AL",{timeZone:"Europe/Belgrade",month:"long",year:"numeric"}).format(new Date());
 const monthlySummaryHtml='<section class="evo-dashboard-panel evo-monthly-summary"><div class="evo-panel-heading"><div><h2>Përmbledhja mujore</h2><p>Raportet dhe pozicionet e aprovuara · '+esc(monthLabel)+'</p></div></div><div class="evo-monthly-stats"><div><small>Raporte</small><b>'+monthReports.length+'</b></div><div><small>Të aprovuara</small><b>'+monthApproved.length+'</b></div><div><small>Në pritje</small><b>'+monthPending+'</b></div><div><small>Intervenime të mbyllura</small><b>'+done+'</b></div><div><small>Instalime të kryera</small><b>'+completedInstallations+'</b></div></div><div class="evo-monthly-positions"><h3>Sasitë sipas pozicionit · raportet e aprovuara</h3>'+(monthlyPositionRows||'<p class="evo-dashboard-empty">Nuk ka pozicione të aprovuara këtë muaj.</p>')+'</div></section>';
 const date=new Date().toLocaleDateString("sq-AL",{weekday:"long",day:"2-digit",month:"long",year:"numeric"});
 const rows=tasks.slice().sort((a,b)=>(a.is_active===b.is_active?0:a.is_active?-1:1)).map((t,i)=>{
  const closed=!t.is_active,claimed=!!t.claimed_by,person=claimed?cache.priorityWorkers.find(x=>x.id===t.claimed_by):null;
  const label=closed?"Të përfunduara":claimed?"Në proces":"Në pritje";
  const tone=closed?"done":claimed?"progress":"pending";
  const d=t.due_date?String(t.due_date).slice(0,10):"—";
  return '<button type="button" class="evo-intervention-row '+tone+'" onclick="go(\'priorities\')" aria-label="Hap intervenimin '+esc(t.title||"")+'"><span class="evo-intervention-accent"></span><span class="evo-intervention-main"><b>'+(i+1)+'. '+esc(t.title||"Intervenim")+'</b><span class="evo-intervention-meta"><span>⌖ '+esc(t.location||"Lokacioni nuk është caktuar")+'</span><span>▦ '+esc(d)+'</span><span>♙ '+esc(person?.full_name||"Pa përgjegjës")+'</span></span></span><span class="evo-intervention-status">'+label+'</span><span class="evo-intervention-arrow">›</span></button>';
 }).join("");
 const installRows=installations.slice(0,5).map(order=>{
  const project=projects.find(p=>p.id===order.project_id);
  const worker=(cache.installationWorkers||[]).find(p=>p.id===order.claimed_by);
  const status=String(order.status||"available");
  const tone=status==="completed"?"done":status==="available"?"pending":"progress";
  const label=installationStatus(status);
  const location=order.area||order.address||project?.name||"Lokacion i pacaktuar";
  const title=order.customer_name||order.order_id||"Instalim";
  return '<div class="evo-home-install-row"><span class="evo-home-install-mark '+tone+'"></span><span class="evo-home-install-main"><b>'+esc(title)+'</b><small>'+esc(location)+(worker?' · '+esc(worker.full_name||"Punëtor"):"")+'</small></span><span class="evo-home-install-status '+tone+'">'+esc(label)+'</span></div>';
 }).join("");
 return '<section class="evo-director-dashboard">'+
  '<div class="evo-dashboard-greeting"><div class="evo-greeting-person"><span class="evo-user-outline">♙</span><div><h1>EVO · Qendra e operacioneve</h1><p>Gjendja e kompanisë dhe puna në terren</p></div></div><span class="evo-date-chip">▦ &nbsp;'+date+'</span></div>'+
  '<div class="evo-status-grid" aria-label="Treguesit kryesorë">'+
   '<div class="evo-status-card total"><span class="evo-status-icon">⌁</span><span><small>Instalime në listë</small><b>'+installations.length+'</b></span></div>'+
   '<div class="evo-status-card pending"><span class="evo-status-icon">⚒</span><span><small>Intervenime të hapura</small><b>'+(pending+progress)+'</b></span></div>'+
   '<div class="evo-status-card projects"><span class="evo-status-icon">▱</span><span><small>Projekte aktive</small><b>'+activeProjects.length+'</b></span></div>'+
   '<div class="evo-status-card progress"><span class="evo-status-icon">♙</span><span><small>Punëtorë aktivë</small><b>'+workers.length+'</b></span></div>'+
   '<div class="evo-status-card done"><span class="evo-status-icon">✓</span><span><small>Raporte të aprovuara</small><b>'+approvedReports+'</b></span></div>'+
  '</div>'+
  '<div class="evo-dashboard-actions">'+
   '<button class="evo-action-primary" type="button" onclick="go(\'priorities\')"><span>＋</span>Hap intervenim të ri</button>'+
   '<button type="button" onclick="go(\'installations\')"><span>⌁</span>Instalimet</button>'+
   '<button type="button" onclick="go(\'reports\')"><span>▤</span>Raportet</button>'+
   '<button type="button" onclick="openEvoContractSettings()"><span>▱</span>Kontratat &amp; çmimet</button>'+
    '<button type="button" onclick="go(\'guidelines\')"><span>▤</span>Kushtet e punës</button>'+
  '</div>'+
  '<div class="evo-dashboard-middle">'+
   '<section class="evo-dashboard-panel evo-install-overview"><div class="evo-panel-heading"><div><h2>Instalimet e fundit</h2><p>Lista qendrore e instalimeve dhe statuset aktuale</p></div><button type="button" onclick="go(\'installations\')">Shiko të gjitha →</button></div>'+
    (installRows||'<div class="evo-dashboard-empty">Nuk ka instalime të regjistruara.</div>')+
    '<div class="evo-install-overview-foot"><span>'+openInstallations+' aktive / '+completedInstallations+' të kryera</span><button type="button" onclick="go(\'installations\')">Hap instalimet</button></div></section>'+
   '<section class="evo-dashboard-panel evo-project-overview"><div class="evo-panel-heading"><div><h2>Projektet aktive</h2><p>Projektet që janë në realizim</p></div><button type="button" onclick="go(\'projects\')">Shiko të gjitha →</button></div>'+
    (activeProjects.length?activeProjects.slice(0,5).map(project=>'<button class="evo-home-project-row" type="button" onclick="openProjectFromDashboard(\''+esc(project.id)+'\')"><span class="evo-home-project-mark">▱</span><span><b>'+esc(project.name||"Projekt pa emër")+'</b><small>'+esc(project.location||"Lokacion i papërcaktuar")+'</small></span><span class="evo-home-project-arrow">›</span></button>').join(""):'<div class="evo-dashboard-empty">Nuk ka projekte aktive.</div>')+
   '</section>'+
  '</div>'+
  directorTodayWorkSummaryHtml()+
  directorTodayInstallationActivityHtml()+
  dashboardProjectsHtml()+
  '<section class="evo-dashboard-panel evo-weekly-activity"><div class="evo-panel-heading"><div><h2>Aktiviteti i raporteve · 7 ditët e fundit</h2><p>Raportet e punës të regjistruara sipas ditës</p></div><span class="evo-weekly-total">'+weeklyTotal+' raporte</span></div><div class="evo-weekly-chart">'+weeklyBars+'</div></section>'+
  monthlySummaryHtml+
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


let workerGuidelineAdminRows=[];
async function loadWorkerGuidelines(){
 const track=$("evoWorkerGuidelinesTrack");if(!track)return;
 // Keep the two vertical credit-roll tracks intact when replacing database notices.
 // The second copy is hidden from assistive technology and creates a seamless loop.
 const renderRoll=(items,hidden=false)=>'<div class="evo-credits-roll"'+(hidden?' aria-hidden="true"':'')+'>'+items.map(x=>'<span><b>'+esc(x.title)+'</b>'+((x.body&&String(x.body).trim())?': '+esc(x.body):'')+'</span>').join("")+'</div>';
 const renderItems=items=>{track.innerHTML=renderRoll(items)+renderRoll(items,true)};
 try{
  const {data,error}=await db.from("evo_worker_guidelines").select("id,title,body,is_active,display_order,starts_on,ends_on").eq("is_active",true).order("display_order",{ascending:true}).order("created_at",{ascending:false});
  if(error)throw error;
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const eligible=(data||[]).filter(x=>(!x.starts_on||x.starts_on<=today)&&(!x.ends_on||x.ends_on>=today));
  // Shfaq vetëm një herë të njëjtin mesazh, edhe kur është ruajtur me tituj të ndryshëm.
  // Regjistrimet origjinale mbeten të paprekura në databazë dhe në panelin e administratorit.
  const seenBodies=new Set();
  const active=eligible.filter(x=>{const key=String(x.body||"").normalize("NFKC").replace(/\\s+/g," ").trim().toLocaleLowerCase("sq");if(!key)return true;if(seenBodies.has(key))return false;seenBodies.add(key);return true;});
  renderItems(active.length?active:[{title:"Nuk ka njoftime aktive për momentin.",body:""}]);
 }catch(error){
  console.warn("[EVO worker guidelines]",error);
  renderItems([{title:"Njoftimet nuk mundën të ngarkohen.",body:"Provo rifreskimin."}]);
 }
}
async function renderWorkTermsEvidence(){
 const root=$("workTermsEvidence");if(!root)return;
 try{const r=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({action:"work_terms_evidence"})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Gabim");window.__evoWorkTermsEvidence=d;
 const workers=d.workers||[],records=d.acceptances||[],version=d.current_terms_version,fmt=v=>v?new Date(v).toLocaleString("sq-AL",{dateStyle:"medium",timeStyle:"short"}):"—";
 const rows=workers.map(x=>{const a=records.find(y=>y.user_id===x.id&&y.terms_version===version);return "<tr><td>"+esc(x.full_name||"Pa emër")+"</td><td>"+esc(x.email||"—")+"</td><td>"+(a?"Pranuar":"<b>Pa dëshmi</b>")+"</td><td>"+fmt(a?.accepted_at)+"</td><td>"+esc(a?.terms_version||version)+"</td><td>"+records.filter(y=>y.user_id===x.id).length+"</td></tr>"}).join("");
 const hist=records.map(a=>{const x=workers.find(y=>y.id===a.user_id);return "<tr><td>"+esc(x?.full_name||"Pa profil")+"</td><td>"+esc(a.terms_version)+"</td><td>"+fmt(a.accepted_at)+"</td><td>"+esc(a.accepted_ip||"—")+"</td><td style=\"overflow-wrap:anywhere\">"+esc(a.user_agent||"—")+"</td></tr>"}).join("");
 root.innerHTML="<p><b>"+workers.length+"</b> punëtorë · <b>"+workers.filter(x=>records.some(a=>a.user_id===x.id&&a.terms_version===version)).length+"</b> me dëshmi aktuale · <b>"+records.length+"</b> pranime historike</p><div class=\"table-wrap\"><table><thead><tr><th>Punëtori</th><th>Email</th><th>Gjendja</th><th>Data dhe ora</th><th>Versioni</th><th>Pranime</th></tr></thead><tbody>"+rows+"</tbody></table></div><h4>Historiku i plotë</h4><div class=\"table-wrap\"><table><thead><tr><th>Punëtori</th><th>Versioni</th><th>Data dhe ora</th><th>IP</th><th>Pajisja / shfletuesi</th></tr></thead><tbody>"+hist+"</tbody></table></div>";
 }catch(e){root.innerHTML=msg("Evidenca nuk u ngarkua: "+(e.message||"Gabim"),"error")}
}
function printWorkTermsEvidence(){
 const d=window.__evoWorkTermsEvidence;if(!d){alert("Së pari rifresko evidencën.");return}const w=window.open("","_blank","popup=yes,width="+Math.max(360,window.screen?.availWidth||window.innerWidth||360)+",height="+Math.max(640,window.screen?.availHeight||window.innerHeight||640)+",left=0,top=0");if(!w){alert("Lejo hapjen e dritares për printim.");return}try{w.resizeTo(window.screen?.availWidth||window.innerWidth||360,window.screen?.availHeight||window.innerHeight||640);w.moveTo(0,0)}catch(_){}
 const safe=v=>String(v??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),fmt=v=>v?new Date(v).toLocaleString("sq-AL",{dateStyle:"medium",timeStyle:"short"}):"—",workers=d.workers||[],records=d.acceptances||[],version=d.current_terms_version;
 const terms=[
 ["01","ORARI I PUNËS",["Paraqitja në bazë në ora 07:30 për marrjen e pajisjeve dhe përgatitjen për teren.","Fillimi i punës në teren në ora 08:00.","Pauza ditore: 30 minuta.","Përfundimi i punës në teren në ora 16:00."]],
 ["02","DETYRAT DHE PËRGJEGJËSITË",["Punëtori respekton caktimin dhe ekzekutimin e punëve sipas planit dhe udhëzimeve të administratorit ose menaxherit të ekipit.","Nuk lejohet ndryshimi i detyrave pa miratimin përkatës."]],
 ["03","DISIPLINA DHE ANGAZHIMET",["Nuk lejohet kryerja e punëve për persona ose subjekte të tjera pa dijeninë e administratorit.","Respektohen rregullat e kompanisë, bashkëpunimi dhe sjellja profesionale në ekip."]],
 ["04","PAJISJET E PUNËS",["Pajisjet dhe materialet e punës duhet të ruhen dhe mirëmbahen me kujdes.","Nuk lejohet dhënia ose huazimi i pajisjeve personave që nuk janë punëtorë të EVO-s pa autorizimin e administratorit."]],
 ["05","AUTOMJETET",["Çdo mëngjes kontrollohen niveli i vajit dhe i ujit/ftohësit, si dhe gjendja e përgjithshme e automjetit.","Çdo mungesë, rrjedhje ose defekt i raportohet menjëherë administratorit.","Automjeti nuk përdoret kur ka defekt që rrezikon sigurinë ose mund ta dëmtojë atë."]],
 ["06","RAPORTIMI I PROBLEMEVE",["Çdo problem, pengesë, defekt ose parregullsi gjatë ekzekutimit të punës duhet t'i njoftohet menjëherë administratorit.","Problemet nuk duhet të fshihen dhe nuk duhet të merren vendime jashtë autorizimit pa njoftim."]],
 ["07","MUNGESAT",["Mungesat duhet të njoftohen dhe të arsyetohen me dokumentim ose arsye të besueshme të pranuar nga administratori.","Për mungesë pa arsyetim të besueshëm parashihet masa prej 50 € për ditë, vetëm në masën që lejohet nga legjislacioni i punës në fuqi."]],
 ["08","DISPOZITAT PËRFUNDIMTARE",["Çdo punëtor është i obliguar t'i lexojë dhe respektojë këto kushte.","Shkeljet trajtohen sipas rregullave të kompanisë dhe legjislacionit në fuqi."]]
 ];
 const rows=workers.map(x=>{const a=records.find(y=>y.user_id===x.id&&y.terms_version===version);return "<tr><td>"+safe(x.full_name||"Pa emër")+"</td><td>"+safe(x.email||"—")+"</td><td>"+(a?"PRANUAR":"PA DËSHMI")+"</td><td>"+fmt(a?.accepted_at)+"</td><td>"+safe(a?.terms_version||version)+"</td></tr>"}).join("");
 const hist=records.map(a=>{const x=workers.find(y=>y.id===a.user_id);return "<tr><td>"+safe(x?.full_name||"Pa profil")+"</td><td>"+safe(a.terms_version)+"</td><td>"+fmt(a.accepted_at)+"</td><td>"+safe(a.accepted_ip||"—")+"</td><td>"+safe(a.user_agent||"—")+"</td></tr>"}).join("");
 const termsHtml=terms.map(x=>"<section class='term'><h3>"+x[0]+" · "+safe(x[1])+"</h3><ul>"+x[2].map(y=>"<li>"+safe(y)+"</li>").join("")+"</ul></section>").join("");
 w.document.write("<!doctype html><html lang='sq'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Evidenca e pranimit të kushteve — EVO</title><style>*{box-sizing:border-box}html{width:100vw!important;min-width:100vw!important;min-height:100%;}body{display:block;width:100vw!important;max-width:none!important;min-width:100vw!important;font:12px/1.5 Arial,sans-serif;color:#171717;margin:0;padding:18px}main.paper{display:block;width:100%;max-width:210mm;min-width:0;margin:0 auto}header{border-bottom:3px solid #991b1b;padding-bottom:12px}h1{font-size:21px;margin:0 0 6px}h2{font-size:16px;margin:22px 0 9px;color:#8f1428}h3{font-size:13px;margin:0 0 6px}.meta{color:#444;font-size:11px}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0 16px}th,td{border:1px solid #b8b8b8;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f0f0f0}.term{border:1px solid #ddd;border-left:3px solid #991b1b;padding:10px 12px;margin:8px 0;break-inside:avoid}.term ul{margin:5px 0 0;padding-left:20px}.term li{margin:3px 0}.note{font-size:10px;color:#444;margin-top:16px}@page{size:A4 portrait;margin:14mm}@media screen{body{width:100%;max-width:100%;margin:0 auto;background:#f5f5f5;padding:12px}.paper{display:block;width:100%;max-width:210mm;min-width:0;background:#fff;padding:clamp(12px,3vw,24px);margin:0 auto;box-shadow:0 2px 12px #0001;overflow-wrap:anywhere}.toolbar{width:100%;max-width:210mm;margin:0 auto 12px}.toolbar button{padding:10px 16px;border:0;border-radius:6px;background:#991b1b;color:white;font-weight:bold}}@media print{html,body{width:100%;max-width:none;margin:0;padding:0}.paper{width:100%;max-width:none;margin:0;padding:0;box-shadow:none}.toolbar{display:none}table{table-layout:auto}th,td{font-size:9pt;padding:5px;overflow-wrap:anywhere}h2{break-after:avoid}}</style></head><body><div class='toolbar'><button onclick='window.print()'>Printo / Ruaj PDF</button></div><main class='paper'><header><h1>Evidenca e pranimit të kushteve të punës</h1><div><b>EVONETWORK 05</b></div><p class='meta'>Versioni: "+safe(version)+" · Punëtorë: "+workers.length+" · Pranime historike: "+records.length+" · Gjeneruar: "+fmt(new Date().toISOString())+"</p></header><h2>1. Gjendja sipas punëtorit</h2><table><thead><tr><th>Punëtori</th><th>Email</th><th>Gjendja</th><th>Data dhe ora</th><th>Versioni</th></tr></thead><tbody>"+rows+"</tbody></table><h2>2. Historiku i pranimeve</h2><table><thead><tr><th>Punëtori</th><th>Versioni</th><th>Data dhe ora</th><th>IP</th><th>Pajisja / shfletuesi</th></tr></thead><tbody>"+hist+"</tbody></table><h2>3. Përmbajtja e dokumentit që është pranuar</h2><p class='meta'>Teksti i mëposhtëm paraqet kushtet e punës të versionit "+safe(version)+". Punëtorët me statusin PRANUAR kanë konfirmuar pranimin e këtij versioni.</p>"+termsHtml+"<p class='note'>Mungesa e regjistrimit shënohet PA DËSHMI dhe nuk konsiderohet pranim. Evidenca identifikon versionin e pranuar dhe kohën e konfirmimit.</p></main></body></html>");w.document.close();
}
async function renderWorkerGuidelinesAdmin(){
 const v=$("view");if(!admin()){v.innerHTML=msg("Ky funksion lejohet vetëm për administratorin.","error");return}
 v.innerHTML=shell("Kushtet e punës","Menaxho titullin dhe mesazhet që shfaqen në slider-in ekzistues të punëtorëve.",'<button type="button" id="guidelinesNewBtn" class="primary">＋ Njoftim i ri</button><button type="button" id="guidelinesRefreshBtn">↻ Rifresko</button>')+
 '<section class="card"><h3 id="guidelineFormTitle">Shto njoftim në slider</h3><form id="guidelineForm" class="formgrid">'+
 '<div class="field full"><label for="guidelineTitle">Titulli</label><input id="guidelineTitle" name="title" maxlength="160" required placeholder="P.sh. Lajmërim"></div>'+
 '<div class="field full"><label for="guidelineBody">Mesazhi</label><textarea id="guidelineBody" name="body" rows="5" maxlength="12000" required placeholder="Shkruaj njoftimin për punëtorët..."></textarea></div>'+
 '<div class="field"><label for="guidelineStarts">Shfaq nga data</label><input id="guidelineStarts" name="starts_on" type="date"></div>'+
 '<div class="field"><label for="guidelineEnds">Shfaq deri më</label><input id="guidelineEnds" name="ends_on" type="date"></div>'+
 '<div class="field full"><label style="display:flex;align-items:center;gap:8px"><input id="guidelineActive" name="is_active" type="checkbox" checked style="width:auto"> Aktiv në slider</label></div>'+
 '<div class="field full"><div class="row"><button class="primary" type="submit" id="guidelineSaveBtn">Ruaj njoftimin</button><button type="button" id="guidelineCancelBtn">Pastro formularin</button></div><p class="small muted">Njoftimet aktive shfaqen automatikisht te kushtet e punës në panelin e punëtorëve. Data është opsionale.</p></div></form></section>'+
 '<section class="card"><h3>Njoftimet në slider</h3><div id="guidelineList"><p class="muted">Duke ngarkuar...</p></div></section>';
 const form=$("guidelineForm"),title=$("guidelineTitle"),body=$("guidelineBody"),starts=$("guidelineStarts"),ends=$("guidelineEnds"),active=$("guidelineActive"),save=$("guidelineSaveBtn");
 const reset=()=>{form.reset();form.dataset.id="";active.checked=true;$("guidelineFormTitle").textContent="Shto njoftim në slider";save.textContent="Ruaj njoftimin"};
 $("guidelinesNewBtn").onclick=()=>{reset();title.focus();window.scrollTo({top:0,behavior:"smooth"})};
 $("guidelineCancelBtn").onclick=reset;
 $("guidelinesRefreshBtn").onclick=()=>renderWorkerGuidelinesAdmin();
 $("guidelineList").onclick=async event=>{
  const edit=event.target.closest("[data-guideline-edit]"),toggle=event.target.closest("[data-guideline-toggle]");
  if(edit){const row=workerGuidelineAdminRows.find(x=>x.id===edit.dataset.guidelineEdit);if(!row)return;form.dataset.id=row.id;title.value=row.title;body.value=row.body;starts.value=row.starts_on||"";ends.value=row.ends_on||"";active.checked=!!row.is_active;$("guidelineFormTitle").textContent="Ndrysho njoftimin";save.textContent="Ruaj ndryshimet";window.scrollTo({top:0,behavior:"smooth"});return}
  if(toggle){const row=workerGuidelineAdminRows.find(x=>x.id===toggle.dataset.guidelineToggle);if(!row)return;toggle.disabled=true;try{const {error}=await db.from("evo_worker_guidelines").update({is_active:!row.is_active,updated_by:session.user.id,updated_at:new Date().toISOString()}).eq("id",row.id);if(error)throw error;await renderWorkerGuidelinesAdmin()}catch(error){alert("Statusi nuk u ndryshua: "+(error.message||"Gabim"));toggle.disabled=false}}
 };
 form.onsubmit=async event=>{
  event.preventDefault();const button=save,fd=new FormData(form),t=String(fd.get("title")||"").trim(),b=String(fd.get("body")||"").trim(),start=String(fd.get("starts_on")||"")||null,end=String(fd.get("ends_on")||"")||null;
  if(start&&end&&end<start){alert("Data e përfundimit nuk mund të jetë para datës së fillimit.");return}
  if(t.length<2||!b){alert("Plotëso titullin dhe mesazhin.");return}
  button.disabled=true;button.textContent="Duke ruajtur...";
  try{
   const values={title:t,body:b,is_active:active.checked,starts_on:start,ends_on:end,updated_by:session.user.id,updated_at:new Date().toISOString()};
   const id=form.dataset.id;
   const result=id?await db.from("evo_worker_guidelines").update(values).eq("id",id):await db.from("evo_worker_guidelines").insert({...values,created_by:session.user.id,display_order:workerGuidelineAdminRows.length});
   if(result.error)throw result.error;
   await renderWorkerGuidelinesAdmin();
  }catch(error){alert("Njoftimi nuk u ruajt: "+(error.message||"Gabim"));button.disabled=false;button.textContent=form.dataset.id?"Ruaj ndryshimet":"Ruaj njoftimin"}
 };
 try{
  const {data,error}=await db.from("evo_worker_guidelines").select("*").order("display_order",{ascending:true}).order("created_at",{ascending:false});
  if(error)throw error;workerGuidelineAdminRows=data||[];
  $("guidelineList").innerHTML=workerGuidelineAdminRows.length?workerGuidelineAdminRows.map(x=>'<article style="padding:14px 0;border-top:1px solid var(--line)"><div class="row" style="justify-content:space-between;align-items:center"><b>'+esc(x.title)+'</b><span class="pill '+(x.is_active?'green':'muted')+'">'+(x.is_active?'Aktiv':'Joaktiv')+'</span></div><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(x.body)+'</p><p class="small muted">Nga: '+esc(x.starts_on||"Menjëherë")+' · Deri: '+esc(x.ends_on||"Pa afat")+'</p><div class="row"><button type="button" data-guideline-edit="'+esc(x.id)+'">✏️ Ndrysho</button><button type="button" data-guideline-toggle="'+esc(x.id)+'">'+(x.is_active?'Çaktivizo':'Aktivizo')+'</button></div></article>').join(""):'<p class="muted">Nuk ka njoftime të ruajtura.</p>';
 }catch(error){$("guidelineList").innerHTML=msg("Njoftimet nuk u lexuan: "+(error.message||"Gabim"),"error")}
}

function evoLeaveCountDays(start,end,holidays){
 let n=0;const blocked=new Set((holidays||[]).map(x=>x.holiday_date));
 for(let d=new Date(start+"T12:00:00");d<=new Date(end+"T12:00:00");d.setDate(d.getDate()+1)){
  const day=d.getDay(),key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");if(day!==0&&day!==6&&!blocked.has(key))n++;
 }return n;
}
function evoLeaveQuota(cfg,year){
 if(!cfg)return 0;
 const employment=new Date(cfg.employment_start_date+"T12:00:00"),service=new Date((cfg.service_start_date||cfg.employment_start_date)+"T12:00:00");
 const serviceYears=Math.max(0,year-service.getFullYear());
 let base=cfg.annual_days_override==null?(cfg.hazardous_work?30:20):Number(cfg.annual_days_override);
 let quota=base+Math.floor(serviceYears/5)+Number(cfg.additional_days||0);
 if(employment.getFullYear()===year){const months=12-employment.getMonth();quota=Math.min(quota,months*1.5)}
 return Math.round(quota*100)/100;
}
async function renderAnnualLeave(){
 const v=$("view"),year=new Date().getFullYear();
 if(admin()){
  v.innerHTML=shell("Pushimet vjetore","Menaxho kuotat, kërkesat dhe vendimet e pushimit.",'<button id="leaveReload" type="button">↻ Rifresko</button>')+
   '<section class="card"><h3>Kuota e punëtorëve</h3><div id="leaveWorkers">Duke ngarkuar...</div></section>'+
   '<section class="card"><h3>Kërkesat për pushim</h3><div id="leaveRequests">Duke ngarkuar...</div></section>'+
   '<section class="card"><h3>Festat e ndryshueshme</h3><p class="small muted">Shto datat e Bajramit për vitin përkatës. Festat nuk zbriten nga ditët e pushimit.</p><form id="leaveHolidayForm" class="formgrid"><div class="field"><label>Data</label><input type="date" name="holiday_date" required></div><div class="field"><label>Emri</label><input name="title" required maxlength="100" placeholder="Bajrami i Fitrit / Kurban Bajrami"></div><div class="field"><button class="primary" type="submit">Shto festën</button></div></form><div id="leaveHolidayList"></div></section>';
  $("leaveReload").onclick=()=>renderAnnualLeave();
  try{
   const [workers,settings,requests,holidays]=await Promise.all([
    db.from("profiles").select("id,full_name,role,is_active").eq("role","worker").order("full_name"),
    db.from("evo_annual_leave_settings").select("*"),
    db.from("evo_annual_leave_requests").select("*").order("created_at",{ascending:false}),
    db.from("evo_annual_leave_holidays").select("*").order("holiday_date")
   ]);
   for(const r of [workers,settings,requests,holidays])if(r.error)throw r.error;
   const cfgBy=Object.fromEntries((settings.data||[]).map(x=>[x.worker_id,x]));
   $("leaveWorkers").innerHTML=(workers.data||[]).map(w=>{
    const c=cfgBy[w.id]||{},q=evoLeaveQuota(c,year),used=(requests.data||[]).filter(x=>x.worker_id===w.id&&x.calendar_year===year&&x.status==="approved").reduce((a,x)=>a+Number(x.requested_days),0),pending=(requests.data||[]).filter(x=>x.worker_id===w.id&&x.calendar_year===year&&x.status==="pending").reduce((a,x)=>a+Number(x.requested_days),0);
    return '<form class="leave-setting-row" data-leave-worker="'+esc(w.id)+'" style="padding:12px 0;border-top:1px solid var(--line)"><b>'+esc(w.full_name||"Punëtor")+'</b><div class="formgrid"><div class="field"><label>Fillimi në EVO</label><input type="date" name="employment_start_date" value="'+esc(c.employment_start_date||"")+'" required></div><div class="field"><label>Fillimi i stazhit (opsional)</label><input type="date" name="service_start_date" value="'+esc(c.service_start_date||"")+'"></div><div class="field"><label>Ditë shtesë ligjore</label><input type="number" name="additional_days" min="0" max="30" value="'+Number(c.additional_days||0)+'"></div><div class="field"><label>Kuota vjetore e kontratës (opsionale)</label><input type="number" step=".5" min="0" max="60" name="annual_days_override" value="'+(c.annual_days_override??"")+'" placeholder="Automatike sipas ligjit"></div><div class="field"><label><input type="checkbox" name="hazardous_work" '+(c.hazardous_work?"checked":"")+'> Punë me ekspozim të dëmshëm (30 ditë)</label></div><div class="field"><button class="primary" type="submit">Ruaj kuotën</button></div></div><p class="small muted">Kuota '+q+' ditë · Aprovuar '+used+' · Në pritje '+pending+' · Mbetur '+Math.max(0,q-used-pending)+'</p></form>';
   }).join("")||'<p class="muted">Nuk ka punëtorë aktivë.</p>';
   $("leaveWorkers").querySelectorAll("form").forEach(form=>form.onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(form),id=form.dataset.leaveWorker;
    const data={worker_id:id,employment_start_date:fd.get("employment_start_date"),service_start_date:fd.get("service_start_date")||null,additional_days:Number(fd.get("additional_days")||0),annual_days_override:fd.get("annual_days_override")===""?null:Number(fd.get("annual_days_override")),hazardous_work:form.querySelector('[name="hazardous_work"]').checked,updated_by:session.user.id,updated_at:new Date().toISOString()};
    const result=await db.from("evo_annual_leave_settings").upsert(data,{onConflict:"worker_id"});if(result.error)alert("Kuota nuk u ruajt: "+result.error.message);else renderAnnualLeave();
   });
   $("leaveRequests").innerHTML=(requests.data||[]).map(r=>{
    const w=(workers.data||[]).find(x=>x.id===r.worker_id),st=r.status==="pending"?"Në pritje":r.status==="approved"?"Aprovuar":"Refuzuar";
    return '<article style="padding:12px 0;border-top:1px solid var(--line)"><div class="row" style="justify-content:space-between"><b>'+esc(w?.full_name||"Punëtor")+'</b><span class="pill">'+st+'</span></div><p>'+esc(r.start_date)+' – '+esc(r.end_date)+' · <b>'+Number(r.requested_days)+' ditë pune</b></p><p class="small muted">'+esc(r.reason||"Pa shënim")+'</p>'+(r.status==="pending"?'<div class="row"><input data-decision-number="'+esc(r.id)+'" placeholder="Nr. vendimit" style="max-width:150px"><input data-decision-note="'+esc(r.id)+'" placeholder="Shënim (opsional)"><button type="button" data-leave-approve="'+esc(r.id)+'" class="primary">Aprovo</button><button type="button" data-leave-reject="'+esc(r.id)+'" class="danger">Refuzo</button></div>':'<p class="small muted">Vendimi: '+esc(r.decision_number||"—")+' · '+esc(r.decision_note||"")+'</p>')+'</article>';
   }).join("")||'<p class="muted">Nuk ka kërkesa.</p>';
   $("leaveRequests").onclick=async e=>{
    const a=e.target.closest("[data-leave-approve]"),r=e.target.closest("[data-leave-reject]"),btn=a||r;if(!btn)return;
    const id=btn.dataset.leaveApprove||btn.dataset.leaveReject,status=a?"approved":"rejected",number=document.querySelector("[data-decision-number='"+id+"']")?.value.trim()||null,note=document.querySelector("[data-decision-note='"+id+"']")?.value.trim()||null;
    if(a&&!number){alert("Shëno numrin e vendimit para aprovimit.");return}
    btn.disabled=true;const result=await db.from("evo_annual_leave_requests").update({status,decision_number:number,decision_note:note,decided_by:session.user.id,decided_at:new Date().toISOString()}).eq("id",id);
    if(result.error){alert("Vendimi nuk u ruajt: "+result.error.message);btn.disabled=false}else renderAnnualLeave();
   };
   $("leaveHolidayList").innerHTML=(holidays.data||[]).map(h=>'<div class="row" style="justify-content:space-between;padding:5px 0"><span>'+esc(h.holiday_date)+' · '+esc(h.title)+'</span><button type="button" data-leave-holiday-delete="'+esc(h.holiday_date)+'">Fshije</button></div>').join("");
   $("leaveHolidayList").onclick=async e=>{const b=e.target.closest("[data-leave-holiday-delete]");if(!b)return;if(!confirm("Fshi këtë festë?"))return;const z=await db.from("evo_annual_leave_holidays").delete().eq("holiday_date",b.dataset.leaveHolidayDelete);if(z.error)alert(z.error.message);else renderAnnualLeave()};
   $("leaveHolidayForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),z=await db.from("evo_annual_leave_holidays").upsert({holiday_date:fd.get("holiday_date"),title:fd.get("title"),is_variable:true,created_by:session.user.id});if(z.error)alert(z.error.message);else renderAnnualLeave()};
  }catch(error){$("leaveWorkers").innerHTML=msg("Moduli i pushimeve nuk u ngarkua: "+error.message,"error")}
  return;
 }
 v.innerHTML=shell("Pushimet e mia","Kërko pushim vjetor dhe përcill kuotën tënde.")+'<div id="myLeaveSummary">Duke ngarkuar...</div><section class="card"><h3>Kërkesë e re për pushim</h3><form id="myLeaveForm" class="formgrid"><div class="field"><label>Prej datës</label><input type="date" name="start_date" min="'+new Date().toISOString().slice(0,10)+'" required></div><div class="field"><label>Deri më</label><input type="date" name="end_date" required></div><div class="field full"><label>Arsyeja / shënimi (opsional)</label><textarea name="reason" rows="3" maxlength="1000"></textarea></div><div class="field full"><button type="submit" class="primary">Dërgo kërkesën</button><p class="small muted">Ditët llogariten automatikisht pa fundjavat dhe festat e regjistruara. Kërkesat në pritje rezervojnë kuotën, por nuk e zbresin si pushim të aprovuar.</p></div></form></section><section class="card"><h3>Kërkesat e mia</h3><div id="myLeaveRequests"></div></section>';
 try{
  const [cfg,requests,holidays]=await Promise.all([db.from("evo_annual_leave_settings").select("*").eq("worker_id",profile.id).maybeSingle(),db.from("evo_annual_leave_requests").select("*").eq("worker_id",profile.id).order("created_at",{ascending:false}),db.from("evo_annual_leave_holidays").select("holiday_date,title")]);
  if(cfg.error||requests.error||holidays.error)throw cfg.error||requests.error||holidays.error;
  const quota=evoLeaveQuota(cfg.data,year),approved=(requests.data||[]).filter(x=>x.calendar_year===year&&x.status==="approved").reduce((a,x)=>a+Number(x.requested_days),0),pending=(requests.data||[]).filter(x=>x.calendar_year===year&&x.status==="pending").reduce((a,x)=>a+Number(x.requested_days),0);
  $("myLeaveSummary").innerHTML='<section class="card"><div class="evo-approved-stats"><div><b>'+quota+'</b><span>Kuota vjetore</span></div><div><b>'+approved+'</b><span>Të aprovuara</span></div><div><b>'+pending+'</b><span>Në pritje</span></div><div><b>'+Math.max(0,quota-approved-pending)+'</b><span>Të lira</span></div></div></section>';
  $("myLeaveRequests").innerHTML=(requests.data||[]).map(r=>'<article style="padding:10px 0;border-top:1px solid var(--line)"><b>'+esc(r.start_date)+' – '+esc(r.end_date)+'</b> · '+Number(r.requested_days)+' ditë · '+(r.status==="pending"?"Në pritje":r.status==="approved"?"Aprovuar":"Refuzuar")+(r.decision_number?' · Vendimi '+esc(r.decision_number):'')+(r.decision_note?'<p class="small muted">'+esc(r.decision_note)+'</p>':'')+'</article>').join("")||'<p class="muted">Nuk ke kërkesa ende.</p>';
  $("myLeaveForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),start=String(fd.get("start_date")),end=String(fd.get("end_date"));if(end<start){alert("Data e përfundimit duhet të jetë pas fillimit.");return}const days=evoLeaveCountDays(start,end,holidays.data||[]);if(!days){alert("Periudha nuk ka ditë pune.");return}const button=e.target.querySelector("button[type=submit]");button.disabled=true;const result=await db.from("evo_annual_leave_requests").insert({worker_id:profile.id,calendar_year:Number(start.slice(0,4)),start_date:start,end_date:end,reason:String(fd.get("reason")||"").trim()||null});if(result.error){alert(result.error.message);button.disabled=false}else{alert("Kërkesa u dërgua. Ditët do të zbriten vetëm pas aprovimit.");renderAnnualLeave()}};
 }catch(error){$("myLeaveSummary").innerHTML=msg("Nuk mund të shfaqet kuota. Kontakto administratorin për plotësimin e datës së fillimit të punës. "+error.message,"error")}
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
 const activeProjects=(Array.isArray(cache.projects)?cache.projects:[]).filter(p=>String(p.status||"").toLowerCase()==="active").sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"sq"));
 const activeProjectsHtml='<section class="card evo-worker-active-projects" aria-labelledby="evo-worker-active-projects-title" style="margin-top:16px"><div class="row" style="justify-content:space-between;align-items:center"><h2 id="evo-worker-active-projects-title" style="margin:0">Projektet aktive</h2><span class="pill">'+activeProjects.length+' aktive</span></div><p class="small muted">Projektet e hapura shfaqen këtu vazhdimisht. Punëtorët shohin vetëm të dhënat e projektit, pa çmime dhe pa vlera financiare.</p>'+(activeProjects.length?'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px">'+activeProjects.map(project=>'<article style="padding:14px;border:1px solid var(--line);border-left:4px solid var(--green);border-radius:12px;background:rgba(255,255,255,.025)"><b style="display:block;font-size:15px">'+esc(project.name||"Projekt pa emër")+'</b>'+(project.location?'<div class="small muted" style="margin-top:5px">📍 '+esc(project.location)+'</div>':"")+(project.client_name?'<div class="small muted" style="margin-top:3px">Klienti: '+esc(project.client_name)+'</div>':"")+(project.description?'<details style="margin-top:9px"><summary style="cursor:pointer;color:var(--red);font-weight:700">Shiko hollësitë e projektit</summary><p class="small muted" style="white-space:pre-wrap;margin:7px 0 0">' +esc(project.description)+'</p></details>':"")+'<div style="margin-top:10px"><button type="button" class="primary" onclick="go(\'reports\')">Dërgo raportin</button></div></article>').join("")+'</div>':'<p class="muted">Për momentin nuk ka projekte aktive.</p>')+'</section>';
 const tasksHtml=allTasks.map(t=>{
  const mine=t.claimed_by===myId;
  return '<article class="evo-approved-task">'+
   '<div class="evo-approved-task-main"><h3>'+esc(t.title||"Detyrë")+'</h3><div class="evo-approved-location"><span aria-hidden="true">📍</span>'+esc(t.location||"Lokacion i pacaktuar")+'</div></div>'+
   '<p class="evo-approved-description">'+esc(t.description||"Detajet e intervenimit shfaqen në këtë rubrikë.")+'</p>'+
   '<span class="evo-approved-status '+(mine?"inprogress":"waiting")+'">'+(mine?"Në proces":"Në pritje")+'</span>'+
   '<button class="evo-approved-task-action" type="button" onclick="go(\'priorities\')">'+(mine?"Hap detyrën":"Shiko dhe merr përsipër")+' <span aria-hidden="true">→</span></button>'+
  '</article>';
 }).join("");
 return '<div class="evo-approved-dashboard">'+
  '<div class="evo-approved-heading"><div><h1>Mirë se erdhe, '+esc(String(profile?.full_name||"Punëtor").trim().split(/\s+/)[0]||"Punëtor")+'!</h1><button class="evo-worker-report-cta" type="button" onclick="go(\'reports\')" aria-label="Dërgo raportin"><span class="evo-worker-report-icon" aria-hidden="true">➤</span><span>DËRGO RAPORTIN</span></button><section class="evo-worker-guidelines" aria-labelledby="evo-worker-guidelines-title"><h2 id="evo-worker-guidelines-title">PËRGJEGJËSITË DHE KUSHTET NË PUNË</h2><div class="evo-worker-guidelines-window" role="region" aria-label="Aktivitetet dhe kushtet e punës në EVO"><div class="evo-worker-guidelines-track" id="evoWorkerGuidelinesTrack"><div class="evo-credits-roll"><span><b>AKTIVITETI I EVO</b></span><span>Ndërtim dhe mirëmbajtje e rrjeteve telekomunikuese dhe fibrës optike</span><span>Hapje dhe mbulim kanalesh</span><span>Vendosje gypash dhe shtrirje kabllosh</span><span>Punime në puseta</span><span>Spaisim dhe lidhje të fibrave</span><span>Montim FDB/FT</span><span>Instalime te klientët dhe intervenime në terren</span><span><b>KUSHTET NË PUNË</b></span><span>Respekt ndaj klientëve dhe kolegëve</span><span>Punë e pastër dhe cilësore</span><span>Kujdes gjatë punimeve dhe ruajtje e ambientit</span><span>Pa zhurma dhe sjellje të pahijshme</span></div><div class="evo-credits-roll" aria-hidden="true"><span><b>AKTIVITETI I EVO</b></span><span>Ndërtim dhe mirëmbajtje e rrjeteve telekomunikuese dhe fibrës optike</span><span>Hapje dhe mbulim kanalesh</span><span>Vendosje gypash dhe shtrirje kabllosh</span><span>Punime në puseta</span><span>Spaisim dhe lidhje të fibrave</span><span>Montim FDB/FT</span><span>Instalime te klientët dhe intervenime në terren</span><span><b>KUSHTET NË PUNË</b></span><span>Respekt ndaj klientëve dhe kolegëve</span><span>Punë e pastër dhe cilësore</span><span>Kujdes gjatë punimeve dhe ruajtje e ambientit</span><span>Pa zhurma dhe sjellje të pahijshme</span></div></div></div></section></div></div>'+
  activeProjectsHtml+
 '</div>';
}
async function ensureEvoJsZip(){
 if(window.JSZip)return window.JSZip;
 if(window.__evoJsZipPromise)return window.__evoJsZipPromise;
 window.__evoJsZipPromise=new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
  script.onload=()=>window.JSZip?resolve(window.JSZip):reject(new Error("Biblioteka DOCX nuk u inicializua."));
  script.onerror=()=>reject(new Error("Nuk u ngarkua biblioteka për Word. Kontrollo internetin."));
  document.head.appendChild(script);
 });
 return window.__evoJsZipPromise;
}
function evoParseRealizedQuantity(value){
 if(value===null||value===undefined||String(value).trim()==="")return null;
 if(typeof value==="number")return Number.isFinite(value)?value:null;
 let x=String(value).trim().replace(/\s/g,"");
 if(x.includes(",")&&x.includes("."))x=x.replace(/\./g,"").replace(",",".");else x=x.replace(",",".");
 const n=Number(x);return Number.isFinite(n)?n:null;
}
function evoReadKolaudimRows(workbook,XLSX){
 const output=[],issues=[],sheetNames=[];
 const sourceSheets=(workbook.SheetNames||[]).filter(name=>workbook.Sheets[name]&&workbook.Sheets[name]["!ref"]);
 if(!sourceSheets.length)throw Error("Excel-i nuk përmban fletë me të dhëna.");
 for(const sheetName of sourceSheets){
  const matrix=XLSX.utils.sheet_to_json(workbook.Sheets[sheetName],{header:1,defval:"",raw:true});
  if(!matrix.length)continue;
  sheetNames.push(sheetName);
  let section="";
  for(let i=0;i<matrix.length;i++){
   const row=matrix[i]||[],b=String(row[1]??"").trim(),c=String(row[2]??"").trim(),d=String(row[3]??"").trim(),unit=String(row[4]??"").trim(),rawQty=row[8];
   const unitIsNumeric=unit!==""&&Number.isFinite(Number(unit.replace(",",".")));
   if(!unit||unitIsNumeric||/nj[eë]sia/i.test(unit)){
    if(c&&b&&!d)section=c;
    continue;
   }
   const cIsCode=/^\d+(?:[.,]\d+)?$/.test(c),bIsCode=/^\d+(?:[.,]\d+)?$/.test(b);
   const code=(cIsCode?c:(bIsCode?b:"")).replace(",",".");
   const detail=(cIsCode?d:(d||c)).trim();
   let qty=evoParseRealizedQuantity(rawQty);
   const realizedTotal=evoParseRealizedQuantity(row[9]);
   if(qty===null&&realizedTotal===0)qty=0;
   if(!code)continue;
   const source="Fleta '"+sheetName+"', rreshti "+(i+1);
   if(!detail){issues.push("Pozicioni "+code+" ("+source+"): mungon përshkrimi.");continue}
   if(qty===null){issues.push("Pozicioni "+code+" ("+source+"): sasia e realizuar nuk lexohet.");continue}
   if(qty<=0)continue;
   const fullDescription=(cIsCode&&section?section+"\n":"")+detail;
   if(!unit){issues.push("Pozicioni "+code+" ("+source+"): mungon njësia matëse.");continue}
   output.push({code,description:fullDescription,unit,quantity:qty,sourceSheet:sheetName,sourceRow:i+1});
  }
 }
 if(!output.length&&!issues.length)throw Error("Nuk u gjet asnjë pozicion me sasi të realizuar më të madhe se zero në "+sheetNames.length+" fletë.");
 const seen=new Set();for(const item of output){const category=String(item.description.split("\n")[0]||"").trim().toLocaleLowerCase("sq");const key=category+"::"+String(item.code).trim().replace(",",".");if(seen.has(key))issues.push("Kodi "+item.code+" përsëritet në projekt (përfshirë fletën '"+item.sourceSheet+"', rreshti "+item.sourceRow+"); kontrollo nëse është pozicion i njëjtë apo rresht i dyfishuar.");seen.add(key)}
 return {items:output,issues,sheetNames,sheetName:sheetNames[0]||""};
}
function evoSetWordCellText(cell,value,wordNs){
 const texts=Array.from(cell.getElementsByTagNameNS(wordNs,"t"));
 let first=texts[0],run=first?.parentNode;
 if(!first){
  const p=cell.getElementsByTagNameNS(wordNs,"p")[0]||cell.appendChild(cell.ownerDocument.createElementNS(wordNs,"w:p"));
  run=cell.ownerDocument.createElementNS(wordNs,"w:r");p.appendChild(run);
  first=cell.ownerDocument.createElementNS(wordNs,"w:t");run.appendChild(first);
 }
 for(const node of texts.slice(1))node.parentNode?.removeChild(node);
 Array.from(cell.getElementsByTagNameNS(wordNs,"tab")).forEach(node=>node.parentNode?.removeChild(node));
 Array.from(run.childNodes).filter(node=>node.nodeType===1&&node.localName==="br").forEach(node=>node.parentNode?.removeChild(node));
 const parts=String(value).split("\n");first.textContent=parts[0];first.setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve");
 for(const part of parts.slice(1)){const br=cell.ownerDocument.createElementNS(wordNs,"w:br"),t=cell.ownerDocument.createElementNS(wordNs,"w:t");t.textContent=part;t.setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve");run.appendChild(br);run.appendChild(t)}
}
async function evoBuildLibriWord(templateFile,items){
 const JSZip=await ensureEvoJsZip(),zip=await JSZip.loadAsync(await templateFile.arrayBuffer());
 const xmlFile=zip.file("word/document.xml");if(!xmlFile)throw Error("Modeli Word nuk ka strukturë të vlefshme DOCX.");
 const xml=await xmlFile.async("string"),parser=new DOMParser(),doc=parser.parseFromString(xml,"application/xml");
 if(doc.getElementsByTagName("parsererror").length)throw Error("Dokumenti Word ka XML të dëmtuar.");
 const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main",body=doc.getElementsByTagNameNS(ns,"body")[0];
 if(!body)throw Error("Dokumenti Word nuk ka trup të vlefshëm.");
 const nodes=Array.from(body.childNodes).filter(n=>n.nodeType===1&&n.localName!=="sectPr");
 const sectionProps=Array.from(body.childNodes).find(n=>n.nodeType===1&&n.localName==="sectPr");
 const title=nodes.find(n=>n.localName==="p"&&Array.from(n.getElementsByTagNameNS(ns,"t")).some(t=>/Libri Ndërtimor/i.test(t.textContent||"")));
 const tableTemplates=nodes.filter(n=>n.localName==="tbl");
 if(!title||!tableTemplates.length)throw Error("Modeli Word duhet të përmbajë titullin 'Libri Ndërtimor' dhe tabelën origjinale.");
 const cellsOf=row=>Array.from(row.getElementsByTagNameNS(ns,"tc"));
 const cellText=cell=>Array.from(cell.getElementsByTagNameNS(ns,"t")).map(t=>t.textContent||"").join("").replace(/\s+/g," ").trim();
 const templateInfo=tableTemplates.map(table=>{
  const rows=Array.from(table.getElementsByTagNameNS(ns,"tr"));
  if(rows.length!==7)throw Error("Tabela origjinale duhet të ketë 7 rreshta; u gjetën "+rows.length+".");
  const r2=cellsOf(rows[2]),r3=cellsOf(rows[3]),r4=cellsOf(rows[4]),r5=cellsOf(rows[5]);
  const positionCell=r2[r2.length-1],unitCell=r3[0],measureCell=r3[r3.length-1],massHeaderCell=r4[r4.length-1];
  if(r2.length<3||r3.length<2||r4.length<2||r5.length<3||
     !/Pozicioni me ofertë/i.test(cellText(positionCell))||
     !/Njësia matëse/i.test(cellText(unitCell))||
     !/Masa/i.test(cellText(measureCell))||
     !/^A\s*=/.test(cellText(r4[0]))||
     !/^MASA$/i.test(cellText(massHeaderCell)))
   throw Error("Struktura e tabelës nuk përputhet me formularin origjinal (përshkrimi, pozicioni, njësia, A/A+B/MASA).");
  const positionMatch=cellText(positionCell).match(/nr\.?\s*([0-9]+(?:[.,][0-9]+)?)/i);
  return {table,code:positionMatch?positionMatch[1].replace(",","."):null};
 });
 const tableForItem=item=>{
  const code=String(item.code||"").replace(",",".");
  const exact=templateInfo.find(t=>t.code===code);
  if(exact)return exact.table;
  const family=code.split(".")[0];
  return (templateInfo.find(t=>t.code&&t.code.split(".")[0]===family)||templateInfo[0]).table;
 };
 const makeBreak=()=>{const p=doc.createElementNS(ns,"w:p"),r=doc.createElementNS(ns,"w:r"),br=doc.createElementNS(ns,"w:br");br.setAttributeNS(ns,"w:type","page");r.appendChild(br);p.appendChild(r);return p};
 while(body.firstChild)body.removeChild(body.firstChild);
 for(let i=0;i<items.length;i++){
  if(i)body.appendChild(makeBreak());
  const pageTitle=title.cloneNode(true),pageTable=tableForItem(items[i]).cloneNode(true);
  const pageRows=Array.from(pageTable.getElementsByTagNameNS(ns,"tr"));
  const p2=cellsOf(pageRows[2]),p3=cellsOf(pageRows[3]),p5=cellsOf(pageRows[5]),item=items[i];
  evoSetWordCellText(p2[0],item.description,ns);
  evoSetWordCellText(p2[p2.length-1],"Pozicioni me ofertë:\nNr. "+item.code,ns);
  evoSetWordCellText(p3[0],"Njësia matëse  "+item.unit,ns);
  evoSetWordCellText(p5[0],item.description,ns);
  evoSetWordCellText(p5[p5.length-1],String(item.quantity)+" "+item.unit,ns);
  body.appendChild(pageTitle);body.appendChild(pageTable);
 }
 if(sectionProps)body.appendChild(sectionProps);
 const serializer=new XMLSerializer();zip.file("word/document.xml",serializer.serializeToString(doc));
 return await zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
let evoLibriPreview=null;
async function renderBuildingBook(){
 if(!admin()){$("view").innerHTML=msg("Vetëm administratori ka qasje në këtë modul.","error");return}
 const v=$("view");
 v.innerHTML=shell("Kolaudimi dhe Libri Ndërtimor","Ngarko Kolaudimin Excel dhe modelin zyrtar Word. EVO lexon vetëm sasitë e realizuara dhe përgatit një fletë për secilin pozicion.", "")+
 '<section class="card"><h3>1. Dokumentet burimore</h3><div class="formgrid"><div class="field"><label for="evoKolaudExcel">Kolaudimi Excel (.xlsx / .xls)</label><input id="evoKolaudExcel" type="file" accept=".xlsx,.xls"></div><div class="field"><label for="evoLibriTemplate">Modeli zyrtar Libri Ndërtimor (.docx)</label><input id="evoLibriTemplate" type="file" accept=".docx"></div></div><p class="muted small">Modeli Word ruhet siç është: tabela, rreshtat, kolonat, nënshkrimet dhe formatimi nuk rindërtohen nga e para.</p><div class="row"><button class="primary" id="evoLibriRead">Lexo dhe kontrollo pozicionet</button><span id="evoLibriStatus" class="muted small" role="status"></span></div></section><section id="evoLibriPreview"></section>';
 $("evoLibriRead").onclick=async()=>{
  const status=$("evoLibriStatus"),btn=$("evoLibriRead"),excel=$("evoKolaudExcel").files?.[0],template=$("evoLibriTemplate").files?.[0];
  evoLibriPreview=null;
  if(!excel||!template){status.textContent="Zgjidh të dy dokumentet.";return}
  if(!/\.(xlsx|xls)$/i.test(excel.name)||excel.size>15*1024*1024||! /\.docx$/i.test(template.name)||template.size>10*1024*1024){status.textContent="Kontrollo formatin dhe madhësinë e dokumenteve.";return}
  btn.disabled=true;status.textContent="Duke lexuar dokumentet…";
  try{
   const XLSX=await ensureEvoXlsx(),wb=XLSX.read(await excel.arrayBuffer(),{type:"array"}),parsed=evoReadKolaudimRows(wb,XLSX);
   if(!parsed.items.length)throw Error("Nuk ka pozicione të realizuara për gjenerim.");
   evoLibriPreview={items:parsed.items,issues:parsed.issues,template,source:excel.name,sheet:parsed.sheetName};
   const rows=parsed.items.map(x=>'<tr><td>'+esc(x.code)+'</td><td>'+esc(x.description)+'</td><td>'+esc(x.unit)+'</td><td>'+esc(String(x.quantity))+'</td><td>'+esc(String(x.sourceSheet||""))+' · rreshti '+esc(String(x.sourceRow))+'</td></tr>').join("");
   $("evoLibriPreview").innerHTML='<section class="card"><h3>2. Kontrolli para gjenerimit</h3><p class="muted">Fletë të lexuara: '+parsed.sheetNames.length+' · Pozicione me sasi mbi zero: <b>'+parsed.items.length+'</b> · Pozicionet me sasi zero janë përjashtuar.</p>'+(parsed.issues.length?'<div class="notice error"><b>Kërkohet verifikim:</b><ul>'+parsed.issues.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul></div>':'<div class="notice success">Nuk u gjetën paqartësi në leximin e kolonave të pozicioneve.</div>')+'<div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Përshkrimi i plotë nga Excel</th><th>Njësia</th><th>Sasia e realizuar</th><th>Rreshti burimor</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="row" style="margin-top:14px"><button class="primary" id="evoLibriExport" '+(parsed.issues.length?'disabled':'')+'>Gjenero Librin Ndërtimor Word</button><span id="evoLibriExportStatus" class="muted small" role="status"></span></div></section>';
   status.textContent="Leximi përfundoi.";
   if(parsed.issues.length)status.textContent="Ka paqartësi. Rregullo Excel-in dhe ngarko përsëri para eksportit.";
   const exportButton=$("evoLibriExport");
   if(exportButton)exportButton.onclick=async()=>{
    const out=$("evoLibriExportStatus");exportButton.disabled=true;out.textContent="Duke krijuar dokumentin Word…";
    try{const blob=await evoBuildLibriWord(template,parsed.items),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Libri_Ndertimor_"+new Date().toISOString().slice(0,10)+".docx";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);out.textContent="Dokumenti Word u krijua për "+parsed.items.length+" pozicione."}
    catch(error){out.textContent="Gjenerimi dështoi: "+(error.message||error);exportButton.disabled=false}
   };
  }catch(error){status.textContent="Gabim: "+(error.message||error)}
  finally{btn.disabled=false}
 };
}

async function render(){
 if(!profile)return;
 if(!admin()&&evoAdminOnlyPages.has(page)){await go("dashboard");return;}
 const v=$("view");
 if(page==="dashboard"){
  if(admin()){
   v.innerHTML=directorPremiumSummaryHtml();
  }else{
   v.innerHTML=workerPremiumDashboardHtml();
   await loadWorkerGuidelines();
  }
  // No background dashboard refresh: data changes only when the user requests a refresh
  // or performs an action that explicitly reloads the relevant section.
  if(dashboardRefreshTimer){clearInterval(dashboardRefreshTimer);dashboardRefreshTimer=null;}
 }else if(page==="core"){
  if(!admin()){go("dashboard");return;}
  if(!window.EvoCorePanel||typeof window.EvoCorePanel.open!=="function")throw new Error("Moduli EVO CORE nuk u inicializua.");
  await window.EvoCorePanel.open();
 }else if(page==="priorities"){
  renderPriorityTasks();
 }else if(page==="installations"){
  renderInstallations();
 }else if(page==="materials"){
  renderMaterialManagement();
 }else if(page==="guidelines"){
  await renderWorkerGuidelinesAdmin();
 }else if(page==="annualleave"){
  await renderAnnualLeave();
 }else if(page==="gpon"){
  const rahovica=(cache.projects||[]).find(p=>p.id==="e047440d-f683-40c8-9922-662f6a185c93"||/^rahovica$/i.test(p.name||""));
  page="projects";
  // Keep URL, desktop navigation, mobile dock and header title in sync when
  // the legacy GPON shortcut resolves into the standard Projects workspace.
  try{const url=new URL(window.location.href);url.searchParams.set("page","projects");history.replaceState({evoPage:"projects"},"",url.pathname+url.search+url.hash)}catch(_){}
  $("nav").querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page==="projects"));
  $("evoMobileNav")?.querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page==="projects"));
  $("topTitle").textContent="Projektet";
  v.innerHTML=shell("Projektet",admin()?"Rahovica është projekt i zakonshëm; evidenca GPON hapet brenda projektit.":"")+(admin()?'<div id="projectform"></div>':"")+'<div class="evo-project-list">'+projectTable()+'</div><div id="projectWorkPanel"></div>';
  if(rahovica)await openProjectWork(rahovica.id);
 }else if(page==="projects"){
  v.innerHTML=shell("Projektet",admin()?"Të gjitha projektet menaxhohen në të njëjtën listë. GPON, instalimet dhe intervenimet janë kategori pune brenda projektit.":"",admin()?'<button class="primary" onclick="formProject()">+ Projekt i ri</button>':"")+
   (admin()?'<div id="defaultContractSettings"></div><div id="projectform"></div><div id="projectSubprojectManagement"></div>':"")+'<div id="archivedProjectsCleanup">'+archivedProjectsCleanupHtml()+'</div><div class="evo-project-list">'+projectTable()+'</div><div id="projectWorkPanel"></div>';
  if(admin()){await loadDefaultContractSettings();await renderProjectSubprojectManagement();}
 }else if(page==="positions"){
  v.innerHTML=shell("Katalogu i pozicioneve","Katalog qendror me kode, njësi dhe çmime të menaxhuara në sistem.",admin()?'<button class="primary" onclick="formPosition()">+ Shto pozicion</button>':"")+
   (admin()?'<div id="positionform"></div>':"")+'<div class="card"><div class="field" style="max-width:480px;margin-bottom:14px"><label for="positionSearch">Kërko pozicionin</label><input id="positionSearch" type="search" placeholder="Shkruaj shkronjën e parë ose emrin..." oninput="filterPositions(this.value)" autocomplete="off"></div><div class="tablewrap position-catalog-wrap">'+positionTable()+'</div></div>';
  // Historical LOT 4 price catalog is no longer shown here; the active contract is the sole price source.
 }else if(page==="workers"){
  if(!admin()){v.innerHTML=msg("Nuk keni leje për këtë faqe.","error");return}
  v.innerHTML=shell("Punëtorët","Menaxhimi administrativ i llogarive të punëtorëve.",'<div class="row"><button type="button" id="workerRefreshBtn">↻ Rifresko listën</button><button type="button" class="primary" id="workerRegisterBtn">+ Regjistro punëtor</button></div>')+
   '<div id="workerform"></div><div class="card worker-card">'+workerTable()+'</div>';
  $("workerRegisterBtn").addEventListener("click",()=>formWorker());
  $("workerRefreshBtn").addEventListener("click",async()=>{await refresh();go("workers")});
 }else if(page==="terms"){
  if(!admin()){go("dashboard");return}
  v.innerHTML=shell("Pranimi i kushteve","Evidenca administrative e pranimit të kushteve të punës nga punëtorët.",'<div class="row"><button type="button" id="workTermsEvidenceRefresh">↻ Rifresko evidencën</button><button type="button" class="primary" id="workTermsEvidencePrint">Printo / Ruaj PDF A4</button></div>')+
   '<section class="card worker-terms-evidence-card"><p class="small muted">Vetëm administratori ka qasje. Mungesa e regjistrimit shënohet si pa dëshmi dhe nuk llogaritet si pranim.</p><div id="workTermsEvidence"><p class="muted">Duke ngarkuar evidencën...</p></div></section>';
  $("workTermsEvidenceRefresh").addEventListener("click",renderWorkTermsEvidence);
  $("workTermsEvidencePrint").addEventListener("click",printWorkTermsEvidence);
  await renderWorkTermsEvidence();
 }else if(page==="reports"){
  v.innerHTML=shell("Raportet e punës",admin()?"Historiku i raporteve sipas datës, punëtorit ose projektit. Çmimet e reja llogariten nga kontrata bazë. Vetëm për administratorin.":"",admin()?'<div class="row"><button class="primary" onclick="formReport()">+ Raport i ri</button><button class="danger" onclick="resetWorkReports()">Reset punimet</button></div>':"")+
   '<div id="reportform"></div>'+(admin()?reportArchiveHtml():"");
  if(admin()){renderReportArchive();loadMonthlyReportArchives()}else formReport();
 }else if(page==="buildingbook"){
  if(!admin()){go("dashboard");return}
  await renderBuildingBook();
 }else if(page==="finances"){
  if(!admin()){go("dashboard");return}
  await renderFinanceManagement()
 }else if(page==="adminconfig"){
  if(!admin()){go("dashboard");return}
  if(typeof window.renderEvoAdminConfig!=="function")throw new Error("Moduli i konfigurimit EVO nuk u ngarkua.");
  await window.renderEvoAdminConfig(v);
 }
}


let gponExpansionRecords=[];
async function renderProjectDailyReports(projectId,root){
 const reportSource=admin()?"evo_admin_work_reports":"work_reports";
 const reportFields=admin()?"id,worker_id,project_id,project_subproject_id,report_date,description,status,review_note,created_at":"id,worker_id,project_id,project_subproject_id,report_date,description,status,created_at";
 const {data:reports,error}=await db.from(reportSource).select(reportFields).eq("project_id",projectId).is("source_intervention_task_id",null).order("report_date",{ascending:false}).order("created_at",{ascending:false});
 if(error)throw error;
 const list=reports||[],ids=list.map(x=>x.id);
  const {data:subprojects,error:subprojectError}=await db.from("evo_project_subprojects").select("id,name").eq("project_id",projectId);
  if(subprojectError)throw subprojectError;
  const subprojectById=new Map((subprojects||[]).map(x=>[x.id,x.name]));
 let items=[],positions=[];
 if(ids.length){
  const [ir,pr]=await Promise.all([
   (admin()?db.from("evo_admin_work_report_items").select("report_id,position_id,quantity,unit,description,unit_price"):db.from("work_report_items").select("report_id,position_id,quantity,unit,description")).in("report_id",ids),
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
 const statusLabel={pending:"Në pritje",submitted:"Në pritje",approved:"Aprovuar",rejected:"Refuzuar",returned:"Kthyer për korrigjim"};
 const cards=list.map(report=>{
  const worker=cache.profiles.find(p=>p.id===report.worker_id);
  const detail=items.filter(x=>x.report_id===report.id).map(x=>{
   const p=pm.get(x.position_id);
   return '<li>'+esc(p?.name||"Pozicion")+' — '+Number(x.quantity||0).toLocaleString("sq-AL",{maximumFractionDigits:3})+' '+esc(x.unit||p?.unit||"")+(x.description?' · '+esc(x.description):"")+'</li>';
  }).join("");
  return '<article class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between"><b>'+esc(report.report_date)+'</b><span class="pill">'+esc(statusLabel[report.status]||report.status||"Pa status")+'</span></div><div class="small muted">'+esc(worker?.full_name||worker?.email||"Punëtor")+(report.project_subproject_id?' · Nënprojekti: '+esc(subprojectById.get(report.project_subproject_id)||"—"):"")+'</div>'+(report.description?'<p>'+esc(report.description)+'</p>':"")+(detail?'<ul>'+detail+'</ul>':'<p class="small muted">Pa pozicione të regjistruara.</p>')+(report.review_note?'<p class="small muted">Shënim i administratorit: '+esc(report.review_note)+'</p>':"")+'</article>';
 }).join("");
 root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Raportet ditore nga terreni</b><span class="small muted"> · '+list.length+'</span></summary><div class="evo-compact-content">'+(cards||'<p class="muted">Nuk ka ende raporte ditore për këtë projekt.</p>')+'</div></details></section>');
 if(admin())root.insertAdjacentHTML("beforeend",'<section class="card"><h3>Vlera e projektit – raportet e aprovuara</h3><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px"><div class="card" style="margin:0"><div class="small muted">Vlera e aprovuar</div><h2>'+euro(approvedValue)+'</h2></div><div class="card" style="margin:0"><div class="small muted">Raporte të aprovuara</div><h2>'+approvedReports.length+'</h2></div><div class="card" style="margin:0"><div class="small muted">Rreshta pa çmim</div><h2>'+unpricedItems.length+'</h2></div></div><p class="small muted">Llogaritja përfshin vetëm raportet e aprovuara dhe çmimin e ruajtur në momentin e dërgimit. Rreshtat pa çmim nuk përfshihen në vlerë dhe shfaqen veçmas për korrigjim.</p></section>');
}
async function renderProjectInterventions(projectId,root){
 try{
  const taskResult=await priorityApi({action:"list"});
  const reportSource=admin()?"evo_admin_work_reports":"work_reports";
  const reportFields=admin()?"id,worker_id,project_id,project_subproject_id,source_intervention_task_id,status,report_date,description,calculated_total,review_note":"id,worker_id,project_id,project_subproject_id,source_intervention_task_id,status,report_date,description";
  const {data:reportRows,error:reportError}=await db.from(reportSource).select(reportFields).eq("project_id",projectId).not("source_intervention_task_id","is",null);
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
  const workers=taskResult.workers||[],updates=taskResult.updates||[];
  const taskStatus=task=>{if(!task.is_active)return "completed";const update=updates.find(x=>x.task_id===task.id&&x.worker_id===task.claimed_by);return update?.status==="in_progress"?"in_progress":"pending"};
  const pendingTasks=tasks.filter(x=>taskStatus(x)==="pending"),inProgressTasks=tasks.filter(x=>taskStatus(x)==="in_progress"),closedTasks=tasks.filter(x=>taskStatus(x)==="completed");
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
  root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Intervenimet</b><span class="small muted"> · Në pritje: '+pendingTasks.length+' · Në proces: '+inProgressTasks.length+' · Përfunduara: '+closedTasks.length+'</span></summary><div class="evo-compact-content">'+(tasks.length?cards:'<p class="muted">Nuk ka intervenime të regjistruara për këtë projekt.</p>')+(missingArchive.length?'<p class="small muted">'+missingArchive.length+' intervenim(e) të mbyllura presin raportin e arkivit.</p>':"")+'</div></details></section><section class="card"><details class="evo-compact-section"><summary><b>Arkivi i intervenimeve të përfunduara</b><span class="small muted"> · '+archivedTasks.length+(admin()?' · '+archiveTotal.toLocaleString("sq-AL",{style:"currency",currency:"EUR"}):"")+'</span></summary><div class="evo-compact-content">'+archiveHead+archiveTable+'</div></details></section>');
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

function kolaudNormalize(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");}

async function openProjectWork(projectId){
 const root=$("projectWorkPanel"),project=(cache.projects||[]).find(p=>String(p.id)===String(projectId));
 if(!root){alert("Paneli i projektit nuk është inicializuar. Hape përsëri faqen e projekteve.");return}
 if(!project){alert("Projekti nuk gjendet në listën e ngarkuar. Rifresko listën e projekteve.");return}
 root.innerHTML='<div class="card"><p class="muted">Duke ngarkuar pozicionet…</p></div>';
 root.scrollIntoView({behavior:"smooth",block:"start"});
 try{
  const {data:projectSubprojects,error:projectSubprojectsError}=await db.from("evo_project_subprojects").select("id,name,location_aliases").eq("project_id",projectId).eq("is_active",true).order("name");
  if(projectSubprojectsError)throw projectSubprojectsError;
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
  if(admin()&&hasOfficialWorkbook){
   root.innerHTML='<div class="card"><h3>'+esc(project.name)+' · Kolaudimi sipas Excel-it zyrtar</h3><p class="small muted">Burimi: '+esc(project.name==='Hani i Elezit'?'Kolaudimi UB 24-Paldenic, Seqisht dhe Goranc.xlsx':'Dokumenti origjinal i importuar')+' · Pozicionet, renditja, njësitë, sasitë dhe çmimet merren nga importi origjinal.</p></div>'+sourceTable("MATERIALI",officialMaterials)+sourceTable("PUNËT NDËRTIMORE DHE PROFESIONALE",officialWorks)+'<div class="card"><h3>Përmbledhja zyrtare</h3><div class="tablewrap"><table><thead><tr><th>Rubrika</th><th>Totali i vlerësuar me TVSh</th><th>Totali i realizuar me TVSh</th></tr></thead><tbody><tr><td>Materiali</td><td>'+money(sourceEstimatedTotal(officialMaterials))+' €</td><td>'+money(sourceTotal(officialMaterials))+' €</td></tr><tr><td>Punët ndërtimore dhe profesionale</td><td>'+money(sourceEstimatedTotal(officialWorks))+' €</td><td>'+money(sourceTotal(officialWorks))+' €</td></tr></tbody><tfoot><tr><th>Totali i projektit</th><th>'+money(sourceEstimatedTotal(officialMaterials)+sourceEstimatedTotal(officialWorks))+' €</th><th>'+money(sourceTotal(officialMaterials)+sourceTotal(officialWorks))+' €</th></tr></tfoot></table></div></div>'+(unlinkedPositions.length?'<div class="card"><h3>Pozicionet operative të projektit</h3><p class="small muted">Këto janë pozicione pune të projektit, jo rreshta të Excel-it zyrtar. Ruhen veçmas dhe nuk përzihen me materialet ose punët kontraktuale.</p><div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Sasia e planifikuar</th></tr></thead><tbody>'+unlinkedPositions.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(categoryLabel(p.category))+'</td><td>'+esc(unitLabel(p.unit))+'</td><td>'+fmt(p.planned_quantity)+'</td></tr>').join("")+'</tbody></table></div></div>':"");
  }else if(admin()){
   root.innerHTML='<div class="card"><h3>'+esc(project.name)+' · Pozicionet</h3>'+(admin()&&missingProjectPrices.length?'<div class="notice error">Kujdes: '+missingProjectPrices.length+' pozicione kontraktuale/materiale kanë çmim të munguar. Këto kontrollohen veçmas para llogaritjes financiare.</div>':"")+(admin()&&unlinkedPositions.length?'<div class="notice">Pozicionet operative pa lidhje kontraktuale ruhen si evidencë pune. Nuk marrin çmim automatik dhe nuk bllokojnë kolaudimin nëse nuk kanë realizim të faturueshëm.</div>':"")+'<div class="tablewrap"><table><thead><tr><th>Nr.</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Sasia</th>'+(admin()?"<th>Çmimi</th><th>Veprime</th>":"")+'</tr></thead><tbody>'+displayPositions.map((p,i)=>p.__section?'<tr><th colspan="'+(admin()?7:5)+'">'+esc(p.__section)+'</th></tr>':'<tr><td>'+String(++positionRowNumber)+'</td><td>'+esc(p.name)+'</td><td>'+esc(categoryLabel(p.category))+'</td><td>'+esc(unitLabel(p.unit))+'</td><td>'+fmt(p.planned_quantity)+'</td>'+(admin()?'<td>'+(pm.has(p.id)?fmt(pm.get(p.id).unit_price)+' €':'Jashtë kontratës së projektit')+'</td><td><button onclick="editProjectPosition(\''+p.id+'\')">Ndrysho</button> <button class="danger" onclick="deactivateProjectPosition(\''+p.id+'\')">Hiq</button></td>':"")+'</tr>').join("")+'</tbody></table></div></div>';
  }else{
   root.innerHTML='<div class="card"><h3>'+esc(project.name)+'</h3><p class="small muted">Projekti është aktiv. Për raportim përdor rubrikën “Raporti im”.</p></div>';
  }
  if(admin()&&!hasOfficialWorkbook)root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Shto pozicion</h3><p class="small muted">Çmimi nuk caktohet manualisht. Për llogaritje përdoret vetëm pozicioni i lidhur me kontratën bazë.</p><form id="projectPosForm" class="formgrid"><div class="field full"><label>Pozicioni nga kontrata bazë *</label><select name="contract_item_id" required><option value="">Zgjedh pozicionin zyrtar të kontratës</option>'+contractItems.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.item_code)+' · '+esc(x.description)+' · '+esc(x.unit)+' · '+fmt(x.unit_price)+' €</option>').join("")+'</select><small class="muted">Çmimi merret automatikisht nga kontrata aktive e projektit.</small></div><div class="field"><label>Kodi në projekt</label><input name="code"></div><div class="field"><label>Emërtimi në projekt *</label><input name="name" required></div><div class="field"><label>Kategoria</label><input name="category" value="Punët ndërtimore dhe profesionale"></div><div class="field"><label>Njësia</label><input value="Merret automatikisht nga kontrata" disabled></div><div class="field"><label>Sasia e planifikuar</label><input name="qty" type="number" min="0" step=".001"></div><button class="primary">Ruaj pozicionin me çmimin e kontratës</button></form></div></div>');
  if(admin()&&!hasOfficialWorkbook)root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Shto material në projekt</h3><p class="small muted">Materialet ruhen veçmas nga punët kontraktuale. Pozicionet e katalogut nuk krijojnë pozicione të reja të kontratës.</p><form id="projectMaterialForm" class="formgrid"><div class="field full"><label>Materiali nga katalogu *</label><select name="source_catalog_id" required><option value="">Zgjidh materialin</option>'+materialCatalog.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.code)+' · '+esc(x.name)+' · '+esc(x.unit)+' · '+(x.price_with_vat==null?"Pa çmim":fmt(x.price_with_vat)+" €")+'</option>').join("")+'</select></div><div class="field"><label>Sasia e planifikuar</label><input name="qty" type="number" min="0" step=".001"></div><button class="primary" type="submit">Shto materialin</button></form></div>');
  if(admin()&&!hasOfficialWorkbook&&unlinkedPositions.length){const linkOptions='<option value="">Zgjidh lidhjen zyrtare…</option>'+contractItems.map(x=>'<option value="work:'+esc(x.id)+'">Punë · '+esc(x.item_code)+' · '+esc(x.description)+' · '+esc(x.unit)+'</option>').join("")+materialCatalog.map(x=>'<option value="material:'+esc(x.id)+'">Material · '+esc(x.code)+' · '+esc(x.name)+' · '+esc(x.unit)+'</option>').join("");root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Lidhje opsionale me kontratën</h3><p class="small muted">Vetëm nëse njëri prej këtyre pozicioneve është punë e faturueshme sipas kontratës, lidhe me pozicionin zyrtar. Përndryshe mbetet evidencë operative dhe nuk i caktohet çmim me hamendje.</p>'+unlinkedPositions.map(p=>'<div class="row" data-project-position-link-row="'+esc(p.id)+'" style="align-items:end;gap:8px;margin:10px 0"><div style="flex:1;min-width:0"><b>'+esc(p.name)+'</b><div class="small muted">'+esc(p.category||"Pa kategori")+' · '+esc(p.unit||"")+' · Sasia '+fmt(p.planned_quantity)+'</div><select data-project-position-link style="width:100%;margin-top:6px">'+linkOptions+'</select></div><button type="button" data-project-position-link-save>Ruaj lidhjen</button></div>').join("")+'</div>');}
  const total=es.reduce((n,e)=>{const p=ps.find(x=>x.id===e.project_position_id);return n+(isBillableProjectPosition(p)&&pm.has(e.project_position_id)?Number(e.quantity)*Number(pm.get(e.project_position_id).unit_price):0)},0),unpricedEntries=es.filter(e=>{const p=ps.find(x=>x.id===e.project_position_id);return isBillableProjectPosition(p)&&!pm.has(e.project_position_id)}).length,operationalEntries=es.filter(e=>{const p=ps.find(x=>x.id===e.project_position_id);return p&&!isBillableProjectPosition(p)}).length;
  if(admin())root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Realizimet e regjistruara</h3>'+(admin()?'<b>Vlera e llogaritur e punëve kontraktuale/materialeve: '+total.toFixed(2)+' €</b><div class="small muted">Realizime kontraktuale/materiale pa tarifë të miratuar: '+unpricedEntries+' · Evidenca operative pa faturim automatik: '+operationalEntries+'</div>':"")+'<div class="tablewrap"><table><thead><tr><th>Data</th><th>Pozicioni</th><th>Sasia</th><th>Lokacioni</th><th>Punëtori</th><th>Shënim</th>'+(admin()?"<th>Çmimi</th><th>Vlera</th>":"")+'</tr></thead><tbody>'+es.map(e=>{const p=ps.find(x=>x.id===e.project_position_id),w=cache.profiles.find(x=>x.id===e.worker_id),price=pm.get(e.project_position_id),isOperational=p&&!isBillableProjectPosition(p),savedPrice=price?.unit_price,savedTotal=price?Number(e.quantity)*Number(price.unit_price):null;return '<tr><td>'+esc(e.work_date)+'</td><td>'+esc(p?.name||"—")+'</td><td>'+fmt(e.quantity)+' '+esc(p?.unit||"")+'</td><td>'+esc(e.location||"—")+'</td><td>'+esc(w?.full_name||w?.email||"Punëtor")+'</td><td>'+esc(e.note||"—")+'</td>'+(admin()?'<td>'+(isOperational?"Operative":(savedPrice!==null&&savedPrice!==undefined?fmt(savedPrice)+" €":"Pa çmim"))+'</td><td>'+(isOperational?"—":(savedTotal!==null&&savedTotal!==undefined?Number(savedTotal).toFixed(2)+" €":"Pa çmim"))+'</td>':"")+'</tr>'}).join("")+'</tbody></table></div></div>');
  if(admin()){
   await renderProjectDailyReports(projectId,root);
   await renderProjectInterventions(projectId,root);
   await renderProjectTextReports(projectId,root);
  }
  // Unifikuar: ngarko edhe burimet e tjera që lidhen me projektin, jo vetëm raportet e zakonshme.
  const [gponRes,gponReportRes,batchRes,materialRes,billingRes]=await Promise.all([
   admin()?db.from("evo_gpon_expansion_records").select("*").eq("project_id",projectId).order("work_date",{ascending:false}).limit(1000):Promise.resolve({data:[],error:null}),
   admin()?db.from("evo_gpon_reports").select("id,report_date,location,submitter_name,description,status,submitted_at,review_note").eq("project_id",projectId).order("report_date",{ascending:false}).limit(500):Promise.resolve({data:[],error:null}),
   admin()?db.from("evo_installation_batches").select("id,title,source,received_on,is_published,created_at").eq("project_id",projectId).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null}),
   admin()?db.from("evo_material_movements").select("id,material_id,movement_type,quantity,unit,unit_price,worker_id,note,created_at").eq("project_id",projectId).order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null}),
   admin()?db.from("evo_billing_entries").select("id,item_code,description_snapshot,quantity,unit_snapshot,unit_price_snapshot,total_amount,billing_status,posted_at").eq("project_id",projectId).order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null})
  ]);
  for(const result of [gponRes,gponReportRes,batchRes,materialRes,billingRes])if(result.error)throw result.error;
  const gponRows=gponRes.data||[],gponReports=gponReportRes.data||[],batches=batchRes.data||[],materialRows=materialRes.data||[],billingRows=billingRes.data||[];
  const fmtProject=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  if(gponReports.length){
   const reportIds=gponReports.map(x=>x.id);
   const reportItemQuery=admin()?db.from("evo_admin_gpon_report_items").select("report_id,position_code,position_name,category,unit,quantity,approved_quantity,approved_unit_price,note").in("report_id",reportIds):db.from("evo_worker_gpon_report_items").select("report_id,position_code,position_name,category,unit,quantity,approved_quantity,note").in("report_id",reportIds);const {data:reportItems,error:itemError}=await reportItemQuery;
   if(itemError)throw itemError;
   const itemRows=reportItems||[],reportStatus={submitted:"Në pritje",approved:"Aprovuar",returned:"Kthyer për korrigjim"};
   root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Raportet GPON</b></summary><div class="evo-compact-content"><h3>Raportet GPON të dërguara</h3><p class="small muted">'+gponReports.length+' raporte nga punëtorët.</p>'+gponReports.map(r=>{const rows=itemRows.filter(x=>x.report_id===r.id);return '<article class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between"><b>'+esc(r.report_date||"—")+' · '+esc(r.location||"Pa lokacion")+'</b><span class="pill">'+esc(reportStatus[r.status]||r.status||"—")+'</span></div><div class="small muted">'+esc(r.submitter_name||"Punëtor")+'</div>'+(r.description?'<p>'+esc(r.description)+'</p>':"")+(rows.length?'<div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Kategoria</th><th>Sasia e raportuar</th><th>Sasia e aprovuar</th>'+(admin()?'<th>Çmimi i aprovuar</th><th>Vlera</th>':'')+'</tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.position_code||"")+' '+esc(x.position_name||"—")+'</td><td>'+esc(x.category||"—")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+fmtProject(x.approved_quantity)+' '+esc(x.unit||"")+'</td>'+(admin()?'<td>'+(x.approved_unit_price==null?"Pa çmim":fmtProject(x.approved_unit_price)+" €")+'</td><td>'+(x.approved_unit_price==null||x.approved_quantity==null?"—":fmtProject(Number(x.approved_quantity)*Number(x.approved_unit_price))+" €")+'</td>':'')+'</tr>').join("")+'</tbody></table></div>':'<p class="small muted">Raporti nuk ka pozicione të ndara.</p>')+(r.review_note?'<p class="small muted">Shënim: '+esc(r.review_note)+'</p>':"")+'</article>'}).join("")+'</div></details></section>');
  }
  if(gponRows.length){
   const cats={cable:"Kabllo",joint:"Xhunta",splice:"Splaisime",fdb:"FDB",ftb:"FDB",splitter:"Splitter",infrastructure:"Infrastrukturë",equipment:"Pajisje"};
   const sts={completed:"E kryer",pending:"Në pritje",verify:"Për verifikim"};
   root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Evidenca GPON</b></summary><div class="evo-compact-content"><h3>Evidenca e punimeve GPON</h3><p class="small muted">'+gponRows.length+' evidenca nga regjistri GPON i këtij projekti.</p><div class="tablewrap"><table><thead><tr><th>Data</th><th>Kategoria</th><th>Punimi</th><th>Sasia</th><th>Lokacioni</th><th>Statusi</th></tr></thead><tbody>'+gponRows.map(x=>'<tr><td>'+esc(x.work_date||"—")+'</td><td>'+esc(cats[x.category]||x.category||"—")+'</td><td>'+esc(x.item_name||"—")+(x.cable_type?'<div class="small muted">'+esc(x.cable_type)+'</div>':"")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+esc(x.location||"—")+'</td><td>'+esc(sts[x.status]||x.status||"—")+'</td></tr>').join("")+'</tbody></table></div></div></details></section>');
  }
  if(batches.length){
   const batchIds=batches.map(x=>x.id);
   const {data:installRows,error:installError}=await db.from("evo_installations").select("id,batch_id,external_order_no,customer_name,address,area,status,claimed_by,completed_at").in("batch_id",batchIds).order("created_at",{ascending:false}).limit(1000);
   if(installError)throw installError;
   const status={completed:"E kryer",done:"E kryer",pending:"Në pritje",in_progress:"Në proces",open:"E hapur",cancelled:"Anuluar"};
   root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Lotet dhe instalimet</b></summary><div class="evo-compact-content"><h3>Lotet dhe instalimet e lidhura me projektin</h3><p class="small muted">'+batches.length+' lote · '+(installRows||[]).length+' instalime.</p><div class="tablewrap"><table><thead><tr><th>Loti</th><th>Data</th><th>Burimi</th><th>Klienti</th><th>Adresa</th><th>Statusi</th></tr></thead><tbody>'+(installRows||[]).map(x=>{const b=batches.find(y=>y.id===x.batch_id);return '<tr><td>'+esc(b?.title||"—")+'</td><td>'+esc(b?.received_on||"—")+'</td><td>'+esc(b?.source||"—")+'</td><td>'+esc(x.customer_name||"—")+'</td><td>'+esc(x.address||x.area||"—")+'</td><td>'+esc(status[x.status]||x.status||"—")+'</td></tr>'}).join("")+'</tbody></table></div></div></details></section>');
  }
  if(materialRows.length){
   const materialIds=[...new Set(materialRows.map(x=>x.material_id).filter(Boolean))];
   const {data:materialCatalog,error:mcError}=await db.from("evo_materials").select("id,name").in("id",materialIds);
   if(mcError)throw mcError;
   const materialNames=new Map((materialCatalog||[]).map(x=>[x.id,x.name]));
   root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Lëvizjet e materialeve</b></summary><div class="evo-compact-content"><h3>Lëvizjet e materialeve në projekt</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Materiali</th><th>Lëvizja</th><th>Sasia</th><th>Çmimi</th><th>Punëtori</th><th>Shënim</th></tr></thead><tbody>'+materialRows.map(x=>'<tr><td>'+esc(x.created_at?new Date(x.created_at).toLocaleDateString("sq-AL"):"—")+'</td><td>'+esc(materialNames.get(x.material_id)||"—")+'</td><td>'+esc(x.movement_type==="in"?"Hyrje":x.movement_type==="return"?"Kthim":"Dalje")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit||"")+'</td><td>'+ (admin()?fmtProject(x.unit_price)+' €':"—")+'</td><td>'+esc(workerName(x.worker_id))+'</td><td>'+esc(x.note||"—")+'</td></tr>').join("")+'</tbody></table></div></div></details></section>');
  }
  if(admin()&&billingRows.length){
   const posted=billingRows.filter(x=>x.billing_status==="posted"),sum=posted.reduce((n,x)=>n+Number(x.total_amount||0),0);
   root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Faturimi i kontratës</b></summary><div class="evo-compact-content"><h3>Faturimi i kontratës</h3><b>Vlera aktive: '+sum.toLocaleString("sq-AL",{style:"currency",currency:"EUR"})+'</b><div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Përshkrimi</th><th>Sasia</th><th>Çmimi</th><th>Vlera</th><th>Statusi</th></tr></thead><tbody>'+billingRows.map(x=>'<tr><td>'+esc(x.item_code||"—")+'</td><td>'+esc(x.description_snapshot||"—")+'</td><td>'+fmtProject(x.quantity)+' '+esc(x.unit_snapshot||"")+'</td><td>'+fmtProject(x.unit_price_snapshot)+' €</td><td>'+fmtProject(x.total_amount)+' €</td><td>'+esc(x.billing_status||"—")+'</td></tr>').join("")+'</tbody></table></div></div></details></section>');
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
 root.insertAdjacentHTML("beforeend",'<section class="card"><details class="evo-compact-section"><summary><b>Raportet e punëtorëve</b><span class="small muted"> · '+reports.length+'</span></summary><div class="evo-compact-content"><p class="small muted">Raportet dhe klasifikimi i tyre nga EVO.</p>'+(html||'<p class="muted">Nuk ka ende raporte me përshkrim të lirë.</p>')+'</div></details></section>');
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
 workers.map(x=>'<tr><td><b>'+esc(x.full_name||"—")+'</b></td><td>'+pill(x.is_active!==false)+'</td><td><div class="actions"><button onclick="editWorker(\''+x.id+'\')">Ndrysho emrin</button>'+(x.is_active!==false?'<button onclick="openWorkerAbsences(\''+x.id+'\')">Mungesat</button>':'')+'<button onclick="resetWorkerPassword(\''+x.id+'\')">Ndrysho fjalëkalimin</button><button onclick="toggleWorker(\''+x.id+'\','+(x.is_active===false?'true':'false')+')">'+(x.is_active===false?"Rikthe në listë":"Hiq nga lista")+'</button><button class="danger" onclick="deleteWorker(\''+x.id+'\',\''+esc(x.full_name||"Punëtori")+'\')">Çaktivizo llogarinë</button></div></td></tr>').join("")+'</tbody></table></div>';
}
function openWorkerAbsences(workerId){
 if(!admin())return;
 window.__evoAbsenceWorkerId=String(workerId||"");
 window.__evoPayrollMonth=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Belgrade"}).slice(0,7);
 financeSection="payroll";
 go("finances");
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
 return '<section class="card report-archive-card"><div class="report-archive-title"><div><h3>Historiku i raporteve</h3><p class="muted small">Raportet ruhen sipas datës dhe punëtorit për evidencë. Nuk përdoren si burim çmimesh për punët e reja.</p></div><span class="pill green">'+cache.reports.length+' raporte</span></div><div class="report-archive-filters"><div class="field"><label for="reportArchiveFrom">Nga data</label><input id="reportArchiveFrom" type="date" value="'+esc(reportArchiveFrom)+'" onchange="reportArchiveFrom=this.value;renderReportArchive()"></div><div class="field"><label for="reportArchiveTo">Deri më</label><input id="reportArchiveTo" type="date" value="'+esc(reportArchiveTo)+'" onchange="reportArchiveTo=this.value;renderReportArchive()"></div><div class="field"><label for="reportArchiveWorker">Punëtori</label><select id="reportArchiveWorker" onchange="reportArchiveWorker=this.value;renderReportArchive()"><option value="">Të gjithë punëtorët</option>'+workers.map(w=>'<option value="'+esc(w.id)+'" '+(reportArchiveWorker===w.id?'selected':'')+'>'+esc(w.full_name||w.email||"Punëtor")+'</option>').join("")+'</select></div><div class="field"><label for="reportArchiveQuery">Kërko projekt / pozicion</label><input id="reportArchiveQuery" type="search" value="'+esc(reportArchiveQuery)+'" placeholder="p.sh. Rahovica, ADSS..." oninput="reportArchiveQuery=this.value;renderReportArchive()"></div></div><div class="report-archive-quick"><button type="button" onclick="setReportArchiveRange(7)">7 ditët e fundit</button><button type="button" onclick="setReportArchiveRange(30)">30 ditët e fundit</button><button type="button" onclick="clearReportArchiveFilters()">Pastro filtrat</button></div><div id="reportArchiveResults" aria-live="polite"></div></section>'+monthlyReportArchivesHtml();
}
function monthlyReportArchivesHtml(){
 return '<section class="card report-archive-card"><div class="report-archive-title"><div><h3>Arkivi mujor i raporteve</h3><p class="muted small">Raportet e mbyllura ruhen këtu. Kjo pamje është vetëm për administratorin.</p></div><button type="button" onclick="loadMonthlyReportArchives()">Rifresko arkivin</button></div><div class="report-archive-filters"><div class="field"><label for="monthlyArchiveSearch">Kërko muajin</label><input id="monthlyArchiveSearch" type="search" maxlength="80" placeholder="p.sh. Dhjetor 2026" onkeydown="if(event.key===\'Enter\')loadMonthlyReportArchives()"></div><div class="field" style="align-self:end"><button type="button" onclick="loadMonthlyReportArchives()">Kërko</button></div></div><div id="monthlyReportArchivesResults" aria-live="polite"><p class="muted small">Duke ngarkuar arkivin…</p></div></section>';
}
async function loadMonthlyReportArchives(){
 if(!admin()){alert("Arkivi mujor lejohet vetëm për administratorin.");return}
 const root=document.getElementById("monthlyReportArchivesResults");if(!root)return;
 const search=String(document.getElementById("monthlyArchiveSearch")?.value||"").trim();
 root.innerHTML='<p class="muted small">Duke ngarkuar arkivin…</p>';
 try{
  if(!session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
  const response=await fetch("/api/report-archives?limit=50&search="+encodeURIComponent(search),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
  const result=await response.json();
  if(!response.ok||!result?.ok)throw new Error(result?.error||"Arkivi nuk u ngarkua.");
  const archives=Array.isArray(result.archives)?result.archives:[];
  if(!archives.length){root.innerHTML='<p class="muted">Nuk ka arkiva mujore të regjistruara'+(search?' për “'+esc(search)+'”':"")+'.</p>';return}
  root.innerHTML='<div class="report-archive-result-head"><b>'+archives.length+' arkiv(e) mujore</b><span class="small muted">Më të rejat në fillim</span></div><div class="report-list"><table class="report-table"><thead><tr><th>Periudha</th><th>Arkivuar më</th><th>Raporte</th><th>Pozicione</th><th>Detajet</th></tr></thead><tbody>'+archives.map((archive,index)=>{
   const rows=Array.isArray(archive.archive_data)?archive.archive_data:[];
   const details=rows.map(entry=>{
    const report=entry?.report||{},items=Array.isArray(entry?.items)?entry.items:[];
    const worker=cache.profiles.find(p=>p.id===report.worker_id);
    const project=cache.projects.find(p=>p.id===report.project_id);
    const positions=items.map(item=>{
     const position=reportPosition(item.position_id);
     const name=position?.name||item.description||"Pozicion";
     return esc(name)+": "+esc(item.quantity??"")+" "+esc(item.unit||position?.unit||"");
    }).join("; ");
    const intelligence=Array.isArray(entry?.intelligence_items)?entry.intelligence_items:[];
    const intelligenceText=intelligence.map(item=>{
     const label=item.item_name||item.source_text||"Rresht raporti";
     return esc(label)+(item.quantity!=null?" — "+esc(item.quantity)+" "+esc(item.unit||""):"");
    }).join("; ");
    const details=[positions,intelligenceText].filter(Boolean).join("; ");
    return '<tr><td>'+esc(report.report_date||"—")+'</td><td>'+esc(worker?.full_name||worker?.email||"—")+'</td><td>'+esc(project?.name||"—")+'</td><td>'+esc(report.description||"—")+(details?'<div class="small muted">'+details+'</div>':"")+'</td></tr>';
   }).join("");
   const archivedAt=archive.archived_at?new Date(archive.archived_at).toLocaleString("sq-AL",{timeZone:"Europe/Belgrade"}):"—";
   return '<tr><td>'+esc(archive.period_label||"—")+'</td><td>'+esc(archivedAt)+'</td><td>'+Number(archive.report_count||0)+'</td><td>'+Number(archive.item_count||0)+'</td><td><details><summary>Shiko ('+rows.length+')</summary><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Data</th><th>Punëtori</th><th>Projekti</th><th>Përshkrimi / pozicionet</th></tr></thead><tbody>'+(details||'<tr><td colspan="4" class="muted">Arkivi nuk përmban rreshta raportesh.</td></tr>')+'</tbody></table></div></details></td></tr>';
  }).join("")+'</tbody></table></div>';
 }catch(error){
  root.innerHTML='<p class="small" style="color:var(--danger,#b91c1c)">'+esc(error?.message||"Gabim gjatë ngarkimit të arkivit.")+'</p>';
 }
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
  const projectSubprojects=cache.subprojects.filter(sub=>sub.project_id===r.project_id&&sub.is_active!==false);
  const assignmentMissing=!r.project_id||(projectSubprojects.length>0&&!r.project_subproject_id);
  const projectCell=admin()&&r.status==="pending"
   ? '<div>'+esc(project?.name||"Pa projekt")+'</div><div class="report-assignment" style="display:grid;gap:6px;min-width:190px"><select id="reportProject_'+esc(r.id)+'" aria-label="Projekti i raportit"><option value="">Zgjidh projektin…</option>'+cache.projects.filter(p=>p.status==="active").map(p=>'<option value="'+esc(p.id)+'" '+(r.project_id===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join("")+'</select><select id="reportSubproject_'+esc(r.id)+'" aria-label="Lokacioni i raportit"><option value="">'+(projectSubprojects.length?"Zgjidh lokacionin…":"Pa nënprojekt")+'</option>'+cache.subprojects.filter(sub=>sub.is_active!==false).map(sub=>'<option value="'+esc(sub.id)+'" '+(r.project_subproject_id===sub.id?'selected':'')+'>'+esc((cache.projects.find(p=>p.id===sub.project_id)?.name||"Projekt")+" · "+sub.name)+'</option>').join("")+'</select><button type="button" onclick="assignWorkReportProject(\''+esc(r.id)+'\')">Ruaj projektin / lokacionin</button></div>'
   : esc(project?.name||"Në verifikim");
  const reviewActions=admin()&&r.status==="pending"&&!assignmentMissing&&!unresolved.length?'<button onclick="reviewReport(\''+r.id+'\',\'approved\')">Mirato</button><button class="danger" onclick="reviewReport(\''+r.id+'\',\'rejected\')">Refuzo</button>':"";
  return '<tr class="report-row"><td data-label="Data">'+esc(r.report_date||"—")+'</td><td data-label="Punëtori">'+esc(worker?.full_name||worker?.email||"—")+'</td><td data-label="Projekti">'+projectCell+'</td><td data-label="Përshkrimi / pozicionet" class="report-detail">'+(detail?'<div>'+esc(detail)+'</div>':"")+rawDescription+intelligenceHtml+total+reviewNote+unresolvedNote+legacyAudit+'</td><td data-label="Statusi">'+pill(r.status||"pending")+'</td><td data-label="Veprime"><div class="actions">'+reviewActions+'</div></td></tr>';
 }).join("")+'</tbody></table></div>';
}

async function assignWorkReportProject(reportId){
 if(!admin()){alert("Vetëm administratori mund ta caktojë projektin.");return}
 const projectId=document.getElementById("reportProject_"+reportId)?.value||"";
 const subprojectId=document.getElementById("reportSubproject_"+reportId)?.value||"";
 if(!projectId){alert("Zgjidh projektin për raportin.");return}
 const activeSubprojects=cache.subprojects.filter(x=>x.project_id===projectId&&x.is_active!==false);
 if(activeSubprojects.length&&!subprojectId){alert("Ky projekt ka lokacione. Zgjidh edhe lokacionin.");return}
 if(subprojectId&&!activeSubprojects.some(x=>x.id===subprojectId)){alert("Lokacioni i zgjedhur nuk i përket projektit.");return}
 if(!confirm("Cakto këtë projekt dhe lokacion për raportin e punëtorit?"))return;
 await adminAction({action:"assign_work_report_project",report_id:reportId,project_id:projectId,project_subproject_id:subprojectId||null});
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
 if(!form)return;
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
 if(!confirm("A dëshiron ta mbyllësh projektin “"+project.name+"”? Raportet, pozicionet dhe historiku ruhen; ky veprim nuk fshin të dhëna."))return;
 const {data,error}=await db.from("projects").update({status:"completed"}).eq("id",id).select("id").maybeSingle();
 if(error||!data){alert("Projekti nuk u mbyll: "+(error?.message||"Mbyllja nuk u konfirmua nga databaza."));return}
 await refresh();go("projects");alert("Projekti u mbyll. Të gjitha raportet dhe historiku u ruajtën.");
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
 const confirmed=await new Promise(resolve=>{
  const overlay=document.createElement("div");
  overlay.setAttribute("role","presentation");
  overlay.style.cssText="position:fixed;inset:0;z-index:10050;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(5px)";
  const dialog=document.createElement("section");
  dialog.setAttribute("role","alertdialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-labelledby","evoProjectDeleteTitle");dialog.setAttribute("aria-describedby","evoProjectDeleteText");
  dialog.style.cssText="width:min(420px,100%);padding:24px;border:1px solid #e21c2b;border-radius:18px;background:#111116;box-shadow:0 20px 70px rgba(0,0,0,.55);color:#fff";
  const title=document.createElement("h3");title.id="evoProjectDeleteTitle";title.textContent="Fshije projektin?";
  title.style.cssText="margin:0 0 12px;color:#ff3548;font-size:20px";
  const message=document.createElement("p");message.id="evoProjectDeleteText";message.textContent="A dëshiron ta fshish projektin '"+(project.name||"")+"'?";message.style.cssText="margin:0 0 22px;line-height:1.5;color:#e6e6e9";
  const actions=document.createElement("div");actions.style.cssText="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap";
  const no=document.createElement("button");no.type="button";no.textContent="Jo, anulo";no.style.cssText="min-width:112px;background:#24242b;border:1px solid #555;color:#fff";
  const yes=document.createElement("button");yes.type="button";yes.textContent="Po, fshije";yes.className="danger";yes.style.cssText="min-width:112px;background:#7d1722;border:1px solid #e21c2b;color:#fff";
  const finish=value=>{overlay.remove();resolve(value)};
  no.addEventListener("click",()=>finish(false));yes.addEventListener("click",()=>finish(true));
  overlay.addEventListener("click",event=>{if(event.target===overlay)finish(false)});
  dialog.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();finish(false)}});
  actions.append(no,yes);dialog.append(title,message,actions);overlay.append(dialog);document.body.append(overlay);no.focus();
 });
 if(!confirmed)return;
 try{
  const {data,error}=await db.rpc("evo_delete_project",{p_project_id:id});
  if(error)throw error;
  if(data===false)throw new Error("Databaza nuk konfirmoi fshirjen e projektit.");
  await refresh();go("projects");
  alert("Projekti dhe të dhënat e tij të lidhura u fshinë.");
 }catch(error){
  alert("Projekti nuk u fshi. Asnjë ndryshim nuk u ruajt. Arsyeja: "+(error?.message||String(error)));
 }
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
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 reportForm.innerHTML='<div class="card"><form id="fr" style="display:grid;gap:12px" novalidate><div class="field full"><label for="workReportDescription">Raporti i punës *</label><textarea id="workReportDescription" name="description" maxlength="5000" minlength="3" rows="6" placeholder="Shkruaj shkurt çfarë pune ke kryer sot..." required></textarea></div><div id="reportFeedback" role="status" aria-live="polite"></div><button class="primary" type="submit" id="submitWorkReport">Dërgo raportin</button></form></div>';
 const reportDraftKey="evo_work_report_draft_v1:"+session.user.id;
 const form=$("fr");
 const feedback=$("reportFeedback");
 const descriptionField=form.elements.namedItem("description");
 const showFeedback=(message,isError)=>{feedback.innerHTML='<div class="notice '+(isError?"error":"success")+'" style="margin:0">'+esc(message)+'</div>';};
 const saveReportDraft=()=>{try{localStorage.setItem(reportDraftKey,JSON.stringify({description:descriptionField.value||"",saved_at:new Date().toISOString()}))}catch(error){console.warn("[EVO report draft]",error)}};
 try{
  const saved=JSON.parse(localStorage.getItem(reportDraftKey)||"null");
  if(saved&&typeof saved.description==="string"){
   descriptionField.value=saved.description;
   if(saved.description)showFeedback("Drafti i fundit u rikthye.",false);
  }
 }catch(error){console.warn("[EVO report draft restore]",error)}
 form.addEventListener("input",saveReportDraft);
 form.addEventListener("submit",async event=>{
  event.preventDefault();
  const freeText=String(descriptionField.value||"").trim();
  if(freeText.length<3){showFeedback("Shkruaj raportin e punës para dërgimit.",true);descriptionField.focus();return}
  const {data:authData,error:authError}=await db.auth.getSession();
  if(authError||!authData.session){showFeedback("Sesioni ka skaduar. Hyr përsëri dhe provo ruajtjen.",true);return}
  const submitButton=$("submitWorkReport");
  if(submitButton){submitButton.disabled=true;submitButton.textContent="Duke dërguar..."}
  const payload={client_submission_id:crypto.randomUUID(),project_id:null,project_subproject_id:null,report_date:today,description:freeText,items:[]};
  saveReportDraft();
  try{
   if(!navigator.onLine){
    await enqueueEvoReport(payload);
    showFeedback("Raporti u ruajt në telefon dhe do të dërgohet kur të rikthehet interneti.",false);
    return;
   }
   showFeedback("Raporti po dërgohet...",false);
   const response=await fetch("/api/reports",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+authData.session.access_token},body:JSON.stringify(payload)});
   const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{}}catch(_){}
   if(!response.ok){
    if(response.status>=500){
     await enqueueEvoReport(payload);
     showFeedback("Raporti u ruajt në radhë dhe do të dërgohet përsëri automatikisht.",false);
     return;
    }
    const diagnostic=result.diagnostic_code?" (Kodi: "+result.diagnostic_code+")":"";
    showFeedback((result.error||"Raporti nuk u dërgua. Provo përsëri.")+diagnostic,true);
    return;
   }
   if(!result.ok||!result.report_id){
    await enqueueEvoReport(payload);
    showFeedback("Raporti u ruajt në radhë dhe do të verifikohet pa krijuar dublikatë.",false);
    return;
   }
   try{localStorage.removeItem(reportDraftKey)}catch(_){}
   alert("Raporti u dërgua te administratori.");
   await refresh();
   go("reports");
  }catch(error){
   console.error("[EVO report submit]",error);
   try{
    await enqueueEvoReport(payload);
    showFeedback("Lidhja u ndërpre. Raporti u ruajt në telefon dhe do të sinkronizohet kur të rikthehet interneti.",false);
   }catch(storageError){
    showFeedback(storageError.message||"Raporti nuk u ruajt lokalisht. Mos e mbyll këtë faqe.",true);
   }
  }finally{
   if(submitButton&&submitButton.isConnected){submitButton.disabled=false;submitButton.textContent="Dërgo raportin"}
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
 saveReportItemPrice, assignWorkReportProject, openProjectWork,editProjectPosition,deactivateProjectPosition,importLot4ToProject,deleteInstall,openInstallUpdate,
 syncWorkerPush,enablePushNotifications,importInstallationFile,go,changeMyPassword,editInstall,formProject,renderInstallations,showInstallationForm,addInstallRow,publishInstallations,claimInstall,addInstallEntry,reopenInstall,releaseInstall,formPosition,formReport,filterPositions,showPriorityTaskForm,updatePriorityStatus,showDirectorNoticeForm,completeDirectorNotice,toggleDashboardDetail,togglePriorityTaskDetails,handlePriorityTaskAction,
togglePositionActive,editWorker,resetWorkerPassword,toggleWorker,deleteWorker,toggleProject,deleteProject,reviewReport,resolveWorkReportIntelligenceItem,assignWorkReportProject,showRecentReport,reviewRecentReport,resetWorkReports,loadMonthlyReportArchives,setFinanceMonth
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
function evoLandingPage(){const requested=new URLSearchParams(window.location.search).get("page");const allowed=["dashboard","reports","priorities","installations","projects","positions","workers","finances","materials","core","buildingbook","guidelines","annualleave"];if(!allowed.includes(requested))return "dashboard";if(profile?.role==="worker"&&evoAdminOnlyPages.has(requested))return "dashboard";return requested}
async function startSession(s){
 session=s;
 if(!s){clearEvoRealtime();profile=null;$("app").classList.add("hidden");$("auth").classList.remove("hidden");return}
 try{
  const termsHeaders={"Content-Type":"application/json","Cache-Control":"no-cache","Authorization":"Bearer "+s.access_token};
  const termsStatusResponse=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:termsHeaders,body:JSON.stringify({action:"work_terms_status"})});
  const termsStatus=await termsStatusResponse.json().catch(()=>({}));
  if(!termsStatusResponse.ok)throw new Error(termsStatus.error||"Nuk u verifikua pranimi i kushteve.");
  if(!termsStatus.accepted){
   if(!$("acceptWorkTerms").checked){await db.auth.signOut();authMessage("Duhet t’i lexosh dhe pranosh kushtet e punës përpara hyrjes.",true);return;}
   const termsAcceptResponse=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:termsHeaders,body:JSON.stringify({action:"accept_work_terms"})});
   const termsAccept=await termsAcceptResponse.json().catch(()=>({}));
   if(!termsAcceptResponse.ok||!termsAccept.accepted){await db.auth.signOut();throw new Error(termsAccept.error||"Pranimi i kushteve nuk u ruajt.");}
  }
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
 Object.assign(window,{addInstallEntry,addInstallRow,claimInstall,clearReportArchiveFilters,closeProject,deactivateProjectPosition,deleteProject,deleteWorker,editInstall,editProjectPosition,editWorker,filterPositions,formPosition,formProject,formReport,go,importInstallationFile,importLot4ToProject,openGponExpansion,openProjectFromDashboard,openProjectWork,publishInstallations,refresh,releaseInstall,renderReportArchive,reopenInstall,reopenProject,resetWorkReports,resetWorkerPassword,reviewProjectTextReport,reviewRecentReport,reviewReport,saveReportItemPrice,setFinanceMonth,setReportArchiveRange,showDirectorNoticeForm,showInstallationForm,showPriorityTaskForm,showRecentReport,toggleDashboardDetail,togglePositionActive,toggleWorker,changeMyPassword,enablePushNotifications});
 Object.defineProperties(window,{page:{configurable:true,get:()=>page,set:value=>{page=value}},reportArchiveFrom:{configurable:true,get:()=>reportArchiveFrom,set:value=>{reportArchiveFrom=value}},reportArchiveTo:{configurable:true,get:()=>reportArchiveTo,set:value=>{reportArchiveTo=value}},reportArchiveWorker:{configurable:true,get:()=>reportArchiveWorker,set:value=>{reportArchiveWorker=value}},reportArchiveQuery:{configurable:true,get:()=>reportArchiveQuery,set:value=>{reportArchiveQuery=value}}});

}
