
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
const bootEvoApp=()=>{
 // EVO automatic PWA updates:
 // - check immediately on app launch
 // - check again whenever an installed app returns to the foreground
 // - while the app stays open, re-check every 5 minutes
 // - activate the new worker silently without forcing an app reload
 if("serviceWorker" in navigator){
  const registerEvoUpdates=async()=>{
   try{
    // Register updates in the background, but never force-reload the app.
    // A service-worker controller change must not close the worker's current screen
    // or interrupt an installation form; new assets are used on the next user navigation.
    const registration=await navigator.serviceWorker.register("/public-sw.js",{scope:"/",updateViaCache:"none"});
    let checking=false;
    const activateUpdate=()=>{
     if(registration.waiting)registration.waiting.postMessage({type:"EVO_SKIP_WAITING"});
    };
    registration.addEventListener("updatefound",()=>{
     const installing=registration.installing;
     if(!installing)return;
     installing.addEventListener("statechange",()=>{
      if(installing.state==="installed"&&navigator.serviceWorker.controller)activateUpdate();
     });
    });
    const checkForEvoUpdate=async()=>{
     if(checking||document.visibilityState==="hidden")return;
     checking=true;
     try{
      await registration.update();
      activateUpdate();
     }catch(error){
      console.warn("[EVO auto-update] Kontrolli i versionit dështoi; aplikacioni vazhdon normalisht.",error);
     }finally{checking=false;}
    };
    activateUpdate();
    await checkForEvoUpdate();
    window.addEventListener("focus",checkForEvoUpdate);
    document.addEventListener("visibilitychange",()=>{
     if(document.visibilityState==="visible")checkForEvoUpdate();
    });
    window.setInterval(checkForEvoUpdate,5*60*1000);
   }catch(error){console.warn("[EVO auto-update] Regjistrimi i përditësimit dështoi; aplikacioni vazhdon normalisht.",error);}
  };
  registerEvoUpdates();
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
 const loader=document.createElement("script");
 loader.async=true;
 let supabaseSource=0, libraryTimer=null;
 const clearLibraryTimer=()=>{if(libraryTimer){clearTimeout(libraryTimer);libraryTimer=null;}};
 const loadTimeoutMs=9000;
 // Pinned Supabase SDK with an independent CDN fallback for mobile/office networks.
 // Both URLs serve the same official package version; no auth or app data is changed.
 const supabaseSources=[
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js",
  "https://unpkg.com/@supabase/supabase-js@2.119.0/dist/umd/supabase.js"
 ];
 const showLibraryError=(error)=>{
  const auth=document.getElementById("auth"),app=document.getElementById("app"),box=document.getElementById("authmsg");
  if(app)app.classList.add("hidden");
  if(auth)auth.classList.remove("hidden");
  if(box)box.innerHTML="<div class=\"notice error\">Aplikacioni nuk arriti të inicializohet. Rifresko faqen; nëse problemi vazhdon, njofto administratorin. Kodi: EVO-STARTUP</div>";
  console.error("[ENMS startup failure]",error||"Supabase library unavailable");
 };
 const loadSupabaseLibrary=()=>{
  if(supabaseSource>=supabaseSources.length){showLibraryError();return;}
  clearLibraryTimer();
  loader.onload=null;loader.onerror=null;
  loader.src=supabaseSources[supabaseSource++];
  loader.onerror=()=>{clearLibraryTimer();loadSupabaseLibrary();};
  loader.onload=()=>{
   clearLibraryTimer();
   if(!window.supabase){loadSupabaseLibrary();return;}
   try{startEnms();}catch(error){showLibraryError(error);}
  };
  libraryTimer=setTimeout(()=>{
   // Keep the script element attached. Removing it here made the fallback
   // CDN request run on a detached element and prevented the library loading.
   loader.onload=null;loader.onerror=null;
   loadSupabaseLibrary();
  },loadTimeoutMs);
 };
 const startEnms=()=>{
 if(!window.supabase){const box=document.getElementById("authmsg");if(box)box.innerHTML="<div class=\"notice error\">Shërbimi i hyrjes nuk u ngarkua. Kontrollo lidhjen dhe provo përsëri.</div>";return;}
const SUPABASE_URL="https://nuuwdhqifawprtdcghkz.supabase.co";
const SUPABASE_KEY="sb_publishable_-pYlC7eWmxmMNS1EBWa5DQ_2lWqHt8O";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let session=null,profile=null,page="dashboard";
let cache={projects:[],positions:[],prices:[],profiles:[],reports:[],items:[],priorityTasks:[],priorityUpdates:[],priorityWorkers:[],installations:[],installationBatches:[],installationEntries:[],installationWorkers:[],installationError:null};
const applyEvoTheme=name=>{const theme=name==="light"?"light":"midnight";document.documentElement.dataset.evoTheme=theme;try{localStorage.setItem("evo-theme",theme)}catch(_){}document.querySelectorAll("[data-theme-choice]").forEach(b=>b.classList.toggle("selected",b.dataset.themeChoice===theme));};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const admin=()=>profile?.role==="admin";
const msg=(s,type="success")=>'<div class="notice '+(type==="error"?"error":"success")+'">'+esc(s)+'</div>';
function authMessage(s,err=false){$("authmsg").innerHTML=s?msg(s,err?"error":"success"):""}
$("showSignup").onclick=()=>{$("loginform").classList.add("hidden");$("showSignup").classList.add("hidden");$("signupform").classList.remove("hidden")};
$("backLogin").onclick=()=>{$("signupform").classList.add("hidden");$("loginform").classList.remove("hidden");$("showSignup").classList.remove("hidden");authMessage("")};
$("loginform").onsubmit=async e=>{e.preventDefault();const btn=$("loginform").querySelector("button[type=submit],button:not([type])");const identity=$("email").value.trim();const password=$("password").value;authMessage("Po kontaktoj shërbimin e hyrjes…");if(btn){btn.disabled=true;btn.textContent="Duke verifikuar..."}try{const loginController=new AbortController(),loginTimeout=setTimeout(()=>loginController.abort(),25000);let response;try{response=await fetch("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Cache-Control":"no-cache"},cache:"no-store",signal:loginController.signal,body:JSON.stringify({action:"login",identity,password})})}catch(networkError){if(networkError?.name==="AbortError")throw new Error("Serveri i hyrjes nuk u përgjigj brenda 25 sekondave. Kontrollo internetin dhe provo përsëri.");throw new Error("Nuk u lidhëm me serverin e hyrjes. Kontrollo internetin dhe provo përsëri.")}finally{clearTimeout(loginTimeout)}let result={};try{result=await response.json()}catch(_){}if(!response.ok||!result.session)throw new Error(result.error||("Hyrja dështoi (HTTP "+response.status+")."));const {data:sessionData,error}=await db.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});if(error)throw new Error("Sesioni nuk u aktivizua: "+error.message);if(!sessionData?.session)throw new Error("Supabase nuk ktheu sesion aktiv pas hyrjes.");await start(sessionData.session);if(!profile){const existingMessage=$("authmsg").textContent.trim();if(!existingMessage)authMessage("Hyrja u verifikua, por profili nuk u hap. Rifresko faqen dhe provo përsëri.",true);}}catch(err){authMessage(err.message||"Hyrja dështoi. Provo përsëri.",true);$("email").value=identity;$("password").value=password}finally{if(btn){btn.disabled=false;btn.textContent="Hyr në sistem"}}};
$("signupform").onsubmit=async e=>{e.preventDefault();const {error}=await db.auth.signUp({email:$("newemail").value.trim().toLowerCase(),password:$("newpass").value});if(error)authMessage(error.message,true);else authMessage("Regjistrimi u krye. Nëse kërkohet, konfirmo emailin dhe pastaj hyr në sistem.")};
$("logout").onclick=()=>db.auth.signOut();
$("menuBtn").onclick=()=>{const open=$("sidebar").classList.toggle("open");$("app").classList.toggle("menu-open",open);if(open){$("sidebar").scrollTop=0;document.body.style.overflow="hidden"}else{document.body.style.overflow=""}};$("app").addEventListener("click",e=>{if(e.target===$("app")&&$("app").classList.contains("menu-open")){$("sidebar").classList.remove("open");$("app").classList.remove("menu-open");document.body.style.overflow=""}});
try{applyEvoTheme(localStorage.getItem("evo-theme")||"midnight")}catch(_){applyEvoTheme("midnight")}
$("themeToggle").onclick=()=>{const panel=$("themeChoices"),opening=panel.classList.contains("hidden");panel.classList.toggle("hidden");$("themeToggle").setAttribute("aria-expanded",String(opening));};
document.querySelectorAll("[data-theme-choice]").forEach(b=>b.addEventListener("click",()=>applyEvoTheme(b.dataset.themeChoice)));
$("nav").onclick=e=>{const b=e.target.closest("button[data-page]");if(b)go(b.dataset.page)};
async function go(p){
 page=p;try{const url=new URL(window.location.href);url.searchParams.set("page",p);history.replaceState({evoPage:p},"",url.pathname+url.search+url.hash)}catch(_){}$("sidebar").classList.remove("open");$("app").classList.remove("menu-open");document.body.style.overflow="";
 $("nav").querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));
 const names={dashboard:"Paneli kryesor",reports:"Raportet e punës",priorities:"Detyrat prioritare",installations:"Instalimet",projects:"Projektet",gpon:"Rahovica – Zgjerimi GPON",positions:"Katalogu i pozicioneve",workers:"Punëtorët",finances:"Raporti financiar",materials:"Materialet / Depoja",earth:"Google Earth · Punimet"};
 $("topTitle").textContent=names[p]||p;
 try{await render()}catch(error){
  console.error("[EVO render]",error);
  const view=$("view");
  if(view)view.innerHTML='<section class="card"><h2>Paneli nuk u ngarkua plotësisht</h2><p class="muted">U kap një gabim gjatë shfaqjes së faqes. Sesioni dhe të dhënat ruhen.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;color:#fca5a5">'+esc(error?.message||String(error))+'</pre><button class="primary" type="button" onclick="refresh().then(()=>go(page))">Provo ngarkimin përsëri</button></section>';
 }
}
async function rows(table,order="created_at"){
 const all=[],pageSize=500,maxPages=100;
 for(let pageIndex=0;pageIndex<maxPages;pageIndex++){
  let query=db.from(table).select("*");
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
async function refresh(){
 // Administratori po shkruan njoftim: mos e rifresko/rindërto dashboard-in dhe mos humb draftin.
 if(page==="dashboard"&&$("directorNoticeCreate"))return;
 try{
  const [projects,positions,reports,items]=await Promise.all([
   rows("projects"),rows("work_positions","name"),rows("work_reports","created_at"),rows("work_report_items")
  ]);
  cache.projects=projects;cache.positions=positions;cache.reports=reports;cache.items=items;
  if(profile?.role==="worker"){try{localStorage.setItem("evo_report_options_v1:"+session.user.id,JSON.stringify({projects:projects.filter(p=>p.status==="active"),positions:positions.filter(p=>p.is_active!==false),saved_at:new Date().toISOString()}))}catch(_){} }
  if(admin()){
   const {data:authSession}=await db.auth.getSession();
   if(!authSession?.session?.access_token)throw new Error("Sesioni i administratorit skadoi. Hyr përsëri.");
   const headers={"Content-Type":"application/json","Authorization":"Bearer "+authSession.session.access_token};
   const [prices,workerResponse]=await Promise.all([
    rows("work_position_prices",null),
    fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers,body:JSON.stringify({action:"list_workers"})})
   ]);
   let workerResult={};try{workerResult=await workerResponse.json()}catch(_){}
   if(!workerResponse.ok)throw new Error(workerResult.error||"Lista e punëtorëve nuk u lexua.");
   cache.profiles=[profile,...(workerResult.workers||[]).map(p=>({...p,role:"worker"}))];
   cache.workerDiagnostic={worker_count:workerResult.worker_count??(workerResult.workers||[]).length,profile_count:workerResult.profile_count??null,source:workerResult.source||null};
   cache.prices=prices;
  }else{
   cache.profiles=profile?[profile]:[];cache.prices=[];
  }
  try{const pd=await priorityApi({action:"list"});cache.priorityTasks=pd.tasks||[];cache.priorityUpdates=pd.updates||[];cache.priorityWorkers=pd.workers||[];cache.priorityError=null}catch(pe){cache.priorityError=pe.message||"Detyrat nuk u lexuan.";console.error("[EVO priority refresh]",pe)}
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

async function priorityApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const response=await fetch("/api/priority-tasks",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok)throw new Error(result.error||"Veprimi me detyrat dështoi.");
 return result;
}

async function installationApi(payload){
 const {data,error}=await db.auth.getSession();if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const r=await fetch("/api/installations",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});let x={};try{x=await r.json()}catch(_){}if(!r.ok)throw new Error(x.error||"Veprimi dështoi.");return x;
}
async function directorNoticeApi(payload){
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const response=await fetch("/api/director-notices",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(payload)});
 let result={};try{result=await response.json()}catch(_){}
 if(!response.ok)throw new Error(result.error||"Veprimi me njoftimin dështoi.");
 return result;
}
let directorNoticeTimer=null;
async function loadDirectorNotices(force=false){
 const root=$("directorNoticesPanel");if(!root)return;
 // Mos e rindërto panelin gjatë shkrimit: ruaje formularin dhe draftin aktual.
 if(!force&&$("directorNoticeCreate"))return;
 if(!directorNoticeTimer)directorNoticeTimer=setInterval(()=>{if(page==="dashboard"&&$("directorNoticesPanel"))loadDirectorNotices()},30000);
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
   root.innerHTML='<section class="card"><div class="row" style="justify-content:space-between"><div><h3>📢 Njoftime informuese</h3><p class="small muted">Mesazhe informative; nuk janë detyra për marrje përsipër.</p></div><button class="primary" type="button" onclick="showDirectorNoticeForm()">+ Dërgo njoftim informues</button><button type="button" onclick="go(&quot;priorities&quot;)">+ Cakto detyrë prioritare</button></div><div id="directorNoticeForm"></div><div id="directorNoticeList"></div></section>';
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
 root.addEventListener("click",async event=>{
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
function workerPriorityPanelHtml(){
 ensurePriorityTaskAutoRefresh();
 const active=cache.priorityTasks.filter(task=>task.is_active);
 if(cache.priorityError)return '<section class="card"><h3>🔴 Detyrat prioritare</h3>'+msg("Nuk u arrit ngarkimi i detyrave: "+esc(cache.priorityError),"error")+'</section>';
 if(!active.length)return '<section class="card" style="border-width:2px"><h3>🔴 Detyrat prioritare</h3><div class="small muted">Këtu shfaqen të gjitha detyrat e punës që presin të merren përsipër.</div><div class="pill" style="margin-top:12px">0 aktive</div><p class="muted">Për momentin nuk ka ndërhyrje teknike të caktuara.</p></section>';
 return '<section class="card" style="border-width:2px"><div class="row" style="justify-content:space-between"><div><h3 style="margin:0 0 5px">🔴 Detyrat prioritare</h3><div class="small muted">Secili punëtor mund ta marrë përsipër vetëm një person për çdo detyrë.</div></div><span class="pill amber">'+active.length+' aktive</span></div>'+active.map(task=>{
  const update=cache.priorityUpdates.find(x=>x.task_id===task.id&&x.worker_id===session.user.id);
  const claimant=task.claimed_by?cache.priorityWorkers.find(p=>p.id===task.claimed_by):null;
  const location=task.location?'<div class="small muted">📍 '+esc(task.location)+'</div>':"";
  const description=task.description?'<p class="muted" style="margin:8px 0;white-space:pre-wrap">'+esc(task.description)+'</p>':'<p class="muted">Nuk ka udhëzime shtesë.</p>';
  let action="";
  if(!task.claimed_by)action='<button class="primary" type="button" data-priority-claim="true" data-task-id="'+esc(task.id)+'">Merr përsipër</button>';
  else if(task.claimed_by===session.user.id&&update&&update.status==="completed"){
   action='<div class="notice success">✓ Detyra u përfundua'+(update.completion_comment?'<div style="margin-top:8px;white-space:pre-wrap">'+esc(update.completion_comment)+'</div>':"")+'</div>';
  }else if(task.claimed_by===session.user.id&&update){
   const next=update.status==="accepted"?"in_progress":"completed";
   const label=update.status==="accepted"?"Fillo punën":"Shëno si të përfunduar";
   action='<div class="row" style="justify-content:space-between"><span class="pill amber">'+priorityStatus(update.status)+'</span><button class="primary" type="button" data-priority-action="true" data-task-id="'+esc(task.id)+'" data-next-status="'+next+'">'+label+'</button></div>';
  }else action='<div class="notice">🔒 E ka marrë përsipër: <b>'+esc(claimant?.full_name||"Punëtor")+'</b></div>';
  return '<article style="padding:14px 0 4px;border-top:1px solid rgba(226,28,43,.35);margin-top:12px"><details class="priority-task-details"><summary style="cursor:pointer;padding:8px 4px;text-align:left"><b style="font-size:1.15em">'+esc(task.title)+'</b><div class="small muted">Shtyp për detajet</div></summary><div style="padding:10px 8px 10px 14px;border-left:3px solid var(--blue);margin:4px 0 8px">'+location+description+'</div></details><div style="margin-top:10px">'+action+'</div></article>';
 }).join("")+'</section>';
}
function installationStatus(s){return ({available:"E lirë",claimed:"E marrë",in_progress:"Në proces",completed:"E kryer",not_possible:"S’bëhet instalimi"}[s]||s)}
let installationRefreshTimer=null;
function renderInstallations(){
 if(installationRefreshTimer)clearInterval(installationRefreshTimer);
 installationRefreshTimer=setInterval(()=>{const form=$("installationForm");const draftOpen=page==="installations"&&!!form&&form.children.length>0;if(page==="installations"&&!draftOpen)refresh().catch(e=>console.error("[EVO installations auto-refresh]",e))},30000);
 const v=$("view"),a=admin();
 v.innerHTML=shell("Instalimet",a?"Listat ditore të Telekomit dhe instalimet shtesë.":"Zgjedh një instalim të lirë dhe raporto realizimin.",'<div class="row"><button type="button" id="refreshInstallationsBtn">↻ Rifresko instalimet</button>'+(a?'<button id="newInstallationBtn" class="primary" type="button">+ Listë / shtesë e re</button>':"")+'</div>')+(cache.installationError?msg(cache.installationError,"error"):"")+(a?'<div id="installationForm"></div><div class="card"><h3>Listat e publikuara dhe draftet</h3><div id="installationBatches"></div></div>':"")+(a?'<div id="dispatchPanel"></div>':"")+'<div class="card"><h3>'+(a?"Të gjitha porositë":"Instalimet e lira dhe të miat")+'</h3><div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(150px,1fr);gap:10px"><div class="field"><label for="installationSearch">Kërko klientin / OTT / modemin / telefonin</label><input id="installationSearch" type="search" placeholder="Shkruaj emër, telefon, kod OTT, modem ose adresë..." autocomplete="off"></div><div class="field"><label for="installationStatusFilter">Filtro sipas statusit</label><select id="installationStatusFilter"><option value="all">Të gjitha statuset</option><option value="available">Të lira</option><option value="claimed">Të marra</option><option value="in_progress">Në proces</option><option value="completed">Të kryera</option><option value="not_possible">S’bëhet instalimi</option></select></div></div><div id="installationCounters" class="small muted" style="margin:8px 0"></div><div id="installationCards"></div></div>';
 const refreshInstallationsBtn=$("refreshInstallationsBtn");if(refreshInstallationsBtn)refreshInstallationsBtn.addEventListener("click",async()=>{refreshInstallationsBtn.disabled=true;refreshInstallationsBtn.textContent="Duke rifreskuar…";try{const x=await installationApi({action:"list"});cache.installations=x.orders||[];cache.installationBatches=x.batches||[];cache.installationEntries=x.entries||[];cache.installationWorkers=x.workers||[];cache.installationError=null;renderInstallations()}catch(error){cache.installationError=error.message||"Nuk u rifreskuan instalimet.";renderInstallations()}finally{const b=$("refreshInstallationsBtn");if(b){b.disabled=false;b.textContent="↻ Rifresko instalimet"}}});
 const newInstallationBtn=$("newInstallationBtn");
 if(newInstallationBtn)newInstallationBtn.addEventListener("click",()=>{
  try{
   const formRoot=$("installationForm");
   if(!formRoot)throw new Error("Formulari i listës nuk u gjet në faqe.");
   showInstallationForm();
   formRoot.scrollIntoView({behavior:"smooth",block:"start"});
  }catch(error){
   console.error("[EVO open installation form]",error);
   alert("Nuk u hap formulari: "+(error?.message||"Gabim i panjohur")+". Rifresko faqen dhe provo përsëri.");
  }
 });
 if(a){$("installationBatches").innerHTML=cache.installationBatches.map(b=>{const n=cache.installations.filter(x=>x.batch_id===b.id).length;return '<div class="row" style="justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line)"><div><b>'+esc(b.title)+'</b><div class="small muted">'+esc(b.received_on)+' · '+n+' porosi</div></div>'+(b.is_published?'<span class="pill green">Publikuar</span>':'<button class="primary" onclick="publishInstallations(\''+b.id+'\')">Publiko</button>')+'<button type="button" onclick="showInstallationForm(\''+b.id+'\')">+ Shto instalime</button></div>'}).join("")||empty("Nuk ka lista.") }
 renderInstallationCards();
 renderDispatchPanel();
 const search=$("installationSearch"),filter=$("installationStatusFilter");
 if(search)search.addEventListener("input",renderInstallationCards);
 if(filter)filter.addEventListener("change",renderInstallationCards);
}

function renderDispatchPanel(){
 const root=$("dispatchPanel");if(!root||!admin())return;
 const workers=cache.installationWorkers||[];
 const active=cache.installations.filter(o=>["claimed","in_progress"].includes(o.status)&&o.claimed_by);
 const available=cache.installations.filter(o=>o.status==="available");
 if(!workers.length){
  root.innerHTML='<section class="card"><h3>⚖️ Smart Dispatch · Pilot</h3><div class="muted">Nuk u gjet asnjë punëtor aktiv për krahasimin e ngarkesës.</div></section>';
  return;
 }
 const loads=workers.map(w=>({worker:w,count:active.filter(o=>o.claimed_by===w.id).length})).sort((a,b)=>a.count-b.count||String(a.worker.full_name||"").localeCompare(String(b.worker.full_name||""),"sq"));
 const min=loads[0].count,lowest=loads.filter(x=>x.count===min);
 const suggestion=lowest.length===1?esc(lowest[0].worker.full_name||"Punëtor"):(lowest.map(x=>esc(x.worker.full_name||"Punëtor")).join(", ")+" (barazim)");
 const areas={};
 available.forEach(o=>{const area=String(o.area||"Pa zonë").trim()||"Pa zonë";areas[area]=(areas[area]||0)+1});
 const areaRows=Object.entries(areas).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,count])=>'<span class="pill">'+esc(name)+': '+count+'</span>').join(" ");
 const workerRows=loads.map(x=>'<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(226,28,43,.2)"><span>'+esc(x.worker.full_name||"Punëtor")+'</span><b>'+x.count+' porosi aktive</b>'+(x.count===min?'<span class="pill green">Ngarkesa më e ulët</span>':"")+'</div>').join("");
 root.innerHTML='<section class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">⚖️ Smart Dispatch · Pilot</h3><span class="pill">Vetëm sugjerime</span></div><p class="small muted">Balancim sipas instalimeve që secili punëtor ka marrë ose ka në proces. Nuk cakton automatikisht dhe nuk përdor GPS.</p><div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px"><div class="notice"><div class="small muted">Porosi të lira</div><b style="font-size:24px">'+available.length+'</b></div><div class="notice"><div class="small muted">Porosi aktive</div><b style="font-size:24px">'+active.length+'</b></div><div class="notice"><div class="small muted">Sugjerimi i radhës</div><b>'+suggestion+'</b><div class="small muted">'+min+' porosi aktive</div></div></div><h4>Ngarkesa për punëtor</h4>'+workerRows+'<div style="margin-top:12px"><b class="small">Porosi të lira sipas zonës</b><div class="row" style="margin-top:8px">'+(areaRows||'<span class="muted small">Nuk ka porosi të lira.</span>')+'</div></div><p class="small muted" style="margin:12px 0 0">Rekomandimi bazohet vetëm në numrin e porosive aktive; afërsia, orari dhe aftësitë e punëtorëve nuk janë ende të regjistruara në EVO.</p></section>';
}

