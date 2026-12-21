const {createClient}=require("@supabase/supabase-js");
const { requireEvoOwner } = require("../lib/evo-owner-auth.cjs");
const webpush=require("web-push");
const reportIntel=require("../assets/evo-report-intelligence.js");
const {normalizeUnit}=require("../lib/evo-intelligence.cjs");
const {extractImplementedMaterials}=require("../lib/evo-intervention-materials.cjs");
const send=(res,status,body)=>res.status(status).json(body);
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"})}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!secret)return send(res,503,{error:"Konfigurimi i EVO nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:auth,error:ae}=await user.auth.getUser(token);if(ae||!auth.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:p,error:pe}=await db.from("profiles").select("id,role,is_active").eq("id",auth.user.id).maybeSingle();
  if(pe||!p||p.is_active===false||!["admin","worker"].includes(p.role))return send(res,403,{error:"Llogaria nuk është aktive."});
   if(p.role==="admin"&&!requireEvoOwner(auth.user.id,res))return;
  const b=req.body||{},action=String(b.action||"");
  if(action==="list"){
   const {data:allTasks,error:te}=await db.from("evo_priority_tasks").select("id,title,client_name,description,location,due_date,project_id,target_project_id,target_subproject_id,created_by,created_at,is_active,claimed_by,claimed_at,closed_at,resolution_note").order("created_at",{ascending:false});if(te)throw te;
   const updateColumns="id,task_id,worker_id,status,accepted_at,started_at,completed_at,completion_comment,updated_at";
   let allUpdates=[];
   if(p.role==="admin"){const {data,error}=await db.from("evo_priority_task_updates").select(updateColumns).order("updated_at",{ascending:false});if(error)throw error;allUpdates=data||[];}
   else{
    const claimedTaskIds=(allTasks||[]).filter(x=>x.claimed_by).map(x=>x.id);
    const ownQuery=db.from("evo_priority_task_updates").select(updateColumns).eq("worker_id",auth.user.id).order("updated_at",{ascending:false});
    const claimedQuery=claimedTaskIds.length?db.from("evo_priority_task_updates").select(updateColumns).in("task_id",claimedTaskIds).order("updated_at",{ascending:false}):Promise.resolve({data:[],error:null});
    const [ownResult,claimedResult]=await Promise.all([ownQuery,claimedQuery]);if(ownResult.error)throw ownResult.error;if(claimedResult.error)throw claimedResult.error;
    allUpdates=[...new Map([...(ownResult.data||[]),...(claimedResult.data||[])].map(x=>[x.id,x])).values()];
   }
   const tasks=allTasks||[];
   const updates=p.role==="admin"?(allUpdates||[]):(allUpdates||[]).filter(update=>
    update.worker_id===auth.user.id ||
    tasks.some(task=>task.id===update.task_id && task.claimed_by===update.worker_id)
   );
   const idsPeople=[...new Set([...tasks.map(x=>x.claimed_by).filter(Boolean),...(p.role==="admin"?tasks.map(x=>x.created_by):[]),...updates.map(x=>x.worker_id)])];
   const {data:people,error:pe2}=idsPeople.length?await db.from("profiles").select("id,full_name,role,is_active").in("id",idsPeople):{data:[],error:null};if(pe2)throw pe2;
   return send(res,200,{tasks,updates,workers:people||[]});
  }
  if(action==="create"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund të krijojë detyra."});
   const title=String(b.title||"").trim(),clientName=String(b.client_name||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim();
   const targetProjectId=String(b.target_project_id||""),targetSubprojectId=String(b.target_subproject_id||"");
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   if(title.length<2||title.length>160||clientName.length<2||clientName.length>200||location.length<3||location.length>300||description.length<5||description.length>4000)return send(res,400,{error:"Plotëso titullin, lokacionin dhe detajet teknike."});
   if(!uuid.test(targetProjectId))return send(res,400,{error:"Drejtori duhet ta lidhë intervenimin me një projekt aktiv."});
   const {data:project,error:projectError}=await db.from("projects").select("id,status").eq("name","Intervenimet").eq("status","active").maybeSingle();if(projectError)throw projectError;if(!project)return send(res,409,{error:'Projekti aktiv "Intervenimet" nuk u gjet.'});
   const {data:targetProject,error:targetProjectError}=await db.from("projects").select("id,status,contract_id").eq("id",targetProjectId).eq("status","active").maybeSingle();if(targetProjectError)throw targetProjectError;
   if(!targetProject||targetProject.id===project.id||!targetProject.contract_id)return send(res,409,{error:"Zgjidh një projekt pune aktiv me kontratë të lidhur."});
   const {data:linkedContract,error:linkedContractError}=await db.from("evo_contracts").select("id,status").eq("id",targetProject.contract_id).maybeSingle();if(linkedContractError)throw linkedContractError;
   if(!linkedContract||linkedContract.status!=="active")return send(res,409,{error:"Kontrata e projektit të zgjedhur nuk është aktive."});
   const {data:targetSubprojects,error:targetSubprojectsError}=await db.from("evo_project_subprojects").select("id").eq("project_id",targetProject.id).eq("is_active",true);if(targetSubprojectsError)throw targetSubprojectsError;
   if((targetSubprojects||[]).length&&!targetSubprojectId)return send(res,400,{error:"Drejtori duhet ta caktojë nënprojektin/lokacionin."});
   if(targetSubprojectId&&!(targetSubprojects||[]).some(x=>x.id===targetSubprojectId))return send(res,400,{error:"Nënprojekti nuk i përket projektit të zgjedhur."});
   const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);if(we)throw we;
   if(!workers?.length)return send(res,409,{error:"Nuk ka punëtorë aktivë."});
   const due=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const {data:task,error:ce}=await db.from("evo_priority_tasks").insert({title,client_name:clientName,description,location,project_id:project.id,target_project_id:targetProject.id,target_subproject_id:targetSubprojectId||null,due_date:due,created_by:auth.user.id}).select("*").single();if(ce||!task)throw ce||new Error("Detyra nuk u krijua.");
   const {error:ae2}=await db.from("evo_priority_task_updates").insert(workers.map(w=>({task_id:task.id,worker_id:w.id,status:"new"})));
   if(ae2){await db.from("evo_priority_tasks").delete().eq("id",task.id);throw ae2}
   let sent=0,failed=0,withoutSubscription=workers.length;
   if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",workers.map(w=>w.id));
    if(se){console.error("[EVO priority push subscriptions]",se.message)}
    else{const targets=subs||[],has=new Set(targets.map(x=>x.user_id));withoutSubscription=workers.filter(w=>!has.has(w.id)).length;const payload=JSON.stringify({title:"EVO – Intervenim i ri",body:title+(location?" · "+location:"")+" — hape EVO për detaje dhe merr përsipër intervenimin.",url:"/?page=priorities",tag:"evo-priority-"+task.id});for(const s of targets){try{await webpush.sendNotification(s.subscription,payload);sent++}catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db.from("push_subscriptions").delete().eq("id",s.id)}}}
   }
   return send(res,201,{ok:true,task,assigned:workers.length,sent,failed,withoutSubscription});
  }
  if(action==="assign_project"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund ta lidhë intervenimin me projektin."});
   const id=String(b.task_id||""),projectId=String(b.project_id||"");
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   if(!uuid.test(id)||!uuid.test(projectId))return send(res,400,{error:"Zgjidh intervenimin dhe projektin."});
   const {data:project,error:projectError}=await db.from("projects").select("id,status").eq("name","Intervenimet").eq("status","active").maybeSingle();if(projectError)throw projectError;if(!project)return send(res,409,{error:'Projekti aktiv "Intervenimet" nuk u gjet.'});if(projectId!==project.id)return send(res,409,{error:'Intervenimet lidhen vetëm me projektin "Intervenimet".'});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").update({project_id:project.id,updated_at:new Date().toISOString()}).eq("id",id).is("project_id",null).select("id,project_id").maybeSingle();if(taskError)throw taskError;if(!task)return send(res,409,{error:"Intervenimi tashmë ka projekt ose nuk u gjet. Rifresko listën."});
   return send(res,200,{ok:true,task});
  }
  if(action==="close"){
   if(p.role!=="worker")return send(res,403,{error:"Vetëm punëtorët mund ta përfundojnë intervenimin."});
   const id=String(b.task_id||""),comment=String(b.completion_comment||"").trim(),items=Array.isArray(b.items)?b.items:[];
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   if(!uuid.test(id)||comment.length<3||comment.length>3000||items.length>100)return send(res,400,{error:"Shkruaj përshkrimin e punës dhe kontrollo gjatësinë e raportit."});
   const {data:interventionProject,error:interventionProjectError}=await db.from("projects").select("id,status").eq("name","Intervenimet").eq("status","active").maybeSingle();
   if(interventionProjectError)throw interventionProjectError;
   if(!interventionProject)return send(res,409,{error:'Projekti aktiv "Intervenimet" nuk u gjet.'});
   const targetProjectId=String(b.project_id||"");
   if(!uuid.test(targetProjectId))return send(res,400,{error:"EVO nuk e identifikoi projektin. Zgjidhe projektin përkatës."});
   const {data:targetProject,error:targetProjectError}=await db.from("projects").select("id,name,status,contract_id").eq("id",targetProjectId).eq("status","active").maybeSingle();
   if(targetProjectError)throw targetProjectError;
   if(!targetProject||targetProject.id===interventionProject.id||!targetProject.contract_id)return send(res,409,{error:"Projekti i zgjedhur nuk është aktiv ose nuk ka kontratë të lidhur."});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").select("id,project_id,claimed_by,is_active,title,location,description").eq("id",id).maybeSingle();
   if(taskError)throw taskError;
   if(!task||task.claimed_by!==auth.user.id)return send(res,403,{error:"Vetëm punëtori përgjegjës mund ta mbyllë intervenimin."});
   if(task.project_id!==interventionProject.id)return send(res,409,{error:'Intervenimi duhet të mbetet në projektin "Intervenimet".'});

   let targetSubprojectId=String(b.project_subproject_id||"");
   const {data:targetSubprojects,error:subprojectError}=await db.from("evo_project_subprojects")
    .select("id,name,location_aliases").eq("project_id",targetProject.id).eq("is_active",true);
   if(subprojectError)throw subprojectError;
   if(targetSubprojectId){
    if(!uuid.test(targetSubprojectId)||!(targetSubprojects||[]).some(x=>x.id===targetSubprojectId))
     return send(res,400,{error:"Nënprojekti nuk i përket projektit të zgjedhur."});
   }else if((targetSubprojects||[]).length){
    const source=[task.title,task.location,task.description,comment].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
    const matches=(targetSubprojects||[]).filter(sub=>[sub.name,...(sub.location_aliases||[])].some(alias=>{
     const key=String(alias||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
     return key.length>=3&&source.includes(key);
    }));
    const unique=[...new Map(matches.map(x=>[x.id,x])).values()];
    if(unique.length===1)targetSubprojectId=unique[0].id;
    else return send(res,400,{error:unique.length>1?"Raporti përmend disa nënprojekte. Zgjidhe lokacionin e saktë.":"Zgjidhe nënprojektin/lokacionin ku u krye intervenimi."});
   }
   const {error:targetLinkError}=await db.from("evo_priority_tasks").update({
    target_project_id:targetProject.id,target_subproject_id:targetSubprojectId||null,updated_at:new Date().toISOString()
   }).eq("id",id);
   if(targetLinkError)throw targetLinkError;

   let cleanItems=[];
   let intelligenceRows=[];
   let classificationStatus="manual";
   if(items.length){
    for(const item of items){
     const position_id=String(item?.position_id||""),quantity=Number(item?.quantity),unit=String(item?.unit||"").trim(),description=String(item?.description||"").trim();
     if(!uuid.test(position_id)||!Number.isFinite(quantity)||quantity<=0||quantity>100000000||unit.length>40||description.length>1000)return send(res,400,{error:"Kontrollo pozicionet dhe sasitë."});
     cleanItems.push({position_id,quantity,unit:unit||null,description});
    }
   }else{
    const {data:linkedContract,error:linkedContractError}=await db.from("evo_contracts").select("id,status").eq("id",targetProject.contract_id).maybeSingle();
    if(linkedContractError)throw linkedContractError;
    if(!linkedContract||linkedContract.status!=="active")return send(res,409,{error:"Kontrata e projektit nuk është aktive; EVO nuk mund të caktojë çmime."});
    const {data:catalogPositions,error:catalogError}=await db.from("work_positions")
     .select("id,name,category,unit,is_active,source_catalog_id,code");
    if(catalogError)throw catalogError;
    const activePositions=(catalogPositions||[]).filter(position=>position.is_active!==false);
    const sourceCatalogIds=[...new Set(activePositions.map(position=>position.source_catalog_id).filter(Boolean))];
    const {data:mappings,error:mappingError}=sourceCatalogIds.length
     ?await db.from("evo_catalog_contract_mappings").select("catalog_item_id,contract_item_id")
       .eq("contract_id",targetProject.contract_id).in("catalog_item_id",sourceCatalogIds)
     :{data:[],error:null};
    if(mappingError)throw mappingError;
    const mappingByCatalog=new Map(),mappingCounts=new Map();
    for(const mapping of mappings||[]){
     mappingCounts.set(mapping.catalog_item_id,(mappingCounts.get(mapping.catalog_item_id)||0)+1);
     mappingByCatalog.set(mapping.catalog_item_id,mapping.contract_item_id);
    }
    const contractItemIds=[...new Set((mappings||[]).map(mapping=>mapping.contract_item_id).filter(Boolean))];
    const {data:contractItems,error:contractItemError}=contractItemIds.length
     ?await db.from("evo_contract_items").select("id,item_code,unit,unit_price")
       .eq("contract_id",targetProject.contract_id).in("id",contractItemIds)
     :{data:[],error:null};
    if(contractItemError)throw contractItemError;
    const contractItemById=new Map((contractItems||[]).map(item=>[item.id,item]));
    const priceByPosition=new Map();
    const mappedPositions=activePositions.map(position=>{
     const catalogId=String(position.source_catalog_id||"");
     const contractItemId=mappingByCatalog.get(catalogId);
     const contractItem=contractItemId&&mappingCounts.get(catalogId)===1?contractItemById.get(contractItemId):null;
     const unitMatches=contractItem&&normalizeUnit(position.unit)===normalizeUnit(contractItem.unit);
     if(unitMatches){
      priceByPosition.set(position.id,contractItem.unit_price);
      return {...position,contract_item_id:contractItem.id,contract_item_code:contractItem.item_code,contract_item_unit:contractItem.unit};
     }
     return {...position,contract_item_id:null,contract_item_code:null,contract_item_unit:null};
    });
    const parsedLines=reportIntel.parse(comment,mappedPositions,priceByPosition);
    cleanItems=parsedLines.filter(line=>line.item_type==="work"&&line.match_status==="matched"&&line.matched_position_id&&line.contract_item_id&&line.approved_unit_price!==null)
     .map(line=>({position_id:line.matched_position_id,quantity:line.quantity,unit:line.unit,description:line.item_name||line.source_text}));
    intelligenceRows=parsedLines.map(line=>{
     const price=line.item_type==="work"&&line.match_status==="matched"&&line.approved_unit_price!==null
      ?Number(line.approved_unit_price):null;
     const quantity=Number(line.quantity);
     return {
      source_text:String(line.source_text||comment).slice(0,1000),
      item_name:line.item_name||null,
      quantity:Number.isFinite(quantity)&&quantity>0?quantity:null,
      unit:line.unit||null,
      dimensions:line.dimensions||null,
      item_type:line.item_type,
      matched_position_id:line.item_type==="material"?null:line.matched_position_id||null,
      contract_item_id:line.item_type==="material"?null:line.contract_item_id||null,
      contract_item_code:line.item_type==="material"?null:line.contract_item_code||null,
      match_status:line.match_status,
      match_reason:line.match_reason||null,
      unit_price_snapshot:price,
      line_total:price===null?null:Number((quantity*price).toFixed(2))
     };
    });
    if(!parsedLines.length){
     intelligenceRows=[{
      source_text:comment,
      item_name:"Raporti kërkon klasifikim manual",
      quantity:null,unit:null,dimensions:null,item_type:"unknown",
      matched_position_id:null,contract_item_id:null,contract_item_code:null,
      match_status:"needs_review",match_reason:"no_quantified_work_lines_detected",
      unit_price_snapshot:null,line_total:null
     }];
    }
    const parsedMaterialKeys=new Set(intelligenceRows.filter(row=>row.item_type==="material").map(row=>String(row.item_name||"").toLocaleLowerCase("sq")+"|"+String(row.quantity||"")));
    for(const material of extractImplementedMaterials(comment)){
     const key=String(material.item_name||"").toLocaleLowerCase("sq")+"|"+String(material.quantity||"");
     if(!parsedMaterialKeys.has(key)){intelligenceRows.push(material);parsedMaterialKeys.add(key);}
    }
    classificationStatus=!parsedLines.length||parsedLines.some(line=>line.match_status==="needs_review")?"review":"classified";
   }
   const {data:completion,error:completionError}=await db.rpc("evo_complete_intervention_report",{
    p_task_id:id,p_worker_id:auth.user.id,p_project_id:targetProject.id,p_comment:comment,
    p_items:cleanItems,p_intelligence_items:intelligenceRows
   });
   if(completionError){console.error("[EVO intervention completion]",completionError.message);return send(res,409,{error:completionError.message||"Raporti financiar nuk u ruajt."})}
   if(!completion?.ok)return send(res,409,{error:"Databaza nuk e konfirmoi raportin dhe mbylljen."});
   let notified=0;
   if(!completion.duplicate_prevented&&process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    try{
     webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
     const [{data:admins,error:adminError},{data:workerProfile}]=await Promise.all([
      db.from("profiles").select("id").eq("role","admin").eq("is_active",true),
      db.from("profiles").select("full_name").eq("id",auth.user.id).maybeSingle()
     ]);
     if(adminError)throw adminError;
     const adminIds=(admins||[]).map(x=>x.id);
     if(adminIds.length){
      const {data:subs,error:subError}=await db.from("push_subscriptions").select("subscription").in("user_id",adminIds);
      if(subError)throw subError;
      const payload=JSON.stringify({title:"EVO – Intervenimi u mbyll",body:(workerProfile?.full_name||"Punëtori")+" mbylli: "+(completion.task_title||"Intervenim")+"; raporti u regjistrua.",url:"/?page=priorities",tag:"evo-intervention-closed-"+id});
      for(const sub of subs||[]){try{await webpush.sendNotification(sub.subscription,payload);notified++}catch(e){if(e.statusCode!==404&&e.statusCode!==410)console.error("[EVO intervention close push]",e?.message||e)}}
     }
    }catch(e){console.error("[EVO intervention close notification]",e?.message||e)}
   }
   const closeResponse={
    ok:true,closed:true,
    report_id:completion.report_id,
    duplicate_prevented:!!completion.duplicate_prevented,
    already_closed:!!completion.duplicate_prevented
   };
   return send(res,200,closeResponse);
  }
  if(action==="claim"){
   if(p.role!=="worker")return send(res,403,{error:"Vetëm punëtorët mund ta marrin përsipër detyrën."});
   const id=String(b.task_id||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return send(res,400,{error:"Detyra nuk është e vlefshme."});
   const {data:claimResult,error:claimError}=await db.rpc("claim_evo_priority_task",{p_task_id:id,p_worker_id:auth.user.id});
   if(claimError)throw claimError;
   if(!claimResult?.ok){
    if(claimResult?.reason==="already_claimed")return send(res,409,{error:"Këtë detyrë e ka marrë tashmë një punëtor tjetër.",claimed_by:claimResult.claimed_by||null});
    return send(res,409,{error:"Kjo detyrë nuk është më e lirë ose është përfunduar."});
   }
   return send(res,200,{ok:true,claim:claimResult});
  }
  if(action==="release"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund ta lirojë detyrën."});
   const id=String(b.task_id||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return send(res,400,{error:"Detyra nuk është e vlefshme."});
   const {data:released,error:releaseError}=await db.rpc("release_evo_priority_task",{p_task_id:id,p_admin_id:auth.user.id});
   if(releaseError)return send(res,409,{error:releaseError.message||"Detyra nuk u lirua."});
   return send(res,200,{ok:true,release:released});
  }
  if(action==="update_status"){
   if(p.role!=="worker")return send(res,403,{error:"Vetëm punëtori i caktuar mund ta ndryshojë statusin."});
   const id=String(b.task_id||""),next=String(b.status||""),completionComment=String(b.completion_comment||"").trim();
   if(next==="completed")return send(res,409,{error:"Për ta mbyllur intervenimin duhet të dërgohet raporti me projektin, pozicionet dhe sasitë."});
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["accepted","in_progress"].includes(next))return send(res,400,{error:"Statusi nuk është i vlefshëm."});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").select("id,claimed_by,is_active").eq("id",id).maybeSingle();if(taskError)throw taskError;if(!task||task.claimed_by!==auth.user.id)return send(res,403,{error:"Vetëm punëtori që e ka marrë përsipër mund ta ndryshojë këtë detyrë."});
   const {data:row,error:re}=await db.from("evo_priority_task_updates").select("id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").eq("task_id",id).eq("worker_id",auth.user.id).maybeSingle();if(re)throw re;if(!row)return send(res,404,{error:"Detyra nuk të është caktuar."});
   const order={new:0,accepted:1,in_progress:2,completed:3};
   if(row.status===next){if(next==="completed"&&task.is_active){const {error:closeError}=await db.from("evo_priority_tasks").update({is_active:false}).eq("id",id).eq("claimed_by",auth.user.id);if(closeError)throw closeError;}return send(res,200,{ok:true,already:true,update:row});}
   if(!task.is_active)return send(res,409,{error:"Kjo detyrë është mbyllur."});
   if(order[next]!==order[row.status]+1)return send(res,409,{error:"Statusi i detyrës ka ndryshuar ose është ruajtur më parë. Rifresko panelin për gjendjen e fundit."});
   if(next==="completed"&&(completionComment.length<3||completionComment.length>3000))return send(res,400,{error:"Shkruaj së paku 3 karaktere për punën e kryer (maksimumi 3000)."});
   const now=new Date().toISOString(),patch={status:next,updated_at:now};if(next==="completed")patch.completion_comment=completionComment;if(next==="accepted")patch.accepted_at=now;if(next==="in_progress")patch.started_at=now;if(next==="completed")patch.completed_at=now;
   const {data:updated,error:ue}=await db.from("evo_priority_task_updates").update(patch).eq("id",row.id).eq("status",row.status).select("id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").maybeSingle();if(ue)throw ue;if(!updated)return send(res,409,{error:"Statusi ndryshoi në një pajisje tjetër. Rifresko."});
   if(next==="completed"){const {error:closeError}=await db.from("evo_priority_tasks").update({is_active:false}).eq("id",id).eq("claimed_by",auth.user.id);if(closeError)throw closeError;}
   return send(res,200,{ok:true,update:updated});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO priority tasks]",{message:e?.message,code:e?.code});return send(res,500,{error:"Veprimi me intervenimin dështoi. Të dhënat ekzistuese nuk u prekën."})}
};
