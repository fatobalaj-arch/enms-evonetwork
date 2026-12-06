const {createClient}=require("@supabase/supabase-js");
const webpush=require("web-push");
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
  const b=req.body||{},action=String(b.action||"");
  if(action==="list"){
   const {data:allTasks,error:te}=await db.from("evo_priority_tasks").select("id,title,client_name,description,location,due_date,project_id,created_by,created_at,is_active,claimed_by,claimed_at,closed_at,resolution_note").order("created_at",{ascending:false});if(te)throw te;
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
   const tasks=allTasks||[],updates=allUpdates||[],idsPeople=[...new Set([...tasks.map(x=>x.created_by),...tasks.map(x=>x.claimed_by).filter(Boolean),...updates.map(x=>x.worker_id)])];
   const {data:people,error:pe2}=idsPeople.length?await db.from("profiles").select("id,full_name,role,is_active").in("id",idsPeople):{data:[],error:null};if(pe2)throw pe2;
   return send(res,200,{tasks,updates,workers:people||[]});
  }
  if(action==="create"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund të krijojë detyra."});
   const title=String(b.title||"").trim(),clientName=String(b.client_name||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim();
   if(title.length<2||title.length>160||clientName.length<2||clientName.length>200||location.length<3||location.length>300||description.length<5||description.length>4000)return send(res,400,{error:"Plotëso titullin, lokacionin dhe detajet teknike."});
   const {data:project,error:projectError}=await db.from("projects").select("id,status").eq("name","Intervenimet").eq("status","active").maybeSingle();if(projectError)throw projectError;if(!project)return send(res,409,{error:'Projekti aktiv "Intervenimet" nuk u gjet.'});
   const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);if(we)throw we;
   if(!workers?.length)return send(res,409,{error:"Nuk ka punëtorë aktivë."});
   const due=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const {data:task,error:ce}=await db.from("evo_priority_tasks").insert({title,client_name:clientName,description,location,project_id:project.id,due_date:due,created_by:auth.user.id}).select("*").single();if(ce||!task)throw ce||new Error("Detyra nuk u krijua.");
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
   if(!uuid.test(id)||comment.length<3||comment.length>3000||items.length<1||items.length>100)return send(res,400,{error:"Plotëso komentin dhe së paku një pozicion me sasi."});
   const cleanItems=[];
   for(const item of items){
    const position_id=String(item?.position_id||""),quantity=Number(item?.quantity),unit=String(item?.unit||"").trim(),description=String(item?.description||"").trim();
    if(!uuid.test(position_id)||!Number.isFinite(quantity)||quantity<=0||quantity>100000000||unit.length>40||description.length>1000)return send(res,400,{error:"Kontrollo pozicionet dhe sasitë."});
    cleanItems.push({position_id,quantity,unit:unit||null,description});
   }
   const {data:interventionProject,error:interventionProjectError}=await db.from("projects").select("id,status").eq("name","Intervenimet").eq("status","active").maybeSingle();if(interventionProjectError)throw interventionProjectError;if(!interventionProject)return send(res,409,{error:'Projekti aktiv "Intervenimet" nuk u gjet.'});
   const targetProjectId=String(b.project_id||"");
   if(!uuid.test(targetProjectId))return send(res,400,{error:"Zgjidh projektin ku duhet të regjistrohet puna."});
   const {data:targetProject,error:targetProjectError}=await db.from("projects").select("id,name,status,contract_id").eq("id",targetProjectId).eq("status","active").maybeSingle();
   if(targetProjectError)throw targetProjectError;
   if(!targetProject||targetProject.id===interventionProject.id||!targetProject.contract_id)return send(res,409,{error:"Projekti i zgjedhur nuk është aktiv ose nuk ka kontratë të lidhur."});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").select("id,project_id,claimed_by,is_active").eq("id",id).maybeSingle();
   if(taskError)throw taskError;
   if(!task||task.claimed_by!==auth.user.id)return send(res,403,{error:"Vetëm punëtori përgjegjës mund ta mbyllë intervenimin."});
   if(task.project_id!==interventionProject.id)return send(res,409,{error:'Intervenimi duhet të mbetet në projektin "Intervenimet".'});
   const positionIds=[...new Set(cleanItems.map(item=>item.position_id))];
   const {data:positions,error:positionsError}=await db.from("work_positions")
    .select("id,name,code,unit,source_catalog_id").in("id",positionIds);
   if(positionsError)throw positionsError;
   if(!positions||positions.length!==positionIds.length)return send(res,409,{error:"Një pozicion i zgjedhur nuk u gjet në katalog."});
   const catalogIds=[...new Set(positions.map(x=>x.source_catalog_id).filter(Boolean))];
   if(catalogIds.length!==positions.length)return send(res,409,{error:"Një pozicion nuk është i lidhur me katalogun zyrtar."});
   const {data:mappings,error:mappingError}=await db.from("evo_catalog_contract_mappings")
    .select("catalog_item_id,contract_item_id").eq("contract_id",targetProject.contract_id).in("catalog_item_id",catalogIds);
   if(mappingError)throw mappingError;
   const mappingByCatalog=new Map();
   for(const mapping of mappings||[]){
    if(mappingByCatalog.has(mapping.catalog_item_id))return send(res,409,{error:"Lidhja me kontratën nuk është unike; kërkohet verifikim."});
    mappingByCatalog.set(mapping.catalog_item_id,mapping.contract_item_id);
   }
   const contractItemIds=positions.map(x=>mappingByCatalog.get(x.source_catalog_id)).filter(Boolean);
   if(contractItemIds.length!==positions.length)return send(res,409,{error:"Mungon lidhja e një pozicioni me kontratën e projektit."});
   const {data:contractItems,error:contractItemsError}=await db.from("evo_contract_items")
    .select("id,item_code,description,unit,unit_price").eq("contract_id",targetProject.contract_id).in("id",contractItemIds);
   if(contractItemsError)throw contractItemsError;
   const contractById=new Map((contractItems||[]).map(x=>[x.id,x]));
   const positionById=new Map(positions.map(x=>[x.id,x]));
   const normalizeUnit=value=>String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
   const intelligenceItems=[];
   for(const item of cleanItems){
    const position=positionById.get(item.position_id);
    const contractItem=contractById.get(mappingByCatalog.get(position.source_catalog_id));
    if(!contractItem||contractItem.unit_price==null||normalizeUnit(contractItem.unit)!==normalizeUnit(position.unit)||normalizeUnit(item.unit)!==normalizeUnit(position.unit)){
     return send(res,409,{error:"Pozicioni nuk përputhet saktë me njësinë dhe çmimin e kontratës."});
    }
    intelligenceItems.push({
     source_text:String(item.description||position.name).slice(0,1000),
     item_name:position.name,quantity:String(item.quantity),unit:item.unit,
     dimensions:null,item_type:"work",matched_position_id:position.id,
     contract_item_id:contractItem.id,contract_item_code:contractItem.item_code,
     match_status:"matched",match_reason:"worker_selected_and_contract_verified",
     unit_price_snapshot:String(contractItem.unit_price),
     line_total:String((Number(item.quantity)*Number(contractItem.unit_price)).toFixed(2))
    });
   }
   const materialPatterns=[
    {name:"Fundore",pattern:/\\bfundore\\b/gi},
    {name:"Kapse FLAT",pattern:/\\bkapse\\s*flat\\b/gi}
   ];
   for(const material of materialPatterns){
    for(const match of comment.matchAll(material.pattern)){
     const before=comment.slice(Math.max(0,match.index-24),match.index);
     const after=comment.slice(match.index+match[0].length,match.index+match[0].length+24);
     const quantityMatch=after.match(/^[^0-9]{0,12}(\\d+(?:[.,]\\d+)?)/)||before.match(/(\\d+(?:[.,]\\d+)?)\\s*(?:cop[eë])?\\s*$/i);
     if(!quantityMatch)continue;
     const quantity=Number(quantityMatch[1].replace(",","."));
     if(!Number.isFinite(quantity)||quantity<=0)continue;
     intelligenceItems.push({
      source_text:match[0]+" "+quantity,item_name:material.name,quantity:String(quantity),
      unit:"copë",dimensions:null,item_type:"material",match_status:"matched",
      match_reason:"non_billable_implemented_material"
     });
    }
   }
   const {data:completion,error:completionError}=await db.rpc("evo_complete_intervention_report",{
    p_task_id:id,p_worker_id:auth.user.id,p_project_id:targetProject.id,p_comment:comment,
    p_items:cleanItems,p_intelligence_items:intelligenceItems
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
   return send(res,200,{ok:true,closed:true,finance_report_created:true,calculated_total:completion.calculated_total,report_id:completion.report_id,duplicate_prevented:!!completion.duplicate_prevented,notified,already_closed:!!completion.duplicate_prevented});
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
