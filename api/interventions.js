const {createClient}=require("@supabase/supabase-js");
const send=(res,status,body)=>res.status(status).json(body);
const clean=(v,max=1000)=>String(v??"").trim().slice(0,max);
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v||""));
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"});}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!secret)return send(res,503,{error:"Konfigurimi i EVO nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:auth,error:ae}=await user.auth.getUser(token);if(ae||!auth.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:profile,error:pe}=await db.from("profiles").select("id,role,is_active,full_name").eq("id",auth.user.id).maybeSingle();
  if(pe||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return send(res,403,{error:"Llogaria nuk është aktive."});
  const admin=profile.role==="admin",uid=auth.user.id,b=req.body||{},action=clean(b.action,30);
  if(action==="list"){
   const {data:tickets,error}=await db.from("evo_interventions").select("*").order("created_at",{ascending:false}).limit(2000);if(error)throw error;
   const ids=[...new Set((tickets||[]).flatMap(t=>[t.created_by,t.claimed_by,t.closed_by]).filter(Boolean))];
   const {data:people,error:we}=ids.length?await db.from("profiles").select("id,full_name,role").in("id",ids):{data:[],error:null};if(we)throw we;
   const {data:events,error:ee}=await db.from("evo_intervention_events").select("*").order("created_at",{ascending:false}).limit(5000);if(ee)throw ee;
   return send(res,200,{tickets:tickets||[],people:people||[],events:events||[]});
  }
  if(action==="create"){
   if(!admin)return send(res,403,{error:"Vetëm administratori mund të hapë tiketë të re."});
   const customer=clean(b.customer_name,200),location=clean(b.location,400),reference=clean(b.reference,120),problem=clean(b.problem,4000),phone=clean(b.phone,60);
   if(customer.length<2||location.length<2||reference.length<1||problem.length<3)return send(res,400,{error:"Plotëso emrin e klientit, vendin, numrin dhe problemin."});
   const {data:ticket,error}=await db.from("evo_interventions").insert({customer_name:customer,location,reference,phone:phone||null,problem,created_by:uid,status:"open"}).select("*").single();if(error)throw error;
   const {error:logError}=await db.from("evo_intervention_events").insert({ticket_id:ticket.id,actor_id:uid,event_type:"created",details:{customer_name:customer,location,reference,phone,problem}});
   if(logError){await db.from("evo_interventions").delete().eq("id",ticket.id);throw logError;}
   return send(res,201,{ticket});
  }
  const id=clean(b.ticket_id,60);if(!uuid(id))return send(res,400,{error:"Tiketa nuk është e vlefshme."});
  const {data:ticket,error:te}=await db.from("evo_interventions").select("*").eq("id",id).maybeSingle();if(te)throw te;if(!ticket)return send(res,404,{error:"Tiketa nuk u gjet."});
  if(action==="claim"){
   if(admin)return send(res,400,{error:"Administratori nuk ka nevojë ta marrë tiketën."});
   if(ticket.status!=="open")return send(res,409,{error:"Tiketa nuk është më e hapur."});
   if(ticket.claimed_by&&ticket.claimed_by!==uid)return send(res,409,{error:"Këtë intervenim e ka marrë tashmë një punëtor tjetër."});
   const {data:claimed,error:ce}=await db.from("evo_interventions").update({claimed_by:uid,claimed_at:new Date().toISOString()}).eq("id",id).eq("status","open").is("claimed_by",null).select("*").maybeSingle();
   if(ce)throw ce;
   if(!claimed&&ticket.claimed_by!==uid)return send(res,409,{error:"Tiketa u mor nga një punëtor tjetër. Rifresko listën."});
   if(claimed){const {error:le}=await db.from("evo_intervention_events").insert({ticket_id:id,actor_id:uid,event_type:"claimed",details:{worker_name:profile.full_name||""}});if(le)throw le;}
   return send(res,200,{ticket:claimed||ticket});
  }
  if(action==="close"){
   if(ticket.status!=="open")return send(res,409,{error:"Tiketa është mbyllur më parë."});
   if(!admin&&ticket.claimed_by!==uid)return send(res,403,{error:"Së pari merre përsipër këtë intervenim."});
   const customer=clean(b.customer_name||ticket.customer_name,200),work=clean(b.work_done,4000),expenses=b.expenses===""||b.expenses==null?0:Number(b.expenses),workerName=clean(b.worker_name||profile.full_name,200);
   if(customer.length<2||work.length<3||!Number.isFinite(expenses)||expenses<0||expenses>1000000)return send(res,400,{error:"Plotëso emrin e klientit, punën e kryer dhe shpenzimet e vlefshme."});
   const now=new Date().toISOString();
   const {data:closed,error:ue}=await db.from("evo_interventions").update({customer_name:customer,work_done:work,expenses,closed_by:uid,closed_at:now,status:"closed"}).eq("id",id).eq("status","open").select("*").maybeSingle();if(ue)throw ue;if(!closed)return send(res,409,{error:"Tiketa ndryshoi në një pajisje tjetër. Rifresko."});
   const {error:le}=await db.from("evo_intervention_events").insert({ticket_id:id,actor_id:uid,event_type:"closed",details:{customer_name:customer,work_done:work,expenses,worker_name:workerName,closed_at:now}});
   if(le)throw le;
   return send(res,200,{ticket:closed});
  }
  if(action==="reopen"){
   if(!admin)return send(res,403,{error:"Vetëm administratori mund ta rihapë tiketën."});
   if(ticket.status!=="closed")return send(res,409,{error:"Tiketa nuk është e mbyllur."});
   const {data:reopened,error:re}=await db.from("evo_interventions").update({status:"open",closed_by:null,closed_at:null,work_done:null,expenses:null}).eq("id",id).eq("status","closed").select("*").single();if(re)throw re;
   const {error:le}=await db.from("evo_intervention_events").insert({ticket_id:id,actor_id:uid,event_type:"reopened",details:{previous_work_done:ticket.work_done,previous_expenses:ticket.expenses}});
   if(le)throw le;return send(res,200,{ticket:reopened});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO interventions]",{message:e?.message,code:e?.code});return send(res,500,{error:"Veprimi me intervenimin dështoi. Të dhënat ekzistuese nuk u prekën."});}
};