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
  const {data:p,error:pe}=await db.from("profiles").select("id,role,is_active,full_name").eq("id",auth.user.id).maybeSingle();
  if(pe||!p||p.is_active===false||!["admin","worker"].includes(p.role))return send(res,403,{error:"Llogaria nuk është aktive."});
  const b=req.body||{},action=String(b.action||"");
  if(action==="list"){
   let tasks=[],updates=[];
   if(p.role==="worker"){
    const {data:activeTasks,error:ate}=await db.from("evo_priority_tasks").select("id,title,description,location,due_date,created_by,created_at,is_active,claimed_by,claimed_at").eq("is_active",true).order("created_at",{ascending:false});
    if(ate)throw ate;
    tasks=activeTasks||[];
    const taskIds=tasks.map(x=>x.id);
    if(!taskIds.length)return send(res,200,{tasks:[],updates:[],workers:[]});
    const {data:existing,error:xe}=await db.from("evo_priority_task_updates").select("task_id,worker_id,status").eq("worker_id",auth.user.id).in("task_id",taskIds);
    if(xe)throw xe;
    const assigned=new Set((existing||[]).map(x=>x.task_id));
    const missing=taskIds.filter(id=>!assigned.has(id));
    if(missing.length){
     const {error:ie}=await db.from("evo_priority_task_updates").upsert(missing.map(task_id=>({task_id,worker_id:auth.user.id,status:"new"})),{onConflict:"task_id,worker_id",ignoreDuplicates:true});
     if(ie)throw ie;
    }
    const {data:workerUpdates,error:we}=await db.from("evo_priority_task_updates").select("id,task_id,worker_id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").eq("worker_id",auth.user.id).in("task_id",taskIds).order("updated_at",{ascending:false});
    if(we)throw we;
    updates=workerUpdates||[];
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
   return send(res,200,{tasks,updates,workers:people||[]});
  }
  if(action==="reopen"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund ta rihapë një detyrë të përfunduar."});
   const id=String(b.task_id||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return send(res,400,{error:"Detyra nuk është e vlefshme."});
   const {data:task,error:te}=await db.from("evo_priority_tasks").select("id,is_active").eq("id",id).maybeSingle();
   if(te)throw te;if(!task)return send(res,404,{error:"Detyra nuk u gjet."});
   if(task.is_active){const {data:current,error:ce}=await db.from("evo_priority_tasks").select("claimed_by").eq("id",id).maybeSingle();if(ce)throw ce;if(!current?.claimed_by)return send(res,409,{error:"Detyra është tashmë e lirë për punëtorët."});}
   const now=new Date().toISOString();
   // Preserve the complete work/expense history; only reset the assignment state.
   const {error:ue}=await db.from("evo_priority_task_updates").update({status:"new",accepted_at:null,started_at:null,completed_at:null,updated_at:now}).eq("task_id",id);
   if(ue)throw ue;
   const {data:workers,error:we}=await db.from("profiles").select("id,full_name").eq("role","worker").eq("is_active",true);if(we)throw we;
   const {data:existing,error:xe}=await db.from("evo_priority_task_updates").select("worker_id").eq("task_id",id);if(xe)throw xe;
   const assigned=new Set((existing||[]).map(x=>x.worker_id));
   const missing=(workers||[]).filter(w=>!assigned.has(w.id));
   if(missing.length){const {error:ie}=await db.from("evo_priority_task_updates").insert(missing.map(w=>({task_id:id,worker_id:w.id,status:"new"})));if(ie)throw ie;}
   const {data:reopened,error:re}=await db.from("evo_priority_tasks").update({is_active:true,claimed_by:null,claimed_at:null}).eq("id",id).select("id,title,location,is_active,claimed_by,claimed_at").maybeSingle();
   if(re)throw re;if(!reopened)return send(res,404,{error:"Detyra nuk u gjet gjatë rikthimit."});
   let sent=0,failed=0,withoutSubscription=(workers||[]).length;
   if(workers?.length&&process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",workers.map(w=>w.id));
    if(se){console.error("[EVO priority reopen subscriptions]",se.message);failed=workers.length;}
    else{
     const targets=subs||[],has=new Set(targets.map(x=>x.user_id));
     withoutSubscription=workers.filter(w=>!has.has(w.id)).length;
     const payload=JSON.stringify({title:"🔴 EVO – Detyrë përsëri prioritare",body:reopened.title+(reopened.location?" · "+reopened.location:"")+" — kërkohet ndërhyrje.",url:"/?page=priorities",tag:"evo-priority-"+id});
     for(const sub of targets){try{await webpush.sendNotification(sub.subscription,payload);sent++;}catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db.from("push_subscriptions").delete().eq("id",sub.id);}}
    }
   }
   return send(res,200,{ok:true,task:reopened,assigned:(workers||[]).length,sent,failed,withoutSubscription});
  }
  if(action==="edit"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund t'i ndryshojë detyrat prioritare."});
   const id=String(b.task_id||""),title=String(b.title||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim();
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return send(res,400,{error:"Detyra nuk është e vlefshme."});
   if(title.length<2||title.length>160||location.length<3||location.length>300||description.length<5||description.length>4000)return send(res,400,{error:"Plotëso titullin, lokacionin dhe përshkrimin e detyrës."});
   const {data:updated,error:ue}=await db.from("evo_priority_tasks").update({title,location,description}).eq("id",id).select("id,title,location,description,is_active,claimed_by,claimed_at").maybeSingle();
   if(ue)throw ue;if(!updated)return send(res,404,{error:"Detyra nuk u gjet."});
   return send(res,200,{ok:true,task:updated});
  }
  if(action==="create"){
   if(p.role!=="admin")return send(res,403,{error:"Vetëm administratori mund të krijojë detyra."});
   const title=String(b.title||"").trim(),description=String(b.description||"").trim(),location=String(b.location||"").trim();
   if(title.length<2||title.length>160||location.length<3||location.length>300||description.length<5||description.length>4000)return send(res,400,{error:"Plotëso titullin e ndërhyrjes, lokacionin e saktë dhe detajet teknike."});
   const {data:workers,error:we}=await db.from("profiles").select("id,full_name").eq("role","worker").eq("is_active",true);if(we)throw we;
   if(!workers?.length)return send(res,409,{error:"Nuk ka punëtorë aktivë."});
   const due=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const {data:task,error:ce}=await db.from("evo_priority_tasks").insert({title,description,location,due_date:due,created_by:auth.user.id}).select("*").single();if(ce||!task)throw ce||new Error("Detyra nuk u krijua.");
   const {error:ae2}=await db.from("evo_priority_task_updates").insert(workers.map(w=>({task_id:task.id,worker_id:w.id,status:"new"})));
   if(ae2){await db.from("evo_priority_tasks").delete().eq("id",task.id);throw ae2}
   let sent=0,failed=0,withoutSubscription=workers.length,withoutSubscriptionNames=workers.map(w=>w.full_name||"Punëtor");
   if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",workers.map(w=>w.id));
    if(se){console.error("[EVO priority push subscriptions]",se.message);failed=workers.length}
    else{
     const targets=subs||[],has=new Set(targets.map(x=>x.user_id));
     const missing=workers.filter(w=>!has.has(w.id));
     withoutSubscription=missing.length;
     withoutSubscriptionNames=missing.map(w=>w.full_name||"Punëtor");
     const payload=JSON.stringify({title:"🔴 EVO – Detyrë prioritare",body:title+(location?" · "+location:"")+" — duhet të kryhet sot.",url:"/?page=priorities",tag:"evo-priority-"+task.id});
     for(const subscription of targets){
      try{await webpush.sendNotification(subscription.subscription,payload);sent++}
      catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db.from("push_subscriptions").delete().eq("id",subscription.id)}
     }
    }
   }
   return send(res,201,{ok:true,task,assigned:workers.length,sent,failed,withoutSubscription,withoutSubscriptionNames});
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
  if(action==="report"){
   if(p.role!=="worker")return send(res,403,{error:"Vetëm punëtori i caktuar mund të raportojë."});
   const id=String(b.task_id||""),work=String(b.work||"").trim(),materials=String(b.materials||"").trim(),expense=Number(b.expense);
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(id)||work.length<3||work.length>2000||materials.length>1000||!Number.isFinite(expense)||expense<0||expense>100000)return send(res,400,{error:"Raporti ose shpenzimet nuk janë të vlefshme."});
   const {data:task,error:te}=await db.from("evo_priority_tasks").select("id,claimed_by,is_active").eq("id",id).maybeSingle();if(te)throw te;
   if(!task||!task.is_active||task.claimed_by!==auth.user.id)return send(res,403,{error:"Vetëm punëtori që e ka marrë përsipër detyrën aktive mund të raportojë."});
   const {data:row,error:re}=await db.from("evo_priority_task_updates").select("id,status,completion_comment").eq("task_id",id).eq("worker_id",auth.user.id).maybeSingle();if(re)throw re;
   if(!row||row.status==="completed")return send(res,409,{error:"Detyra nuk pranon më raporte."});
   const stamp=new Date().toLocaleString("sq-AL",{timeZone:"Europe/Belgrade"});
   const entry="\n\nRaport ("+stamp+")\nPunëtori: "+String(p.full_name||"Punëtor")+"\nPuna: "+work+"\nMaterialet: "+(materials||"Nuk janë shënuar") +"\nShpenzimet: "+expense.toFixed(2)+" €";
   const combined=String(row.completion_comment||"")+entry;
   if(combined.length>3000)return send(res,400,{error:"Raporti i përgjithshëm është shumë i gjatë. Shkurto përshkrimin."});
   const {data:updated,error:ue}=await db.from("evo_priority_task_updates").update({completion_comment:combined,updated_at:new Date().toISOString()}).eq("id",row.id).eq("status",row.status).select("id,status,completion_comment,updated_at").maybeSingle();if(ue)throw ue;
   if(!updated)return send(res,409,{error:"Detyra ndryshoi në një pajisje tjetër. Rifresko panelin."});
   return send(res,200,{ok:true,update:updated});
  }
  if(action==="update_status"){
   if(p.role!=="worker")return send(res,403,{error:"Vetëm punëtori i caktuar mund ta ndryshojë statusin."});
   const id=String(b.task_id||""),next=String(b.status||""),completionComment=String(b.completion_comment||"").trim();
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["accepted","in_progress","completed"].includes(next))return send(res,400,{error:"Statusi nuk është i vlefshëm."});
   const {data:task,error:taskError}=await db.from("evo_priority_tasks").select("id,claimed_by,is_active").eq("id",id).maybeSingle();if(taskError)throw taskError;if(!task||task.claimed_by!==auth.user.id)return send(res,403,{error:"Vetëm punëtori që e ka marrë përsipër mund ta ndryshojë këtë detyrë."});
   const {data:row,error:re}=await db.from("evo_priority_task_updates").select("id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").eq("task_id",id).eq("worker_id",auth.user.id).maybeSingle();if(re)throw re;if(!row)return send(res,404,{error:"Detyra nuk të është caktuar."});
   const order={new:0,accepted:1,in_progress:2,completed:3};
   if(row.status===next){if(next==="completed"&&task.is_active){const {error:closeError}=await db.from("evo_priority_tasks").update({is_active:false}).eq("id",id).eq("claimed_by",auth.user.id);if(closeError)throw closeError;}return send(res,200,{ok:true,already:true,update:row});}
   if(!task.is_active)return send(res,409,{error:"Kjo detyrë është mbyllur."});
   if(order[next]!==order[row.status]+1)return send(res,409,{error:"Statusi i detyrës ka ndryshuar ose është ruajtur më parë. Rifresko panelin për gjendjen e fundit."});
   if(next==="completed"&&(completionComment.length<3||completionComment.length>3000))return send(res,400,{error:"Shkruaj së paku 3 karaktere për punën e kryer (maksimumi 3000)."});
   const now=new Date().toISOString(),patch={status:next,updated_at:now};if(next==="completed")patch.completion_comment=(String(row.completion_comment||"")+(row.completion_comment?"\n\n":"")+"Raporti i përfundimit: "+completionComment).slice(0,3000);if(next==="accepted")patch.accepted_at=now;if(next==="in_progress")patch.started_at=now;if(next==="completed")patch.completed_at=now;
   const {data:updated,error:ue}=await db.from("evo_priority_task_updates").update(patch).eq("id",row.id).eq("status",row.status).select("id,status,accepted_at,started_at,completed_at,completion_comment,updated_at").maybeSingle();if(ue)throw ue;if(!updated)return send(res,409,{error:"Statusi ndryshoi në një pajisje tjetër. Rifresko."});
   if(next==="completed"){const {error:closeError}=await db.from("evo_priority_tasks").update({is_active:false}).eq("id",id).eq("claimed_by",auth.user.id);if(closeError)throw closeError;}
   return send(res,200,{ok:true,update:updated});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO priority tasks]",{message:e?.message,code:e?.code});return send(res,500,{error:"Veprimi me detyrat prioritare dështoi. Të dhënat ekzistuese nuk u prekën."})}
};
