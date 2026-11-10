const {createClient}=require("@supabase/supabase-js");
const send=(res,status,body)=>res.status(status).json(body);
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"});}
 try{
  const key=process.env.OPENAI_API_KEY;
  if(!key)return send(res,503,{error:"Njohja inteligjente e fotografisë nuk është konfiguruar: mungon OPENAI_API_KEY në Vercel."});
  const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY;
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!url||!anon||!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:{user},error:authError}=await authClient.auth.getUser(token);
  if(authError||!user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:profile,error}=await db.from("profiles").select("role,is_active").eq("id",user.id).maybeSingle();
  if(error||!profile||profile.role!=="admin"||profile.is_active===false)return send(res,403,{error:"Vetëm drejtori mund të lexojë listat e instalimeve."});
  const image=req.body?.image;
  if(typeof image!=="string"||!/^data:image\/(jpeg|png|webp);base64,/.test(image)||image.length>5_500_000)return send(res,400,{error:"Fotografia nuk është e vlefshme ose është shumë e madhe."});
  const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({
   model:"gpt-4.1-mini",
   input:[{role:"user",content:[
    {type:"input_text",text:"Lexo fotografinë e formularit të instalimit. Kthe vetëm JSON me çelësin customers që është listë objektesh me fushat customer_name, area, address, phone, service_type, external_order_no, modem_code, ott_username, ott_code. Përdor etiketat e shkruara në formular për të lidhur vlerat me fushat. Mos shpik dhe mos hamendëso vlera; nëse nuk lexohet lëre bosh. Numrat e telefonit ruaji me prefiksin e dukshëm. Kodi i modemit dhe OTT janë fusha të ndryshme. Nëse fotografia është formular për një klient, kthe vetëm një objekt. Mos i ngatërro emrin e kompanisë, titujt apo shënimet me klientin."},
    {type:"input_image",image_url:image,detail:"high"}
   ]}],
   text:{format:{type:"json_object"}},max_output_tokens:1800
  })});
  const payload=await response.json();
  if(!response.ok){console.error("[EVO photo vision]",payload.error?.message||response.status);return send(res,502,{error:"Shërbimi i leximit të fotografisë nuk u përgjigj. Provo përsëri."});}
  const output=(payload.output||[]).flatMap(x=>x.content||[]).find(x=>x.type==="output_text")?.text||"";
  let parsed;try{parsed=JSON.parse(output)}catch(_){return send(res,502,{error:"Përgjigjja e leximit nuk ishte në format të vlefshëm."});}
  const customers=Array.isArray(parsed.customers)?parsed.customers:[];
  const clean=(v,n=300)=>String(v??"").trim().slice(0,n);
  const rows=customers.map(x=>({customer_name:clean(x.customer_name,200),area:clean(x.area,160),address:clean(x.address,300),phone:clean(x.phone,60),service_type:clean(x.service_type||"Internet + TV",80),external_order_no:clean(x.external_order_no,100),modem_code:clean(x.modem_code,100),ott_username:clean(x.ott_username,200),ott_code:clean(x.ott_code,100),_ocr_line:"Lexim inteligjent — kontrollo të gjitha fushat para ruajtjes."})).filter(x=>x.customer_name.length>=3);
  return send(res,200,{customers:rows});
 }catch(e){console.error("[EVO photo OCR]",e.message);return send(res,500,{error:"Leximi i fotografisë dështoi. Të dhënat nuk u ruajtën."});}
};