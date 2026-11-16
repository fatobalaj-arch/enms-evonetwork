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
   let tasks=[],updates=[];
   if(p.role==="worker"){
    // Workers may see only tasks for which an explicit assignment row exists.
    // Never auto-enrol a worker while listing tasks.
    const {data:workerUpdates,error:we}=await db.from("evo_priority_task_updates").select("id,task_id,worker_id,status,accepted_at,started_at,completed_at,completion_comment,blocker_reason,rejection_reason,updated_at").eq("worker_id",auth.user.id).order("updated_at",{ascending:false});
    if(we)throw we;
    updates=workerUpdates||[];
    const taskIds=[...new Set(updates.map(x=>x.task_id))];
    if(!taskIds.length)return send(res,200,{tasks:[],updates:[],workers:[]});
    const {data:assignedTasks,error:ate}=await db.from("evo_priority_tasks").select("id,title,description,location,due_date,due_at,priority,category,resolution_note,closed_at,closed_by,verified_at,verified_by,updated_at,created_by,created_at,is_active,claimed_by,claimed_at").in("id",taskIds).order("created_at",{ascending:false});
    if(ate)throw ate;
    tasks=assignedTasks||[];
    const activeIds=new Set(tasks.map(x=>x.id));
    updates=updates.filter(x=>activeIds.has(x.task_id));
   }else{
    const {data:allUpdates,error:ue}=await db.from("evo_priority_task_updates").select("id,task_id,worker_id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").order("updated_at",{ascending:false});
    if(ue)throw ue;
    updates=allUpdates||[];
    const ids=[...new Set(updates.map(x=>x.task_id))];
    if(!ids.length)return send(res,200,{tasks:[],updates:[],workers:[]});
    const {data:adminTasks,error:te}=await db.from("evo_priority_tasks").select("id,title,description,location,due_date,created_by,created_at,is_active,claimed_by,claimed_at").in("id",ids).order("created_at",{ascending:false});
    if(te)throw te;
    tasks=adminTasks||[];
   }
   const idsPeople=[...new Set([...tasks.map(x=>x.created_by),...tasks.map(x=>x.claimed_by).filter(Boolean),...updates.map(x=>x.worker_id)])];
   const {data:people,error:pe2}=await db.from("profiles").select("id,full_name,role,is_active").in("id",idsPeople);if(pe2)throw pe2;
   const {data:events,error:ee}=await db.from("evo_priority_task_events").select("id,task_id,actor_id,worker_id,event_type,previous_status,note,created_at").in("task_id",tasks.map(x=>x.id)).order("created_at",{ascending:false}).limit(500);if(ee)throw ee;
   return send(res,200,{tasks,updates,workers:people||[],events:events||[]});
  }
  if(action==="create"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund të krijojë detyra."});
   const title=String(b.title||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim();
   if(title.length<2||title.length>160||location.length<3||location.length>300||description.length<5||description.length>4000)return send(res,400,{error:"Plotëso titullin e ndërhyrjes, lokacionin e saktë dhe detajet teknike."});
   const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);if(we)throw we;
   if(!workers?.length)return send(res,409,{error:"Nuk ka punëtorë aktivë."});
   const due=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const priority=["low","normal","high","urgent"].includes(b.priority)?b.priority:"normal",category=["network","fiber","equipment","client","other"].includes(b.category)?b.category:"network";
   const dueAt=b.due_at&&Number.isFinite(Date.parse(b.due_at))?new Date(b.due_at).toISOString():null;
   const selected=Array.isArray(b.worker_ids)?[...new Set(b.worker_ids.filter(x=>typeof x==="string"))]:workers.map(w=>w.id);
   const assignedWorkers=workers.filter(w=>selected.includes(w.id));if(!assignedWorkers.length)return send(res,400,{error:"Zgjidh së paku një punëtor aktiv."});
   const {data:task,error:ce}=await db.from("evo_priority_tasks").insert({title,description,location,due_date:due,due_at:dueAt,priority,category,created_by:auth.user.id}).select("*").single();if(ce||!task)throw ce||new Error("Detyra nuk u krijua.");
   const {error:ae2}=await db.from("evo_priority_task_updates").insert(assignedWorkers.map(w=>({task_id:task.id,worker_id:w.id,status:"new"})));
   if(ae2){await db.from("evo_priority_tasks").delete().eq("id",task.id);throw ae2}
   await db.from("evo_priority_task_events").insert({task_id:task.id,actor_id:auth.user.id,event_type:"created",note:"Intervenimi u krijua dhe iu caktua "+assignedWorkers.length+" punëtorëve."});
   let sent=0,failed=0,withoutSubscription=assignedWorkers.length;
   if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",assignedWorkers.map(w=>w.id));
    if(se){console.error("[EVO priority push subscriptions]",se.message)}
    else{const targets=subs||[],has=new Set(targets.map(x=>x.user_id));withoutSubscription=assignedWorkers.filter(w=>!has.has(w.id)).length;const payload=JSON.stringify({title:"🔴 EVO – Detyrë prioritare",body:title+(location?" · "+location:"")+" — duhet të kryhet sot.",url:"/?page=priorities",tag:"evo-priority-"+task.id});for(const s of targets){try{await webpush.sendNotification(s.subscription,payload);sent++}catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db.from("push_subscriptions").delete().eq("id",s.id)}}}
   }
   return send(res,201,{ok:true,task,assigned:assignedWorkers.length,sent,failed,withoutSubscription});
  }
  if(action==="update_task"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund ta korrigjojë intervenimin."});
   const id=String(b.task_id||""),title=String(b.title||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim();
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||title.length<2||title.length>160||location.length<3||location.length>300||description.length<5||description.length>4000)return send(res,400,{error:"Kontrollo titullin, lokacionin dhe përshkrimin."});
   const {data:updated,error:ue}=await db.from("evo_priority_tasks").update({title,description,location,priority:["low","normal","high","urgent"].includes(b.priority)?b.priority:"normal",category:["network","fiber","equipment","client","other"].includes(b.category)?b.category:"other",due_at:b.due_at&&Number.isFinite(Date.parse(b.due_at))?new Date(b.due_at).toISOString():null,updated_at:new Date().toISOString()}).eq("id",id).select("id,title,description,location,due_date,due_at,priority,category,created_at,is_active,claimed_by,claimed_at").maybeSingle();
   if(ue)throw ue;if(!updated)return send(res,404,{error:"Intervenimi nuk u gjet."});
   await db.from("evo_priority_task_events").insert({task_id:id,actor_id:auth.user.id,event_type:"edited",note:"Drejtori korrigjoi të dhënat e intervenimit."});
   return send(res,200,{ok:true,task:updated});
  }
  if(action==="set_active"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund ta hapë ose mbyllë intervenimin."});
   const id=String(b.task_id||""),active=b.is_active===true;
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return send(res,400,{error:"Intervenimi nuk është i vlefshëm."});
   const {data:updated,error:ue}=await db.from("evo_priority_tasks").update({is_active:active,closed_at:active?null:new Date().toISOString(),closed_by:active?null:auth.user.id,updated_at:new Date().toISOString()}).eq("id",id).select("id,is_active").maybeSingle();
   if(ue)throw ue;if(!updated)return send(res,404,{error:"Intervenimi nuk u gjet."});
   await db.from("evo_priority_task_events").insert({task_id:id,actor_id:auth.user.id,event_type:active?"reopened":"closed",note:active?"Drejtori e rihapi intervenimin.":"Drejtori e mbylli intervenimin."});
   return send(res,200,{ok:true,task:updated});
  }
  if(["verify","return_to_work","cancel_task"].includes(action)){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund ta verifikojë ose anulojë intervenimin."});
   const id=String(b.task_id||""),note=String(b.note||"").trim();
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return send(res,400,{error:"Intervenimi nuk është i vlefshëm."});
   const {data:task,error:te}=await db.from("evo_priority_tasks").select("id,is_active,claimed_by").eq("id",id).maybeSingle();if(te)throw te;if(!task)return send(res,404,{error:"Intervenimi nuk u gjet."});
   const {data:row,error:re}=await db.from("evo_priority_task_updates").select("id,worker_id,status").eq("task_id",id).eq("worker_id",task.claimed_by||"00000000-0000-0000-0000-000000000000").maybeSingle();if(re)throw re;
   if(action==="verify"){
    if(!row||row.status!=="pending_verification")return send(res,409,{error:"Intervenimi nuk pret verifikim."});
    const {error:ue}=await db.from("evo_priority_task_updates").update({status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id);if(ue)throw ue;
    const {error:ce}=await db.from("evo_priority_tasks").update({is_active:false,verified_at:new Date().toISOString(),verified_by:auth.user.id,closed_at:new Date().toISOString(),closed_by:auth.user.id,updated_at:new Date().toISOString(),resolution_note:note}).eq("id",id);if(ce)throw ce;
   }else if(action==="return_to_work"){
    if(!row||row.status!=="pending_verification"||note.length<3)return send(res,400,{error:"Shkruaj arsyen e kthimit për korrigjim."});
    const {error:ue}=await db.from("evo_priority_task_updates").update({status:"in_progress",rejection_reason:note,updated_at:new Date().toISOString()}).eq("id",row.id);if(ue)throw ue;
    const {error:ce}=await db.from("evo_priority_tasks").update({is_active:true,closed_at:null,closed_by:null,verified_at:null,verified_by:null,updated_at:new Date().toISOString()}).eq("id",id);if(ce)throw ce;
   }else{
    if(note.length<3)return send(res,400,{error:"Shkruaj arsyen e anulimit."});
    const {error:ce}=await db.from("evo_priority_tasks").update({is_active:false,closed_at:new Date().toISOString(),closed_by:auth.user.id,resolution_note:note,updated_at:new Date().toISOString()}).eq("id",id);if(ce)throw ce;
   }
   await db.from("evo_priority_task_events").insert({task_id:id,actor_id:auth.user.id,worker_id:row?.worker_id||null,event_type:action,previous_status:row?.status||null,note});
   return send(res,200,{ok:true});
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
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["accepted","in_progress","blocked","pending_verification"].includes(next))return send(res,400,{error:"Statusi nuk është i vlefshëm."});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").select("id,claimed_by,is_active").eq("id",id).maybeSingle();if(taskError)throw taskError;if(!task||task.claimed_by!==auth.user.id)return send(res,403,{error:"Vetëm punëtori që e ka marrë përsipër mund ta ndryshojë këtë detyrë."});
   const {data:row,error:re}=await db.from("evo_priority_task_updates").select("id,status,accepted_at,started_at,completed_at,completion_comment,blocker_reason,rejection_reason,updated_at").eq("task_id",id).eq("worker_id",auth.user.id).maybeSingle();if(re)throw re;if(!row)return send(res,404,{error:"Detyra nuk të është caktuar."});
   const allowed={new:["accepted"],accepted:["in_progress"],in_progress:["blocked","pending_verification"],blocked:["in_progress"]};
   if(row.status===next)return send(res,200,{ok:true,already:true,update:row});
   if(!task.is_active)return send(res,409,{error:"Kjo detyrë është mbyllur."});
   if(!(allowed[row.status]||[]).includes(next))return send(res,409,{error:"Ky kalim statusi nuk lejohet. Rifresko panelin."});
   if(next==="pending_verification"&&(completionComment.length<3||completionComment.length>3000))return send(res,400,{error:"Shkruaj së paku 3 karaktere për punën e kryer (maksimumi 3000)."});
   const now=new Date().toISOString(),blocker=String(b.blocker_reason||"").trim(),patch={status:next,updated_at:now};if(next==="pending_verification")patch.completion_comment=completionComment;if(next==="blocked"){if(blocker.length<3||blocker.length>1000)return send(res,400,{error:"Shkruaj arsyen e pengesës."});patch.blocker_reason=blocker;}if(next==="accepted")patch.accepted_at=now;if(next==="in_progress")patch.started_at=now;
   const {data:updated,error:ue}=await db.from("evo_priority_task_updates").update(patch).eq("id",row.id).eq("status",row.status).select("id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").maybeSingle();if(ue)throw ue;if(!updated)return send(res,409,{error:"Statusi ndryshoi në një pajisje tjetër. Rifresko."});
   await db.from("evo_priority_task_events").insert({task_id:id,actor_id:auth.user.id,worker_id:auth.user.id,event_type:next,previous_status:row.status,note:next==="blocked"?blocker:completionComment});
   return send(res,200,{ok:true,update:updated});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO priority tasks]",{message:e?.message,code:e?.code});return send(res,500,{error:"Veprimi me detyrat prioritare dështoi. Të dhënat ekzistuese nuk u prekën."})}
};