function renderInstallationCards(){
 const root=$("installationCards");if(!root)return;
 const a=admin(),query=String($("installationSearch")?.value||"").trim().toLocaleLowerCase("sq-AL").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const status=$("installationStatusFilter")?.value||"all";
 const allOrders=cache.installations.filter(o=>a||o.status==="available"||o.claimed_by===session.user.id);
 const orders=allOrders.filter(o=>{
  if(status!=="all"&&o.status!==status)return false;
  if(!query)return true;
  const worker=cache.installationWorkers.find(x=>x.id===o.claimed_by);
  const hay=[o.customer_name,o.area,o.address,o.phone,o.modem_code,o.ott_username,o.ott_code,worker?.full_name].join(" ").toLocaleLowerCase("sq-AL").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return hay.includes(query);
 });
 const counts={available:allOrders.filter(x=>x.status==="available").length,claimed:allOrders.filter(x=>x.status==="claimed").length,in_progress:allOrders.filter(x=>x.status==="in_progress").length,completed:allOrders.filter(x=>x.status==="completed").length,not_possible:allOrders.filter(x=>x.status==="not_possible").length};
 const counters=$("installationCounters");
 if(counters)counters.textContent="Gjithsej: "+allOrders.length+" · Të lira: "+counts.available+" · Të marra: "+counts.claimed+" · Në proces: "+counts.in_progress+" · Të kryera: "+counts.completed+" · S’bëhet: "+counts.not_possible+" · Shfaqen: "+orders.length;
 $("installationCards").innerHTML=orders.map(o=>{
  const own=o.claimed_by===session.user.id,worker=cache.installationWorkers.find(x=>x.id===o.claimed_by),entries=cache.installationEntries.filter(x=>x.installation_id===o.id);
  const config='<div class="small muted">Modemi: '+esc(o.modem_code||"—")+' · OTT username: '+esc(o.ott_username||"—")+' · Kodi OTT: '+esc(o.ott_code||"—")+'</div>';
  const action=a?('<button type="button" onclick="editInstall(\''+o.id+'\')">✏️ Edit</button>'+((o.status==="claimed"||o.status==="in_progress")?'<button class="danger" type="button" onclick="releaseInstall(\''+o.id+'\')">Liro instalimin</button>':((o.status==="completed"||o.status==="not_possible")?'<button type="button" onclick="reopenInstall(\''+o.id+'\')">Rikthe në listë</button>':""))):(o.status==="available"?'<button class="primary" onclick="claimInstall(\''+o.id+'\')">Merr përsipër</button>':own&&![ "completed","not_possible"].includes(o.status)?'<div class="row"><button onclick="setInstallStatus(\''+o.id+'\',\'in_progress\')">Në proces</button><button class="primary" onclick="setInstallStatus(\''+o.id+'\',\'completed\')">E kryer</button><button class="danger" onclick="setInstallStatus(\''+o.id+'\',\'not_possible\')">S\'bëhet instalimi</button><button onclick="addInstallEntry(\''+o.id+'\')">+ Material / shpenzim</button></div>':"");
  return '<article class="card"><div class="row" style="justify-content:space-between"><h3>'+esc(o.customer_name)+'</h3><span class="pill '+(o.status==="completed"?"green":o.status==="not_possible"?"red":"amber")+'">'+installationStatus(o.status)+'</span></div><div>'+esc(o.area||"")+' · '+esc(o.address||"")+'</div><div class="small">Tel: '+esc(o.phone||"—")+'</div>'+config+(worker?'<div class="small muted">E marrë nga '+esc(worker.full_name||"punëtor")+'</div>':"")+(o.comment?'<div class="notice">'+esc(o.comment)+'</div>':"")+'<details><summary>Materialet / shpenzimet ('+entries.length+')</summary><ul>'+entries.map(x=>'<li>'+esc(x.description)+' — '+esc(x.quantity)+' '+esc(x.unit)+(x.amount!=null?' · '+x.amount+' €':"")+'</li>').join("")+'</ul></details><div class="row" style="margin-top:10px">'+action+'</div></article>';
 }).join("")||empty("Nuk ka instalime të disponueshme.");
}
let installImportBusy=false;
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
 $("installationForm").innerHTML='<div class="card"><h3>'+(existingBatch?"Shto instalime në listën ekzistuese":"Listë e re / instalime shtesë")+'</h3><form id="if" class="formgrid"><input type="hidden" name="batch_id" value="'+(existingBatch?existingBatch.id:"")+'"><div class="field"><label>Emri i listës</label><input name="title" value="Instalimet Telekomi" required></div><div class="field"><label>Burimi</label><input name="source" value="Telekomi"></div><div class="field"><label>Data</label><input name="received_on" type="date" value="'+(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")})()+'"></div><div class="field full"><label>Ngarko fotografi, PDF ose Excel</label><input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.xlsx,.xls,.csv,image/*,application/pdf" onchange="importInstallationFile(this)"><div class="small muted" id="installImportStatus">Leximi nga fotografia kërkon kontroll manual. Asgjë nuk ruhet pa shtypur Ruaj listën.</div></div><div class="field full hidden"><label>Teksti origjinal i lexuar nga foto/PDF</label><textarea id="installOcrText" rows="6" readonly></textarea></div><div class="field full"><div id="installRows"></div><button type="button" onclick="addInstallRow()">+ Shto klient</button></div><div class="field"><button class="primary">Ruaj listën</button></div></form></div>';
 // Do not create a required blank customer row before any verified import.
 const installationDraftKey="evo_installation_draft_v2:"+(existingBatch?existingBatch.id:"new");
 const readInstallationDraft=()=>{try{return JSON.parse(localStorage.getItem(installationDraftKey)||"null")}catch(_){return null}};
 const saveInstallationDraft=()=>{try{const rows=[...$("if").querySelectorAll(".install-row")].map(row=>Object.fromEntries([...row.querySelectorAll("input,select,textarea")].filter(field=>field.name).map(field=>[field.name,field.value])));const meta=Object.fromEntries([...$("if").querySelectorAll("[name]")].filter(field=>!field.closest(".install-row")).map(field=>[field.name,field.value]));localStorage.setItem(installationDraftKey,JSON.stringify({meta,rows,saved_at:new Date().toISOString()}))}catch(error){console.warn("[EVO installation draft]",error)}};
 const draft=readInstallationDraft();
 if(draft&&Array.isArray(draft.rows)&&draft.rows.length){const root=$("installRows");root.innerHTML="";for(const row of draft.rows){addInstallRow();const el=root.lastElementChild;for(const field of el.querySelectorAll("[name]"))if(Object.prototype.hasOwnProperty.call(row,field.name))field.value=row[field.name]}for(const field of $("if").querySelectorAll("[name]"))if(draft.meta&&Object.prototype.hasOwnProperty.call(draft.meta,field.name))field.value=draft.meta[field.name]}
 $("if").addEventListener("input",saveInstallationDraft);
 $("if").addEventListener("change",saveInstallationDraft);
 $("if").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector("button.primary");saveInstallationDraft();b.disabled=true;try{const fields=new Map([...form.querySelectorAll("[name]")].map(field=>[field.name,field.value]));const orders=[...form.querySelectorAll(".install-row")].map(row=>Object.fromEntries([...row.querySelectorAll("input,select,textarea")].filter(field=>field.name).map(field=>[field.name,field.value]))).filter(row=>row.customer_name?.trim());if(!orders.length)throw Error("Shto së paku një klient.");const check=await installationApi({action:"check_duplicates",orders});if(check.new_count===0){alert("Asnjë instalim i ri. Të gjitha "+check.duplicate_count+" rreshtat janë dublikata të instalimeve ekzistuese ose brenda kësaj liste. Drafti mbetet i ruajtur në këtë pajisje.");b.disabled=false;return;}if(!confirm("Kontrolli i dublikatave përfundoi.\\n\\nInstalime të reja: "+check.new_count+"\\nDublikata që nuk do të shtohen: "+check.duplicate_count+"\\n\\nTë vazhdohet me ruajtjen e instalimeve të reja?")){b.disabled=false;return;}let targetBatchId=String(fields.get("batch_id")||"").trim();if(!targetBatchId){const batch=await installationApi({action:"create_batch",title:fields.get("title"),source:fields.get("source"),received_on:fields.get("received_on")});targetBatchId=batch.batch.id;}const saved=await installationApi({action:"add_orders",batch_id:targetBatchId,orders});try{localStorage.removeItem(installationDraftKey)}catch(_){}alert("Kontrolli përfundoi.\\n\\nU shtuan: "+saved.inserted+" instalime të reja.\\nU anashkaluan: "+saved.skipped+" dublikata.\\n\\nAsnjë instalim ekzistues nuk u mbishkrua.");await refresh();go("installations")}catch(x){alert((x.message||"Gabim")+"\\n\\nTë dhënat mbeten të ruajtura si draft në këtë pajisje.");b.disabled=false}};
}
function addInstallRow(){const root=$("installRows");if(!root)return;const f=document.createElement("fieldset");f.className="install-row";f.style.cssText="border:1px solid var(--line);padding:10px;margin:10px 0;border-radius:10px";f.innerHTML='<legend>Porosi e re</legend><div class="formgrid"><div class="field"><label>Emri *</label><input name="customer_name" required></div><div class="field"><label>ID e porosisë</label><input name="external_order_no"></div><div class="field"><label>Lloji i shërbimit</label><input name="service_type" value="Internet + TV"></div><div class="field"><label>Zona / fshati</label><input name="area"></div><div class="field"><label>Adresa</label><input name="address"></div><div class="field"><label>Telefoni</label><input name="phone"></div><div class="field"><label>LC</label><input name="lc"></div><div class="field"><label>Username</label><input name="username"></div><div class="field"><label>Modemi</label><input name="modem_code"></div><div class="field"><label>OTT username</label><input name="ott_username"></div><div class="field"><label>Kodi OTT</label><input name="ott_code"></div></div><button type="button" onclick="this.closest(\'fieldset\').remove()">Hiq klientin</button>';root.appendChild(f)}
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
async function setInstallStatus(id,status){const comment=prompt(status==="in_progress"?"Koment / shënim për punën në proces (opsional):":status==="completed"?"Koment për instalimin (opsional):":"Arsyeja pse nuk bëhet instalimi:","");if(comment===null)return;if(status==="not_possible"&&!comment.trim()){alert("Arsyeja është e detyrueshme.");return}try{await installationApi({action:"update_status",installation_id:id,status,comment});await refresh();go("installations")}catch(e){alert(e.message)}}
async function addInstallEntry(id){const description=prompt("Materiali / puna / shpenzimi (p.sh. Drop 150m, pigtail, splicing):");if(description===null)return;const quantity=prompt("Sasia:","1");if(quantity===null)return;const unit=prompt("Njësia:","m");if(unit===null)return;const type=prompt("Lloji: material, work ose expense","material");if(type===null)return;const amount=type==="expense"?prompt("Shuma në euro:","0"):null;try{await installationApi({action:"add_entry",installation_id:id,description,quantity,unit,entry_type:type,amount});await refresh();go("installations")}catch(e){alert(e.message)}}
async function reopenInstall(id){if(!confirm("Riktheje instalimin në listën e lirë?"))return;try{await installationApi({action:"reopen",installation_id:id});await refresh();go("installations")}catch(e){alert(e.message)}}
async function releaseInstall(id){if(!admin())return;if(!confirm("Liroje këtë instalim dhe ktheje te lista e lirë për të gjithë punëtorët? Punëtori aktual hiqet nga caktimi, ndërsa historiku ruhet."))return;try{await installationApi({action:"release",installation_id:id,note:"Drejtori e liroi instalimin nga paneli i instalimeve."});await refresh();go("installations");alert("Instalimi u lirua dhe është përsëri i disponueshëm.")}catch(e){alert(e.message||"Instalimi nuk u lirua.")}}

let priorityTaskRefreshTimer=null;
function ensurePriorityTaskAutoRefresh(){
 if(priorityTaskRefreshTimer)clearInterval(priorityTaskRefreshTimer);
 priorityTaskRefreshTimer=setInterval(async()=>{
  if(!session?.user||!(page==="priorities"||(page==="dashboard"&&!admin())))return;
  try{
   const result=await priorityApi({action:"list"});
   cache.priorityTasks=result.tasks||[];
   cache.priorityUpdates=result.updates||[];
   cache.priorityWorkers=result.workers||[];
   cache.priorityError=null;
   if(page==="priorities")renderPriorityTasks();else render();
  }catch(error){
   cache.priorityError=error?.message||"Nuk u rifreskuan detyrat prioritare.";
   console.error("[EVO priority auto-refresh]",error);
  }
 },20000);
}
function renderPriorityTasks(){
 ensurePriorityTaskAutoRefresh();
 const v=$("view"),adminMode=admin();
 v.innerHTML=shell("Detyrat prioritare",adminMode?"Cakto defekte dhe ndërhyrje teknike në rrjetin GPON; instalimet e klientëve janë në rubrikë të veçantë.":"Shiko ndërhyrjet teknike dhe merr përsipër një detyrë të lirë.",adminMode?'<button class="primary" type="button" onclick="showPriorityTaskForm()">+ Cakto punë prioritare</button>':"")+(adminMode?'<div id="priorityTaskForm"></div>':"")+(cache.priorityError?msg(cache.priorityError,"error"):"")+'<div id="priorityTaskList"></div>';
 const root=$("priorityTaskList");
 const visibleTasks=cache.priorityTasks.filter(task=>adminMode||task.is_active);
 if(!visibleTasks.length){root.innerHTML='<div class="card">'+empty(adminMode?"Nuk ka detyra prioritare të caktuara.":"Nuk ka detyra prioritare aktive.")+'</div>';return}
 root.innerHTML=visibleTasks.map(task=>{
  const updates=cache.priorityUpdates.filter(x=>x.task_id===task.id);
  const ownUpdate=updates.find(x=>x.worker_id===session.user.id);
  const claimant=task.claimed_by?cache.priorityWorkers.find(p=>p.id===task.claimed_by):null;
  const claimantUpdate=task.claimed_by?updates.find(x=>x.worker_id===task.claimed_by):null;
  const done=claimantUpdate?.status==="completed"?1:0;
  const head='<div class="row" style="justify-content:space-between"><div><b>'+esc(task.due_date||"Sot")+(task.location?" · "+esc(task.location):"")+'</b></div><span class="pill '+(task.is_active?"amber":"green")+'">'+(task.is_active?"Aktive":"E përfunduar")+'</span></div>';
  const detail=task.description?'<p class="muted" style="white-space:pre-wrap">'+esc(task.description)+'</p>':'<p class="muted">Nuk ka udhëzime shtesë.</p>';
  let workerAction="";
  if(!adminMode){
   if(!task.claimed_by&&task.is_active)workerAction='<button class="primary" type="button" data-priority-claim="true" data-task-id="'+esc(task.id)+'">Merr përsipër</button>';
   else if(task.claimed_by===session.user.id&&ownUpdate&&ownUpdate.status==="completed"){
    workerAction='<div class="notice success">✓ Detyra u përfundua'+(ownUpdate.completion_comment?'<div style="margin-top:8px;white-space:pre-wrap">'+esc(ownUpdate.completion_comment)+'</div>':"")+'</div>';
   }else if(task.claimed_by===session.user.id&&ownUpdate){
    const next=ownUpdate.status==="accepted"?"in_progress":"completed";
    const label=ownUpdate.status==="accepted"?"Fillo punën":"Shëno si të përfunduar";
    workerAction='<div class="row" style="justify-content:space-between"><span class="pill amber">'+priorityStatus(ownUpdate.status)+'</span><button class="primary" type="button" data-priority-action="true" data-task-id="'+esc(task.id)+'" data-next-status="'+next+'">'+label+'</button></div>';
   }else if(task.claimed_by)workerAction='<div class="notice">🔒 E ka marrë përsipër: <b>'+esc(claimant?.full_name||"Punëtor")+'</b></div>';
  }
  let adminInfo="";
  if(adminMode){
   adminInfo=task.claimed_by?'<div class="notice">👷 E ka marrë përsipër: <b>'+esc(claimant?.full_name||"Punëtor")+'</b><div class="small muted">Statusi: '+esc(priorityStatus(claimantUpdate?.status||"accepted"))+(task.claimed_at?" · "+new Date(task.claimed_at).toLocaleString("sq-AL"):"")+'</div>'+(claimantUpdate?.completion_comment?'<div style="margin-top:8px;white-space:pre-wrap"><b>Raporti i përfundimit:</b><br>'+esc(claimantUpdate.completion_comment)+'</div>':"")+'</div>'+(task.is_active?'<button type="button" data-priority-release="true" data-task-id="'+esc(task.id)+'" style="margin-top:8px">↩ Liro detyrën</button>':""):'<div class="notice">Ende nuk e ka marrë përsipër asnjë punëtor.</div>';
  }
  return '<article class="card"><details class="priority-task-details"><summary style="cursor:pointer;padding:8px 4px;text-align:left"><b style="font-size:1.15em">'+esc(task.title)+'</b><div class="small muted">Shtyp për detajet</div></summary>'+head+detail+'</details>'+(adminMode?adminInfo:workerAction)+'</article>';
 }).join("");
 bindPriorityTaskToggles(v);
}
function showPriorityTaskForm(){
 if(!admin())return;const root=$("priorityTaskForm");if(!root)return;
 root.innerHTML='<div class="card"><h3>Detyrë e re prioritare</h3><p class="small muted">Për çdo punë që duhet të merret përsipër nga një punëtor: instalime, shtim FDB-je, defekte ose ndërhyrje në rrjet.</p><form id="priorityTaskCreate" class="formgrid"><div class="field full"><label>Titulli i detyrës *</label><input name="title" maxlength="160" required placeholder="P.sh. Shtimi i FDB-së"></div><div class="field full"><label>Lokacioni *</label><input name="location" maxlength="300" required placeholder="Fshati, rruga, FDB/ODF ose pika e defektit"></div><div class="field full"><label>Përshkrimi dhe udhëzimet *</label><textarea name="description" maxlength="4000" required placeholder="Shkruaj çfarë duhet të kryhet, materialet dhe udhëzimet..."></textarea></div><div class="field full"><div class="notice">Kjo detyrë u dërgohet të gjithë punëtorëve aktivë dhe shfaqet edhe për punëtorët e rinj kur aktivizohen. Përdore për çdo detyrë që duhet të merret përsipër nga një punëtor.</div><div class="row"><button class="primary" type="submit">Dërgo ndërhyrjen te punëtorët</button><button type="button" onclick="document.getElementById(\'priorityTaskForm\').innerHTML=\'\'">Anulo</button></div></div></form></div>';
 $("priorityTaskCreate").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),fd=new FormData(form);button.disabled=true;button.textContent="Duke dërguar...";try{const result=await priorityApi({action:"create",title:fd.get("title"),location:fd.get("location"),description:fd.get("description")});alert("Ndërhyrja iu caktua "+result.assigned+" punëtorëve. Njoftime të dërguara: "+result.sent+". Pa njoftime aktive: "+result.withoutSubscription+".");await refresh();go("priorities")}catch(error){alert(error.message||"Ndërhyrja nuk u dërgua.");button.disabled=false;button.textContent="Dërgo ndërhyrjen te punëtorët"}};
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
function showPriorityCompletionForm(taskId){
 const prior=document.getElementById("priorityCompletionModal");if(prior)prior.remove();
 const modal=document.createElement("div");modal.id="priorityCompletionModal";
 modal.style.cssText="position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px";
 modal.innerHTML='<section class="card" role="dialog" aria-modal="true" aria-labelledby="priorityCompletionTitle" style="width:min(560px,100%);max-height:88dvh;overflow:auto;background:var(--card,#09090d);border:2px solid var(--accent,#e21c2b);padding:20px"><h3 id="priorityCompletionTitle">Përshkruaj punën e kryer</h3><p class="small muted">Shkruaj çfarë u realizua, çfarë materiali u përdor dhe nëse mbeti diçka pa përfunduar.</p><form id="priorityCompletionForm" style="display:grid;gap:12px"><textarea id="priorityCompletionComment" rows="6" maxlength="3000" required minlength="3" placeholder="P.sh. U montua FDB 1x8, u lidh fibra nga spliteri primar dhe u testua sinjali..." style="width:100%;box-sizing:border-box"></textarea><div class="row" style="justify-content:flex-end;gap:10px"><button type="button" id="priorityCompletionCancel">Anulo</button><button class="primary" type="submit">Ruaj dhe përfundo</button></div></form></section>';
 document.body.appendChild(modal);
 const form=modal.querySelector("#priorityCompletionForm"),field=modal.querySelector("#priorityCompletionComment"),save=form.querySelector('[type="submit"]');
 const close=()=>modal.remove();modal.querySelector("#priorityCompletionCancel").addEventListener("click",close);modal.addEventListener("click",e=>{if(e.target===modal)close()});
 form.addEventListener("submit",async e=>{e.preventDefault();const comment=field.value.trim();if(comment.length<3){alert("Përshkruaj punën e kryer.");field.focus();return}save.disabled=true;save.textContent="Duke ruajtur...";try{await updatePriorityStatus(taskId,"completed",comment);close()}catch(error){save.disabled=false;save.textContent="Ruaj dhe përfundo";alert(error.message||"Komenti nuk u ruajt.")}});
 field.focus();
}

function shell(title,desc,action=""){return '<div class="pagehead"><div><h1>'+title+'</h1><div class="muted">'+desc+'</div></div>'+action+'</div>'}
function stat(label,value,sub="",detailKey=""){
 if(!detailKey)return '<div class="card"><div class="statlabel">'+label+'</div><div class="stat">'+value+'</div><div class="small muted">'+sub+'</div></div>';
 return '<button type="button" class="card stat-card" aria-label="Hap detajet: '+esc(label)+'" aria-expanded="'+(dashboardOpenDetail===detailKey?'true':'false')+'" onclick="toggleDashboardDetail(this.dataset.detail)" data-detail="'+detailKey+'"><div class="statlabel">'+label+'</div><div class="stat">'+value+'</div><div class="small muted">'+sub+'</div><div class="stat-hint">Shiko detajet ›</div></button>';
}
function empty(s){return '<div class="empty">'+s+'</div>'}
function pill(s){const c=s==="approved"||s===true?"green":s==="rejected"||s===false?"red":"amber";return '<span class="pill '+c+'">'+esc(s===true?"Aktiv":s===false?"Joaktiv":({pending:"Në pritje",approved:"Miratuar",rejected:"Refuzuar",active:"Aktiv",inactive:"Joaktiv",paused:"Pezulluar",completed:"Përfunduar"}[s]||s||"—"))+'</span>'}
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
function financeSummary(){
 const todayLocal=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const approved=cache.reports.filter(r=>r.status==="approved"&&(r.report_date||"").startsWith(selectedFinanceMonth)&&r.report_date<=todayLocal);
 const ids=new Set(approved.map(r=>r.id));
 const daily={};
 let primary=0,drop=0,unpriced=0;
 for(const r of approved){if(r.report_date&&!daily[r.report_date])daily[r.report_date]={primary:0,drop:0,unpriced:0}}
 for(const item of cache.items.filter(i=>ids.has(i.report_id))){
  const report=approved.find(r=>r.id===item.report_id);
  const p=cache.positions.find(x=>x.id===item.position_id);
  const price=item.unit_price==null?null:Number(item.unit_price);
  if(price===null||!Number.isFinite(price)){unpriced++;if(report?.report_date)daily[report.report_date].unpriced++;continue}
  const amount=Number(item.quantity||0)*price;
  if(isDropPosition(p)){drop+=amount;if(report?.report_date)daily[report.report_date].drop+=amount}
  else{primary+=amount;if(report?.report_date)daily[report.report_date].primary+=amount}
 }
 const [financeYear,financeMonth]=selectedFinanceMonth.split("-").map(Number);
 const currentMonthKey=todayLocal.slice(0,7),daysInMonth=new Date(Date.UTC(financeYear,financeMonth,0)).getUTCDate();
 const maxDay=selectedFinanceMonth<currentMonthKey?daysInMonth:selectedFinanceMonth===currentMonthKey?Number(todayLocal.slice(8,10)):0;
 let actualWorkingDays=0,forecastWorkingDays=0;
 for(let day=1;day<=daysInMonth;day++){
  const date=new Date(Date.UTC(financeYear,financeMonth-1,day)),weekday=date.getUTCDay(),key=selectedFinanceMonth+"-"+String(day).padStart(2,"0");
  if(weekday>=1&&weekday<=5){if(day<=maxDay)actualWorkingDays++;else forecastWorkingDays++}
  if(day<=maxDay&&!daily[key])daily[key]={primary:0,drop:0,unpriced:0};
 }
 const dates=Object.keys(daily).sort();
 const gross=primary+drop,vat=gross*18/118,net=gross-vat,deduction=net*.20,after=net-deduction;
 const expenses=actualWorkingDays*500,balance=after-expenses;
 const forecastExpenses=forecastWorkingDays*500,projectedBalance=balance-forecastExpenses;
 const euro=n=>n.toLocaleString("sq-AL",{style:"currency",currency:"EUR"});
 const dailyRows=dates.map(date=>{
  const d=daily[date],g=d.primary+d.drop,v=g*18/118,n=g-v,cut=n*.20,day=new Date(date+"T00:00:00Z").getUTCDay(),cost=day>=1&&day<=5&&Number(date.slice(8,10))<=maxDay?500:0,bal=n-cut-cost;
  return '<tr><td>'+date+'</td><td>'+euro(d.primary)+'</td><td>'+euro(d.drop)+'</td><td>'+euro(g)+'</td><td>'+euro(v)+'</td><td>'+euro(cut)+'</td><td>'+euro(cost)+'</td><td><b>'+euro(bal)+'</b></td></tr>';
 }).join("");
 return '<div class="card"><div class="row" style="justify-content:space-between"><div><h3>Raporti financiar mujor</h3><p class="small muted">Realizimet dhe shpenzimet reale deri në datën e sotme; parashikimi paraqitet veçmas.</p></div><div class="field" style="min-width:170px"><label>Muaji i raportit</label><input type="month" value="'+selectedFinanceMonth+'" onchange="setFinanceMonth(this.value)"></div></div>'+
 '<div class="grid">'+stat("Zgjerimi i rrjetit",euro(primary),"Pa instalimet Drop")+
 stat("Instalimet Drop",euro(drop),"Të ndara nga rrjeti primar")+
 stat("Bruto gjithsej",euro(gross),"Vlera me TVSH")+
 stat("TVSH (18/118)",euro(vat),"Pjesa e TVSH-së")+
 stat("Pa TVSH",euro(net),"Bruto minus TVSH")+
 stat("Zbritja e marrëveshjes (20%)",euro(deduction),"Mbi vlerën pa TVSH")+
 stat("Pas zbritjes",euro(after),"Të hyrat pas marrëveshjes")+
 stat("Shpenzimet reale",euro(expenses),actualWorkingDays+" ditë pune të kaluara × 500 €")+
 stat("Bilanci real",euro(balance),"Deri më "+todayLocal)+
 stat("Shpenzime të parashikuara",euro(forecastExpenses),forecastWorkingDays+" ditë pune të mbetura × 500 €")+
 stat("Bilanci i parashikuar",euro(projectedBalance),"Nëse realizohen shpenzimet e planifikuara")+'</div>'+
 (unpriced?'<div class="notice">Kujdes: '+unpriced+' pozicione të miratuara nuk kanë çmim të caktuar dhe nuk janë përfshirë në të hyra.</div>':"")+
 '<h3>Detajet ditore</h3><div class="tablewrap">'+(dates.length?'<table><thead><tr><th>Data</th><th>Rrjeti primar</th><th>Drop</th><th>Bruto</th><th>TVSH</th><th>Zbritja 20%</th><th>Shpenzime reale</th><th>Bilanci ditor</th></tr></thead><tbody>'+dailyRows+'</tbody></table>':empty("Nuk ka raporte të miratuara për këtë muaj."))+'</div>'+
 '<div class="small muted" style="margin-top:12px">Shpenzimet reale llogariten vetëm për ditët e punës që kanë kaluar deri në datën lokale. Shpenzimet e ditëve të mbetura shfaqen veçmas si parashikim; fundjavat nuk llogariten. Raportet e datave të ardhshme nuk përfshihen në realizimet.</div></div>';
}

function performanceAnalyticsHtml(){
 if(!admin())return "";
 const now=new Date(),monthStart=new Date(now.getFullYear(),now.getMonth(),1),nextMonth=new Date(now.getFullYear(),now.getMonth()+1,1);
 const monthKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
 const startKey=monthKey(monthStart),endKey=monthKey(nextMonth);
 const reports=(cache.reports||[]).filter(r=>r.status==="approved"&&String(r.report_date||"").slice(0,7)>=startKey&&String(r.report_date||"").slice(0,7)<endKey);
 const reportIds=new Set(reports.map(r=>r.id));
 const items=(cache.items||[]).filter(i=>reportIds.has(i.report_id));
 const workerCounts={};
 reports.forEach(r=>{workerCounts[r.worker_id]=(workerCounts[r.worker_id]||0)+1});
 const workers=Object.entries(workerCounts).map(([id,count])=>({name:(cache.profiles||[]).find(p=>p.id===id)?.full_name||"Punëtor",count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"sq")).slice(0,5);
 const positionTotals={};
 items.forEach(i=>{const p=(cache.positions||[]).find(x=>x.id===i.position_id);const name=p?.name||i.description||"Pozicion pa emër";const unit=i.unit||p?.unit||"njësi";const key=name+"|"+unit;positionTotals[key]??={name,unit,quantity:0};positionTotals[key].quantity+=Number(i.quantity)||0});
 const positions=Object.values(positionTotals).sort((a,b)=>b.quantity-a.quantity).slice(0,5);
 const projectsById=new Map((cache.projects||[]).map(p=>[p.id,p]));
 const projectStats=new Map(),locationStats=new Map();
 reports.forEach(r=>{
  const p=projectsById.get(r.project_id),projectName=p?.name||"Pa projekt të lidhur",location=p?.location||"Lokacion i pacaktuar";
  const add=(map,key)=>{if(!map.has(key))map.set(key,{name:key,reports:0,workers:new Set(),items:0});const x=map.get(key);x.reports++;if(r.worker_id)x.workers.add(r.worker_id);x.items+=items.filter(i=>i.report_id===r.id).length};
  add(projectStats,projectName);add(locationStats,location);
 });
 const projectRows=[...projectStats.values()].sort((a,b)=>b.reports-a.reports||a.name.localeCompare(b.name,"sq")).slice(0,6);
 const locationRows=[...locationStats.values()].sort((a,b)=>b.reports-a.reports||a.name.localeCompare(b.name,"sq")).slice(0,6);
 const fmt=n=>new Intl.NumberFormat("sq-AL",{maximumFractionDigits:2}).format(n);
 const workerRows=workers.length?workers.map(w=>'<div class="row" style="justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line)"><span>'+esc(w.name)+'</span><b>'+w.count+' raporte</b></div>').join(""):'<div class="small muted">Nuk ka raporte të miratuara.</div>';
 const positionRows=positions.length?'<div class="tablewrap"><table><thead><tr><th>Pozicioni</th><th>Sasia</th></tr></thead><tbody>'+positions.map(p=>'<tr><td>'+esc(p.name)+'</td><td><b>'+fmt(p.quantity)+' '+esc(p.unit)+'</b></td></tr>').join("")+'</tbody></table></div>':'<div class="small muted">Nuk ka pozicione të regjistruara në këtë periudhë.</div>';
 const groupedRows=rows=>rows.length?'<div class="tablewrap"><table><thead><tr><th>Emri</th><th>Raporte</th><th>Punëtorë</th><th>Pozicione</th></tr></thead><tbody>'+rows.map(x=>'<tr><td><b>'+esc(x.name)+'</b></td><td>'+x.reports+'</td><td>'+x.workers.size+'</td><td>'+x.items+'</td></tr>').join("")+'</tbody></table></div>':'<div class="small muted">Nuk ka të dhëna për këtë muaj.</div>';
 return '<section class="card" id="performanceAnalytics"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">📊 Performance Analytics</h3><span class="pill">Vetëm drejtori</span></div><p class="small muted">Realizimet e miratuara · '+esc(startKey)+' · Përditësohet me rifreskimin e EVO</p><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0"><div class="stat"><b>'+reports.length+'</b><span>Raporte të miratuara</span></div><div class="stat"><b>'+new Set(reports.map(r=>r.worker_id)).size+'</b><span>Punëtorë aktivë në raporte</span></div><div class="stat"><b>'+items.length+'</b><span>Pozicione të regjistruara</span></div></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:14px"><div><h4>👷 Raporte sipas punëtorit</h4>'+workerRows+'</div><div><h4>🛠️ Pozicionet kryesore</h4>'+positionRows+'</div></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;margin-top:14px"><div><h4>📁 Realizimet sipas projektit</h4>'+groupedRows(projectRows)+'</div><div><h4>📍 Realizimet sipas lokacionit</h4>'+groupedRows(locationRows)+'</div></div><p class="small muted" style="margin-bottom:0">Shfaqen vetëm raportet me status “approved”. Sasitë nuk përzihen me njëra-tjetrën në një total, sepse pozicionet kanë njësi të ndryshme. Projektet dhe lokacionet merren nga projekti i lidhur me raportin. Ky panel nuk ndryshon pagesat, çmimet apo llogaritjet financiare.</p></section>';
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
 const v=$("view");v.innerHTML=shell("Rahovica – Zgjerimi GPON","Raporte të veçanta nga terreni · Aprovim administrativ · Kolaudim final");
 try{
  const data=await gponApi({action:"list"}),reports=data.reports||[],positions=data.positions||[];
  const statuses={submitted:"Në pritje",approved:"Aprovuar",returned:"Kthyer për korrigjim"};
  const quantitySummary=new Map();
  for(const report of reports){
   if(!["submitted","approved"].includes(report.status))continue;
   for(const item of report.evo_gpon_report_items||[]){
    const name=String(item.position_name||"").trim(),unit=String(item.unit||"").trim(),category=String(item.category||"").trim();
    const key=[name.toLocaleLowerCase("sq-AL").replace(/\s+/g," "),category.toLocaleLowerCase("sq-AL").replace(/\s+/g," "),unit.toLocaleLowerCase("sq-AL")].join("|");
    const line=quantitySummary.get(key)||{name,category,unit,reported:0,approved:0,value:0,missingPrice:false,reports:new Set()};
    line.reported+=Number(item.quantity)||0;
    if(report.status==="approved"){
     const approved=Number(item.approved_quantity??0)||0,price=item.approved_unit_price??item.unit_price;
     line.approved+=approved;
     if(approved>0){if(price==null||price==="")line.missingPrice=true;else line.value+=approved*(Number(price)||0);}
    }
    line.reports.add(report.id);
    quantitySummary.set(key,line);
   }
  }
  const summaryRows=[...quantitySummary.values()].sort((x,y)=>(x.category||"").localeCompare(y.category||"","sq")||x.name.localeCompare(y.name,"sq"));
  const fmtQty=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  let html='<div class="grid"><div class="card"><div class="stat">'+reports.length+'</div><div class="statlabel">Raporte të dorëzuara</div></div><div class="card"><div class="stat">'+reports.filter(x=>x.status==="submitted").length+'</div><div class="statlabel">Në pritje të aprovimit</div></div><div class="card"><div class="stat">'+reports.filter(x=>x.status==="approved").length+'</div><div class="statlabel">Të aprovuara</div></div><div class="card"><div class="stat">'+(data.finalization?"Përfunduar":"Në vazhdim")+'</div><div class="statlabel">Kolaudimi final</div></div></div>';
  if(admin()){
   const approvedPositionCount=summaryRows.filter(x=>x.approved>0).length;
   html+='<div class="card gpon-position-summary"><h3>Përmbledhja totale e punimeve sipas pozicionit</h3><p class="muted">Sasitë mblidhen sipas përshkrimit, kategorisë dhe njësisë. Raportet e kthyera për korrigjim nuk përfshihen. Njësitë e ndryshme nuk mblidhen në një total të vetëm.</p><div class="grid gpon-summary-stats"><div class="card"><div class="stat">'+summaryRows.length+'</div><div class="statlabel">Pozicione të evidentuara</div></div><div class="card"><div class="stat">'+approvedPositionCount+'</div><div class="statlabel">Pozicione me sasi të aprovuar</div></div></div>';
   if(summaryRows.length){
    html+='<div class="tablewrap gpon-summary-table"><table class="gpon-summary-grid"><thead><tr><th>Përshkrimi i pozicionit</th><th>Kategoria</th><th>Njësia</th><th>Sasia totale e raportuar</th><th>Sasia e aprovuar</th><th>Vlera e aprovuar (€)</th><th>Raporte</th></tr></thead><tbody>';
    for(const x of summaryRows)html+='<tr><td data-label="Pozicioni"><b>'+esc(x.name)+'</b></td><td data-label="Kategoria">'+esc(x.category||"—")+'</td><td data-label="Njësia">'+esc(x.unit)+'</td><td data-label="Sasia e raportuar">'+fmtQty(x.reported)+'</td><td data-label="Sasia e aprovuar"><b>'+fmtQty(x.approved)+'</b></td><td data-label="Vlera e aprovuar (€)">'+(x.missingPrice?'Çmimi mungon':x.value.toLocaleString('sq-AL',{minimumFractionDigits:2,maximumFractionDigits:2}))+'</td><td data-label="Raporte">'+x.reports.size+'</td></tr>';
    html+='</tbody></table></div>';
   }else html+='<p class="muted">Sasitë do të shfaqen pasi të dorëzohet raporti i parë.</p>';
   html+='</div>';
  }
  if(!admin()){
   html+='<div class="card"><h3>Dërgo raportin e realizimit</h3><p class="muted">Raporti regjistrohet me emrin tënd dhe i dërgohet administratorit për aprovim.</p><form id="gponReportForm"><div class="formgrid"><div class="field"><label>Data e punimeve</label><input name="report_date" type="date" required value="'+new Date().toISOString().slice(0,10)+'"></div><div class="field"><label>Lokacioni / fshati</label><input name="location" placeholder="Rahovicë, Talinoc, Sazli..." required></div><div class="field full"><label>Vërejtje</label><textarea name="description" placeholder="Shënime për punimet..."></textarea></div></div><div id="gponItemRows"></div><div class="row"><button type="button" id="gponAddItem">+ Shto pozicion</button><button type="submit" class="primary">Dërgo raportin si të dorëzuar</button></div><div id="gponFormMsg"></div></form></div>';
  }else{
   html+='<div class="card"><h3>Kontrolli i raporteve</h3><p class="muted">Mund t’i aprovosh të gjitha sasitë ose t’i ndryshosh para aprovimit. Raportet e aprovuara ruhen të pandryshueshme.</p></div>';
  }
  if(data.finalization&&admin())html+='<div class="card"><h3>Kolaudimi final është krijuar</h3><p class="muted">Raporte të përfshira: '+data.finalization.report_count+' · '+new Date(data.finalization.finalized_at).toLocaleString("sq-AL")+'</p><button type="button" class="primary" id="gponExport">Eksporto Excel – UB 21</button></div>';
  else if(admin())html+='<div class="card"><h3>Kolaudimi final</h3><p class="muted">Butoni aktivizohet vetëm kur të gjitha raportet janë aprovuar. Krijon një përmbledhje të vetme, pa dublikuar raportet.</p><button type="button" class="primary" id="gponFinalize" '+(!reports.length||reports.some(x=>x.status!=="approved")?"disabled":"")+'>Kryej kolaudimin final me një klikim</button><div id="gponFinalizeMsg"></div></div>';
  html+='<div class="card"><h3>Raportet e Arianitit dhe ekipit</h3>';
  if(!reports.length)html+='<p class="muted">Ende nuk ka raporte të dorëzuara.</p>';
  for(const r of reports){
   html+='<article class="card" style="margin:12px 0"><div class="row" style="justify-content:space-between"><div><b>'+esc(r.submitter_name)+'</b><div class="muted small">'+esc(r.report_date)+' · '+esc(r.location||"Lokacion i papërcaktuar")+'</div></div><span class="pill '+(r.status==="approved"?"green":r.status==="returned"?"red":"amber")+'">'+statuses[r.status]+'</span></div><p>'+esc(r.description||"")+'</p><div class="tablewrap"><table><thead><tr><th>Pozicioni / Burimi</th><th>Njësia</th><th>Sasia raportuar</th><th>Sasia e ofruar</th><th>Sasia e aprovuar</th><th>Çmimi</th></tr></thead><tbody>';
   for(const it of r.evo_gpon_report_items||[])html+='<tr><td><b>'+esc(it.position_code?it.position_code+" · ":"")+esc(it.position_name)+'</b><div class="small muted" style="max-width:420px;white-space:normal">'+esc(it.note||"")+'</div></td><td>'+esc(it.unit)+'</td><td>'+Number(it.quantity)+'</td><td>'+(admin()&&r.status!=="approved"?'<input type="number" min="0" step="0.001" value="'+(it.offered_quantity??"")+'" data-gpon-offered="'+it.id+'" style="min-width:100px">':(it.offered_quantity??"—"))+'</td><td>'+(admin()&&r.status!=="approved"?'<input type="number" min="0" step="0.001" value="'+Number(it.approved_quantity??it.quantity)+'" data-gpon-qty="'+it.id+'" style="min-width:100px">':Number(it.approved_quantity??it.quantity))+'</td><td>'+(admin()&&r.status!=="approved"?'<input type="number" min="0" step="0.0001" value="'+(it.approved_unit_price??it.unit_price??"")+'" data-gpon-price="'+it.id+'" style="min-width:90px">':(it.approved_unit_price??it.unit_price??"—"))+'</td></tr>';
   html+='</tbody></table></div>';
   if(admin()&&r.status!=="approved")html+='<div class="row" style="margin-top:12px"><button type="button" class="primary" data-gpon-approve="'+r.id+'">Aprovo raportin</button><button type="button" data-gpon-return="'+r.id+'">Kthe për korrigjim</button></div>';
   if(r.review_note)html+='<p class="notice">'+esc(r.review_note)+'</p>';
   html+='</article>';
  }
  html+='</div>';v.insertAdjacentHTML("beforeend",html);
  if(!admin()){
   const list=$("gponItemRows"),add=()=>{const row=document.createElement("div");row.className="card";row.style.margin="10px 0";row.innerHTML='<div class="formgrid"><div class="field"><label>Pozicioni</label><select class="gpon-position"><option value="">Zgjedh nga katalogu ose shkruaj vetë</option>'+positions.map(p=>'<option value="'+esc(p.id)+'" data-code="'+esc(p.code||"")+'" data-name="'+esc(p.name)+'" data-cat="'+esc(p.category||"")+'" data-unit="'+esc(p.unit)+'">'+esc((p.code?p.code+" · ":"")+p.name)+'</option>').join("")+'</select><input class="gpon-custom-name" placeholder="Pozicion tjetër (nëse nuk gjendet)"></div><div class="field"><label>Sasia e realizuar</label><input class="gpon-quantity" type="number" min="0.001" step="0.001" required></div><div class="field"><label>Njësia</label><input class="gpon-unit" value="copë" required></div><div class="field"><label>Kategoria</label><input class="gpon-category" placeholder="Kabllo, xhunta, spajsime..."></div></div><button type="button" class="danger gpon-remove">Hiq pozicionin</button>';list.appendChild(row);
    row.querySelector(".gpon-position").onchange=e=>{const o=e.target.selectedOptions[0];if(o.value){row.querySelector(".gpon-custom-name").value="";row.querySelector(".gpon-unit").value=o.dataset.unit||"copë";row.querySelector(".gpon-category").value=o.dataset.cat||"";}};
    row.querySelector(".gpon-remove").onclick=()=>row.remove();
   };
   $("gponAddItem").onclick=add;add();
   $("gponReportForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,items=[...list.children].map(row=>{const o=row.querySelector(".gpon-position").selectedOptions[0],custom=row.querySelector(".gpon-custom-name").value.trim();return {position_id:o?.value||null,position_code:o?.dataset.code||"",position_name:custom||o?.dataset.name||"",unit:row.querySelector(".gpon-unit").value.trim(),category:row.querySelector(".gpon-category").value.trim(),quantity:Number(row.querySelector(".gpon-quantity").value)}});if(items.some(x=>!x.position_name||!x.unit||!x.quantity)){ $("gponFormMsg").innerHTML=msg("Plotëso të gjitha pozicionet dhe sasitë.","error");return;}const b=form.querySelector('button[type="submit"]');b.disabled=true;try{const fd=new FormData(form);await gponApi({action:"submit",report_date:fd.get("report_date"),location:fd.get("location"),description:fd.get("description"),items});$("gponFormMsg").innerHTML=msg("Raporti u dërgua me sukses për aprovim.");await renderGponPage();}catch(err){$("gponFormMsg").innerHTML=msg(err.message,"error");}finally{b.disabled=false;}};
  }
  if(admin()){
   document.querySelectorAll("[data-gpon-approve]").forEach(b=>b.onclick=async()=>{if(!confirm("A t’i aprovosh sasitë e këtij raporti?"))return;b.disabled=true;try{const card=b.closest("article"),items=[...card.querySelectorAll("[data-gpon-qty]")].map(x=>({id:x.dataset.gponQty,approved_quantity:Number(x.value),offered_quantity:card.querySelector(`[data-gpon-offered="${x.dataset.gponQty}"]`)?.value??"",approved_unit_price:card.querySelector(`[data-gpon-price="${x.dataset.gponQty}"]`)?.value??""}));await gponApi({action:"review",report_id:b.dataset.gponApprove,status:"approved",items});await renderGponPage();}catch(e){alert(e.message);b.disabled=false;}});
   document.querySelectorAll("[data-gpon-return]").forEach(b=>b.onclick=async()=>{const note=prompt("Arsyeja e kthimit për korrigjim:");if(!note?.trim())return;try{await gponApi({action:"review",report_id:b.dataset.gponReturn,status:"returned",note});await renderGponPage();}catch(e){alert(e.message);}});
   const fin=$("gponFinalize");if(fin)fin.onclick=async()=>{if(!confirm("Konfirmo kolaudimin final të të gjitha raporteve të aprovuara? Ky veprim krijon snapshot final."))return;fin.disabled=true;try{await gponApi({action:"finalize"});await renderGponPage();}catch(e){$("gponFinalizeMsg").innerHTML=msg(e.message,"error");fin.disabled=false;}};
   const ex=$("gponExport");if(ex)ex.onclick=async()=>{try{const blob=await gponApi({action:"export"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Rahovica-GPON-Kolaudimi.xlsx";a.click();URL.revokeObjectURL(url);}catch(e){alert(e.message);}};
  }
 }catch(e){v.insertAdjacentHTML("beforeend",msg(e.message,"error"));}
}

async function render(){
 if(!profile)return;const v=$("view");
 if(page==="dashboard"){
  const mine=cache.reports.filter(r=>admin()||r.worker_id===session.user.id);
  v.innerHTML=shell("Përmbledhje","Gjendja aktuale e EVO",admin()?'<button id="evoResetReportsBtn" class="danger" onclick="resetWorkReports()">Mbyll muajin & Reset punimet</button>':"")+
   '<div class="grid">'+stat("Projekte aktive",cache.projects.filter(x=>x.status==="active").length,"Projektet e regjistruara",admin()?"projects":"")+
   (admin()?stat("Pozicione në katalog",cache.positions.filter(x=>x.is_active!==false).length,"Katalogu qendror","positions"):"")+
   stat(admin()?"Punëtorë":"Raportet e mia",admin()?cache.profiles.filter(x=>x.role==="worker").length:mine.length,admin()?"Llogari punëtorësh":"Raportet e dërguara")+
   (admin()?stat("Raporte në pritje",cache.reports.filter(r=>r.status==="pending").length,"Kërkojnë shqyrtim","reports"):"")+'</div>'+(admin()?performanceAnalyticsHtml():"")+dashboardDetailHtml()+
   '<div class="card"><h3>Mirë se erdhe, '+esc(profile.full_name||session.user.email)+'</h3><p class="muted">'+(admin()?"Menaxho projektet, katalogun, punëtorët dhe miratimin e raporteve.":"Zgjidh projektin dhe pozicionet e realizuara për raportin ditor.")+'</p><button class="primary" onclick="go(\'reports\')">Hap raportet e punës</button></div>'+

   '<div id="directorNoticesPanel"></div>'+
   (!admin()?workerPriorityPanelHtml():"")+
   "";
  if(dashboardRefreshTimer)clearInterval(dashboardRefreshTimer);
  // Keep dashboard counters and recent reports fresh without a duplicate inbox card.
  if(admin())dashboardRefreshTimer=setInterval(()=>{if(page==="dashboard"&&!$("directorNoticeCreate"))refresh().catch(e=>console.error("[EVO dashboard refresh]",e))},30000);
  if(!admin())bindPriorityTaskToggles(v);
  loadDirectorNotices();
 }else if(page==="priorities"){
  renderPriorityTasks();
 }else if(page==="installations"){
  renderInstallations();
 }else if(page==="materials"){
  renderMaterialManagement();
 }else if(page==="earth"){
  await renderEvoEarth();
 }else if(page==="gpon"){
  await renderGponPage();
 }else if(page==="projects"){
  v.innerHTML=shell("Projektet","Projektet ku regjistrohen realizimet ditore.",admin()?'<button class="primary" onclick="formProject()">+ Projekt i ri</button>':"")+
   (admin()?'<div id="projectform"></div>':"")+'<div class="card tablewrap">'+projectTable()+'</div><div id="projectWorkPanel"></div>';
 }else if(page==="positions"){
  v.innerHTML=shell("Katalogu i pozicioneve","Katalog qendror me kode, njësi dhe çmime të menaxhuara në sistem.",admin()?'<button class="primary" onclick="formPosition()">+ Shto pozicion</button>':"")+
   (admin()?'<div id="positionform"></div>':"")+'<div class="card"><div class="field" style="max-width:480px;margin-bottom:14px"><label for="positionSearch">Kërko pozicionin</label><input id="positionSearch" type="search" placeholder="Shkruaj shkronjën e parë ose emrin..." oninput="filterPositions(this.value)" autocomplete="off"></div><div class="tablewrap position-catalog-wrap">'+positionTable()+'</div></div>';
  if(admin())v.insertAdjacentHTML("beforeend",'<details class="card" style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">Katalogu LOT 4 – Ferizaj (188 pozicione)</summary><div id="lot4CatalogBody" style="margin-top:12px"><p class="muted">Hape katalogun për ta ngarkuar.</p></div></details>');
  if(admin())loadLot4Catalog();
 }else if(page==="workers"){
  if(!admin()){v.innerHTML=msg("Nuk keni leje për këtë faqe.","error");return}
  v.innerHTML=shell("Punëtorët","Lista e plotë e punëtorëve aktivë dhe joaktivë. Mund t’i shtosh, ndryshosh ose çaktivizosh.",'<div class="row"><button type="button" id="workerRefreshBtn">↻ Rifresko listën</button><button type="button" class="primary" id="workerRegisterBtn">+ Regjistro punëtor</button></div>')+
   '<div id="workerform"></div><div class="card worker-card">'+workerTable()+'</div>';
  $("workerRegisterBtn").addEventListener("click",()=>formWorker());
  $("workerRefreshBtn").addEventListener("click",async()=>{await refresh();go("workers")});
 }else if(page==="reports"){
  v.innerHTML=shell(admin()?"Arkivi i raporteve ditore":"Raportet e punës",admin()?"Kërko raportet sipas datës, punëtorit ose projektit. Historiku ruhet dhe nuk zë panelin kryesor.":"Regjistro realizimet ditore. Pas dërgimit, raporti kalon te administratori.",admin()?'<div class="row"><button class="primary" onclick="formReport()">+ Raport i ri</button><button class="danger" onclick="resetWorkReports()">Reset punimet</button></div>':'<button class="primary" onclick="formReport()">+ Raport i ri</button>')+
   '<div id="reportform"></div>'+(admin()?reportArchiveHtml():'<div class="card"><h3>Raportet e dërguara</h3><p class="muted">Raportet e konfirmuara dërgohen te administratori. Për historikun dhe miratimin, kontakto administratorin.</p></div>');
  if(admin())renderReportArchive();
 }else if(page==="finances"){
  if(!admin()){v.innerHTML=msg("Raporti financiar është vetëm për administratorin.","error");return}
  v.innerHTML=shell("Raporti financiar","Përmbledhja mujore e të hyrave, TVSH-së, marrëveshjes dhe shpenzimeve.")+financeSummary();

 }
}


let gponExpansionRecords=[];
async function openGponExpansion(projectId){
 if(!admin()){alert("Evidenca e zgjerimit GPON është vetëm për administratorin.");return}
 const root=$("projectWorkPanel"),project=cache.projects.find(p=>p.id===projectId);
 if(!root||!project)return;
 root.innerHTML='<div class="card"><p class="muted">Duke ngarkuar evidencën GPON…</p></div>';
 try{
  const {data,error}=await db.from("evo_gpon_expansion_records").select("*").eq("project_id",projectId).order("work_date",{ascending:false}).order("category",{ascending:true});
  if(error)throw error;
  gponExpansionRecords=data||[];
  const labels={cable:"Kabllo",joint:"Xhunta",splice:"Spajsim",fdb:"FDB",ftb:"FTB",splitter:"Splitter",infrastructure:"Infrastrukturë"};
  const statuses={completed:"E kryer",pending:"Në pritje",verify:"Për verifikim"};
  const done=gponExpansionRecords.filter(x=>x.status==="completed");
  const meters=done.filter(x=>x.category==="cable"&&x.unit==="m").reduce((n,x)=>n+Number(x.quantity||0),0);
  const joints=done.filter(x=>x.category==="joint").reduce((n,x)=>n+Number(x.quantity||0),0);
  const fibers=done.filter(x=>x.category==="splice").reduce((n,x)=>n+Number(x.quantity||0),0);
  const ftbs=done.filter(x=>x.category==="ftb").reduce((n,x)=>n+Number(x.quantity||0),0);
  const fdbs=done.filter(x=>x.category==="fdb").reduce((n,x)=>n+Number(x.quantity||0),0);
  const pending=gponExpansionRecords.filter(x=>x.status!=="completed").length;
  const fmt=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  root.innerHTML=
   '<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><div><h2 style="margin:0">Rahovica – Zgjerimi GPON</h2><p class="small muted" style="margin:6px 0 0">Evidencë e rrjetit GPON · vetëm punime infrastrukture dhe rrjeti</p></div><button type="button" onclick="go(\'projects\')">Kthehu te projektet</button></div>'+
   '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));margin-top:16px">'+
   '<div class="card" style="margin:0"><div class="small muted">Metrazh kabllosh i raportuar</div><h2>'+fmt(meters)+' m</h2><div class="small muted">Shuma e rreshtave të kryer; jo domosdoshmërisht trase unike</div></div>'+
   '<div class="card" style="margin:0"><div class="small muted">Xhunta</div><h2>'+fmt(joints)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">Fije të spajsuara</div><h2>'+fmt(fibers)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">FTB 1x8</div><h2>'+fmt(ftbs)+'</h2></div>'+
   '<div class="card" style="margin:0"><div class="small muted">FDB të konfirmuara</div><h2>'+fmt(fdbs)+'</h2></div>'+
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
 }catch(error){
  root.innerHTML='<div class="card">'+msg("Evidenca GPON nuk u ngarkua: "+(error?.message||String(error)),"error")+'<button type="button" onclick="openGponExpansion(\''+projectId+'\')">Provo përsëri</button></div>';
 }
}

async function openProjectWork(projectId){
 const root=$("projectWorkPanel"),project=cache.projects.find(p=>p.id===projectId);if(!root||!project)return;
 if(String(project.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon")){return go("gpon");}
 root.innerHTML='<div class="card"><p class="muted">Duke ngarkuar pozicionet…</p></div>';
 try{
  const [a,b]=await Promise.all([db.from("project_positions").select("*").eq("project_id",projectId).order("sort_order"),db.from("project_work_entries").select("*").eq("project_id",projectId).order("work_date",{ascending:false})]);if(a.error)throw a.error;if(b.error)throw b.error;
  const ps=a.data||[],es=b.data||[];let prices=[];if(admin()&&ps.length){const x=await db.from("project_position_prices").select("*").in("project_position_id",ps.map(p=>p.id));if(x.error)throw x.error;prices=x.data||[]}
  const pm=new Map(prices.map(x=>[x.project_position_id,x])),active=ps.filter(p=>p.is_active!==false),fmt=n=>Number(n||0).toLocaleString("sq-AL",{maximumFractionDigits:3});
  root.innerHTML='<div class="card"><h3>'+esc(project.name)+' · Pozicionet</h3><div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th><th>Sasia</th>'+(admin()?"<th>Çmimi</th><th>Veprime</th>":"")+'</tr></thead><tbody>'+ps.map(p=>'<tr><td>'+esc(p.code||"—")+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.category||"—")+'</td><td>'+esc(p.unit||"—")+'</td><td>'+fmt(p.planned_quantity)+'</td>'+(admin()?'<td>'+fmt(pm.get(p.id)?.unit_price)+' €</td><td><button onclick="editProjectPosition(\''+p.id+'\')">Ndrysho</button> <button class="danger" onclick="deactivateProjectPosition(\''+p.id+'\')">Hiq</button></td>':"")+'</tr>').join("")+'</tbody></table></div></div>';
  if(admin())root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Shto pozicion</h3><form id="projectPosForm" class="formgrid"><div class="field"><label>Kodi</label><input name="code"></div><div class="field"><label>Pozicioni *</label><input name="name" required></div><div class="field"><label>Kategoria</label><input name="category"></div><div class="field"><label>Njësia</label><input name="unit" value="cope"></div><div class="field"><label>Sasia e planifikuar</label><input name="qty" type="number" min="0" step=".001"></div><div class="field"><label>Çmimi për njësi (€)</label><input name="price" type="number" min="0" step=".0001" value="0"></div><button class="primary">Ruaj pozicionin</button></form><div class="row"><button onclick="importLot4ToProject(\''+projectId+'\')">Importo katalogun LOT 4</button><button onclick="exportProjectCollation(\''+projectId+'\')">Eksporto Excel (.xlsx)</button></div></div>');
  if(!admin()&&project.status==="active"&&active.length)root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Regjistro punën e kryer</h3><form id="projectEntryForm" class="formgrid"><div class="field full"><label>Pozicioni</label><select name="position" required>'+active.map(p=>'<option value="'+p.id+'">'+esc((p.code?p.code+" · ":"")+p.name+" ("+(p.unit||"cope")+")")+'</option>').join("")+'</select></div><div class="field"><label>Sasia</label><input name="quantity" type="number" min=".001" step=".001" required></div><div class="field"><label>Lokacioni / objekti</label><input name="location"></div><div class="field full"><label>Shënim</label><textarea name="note"></textarea></div><button class="primary">Dërgo realizimin</button></form></div>');
  const total=es.reduce((n,e)=>n+(pm.has(e.project_position_id)?Number(e.quantity)*Number(pm.get(e.project_position_id).unit_price):0),0);
  root.insertAdjacentHTML("beforeend",'<div class="card"><h3>Realizimet e regjistruara</h3>'+(admin()?'<b>Vlera totale: '+total.toFixed(2)+' €</b>':"")+'<div class="tablewrap"><table><thead><tr><th>Data</th><th>Pozicioni</th><th>Sasia</th><th>Lokacioni</th><th>Punëtori</th><th>Shënim</th>'+(admin()?"<th>Çmimi</th><th>Vlera</th>":"")+'</tr></thead><tbody>'+es.map(e=>{const p=ps.find(x=>x.id===e.project_position_id),w=cache.profiles.find(x=>x.id===e.worker_id),price=pm.get(e.project_position_id);return '<tr><td>'+esc(e.work_date)+'</td><td>'+esc(p?.name||"—")+'</td><td>'+fmt(e.quantity)+' '+esc(p?.unit||"")+'</td><td>'+esc(e.location||"—")+'</td><td>'+esc(w?.full_name||w?.email||"Punëtor")+'</td><td>'+esc(e.note||"—")+'</td>'+(admin()?'<td>'+fmt(price?.unit_price)+' €</td><td>'+(price?(Number(e.quantity)*Number(price.unit_price)).toFixed(2)+" €":"—")+'</td>':"")+'</tr>'}).join("")+'</tbody></table></div></div>');
  if(admin())$("projectPosForm").onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget),name=String(d.get("name")||"").trim(),qtyRaw=String(d.get("qty")||"").trim(),priceRaw=String(d.get("price")||"0").trim(),qty=qtyRaw===""?null:Number(qtyRaw),price=Number(priceRaw);if(name.length<2||(qty!==null&&(!Number.isFinite(qty)||qty<0))||!Number.isFinite(price)||price<0){alert("Kontrollo përshkrimin, sasinë dhe çmimin. Vlerat numerike nuk mund të jenë negative.");return}let positionId=null;try{const {data,error}=await db.from("project_positions").insert({project_id:projectId,code:String(d.get("code")||"").trim()||null,name,category:String(d.get("category")||"").trim()||null,unit:String(d.get("unit")||"cope").trim()||"cope",planned_quantity:qty}).select("id").single();if(error)throw error;positionId=data.id;const {error:pe}=await db.from("project_position_prices").insert({project_position_id:positionId,unit_price:price,updated_by:session.user.id});if(pe){await db.from("project_positions").delete().eq("id",positionId);throw pe}await openProjectWork(projectId)}catch(x){alert(x.message||"Pozicioni nuk u ruajt.")}};
  if($("projectEntryForm"))$("projectEntryForm").onsubmit=async e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{const {error}=await db.from("project_work_entries").insert({project_id:projectId,project_position_id:String(d.get("position")),quantity:Number(d.get("quantity")),location:String(d.get("location")||"").trim()||null,note:String(d.get("note")||"").trim()||null});if(error)throw error;await openProjectWork(projectId);alert("Realizimi u regjistrua.")}catch(x){alert(x.message)}};
 }catch(x){root.innerHTML='<div class="card">'+msg("Gabim: "+x.message,"error")+'</div>'}
}
async function editProjectPosition(id){
 if(!admin())return;
 const {data,error}=await db.from('project_positions').select('*').eq('id',id).single();if(error){alert(error.message);return}
 const {data:oldPrice,error:priceReadError}=await db.from('project_position_prices').select('*').eq('project_position_id',id).maybeSingle();if(priceReadError){alert(priceReadError.message);return}
 const n=prompt('Përshkrimi',data.name);if(n===null)return;const q=prompt('Sasia e planifikuar',data.planned_quantity??'');if(q===null)return;const v=prompt('Çmimi për njësi (€)',oldPrice?.unit_price??'0');if(v===null)return;
 const name=n.trim(),qty=q.trim()===''?null:Number(q),price=Number(v);
 if(name.length<2||(qty!==null&&(!Number.isFinite(qty)||qty<0))||!Number.isFinite(price)||price<0){alert('Të dhënat nuk janë të vlefshme. Sasia dhe çmimi duhet të jenë numra jo negativë.');return}
 const {error:pe}=await db.from('project_position_prices').upsert({project_position_id:id,unit_price:price,updated_by:session.user.id});if(pe){alert(pe.message);return}
 const {error:ue}=await db.from('project_positions').update({name,planned_quantity:qty}).eq('id',id);
 if(ue){if(oldPrice)await db.from('project_position_prices').upsert({project_position_id:id,unit_price:oldPrice.unit_price,price_basis:oldPrice.price_basis,updated_by:oldPrice.updated_by});else await db.from('project_position_prices').delete().eq('project_position_id',id);alert(ue.message);return}
 await openProjectWork(data.project_id)
}
async function deactivateProjectPosition(id){if(!admin()||!confirm("Hiqe nga pozicionet aktive? Historiku ruhet."))return;const {data,error}=await db.from("project_positions").update({is_active:false}).eq("id",id).select("project_id").single();if(error){alert(error.message);return}await openProjectWork(data.project_id)}
async function importLot4ToProject(projectId){if(!admin())return;const target=cache.projects.find(p=>p.id===projectId);if(String(target?.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon")){alert("Katalogu LOT 4 – Ferizaj nuk importohet në projektin e zgjerimit GPON.");return;}const {data,error}=await db.from("lot4_ferizaj_catalog").select("id,code,name,category,unit,quantity,price_with_vat").order("sort_order").order("code").limit(500);if(error){alert(error.message);return}const old=await db.from("project_positions").select("code").eq("project_id",projectId);if(old.error){alert(old.error.message);return}const seen=new Set((old.data||[]).map(x=>x.code)),fresh=(data||[]).filter(x=>!seen.has(x.code));if(!fresh.length){alert("Katalogu është shtuar tashmë.");return}if(!confirm("Të shtohen "+fresh.length+" pozicione nga LOT 4?"))return;const {data:added,error:ie}=await db.from("project_positions").insert(fresh.map((x,i)=>({project_id:projectId,source_catalog_id:x.id,code:x.code,name:x.name,category:x.category,unit:x.unit||"cope",planned_quantity:x.quantity,sort_order:i}))).select("id,source_catalog_id");if(ie){alert(ie.message);return}const map=new Map(data.map(x=>[x.id,x]));const {error:pe}=await db.from("project_position_prices").insert(added.map(x=>({project_position_id:x.id,unit_price:Number(map.get(x.source_catalog_id)?.price_with_vat||0),updated_by:session.user.id})));if(pe){alert(pe.message);return}await openProjectWork(projectId);alert("U importuan "+added.length+" pozicione.")}
async function exportProjectCollation(projectId){
  if(!admin())return;
  const target=cache.projects.find(p=>p.id===projectId);if(String(target?.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon")){alert("Për GPON përdor kolaudimin e veçantë GPON.");return;}
  try{
   const {data:p,error}=await db.from("projects").select("*").eq("id",projectId).single();if(error)throw error;
   const [a,b]=await Promise.all([db.from("project_positions").select("*").eq("project_id",projectId).order("sort_order"),db.from("project_work_entries").select("*").eq("project_id",projectId).order("work_date")]);
   if(a.error)throw a.error;if(b.error)throw b.error;
   const ps=a.data||[],es=b.data||[];
   const q=ps.length?await db.from("project_position_prices").select("*").in("project_position_id",ps.map(x=>x.id)):{data:[],error:null};
   if(q.error)throw q.error;
   const pm=new Map((q.data||[]).map(x=>[x.project_position_id,Number(x.unit_price)]));
   const totals=new Map();es.forEach(e=>totals.set(e.project_position_id,(totals.get(e.project_position_id)||0)+Number(e.quantity)));
   const XLSX=await installImportScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js","XLSX");
   const wb=XLSX.utils.book_new();
   const rows=[["EVONETWORK – KOLAUDIMI I PROJEKTIT"],["Projekti",p.name],["Klienti",p.client_name||""],["Lokacioni",p.location||""],["Data e eksportit",new Date().toLocaleDateString("sq-AL")],[],["Kodi","Pozicioni / Përshkrimi","Kategoria","Njësia","Sasia planifikuar","Sasia realizuar","Diferenca","Çmimi për njësi (€)","Vlera e realizuar (€)"]];
   let sum=0;
   ps.forEach(x=>{const done=totals.get(x.id)||0,price=pm.get(x.id)??0,value=done*price;sum+=value;rows.push([x.code||"",x.name,x.category||"",x.unit||"",x.planned_quantity??"",done,x.planned_quantity!==null&&x.planned_quantity!==""?Number(x.planned_quantity)-done:"",price,value])});
   const sheet=XLSX.utils.aoa_to_sheet(rows);
   sheet["!cols"]=[{wch:12},{wch:55},{wch:20},{wch:12},{wch:18},{wch:18},{wch:14},{wch:20},{wch:22}];
   XLSX.utils.sheet_add_aoa(sheet,[["","","","","","","","TOTALI",sum]],{origin:-1});
   sheet["!autofilter"]={ref:"A7:I"+(rows.length-1)};
   XLSX.utils.book_append_sheet(wb,sheet,"Kolaudimi");
   const detail=[["Data","Kodi","Pozicioni","Sasia","Njësia","Lokacioni","Punëtori","Shënim"]];
   es.forEach(e=>{const pos=ps.find(x=>x.id===e.project_position_id),worker=cache.profiles.find(x=>x.id===e.worker_id);detail.push([e.work_date,pos?.code||"",pos?.name||"Pozicion joaktiv",Number(e.quantity),pos?.unit||"",e.location||"",worker?.full_name||worker?.email||"Punëtor",e.note||""])});
   const detailSheet=XLSX.utils.aoa_to_sheet(detail);detailSheet["!cols"]=[{wch:14},{wch:12},{wch:50},{wch:14},{wch:12},{wch:32},{wch:28},{wch:45}];
   XLSX.utils.book_append_sheet(wb,detailSheet,"Realizimet");
   XLSX.writeFile(wb,"Kolaudimi_"+String(p.name||"Projekt").replace(/[^a-z0-9-_]+/gi,"_")+".xlsx");
  }catch(x){alert("Eksporti Excel dështoi: "+x.message)}
 }
 function projectTable(){
 if(!cache.projects.length)return empty("Nuk ka projekte të regjistruara.");
 const sorted=[...cache.projects].filter(x=>admin()||!String(x.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon")).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"sq"));
 const active=sorted.filter(x=>x.status==="active");
 const inactive=sorted.filter(x=>x.status!=="active");
 const card=x=>'<div class="card" style="margin:0"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h3 style="margin:0 0 8px">'+esc(x.name||"Projekt pa emër")+'</h3><div class="small muted">'+esc(x.client_name||"Pa klient të caktuar")+'</div></div>'+pill(x.status||"active")+'</div><div class="row" style="margin-top:12px;gap:18px"><div><div class="small muted">Lokacioni</div><b>'+esc(x.location||"—")+'</b></div><div><div class="small muted">Krijuar</div><b>'+esc(x.created_at?new Date(x.created_at).toLocaleDateString("sq-AL"):"—")+'</b></div></div>'+(x.description?'<p class="small muted" style="margin:12px 0 0">'+esc(x.description)+'</p>':"")+(String(x.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon")?'<button class="primary" onclick="go(&quot;gpon&quot;)">Hap evidencën / Raportet GPON</button>':'<button class="primary" onclick="openProjectWork(&quot;'+x.id+'&quot;)">Pozicionet / Realizimet</button>')+(admin()?'<div class="row" style="margin-top:14px;flex-wrap:wrap"><button onclick="formProject(\''+x.id+'\')">Ndrysho</button><button onclick="toggleProject(\''+x.id+'\','+(x.status!=="active"?"true":"false")+')">'+(x.status==="active"?"Pezullo":"Aktivizo")+'</button><button onclick="deleteProject(\''+x.id+'\')">Fshij</button></div>':"")+'</div>';
 return '<div class="row" style="margin-bottom:14px"><span class="pill green">Aktive: '+active.length+'</span><span class="pill">Joaktive: '+inactive.length+'</span><span class="small muted">Gjithsej: '+sorted.length+'</span></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px">'+active.map(card).join("")+'</div>'+(inactive.length?'<h3 style="margin-top:22px">Projektet joaktive</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px">'+inactive.map(card).join("")+'</div>':"");
}
async function loadLot4Catalog(){
 const root=$("lot4CatalogBody");if(!root)return;
 root.innerHTML='<p class="muted">Duke ngarkuar katalogun LOT 4…</p>';
 try{
  const {data,error}=await db.from("lot4_ferizaj_catalog").select("code,name,category,unit,quantity,price_with_vat").order("category").order("code").limit(500);
  if(error)throw error;
  cache.lot4Catalog=data||[];
  const draw=(q="")=>{
   const query=String(q||"").trim().toLocaleLowerCase("sq");
   const list=cache.lot4Catalog.filter(x=>!query||[x.code,x.name,x.category,x.unit].join(" ").toLocaleLowerCase("sq").includes(query));
   root.querySelector("#lot4Count").textContent=list.length+" / "+cache.lot4Catalog.length+" pozicione";
   root.querySelector("#lot4Rows").innerHTML=list.map(x=>'<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.category)+'</td><td>'+esc(x.unit)+'</td><td style="text-align:right">'+Number(x.quantity).toLocaleString("sq-AL")+'</td><td style="text-align:right">'+Number(x.price_with_vat).toFixed(2)+' €</td></tr>').join("")||'<tr><td colspan="6">Nuk u gjet asnjë pozicion.</td></tr>';
  };
  root.innerHTML='<div class="field" style="max-width:480px;margin:12px 0"><label for="lot4Search">Kërko në katalogun LOT 4 – Ferizaj</label><input id="lot4Search" type="search" placeholder="Kodi, emri ose kategoria..." autocomplete="off"></div><div id="lot4Count" class="small muted"></div><div class="tablewrap"><table><thead><tr><th>Kodi</th><th>Përshkrimi</th><th>Kategoria</th><th>Njësia</th><th>Sasia</th><th>Çmimi me TVSH</th></tr></thead><tbody id="lot4Rows"></tbody></table></div>';
  root.querySelector("#lot4Search").addEventListener("input",e=>draw(e.target.value));
  draw();
 }catch(error){root.innerHTML='<div class="notice error">Katalogu LOT 4 nuk u ngarkua: '+esc(error.message||error)+'</div>';}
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
 '<td>'+pill(x.is_active!==false)+'</td>'+(admin()?'<td><div class="actions"><button type="button" onclick="editPositionPrice(\''+x.id+'\')">Ndrysho çmimin</button><button type="button" class="'+(x.is_active===false?"primary":"danger")+'" onclick="togglePositionActive(\''+x.id+'\','+(x.is_active===false?'true':'false')+')">'+(x.is_active===false?"Aktivizo":"Çaktivizo")+'</button></div></td>':"")+'</tr>').join("");
 const cards=sorted.map(x=>'<article class="position-mobile-card"><div class="position-mobile-name">'+esc(x.name)+'</div><dl>'+
 '<div><dt>Kodi</dt><dd>'+esc(x.code||"—")+'</dd></div><div><dt>Kategoria</dt><dd>'+esc(x.category||"—")+'</dd></div><div><dt>Njësia</dt><dd>'+esc(x.unit||"—")+'</dd></div>'+
 (admin()?'<div><dt>Çmimi</dt><dd>'+(priceFor(x.id)==null?"—":priceFor(x.id).toFixed(2)+" €")+'</dd></div>':"")+
 '<div><dt>Statusi</dt><dd>'+pill(x.is_active!==false)+'</dd></div></dl>'+
 (admin()?'<div class="actions"><button type="button" onclick="editPositionPrice(\''+x.id+'\')">Ndrysho çmimin</button><button type="button" class="'+(x.is_active===false?"primary":"danger")+'" onclick="togglePositionActive(\''+x.id+'\','+(x.is_active===false?'true':'false')+')">'+(x.is_active===false?"Aktivizo":"Çaktivizo")+'</button></div>':"")+'</article>').join("");
 return '<div class="position-desktop-table"><table><thead><tr><th>Kodi</th><th>Pozicioni</th><th>Kategoria</th><th>Njësia</th>'+(admin()?"<th>Çmimi</th>":"")+'<th>Statusi</th>'+(admin()?"<th>Veprime</th>":"")+'</tr></thead><tbody>'+rows+'</tbody></table></div><div class="position-mobile-list">'+cards+'</div>';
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
function reportArchiveHtml(){
 const workers=cache.profiles.filter(p=>p.role==="worker").sort((a,b)=>String(a.full_name||a.email||"").localeCompare(String(b.full_name||b.email||""),"sq"));
 return '<section class="card report-archive-card"><div class="report-archive-title"><div><h3>📁 Arkivi i raporteve</h3><p class="muted small">Raportet ruhen sipas datës dhe punëtorit. Zgjidh periudhën për të parë historikun.</p></div><span class="pill green">'+cache.reports.length+' raporte</span></div><div class="report-archive-filters"><div class="field"><label for="reportArchiveFrom">Nga data</label><input id="reportArchiveFrom" type="date" value="'+esc(reportArchiveFrom)+'" onchange="reportArchiveFrom=this.value;renderReportArchive()"></div><div class="field"><label for="reportArchiveTo">Deri më</label><input id="reportArchiveTo" type="date" value="'+esc(reportArchiveTo)+'" onchange="reportArchiveTo=this.value;renderReportArchive()"></div><div class="field"><label for="reportArchiveWorker">Punëtori</label><select id="reportArchiveWorker" onchange="reportArchiveWorker=this.value;renderReportArchive()"><option value="">Të gjithë punëtorët</option>'+workers.map(w=>'<option value="'+esc(w.id)+'" '+(reportArchiveWorker===w.id?'selected':'')+'>'+esc(w.full_name||w.email||"Punëtor")+'</option>').join("")+'</select></div><div class="field"><label for="reportArchiveQuery">Kërko projekt / pozicion</label><input id="reportArchiveQuery" type="search" value="'+esc(reportArchiveQuery)+'" placeholder="p.sh. Rahovica, ADSS..." oninput="reportArchiveQuery=this.value;renderReportArchive()"></div></div><div class="report-archive-quick"><button type="button" onclick="setReportArchiveRange(7)">7 ditët e fundit</button><button type="button" onclick="setReportArchiveRange(30)">30 ditët e fundit</button><button type="button" onclick="clearReportArchiveFilters()">Pastro filtrat</button></div><div id="reportArchiveResults" aria-live="polite"></div></section>';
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
   const details=cache.items.filter(i=>i.report_id===r.id).map(i=>cache.positions.find(p=>p.id===i.position_id)?.name||"").join(" ");
   const hay=[worker?.full_name,worker?.email,project?.name,r.description,details,r.report_date].join(" ").toLocaleLowerCase("sq");
   if(!hay.includes(q))return false;
  }
  return true;
 }).sort((a,b)=>String(b.report_date||"").localeCompare(String(a.report_date||""))||String(b.created_at||"").localeCompare(String(a.created_at||"")));
 root.innerHTML='<div class="report-archive-result-head"><b>'+filtered.length+' raport(e) të gjetura</b><span class="small muted">'+(reportArchiveFrom||"Fillimi")+' – '+(reportArchiveTo||"Sot")+'</span></div>'+reportTable(filtered);
}
function reportTable(list){
 if(!list.length)return empty("Nuk ka raporte ende.");
 return '<div class="report-list"><table class="report-table"><thead><tr><th>Data</th><th>Punëtori</th><th>Projekti</th><th>Përshkrimi / pozicionet</th><th>Statusi</th><th>Veprime</th></tr></thead><tbody>'+
 list.map(r=>{
  const items=cache.items.filter(i=>i.report_id===r.id);
  const project=cache.projects.find(p=>p.id===r.project_id);
  const worker=cache.profiles.find(p=>p.id===r.worker_id);
  const detail=items.map(i=>{const p=cache.positions.find(x=>x.id===i.position_id);const rawName=p?.name||"Pozicion";const shownName=admin()?rawName:shortWorkerPositionName(rawName);return shownName+": "+i.quantity+" "+(i.unit||p?.unit||"");}).join("; ");
  return '<tr class="report-row"><td data-label="Data">'+esc(r.report_date||"—")+'</td><td data-label="Punëtori">'+esc(worker?.full_name||worker?.email||"—")+'</td><td data-label="Projekti">'+esc(project?.name||"—")+'</td><td data-label="Përshkrimi / pozicionet" class="report-detail">'+esc(detail||r.description||"—")+'</td><td data-label="Statusi">'+pill(r.status||"pending")+'</td><td data-label="Veprime"><div class="actions">'+(admin()&&r.status==="pending"?'<button onclick="reviewReport(\''+r.id+'\',\'approved\')">Mirato</button><button class="danger" onclick="reviewReport(\''+r.id+'\',\'rejected\')">Refuzo</button>':"")+'</div></td></tr>';
 }).join("")+'</tbody></table></div>';
}

function showRecentReport(id){
 const r=cache.reports.find(x=>x.id===id);
 if(!r){alert("Raporti nuk u gjet. Rifresko listën dhe provo përsëri.");return}
 const items=cache.items.filter(i=>i.report_id===r.id);
 const project=cache.projects.find(p=>p.id===r.project_id);
 const worker=cache.profiles.find(p=>p.id===r.worker_id);
 const rows=items.map(i=>{const p=cache.positions.find(x=>x.id===i.position_id);return '<div class="evo-report-modal-item"><b>'+esc(p?.name||"Pozicion")+'</b><div class="muted small">'+esc(String(i.quantity??"—"))+' '+esc(i.unit||p?.unit||"")+'</div></div>'}).join("");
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
  const detail=items.map(i=>{const p=cache.positions.find(x=>x.id===i.position_id);return (p?.name||"Pozicion")+": "+i.quantity+" "+(i.unit||p?.unit||"");}).join(" • ");
  const actions='<div class="recent-report-actions"><button type="button" onclick="showRecentReport(\''+r.id+'\')">Lexo raportin</button>'+(admin()&&r.status==="pending"?'<button type="button" class="primary" onclick="reviewRecentReport(\''+r.id+'\',\'approved\')">Mirato</button><button type="button" class="danger" onclick="reviewRecentReport(\''+r.id+'\',\'rejected\')">Refuzo</button>':"")+'</div>';
  return '<article class="recent-report"><div class="recent-report-head"><div><div class="recent-report-date">'+esc(r.report_date||"—")+'</div><div class="recent-report-project">'+esc(project?.name||"Pa projekt")+'</div></div>'+pill(r.status||"pending")+'</div><div class="recent-report-worker"><span>PUNËTORI</span><b>'+esc(worker?.full_name||worker?.email||"—")+'</b></div><div class="recent-report-detail">'+esc(detail||r.description||"Pa përshkrim")+'</div>'+actions+'</article>';
 }).join("")+'</div>';
}

function formProject(projectId=null){
 const project=projectId?cache.projects.find(p=>p.id===projectId):null;
 const val=k=>esc(project?.[k]||"");
 $("projectform").innerHTML='<div class="card"><h3>'+(project?"Ndrysho projektin":"Projekt i ri")+'</h3><form id="fproject" class="formgrid"><div class="field"><label>Emri i projektit *</label><input name="name" required maxlength="160" value="'+val("name")+'" placeholder="Zgjerimi GPON – Talinoc"></div><div class="field"><label>Klienti</label><input name="client_name" maxlength="160" value="'+val("client_name")+'" placeholder="Vala / IPKO / tjetër"></div><div class="field"><label>Lokacioni</label><input name="location" maxlength="200" value="'+val("location")+'" placeholder="Fshati / zona"></div><div class="field"><label>Statusi</label><select name="status"><option value="active" '+(project?.status==="active"||!project?"selected":"")+'>Aktiv</option><option value="paused" '+(project?.status==="paused"?"selected":"")+'>Pezulluar</option><option value="completed" '+(project?.status==="completed"?"selected":"")+'>Përfunduar</option></select></div><div class="field full"><label>Përshkrimi</label><textarea name="description" maxlength="2000">'+val("description")+'</textarea></div><div class="field"><button class="primary" type="submit">'+(project?"Ruaj ndryshimet":"Ruaj projektin")+'</button> <button type="button" onclick="go(\'projects\')">Anulo</button></div></form></div>';
 const form=$("fproject");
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
   const query=project?db.from("projects").update(payload).eq("id",project.id):db.from("projects").insert(payload);
   const {error}=await query;
   if(error)throw error;
   await refresh();go("projects");
  }catch(error){alert("Projekti nuk u ruajt: "+(error?.message||"Gabim i panjohur."))}
  finally{if(button.isConnected){button.disabled=false;button.textContent=project?"Ruaj ndryshimet":"Ruaj projektin"}}
 };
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
 if((count||0)>0){alert("Ky projekt ka "+count+" raport(e) pune. Nuk mund të fshihet pa humbur historikun. Çaktivizoje në vend të fshirjes.");return}
 const {error}=await db.from("projects").delete().eq("id",id);
 if(error){alert("Projekti nuk u fshi: "+error.message);return}
 await refresh();go("projects");
}
function formPosition(){
 $("positionform").innerHTML='<div class="card"><h3>Pozicion i ri në katalog</h3><form id="fpos" class="formgrid"><div class="field"><label>Kodi</label><input name="code" placeholder="p.sh. GPON-001"></div><div class="field"><label>Emri i pozicionit *</label><input name="name" required maxlength="160"></div><div class="field"><label>Kategoria</label><input name="category" maxlength="80"></div><div class="field"><label>Njësia</label><input name="unit" maxlength="40" placeholder="m, copë, fibër, instalim"></div><div class="field"><label>Çmimi për njësi (€)</label><input name="price" type="number" min="0" step="0.01" placeholder="Lëre bosh nëse nuk caktohet ende"></div><div class="field full"><label>Përshkrimi</label><textarea name="description" maxlength="1000"></textarea></div><div class="field"><button class="primary" type="submit">Ruaj pozicionin</button></div></form></div>';
 const form=$("fpos");
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type="submit"]');
  if(button.disabled)return;
  const f=new FormData(form),name=String(f.get("name")||"").trim(),priceText=String(f.get("price")||"").trim();
  if(!name){alert("Shkruaj emrin e pozicionit.");return}
  const price=priceText===""?null:Number(priceText);
  if(priceText!==""&&(!Number.isFinite(price)||price<0)){alert("Çmimi duhet të jetë numër zero ose më i madh.");return}
  const payload={name,code:String(f.get("code")||"").trim()||null,category:String(f.get("category")||"").trim()||null,unit:String(f.get("unit")||"").trim()||null,description:String(f.get("description")||"").trim()||null,is_active:true};
  button.disabled=true;button.textContent="Duke ruajtur…";
  try{
   const {data,error}=await db.from("work_positions").insert(payload).select("id").single();
   if(error){alert(error.code==="23505"?"Ky pozicion ose kod ekziston në katalog.":error.message);return}
   if(price!==null){
    const saved=await db.from("work_position_prices").insert({position_id:data.id,price});
    if(saved.error){alert("Pozicioni u krijua, por çmimi nuk u ruajt. Hape pozicionin dhe cakto çmimin përsëri. "+saved.error.message);await refresh();go("positions");return}
   }
   await refresh();go("positions");
  }catch(err){alert("Gabim gjatë ruajtjes së pozicionit: "+(err?.message||String(err)))}
  finally{button.disabled=false;button.textContent="Ruaj pozicionin"}
 };
}
async function editPositionPrice(id){
 const current=priceFor(id);const answer=prompt("Çmimi i ri për njësi në euro:",current==null?"":String(current));if(answer===null)return;const value=Number(answer.trim());if(answer.trim()===""||!Number.isFinite(value)||value<0){alert("Shkruaj një çmim të vlefshëm, zero ose më të madh.");return}const existing=cache.prices.find(p=>p.position_id===id);const result=existing?await db.from("work_position_prices").update({price:value,updated_at:new Date().toISOString()}).eq("position_id",id):await db.from("work_position_prices").insert({position_id:id,price:value});if(result.error){alert("Çmimi nuk u ruajt: "+result.error.message);return}await refresh();go("positions");
}
function filterReportPosition(input){
 const field=input.parentElement,select=field.querySelector(".ri-position");
 let results=field.querySelector(".ri-search-results");
 if(!results){results=document.createElement("div");results.className="ri-search-results";results.style.cssText="display:none;max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-top:6px;background:#10131d;position:relative;z-index:4";input.insertAdjacentElement("afterend",results);}
 if(!select._allOptions)select._allOptions=[...select.options].map(o=>({value:o.value,label:o.textContent,unit:o.dataset.unit||""}));
 const q=input.value.trim().toLocaleLowerCase("sq");
 results.replaceChildren();
 const matches=select._allOptions.filter((o,i)=>i>0&&(!q||o.label.toLocaleLowerCase("sq").includes(q)));
 if(!matches.length){const empty=document.createElement("div");empty.textContent=q?"Nuk u gjet pozicion me këtë kërkim.":"Shkruaj për të kërkuar pozicionin.";empty.style.cssText="padding:12px;color:#c7c8ce;font-size:14px";results.appendChild(empty);}
 else matches.slice(0,60).forEach(item=>{
  const button=document.createElement("button");button.type="button";button.textContent=item.label;
  button.style.cssText="display:block;width:100%;text-align:left;padding:12px;border:0;border-bottom:1px solid rgba(255,255,255,.1);background:transparent;color:#f5f5f7;font-size:14px;white-space:normal";
  button.addEventListener("click",()=>{
   select.value=item.value;
   input.value=item.label;
   results.style.display="none";
   select.dispatchEvent(new Event("change",{bubbles:true}));
  });
  results.appendChild(button);
 });
 results.style.display="block";
}


const evoReportQueueKey=()=> "evo_pending_reports_v1:"+session?.user?.id;
const evoQueueDbName="evonetwork_offline_reports_v1";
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
 try{
  const database=await openEvoQueueDb();
  const records=await new Promise((resolve,reject)=>{
   const tx=database.transaction("reports","readonly"),request=tx.objectStore("reports").getAll();
   request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error);
  });
  database.close();
  // Migrate reports queued by older app versions from localStorage into IndexedDB.
  let legacy=[];try{const parsed=JSON.parse(localStorage.getItem(evoReportQueueKey())||"[]");if(Array.isArray(parsed))legacy=parsed}catch(_){}
  if(legacy.length){
   await saveEvoReportQueue([...records,...legacy]);
   try{localStorage.removeItem(evoReportQueueKey())}catch(_){}
   return await readEvoReportQueue();
  }
  return records;
 }catch(error){
  console.warn("[EVO offline queue] IndexedDB unavailable; using localStorage fallback.",error);
  try{const q=JSON.parse(localStorage.getItem(evoReportQueueKey())||"[]");return Array.isArray(q)?q:[]}catch(_){return[]}
 }
}
async function saveEvoReportQueue(q){
 try{
  const database=await openEvoQueueDb();
  await new Promise((resolve,reject)=>{
   const tx=database.transaction("reports","readwrite"),store=tx.objectStore("reports");
   store.clear();for(const entry of q)store.put(entry);
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Ruajtja lokale u ndërpre"));
  });
  database.close();
  try{localStorage.removeItem(evoReportQueueKey())}catch(_){}
 }catch(error){
  console.error("[EVO offline queue storage]",error);
  try{localStorage.setItem(evoReportQueueKey(),JSON.stringify(q))}
  catch(fallbackError){throw new Error("Raporti nuk u ruajt në këtë pajisje. Mos e mbyll faqen; provo përsëri pasi të lirohet hapësira.")}
 }
}
async function enqueueEvoReport(payload){
 const q=await readEvoReportQueue();
 if(!q.some(x=>x.client_submission_id===payload.client_submission_id)){
  let draftSavedAt=null;try{draftSavedAt=JSON.parse(localStorage.getItem("evo_work_report_draft_v1:"+session.user.id)||"null")?.saved_at||null}catch(_){}
  q.push({client_submission_id:payload.client_submission_id,payload,draft_saved_at:draftSavedAt,queued_at:new Date().toISOString()});
  await saveEvoReportQueue(q);
 }
}
async function flushEvoReportQueue(){
 if(!session?.user?.id||!navigator.onLine||window.__evoQueueSyncing)return;
 window.__evoQueueSyncing=true;
 try{
  const q=await readEvoReportQueue();if(!q.length)return;
  const {data,error}=await db.auth.getSession();if(error||!data?.session?.access_token)return;
  let sent=0;
  for(const entry of q){
   try{
    const response=await fetch("/api/reports",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(entry.payload)});
    const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{}}catch(_){}
    if(!response.ok||!result.ok||!result.report_id){console.warn("[EVO offline queue] Sinkronizimi u ndal; raporti mbetet në radhë.",response.status,result.error||"Pa konfirmim");break}
    const left=(await readEvoReportQueue()).filter(x=>x.client_submission_id!==entry.client_submission_id);await saveEvoReportQueue(left);
    try{const draftKey="evo_work_report_draft_v1:"+session.user.id;const currentDraft=JSON.parse(localStorage.getItem(draftKey)||"null");if(entry.draft_saved_at&&currentDraft?.saved_at===entry.draft_saved_at)localStorage.removeItem(draftKey)}catch(_){}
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
 reportForm.innerHTML=msg("Duke ngarkuar projektet dhe pozicionet...","info");
 try{
  const {data:authState,error:sessionError}=await db.auth.getSession();
  if(sessionError||!authState?.session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
  const optionsResponse=await fetch("/api/reports",{method:"GET",cache:"no-store",headers:{"Authorization":"Bearer "+authState.session.access_token}});
  const options=await optionsResponse.json().catch(()=>({}));
  if(!optionsResponse.ok||!options.ok)throw new Error(options.error||"Projektet dhe pozicionet nuk u ngarkuan. Kodi HTTP: "+optionsResponse.status);
  cache.projects=options.projects||[];
  cache.positions=options.positions||[];
  try{localStorage.setItem("evo_report_options_v1:"+session.user.id,JSON.stringify({projects:cache.projects,positions:cache.positions,saved_at:new Date().toISOString()}))}catch(_){}
 }catch(error){
  let restored=false;
  if(!navigator.onLine){try{const saved=JSON.parse(localStorage.getItem("evo_report_options_v1:"+session.user.id)||"null");if(saved&&Array.isArray(saved.projects)&&Array.isArray(saved.positions)){cache.projects=saved.projects;cache.positions=saved.positions;restored=true}}catch(_){}}
  if(!restored){reportForm.innerHTML=msg("Formulari nuk mund të ngarkojë të dhënat. "+(error?.message||"Kontrollo lidhjen dhe provo përsëri."),"error")+'<button type="button" onclick="formReport()">Provo përsëri</button>';console.error("[EVO report form load]",error);return}
 }
 const projects=cache.projects.filter(p=>p.status==="active"&&!String(p.name||"").toLocaleLowerCase("sq").includes("zgjerimi gpon"));
 if(!projects.length){$("reportform").innerHTML=msg("Nuk ka projekte aktive. Administratori duhet të regjistrojë projektin e parë.","error");return}
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 const pos=cache.positions.filter(p=>p.is_active!==false);
 if(!pos.length){$("reportform").innerHTML=msg("Nuk ka pozicione aktive në katalog. Aktivizo ose regjistro pozicionet përpara krijimit të raportit.","error");return}
 const projectOpts=projects.map(p=>'<option value="'+p.id+'">'+esc(p.name)+(p.location?" — "+esc(p.location):"")+'</option>').join("");
 const positionOpts=pos.map(p=>'<option value="'+p.id+'" data-unit="'+esc(p.unit||"")+'">'+esc(p.code?p.code+" — ":"")+esc(admin()?p.name:shortWorkerPositionName(p.name))+'</option>').join("");
 const itemRow='<div class="row reportitem" style="align-items:end;margin-bottom:10px"><div class="field"><label>Pozicioni *</label><input class="ri-search" type="search" placeholder="Kërko pozicionin..." oninput="filterReportPosition(this)" onfocus="filterReportPosition(this)" autocomplete="off"><select class="ri-position" required><option value="">Zgjidh pozicionin</option>'+positionOpts+'</select></div><div class="field"><label>Sasia *</label><input class="ri-quantity" type="number" min="0.001" step="0.001" inputmode="decimal" placeholder="0" required></div><div class="field"><label>Njësia *</label><input class="ri-unit" maxlength="40" placeholder="p.sh. m, copë" required></div><button type="button" class="ri-remove" onclick="this.closest(\'.reportitem\').remove()">Hiq</button></div>';
 $("reportform").innerHTML='<div class="card"><h3>Raport i ri i punës</h3><p class="small muted">Mund të krijosh disa raporte edhe për të njëjtën ditë. Çdo raport ruhet veçmas dhe nuk kufizohet nga raportet e mëparshme. Plotëso projektin, datën dhe pozicionet e realizuara.</p><form id="fr" class="formgrid" novalidate><div class="field full"><label>Projekti *</label><select name="project_id" required><option value="">Zgjidh projektin</option>'+projectOpts+'</select><small class="muted">Zgjedh projektin ku është kryer puna.</small></div><div class="field"><label>Data e punës *</label><input type="date" name="report_date" value="'+today+'" required></div><div class="field full"><label>Përshkrimi i përgjithshëm</label><textarea name="description" maxlength="5000" placeholder="Shënime për realizimin e ditës..."></textarea></div><div class="field full"><label>Pozicionet e realizuara</label><div id="reportitems">'+itemRow+'</div><button type="button" id="addReportItem">+ Shto pozicion tjetër</button></div><div id="reportFeedback" class="field full" role="status" aria-live="polite"></div><div class="field full"><button class="primary" type="submit" id="submitWorkReport">Dërgo raportin për miratim</button></div></form></div>';
 const reportDraftKey="evo_work_report_draft_v1:"+session.user.id;
 const saveReportDraft=()=>{try{const form=$("fr");if(!form)return;const items=[...form.querySelectorAll(".reportitem")].map(row=>({position_id:row.querySelector(".ri-position")?.value||"",quantity:row.querySelector(".ri-quantity")?.value||"",unit:row.querySelector(".ri-unit")?.value||""}));localStorage.setItem(reportDraftKey,JSON.stringify({project_id:form.elements.namedItem("project_id")?.value||"",report_date:form.elements.namedItem("report_date")?.value||"",description:form.elements.namedItem("description")?.value||"",items,saved_at:new Date().toISOString()}))}catch(error){console.warn("[EVO report draft]",error)}};const feedback=$("reportFeedback");
 const showFeedback=(message,isError)=>{feedback.innerHTML='<div class="notice '+(isError?"error":"success")+'" style="margin:0">'+esc(message)+'</div>';};
 try{const saved=JSON.parse(localStorage.getItem(reportDraftKey)||"null");if(saved&&typeof saved==="object"){const form=$("fr");if(saved.project_id)form.elements.namedItem("project_id").value=saved.project_id;if(saved.report_date)form.elements.namedItem("report_date").value=saved.report_date;if(typeof saved.description==="string")form.elements.namedItem("description").value=saved.description;if(Array.isArray(saved.items)&&saved.items.length){const root=$("reportitems");root.innerHTML="";for(const item of saved.items){root.insertAdjacentHTML("beforeend",itemRow);const row=root.lastElementChild;row.querySelector(".ri-position").value=item.position_id||"";row.querySelector(".ri-quantity").value=item.quantity||"";row.querySelector(".ri-unit").value=item.unit||""}}showFeedback("U rikthye drafti i fundit i raportit nga kjo pajisje. Mund të vazhdosh plotësimin.",false)}}catch(error){console.warn("[EVO report draft restore]",error)}
 $("fr").addEventListener("input",saveReportDraft);
 $("fr").addEventListener("change",saveReportDraft);
 $("reportitems").addEventListener("click",e=>{if(e.target.closest(".ri-remove"))queueMicrotask(saveReportDraft)});
 $("addReportItem").onclick=()=>{$("reportitems").insertAdjacentHTML("beforeend",itemRow);saveReportDraft()};
 $("reportitems").addEventListener("change",e=>{if(e.target.classList.contains("ri-position")){const opt=e.target.selectedOptions[0];const unit=opt?.dataset.unit||"";const input=e.target.closest(".reportitem").querySelector(".ri-unit");if(unit&&!input.value)input.value=unit}});
 $("fr").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const projectId=String(new FormData(form).get("project_id")||"").trim();
  const reportDate=String(new FormData(form).get("report_date")||"").trim();
  if(!projectId){showFeedback("Zgjidh projektin përpara dërgimit të raportit.",true);form.querySelector('[name="project_id"]').focus();return}
  if(!reportDate){showFeedback("Zgjidh datën e punës.",true);form.querySelector('[name="report_date"]').focus();return}
  const itemRows=[...form.querySelectorAll(".reportitem")].map(row=>({position_id:row.querySelector(".ri-position").value,quantity:Number(row.querySelector(".ri-quantity").value),unit:row.querySelector(".ri-unit").value.trim(),description:""}));
  if(!itemRows.length||itemRows.some(i=>!i.position_id||!Number.isFinite(i.quantity)||i.quantity<=0||!i.unit)){showFeedback("Plotëso së paku një pozicion: pozicionin, sasinë më të madhe se zero dhe njësinë. Kontrollo edhe rreshtat e tjerë.",true);return}
  const {data:authData,error:authError}=await db.auth.getSession();
  if(authError||!authData.session){showFeedback("Sesioni ka skaduar. Hyr përsëri dhe provo ruajtjen.",true);return}
  const submitButton=$("submitWorkReport");
  if(submitButton){submitButton.disabled=true;submitButton.textContent="Duke ruajtur raportin..."}
  const payload={client_submission_id:crypto.randomUUID(),project_id:projectId,report_date:reportDate,description:String(new FormData(form).get("description")||""),items:itemRows};
  saveReportDraft();
  try{
   if(!navigator.onLine){await enqueueEvoReport(payload);showFeedback("Pa internet: raporti u ruajt në këtë telefon dhe do të dërgohet automatikisht kur të rikthehet lidhja. Mos e fshi aplikacionin.",false);return}
   showFeedback("Raporti po dërgohet në databazë...",false);
   const response=await fetch("/api/reports",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+authData.session.access_token},body:JSON.stringify(payload)});
   const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{}}catch(_){}
   if(!response.ok){if(response.status>=500){await enqueueEvoReport(payload);showFeedback("Serveri është përkohësisht i paarritshëm. Raporti u vendos në radhë dhe do të provohet përsëri automatikisht.",false);return}const diagnostic=result.diagnostic_code?" (Kodi: "+result.diagnostic_code+")":"";showFeedback((result.error||"Serveri nuk e ruajti raportin. Kodi HTTP: "+response.status)+diagnostic,true);return}
   if(!result.ok||!result.report_id){await enqueueEvoReport(payload);showFeedback("Nuk erdhi konfirmimi nga serveri. Raporti u ruajt në radhë dhe do të verifikohet pa krijuar dublikatë.",false);return}
   try{localStorage.removeItem(reportDraftKey)}catch(_){}alert(admin()?"Raporti u ruajt me sukses.":"Raporti u dërgua me sukses te administratori.");await refresh();go("reports");
  }catch(error){console.error("[EVO report submit]",error);try{await enqueueEvoReport(payload);showFeedback("Lidhja u ndërpre. Raporti u ruajt në telefon dhe do të sinkronizohet automatikisht kur të kthehet interneti.",false)}catch(storageError){showFeedback(storageError.message||"Raporti nuk u ruajt lokalisht. Mos e mbyll këtë faqe.",true)}}
  finally{if(submitButton&&submitButton.isConnected){submitButton.disabled=false;submitButton.textContent="Dërgo raportin për miratim"}}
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
 openProjectWork,editProjectPosition,deactivateProjectPosition,importLot4ToProject,exportProjectCollation,
 syncWorkerPush,enablePushNotifications,importInstallationFile,go,changeMyPassword,editInstall,formProject,renderInstallations,showInstallationForm,addInstallRow,publishInstallations,claimInstall,setInstallStatus,addInstallEntry,reopenInstall,releaseInstall,formPosition,formReport,filterPositions,filterReportPosition,showPriorityTaskForm,updatePriorityStatus,showDirectorNoticeForm,completeDirectorNotice,toggleDashboardDetail,togglePriorityTaskDetails,handlePriorityTaskAction,
 editPositionPrice,togglePositionActive,editWorker,resetWorkerPassword,toggleWorker,deleteWorker,toggleProject,deleteProject,reviewReport,showRecentReport,reviewRecentReport,resetWorkReports,setFinanceMonth
});
async function syncWorkerPush(){
 if(!profile||!["worker","admin"].includes(profile.role))return;
 const pushButton=$("enablePushBtn");if(pushButton){pushButton.classList.remove("hidden");pushButton.disabled=false;pushButton.textContent="🔔 Aktivizo njoftimet"}
 if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)||Notification.permission!=="granted")return;
 try{
  const keyResponse=await fetch("/api/push/subscribe",{cache:"no-store"});const keyData=await keyResponse.json();
  if(!keyResponse.ok||!keyData.publicKey)return;
  await navigator.serviceWorker.register("/public-sw.js",{scope:"/"});const ready=await navigator.serviceWorker.ready;
  const decode=value=>{const padding="=".repeat((4-value.length%4)%4);const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,ch=>ch.charCodeAt(0))};
  let subscription=await ready.pushManager.getSubscription();
  if(!subscription)subscription=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(keyData.publicKey)});
  const response=await fetch("/api/push/subscribe",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({subscription:subscription.toJSON()})});
  if(!response.ok)throw new Error("Regjistrimi i njoftimeve dështoi.");
  const button=$("enablePushBtn");if(button){button.textContent="✓ Njoftimet aktive";button.disabled=true;button.classList.remove("hidden")}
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
  await navigator.serviceWorker.register("/public-sw.js",{scope:"/"});const ready=await navigator.serviceWorker.ready;
  const decode=value=>{const padding="=".repeat((4-value.length%4)%4);const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0))};
  let subscription=await ready.pushManager.getSubscription();
  if(!subscription)subscription=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(keyData.publicKey)});
  const response=await fetch("/api/push/subscribe",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({subscription:subscription.toJSON()})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"Abonimi nuk u ruajt.");
  if(button){button.textContent="✓ Njoftimet aktive";button.disabled=true}
  alert("Njoftimet u aktivizuan. Rikujtimi ditor dërgohet në ora 18:00.");
 }catch(error){alert(error?.message||"Nuk u aktivizuan njoftimet.");if(button){button.disabled=false;button.textContent="🔔 Aktivizo njoftimet"}}
}
function evoLandingPage(){const requested=new URLSearchParams(window.location.search).get("page");const allowed=["dashboard","reports","priorities","installations","projects","positions","workers","finances","materials","earth"];return requested==="gis"?"earth":allowed.includes(requested)?requested:"dashboard"}
async function startSession(s){
 session=s;
 if(!s){profile=null;$("app").classList.add("hidden");$("auth").classList.remove("hidden");return}
 try{
  const profileController=new AbortController();
  const profileTimeout=setTimeout(()=>profileController.abort(),18000);
  let response;
  try{
   response=await fetch("/api/workers/manage",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Cache-Control":"no-cache","Authorization":"Bearer "+s.access_token},signal:profileController.signal,body:JSON.stringify({action:"get_my_profile"})});
  }catch(profileFetchError){
   if(profileFetchError?.name==="AbortError")throw new Error("Serveri i profilit nuk u përgjigj brenda 18 sekondave. Kontrollo lidhjen dhe provo përsëri.");
   throw new Error("Nuk u lidhëm me serverin e profilit. Kontrollo internetin dhe provo përsëri.");
  }finally{clearTimeout(profileTimeout)}
  let result={};let rawResponse="";
  try{rawResponse=await response.clone().text();result=JSON.parse(rawResponse)}catch(_){}
  if(!response.ok||!result.profile){
   const detail=result.error||rawResponse.slice(0,500)||"Përgjigjja e serverit ishte bosh.";
   $("app").classList.add("hidden");$("auth").classList.remove("hidden");
   authMessage("Verifikimi i llogarisë nuk përfundoi (HTTP "+response.status+"): "+detail+(response.status>=500?". Sesioni u ruajt; provo përsëri pas pak.":""),true);
   if([401,403,404].includes(response.status))await db.auth.signOut();
   return
  }
  if(session?.access_token!==s.access_token)return;
  const data=result.profile;
  if(data.is_active===false){authMessage("Kjo llogari është çaktivizuar. Kontakto administratorin.",true);await db.auth.signOut();return}
  if(!["admin","worker"].includes(data.role)){authMessage("Roli i llogarisë nuk është i vlefshëm.",true);await db.auth.signOut();return}
  profile=data;
  try{localStorage.setItem("evo_cached_profile_v1:"+s.user.id,JSON.stringify({id:data.id,role:data.role,full_name:data.full_name,is_active:data.is_active}))}catch(_){}
  $("auth").classList.add("hidden");$("app").classList.remove("hidden");
  $("who").textContent=admin()?s.user.email:"";
  $("topUser").textContent=data.full_name||(admin()?s.user.email:"");
  $("rolepill").textContent=data.role==="admin"?"ADMINISTRATOR":"PUNËTOR";
  $("enablePushBtn").classList.remove("hidden");
  $("adminnav").classList.toggle("hidden",!admin());$("positionsNav").classList.toggle("hidden",!admin());
  go(evoLandingPage());
  refresh().catch(error=>console.error("[EVO session refresh]",error));
  syncWorkerPush().catch(error=>console.error("[EVO push]",error));
 }catch(err){console.error("[EVO startSession]",err);
  if(!navigator.onLine&&s?.user?.id){
   let savedProfile=null,savedOptions=null;
   try{savedProfile=JSON.parse(localStorage.getItem("evo_cached_profile_v1:"+s.user.id)||"null");savedOptions=JSON.parse(localStorage.getItem("evo_report_options_v1:"+s.user.id)||"null")}catch(_){}
   if(savedProfile?.id===s.user.id&&savedProfile.role==="worker"&&savedProfile.is_active!==false&&Array.isArray(savedOptions?.projects)&&Array.isArray(savedOptions?.positions)){
    profile=savedProfile;cache.projects=savedOptions.projects;cache.positions=savedOptions.positions;
    $("auth").classList.add("hidden");$("app").classList.remove("hidden");$("topUser").textContent=profile.full_name||"PUNËTOR";$("rolepill").textContent="PUNËTOR";$("adminnav").classList.add("hidden");$("positionsNav").classList.add("hidden");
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
let activeStartupToken=null,activeStartupPromise=null,completedStartupToken=null;
async function start(s){
 if(!s){activeStartupToken=null;activeStartupPromise=null;completedStartupToken=null;return startSession(null)}
 const token=s.access_token;
 if(token===completedStartupToken&&profile)return;
 if(token===activeStartupToken&&activeStartupPromise)return activeStartupPromise;
 activeStartupToken=token;
 activeStartupPromise=startSession(s).then(()=>{if(activeStartupToken===token&&profile&&session?.access_token===token)completedStartupToken=token;}).finally(()=>{if(activeStartupToken===token)activeStartupPromise=null;});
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
  // session lookup can fire close together on mobile; never run two profile/GPS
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
 // GIS and other secondary panels are declared outside startEnms(). Expose
 // only their shared application dependencies, keeping live session state in
 // getters so updates are never copied into stale global values.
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
 },7000);
 document.head.appendChild(loader);
 loadSupabaseLibrary();
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bootEvoApp,{once:true});else bootEvoApp();

async function renderMaterialManagement(){
 const v=$("view");if(!admin()){v.innerHTML=msg("Nuk keni leje për këtë faqe.","error");return}
 v.innerHTML=shell("Materialet / Depoja","Regjistro materialet që ke në depo dhe çdo hyrje apo dalje sipas projektit.",'<button type="button" id="materialRefreshBtn">↻ Rifresko</button>')+
 '<div class="grid" id="materialStats"></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">'+
 '<section class="card"><h3>+ Regjistro material</h3><form id="materialCreateForm"><div class="field"><label>Emri i materialit</label><input name="name" required maxlength="160" placeholder="p.sh. ADSS 48F"></div><div class="field"><label>Kategoria</label><select name="category"><option>Kabllo optike</option><option>FDB / ODB</option><option>Splitter</option><option>FTB</option><option>Aksesorë</option><option>Pajisje</option><option>Tjetër</option></select></div><div class="field"><label>Kodi / SKU (opsional)</label><input name="sku" maxlength="80"></div><div class="field"><label>Njësia</label><select name="unit"><option>m</option><option>copë</option><option>set</option><option>paketë</option><option>km</option></select></div><div class="field"><label>Stoku minimal</label><input name="min_stock" type="number" min="0" step="0.001" value="0"></div><div class="field"><label>Sasia fillestare në depo</label><input name="opening_stock" type="number" min="0" step="0.001" value="0"></div><button class="primary" type="submit">Ruaj materialin</button></form></section>'+
 '<section class="card"><h3>↔ Hyrje / Dalje e materialit</h3><form id="materialMovementForm"><div class="field"><label>Materiali</label><select name="material_id" id="materialMovementSelect" required></select></div><div class="field"><label>Lëvizja</label><select name="movement_type"><option value="in">Hyrje në depo</option><option value="out">Dalje nga depo</option></select></div><div class="field"><label>Sasia</label><input name="quantity" type="number" min="0.001" step="0.001" required></div><div class="field"><label>Projekti</label><select name="project_id"><option value="">Pa projekt</option>'+cache.projects.filter(p=>p.status==="active").map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div class="field"><label>Shënim</label><input name="note" maxlength="1000" placeholder="p.sh. Material për zgjerim GPON"></div><button class="primary" type="submit">Regjistro lëvizjen</button></form><p class="small muted">Dalja nuk lejohet nëse stoku nuk mjafton. Historiku ruhet.</p></section></div>'+
 '<section class="card"><h3>Gjendja e depos</h3><div class="field"><input id="materialSearch" type="search" placeholder="Kërko materialin..."></div><div class="tablewrap"><table><thead><tr><th>Materiali</th><th>Kategoria</th><th>Stoku</th><th>Min.</th><th>Statusi</th></tr></thead><tbody id="materialRows"></tbody></table></div></section>'+
 '<section class="card"><h3>Historiku i lëvizjeve</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Materiali</th><th>Lëvizja</th><th>Sasia</th><th>Projekti</th><th>Shënimi</th></tr></thead><tbody id="materialMovementRows"></tbody></table></div></section>';
 const [mr,hr]=await Promise.all([db.from("evo_materials").select("*").order("name"),db.from("evo_material_movements").select("*").order("created_at",{ascending:false}).limit(150)]);
 if(mr.error||hr.error){v.insertAdjacentHTML("afterbegin",'<div class="card">'+msg("Nuk u lexuan materialet: "+esc((mr.error||hr.error).message),"error")+'</div>');return}
 const materials=mr.data||[],moves=hr.data||[],low=materials.filter(x=>x.is_active&&Number(x.current_stock)<=Number(x.min_stock)).length;
 $("materialStats").innerHTML=stat("Materiale aktive",materials.filter(x=>x.is_active).length,"Në katalog")+stat("Nën stokun minimal",low,"Kërkojnë furnizim")+stat("Lëvizje të regjistruara",moves.length,"150 të fundit");
 $("materialMovementSelect").innerHTML=materials.filter(x=>x.is_active).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' ('+esc(x.current_stock)+' '+esc(x.unit)+')</option>').join("");
 const draw=q=>{q=(q||"").toLowerCase();const list=materials.filter(x=>(x.name+" "+x.category+" "+(x.sku||"")).toLowerCase().includes(q));$("materialRows").innerHTML=list.map(x=>'<tr><td><b>'+esc(x.name)+'</b><div class="small muted">'+esc(x.sku||"")+'</div></td><td>'+esc(x.category)+'</td><td>'+esc(x.current_stock)+' '+esc(x.unit)+'</td><td>'+esc(x.min_stock)+' '+esc(x.unit)+'</td><td>'+(x.is_active?(Number(x.current_stock)<=Number(x.min_stock)?'<span class="pill amber">Stok i ulët</span>':'<span class="pill green">Në rregull</span>'):'Joaktiv')+'</td></tr>').join("")||'<tr><td colspan="5">Nuk u gjet material.</td></tr>'};draw("");$("materialSearch").oninput=e=>draw(e.target.value);
 $("materialMovementRows").innerHTML=moves.map(x=>{const m=materials.find(z=>z.id===x.material_id),p=cache.projects.find(z=>z.id===x.project_id);return '<tr><td>'+esc(new Date(x.created_at).toLocaleString("sq-AL"))+'</td><td>'+esc(m?.name||"—")+'</td><td>'+(x.movement_type==="in"?"Hyrje":"Dalje")+'</td><td>'+esc(x.quantity)+' '+esc(x.unit)+'</td><td>'+esc(p?.name||"—")+'</td><td>'+esc(x.note||"")+'</td></tr>'}).join("")||'<tr><td colspan="6">Nuk ka ende lëvizje.</td></tr>';
 $("materialRefreshBtn").onclick=()=>renderMaterialManagement();
 $("materialCreateForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const fd=new FormData(e.currentTarget),opening=Number(fd.get("opening_stock")||0),min=Number(fd.get("min_stock")||0);if(opening<0||min<0)throw Error("Sasia nuk mund të jetë negative.");const {data,error}=await db.from("evo_materials").insert({name:String(fd.get("name")).trim(),category:fd.get("category"),sku:String(fd.get("sku")||"").trim()||null,unit:fd.get("unit"),min_stock:min,created_by:session.user.id}).select("*").single();if(error)throw error;if(opening>0){const {error:me}=await db.from("evo_material_movements").insert({material_id:data.id,movement_type:"in",quantity:opening,unit:data.unit,note:"Gjendja fillestare",created_by:session.user.id});if(me)throw me}await refresh();go("materials")}catch(err){alert("Materiali nuk u ruajt: "+(err.message||"Gabim"))}finally{b.disabled=false}};
 $("materialMovementForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const fd=new FormData(e.currentTarget),id=String(fd.get("material_id")),type=String(fd.get("movement_type")),m=materials.find(x=>x.id===id),project=String(fd.get("project_id")||"");const {error}=await db.from("evo_material_movements").insert({material_id:id,movement_type:type,quantity:Number(fd.get("quantity")),unit:m?.unit||"copë",project_id:type==="out"?(project||null):null,note:String(fd.get("note")||"").trim(),created_by:session.user.id});if(error)throw error;await refresh();go("materials")}catch(err){alert("Lëvizja nuk u regjistrua: "+(err.message||"Gabim"))}finally{b.disabled=false}};
}


let evoGisMap=null,evoGisLayer=null,evoGisDraftLayer=null,evoGisDraftPoints=[],evoGisAssets=[],evoGisSelected=null,evoGisGeometry=null;
function loadEvoLeaflet(){
 if(window.L)return Promise.resolve(window.L);
 if(window.__evoLeafletPromise)return window.__evoLeafletPromise;
 window.__evoLeafletPromise=(async()=>{
  const cssUrls=["https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css","https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"];
  let cssLoaded=false,lastError;
  for(const href of cssUrls){try{await new Promise((resolve,reject)=>{const link=document.createElement("link");link.rel="stylesheet";link.href=href;link.dataset.evoLeaflet="1";const timer=setTimeout(()=>{link.remove();reject(new Error("CSS timeout"))},7000);link.onload=()=>{clearTimeout(timer);resolve()};link.onerror=()=>{clearTimeout(timer);link.remove();reject(new Error("CSS unavailable"))};document.head.appendChild(link)});cssLoaded=true;break}catch(e){lastError=e}}
  if(!cssLoaded)throw lastError||new Error("Stilet e hartës nuk u ngarkuan.");
  const jsUrls=["https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js","https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];
  let jsLoaded=false;
  for(const src of jsUrls){try{await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=src;script.dataset.evoLeaflet="1";script.async=true;const timer=setTimeout(()=>{script.remove();reject(new Error("Leaflet timeout"))},9000);script.onload=()=>{clearTimeout(timer);window.L?resolve():reject(new Error("Leaflet nuk u inicializua"))};script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error("CDN i hartës nuk u përgjigj"))};document.head.appendChild(script)});jsLoaded=true;break}catch(e){lastError=e}}
  if(!jsLoaded||!window.L)throw lastError||new Error("Harta Leaflet nuk u ngarkua. Provo rifreskimin.");
  return window.L;
 })().catch(error=>{window.__evoLeafletPromise=null;throw error});
 return window.__evoLeafletPromise;
}
async function evoLoadMarkerCluster(){
 if(L.markerClusterGroup)return true;
 if(window.__evoMarkerClusterPromise)return window.__evoMarkerClusterPromise;
 window.__evoMarkerClusterPromise=(async()=>{
  const css=["https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/MarkerCluster.css","https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css"];
  const js=["https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js","https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"];
  for(const href of css){try{if(!document.querySelector('link[data-evo-markercluster="1"]'))await new Promise((resolve,reject)=>{const el=document.createElement("link");el.rel="stylesheet";el.href=href;el.dataset.evoMarkercluster="1";el.onload=resolve;el.onerror=()=>{el.remove();reject(Error("cluster css"))};document.head.appendChild(el)});break}catch(e){}}
  for(const src of js){try{await new Promise((resolve,reject)=>{const el=document.createElement("script");el.src=src;el.async=true;el.onload=resolve;el.onerror=()=>{el.remove();reject(Error("cluster js"))};document.head.appendChild(el)});if(L.markerClusterGroup)return true}catch(e){}}
  return false;
 })().catch(()=>false);
 return window.__evoMarkerClusterPromise;
}
async function evoFetchAllGisAssets(activeOnly=false){
 const pageSize=1000,all=[];
 for(let from=0;from<100000;from+=pageSize){
  let query=db.from("evo_gis_assets").select("*").order("created_at",{ascending:false}).range(from,from+pageSize-1);
  if(activeOnly)query=query.eq("is_active",true);
  const {data,error}=await query;
  if(error)return {data:null,error};
  const batch=data||[];all.push(...batch);
  if(batch.length<pageSize)break;
 }
 return {data:all,error:null};
}
function evoAddBaseLayers(map){
 const osm=L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:20,attribution:"© OpenStreetMap",crossOrigin:true});
 const carto=L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",{maxZoom:20,attribution:"© OpenStreetMap © CARTO",subdomains:"abcd",crossOrigin:true});
 const satellite=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Imagery © Esri",crossOrigin:true});
 const labels=L.tileLayer("https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Labels © Esri",opacity:.95,crossOrigin:true});
 satellite.addTo(map);labels.addTo(map);
 const control=L.control.layers({"Satelitore Esri":satellite,"Rrugore":osm,"E lehtë":carto},{"Emrat e vendeve":labels},{position:"topright",collapsed:true}).addTo(map);
 return {osm,carto,satellite,labels,control};
}
async function evoEnableGoogleBasemap(map,baseLayers,mapId){
 const notice=document.createElement("div");notice.className="small muted";notice.style.cssText="margin-top:6px;padding:7px 10px;border:1px solid #38506b;border-radius:8px;background:#0b1b30";
 const host=document.getElementById(mapId);if(host?.parentElement)host.insertAdjacentElement("afterend",notice);
 const say=t=>{if(notice.isConnected)notice.textContent=t};
 try{
  const auth=await db.auth.getSession();const token=auth?.data?.session?.access_token;
  if(!token){say("Google Maps nuk u aktivizua: sesioni mungon. Pamja satelitore Esri mbetet aktive.");return}
  const response=await fetch("/api/google-drive/start?maps=1",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
  const config=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(config.error||"Konfigurimi Google Maps nuk u lexua.");
  if(!config.configured||!config.apiKey){say("Google Maps pret çelësin API. Esri Satellite është aktiv përkohësisht; shto GOOGLE_MAPS_API_KEY në Vercel për Google Hybrid/Satellite.");return}
  const loadScript=(src)=>new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.async=true;s.onload=resolve;s.onerror=()=>reject(Error("Nuk u ngarkua komponenti Google Maps."));document.head.appendChild(s)});
  if(!window.google?.maps)await loadScript("https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(config.apiKey)+"&loading=async&v=weekly");
  if(!L.gridLayer?.googleMutant)await loadScript("https://unpkg.com/leaflet.gridlayer.googlemutant@0.16.0/dist/Leaflet.GoogleMutant.js");
  if(!L.gridLayer?.googleMutant)throw Error("Google basemap plugin nuk u inicializua.");
  const googleSatellite=L.gridLayer.googleMutant({type:"satellite",maxZoom:21,attribution:"Google"});
  const googleHybrid=L.gridLayer.googleMutant({type:"hybrid",maxZoom:21,attribution:"Google"});
  baseLayers.control.addBaseLayer(googleHybrid,"Google Hybrid");
  baseLayers.control.addBaseLayer(googleSatellite,"Google Satellite");
  map.removeLayer(baseLayers.satellite);map.removeLayer(baseLayers.labels);googleHybrid.addTo(map);
  say("Google Hybrid aktiv: imazhe satelitore dhe emra rrugësh. Objektet GPON ruhen si shtresa të ndara.");
 }catch(err){say("Google Maps nuk u ngarkua: "+(err.message||"Gabim")+". Esri Satellite mbetet aktiv.");}
}
function evoGisPointIcon(color,type){
 const labels={olt:"OL",odf:"OD",fdb:"FD",splitter:"SP",joint:"NY",unknown:"?"};
 const label=labels[type]||"GP";
 return L.divIcon({className:"evo-gis-pin-wrap",html:'<span class="evo-gis-pin" style="--pin:'+color+'"><span class="evo-gis-pin-label">'+label+'</span></span>',iconSize:[24,30],iconAnchor:[12,29]});
}
function evoGisAddStyles(){
 if(document.getElementById("evoGisVisualStyles"))return;
 const style=document.createElement("style");style.id="evoGisVisualStyles";style.textContent=".evo-gis-pin-wrap{background:transparent;border:0}.evo-gis-pin{display:block;width:17px;height:17px;background:var(--pin);border:2px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px #0009;position:relative}.evo-gis-pin:after{content:'';position:absolute;width:5px;height:5px;left:4px;top:4px;background:#fff;border-radius:50%}.evo-gis-tooltip{background:#101827;color:#fff;border:1px solid #ffffff88;border-radius:5px;font-weight:700;padding:3px 6px;box-shadow:0 2px 6px #0008}.evo-gis-tooltip:before{border-top-color:#101827}";
 style.textContent+=".evo-gis-pin-label{position:absolute;left:1px;top:1px;width:13px;height:13px;display:flex;align-items:center;justify-content:center;color:#fff;font:700 6px/1 Arial,sans-serif;transform:rotate(45deg);text-shadow:0 1px 2px #000;pointer-events:none}";document.head.appendChild(style);
}
const evoGisTypes={olt:"OLT",odf:"ODF",fdb:"FDB / ODB / FTB",splitter:"Splitter",joint:"Nyje / Splice",cable:"Kabllo optike",coverage:"Zonë e mbuluar",unknown:"Të paklasifikuara"};
const evoGisColors={olt:"#eab308",odf:"#06b6d4",fdb:"#ef4444",splitter:"#22c55e",joint:"#a855f7",cable:"#38bdf8",coverage:"#f97316",unknown:"#9ca3af"};
async function loadEvoZip(){if(window.JSZip)return;const urls=["https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js","https://unpkg.com/jszip@3.10.1/dist/jszip.min.js"];let last;for(const src of urls){try{await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.async=true;const timer=setTimeout(()=>{s.remove();reject(new Error("KMZ library timeout"))},9000);s.onload=()=>{clearTimeout(timer);window.JSZip?resolve():reject(new Error("JSZip nuk u inicializua"))};s.onerror=()=>{clearTimeout(timer);s.remove();reject(new Error("CDN KMZ unavailable"))};document.head.appendChild(s)});return}catch(e){last=e}}throw last||new Error("Nuk u ngarkua lexuesi KMZ.")}
function evoKmlText(node,tag){const x=node.getElementsByTagNameNS("http://www.opengis.net/kml/2.2",tag)[0];return x?(x.textContent||"").trim():""}
function evoKmlGeometry(node){
 const tag=node?.localName,ns="http://www.opengis.net/kml/2.2";
 if(tag==="Point"){const c=evoKmlCoords(evoKmlText(node,"coordinates"));return c.length?{type:"Point",coordinates:c[0]}:null}
 if(tag==="LineString"){const c=evoKmlCoords(evoKmlText(node,"coordinates"));return c.length>=2?{type:"LineString",coordinates:c}:null}
 if(tag==="Polygon"){
  const rings=[];
  for(const boundary of Array.from(node.children).filter(x=>x.localName==="outerBoundaryIs"||x.localName==="innerBoundaryIs")){
   const ringNode=Array.from(boundary.getElementsByTagNameNS(ns,"LinearRing"))[0];
   if(!ringNode)continue;
   const coords=evoKmlCoords(evoKmlText(ringNode,"coordinates"));
   if(coords.length>=4)rings.push(coords);
  }
  return rings.length?{type:"Polygon",coordinates:rings}:null;
 }
 if(tag==="MultiGeometry"){
  const parts=Array.from(node.children).map(evoKmlGeometry).filter(Boolean);
  if(!parts.length)return null;
  const types=new Set(parts.map(g=>g.type));
  if(types.size===1){
   const type=parts[0].type;
   if(type==="Point")return {type:"MultiPoint",coordinates:parts.map(g=>g.coordinates)};
   if(type==="LineString")return {type:"MultiLineString",coordinates:parts.map(g=>g.coordinates)};
   if(type==="Polygon")return {type:"MultiPolygon",coordinates:parts.map(g=>g.coordinates)};
  }
  return {type:"GeometryCollection",geometries:parts};
 }
 return null;
}
function evoKmlCoords(raw){return raw.trim().split(/\s+/).map(t=>{const p=t.split(",").map(Number);if(p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return null;return p.length>2&&Number.isFinite(p[2])?[p[0],p[1],p[2]]:[p[0],p[1]]}).filter(Boolean)}
function evoClassifyGis(name,desc,folder,kind){if(["LineString","MultiLineString"].includes(kind))return "cable";if(["Polygon","MultiPolygon"].includes(kind))return "coverage";const t=(name+" "+desc+" "+folder).toLowerCase();if(/^\s*s\s*\d+\s*$/.test(String(name||""))||/^\s*spl?\s*\d+[-/]\s*[a-z0-9]+\s*$/.test(String(name||"")))return "splitter";if(/\bolt\b|olt[- _]|central/.test(t))return "olt";if(/\bodf\b/.test(t))return "odf";if(/fdb|odb|ftb|distribution box|kabinet/.test(t))return "fdb";if(/splitter|1x[2481632]|1:8|1:16|1:32/.test(t))return "splitter";if(/splice|spajs|junt|joint|xhunt|nyje/.test(t))return "joint";return "unknown"}
async function evoSha256(value){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("")}
function evoUniqueGisAssets(items){const seenLines=new Set();return (items||[]).filter(asset=>{const g=asset?.geometry;if(!g||!["LineString","MultiLineString"].includes(g.type))return true;const key=evoGeometryDedupKey(g);if(seenLines.has(key))return false;seenLines.add(key);return true})}
function evoGeometryDedupKey(geom){const round=n=>Math.round(Number(n)*1e6)/1e6;const point=geom.type==="Point"?geom.coordinates.map(round):null;if(point)return "P:"+JSON.stringify(point);if(geom.type==="LineString"){const a=[];for(const p of geom.coordinates||[]){const q=p.map(round);if(!a.length||JSON.stringify(q)!==JSON.stringify(a[a.length-1]))a.push(q)}const b=[...a].reverse();const sa=JSON.stringify(a),sb=JSON.stringify(b);return "L:"+(sa<sb?sa:sb)}if(geom.type==="MultiLineString"){return "ML:"+JSON.stringify((geom.coordinates||[]).map(line=>evoGeometryDedupKey({type:"LineString",coordinates:line})).sort())}return JSON.stringify(geom)}
async function importEvoKmz(file,summaryId="gisImportSummary",onComplete=renderEvoGIS){if(!file||!file.size)throw Error("Skedari është bosh ose nuk u lexua. Zgjidhe përsëri.");let kmlText="";const fileName=(file.name||"").toLowerCase();if(fileName.endsWith(".kml")){kmlText=await file.text()}else{await loadEvoZip();const sig=new Uint8Array(await file.slice(0,4).arrayBuffer());if(!(sig[0]===0x50&&sig[1]===0x4b)){const preview=(await file.slice(0,256).text()).trimStart();if(/^(<\?xml|<kml\b|<Document\b)/i.test(preview)){kmlText=await file.text()}else{throw Error("Skedari nuk ka strukturë KMZ/ZIP të vlefshme. Eksportoje përsëri nga Google Earth si KMZ ose zgjidhe skedarin KML.")}}else{let zip;try{zip=await JSZip.loadAsync(file)}catch(e){throw Error("KMZ është i dëmtuar ose i paplotë. Shkarko/eksporto përsëri skedarin nga Google Earth. ("+(e.message||"ZIP i pavlefshëm")+")")}const kmlFile=Object.values(zip.files).find(x=>/\.kml$/i.test(x.name)&&!x.dir);if(!kmlFile)throw Error("Në KMZ nuk u gjet dokumenti KML.");kmlText=await kmlFile.async("text")}}const xml=new DOMParser().parseFromString(kmlText,"application/xml");if(xml.querySelector("parsererror"))throw Error("KML nuk mund të lexohet.");const ns="http://www.opengis.net/kml/2.2",groups=new Map();let placemarkCount=0,folderCount=xml.getElementsByTagNameNS(ns,"Folder").length,missingGeometry=0;
 const walk=(node,path)=>{for(const child of Array.from(node.children)){const tag=child.localName;if(tag==="Folder"){const nm=evoKmlText(child,"name")||"Folder pa emër";walk(child,[...path,nm])}else if(tag==="Document"||tag==="kml"){walk(child,path)}else if(tag==="Placemark"){placemarkCount++;const name=evoKmlText(child,"name")||"Objekt pa emër";const desc=evoKmlText(child,"description");const geomNode=Array.from(child.children).find(x=>["Point","LineString","Polygon","MultiGeometry"].includes(x.localName));const geom=geomNode?evoKmlGeometry(geomNode):null;if(!geom){missingGeometry++;return;}const kind=geom.type;const folder=path.join(" / ");const sig=evoGeometryDedupKey(geom);if(!groups.has(sig))groups.set(sig,{geometry:geom,kind,name,description:desc,folder,aliases:[]});const g=groups.get(sig);g.aliases.push({name,folder,description:desc});if((desc.length+name.length)>(g.description.length+g.name.length)){g.name=name;g.description=desc;g.folder=folder}}}};walk(xml.documentElement,[]);
 let outsideKosovo=0;const rows=[];for(const g of groups.values()){if(!evoKosovoContainsGeometry(g.geometry)){outsideKosovo++;continue}const aliases=[];const seen=new Set();for(const a of g.aliases){const k=[a.name,a.folder,a.description].join("|");if(!seen.has(k)){seen.add(k);aliases.push(a)}}const folderList=[...new Set(aliases.map(a=>a.folder).filter(Boolean))];const description=(g.description||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,1900);const sig=await evoSha256(JSON.stringify(g.geometry));const assetType=evoClassifyGis(g.name,description,folderList.join(" "),g.kind);const rawName=String(g.name||"").trim();const safeName=rawName.length>=2?rawName:("Pa emër · "+(evoGisTypes[assetType]||"Objekt")+" · "+sig.slice(0,6));rows.push({asset_type:assetType,name:safeName.slice(0,160),code:null,description,geometry:g.geometry,is_active:true,created_by:session.user.id,source_folder:folderList.join(" | ").slice(0,2000),source_names:aliases,source_file:file.name,source_key:sig,updated_at:new Date().toISOString()})}
 const tally=rows.reduce((o,r)=>(o[r.asset_type]=(o[r.asset_type]||0)+1,o),{});$(summaryId).innerHTML='<b>Analiza përfundoi</b><div class="small">Placemark: '+placemarkCount+' · Folderë: '+folderCount+' · Brenda Kosovës: '+rows.length+' · Jashtë Kosovës: '+outsideKosovo+' · Pa gjeometri: '+missingGeometry+' · Dublikata të bashkuara: '+(placemarkCount-rows.length-outsideKosovo-missingGeometry)+'</div><div class="small">'+Object.entries(tally).map(([k,v])=>(evoGisTypes[k]||k)+": "+v).join(" · ")+'</div><button type="button" class="primary" id="gisImportConfirm">Importo '+rows.length+' objekte unike</button><div class="small muted">Emrat dhe folderët alternativë ruhen si metadata. Objektet e paidentifikuara ruhen si “Të paklasifikuara”. Koordinatat nuk ndryshohen.</div>';
 $("gisImportConfirm").onclick=async()=>{const btn=$("gisImportConfirm");btn.disabled=true;let inserted=0,completed=0;const chunkSize=25;try{for(let i=0;i<rows.length;i+=chunkSize){const batch=rows.slice(i,i+chunkSize);let lastError=null,ok=false;for(let attempt=1;attempt<=3&&!ok;attempt++){const {data,error}=await db.from("evo_gis_assets").upsert(batch,{onConflict:"source_key",ignoreDuplicates:true}).select("id");if(!error){inserted+=(data||[]).length;ok=true}else{lastError=error;if(attempt<3)await new Promise(resolve=>setTimeout(resolve,700*attempt))}}if(!ok)throw new Error("Blloku "+(i+1)+"–"+Math.min(i+chunkSize,rows.length)+": "+(lastError?.message||"Gabim i panjohur"));completed=Math.min(i+chunkSize,rows.length);btn.textContent="Importuar/verifikuar "+completed+"/"+rows.length+" · të reja: "+inserted}$(summaryId).insertAdjacentHTML("beforeend",'<p><b>Importi përfundoi.</b> U shtuan '+inserted+' objekte të reja; objektet ekzistuese u anashkaluan pa dublikim.</p>');await onComplete()}catch(err){btn.disabled=false;alert("Importi u ndal pas kontrollit të "+completed+"/"+rows.length+" objekteve. Të dhënat e ruajtura mbeten të sigurta; shtyp përsëri Importo për të vazhduar pa dublikata. Detaji: "+(err.message||"Gabim"));}};
}
async function renderEvoGISWorker(){
 const v=$("view");
 v.innerHTML=shell("Google Earth · Harta e punimeve","Harta interaktive e rrjetit në Kosovë. Shiko objektet ekzistuese dhe propozo korrigjime; ndryshimet bëhen zyrtare vetëm pas miratimit.")+
 '<section class="card"><div class="small muted">Harta zyrtare është vetëm për lexim. Zgjedh një objekt ose vendos një pozicion të ri; propozimi nuk ndryshon hartën zyrtare.</div><div class="field" style="max-width:420px;margin-top:12px"><label for="gisWorkerProjectFilter">Shfaq projektin</label><select id="gisWorkerProjectFilter"><option value="all">Të gjitha projektet</option><option value="none">Pa projekt</option>'+cache.projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div id="evoGisWorkerMap" style="height:440px;min-height:340px;border-radius:12px;overflow:hidden;margin-top:12px;background:#111827"></div><div id="gisWorkerHint" class="small muted" style="margin-top:8px">Kliko në hartë për të vendosur koordinatat e punës.</div></section>'+
 '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px"><section class="card"><h3>Propozo ndryshim në hartë</h3><form id="gisWorkerForm"><div class="field"><label>Veprimi</label><select name="action" id="gisWorkerAction"><option value="create">Shto objekt të ri</option><option value="update">Korrigjo objekt ekzistues</option></select></div><div class="field"><label>Objekti ekzistues (për korrigjim)</label><select name="asset_id" id="gisWorkerAsset"><option value="">Zgjedh objektin</option></select></div><div class="field"><label>Lloji</label><select name="asset_type" id="gisWorkerType">'+Object.entries(evoGisTypes).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join("")+'</select></div><div class="field"><label>Emri *</label><input name="name" id="gisWorkerName" required maxlength="160"></div><div class="field"><label>Kodi / ID</label><input name="code" id="gisWorkerCode" maxlength="100"></div><div class="field"><label>Projekti</label><select name="project_id" id="gisWorkerProject"><option value="">Pa projekt</option>'+cache.projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div class="field"><label>Përshkrimi</label><textarea name="description" id="gisWorkerDescription" maxlength="2000"></textarea></div><div class="field"><label>Shënim për drejtorin *</label><textarea name="comment" id="gisWorkerComment" required maxlength="1000" placeholder="Çfarë pune u krye dhe çfarë duhet korrigjuar?"></textarea></div><button class="primary" id="gisWorkerSubmit" type="submit">Dërgo për miratim</button></form><p class="small muted">Koordinatat e zgjedhura ruhen në propozim. Nuk ndryshohet asnjë objekt zyrtar pa miratim.</p></section><section class="card"><h3>Objektet në hartë</h3><input id="gisWorkerSearch" type="search" placeholder="Kërko emër ose kod"><div id="gisWorkerAssets" style="display:grid;gap:8px;max-height:420px;overflow:auto;margin-top:10px"></div><h3 style="margin-top:18px">Propozimet e mia</h3><div id="gisWorkerRequests"></div></section></div>';
 try{await loadEvoLeaflet();await evoLoadMarkerCluster()}catch(error){$("evoGisWorkerMap").innerHTML=msg(error.message,"error");return}
 await evoLoadKosovoBoundary();
 const [assetRes,reqRes]=await Promise.all([evoFetchAllGisAssets(true),db.from("evo_gis_change_requests").select("*").order("created_at",{ascending:false}).limit(100)]);
 if(assetRes.error){$("evoGisWorkerMap").innerHTML=msg("Nuk u lexua harta: "+assetRes.error.message,"error");return}
 if(reqRes.error){$("gisWorkerRequests").innerHTML=msg("Nuk u lexuan propozimet: "+reqRes.error.message,"error")}
 const assets=evoUniqueGisAssets((assetRes.data||[]).filter(a=>evoKosovoContainsGeometry(a.geometry))),requests=reqRes.data||[];
 evoGisAddStyles();const map=L.map("evoGisWorkerMap",{preferCanvas:true});const bounds=L.latLngBounds([[41.85,19.95],[43.27,21.80]]);map.setMaxBounds(bounds.pad(0.015));map.options.maxBoundsViscosity=1;map.fitBounds(bounds,{padding:[18,18]});const evoBaseLayers=evoAddBaseLayers(map);
 const layer=L.featureGroup().addTo(map),draft=L.featureGroup().addTo(map);evoEnableGoogleBasemap(map,evoBaseLayers,"evoGisWorkerMap");let selected=null,points=[],geometry=null;
 const typeLabel=k=>evoGisTypes[k]||k;
 const selectedWorkerProject=()=>$("gisWorkerProjectFilter").value||"all";const filteredWorkerAssets=()=>assets.filter(a=>{const p=selectedWorkerProject();return p==="all"||(p==="none"?!a.project_id:a.project_id===p)});
 const draw=()=>{layer.clearLayers();const points=L.markerClusterGroup?L.markerClusterGroup({showCoverageOnHover:false,spiderfyOnMaxZoom:true,disableClusteringAtZoom:15,maxClusterRadius:46,chunkedLoading:true}):L.layerGroup();filteredWorkerAssets().forEach(a=>{const color=evoGisColors[a.asset_type]||"#ddd";if(a.geometry?.type==="Point"){const ll=L.latLng(a.geometry.coordinates[1],a.geometry.coordinates[0]);const marker=L.marker(ll,{icon:evoGisPointIcon(color,a.asset_type)});marker.bindPopup("<b>"+esc(a.name)+"</b><br>"+esc(typeLabel(a.asset_type))+(a.code?"<br>"+esc(a.code):""));marker.on("click",()=>choose(a));points.addLayer(marker)}else{const feature=L.geoJSON(a.geometry,{style:{color,weight:3,fillOpacity:.14}});feature.bindPopup("<b>"+esc(a.name)+"</b><br>"+esc(typeLabel(a.asset_type))+(a.code?"<br>"+esc(a.code):""));feature.on("click",()=>choose(a));feature.addTo(layer)}});if(points.getLayers().length)points.addTo(layer);};
 const drawDraft=()=>{draft.clearLayers();if(!points.length)return;const type=$("gisWorkerType").value;let l;if(type==="cable"&&points.length>=2)l=L.polyline(points,{color:"#f59e0b",weight:4,dashArray:"6 5"});else if(type==="coverage"&&points.length>=3)l=L.polygon(points,{color:"#f59e0b",fillOpacity:.12,dashArray:"6 5"});else l=L.circleMarker(points[points.length-1],{radius:9,color:"#f59e0b"});if(l)l.addTo(draft);};
 const choose=a=>{selected=a;$("gisWorkerAction").value="update";$("gisWorkerAsset").value=a.id;$("gisWorkerType").value=a.asset_type;$("gisWorkerName").value=a.name;$("gisWorkerCode").value=a.code||"";$("gisWorkerProject").value=a.project_id||"";$("gisWorkerDescription").value=a.description||"";points=[];geometry=JSON.parse(JSON.stringify(a.geometry));$("gisWorkerHint").textContent="Objekti u zgjodh: "+a.name+". Nëse duhet, kliko hartën për të propozuar koordinata të reja.";map.fitBounds(L.geoJSON(a.geometry).getBounds(),{padding:[24,24],maxZoom:17});drawDraft();};
 const list=()=>{const q=$("gisWorkerSearch").value.toLowerCase();$("gisWorkerAssets").innerHTML=filteredWorkerAssets().filter(a=>(a.name+" "+(a.code||"")+" "+(cache.projects.find(p=>p.id===a.project_id)?.name||"")).toLowerCase().includes(q)).map(a=>'<button type="button" data-worker-gis="'+esc(a.id)+'" style="text-align:left"><b>'+esc(a.name)+'</b><div class="small muted">'+esc(typeLabel(a.asset_type))+' · '+esc(a.code||"Pa kod")+'</div></button>').join("")||'<div class="empty">Nuk u gjet objekt.</div>';};
 $("gisWorkerAssets").onclick=e=>{const b=e.target.closest("[data-worker-gis]");if(b){const a=assets.find(x=>x.id===b.dataset.workerGis);if(a)choose(a)}};
 $("gisWorkerSearch").oninput=list;$("gisWorkerProjectFilter").onchange=()=>{draw();list();const bounds=layer.getBounds();if(bounds.isValid())map.fitBounds(bounds,{padding:[24,24],maxZoom:16});else map.fitBounds(L.latLngBounds([[41.85,19.95],[43.27,21.80]]),{padding:[18,18]})};
 $("gisWorkerAsset").innerHTML='<option value="">Zgjedh objektin</option>'+assets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+(a.code?" · "+esc(a.code):"")+'</option>').join("");
 $("gisWorkerAsset").onchange=()=>{const a=assets.find(x=>x.id===$("gisWorkerAsset").value);if(a)choose(a)};
 $("gisWorkerAction").onchange=()=>{selected=null;geometry=null;points=[];if($("gisWorkerAction").value==="create"){$("gisWorkerAsset").value="";$("gisWorkerName").value="";$("gisWorkerCode").value="";$("gisWorkerDescription").value="";}drawDraft();};
 $("gisWorkerType").onchange=()=>{points=[];geometry=null;drawDraft()};
 map.on("click",e=>{if(!evoPointInKosovo([e.latlng.lng,e.latlng.lat])){ $("gisWorkerHint").textContent="Pozicioni është jashtë kufirit të Kosovës. Zgjidh një pikë brenda Kosovës.";return}const t=$("gisWorkerType").value;if(t==="cable"||t==="coverage")points.push([e.latlng.lat,e.latlng.lng]);else points=[[e.latlng.lat,e.latlng.lng]];geometry=null;$("gisWorkerHint").textContent="Koordinata të zgjedhura: "+points.length+". Kliko përsëri për të vazhduar vijën ose zonën.";drawDraft()});
 $("gisWorkerForm").onsubmit=async e=>{e.preventDefault();const btn=$("gisWorkerSubmit");btn.disabled=true;try{const action=$("gisWorkerAction").value,type=$("gisWorkerType").value;let g=geometry;if(points.length){const coords=points.map(p=>[p[1],p[0]]);if(type==="cable"){if(coords.length<2)throw Error("Kablloja kërkon së paku 2 pika.");g={type:"LineString",coordinates:coords}}else if(type==="coverage"){if(coords.length<3)throw Error("Zona kërkon së paku 3 pika.");g={type:"Polygon",coordinates:[[...coords,coords[0]]]}}else g={type:"Point",coordinates:coords[coords.length-1]};}
 if(action==="update"&&!selected)throw Error("Zgjedh objektin ekzistues që dëshiron ta korrigjosh.");
 if(!g)throw Error("Vendos koordinatat në hartë ose zgjidh objektin ekzistues.");
 if(!evoKosovoContainsGeometry(g))throw Error("Objektet e EvoNetwork GIS lejohen vetëm brenda kufirit të Kosovës.");
 const data={asset_type:type,name:$("gisWorkerName").value.trim(),code:$("gisWorkerCode").value.trim()||null,project_id:$("gisWorkerProject").value||null,description:$("gisWorkerDescription").value.trim(),geometry:g};
 if(!data.name)throw Error("Shkruaj emrin e objektit.");
 const payload={asset_id:action==="update"?selected.id:null,action,proposed_data:{...data,_base_updated_at:action==="update"?selected.updated_at:null},comment:$("gisWorkerComment").value.trim(),created_by:session.user.id};
 const {error}=await db.from("evo_gis_change_requests").insert(payload);if(error)throw error;
 alert("Propozimi u dërgua. Harta zyrtare nuk është ndryshuar; pret miratimin e drejtorit.");$("gisWorkerComment").value="";$("gisWorkerAction").value="create";selected=null;geometry=null;points=[];drawDraft();const {data:rdata}=await db.from("evo_gis_change_requests").select("*").order("created_at",{ascending:false}).limit(100);$("gisWorkerRequests").innerHTML=(rdata||[]).map(r=>'<div class="card" style="margin:6px 0;padding:9px"><b>'+esc(r.proposed_data?.name||"Propozim")+'</b><div class="small">'+esc(r.action==="create"?"Shtim":"Korrigjim")+' · '+esc(r.status==="pending"?"Në pritje":r.status==="approved"?"Miratuar":"Refuzuar")+'</div></div>').join("")||'<div class="empty">Nuk ke propozime.</div>';
 }catch(err){alert("Propozimi nuk u ruajt: "+(err.message||"Gabim"))}finally{btn.disabled=false;}};
 draw();list();const workerBounds=layer.getBounds();if(workerBounds.isValid())map.fitBounds(workerBounds,{padding:[24,24],maxZoom:16});setTimeout(()=>map.invalidateSize(),250);setTimeout(()=>map.invalidateSize(),900);$("gisWorkerRequests").innerHTML=requests.map(r=>'<div class="card" style="margin:6px 0;padding:9px"><b>'+esc(r.proposed_data?.name||"Propozim")+'</b><div class="small">'+esc(r.action==="create"?"Shtim":"Korrigjim")+' · '+esc(r.status==="pending"?"Në pritje":r.status==="approved"?"Miratuar":"Refuzuar")+'</div></div>').join("")||'<div class="empty">Nuk ke propozime.</div>';setTimeout(()=>map.invalidateSize(),100);
}
function evoXmlEscape(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[ch]))}
function evoGeometryToKml(geometry){
 if(!geometry)return "";
 const coords=list=>list.map(p=>p.map(v=>Number(v)).join(",")).join(" ");
 if(geometry.type==="Point")return "<Point><coordinates>"+coords([geometry.coordinates])+"</coordinates></Point>";
 if(geometry.type==="LineString")return "<LineString><tessellate>1</tessellate><coordinates>"+coords(geometry.coordinates)+"</coordinates></LineString>";
 if(geometry.type==="Polygon")return "<Polygon><outerBoundaryIs><LinearRing><coordinates>"+coords(geometry.coordinates?.[0]||[])+"</coordinates></LinearRing></outerBoundaryIs></Polygon>";
 if(geometry.type==="MultiLineString")return "<MultiGeometry>"+geometry.coordinates.map(line=>"<LineString><tessellate>1</tessellate><coordinates>"+coords(line)+"</coordinates></LineString>").join("")+"</MultiGeometry>";
 if(geometry.type==="MultiPoint")return "<MultiGeometry>"+geometry.coordinates.map(p=>"<Point><coordinates>"+coords([p])+"</coordinates></Point>").join("")+"</MultiGeometry>";
 if(geometry.type==="MultiPolygon")return "<MultiGeometry>"+geometry.coordinates.map(poly=>evoGeometryToKml({type:"Polygon",coordinates:poly})).join("")+"</MultiGeometry>";
 return "";
}
async function exportEvoGisKmz(assets){
 await loadEvoZip();
 const folders=new Map();
 for(const a of assets){const path=(a.source_folder||"").split(" | ").filter(Boolean);let current=folders;for(const part of path){if(!current.has(part))current.set(part,new Map());current=current.get(part)}if(!current.has("__items"))current.set("__items",[]);current.get("__items").push(a)}
 const placemark=a=>{const geom=evoGeometryToKml(a.geometry);if(!geom)return "";return "<Placemark><name>"+evoXmlEscape(a.name)+"</name><description>"+evoXmlEscape([a.code?"Kodi: "+a.code:"",a.description||"",a.asset_type?"Lloji: "+a.asset_type:"",a.id?"EVO ID: "+a.id:""].filter(Boolean).join("\n"))+"</description>"+geom+"</Placemark>"};
 const render=(tree)=>{let out="";for(const [name,value] of tree){if(name==="__items"){out+=value.map(placemark).join("");continue}out+="<Folder><name>"+evoXmlEscape(name)+"</name>"+render(value)+"</Folder>"}return out};
 const kml='<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>EvoNetwork GIS</name><description>Eksport nga ENMS · '+new Date().toISOString()+'</description>'+render(folders)+"</Document></kml>";
 const zip=new JSZip();zip.file("doc.kml",kml);const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="EvoNetwork-GIS-"+new Date().toISOString().slice(0,10)+".kmz";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
let evoKosovoBoundary=null,evoKosovoBoundaryPromise=null;
async function evoLoadKosovoBoundary(){
 if(evoKosovoBoundary)return evoKosovoBoundary;
 if(!evoKosovoBoundaryPromise)evoKosovoBoundaryPromise=fetch("https://raw.githubusercontent.com/Learti82/GeoJSON-Kosova/33fb6bcae9001bcdeb63b4b9db9a774816cacd8b/kosovo_38_municipalities.geojson",{cache:"force-cache"}).then(r=>{if(!r.ok)throw Error("Nuk u ngarkua kufiri zyrtar i Kosovës.");return r.json()}).then(g=>{if(g.type!=="FeatureCollection"||g.features?.length!==38)throw Error("Kufiri i Kosovës nuk kaloi verifikimin e 38 komunave.");evoKosovoBoundary=g;return g});
 return evoKosovoBoundaryPromise;
}
function evoPointInRing(point,ring){
 const x=point[0],y=point[1];let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
  const cross=(y-yi)*(xj-xi)-(x-xi)*(yj-yi);
  if(Math.abs(cross)<1e-10&&x>=Math.min(xi,xj)-1e-10&&x<=Math.max(xi,xj)+1e-10&&y>=Math.min(yi,yj)-1e-10&&y<=Math.max(yi,yj)+1e-10)return true;
  if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
 }
 return inside;
}
function evoPointInKosovo(point){
 if(!evoKosovoBoundary)return false;
 return evoKosovoBoundary.features.some(feature=>{
  const g=feature.geometry;if(!g)return false;
  const polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[];
  return polys.some(poly=>poly.length&&evoPointInRing(point,poly[0])&&!poly.slice(1).some(hole=>evoPointInRing(point,hole)));
 });
}
function evoKosovoContainsGeometry(geometry){
 if(!geometry||!evoKosovoBoundary)return false;
 const points=[];
 const walk=value=>{
  if(!Array.isArray(value))return;
  if(value.length>=2&&typeof value[0]==="number"&&typeof value[1]==="number"){points.push([value[0],value[1]]);return}
  value.forEach(walk);
 };
 const collect=geom=>{
  if(!geom)return;
  if(geom.type==="GeometryCollection"){(geom.geometries||[]).forEach(collect);return}
  walk(geom.coordinates);
 };
 collect(geometry);
 return points.length>0&&points.every(point=>evoPointInKosovo(point));
}

async function renderEvoEarth(){
 const v=$("view");
 v.innerHTML=shell("Google Earth","Google Earth është burimi i vetëm i hartës për punimet EvoNetwork.",'<a class="primary" href="https://earth.google.com/web/" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;padding:10px 14px;border-radius:9px;text-decoration:none;color:white">🌍 Hap Google Earth</a><button type="button" id="earthExportKmz">⇩ Eksporto punimet në KMZ</button><button type="button" id="earthRefresh">↻ Rifresko</button>')+
 '<section class="card"><h3>Arkivi i objekteve të ruajtura</h3><p class="small muted">Të dhënat e mëparshme ruhen në databazë. Ky panel nuk i fshin dhe nuk i ndryshon objektet ekzistuese.</p><div id="earthStats" class="grid"></div><div id="earthStatus" class="small muted">Duke lexuar arkivin…</div></section>'+
 '<section class="card"><div class="row" style="justify-content:space-between"><div><h3 style="margin:0 0 5px">Pamja direkte e KMZ-së aktuale</h3><p class="small muted" style="margin:0">Të gjitha objektet e ruajtura shfaqen në hartë, me folderët origjinalë. Kjo pamje është vetëm për shikim dhe nuk ndryshon databazën.</p></div><span class="pill">Harta live</span></div><div class="row" style="margin-top:12px"><div class="field" style="flex:1;min-width:190px"><label for="earthMapFilter">Zona / folderi</label><select id="earthMapFilter"><option value="all">Të gjitha objektet</option></select></div><button type="button" id="earthMapAll">🌐 Krejt Kosova</button><button type="button" id="earthMapRefresh">↻ Rifresko hartën</button></div><div id="earthDirectMap" style="height:clamp(390px,62vh,680px);min-height:390px;border-radius:12px;overflow:hidden;margin-top:12px;background:#071426"></div><div id="earthMapLegend" class="row" style="gap:8px;margin-top:10px"></div><div id="earthMapStatus" class="small muted" style="margin-top:8px">Duke përgatitur hartën…</div></section>'+
 ''+
 '<section class="card"><h3>Importo punimet nga Google Earth</h3><p class="small muted">Zgjidh skedarin KML ose KMZ të eksportuar nga Google Earth. Fillimisht analizohet dhe shfaqet përmbledhja; databaza ndryshohet vetëm pasi të konfirmosh importin.</p><div class="row"><input type="file" id="earthKmlFile" accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz"><button type="button" id="earthKmlAnalyze" class="primary">Analizo skedarin</button></div><div id="earthImportSummary" class="small" style="margin-top:12px"></div></section>';
 const status=$("earthStatus");
 $("earthKmlAnalyze").onclick=async()=>{
  const file=$("earthKmlFile").files?.[0];
  if(!file){alert("Zgjidh një skedar KML ose KMZ.");return}
  const button=$("earthKmlAnalyze"),summary=$("earthImportSummary");
  button.disabled=true;summary.textContent="Duke kontrolluar skedarin dhe kufirin e Kosovës…";
  try{
   await evoLoadKosovoBoundary();
   // Reuse the validated KML/KMZ parser and render its explicit confirmation in this page.
   await importEvoKmz(file,"earthImportSummary",renderEvoEarth)
  }catch(error){summary.textContent="Analiza dështoi: "+(error?.message||"Gabim i panjohur")}
  finally{button.disabled=false}
 };
 const pageSize=1000,assets=[];
 let error=null;
 for(let from=0;from<100000;from+=pageSize){
  const page=await db.from("evo_gis_assets").select("id,name,asset_type,source_file,source_folder,geometry,created_at,is_active").order("created_at",{ascending:false}).range(from,from+pageSize-1);
  if(page.error){error=page.error;break}
  const batch=page.data||[];assets.push(...batch);
  if(batch.length<pageSize)break;
 }
 if(error){status.textContent="Arkivi nuk u lexua: "+error.message;return}
 $("earthStats").innerHTML=stat("Objekte të ruajtura",assets.length,"Nga databaza ekzistuese")+stat("Aktive",assets.filter(x=>x.is_active).length,"Pa fshirje")+stat("Me gjeometri",assets.filter(x=>x.geometry).length,"Të eksportueshme");
 status.textContent="U lexuan "+assets.length+" objekte nga arkivi ekzistues. Asnjë rekord nuk u ndryshua.";
 const mapStatus=$("earthMapStatus");
 try{
  await loadEvoLeaflet();
  await evoLoadKosovoBoundary();
  const earthMap=L.map("earthDirectMap",{preferCanvas:true,zoomControl:true});
  const kosovoBounds=L.latLngBounds([[41.85,19.95],[43.27,21.80]]);
  earthMap.setMaxBounds(kosovoBounds.pad(.015));earthMap.options.maxBoundsViscosity=1;
  const base=evoAddBaseLayers(earthMap);
  const shapes=L.featureGroup().addTo(earthMap);
  let points=L.markerClusterGroup?L.markerClusterGroup({maxClusterRadius:34,spiderfyOnMaxZoom:true,showCoverageOnHover:false}):L.layerGroup();
  points.addTo(earthMap);
  const sourceFilter=$("earthMapFilter");
  const files=[...new Set(assets.map(a=>a.source_file).filter(Boolean))].sort();
  sourceFilter.innerHTML='<option value="all">Të gjitha objektet</option>'+files.map(file=>'<optgroup label="'+esc(file)+'"><option value="'+esc("file:"+file)+'">Të gjitha nga ky skedar</option>'+[...new Set(assets.filter(a=>a.source_file===file).map(a=>a.source_folder).filter(Boolean))].sort().map(folder=>'<option value="'+esc("folder:"+file+"::"+folder)+'">'+esc(folder)+'</option>').join("")+'</optgroup>').join("");
  const inKosovoMapBounds=geometry=>{
   if(!geometry)return false;const coords=[];
   const walk=value=>{if(!Array.isArray(value))return;if(value.length>=2&&typeof value[0]==="number"&&typeof value[1]==="number"){coords.push(value);return}value.forEach(walk)};
   const collect=g=>{if(!g)return;if(g.type==="GeometryCollection"){(g.geometries||[]).forEach(collect);return}walk(g.coordinates)};
   collect(geometry);
   return coords.length>0&&coords.every(c=>c[0]>=19.95&&c[0]<=21.80&&c[1]>=41.85&&c[1]<=43.27);
  };
  const filtered=()=>assets.filter(a=>{const v=sourceFilter.value;if(v==="all")return true;if(v.startsWith("file:"))return a.source_file===v.slice(5);if(v.startsWith("folder:")){const i=v.indexOf("::");return i>0&&a.source_file===v.slice(7,i)&&a.source_folder===v.slice(i+2)}return true}).filter(a=>a.is_active&&inKosovoMapBounds(a.geometry));
  const drawEarthAssets=()=>{
   shapes.clearLayers();points.clearLayers();
   const visible=filtered(),bounds=L.latLngBounds([]);
   visible.forEach(a=>{
    const color=evoGisColors[a.asset_type]||evoGisColors.unknown;
    try{
     if(a.geometry.type==="Point"){
      const c=a.geometry.coordinates;if(!Array.isArray(c)||c.length<2)return;
      const marker=L.marker([c[1],c[0]],{icon:L.divIcon({className:"evo-gis-point-icon",html:'<span style="display:block;width:15px;height:15px;border-radius:50%;background:'+color+';border:2px solid #fff;box-shadow:0 1px 7px #000b"></span>',iconSize:[19,19],iconAnchor:[9,9]})});
      marker.bindPopup("<b>"+esc(a.name||"Objekt pa emër")+"</b><br>"+esc(evoGisTypes[a.asset_type]||a.asset_type)+(a.code?"<br>"+esc(a.code):""));
      marker.bindTooltip(esc(a.name||""),{direction:"top",offset:[0,-8]});points.addLayer(marker);
     }else{
      const feature=L.geoJSON(a.geometry,{style:{color,weight:a.asset_type==="cable"?4:2,fillColor:color,fillOpacity:.16}});
      feature.bindPopup("<b>"+esc(a.name||"Objekt pa emër")+"</b><br>"+esc(evoGisTypes[a.asset_type]||a.asset_type)+(a.code?"<br>"+esc(a.code):""));
      feature.addTo(shapes);
     }
     const b=L.geoJSON(a.geometry).getBounds();if(b.isValid())bounds.extend(b);
    }catch(e){/* Ignore malformed geometry; keep the original database record untouched. */}
   });
   const total=visible.length;
   mapStatus.textContent=total+" nga "+assets.length+" objekte aktive të arkivit shfaqen në hartë brenda Kosovës. "+(assets.length-total)+" jashtë kufijve të hartës ose joaktive. Pamje vetëm për lexim; asnjë rekord nuk u ndryshua.";
   $("earthMapLegend").innerHTML=Object.entries(evoGisTypes).map(([k,n])=>'<span class="pill" style="border-left:4px solid '+evoGisColors[k]+'">'+esc(n)+'</span>').join("");
   if(bounds.isValid())earthMap.fitBounds(bounds,{padding:[28,28],maxZoom:15});else earthMap.fitBounds(kosovoBounds,{padding:[18,18]});
  };
  sourceFilter.onchange=drawEarthAssets;
  $("earthMapAll").onclick=()=>{sourceFilter.value="all";drawEarthAssets();earthMap.fitBounds(kosovoBounds,{padding:[18,18]})};
  $("earthMapRefresh").onclick=()=>{drawEarthAssets();setTimeout(()=>earthMap.invalidateSize(),100)};
  drawEarthAssets();
  setTimeout(()=>{earthMap.invalidateSize();const visible=filtered();const bounds=L.latLngBounds([]);visible.forEach(a=>{try{const b=L.geoJSON(a.geometry).getBounds();if(b.isValid())bounds.extend(b)}catch(e){}});if(bounds.isValid())earthMap.fitBounds(bounds,{padding:[28,28],maxZoom:15})},350);
 }catch(mapError){mapStatus.textContent="Harta nuk u ngarkua: "+(mapError.message||"Gabim i panjohur");}
 $("earthExportKmz").onclick=async()=>{const b=$("earthExportKmz");b.disabled=true;try{await exportEvoGisKmz(assets.filter(a=>a.is_active&&a.geometry));}catch(e){alert("Eksporti KMZ dështoi: "+(e.message||"Gabim"))}finally{b.disabled=false}};
 $("earthRefresh").onclick=()=>renderEvoEarth();
}

