const crypto=require("crypto");
const {createClient}=require("@supabase/supabase-js");
const reply=(res,status,data)=>res.status(status).json(data);
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"){res.setHeader("Allow","GET");return reply(res,405,{error:"Method not allowed"});}
 const {VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,GOOGLE_CLIENT_ID:id,GOOGLE_CLIENT_SECRET:secret,GOOGLE_TOKEN_ENCRYPTION_KEY:encKey}=process.env;
 if(!url||!anon||!service||!id||!secret||!encKey)return reply(res,503,{error:"Google Drive nuk është konfiguruar plotësisht në server."});
 try{
  const bearer=String(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");
  if(!bearer)return reply(res,401,{error:"Duhet të kyçeni si drejtor."});
  const auth=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+bearer}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await auth.auth.getUser(bearer);
  if(authError||!user)return reply(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile,error:profileError}=await db.from("profiles").select("role,is_active").eq("id",user.id).maybeSingle();
  if(profileError||!profile||profile.role!=="admin"||profile.is_active===false)return reply(res,403,{error:"Vetëm drejtori mund të lexojë projektet Google Earth."});
  const {data:connection,error}=await db.from("evo_google_drive_connections").select("google_email,encrypted_refresh_token,token_iv,token_tag").eq("connected_by",user.id).maybeSingle();
  if(error)throw error;
  if(!connection)return reply(res,409,{connected:false,error:"Lidhni fillimisht llogarinë Google Drive."});
  const key=Buffer.from(encKey,"base64");
  if(key.length!==32)throw new Error("Çelësi i enkriptimit Google nuk është i vlefshëm.");
  const decipher=crypto.createDecipheriv("aes-256-gcm",key,Buffer.from(connection.token_iv,"base64"));
  decipher.setAuthTag(Buffer.from(connection.token_tag,"base64"));
  const refreshToken=decipher.update(connection.encrypted_refresh_token,"base64","utf8")+decipher.final("utf8");
  const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:id,client_secret:secret,refresh_token:refreshToken,grant_type:"refresh_token"})});
  const token=await tokenResponse.json();
  if(!tokenResponse.ok||!token.access_token)return reply(res,502,{error:"Google nuk lejoi rifreskimin e autorizimit. Rilidhni llogarinë Google.",reauthorize:true});
  const q="trashed = false and (name contains '.kml' or name contains '.kmz' or mimeType = 'application/vnd.google-earth.kml+xml')";
  const urlObj=new URL("https://www.googleapis.com/drive/v3/files");
  urlObj.searchParams.set("q",q);
  urlObj.searchParams.set("pageSize","100");
  urlObj.searchParams.set("orderBy","modifiedTime desc");
  urlObj.searchParams.set("fields","nextPageToken,files(id,name,mimeType,modifiedTime,size,webViewLink,parents,md5Checksum)");
  if(req.query.pageToken)urlObj.searchParams.set("pageToken",String(req.query.pageToken).slice(0,2048));
  const listResponse=await fetch(urlObj,{headers:{Authorization:"Bearer "+token.access_token}});
  const listing=await listResponse.json();
  if(!listResponse.ok)throw new Error(listing.error?.message||"Leximi i Google Drive dështoi.");
  return reply(res,200,{connected:true,google_email:connection.google_email||null,files:(listing.files||[]).map(f=>({id:f.id,name:f.name,mimeType:f.mimeType,modifiedTime:f.modifiedTime||null,size:f.size||null,webViewLink:f.webViewLink||null,parents:f.parents||[],md5Checksum:f.md5Checksum||null})),nextPageToken:listing.nextPageToken||null,readOnly:true,imported:false});
 }catch(e){return reply(res,500,{error:String(e.message||e).slice(0,300)});}
};
