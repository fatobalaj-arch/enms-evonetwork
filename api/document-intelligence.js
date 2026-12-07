const {createClient}=require("@supabase/supabase-js");
const documentIntel=require("../assets/evo-document-intelligence.js");

const send=(res,status,body)=>res.status(status).json(body);
const mimeByExtension={
  jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",
  pdf:"application/pdf",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls:"application/vnd.ms-excel",
  csv:"text/csv",tsv:"text/tab-separated-values",
  docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc:"application/msword"
};
const schema={
  type:"object",
  additionalProperties:false,
  properties:{
    document_type:{type:"string",enum:documentIntel.modules},
    title:{type:"string"},
    document_date:{type:"string"},
    warnings:{type:"array",items:{type:"string"}},
    rows:{
      type:"array",maxItems:300,
      items:{
        type:"object",additionalProperties:false,
        properties:{
          row_number:{type:"integer"},
          source_text:{type:"string"},
          customer_name:{type:"string"},
          address:{type:"string"},
          phone:{type:"string"},
          area:{type:"string"},
          lc:{type:"string"},
          username:{type:"string"},
          ott_username:{type:"string"},
          ott_code:{type:"string"},
          modem_code:{type:"string"},
          external_order_no:{type:"string"},
          service_type:{type:"string"},
          description:{type:"string"},
          position_code:{type:"string"},
          quantity:{type:"string"},
          unit:{type:"string"},
          unit_price:{type:"string"},
          project_name:{type:"string"},
          worker_name:{type:"string"},
          report_date:{type:"string"},
          note:{type:"string"},
          confidence:{type:"number"},
          issues:{type:"array",items:{type:"string"}}
        },
        required:["row_number","source_text","customer_name","address","phone","area","lc","username","ott_username","ott_code","modem_code","external_order_no","service_type","description","position_code","quantity","unit","unit_price","project_name","worker_name","report_date","note","confidence","issues"]
      }
    }
  },
  required:["document_type","title","document_date","warnings","rows"]
};

