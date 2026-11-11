const {createClient}=require("@supabase/supabase-js");
const send=(res,status,body)=>res.status(status).json(body);
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"});}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!secret)return send(res,503,{error:"Konfigurimi i EVO nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const authClient=createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:auth,error:ae}=await authClient.auth.getUser(token);
  if(ae||!auth.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:profile,error:pe}=await db.from("profiles").select("id,role,is_active").eq("id",auth.user.id).maybeSingle();
  if(pe||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return send(res,403,{error:"Llogaria nuk është aktive."});
  const body=req.body||{},action=String(body.action||"");
  if(action==="list"){
   const {data:reports,error:re}=await db.from("evo_director_daily_reports").select("id,title,body,created_by,created_at,published_at,is_published").eq("is_published",true).order("published_at",{ascending:false});
   if(re)throw re;
   const published=reports||[];
   if(profile.role==="admin"){
    const ids=published.map(x=>x.id);
    if(!ids.length)return send(res,200,{notices:[]});
    const {data:statuses,error:se}=await db.from("evo_director_daily_report_status").select("id,report_id,worker_id,status,completed_at,updated_at").in("report_id",ids).order("updated_at",{ascending:false});
    if(se)throw se;
    const byId=new Map(published.map(x=>[x.id,x]));
    return send(res,200,{notices:(statuses||[]).filter(x=>byId.has(x.report_id)).map(x=>({...x,notice:byId.get(x.report_id)}))});
   }
   if(!published.length)return send(res,200,{notices:[]});
   const ids=published.map(x=>x.id);
   const {data:existing,error:xe}=await db.from("evo_director_daily_report_status").select("id,report_id,worker_id,status,completed_at,updated_at").eq("worker_id",auth.user.id).in("report_id",ids);
   if(xe)throw xe;
   const have=new Set((existing||[]).map(x=>x.report_id));
   const missing=ids.filter(id=>!have.has(id));
   if(missing.length){
    const {error:ie}=await db.from("evo_director_daily_report_status").upsert(missing.map(report_id=>({report_id,worker_id:auth.user.id,status:"pending"})),{onConflict:"report_id,worker_id",ignoreDuplicates:true});
    if(ie)throw ie;
   }
   const {data:statuses,error:se}=await db.from("evo_director_daily_report_status").select("id,report_id,worker_id,status,completed_at,updated_at").eq("worker_id",auth.user.id).eq("status","pending").in("report_id",ids).order("updated_at",{ascending:false});
   if(se)throw se;
   const byId=new Map(published.map(x=>[x.id,x]));
   const notices=(statuses||[]).filter(x=>byId.has(x.report_id)).map(x=>({...x,notice:byId.get(x.report_id)}));
   return send(res,200,{notices});
  }
  if(action==="create"){
   if(profile.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund të dërgojë njoftime."});
   const title=String(body.title||"").trim(),content=String(body.body||"").trim();
   if(title.length<2||title.length>160||!content||content.length>12000)return send(res,400,{error:"Plotëso titullin dhe përshkrimin (deri në 12,000 karaktere)."});
   const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);if(we)throw we;
   if(!workers?.length)return send(res,409,{error:"Nuk ka punëtorë aktivë."});
   const {data:notice,error:ne}=await db.from("evo_director_daily_reports").insert({title,body:content,created_by:auth.user.id,is_published:true}).select("id,title,body,created_by,created_at,published_at,is_published").single();
   if(ne||!notice)throw ne||new Error("Njoftimi nuk u ruajt.");
   const {error:ie}=await db.from("evo_director_daily_report_status").upsert(workers.map(w=>({report_id:notice.id,worker_id:w.id,status:"pending"})),{onConflict:"report_id,worker_id",ignoreDuplicates:true});
   if(ie){await db.from("evo_director_daily_reports").delete().eq("id",notice.id);throw ie;}
   return send(res,201,{ok:true,notice,assigned:workers.length});
  }
  if(action==="update"){
   if(profile.role!=="admin")return send(res,403,{error:"Vetëm drejtori mund t'i ndryshojë njoftimet."});
   const id=String(body.report_id||"").trim(),title=String(body.title||"").trim(),content=String(body.body||"").trim();
   if(!id||title.length<2||title.length>160||!content||content.length>12000)return send(res,400,{error:"Plotëso subjektin dhe mesazhin e njoftimit."});
   const {data:notice,error:ue}=await db.from("evo_director_daily_reports").update({title,body:content}).eq("id",id).eq("created_by",auth.user.id).select("id,title,body,created_by,created_at,published_at,is_published").maybeSingle();
   if(ue)throw ue;
   if(!notice)return send(res,404,{error:"Njoftimi nuk u gjet ose nuk ke të drejtë ta ndryshosh."});
   return send(res,200,{ok:true,notice});
  }
  if(action==="complete"){
   if(profile.role!=="worker")return send(res,403,{error:"Vetëm punëtori mund ta përfundojë njoftimin e vet."});
   const id=String(body.report_id||"");
   const {data:row,error:re}=await db.from("evo_director_daily_report_status").select("id,status").eq("report_id",id).eq("worker_id",auth.user.id).maybeSingle();
   if(re)throw re;if(!row)return send(res,404,{error:"Njoftimi nuk u gjet për llogarinë tënde."});
   if(row.status==="completed")return send(res,200,{ok:true});
   const {data:done,error:de}=await db.from("evo_director_daily_report_status").update({status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("status","pending").select("id").maybeSingle();
   if(de)throw de;if(!done)return send(res,409,{error:"Njoftimi është ndryshuar. Rifresko panelin."});
   return send(res,200,{ok:true});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(error){console.error("[EVO director notices]",{message:error?.message,code:error?.code});return send(res,500,{error:"Njoftimi nuk u përpunua. Të dhënat ekzistuese nuk u prekën."});}
};
