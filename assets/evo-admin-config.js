(()=>{"use strict";
const adminPageIds=["core","workers","terms","finances","buildingbook","materials","guidelines","adminconfig"];
const groups=[
 {id:"modules",label:"Modulet"},
 {id:"projects",label:"Projektet"},
 {id:"reports",label:"Raportet"},
 {id:"installations",label:"Instalimet"},
 {id:"contracts",label:"Kontratat"},
 {id:"notifications",label:"Njoftimet"}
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
 root.innerHTML='<div class="pagehead"><div class="pagehead-main"><span class="evo-page-icon">⚙</span><div class="pagehead-copy"><h1>Administrimi EVO</h1><div class="muted">Ndrysho cilësimet nga EVO, pa hyrë në platformat teknike.</div></div></div></div><section class="card"><div id="evoConfigStatus" class="notice">Duke lexuar konfigurimin...</div><div class="formgrid"><div class="field"><label for="evoConfigGroup">Çfarë dëshiron të ndryshosh?</label><select id="evoConfigGroup">'+groups.map(g=>'<option value="'+g.id+'">'+g.label+'</option>').join("")+'</select></div><div class="field"><label>Versioni i konfigurimit</label><input id="evoConfigRevision" readonly value="—"></div></div><div id="evoConfigEditor" class="formgrid" style="margin-top:16px"></div><div class="actions" style="margin-top:16px"><button type="button" class="primary" id="evoConfigSave">Ruaj ndryshimet</button><button type="button" id="evoConfigReload">Rifresko</button></div><p class="small muted">Ndryshimet ruhen me version dhe mund të rikthehen. Llogaritë, raportet e dorëzuara, çmimet dhe pagat nuk ndryshohen nga ky konfigurim.</p></section><section class="card"><div class="row" style="justify-content:space-between"><h3>Historiku dhe rikthimi</h3><button type="button" id="evoConfigHistoryReload">Rifresko historikun</button></div><div id="evoConfigHistory" class="muted">Duke ngarkuar...</div></section>';
 const $=id=>root.querySelector("#"+id);
 let revision=0,values={};
 const status=(message,error=false)=>{$("evoConfigStatus").className="notice"+(error?" error":"");$("evoConfigStatus").textContent=message;};
 const input=(id,label,value="",type="text",hint="")=>'<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" value="'+esc(value)+'">'+(hint?'<small class="muted">'+hint+'</small>':"")+'</div>';
 const textarea=(id,label,value="",hint="")=>'<div class="field full"><label for="'+id+'">'+label+'</label><textarea id="'+id+'" rows="5">'+esc(value)+'</textarea>'+(hint?'<small class="muted">'+hint+'</small>':"")+'</div>';
 const renderEditor=()=>{
  const group=$("evoConfigGroup").value,v=values[group]||{};let html="";
  if(group==="modules"){
   const labels=v.admin_page_labels||{};
   html='<div class="field full"><b>Emrat e moduleve në menu</b><span class="small muted">Ndrysho emrin që shfaqet në panelin e drejtorit.</span></div>';
   const names={core:"EVO CORE",workers:"Punëtorët",terms:"Projektet",finances:"Financat",buildingbook:"Kolaudimi",materials:"Materialet",guidelines:"Njoftimet",adminconfig:"Konfigurimi EVO"};
   html+=adminPageIds.map(id=>input("cfg-label-"+id,names[id],labels[id]||names[id])).join("");
  }else if(group==="projects"){
   html+=input("cfg-display-name","Emërtimi i projekteve",v.display_name||"");
   html+='<div class="field"><label for="cfg-visibility">Projektet që shfaqen</label><select id="cfg-visibility"><option value="all">Të gjitha</option><option value="active">Vetëm aktive</option><option value="hidden">Të fshehura</option></select></div>';
  }else if(group==="reports"||group==="installations"){
   html+=textarea("cfg-required-fields","Fushat e formularit (një për rresht)",Array.isArray(v.required_fields)?v.required_fields.join("\n"):"","Vetëm emrat e fushave. Nuk fshihen të dhënat ekzistuese.");
   const labels=v.status_labels||{};
   html+=textarea("cfg-status-labels","Emrat e statuseve (një për rresht: kodi = emri)",Object.entries(labels).map(([k,val])=>k+" = "+val).join("\n"),"Shembull: done = E kryer");
  }else if(group==="contracts"){
   html+=input("cfg-contract-id","ID e kontratës aktive",v.active_contract_id||"","text","Përdor ID-në e kontratës ekzistuese. Ndërrimi i kontratës kërkon verifikim të lidhjes së projektit.");
  }else if(group==="notifications"){
   html+='<div class="field"><label for="cfg-notifications-enabled">Njoftimet</label><select id="cfg-notifications-enabled"><option value="true">Aktive</option><option value="false">Joaktive</option></select></div>';
   html+=textarea("cfg-notifications-schedule","Orari i njoftimeve (format JSON)",JSON.stringify(v.schedule||{},null,2),"Ky orar ruhet si konfigurim; aktivizimi në dërgimin real kërkon lidhjen e modulit të njoftimeve.");
  }
  $("evoConfigEditor").innerHTML=html;
  if(group==="projects"&&$("cfg-visibility"))$("cfg-visibility").value=v.visibility||"all";
  if(group==="notifications"&&$("cfg-notifications-enabled"))$("cfg-notifications-enabled").value=String(v.enabled!==false);
 };
 const collect=()=>{
  const group=$("evoConfigGroup").value;let out={};
  if(group==="modules"){
   const labels={};adminPageIds.forEach(id=>{const el=$("cfg-label-"+id);if(el&&el.value.trim())labels[id]=el.value.trim();});out.admin_page_labels=labels;
  }else if(group==="projects"){
   const name=$("cfg-display-name").value.trim();if(name)out.display_name=name;out.visibility=$("cfg-visibility").value;
  }else if(group==="reports"||group==="installations"){
   out.required_fields=$("cfg-required-fields").value.split("\n").map(x=>x.trim()).filter(Boolean);
   const labels={};$("cfg-status-labels").value.split("\n").forEach(line=>{const i=line.indexOf("=");if(i>0){const k=line.slice(0,i).trim(),v=line.slice(i+1).trim();if(k&&v)labels[k]=v;}});out.status_labels=labels;
  }else if(group==="contracts"){
   const id=$("cfg-contract-id").value.trim();out.active_contract_id=id||null;
  }else if(group==="notifications"){
   out.enabled=$("cfg-notifications-enabled").value==="true";try{out.schedule=JSON.parse($("cfg-notifications-schedule").value||"{}");}catch(_){throw new Error("Orari i njoftimeve nuk ka format të vlefshëm.");}
  }
  return out;
 };
 const applyLabels=()=>{
  const labels=values.modules?.admin_page_labels||{};
  window.evoAdminPageLabels=Object.fromEntries(Object.entries(labels).filter(([key,value])=>adminPageIds.includes(key)&&typeof value==="string"));
  Object.entries(window.evoAdminPageLabels).forEach(([page,label])=>{
   const button=[...document.querySelectorAll("#nav button[data-page]")].find(item=>item.dataset.page===page);
   const span=button?.querySelector("span");if(span)span.textContent=label;
  });
 };
 const history=async()=>{
  try{const data=await request("GET",null,"?view=history");const items=data.history||[];$("evoConfigHistory").innerHTML=items.length?'<div class="tablewrap"><table><thead><tr><th>Versioni</th><th>Kategoria</th><th>Data</th><th>Veprimi</th></tr></thead><tbody>'+items.map(x=>'<tr><td>#'+esc(x.revision)+'</td><td>'+esc(x.change_group)+'</td><td>'+esc(x.changed_at?new Date(x.changed_at).toLocaleString("sq-AL"):"—")+'</td><td><button type="button" data-evo-rollback="'+Number(x.revision)+'">Rikthe</button></td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Nuk ka ende versione të ruajtura.</p>';}
  catch(error){$("evoConfigHistory").textContent=error.message;}
 };
 const load=async()=>{
  status("Duke lexuar konfigurimin...");
  try{const data=await request("GET");revision=Number(data.revision||0);values=data.values||{};applyLabels();$("evoConfigRevision").value=String(revision);renderEditor();status("Konfigurimi u lexua. Versioni "+revision+".");await history();}
  catch(error){status(error.message,true);$("evoConfigHistory").textContent="Historiku nuk është i disponueshëm.";}
 };
 $("evoConfigGroup").addEventListener("change",renderEditor);
 $("evoConfigReload").addEventListener("click",load);
 $("evoConfigHistoryReload").addEventListener("click",history);
 $("evoConfigSave").addEventListener("click",async()=>{
  const button=$("evoConfigSave");button.disabled=true;
  try{const group=$("evoConfigGroup").value,submitted=collect();if(!Object.keys(submitted).length)throw new Error("Plotëso të paktën një fushë.");
   const saved=await request("POST",{expected_revision:revision,group,values:submitted});revision=Number(saved.revision);values=saved.values||{};applyLabels();$("evoConfigRevision").value=String(revision);renderEditor();status("Ndryshimet u ruajtën. Versioni i ri: "+revision+".");await history();
  }catch(error){status(error.message,true);}finally{button.disabled=false;}
 });
 $("evoConfigHistory").addEventListener("click",async event=>{
  const button=event.target.closest("[data-evo-rollback]");if(!button)return;
  const target=Number(button.dataset.evoRollback);if(!Number.isSafeInteger(target)||!confirm("A dëshiron ta rikthesh konfigurimin në versionin #"+target+"?"))return;
  button.disabled=true;
  try{const saved=await request("POST",{action:"rollback",target_revision:target,expected_revision:revision});revision=Number(saved.revision);values=saved.values||{};applyLabels();$("evoConfigRevision").value=String(revision);renderEditor();status("Konfigurimi u rikthye si version i ri #"+revision+".");await history();}
  catch(error){status(error.message,true);}finally{button.disabled=false;}
 });
 await load();
};
})();