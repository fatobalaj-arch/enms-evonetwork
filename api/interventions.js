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
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:auth,error:ae}=await user.auth.getUser(token);if(ae||!auth.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:profile,error:pe}=await db.from("profiles").select("id,role,is_active,full_name").eq("id",auth.user.id).maybeSingle();
  if(pe||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return send(res,403,{error:"Llogaria nuk është aktive."});
  const isAdmin=profile.role==="admin",uid=auth.user.id,b=req.body||{},action=clean(b.action,30);
  if(action==="list"){
   const fetchAll=async(table)=>{const all=[],size=1000;for(let offset=0;offset<50000;offset+=size){const {data,error}=await db.from(table).select("*").order("created_at",{ascending:false}).order("id",{ascending:true}).range(offset,offset+size-1);if(error)throw error;all.push(...(data||[]));if(!data||data.length<size)return all;}throw new Error("Historiku i intervenimeve tejkalon kufirin e sigurt të leximit.");};
   const [tickets,events]=await Promise.all([fetchAll("evo_interventions"),fetchAll("evo_intervention_events")]);
   const ids=[...new Set([...tickets.flatMap(t=>[t.created_by,t.claimed_by,t.closed_by]),...events.map(e=>e.actor_id)].filter(Boolean))];
   const {data:people,error:we}=ids.length?await db.from("profiles").select("id,full_name,role").in("id",ids):{data:[],error:null};if(we)throw we;
   return send(res,200,{tickets,people:people||[],events});
  }
  const id=b.ticket_id?clean(b.ticket_id,60):null;
  if(action!=="create"&&!uuid(id))return send(res,400,{error:"Tiketa nuk është e vlefshme."});
  if(action==="create"&&!isAdmin)return send(res,403,{error:"Vetëm administratori mund të hapë tiketë të re."});
  if(action==="claim"&&isAdmin)return send(res,400,{error:"Administratori nuk ka nevojë ta marrë tiketën."});
  if(action==="reopen"&&!isAdmin)return send(res,403,{error:"Vetëm administratori mund ta rihapë tiketën."});
  const customer=clean(b.customer_name,200),location=clean(b.location,400),reference=clean(b.reference,120),phone=clean(b.phone,60),problem=clean(b.problem,4000),work=clean(b.work_done,4000);
  const expenses=b.expenses===""||b.expenses==null?0:Number(b.expenses);
  if(action==="create"&&(customer.length<2||location.length<2||reference.length<1||problem.length<3))return send(res,400,{error:"Plotëso emrin e klientit, vendin, numrin dhe problemin."});
  if(action==="close"&&(customer.length<2||work.length<3||!Number.isFinite(expenses)||expenses<0||expenses>1000000))return send(res,400,{error:"Plotëso emrin e klientit, punën e kryer dhe shpenzimet e vlefshme."});
  if(!["create","claim","close","reopen"].includes(action))return send(res,400,{error:"Veprimi nuk njihet."});
  const {data:ticket,error}=await db.rpc("evo_intervention_mutate",{p_action:action,p_ticket_id:id,p_actor_id:uid,p_customer_name:action==="create"?customer:(customer||null),p_location:location||null,p_reference:reference||null,p_phone:phone||null,p_problem:problem||null,p_work_done:work||null,p_expenses:action==="close"?expenses:null,p_worker_name:clean(profile.full_name,200)});
  if(error){if(["P0002","P0001","23505"].includes(error.code||""))return send(res,409,{error:error.message||"Tiketa ka ndryshuar. Rifresko listën."});throw error;}
  return send(res,action==="create"?201:200,{ticket});
 }catch(e){console.error("[EVO interventions]",{message:e?.message,code:e?.code});return send(res,500,{error:"Veprimi me intervenimin dështoi. Të dhënat ekzistuese nuk u prekën."});}
};
