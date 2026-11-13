const crypto=require("crypto");
const {createClient}=require("@supabase/supabase-js");
const html=(res,status,title,message)=>{res.statusCode=status;res.setHeader("Content-Type","text/html; charset=utf-8");res.setHeader("Cache-Control","no-store");res.end("<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>"+title+"</title></head><body style=\"font:16px Arial;max-width:620px;margin:12vh auto;padding:24px;color:#172033\"><h2>"+title+"</h2><p>"+message+"</p><p>Mund ta mbyllni këtë dritare dhe të ktheheni te EvoNetwork GIS.</p></body></html>");};
const cookie=(req)=>String(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("evo_google_oauth="))?.slice("evo_google_oauth=".length)||"";
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"){res.setHeader("Allow","GET");return html(res,405,"Kërkesë e pavlefshme","Metoda nuk lejohet.");}
 const {GOOGLE_CLIENT_ID:id,GOOGLE_CLIENT_SECRET:secret,GOOGLE_OAUTH_STATE_SECRET:stateSecret,GOOGLE_TOKEN_ENCRYPTION_KEY:encKey,VITE_SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:service}=process.env;
 if(!id||!secret||!stateSecret||!encKey||!url||!service)return html(res,503,"Konfigurimi mungon","Google Drive nuk është konfiguruar plotësisht në server.");
 try{
  const state=String(req.query.state||""),parts=state.split("."),raw=cookie(req),[payload,sig]=parts;
  if(!payload||!sig||!raw||decodeURIComponent(raw)!==state)return html(res,400,"Autorizim i pavlefshëm","Sesioni i autorizimit nuk përputhet. Kthehuni në EVO dhe provoni përsëri.");
  const expected=crypto.createHmac("sha256",stateSecret).update(payload).digest(),actual=Buffer.from(sig,"base64url");
  if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return html(res,400,"Autorizim i pavlefshëm","Nënshkrimi i autorizimit nuk është i vlefshëm.");
  const data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
  if(!data.uid||data.exp<Date.now())return html(res,400,"Autorizimi skadoi","Niseni lidhjen përsëri nga EVO.");
  if(req.query.error)return html(res,400,"Autorizimi u anulua","Google nuk e autorizoi lidhjen.");
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile,error:profileError}=await db.from("profiles").select("role,is_active").eq("id",data.uid).maybeSingle();
  if(profileError||!profile||profile.role!=="admin"||profile.is_active===false)return html(res,403,"Qasja u refuzua","Llogaria e drejtorit nuk është më aktive ose nuk ka leje për Google Drive.");
  const code=String(req.query.code||"");if(!code)return html(res,400,"Kodi mungon","Google nuk ktheu kod autorizimi.");
  const tokenRes=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:id,client_secret:secret,redirect_uri:"https://evonetwork.vercel.app/api/google-drive/callback",grant_type:"authorization_code"})});
  const tokens=await tokenRes.json();if(!tokenRes.ok||!tokens.refresh_token)throw new Error(tokens.error_description||tokens.error||"Google nuk ktheu refresh token.");
  const infoRes=await fetch("https://www.googleapis.com/oauth2/v2/userinfo",{headers:{Authorization:"Bearer "+tokens.access_token}}),info=await infoRes.json();
  const key=Buffer.from(encKey,"base64");if(key.length!==32)throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY duhet të jetë 32 byte në Base64.");
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key,iv);let encrypted=cipher.update(tokens.refresh_token,"utf8","base64");encrypted+=cipher.final("base64");
  const {error}=await db.from("evo_google_drive_connections").upsert({connected_by:data.uid,google_email:info.email||null,encrypted_refresh_token:encrypted,token_iv:iv.toString("base64"),token_tag:cipher.getAuthTag().toString("base64"),scopes:String(tokens.scope||"").split(" "),updated_at:new Date().toISOString()},{onConflict:"connected_by"});
  if(error)throw error;
  res.setHeader("Set-Cookie","evo_google_oauth=; HttpOnly; Secure; SameSite=Lax; Path=/api/google-drive; Max-Age=0");
  return html(res,200,"Google Drive u lidh me sukses","Llogaria "+String(info.email||"Google").replace(/[&<>"]/g,"")+" u lidh me EvoNetwork.");
 }catch(e){return html(res,500,"Lidhja nuk u përfundua",String(e.message||e).replace(/[&<>"]/g,"").slice(0,300));}
};