async function renderEvoGIS(){
 const v=$("view");if(!admin()){await renderEvoGISWorker();return}
 v.innerHTML=shell("Google Earth · Harta e punimeve","Harta interaktive e EvoNetwork për Kosovën. Të dhënat nga Google Earth shfaqen këtu brenda aplikacionit; puno dhe filtro sipas zonës/projektit.",'<button type="button" id="gisHaniView">📍 Hani i Elezit</button><button type="button" id="gisKosovoView">🌐 Krejt rrjeti</button><button type="button" id="gisSatelliteView">🛰 Pamja satelitore</button><button type="button" id="gisExportKmz">⇩ Eksporto KMZ</button><button type="button" id="gisGoogleDrive">☁ Lidh Google Drive</button><button type="button" id="gisRefresh">↻ Rifresko</button>')+
 '<div class="grid" id="gisStats"></div><section class="card"><h3>Propozimet e punëtorëve</h3><p class="small muted">Asnjë ndryshim nuk bëhet zyrtar pa miratimin tënd. Nëse objekti është ndryshuar ndërkohë, propozimi nuk mbishkruan versionin më të ri.</p><div id="gisPendingRequests">Duke lexuar propozimet…</div></section><section class="card"><h3>Importo hartën nga Google Earth (KMZ)</h3><p class="small muted">Pastron dublikatat sipas koordinatave, ruan folderët dhe emrat origjinalë, dhe i ndan objektet e paidentifikuara pa i humbur.</p><div class="row"><input type="file" id="gisKmzFile" accept=".kmz,.kml"><button type="button" id="gisKmzAnalyze">Analizo KMZ</button></div><div id="gisImportSummary" class="small" style="margin-top:10px"></div></section><section class="card"><div class="row" style="justify-content:space-between"><div><b>Harta e rrjetit</b><div class="small muted">Pikat: një klikim · Kabllot: të paktën 2 klikime · Zonat: të paktën 3 klikime</div></div><span class="pill">Pamje satelitore</span></div><div class="field" style="max-width:560px;margin-top:12px"><label for="gisSourceFilter">Shfaq zonën / folderin nga Google Earth</label><select id="gisSourceFilter"><option value="all">Të gjitha zonat dhe projektet</option></select><div class="small muted">Folderët ruhen sipas strukturës origjinale të Google Earth. Zgjedh një zonë për ta zmadhuar dhe parë veçmas.</div></div><div id="evoGisMap" style="height:480px;min-height:360px;border-radius:12px;overflow:hidden;margin-top:12px;background:#111827"></div><div class="row" id="gisLegend" style="gap:8px;margin-top:12px;flex-wrap:wrap"></div><div id="gisCoordinateHint" class="small muted" style="margin-top:8px">Zgjidh llojin e objektit dhe kliko në hartë.</div></section>'+
 '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px"><section class="card"><h3 id="gisFormTitle">+ Regjistro objekt GPON</h3><form id="gisAssetForm"><div class="field"><label>Lloji i objektit</label><select name="asset_type" id="gisAssetType">'+Object.entries(evoGisTypes).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join("")+'</select></div><div class="field"><label>Emri *</label><input name="name" required maxlength="160" placeholder="p.sh. FDB Talinoc 01"></div><div class="field"><label>Kodi / ID</label><input name="code" maxlength="100" placeholder="p.sh. FDB-001"></div><div class="field"><label>Projekti</label><select name="project_id"><option value="">Pa projekt</option>'+cache.projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></div><div class="field"><label>Përshkrimi</label><textarea name="description" maxlength="2000" placeholder="Kapaciteti, fibrat, splitter ratio, shënime..."></textarea></div><div class="row"><button class="primary" type="submit" id="gisSave">Ruaj objektin</button><button type="button" id="gisClear">Pastro</button></div></form><p class="small muted">Koordinatat ruhen si GeoJSON. Asnjë pikë nuk krijohet automatikisht ose me hamendje.</p></section>'+
 '<section class="card"><h3>Objektet e regjistruara</h3><div class="field"><input id="gisSearch" type="search" placeholder="Kërko emër, kod ose projekt..."></div><div id="gisAssetList" style="display:grid;gap:8px;max-height:560px;overflow:auto"></div></section></div>';
 try{await loadEvoLeaflet()}catch(error){$("evoGisMap").innerHTML=msg(error.message,"error");return}
 await evoLoadKosovoBoundary();
 const {data,error}=await evoFetchAllGisAssets(false);
 if(error){$("evoGisMap").innerHTML=msg("Nuk u lexuan objektet GIS: "+error.message,"error");return}
 evoGisAssets=evoUniqueGisAssets((data||[]).filter(a=>evoKosovoContainsGeometry(a.geometry)));
 const sourceSelect=$("gisSourceFilter");
 const sourceOptions=[...new Set(evoGisAssets.map(a=>a.source_file).filter(Boolean))].sort().map(file=>'<option value="'+esc("file:"+file)+'">Skedari: '+esc(file)+'</option>'+[...new Set(evoGisAssets.filter(a=>a.source_file===file).map(a=>a.source_folder).filter(Boolean))].sort().map(folder=>'<option value="'+esc("folder:"+file+"::"+folder)+'">↳ '+esc(folder)+' ('+evoGisAssets.filter(a=>a.source_file===file&&a.source_folder===folder).length+')</option>').join("")).join("");
 sourceSelect.innerHTML='<option value="all">Të gjitha zonat dhe projektet</option>'+sourceOptions;
 const loadGisRequests=async()=>{const {data:requests,error:reqError}=await db.from("evo_gis_change_requests").select("*").eq("status","pending").order("created_at",{ascending:true});const box=$("gisPendingRequests");if(reqError){box.innerHTML=msg("Nuk u lexuan propozimet: "+reqError.message,"error");return}if(!requests?.length){box.innerHTML='<div class="empty">Nuk ka propozime në pritje.</div>';return}box.innerHTML=requests.map(r=>'<div class="card" style="margin:8px 0;padding:12px"><div class="row" style="justify-content:space-between"><b>'+esc(r.proposed_data?.name||"Objekt pa emër")+'</b><span class="pill">'+(r.action==="create"?"Shtim i ri":"Korrigjim")+'</span></div><div class="small muted">'+esc(r.comment||"Pa shënim")+' · '+new Date(r.created_at).toLocaleString("sq-AL")+'</div><div class="small">Lloji: '+esc(evoGisTypes[r.proposed_data?.asset_type]||r.proposed_data?.asset_type||"—")+' · Kodi: '+esc(r.proposed_data?.code||"—")+'</div><div class="row" style="margin-top:8px"><button type="button" class="primary" data-gis-approve="'+esc(r.id)+'">Mirato</button><button type="button" class="danger" data-gis-reject="'+esc(r.id)+'">Refuzo</button><button type="button" data-gis-show="'+esc(r.id)+'">Shfaq në hartë</button></div></div>').join("");box.onclick=async e=>{const yes=e.target.closest("[data-gis-approve]"),no=e.target.closest("[data-gis-reject]"),show=e.target.closest("[data-gis-show]");const req=requests.find(x=>x.id===(yes?.dataset.gisApprove||no?.dataset.gisReject||show?.dataset.gisShow));if(!req)return;if(show){map.fitBounds(L.geoJSON(req.proposed_data.geometry).getBounds(),{padding:[25,25],maxZoom:17});return}if(no){if(!confirm("Ta refuzosh këtë propozim? Harta zyrtare mbetet e pandryshuar."))return;const {error:e2}=await db.from("evo_gis_change_requests").update({status:"rejected",reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq("id",req.id).eq("status","pending");if(e2){alert(e2.message);return}await loadGisRequests();return}if(yes){if(!confirm("Ta miratosh këtë ndryshim në hartën zyrtare?"))return;const d={...req.proposed_data};const base=d._base_updated_at;delete d._base_updated_at;let result;if(req.action==="create")result=await db.from("evo_gis_assets").insert({...d,created_by:session.user.id});else{const current=evoGisAssets.find(x=>x.id===req.asset_id);if(!current||current.updated_at!==base){alert("Ky objekt është ndryshuar pas propozimit. Nuk e mbishkruajmë versionin e ri. Refuzoje këtë propozim dhe kërko korrigjim të ri.");return}result=await db.from("evo_gis_assets").update({...d,updated_at:new Date().toISOString()}).eq("id",req.asset_id).eq("updated_at",base)}if(result.error){alert("Ndryshimi nuk u aplikua: "+result.error.message);return}const {error:reviewError}=await db.from("evo_gis_change_requests").update({status:"approved",reviewed_by:session.user.id,reviewed_at:new Date().toISOString()}).eq("id",req.id).eq("status","pending");if(reviewError){alert("Ndryshimi u aplikua, por statusi i propozimit nuk u përditësua: "+reviewError.message);return}await renderEvoGIS()}}};
 await loadGisRequests();
 const selectedGisSource=()=>$("gisSourceFilter")?.value||"all";
 const sourceFilteredAssets=()=>evoGisAssets.filter(a=>{const v=selectedGisSource();if(v==="all")return true;if(v.startsWith("file:"))return a.source_file===v.slice(5);if(v.startsWith("folder:")){const i=v.indexOf("::");return i>0&&a.source_file===v.slice(7,i)&&a.source_folder===v.slice(i+2)}return true});
 const updateGisStats=()=>{const scoped=sourceFilteredAssets().filter(a=>a.is_active);const counts=Object.fromEntries(Object.keys(evoGisTypes).map(k=>[k,scoped.filter(a=>a.asset_type===k).length]));$("gisStats").innerHTML=stat("Objekte aktive",scoped.length,"Në filtrin aktual")+stat("FDB / ODB / FTB",counts.fdb,"Pika të regjistruara")+stat("Splitterë",counts.splitter,"Pika të regjistruara")+stat("Kabllo / zona",counts.cable+counts.coverage,"Gjurmë dhe poligone")+stat("Të paklasifikuara",counts.unknown,"Të ruajtura, pa humbje")};
 updateGisStats();
 evoGisAddStyles();
 const map=L.map("evoGisMap",{preferCanvas:true});const evoKosovoBounds=L.latLngBounds([[41.85,19.95],[43.27,21.80]]);map.setMaxBounds(evoKosovoBounds.pad(0.015));map.options.maxBoundsViscosity=1;map.fitBounds(evoKosovoBounds,{padding:[18,18]});
 evoGisMap=map;const gisBaseLayers=evoAddBaseLayers(map);evoEnableGoogleBasemap(map,gisBaseLayers,"evoGisMap");$("gisGoogleDrive").onclick=async()=>{const b=$("gisGoogleDrive");b.disabled=true;try{const {data:{session:authSession}}=await db.auth.getSession();if(!authSession?.access_token)throw Error("Sesioni ka skaduar. Kyçu përsëri.");const response=await fetch("/api/google-drive/start",{method:"POST",headers:{Authorization:"Bearer "+authSession.access_token}});const result=await response.json().catch(()=>({}));if(!response.ok||!result.url)throw Error(result.error||"Nuk u nis lidhja Google Drive.");window.location.assign(result.url)}catch(err){alert("Google Drive: "+(err.message||"Gabim"));b.disabled=false}};$("gisSatelliteView").onclick=()=>{if(!map.hasLayer(gisBaseLayers.satellite)){map.removeLayer(gisBaseLayers.osm);map.removeLayer(gisBaseLayers.carto);gisBaseLayers.satellite.addTo(map)}(()=>{const b=getVisibleAssetBounds();if(b.isValid())map.fitBounds(b,{padding:[32,32],maxZoom:14});else map.fitBounds(evoKosovoBounds,{padding:[18,18]})})()};$("gisExportKmz").onclick=async()=>{const b=$("gisExportKmz");b.disabled=true;try{await exportEvoGisKmz(evoGisAssets.filter(a=>a.is_active));alert("KMZ u përgatit. Mund ta hapësh në Google Earth.")}catch(err){alert("Eksporti KMZ dështoi: "+(err.message||"Gabim"))}finally{b.disabled=false}};
 evoGisLayer=L.featureGroup().addTo(map);evoGisDraftLayer=L.featureGroup().addTo(map);$("gisKosovoView").onclick=()=>{const b=getVisibleAssetBounds();if(b.isValid())map.fitBounds(b,{padding:[32,32],maxZoom:14});else map.fitBounds(evoKosovoBounds,{padding:[18,18]})};$("gisKmzAnalyze").onclick=async()=>{const file=$("gisKmzFile").files[0];if(!file){alert("Zgjidh skedarin KMZ ose KML.");return}const b=$("gisKmzAnalyze");b.disabled=true;try{await importEvoKmz(file)}catch(err){alert("Analiza dështoi: "+(err.message||"Gabim"))}finally{b.disabled=false}};evoGisDraftPoints=[];evoGisSelected=null;evoGisGeometry=null;
 $("gisLegend").innerHTML=Object.entries(evoGisTypes).map(([k,n])=>'<span class="pill" style="border-left:4px solid '+evoGisColors[k]+'">'+n+'</span>').join("");
 const renderList=(query="")=>{const q=query.trim().toLowerCase();const list=sourceFilteredAssets().filter(a=>(a.name+" "+(a.code||"")+" "+(cache.projects.find(p=>p.id===a.project_id)?.name||"")+" "+evoGisTypes[a.asset_type]).toLowerCase().includes(q));$("gisAssetList").innerHTML=list.map(a=>'<div class="card" style="margin:0;padding:10px;border-left:4px solid '+(evoGisColors[a.asset_type]||"#999")+'"><div class="row" style="justify-content:space-between;align-items:flex-start"><button type="button" data-gis-select="'+esc(a.id)+'" style="border:0;background:transparent;text-align:left;padding:2px;flex:1"><b>'+esc(a.name)+'</b><div class="small muted">'+esc(evoGisTypes[a.asset_type])+' · '+esc(a.code||"Pa kod")+'</div></button>'+(a.is_active?'<button type="button" data-gis-disable="'+esc(a.id)+'" class="danger">Çaktivizo</button>':'<span class="pill">Joaktiv</span>')+'</div></div>').join("")||'<div class="empty">Nuk ka objekte GIS të regjistruara.</div>'};
 const pointLayer=L.layerGroup().addTo(map);let pointRecords=[];
 const renderPointClusters=()=>{
  pointLayer.clearLayers();
  const zoom=map.getZoom(),cellSize=zoom>=16?0:56,buckets=new Map();
  pointRecords.forEach(a=>{
   const ll=L.latLng(a.geometry.coordinates[1],a.geometry.coordinates[0]);
   const pixel=map.project(ll,zoom);
   const key=cellSize?Math.floor(pixel.x/cellSize)+":"+Math.floor(pixel.y/cellSize):a.id;
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push({asset:a,ll});
  });
  buckets.forEach(group=>{
   if(group.length===1){
    const {asset:a,ll}=group[0],color=evoGisColors[a.asset_type]||"#ddd";
    const marker=L.marker(ll,{icon:L.divIcon({className:"evo-gis-point-icon",html:'<span style="display:block;width:15px;height:15px;border-radius:50%;background:'+color+';border:2px solid #fff;box-shadow:0 1px 7px #000b"></span>',iconSize:[19,19],iconAnchor:[9,9]})});
    marker.bindPopup("<b>"+esc(a.name)+"</b><br>"+esc(evoGisTypes[a.asset_type]||a.asset_type)+(a.code?"<br>"+esc(a.code):""));
    marker.bindTooltip(esc(a.name),{permanent:zoom>=17,direction:"top",offset:[0,-8],className:"evo-gis-tooltip"});
    marker.on("click",()=>selectAsset(a));pointLayer.addLayer(marker);return;
   }
   const bounds=L.latLngBounds(group.map(x=>x.ll)),center=bounds.getCenter();
   const counts={};group.forEach(x=>{const k=evoGisTypes[x.asset.asset_type]||"Të paklasifikuara";counts[k]=(counts[k]||0)+1});
   const summary=Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([k,n])=>esc(k)+": "+n).join("<br>");
   const marker=L.marker(center,{icon:L.divIcon({className:"evo-gis-cluster-icon",html:'<div style="width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#075985;border:3px solid #fff;color:#fff;font:800 14px Arial;box-shadow:0 2px 9px #0009">'+group.length+'</div>',iconSize:[42,42],iconAnchor:[21,21]})});
   marker.bindPopup("<b>"+group.length+" objekte GPON</b><br>"+summary);
   marker.on("click",()=>{const next=Math.min(18,zoom+2);map.fitBounds(bounds,{padding:[35,35],maxZoom:next});if(map.getZoom()===zoom&&zoom<18)map.setView(center,next)});
   pointLayer.addLayer(marker);
  });
 };
 map.on("zoomend moveend",renderPointClusters);
 const drawAssets=()=>{
  evoGisLayer.clearLayers();pointRecords=[];
  const active=sourceFilteredAssets().filter(a=>a.is_active);
  active.forEach(a=>{
   const color=evoGisColors[a.asset_type]||"#ddd";
   if(a.geometry?.type==="Point"){pointRecords.push(a);return}
   if(a.geometry){const feature=L.geoJSON(a.geometry,{style:{color,weight:a.asset_type==="cable"?4:2,fillColor:color,fillOpacity:.16}});
    feature.bindPopup("<b>"+esc(a.name)+"</b><br>"+esc(evoGisTypes[a.asset_type]||a.asset_type)+(a.code?"<br>"+esc(a.code):""));
    feature.on("click",()=>selectAsset(a));feature.addTo(evoGisLayer)}
  });
  renderPointClusters();renderList($("gisSearch").value||"");
 };
 const drawDraft=()=>{evoGisDraftLayer.clearLayers();const type=$("gisAssetType").value;if(!evoGisDraftPoints.length)return;const latlngs=evoGisDraftPoints.map(p=>L.latLng(p[0],p[1]));if(type==="cable"&&latlngs.length>1)L.polyline(latlngs,{color:evoGisColors.cable,weight:5,dashArray:"8 6"}).addTo(evoGisDraftLayer);else if(type==="coverage"&&latlngs.length>2)L.polygon(latlngs,{color:evoGisColors.coverage,fillOpacity:.15}).addTo(evoGisDraftLayer);else latlngs.forEach(p=>L.circleMarker(p,{radius:8,color:evoGisColors[type],fillOpacity:.85}).addTo(evoGisDraftLayer));$("gisCoordinateHint").textContent=evoGisDraftPoints.length+" koordinata të zgjedhura. "+(type==="cable"?"Kablloja kërkon së paku 2 pika.":type==="coverage"?"Zona kërkon së paku 3 pika.":"Pika e fundit është koordinata aktive.")};
 const selectAsset=a=>{evoGisSelected=a.id;evoGisGeometry=a.geometry;evoGisDraftPoints=[];$("gisFormTitle").textContent="Redakto objektin GPON";const form=$("gisAssetForm");form.elements.namedItem("asset_type").value=a.asset_type;form.elements.namedItem("name").value=a.name;form.elements.namedItem("code").value=a.code||"";form.elements.namedItem("project_id").value=a.project_id||"";form.elements.namedItem("description").value=a.description||"";if(a.geometry?.type==="Point"){const c=a.geometry.coordinates;$("gisCoordinateHint").textContent="Koordinata: "+c[1].toFixed(6)+", "+c[0].toFixed(6)}else $("gisCoordinateHint").textContent="Objekti u zgjodh. Kliko hartën për të vizatuar gjeometrinë e re.";map.fitBounds(L.geoJSON(a.geometry).getBounds(),{padding:[25,25],maxZoom:17})};
 map.on("click",e=>{if(!evoPointInKosovo([e.latlng.lng,e.latlng.lat])){ $("gisCoordinateHint").textContent="Pozicioni është jashtë kufirit të Kosovës. Zgjidh një pikë brenda Kosovës.";return}const type=$("gisAssetType").value;if(type==="cable"||type==="coverage")evoGisDraftPoints.push([e.latlng.lat,e.latlng.lng]);else evoGisDraftPoints=[[e.latlng.lat,e.latlng.lng]];evoGisGeometry=null;drawDraft()});
 $("gisAssetType").onchange=()=>{evoGisDraftPoints=[];evoGisGeometry=null;drawDraft()};
 $("gisSearch").oninput=e=>renderList(e.target.value);
 $("gisAssetList").onclick=async e=>{const pick=e.target.closest("[data-gis-select]"),disable=e.target.closest("[data-gis-disable]");if(pick){const a=evoGisAssets.find(x=>x.id===pick.dataset.gisSelect);if(a)selectAsset(a)}if(disable){const id=disable.dataset.gisDisable;if(!confirm("A dëshiron ta çaktivizosh këtë objekt në hartë? Historiku ruhet."))return;const {error:upError}=await db.from("evo_gis_assets").update({is_active:false,updated_at:new Date().toISOString()}).eq("id",id);if(upError){alert("Nuk u çaktivizua: "+upError.message);return}await renderEvoGIS()}};
 $("gisClear").onclick=()=>{evoGisSelected=null;evoGisGeometry=null;evoGisDraftPoints=[];$("gisAssetForm").reset();$("gisFormTitle").textContent="+ Regjistro objekt GPON";$("gisCoordinateHint").textContent="Zgjidh llojin e objektit dhe kliko në hartë.";drawDraft()};
 $("gisAssetForm").onsubmit=async e=>{e.preventDefault();const b=$("gisSave");b.disabled=true;try{const fd=new FormData(e.currentTarget),type=String(fd.get("asset_type"));let geometry=evoGisGeometry;if(evoGisDraftPoints.length){const coords=evoGisDraftPoints.map(p=>[p[1],p[0]]);if(type==="cable"){if(coords.length<2)throw Error("Kablloja kërkon së paku 2 pika në hartë.");geometry={type:"LineString",coordinates:coords}}else if(type==="coverage"){if(coords.length<3)throw Error("Zona kërkon së paku 3 pika në hartë.");const ring=[...coords,coords[0]];geometry={type:"Polygon",coordinates:[ring]}}else geometry={type:"Point",coordinates:coords[coords.length-1]}}if(!geometry||!["Point","LineString","Polygon","MultiPolygon"].includes(geometry.type))throw Error("Vendos koordinatat duke klikuar në hartë.");if(!evoKosovoContainsGeometry(geometry))throw Error("Objektet e EvoNetwork GIS lejohen vetëm brenda kufirit të Kosovës.");const values={asset_type:type,name:String(fd.get("name")||"").trim(),code:String(fd.get("code")||"").trim()||null,project_id:String(fd.get("project_id")||"")||null,description:String(fd.get("description")||"").trim(),geometry,updated_at:new Date().toISOString()};const result=evoGisSelected?await db.from("evo_gis_assets").update(values).eq("id",evoGisSelected):await db.from("evo_gis_assets").insert({...values,created_by:session.user.id});if(result.error)throw result.error;await renderEvoGIS()}catch(error){alert("Objekti GIS nuk u ruajt: "+(error.message||"Gabim"))}finally{b.disabled=false}};
 const getVisibleAssetBounds=()=>{const bounds=L.latLngBounds([]);sourceFilteredAssets().filter(a=>a.is_active&&a.geometry).forEach(a=>{try{const layer=L.geoJSON(a.geometry);const b=layer.getBounds();if(b.isValid())bounds.extend(b)}catch(e){}});return bounds};$("gisSourceFilter").onchange=()=>{updateGisStats();drawAssets();const b=getVisibleAssetBounds();if(b.isValid())map.fitBounds(b,{padding:[28,28],maxZoom:17});else map.fitBounds(evoKosovoBounds,{padding:[18,18]})};$("gisHaniView").onclick=()=>{if($("gisSourceFilter").value!=="all"){$("gisSourceFilter").value="all";updateGisStats();drawAssets()}map.setView([42.15,21.30],14)};$("gisKosovoView").onclick=()=>{if($("gisSourceFilter").value!=="all"){$("gisSourceFilter").value="all";updateGisStats();drawAssets()}const b=getVisibleAssetBounds();if(b.isValid())map.fitBounds(b,{padding:[28,28],maxZoom:14});else map.fitBounds(evoKosovoBounds,{padding:[18,18]})};$("gisRefresh").onclick=()=>renderEvoGIS();drawAssets();const workBounds=getVisibleAssetBounds();if(workBounds.isValid())map.fitBounds(workBounds,{padding:[32,32],maxZoom:14});else map.fitBounds(evoKosovoBounds,{padding:[18,18]});setTimeout(()=>{map.invalidateSize();const activeBounds=getVisibleAssetBounds();if(activeBounds.isValid())map.fitBounds(activeBounds,{padding:[32,32],maxZoom:14});},300);setTimeout(()=>map.invalidateSize(),1000);
}

