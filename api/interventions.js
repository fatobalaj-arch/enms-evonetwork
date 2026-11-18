const {createClient}=require("@supabase/supabase-js");
const send=(res,status,body)=>res.status(status).json(body);
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"})}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!secret)return send(res,503,{error:"Konfigurimi i EVO nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:auth,error:ae}=await authClient.auth.getUser(token);if(ae||!auth.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:p,error:pe}=await db.from("profiles").select("id,role,is_active,full_name").eq("id",auth.user.id).maybeSingle();
  if(pe||!p||p.is_active===false||!["admin","worker"].includes(p.role))return send(res,403,{error:"Llogaria nuk është aktive."});
  const b=req.body||{},action=String(b.action||""),admin=p.role==="admin",uid=auth.user.id;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  async function event(ticket_id,event_type,details={}){const {error}=await db.from("evo_intervention_events").insert({ticket_id,actor_id:uid,event_type,details});if(error)throw error}
  if(action==="list"){
   const cols="id,customer_name,location,reference,phone,problem,work_done,status,created_by,claimed_by,claimed_at,closed_by,created_at,closed_at";
   let q=db.from("evo_interventions").select(cols).order("created_at",{ascending:false});
   const {data:items,error}=await q;if(error)throw error;
   const ids=[...new Set((items||[]).flatMap(x=>[x.created_by,x.claimed_by,x.closed_by].filter(Boolean)))];
   const {data:people,error:personError}=ids.length?await db.from("profiles").select("id,full_name,role").in("id",ids):{data:[],error:null};if(personError)throw personError;
   const eventsById={};
   const ticketIds=(items||[]).map(x=>x.id);
   if(ticketIds.length){const {data:events,error:eventError}=await db.from("evo_intervention_events").select("id,ticket_id,actor_id,event_type,details,created_at").in("ticket_id",ticketIds).order("created_at",{ascending:true});if(eventError)throw eventError;for(const e of events||[])(eventsById[e.ticket_id]??=[]).push(e)}
   return send(res,200,{items:items||[],people:people||[],events:eventsById});
  }
  if(action==="create"){
   if(!admin)return send(res,403,{error:"Vetëm administratori mund të hapë intervenim."});
   const customer_name=String(b.customer_name||"").trim(),location=String(b.location||"").trim(),reference=String(b.reference||"").trim(),phone=String(b.phone||"").trim(),problem=String(b.problem||"").trim();
   if(customer_name.length<2||location.length<2||reference.length<1||problem.length<3||customer_name.length>180||location.length>300||reference.length>120||phone.length>50||problem.length>4000)return send(res,400,{error:"Plotëso klientin, lokacionin, referencën dhe problemin."});
   const {data:item,error}=await db.from("evo_interventions").insert({customer_name,location,reference,phone:phone||null,problem,created_by:uid,status:"open"}).select("id,customer_name,location,reference,phone,problem,status,created_by,created_at").single();
   if(error)throw error;await event(item.id,"created",{problem});
   return send(res,201,{ok:true,item});
  }
  const id=String(b.id||"");if(!uuid.test(id))return send(res,400,{error:"Intervenimi nuk është i vlefshëm."});
  const {data:ticket,error:te}=await db.from("evo_interventions").select("id,status,claimed_by").eq("id",id).maybeSingle();if(te)throw te;if(!ticket)return send(res,404,{error:"Intervenimi nuk u gjet."});
  if(action==="claim"){
   if(admin||ticket.status!=="open"||ticket.claimed_by)return send(res,409,{error:"Intervenimi nuk është më i lirë."});
   const {data:item,error}=await db.from("evo_interventions").update({claimed_by:uid,claimed_at:new Date().toISOString()}).eq("id",id).eq("status","open").is("claimed_by",null).select("id,claimed_by,claimed_at").maybeSingle();
   if(error)throw error;if(!item)return send(res,409,{error:"Një punëtor tjetër e ka marrë intervenimin."});
   await event(id,"claimed",{worker_id:uid});return send(res,200,{ok:true,item});
  }
  if(action==="comment"){
   const comment=String(b.comment||"").trim();if(comment.length<2||comment.length>3000)return send(res,400,{error:"Komenti duhet të ketë 2–3000 karaktere."});
   if(!admin&&ticket.claimed_by!==uid)return send(res,403,{error:"Vetëm përgjegjësi mund të komentojë këtë intervenim."});
   await event(id,"commented",{comment});return send(res,200,{ok:true});
  }
  if(action==="close"){
   if(!admin&&ticket.claimed_by!==uid)return send(res,403,{error:"Vetëm punëtori përgjegjës ose administratori mund ta mbyllë."});
   const work_done=String(b.work_done||"").trim();if(work_done.length<3||work_done.length>4000)return send(res,400,{error:"Përshkruaj punën e kryer."});
   const {data:item,error}=await db.from("evo_interventions").update({status:"closed",work_done,closed_by:uid,closed_at:new Date().toISOString()}).eq("id",id).eq("status","open").select("id,status,closed_by,closed_at,work_done").maybeSingle();
   if(error)throw error;if(!item)return send(res,409,{error:"Intervenimi është mbyllur më parë."});
   await event(id,"closed",{work_done});return send(res,200,{ok:true,item});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(error){console.error("[EVO interventions]",error?.message||error);return send(res,500,{error:"Gabim gjatë veprimit me intervenimin."})}
};
