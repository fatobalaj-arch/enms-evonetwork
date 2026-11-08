const {createClient}=require("@supabase/supabase-js");
const webpush=require("web-push");
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!secret)return res.status(503).json({error:"Konfigurimi i Supabase në Vercel nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token)return res.status(401).json({error:"Duhet të jeni të kyçur."});
  const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await user.auth.getUser(token);
  if(authError||!auth.user)return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:profile,error:profileError}=await db.from("profiles").select("id,role,is_active,full_name").eq("id",auth.user.id).maybeSingle();
  if(profileError||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return res.status(403).json({error:"Llogaria nuk është aktive."});
  const b=req.body||{},action=String(b.action||"");
  if(action==="create"){
   if(profile.role!=="admin")return res.status(403).json({error:"Vetëm drejtori mund të publikojë raportin."});
   const title=String(b.title||"").trim(),body=String(b.body||"").trim();
   if(title.length<2||title.length>160||!body||body.length>12000)return res.status(400).json({error:"Plotëso titullin dhe tekstin e raportit (deri në 12,000 karaktere)."});
   const {data:report,error}=await db.from("evo_director_daily_reports").insert({title,body,created_by:profile.id,is_published:true}).select("id,title,body,published_at").single();
   if(error)return res.status(500).json({error:"Raporti nuk u publikua: "+error.message});
   let notified=0,failed=0,configured=!!(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT);
   if(configured){
    try{
     webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
     const [{data:workers,error:we},{data:subs,error:se}]=await Promise.all([
      db.from("profiles").select("id").eq("role","worker").eq("is_active",true),
      db.from("push_subscriptions").select("id,user_id,subscription")
     ]);
     if(we||se)throw we||se;
     const ids=new Set((workers||[]).map(w=>w.id));
     const targets=(subs||[]).filter(s=>ids.has(s.user_id));
     const payload=JSON.stringify({title:"EVO · "+title,body:"Drejtori ka publikuar një raport të ri ditor. Preke për ta lexuar.",url:"/daily-report.html?id="+encodeURIComponent(report.id)});
     for(const sub of targets){try{await webpush.sendNotification(sub.subscription,payload);notified++;}catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db.from("push_subscriptions").delete().eq("id",sub.id);}}
    }catch(e){console.error("[EVO report push]",e);failed++;}
   }
   return res.status(201).json({ok:true,report,notified,failed,push_configured:configured});
  }
  if(action==="list"){
   const {data:reports,error}=await db.from("evo_director_daily_reports").select("id,title,body,published_at,created_by").eq("is_published",true).order("published_at",{ascending:false}).limit(100);
   if(error)return res.status(500).json({error:"Raportet nuk u lexuan: "+error.message});
   if(profile.role==="worker")return res.status(200).json({reports:reports||[]});
   const ids=(reports||[]).map(x=>x.id);
   let opens=[],locations=[];
   if(ids.length){const [o,l]=await Promise.all([db.from("evo_daily_report_opens").select("report_id,worker_id,opened_at").in("report_id",ids),db.from("evo_daily_report_locations").select("report_id,worker_id,latitude,longitude,accuracy_m,recorded_at").in("report_id",ids)]);if(o.error||l.error)return res.status(500).json({error:"Historiku i leximit/lokacionit nuk u lexua."});opens=o.data||[];locations=l.data||[];}
   const {data:workers}=await db.from("profiles").select("id,full_name,is_active").eq("role","worker");
   return res.status(200).json({reports:reports||[],opens,locations,workers:workers||[]});
  }
  if(action==="open"){
   if(profile.role!=="worker")return res.status(403).json({error:"Vetëm punëtori mund të hapë raportin si lexues."});
   const reportId=String(b.report_id||"");
   const {data:report,error}=await db.from("evo_director_daily_reports").select("id,title,body,published_at").eq("id",reportId).eq("is_published",true).maybeSingle();
   if(error||!report)return res.status(404).json({error:"Raporti nuk u gjet ose nuk është publikuar."});
   const {data:opened,error:openError}=await db.from("evo_daily_report_opens").upsert({report_id:report.id,worker_id:profile.id,opened_at:new Date().toISOString()},{onConflict:"report_id,worker_id"}).select("id").single();
   if(openError)return res.status(500).json({error:"Hapja e raportit nuk u regjistrua."});
   return res.status(200).json({report,worker:{id:profile.id,full_name:profile.full_name}});
  }
  if(action==="record_location"){
   if(profile.role!=="worker")return res.status(403).json({error:"Vetëm punëtori mund të regjistrojë lokacionin e vet."});
   const reportId=String(b.report_id||""),lat=Number(b.latitude),lng=Number(b.longitude),accuracy=b.accuracy_m==null?null:Number(b.accuracy_m);
   if(!reportId||!Number.isFinite(lat)||lat< -90||lat>90||!Number.isFinite(lng)||lng< -180||lng>180||(accuracy!==null&&(!Number.isFinite(accuracy)||accuracy<0||accuracy>10000)))return res.status(400).json({error:"Koordinatat nuk janë të vlefshme."});
   const {data:opened}=await db.from("evo_daily_report_opens").select("id").eq("report_id",reportId).eq("worker_id",profile.id).maybeSingle();
   if(!opened)return res.status(403).json({error:"Hape fillimisht raportin."});
   const {data:report}=await db.from("evo_director_daily_reports").select("id").eq("id",reportId).eq("is_published",true).maybeSingle();
   if(!report)return res.status(404).json({error:"Raporti nuk është aktiv."});
   const {error}=await db.from("evo_daily_report_locations").upsert({report_id:reportId,worker_id:profile.id,latitude:lat,longitude:lng,accuracy_m:accuracy,recorded_at:new Date().toISOString()},{onConflict:"report_id,worker_id"});
   if(error)return res.status(500).json({error:"Lokacioni nuk u ruajt: "+error.message});
   return res.status(200).json({ok:true});
  }
  return res.status(400).json({error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO daily reports]",e);return res.status(500).json({error:"Gabim i brendshëm në raportet ditore."});}
};