module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"})}
  const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY;
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  const openaiKey=process.env.OPENAI_API_KEY;
  if(!url||!anon||!service)return send(res,503,{error:"Konfigurimi i EVO-s nuk është i plotë."});
  try{
    const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
    if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
    const auth=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:authData,error:authError}=await auth.auth.getUser(token);
    if(authError||!authData.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
    const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:profile,error:profileError}=await admin.from("profiles").select("id,role,is_active").eq("id",authData.user.id).maybeSingle();
    if(profileError||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return send(res,403,{error:"Llogaria nuk ka leje për përpunimin e dokumenteve."});
    if(!openaiKey)return send(res,503,{error:"Shërbimi AI nuk është konfiguruar në këtë mjedis. EVO do të përdorë lexuesin rezervë."});
    const body=req.body||{},filename=String(body.filename||"document").replace(/[^\w.\- ()]/g,"_").slice(0,160);
    const extension=filename.toLowerCase().split(".").pop();
    const mime=mimeByExtension[extension];
    const base64=String(body.content_base64||"").replace(/\s/g,"");
    const target=String(body.target_module||"auto");
    if(profile.role==="worker"&&target==="interventions"){
      const taskId=String(body.task_id||"").trim();
      const {data:task,error:taskError}=await admin.from("evo_priority_tasks").select("id,claimed_by,is_active,closed_at").eq("id",taskId).maybeSingle();
      if(taskError||!task||task.claimed_by!==authData.user.id||task.is_active!==true||task.closed_at)return send(res,403,{error:"Dokumenti i intervenimit mund të lexohet vetëm për një detyrë aktive që e ke marrë përsipër."});
    }else if(profile.role!=="admin"&&!(profile.role==="worker"&&target==="work_reports"))return send(res,403,{error:"Punëtorët mund të përdorin përpunimin AI vetëm për raportet e tyre të punës dhe intervenimet që kanë marrë përsipër."});
    if(!mime||!base64||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return send(res,400,{error:"Formati ose përmbajtja e dokumentit nuk është e vlefshme."});
    if(!["auto",...documentIntel.modules].includes(target))return send(res,400,{error:"Moduli i synuar nuk është i vlefshëm."});
    const approxBytes=Math.floor(base64.length*3/4);
    if(approxBytes>3*1024*1024)return send(res,413,{error:"Për përpunim AI, dokumenti duhet të jetë deri në 3 MB. Skedarët më të mëdhenj përdorin lexuesin rezervë."});
    const prompt=[
      "Je motori i dokumenteve i EVO, sistem operativ i një kompanie telekomi dhe ndërtimi në Kosovë.",
      "Lexo dokumentin origjinal dhe nxirr të gjitha rreshtat e të dhënave, jo vetëm shembujt.",
      "Moduli i kërkuar: "+target+". Nëse është auto, identifiko vetë llojin e dokumentit.",
      "Për listat e instalimeve, kolonat mund të jenë emri i klientit, adresa, telefoni, zona, LC/User ID, kodi OTT, username dhe shënimi.",
      "Për raporte pune nxirr projektin, datën, punëtorin, përshkrimin, sasinë dhe njësinë.",
      "Për GPON nxirr vendndodhjen, nënprojektin, kategorinë, materialin/pozicionin, sasinë dhe njësinë.",
      "Për kontrata nxirr kodin zyrtar, përshkrimin, njësinë, sasinë dhe çmimin e shkruar.",
      "Mos shpik asnjë emër, numër, çmim, datë, sasi ose kod. Nëse fusha nuk lexohet, lëre bosh dhe shënoje te issues.",
      "Korrigjo vetëm gabime të qarta OCR si 0/O ose 1/I kur konteksti e vërteton; ruaje tekstin e rreshtit origjinal te source_text.",
      "Mos e ndrysho kuptimin e shënimeve, mos i bashko klientët dhe mos i fshi rreshtat që duken të dyshimtë.",
      "Për çdo rresht vendos confidence 0 deri 1 dhe issues për çdo paqartësi.",
      "Për dokumentet me seksione/datë të ndara, ruaj datën e seksionit te report_date ose document_date kur mund të lexohet.",
      "Nxjerr maksimum 300 rreshta. Mos bëj asnjë ndryshim në databazë; kthe vetëm të dhëna të strukturuara për kontroll."
    ].join("\n");
    const dataUri="data:"+mime+";base64,"+base64;
    const isImage=mime.startsWith("image/");
    const content=[{type:"input_text",text:prompt}];
    if(isImage)content.push({type:"input_image",image_url:dataUri,detail:"high"});
    else content.push({type:"input_file",filename,file_data:dataUri,...(mime==="application/pdf"?{detail:"high"}:{})});
    const response=await fetch("https://api.openai.com/v1/responses",{
      method:"POST",
      headers:{"Authorization":"Bearer "+openaiKey,"Content-Type":"application/json"},
      body:JSON.stringify({
        model:"gpt-4.1-mini",
        store:false,
        input:[{role:"user",content}],
        text:{format:{type:"json_schema",name:"evo_document_extract",strict:true,schema}},
        max_output_tokens:12000
      })
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok){
      console.error("[EVO document AI]",response.status,result?.error?.code||result?.error?.type||"provider_error");
      return send(res,502,{error:"EVO AI nuk arriti ta përpunojë dokumentin. Provo përsëri ose përdor Excel-in origjinal."});
    }
    const output=(result.output||[]).flatMap(item=>item.content||[]).filter(item=>item.type==="output_text").map(item=>item.text).join("\n").trim();
    if(!output)return send(res,502,{error:"EVO AI nuk ktheu të dhëna të lexueshme."});
    let parsed;
    try{parsed=JSON.parse(output)}catch(_){return send(res,502,{error:"Përgjigjja e përpunimit nuk ishte në format të vlefshëm."})}
    let document;
    try{document=documentIntel.normalizeDocumentResult(parsed,target)}catch(error){return send(res,422,{error:error.message||"Dokumenti kërkon kontroll manual."})}
    if(!document.rows.length)return send(res,422,{error:"Nuk u identifikuan rreshta të sigurt në dokument.",document});
    const payload={ok:true,document};
    if(document.document_type==="installations")payload.orders=documentIntel.toInstallationOrders(document);
    return send(res,200,payload);
  }catch(error){
    console.error("[EVO document intelligence]",error?.message||"unknown_error");
    return send(res,500,{error:"Gabim gjatë përpunimit të dokumentit. Të dhënat nuk u ndryshuan."});
  }
};
