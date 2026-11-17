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
   const {data:allUpdates,error:ue}=await db.from("evo_priority_task_updates").select("id,task_id,worker_id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").order("updated_at",{ascending:false});if(ue)throw ue;
   const {data:allTasks,error:te}=await db.from("evo_priority_tasks").select("id,title,description,location,due_date,project_id,created_by,created_at,is_active,claimed_by,claimed_at").order("created_at",{ascending:false});if(te)throw te;
   const tasks=allTasks||[],updates=allUpdates||[],idsPeople=[...new Set([...tasks.map(x=>x.created_by),...tasks.map(x=>x.claimed_by).filter(Boolean),...updates.map(x=>x.worker_id)])];
   const {data:people,error:pe2}=idsPeople.length?await db.from("profiles").select("id,full_name,role,is_active").in("id",idsPeople):{data:[],error:null};if(pe2)throw pe2;
   return send(res,200,{tasks,updates,workers:people||[]});
  }
  if(action==="create"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund të krijojë detyra."});
   const title=String(b.title||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim(),projectId=String(b.project_id||"").trim();
   if(title.length<2||title.length>160||location.length<3||location.length>300||description.length<5||description.length>4000||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId))return send(res,400,{error:"Plotëso projektin, titullin, lokacionin dhe detajet teknike."});
   const {data:project,error:projectError}=await db.from("projects").select("id,status").eq("id",projectId).maybeSingle();if(projectError)throw projectError;if(!project||project.status!=="active")return send(res,409,{error:"Projekti nuk është aktiv ose nuk u gjet."});
   const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);if(we)throw we;
   if(!workers?.length)return send(res,409,{error:"Nuk ka punëtorë aktivë."});
   const due=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const {data:task,error:ce}=await db.from("evo_priority_tasks").insert({title,description,location,project_id:projectId,due_date:due,created_by:auth.user.id}).select("*").single();if(ce||!task)throw ce||new Error("Detyra nuk u krijua.");
   const {error:ae2}=await db.from("evo_priority_task_updates").insert(workers.map(w=>({task_id:task.id,worker_id:w.id,status:"new"})));
   if(ae2){await db.from("evo_priority_tasks").delete().eq("id",task.id);throw ae2}
   let sent=0,failed=0,withoutSubscription=workers.length;
   if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",workers.map(w=>w.id));
    if(se){console.error("[EVO priority push subscriptions]",se.message)}
    else{const targets=subs||[],has=new Set(targets.map(x=>x.user_id));withoutSubscription=workers.filter(w=>!has.has(w.id)).length;const payload=JSON.stringify({title:"🔴 EVO – Detyrë prioritare",body:title+(location?" · "+location:"")+" — duhet të kryhet sot.",url:"/?page=priorities",tag:"evo-priority-"+task.id});for(const s of targets){try{await webpush.sendNotification(s.subscription,payload);sent++}catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db.from("push_subscriptions").delete().eq("id",s.id)}}}
   }
   return send(res,201,{ok:true,task,assigned:workers.length,sent,failed,withoutSubscription});
  }
  if(action==="assign_project"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund ta lidhë intervenimin me projektin."});
   const id=String(b.task_id||""),projectId=String(b.project_id||"");
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   if(!uuid.test(id)||!uuid.test(projectId))return send(res,400,{error:"Zgjidh intervenimin dhe projektin."});
   const {data:project,error:projectError}=await db.from("projects").select("id,status").eq("id",projectId).maybeSingle();if(projectError)throw projectError;if(!project||project.status!=="active")return send(res,409,{error:"Projekti nuk është aktiv."});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").update({project_id:projectId,updated_at:new Date().toISOString()}).eq("id",id).is("project_id",null).select("id,project_id").maybeSingle();if(taskError)throw taskError;if(!task)return send(res,409,{error:"Intervenimi tashmë ka projekt ose nuk u gjet. Rifresko listën."});
   return send(res,200,{ok:true,task});
  }
  if(action==="close"){
   if(p.role!=="worker")return send(res,403,{error:"Vetëm punëtorët mund ta përfundojnë intervenimin."});
   const id=String(b.task_id||""),comment=String(b.completion_comment||"").trim(),projectId=String(b.project_id||""),items=Array.isArray(b.items)?b.items:[];
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   if(!uuid.test(id)||!uuid.test(projectId)||comment.length<3||comment.length>3000||!items.length||items.length>100)return send(res,400,{error:"Zgjidh projektin, plotëso së paku një pozicion me sasi dhe shkruaj komentin e punës."});
   const cleanItems=items.map(item=>({position_id:String(item?.position_id||""),quantity:Number(item?.quantity),unit:String(item?.unit||"").trim(),description:String(item?.description||"").slice(0,1000)}));
   if(cleanItems.some(x=>!uuid.test(x.position_id)||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>100000000||!x.unit||x.unit.length>40))return send(res,400,{error:"Kontrollo pozicionet, sasitë dhe njësitë e raportit."});
   const {data:taskForReport,error:taskForReportError}=await db.from("evo_priority_tasks").select("project_id").eq("id",id).eq("claimed_by",auth.user.id).maybeSingle();if(taskForReportError)throw taskForReportError;if(!taskForReport||!taskForReport.project_id||taskForReport.project_id!==projectId)return send(res,409,{error:"Ky intervenim i përket një projekti tjetër. Zgjidh projektin e caktuar nga drejtori."});
   const {data:completion,error:completionError}=await db.rpc("evo_complete_intervention_report",{
    p_task_id:id,p_worker_id:auth.user.id,p_project_id:projectId,p_comment:comment,p_items:cleanItems
   });
   if(completionError){console.error("[EVO intervention completion]",completionError.message);return send(res,409,{error:completionError.message||"Raporti nuk u ruajt; intervenimi mbetet i hapur."})}
   if(!completion?.ok)return send(res,409,{error:"Raporti nuk u konfirmua nga databaza."});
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
      const payload=JSON.stringify({title:"EVO – Intervenimi u përfundua",body:(workerProfile?.full_name||"Punëtori")+" dërgoi raportin: "+(completion.task_title||"Intervenim")+" · "+Number(completion.calculated_total||0).toFixed(2)+" €",url:"/?page=reports",tag:"evo-intervention-report-"+completion.report_id});
      for(const sub of subs||[]){try{await webpush.sendNotification(sub.subscription,payload);notified++}catch(e){if(e.statusCode!==404&&e.statusCode!==410)console.error("[EVO intervention push]",e?.message||e)}}
     }
    }catch(e){console.error("[EVO intervention report notification]",e?.message||e)}
   }
   return send(res,200,{ok:true,closed:true,report_id:completion.report_id,notified,duplicate_prevented:!!completion.duplicate_prevented});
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
 }catch(e){console.error("[EVO priority tasks]",{message:e?.message,code:e?.code});return send(res,500,{error:"Veprimi me detyrat prioritare dështoi. Të dhënat ekzistuese nuk u prekën."})}
};
