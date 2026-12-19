const { createClient } = require("@supabase/supabase-js");
module.exports = async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 const url=process.env.VITE_SUPABASE_URL, anon=process.env.VITE_SUPABASE_ANON_KEY, secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(req.method==="GET") return res.status(200).json({publicKey:process.env.VAPID_PUBLIC_KEY||null});
 if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return res.status(405).json({error:"Method not allowed"});}
 if(!url||!anon||!secret||!process.env.VAPID_PUBLIC_KEY)return res.status(503).json({error:"Konfigurimi i njoftimeve nuk është përfunduar."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return res.status(401).json({error:"Duhet të jeni të kyçur."});
  const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data,error}=await user.auth.getUser(token);if(error||!data.user)return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
  const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:p,error:pe}=await admin.from("profiles").select("id,role,is_active").eq("id",data.user.id).maybeSingle();
  if(pe||!p||p.is_active===false||!["admin","worker"].includes(p.role))return res.status(403).json({error:"Llogaria nuk është aktive."});
  const sub=req.body?.subscription;
  if(!sub?.endpoint||!sub?.keys?.p256dh||!sub?.keys?.auth)return res.status(400).json({error:"Abonimi i telefonit nuk është i vlefshëm."});
  const subscriptionRow={user_id:data.user.id,endpoint:sub.endpoint,subscription:sub,updated_at:new Date().toISOString()};
  const {error:insertError}=await admin.from("push_subscriptions").insert(subscriptionRow);
  if(insertError?.code==="23505"){
   // An endpoint is a private capability: never let another account take it over.
   const {data:updated,error:updateError}=await admin.from("push_subscriptions")
    .update({subscription:sub,updated_at:subscriptionRow.updated_at})
    .eq("endpoint",sub.endpoint).eq("user_id",data.user.id).select("id").maybeSingle();
   if(updateError){console.error("[ENMS push subscribe]",updateError);return res.status(500).json({error:"Njoftimi nuk u regjistrua në databazë."});}
   if(!updated)return res.status(409).json({error:"Ky abonim është i lidhur me një llogari tjetër."});
  }else if(insertError){console.error("[ENMS push subscribe]",insertError);return res.status(500).json({error:"Njoftimi nuk u regjistrua në databazë."});}
  return res.status(200).json({ok:true});
 }catch(e){console.error("[ENMS push subscribe]",e);return res.status(500).json({error:"Gabim gjatë aktivizimit të njoftimeve."});}
};