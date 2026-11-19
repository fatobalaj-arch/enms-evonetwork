const {createClient}=require("@supabase/supabase-js");
const webpush=require("web-push");

module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"&&req.method!=="POST"){res.setHeader("Allow","GET, POST");return res.status(405).end();}
 if(!process.env.CRON_SECRET||req.headers.authorization!=="Bearer "+process.env.CRON_SECRET)return res.status(401).json({error:"Unauthorized"});
 const local=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Belgrade",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
 // Vercel runs both UTC slots so one lands at 18:00 local in either DST season;
 // the 19:00 local slot is a retry window if delivery at 18:00 was incomplete.
 if(!local.startsWith("18")&&!local.startsWith("19"))return res.status(200).json({skipped:true,localTime:local});
 const url=process.env.VITE_SUPABASE_URL,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!secret||!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY||!process.env.VAPID_SUBJECT)return res.status(503).json({error:"Push configuration incomplete"});
 try{
  webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const [{data:workers,error:we},{data:reports,error:re},{data:subs,error:se},{data:run,error:runReadError}]=await Promise.all([
   db.from("profiles").select("id").eq("role","worker").eq("is_active",true),
   db.from("work_reports").select("worker_id").eq("report_date",today),
   db.from("push_subscriptions").select("id,user_id,endpoint,subscription"),
   db.from("push_reminder_runs").select("reminder_date").eq("reminder_date",today).maybeSingle()
  ]);
  if(we||re||se||runReadError)throw we||re||se||runReadError;
  if(run)return res.status(200).json({ok:true,alreadySent:true,date:today});
  const sentWorkers=new Set((reports||[]).map(x=>x.worker_id));
  const pending=new Set((workers||[]).filter(w=>!sentWorkers.has(w.id)).map(w=>w.id));
  const candidates=(subs||[]).filter(s=>pending.has(s.user_id));
  const {data:delivered,error:deliveryReadError}=await db.from("push_reminder_deliveries").select("subscription_id").eq("reminder_date",today);
  if(deliveryReadError)throw deliveryReadError;
  const deliveredIds=new Set((delivered||[]).map(x=>x.subscription_id));
  const targets=candidates.filter(s=>!deliveredIds.has(s.id));
  const payload=JSON.stringify({title:"EvoNetwork – Rikujtim",body:"Dërgo raportin e punës për sot. Nëse ke kryer disa punë, mund të dërgosh disa raporte veçmas.",url:"/"});
  let sent=0,removed=0,failed=0;
  for(const s of targets){
   try{
    await webpush.sendNotification(s.subscription,payload);
    const {error:deliveryError}=await db.from("push_reminder_deliveries").insert({reminder_date:today,subscription_id:s.id,user_id:s.user_id});
    if(deliveryError&&deliveryError.code!=="23505")throw deliveryError;
    sent++;
   }catch(e){
    failed++;
    if(e.statusCode===404||e.statusCode===410){
     const {error:deleteError}=await db.from("push_subscriptions").delete().eq("id",s.id);
     if(!deleteError)removed++;
    }
    console.error("[ENMS push delivery]",s.id,e);
   }
  }
  if(failed>0)return res.status(503).json({ok:false,retryable:true,date:today,eligible:pending.size,notifications:candidates.length,sent,failed,removed});
  const {error:runError}=await db.from("push_reminder_runs").insert({reminder_date:today});
  if(runError&&runError.code!=="23505")throw runError;
  return res.status(200).json({ok:true,date:today,eligible:pending.size,notifications:candidates.length,sent,failed,removed,workersWithoutSubscription:Math.max(0,pending.size-new Set(candidates.map(s=>s.user_id)).size)});
 }catch(e){
  console.error("[ENMS push cron]",e);
  return res.status(500).json({error:"Dërgimi i rikujtimeve dështoi."});
 }
};
