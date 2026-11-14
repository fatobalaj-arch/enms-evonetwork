const crypto=require("crypto");
const {createClient}=require("@supabase/supabase-js");
const send=(res,status,body)=>res.status(status).json(body);
const cleanCookie=(v)=>String(v||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("evo_google_oauth="))?.slice("evo_google_oauth=".length)||"";
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method==="GET"&&String(req.query?.maps||"")==="1"){
  const {VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:anon,GOOGLE_MAPS_API_KEY:apiKey}=process.env;
  const bearer=(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");
  if(!url||!anon)return send(res,503,{error:"Autentifikimi EvoNetwork nuk është konfiguruar."});
  if(!bearer)return send(res,401,{error:"Duhet të kyçeni në EvoNetwork."});
  try{
   const authClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data:{user},error}=await authClient.auth.getUser(bearer);
   if(error||!user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
   return send(res,200,{configured:!!apiKey,...(apiKey?{apiKey}:{})});
  }catch(e){return send(res,503,{error:"Nuk u verifikua konfigurimi i Google Maps."});}
 }
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"});}
 const {VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:anon, SUPABASE_SERVICE_ROLE_KEY:service,GOOGLE_CLIENT_ID:clientId,GOOGLE_OAUTH_STATE_SECRET:stateSecret}=process.env;
 if(!url||!anon||!service||!clientId||!stateSecret)return send(res,503,{error:"Google Drive nuk është konfiguruar ende në server."});
 try{
  const bearer=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!bearer)return send(res,401,{error:"Duhet të kyçeni si drejtor."});
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+bearer}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await authClient.auth.getUser(bearer);
  if(authError||!user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile,error}=await db.from("profiles").select("id,role,is_active").eq("id",user.id).maybeSingle();
  if(error||!profile||profile.role!=="admin"||profile.is_active===false)return send(res,403,{error:"Vetëm drejtori mund ta lidhë Google Drive."});
  const nonce=crypto.randomBytes(24).toString("hex"),payload=Buffer.from(JSON.stringify({uid:user.id,nonce,exp:Date.now()+10*60*1000})).toString("base64url");
  const sig=crypto.createHmac("sha256",stateSecret).update(payload).digest("base64url"),state=payload+"."+sig;
  res.setHeader("Set-Cookie","evo_google_oauth="+encodeURIComponent(state)+"; HttpOnly; Secure; SameSite=Lax; Path=/api/google-drive; Max-Age=600");
  const redirect=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  redirect.searchParams.set("client_id",clientId);
  redirect.searchParams.set("redirect_uri","https://evonetwork.vercel.app/api/google-drive/callback");
  redirect.searchParams.set("response_type","code");
  redirect.searchParams.set("scope","https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email");
  redirect.searchParams.set("access_type","offline");
  redirect.searchParams.set("prompt","consent");
  redirect.searchParams.set("state",state);
  return send(res,200,{url:redirect.toString()});
 }catch(e){return send(res,500,{error:"Nuk u nis autorizimi Google.",detail:String(e.message||e).slice(0,250)});}
};
