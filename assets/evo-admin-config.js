(()=>{"use strict";
const adminPageIds=new Set(["core","workers","terms","finances","buildingbook","materials","guidelines","adminconfig"]);
const groups=[
 {id:"modules",label:"Modulet",fields:["admin_page_labels"]},
 {id:"projects",label:"Projektet",fields:["display_name","visibility"]},
 {id:"reports",label:"Raportet",fields:["required_fields","status_labels"]},
 {id:"installations",label:"Instalimet",fields:["required_fields","status_labels"]},
 {id:"contracts",label:"Kontratat",fields:["active_contract_id"]},
 {id:"notifications",label:"Njoftimet",fields:["enabled","schedule"]}
];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function request(method,body,query=""){
 const session=await window.evoCoreGetSession();
 if(!session?.access_token)throw new Error("Sesioni ka skaduar. Hyr përsëri.");
 const response=await fetch("/api/admin-config"+query,{method,cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},...(body?{body:JSON.stringify(body)}:{})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||"Kërkesa dështoi (HTTP "+response.status+").");
 return result;
}
window.renderEvoAdminConfig=async root=>{
 root.innerHTML='<div class="pagehead"><div class="pagehead-main"><span class="evo-page-icon">⚙</span><div class="pagehead-copy"><h1>Konfigurimi EVO</h1><div class="muted">Ruajtje e versionuar e cilësimeve të lejuara. Nuk ndryshon llogaritë, rolet apo raportet operative.</div></div></div></div><section class="card" style="margin-bottom:14px"><div id="evoConfigStatus" class="notice">Duke lexuar konfigurimin...</div><div class="formgrid"><div class="field"><label for="evoConfigGroup">Kategoria</label><select id="evoConfigGroup">'+groups.map(g=>'<option value="'+g.id+'">'+g.label+'</option>').join("")+'</select></div><div class="field"><label>Versioni aktual</label><input id="evoConfigRevision" readonly value="—"></div><div class="field full"><label for="evoConfigJson">Vlerat (JSON)</label><textarea id="evoConfigJson" rows="9" spellcheck="false" style="font-family:monospace"></textarea><small class="muted" id="evoConfigFields"></small></div></div><div class="actions"><button type="button" class="primary" id="evoConfigSave">Ruaj ndryshimet</button><button type="button" id="evoConfigReload">Rifresko</button></div></section><section class="card"><div class="row" style="justify-content:space-between"><h3>Historiku i versioneve</h3><button type="button" id="evoConfigHistoryReload">Rifresko historikun</button></div><div id="evoConfigHistory" class="muted">Duke ngarkuar...</div></section>';
 const $=id=>root.querySelector("#"+id);
 let revision=0,values={};
 const applyLabels=()=>{
  const labels=values.modules?.admin_page_labels||{};
  window.evoAdminPageLabels=Object.fromEntries(Object.entries(labels).filter(([key,value])=>adminPageIds.has(key)&&typeof value==="string"));
  Object.entries(window.evoAdminPageLabels).forEach(([page,label])=>{
   const button=[...document.querySelectorAll("#nav button[data-page]")].find(item=>item.dataset.page===page);
   const span=button?.querySelector("span");if(span)span.textContent=label;
  });
 };
 const status=(message,error=false)=>{$("evoConfigStatus").className="notice"+(error?" error":"");$("evoConfigStatus").textContent=message;};
 const load=async()=>{
  status("Duke lexuar konfigurimin...");
  try{const data=await request("GET");revision=Number(data.revision||0);values=data.values||{};applyLabels();$("evoConfigRevision").value=String(revision);fillGroup();status("Konfigurimi u lexua. Versioni "+revision+".");await history();}
  catch(error){status(error.message+" Nëse tabelat ende nuk janë krijuar, ruajtja do të aktivizohet pas migrimit të miratuar.",true);$("evoConfigHistory").textContent="Historiku nuk është i disponueshëm.";}
 };
 const fillGroup=()=>{const group=$("evoConfigGroup").value;const current=values[group]||{};$("evoConfigJson").value=JSON.stringify(current,null,2);$("evoConfigFields").textContent="Fushat e lejuara: "+groups.find(g=>g.id===group).fields.join(", ");};
 const history=async()=>{
  try{const data=await request("GET",null,"?view=history");const items=data.history||[];$("evoConfigHistory").innerHTML=items.length?'<div class="tablewrap"><table><thead><tr><th>Versioni</th><th>Kategoria</th><th>Data</th><th>Veprimi</th></tr></thead><tbody>'+items.map(x=>'<tr><td>#'+esc(x.revision)+'</td><td>'+esc(x.change_group)+'</td><td>'+esc(x.changed_at?new Date(x.changed_at).toLocaleString("sq-AL"):"—")+'</td><td><button type="button" data-evo-rollback="'+Number(x.revision)+'">Rikthe</button></td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Nuk ka ende versione të ruajtura.</p>';}
  catch(error){$("evoConfigHistory").textContent=error.message;}
 };
 $("evoConfigGroup").addEventListener("change",fillGroup);
 $("evoConfigReload").addEventListener("click",load);
 $("evoConfigHistoryReload").addEventListener("click",history);
 $("evoConfigSave").addEventListener("click",async()=>{
  const button=$("evoConfigSave");button.disabled=true;
  try{const group=$("evoConfigGroup").value;let parsed;try{parsed=JSON.parse($("evoConfigJson").value)}catch(_){throw new Error("JSON nuk është i vlefshëm.");}
   if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)||!Object.keys(parsed).length)throw new Error("Vendos një objekt JSON me të paktën një fushë.");
   const saved=await request("POST",{expected_revision:revision,group,values:parsed});revision=Number(saved.revision);values=saved.values||{};applyLabels();$("evoConfigRevision").value=String(revision);fillGroup();status("U ruajt me sukses. Versioni i ri: "+revision+".");await history();
  }catch(error){status(error.message,true);}finally{button.disabled=false;}
 });
 $("evoConfigHistory").addEventListener("click",async event=>{
  const button=event.target.closest("[data-evo-rollback]");if(!button)return;
  const target=Number(button.dataset.evoRollback);if(!Number.isSafeInteger(target)||!confirm("A dëshiron ta rikthesh konfigurimin në versionin #"+target+"?"))return;
  button.disabled=true;
  try{const saved=await request("POST",{action:"rollback",target_revision:target,expected_revision:revision});revision=Number(saved.revision);values=saved.values||{};applyLabels();$("evoConfigRevision").value=String(revision);fillGroup();status("Konfigurimi u rikthye si version i ri #"+revision+".");await history();}
  catch(error){status(error.message,true);}finally{button.disabled=false;}
 });
 await load();
};
})();