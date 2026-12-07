const {createClient}=require("@supabase/supabase-js");
const clean=(value,max=2000)=>String(value??"").replace(/\u0000/g,"").trim().slice(0,max);
const numberValue=value=>{
  if(value===null||value===undefined||String(value).trim()==="")return null;
  let raw=String(value).trim().replace(/\s/g,"").replace(/[^0-9,.-]/g,"");
  if(raw.includes(",")&&raw.includes("."))raw=raw.replace(/\./g,"").replace(",",".");
  else if(raw.includes(","))raw=raw.replace(",",".");
  else if(/^\d{1,3}(\.\d{3})+$/.test(raw))raw=raw.replace(/\./g,"");
  const n=Number(raw);return Number.isFinite(n)?n:null;
};
const norm=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("sq-AL").replace(/\s+/g," ");
const unit=value=>{const x=norm(value).replace(/[^a-z0-9]+/g,"");return ({m:"meter",meter:"meter",metra:"meter",cop:"cope",cope:"cope",m2:"m2",m3:"m3",km:"km"})[x]||x};
const send=(res,status,body)=>res.status(status).json(body);

module.exports=async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"})}
  const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY;
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!url||!anon||!service)return send(res,503,{error:"Konfigurimi i EVO-s nuk është i plotë."});
  try{
    const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
    if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
    const auth=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:authData,error:authError}=await auth.auth.getUser(token);
    if(authError||!authData.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
    const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:profile,error:profileError}=await admin.from("profiles").select("id,role,is_active").eq("id",authData.user.id).maybeSingle();
    if(profileError||!profile||profile.role!=="admin"||profile.is_active===false)return send(res,403,{error:"Importi historik lejohet vetëm për administratorin aktiv."});
    const body=req.body||{},action=String(body.action||"");
    const projectId=clean(body.project_id,80);
    if(!projectId)return send(res,400,{error:"Zgjidh projektin."});
    const {data:project,error:projectError}=await admin.from("projects").select("id,name,contract_id,status").eq("id",projectId).maybeSingle();
    if(projectError||!project)return send(res,404,{error:"Projekti nuk u gjet."});
    if(["completed","archived"].includes(String(project.status||"")))return send(res,409,{error:"Projekti është finalizuar. Importet historike janë të bllokuara pas kolaudimit final."});
    if(!project.contract_id)return send(res,409,{error:"Projekti nuk ka kontratë të lidhur. Importi historik nuk mund të vazhdojë."});

    if(action==="list_drafts"){
      const {data:imports,error:importsError}=await admin.from("evo_historical_work_imports").select("id,title,source_filename,source_reference,notes,created_at,contract_id").eq("project_id",projectId).eq("import_status","draft").order("created_at",{ascending:false});
      if(importsError)throw importsError;
      const ids=(imports||[]).map(row=>row.id);
      const {data:lines,error:linesError}=ids.length
        ?await admin.from("evo_historical_work_import_lines").select("id,import_id,line_no,client_location,work_code,description,quantity,unit,worker_name,note,estimated_quantity,section_title").in("import_id",ids).order("line_no")
        :{data:[],error:null};
      if(linesError)throw linesError;
      return send(res,200,{ok:true,imports:imports||[],lines:lines||[]});
    }

    if(action==="create_draft"){
      const filename=clean(body.source_filename,240),title=clean(body.title,240),rows=Array.isArray(body.rows)?body.rows:[];
      if(!filename||!title||!rows.length||rows.length>300)return send(res,400,{error:"Dokumenti duhet të ketë titull, emër skedari dhe 1–300 rreshta."});
      const {data:duplicate,error:duplicateError}=await admin.from("evo_historical_work_imports").select("id,import_status").eq("project_id",projectId).eq("source_filename",filename).in("import_status",["draft","posted"]).limit(1).maybeSingle();
      if(duplicateError)throw duplicateError;
      if(duplicate)return send(res,409,{error:"Ky skedar është importuar më parë për këtë projekt. Kontrollo draftin ekzistues.",import_id:duplicate.id,status:duplicate.import_status});
      const normalized=[];
      for(let index=0;index<rows.length;index++){
        const row=rows[index]||{},quantity=numberValue(row.quantity),estimated=numberValue(row.estimated_quantity);
        const description=clean(row.description,1000),location=clean(row.client_location||body.default_location,500),u=clean(row.unit,40);
        if(!description||!location||quantity===null||quantity<0||!u)return send(res,422,{error:"Rreshti "+(index+1)+" ka përshkrim, lokacion, sasi ose njësi të paplotësuar. Korrigjoje para krijimit të draftit."});
        normalized.push({
          source_line_key:"ai-row-"+(index+1),
          line_no:index+1,
          client_location:location,
          work_code:clean(row.work_code,100),
          description,
          quantity,
          unit:u,
          contract_item_id:null,
          item_code:null,
          unit_price:null,
          is_billable:false,
          worker_name:clean(row.worker_name,200)||null,
          note:clean(row.note,2000)||"Import AI – kërkon lidhje me kontratën/materialin para publikimit.",
          estimated_quantity:estimated,
          section_title:clean(row.section_title,300)||null
        });
      }
      const {data:header,error:headerError}=await admin.from("evo_historical_work_imports").insert({
        project_id:projectId,
        contract_id:project.contract_id,
        title,
        source_filename:filename,
        source_reference:clean(body.source_reference,500)||filename,
        import_status:"draft",
        notes:"Draft i krijuar nga EVO AI. Asnjë rresht nuk ndikon në kolaudim derisa të lidhet me kontratën ose katalogun e materialeve dhe të postohet."
      }).select("id,title,source_filename,import_status").single();
      if(headerError)throw headerError;
      const {error:lineError}=await admin.from("evo_historical_work_import_lines").insert(normalized.map(row=>({...row,import_id:header.id})));
      if(lineError){
        await admin.from("evo_historical_work_imports").delete().eq("id",header.id);
        throw lineError;
      }
      return send(res,201,{ok:true,import:header,rows:normalized.length});
    }

    if(action==="post"){
      const importId=clean(body.import_id,80),mappings=Array.isArray(body.mappings)?body.mappings:[];
      if(!importId)return send(res,400,{error:"Importi historik nuk është zgjedhur."});
      const {data:header,error:headerError}=await admin.from("evo_historical_work_imports").select("id,project_id,contract_id,import_status").eq("id",importId).eq("project_id",projectId).maybeSingle();
      if(headerError||!header)return send(res,404,{error:"Drafti historik nuk u gjet."});
      if(header.import_status!=="draft")return send(res,409,{error:"Vetëm draftet mund të postohen."});
      if(header.contract_id!==project.contract_id)return send(res,409,{error:"Kontrata e projektit ka ndryshuar. Rishiko lidhjet para postimit."});
      const {data:lines,error:linesError}=await admin.from("evo_historical_work_import_lines").select("id,work_code,description,quantity,unit").eq("import_id",importId).order("line_no");
      if(linesError)throw linesError;
      if(!lines?.length||lines.length!==mappings.length)return send(res,422,{error:"Çdo rresht duhet të ketë një vendim lidhjeje."});
      const lineIds=new Set(lines.map(row=>row.id)),mappingById=new Map();
      for(const mapping of mappings){const id=clean(mapping.line_id,80);if(!lineIds.has(id)||mappingById.has(id))return send(res,422,{error:"Lidhja e rreshtave nuk është e vlefshme."});mappingById.set(id,mapping);}
      const {data:contractItems,error:contractError}=await admin.from("evo_contract_items").select("id,item_code,description,unit,unit_price").eq("contract_id",project.contract_id);
      if(contractError)throw contractError;
      const {data:materials,error:materialsError}=await admin.from("lot4_ferizaj_catalog").select("code,name,unit,category").eq("category","Materiali");
      if(materialsError)throw materialsError;
      const contractById=new Map((contractItems||[]).map(row=>[row.id,row]));
      const materialByCode=new Map((materials||[]).map(row=>[String(row.code||"").trim()+"|"+unit(row.unit),row]));
      const updates=[];
      for(const line of lines){
        const mapping=mappingById.get(line.id),mode=String(mapping?.mode||"");
        if(mode==="billable"){
          const item=contractById.get(clean(mapping.contract_item_id,80));
          if(!item)return send(res,422,{error:"Rreshti "+line.line_no+": zgjidh një pozicion nga kontrata e projektit."});
          if(unit(item.unit)!==unit(line.unit))return send(res,422,{error:"Rreshti "+line.line_no+": njësia nuk përputhet me kontratën ("+item.unit+" / "+line.unit+")."});
          const price=Number(item.unit_price);
          if(item.unit_price===null||item.unit_price===undefined||!String(item.item_code||"").trim()||!Number.isFinite(price)||price<0)return send(res,422,{error:"Rreshti "+line.line_no+": pozicioni i kontratës nuk ka kod dhe çmim të vlefshëm."});
          updates.push({id:line.id,contract_item_id:item.id,item_code:item.item_code,unit_price:price,is_billable:true});
        }else if(mode==="material"){
          const code=clean(mapping.material_code||line.work_code,100),material=materialByCode.get(code+"|"+unit(line.unit));
          if(!material)return send(res,422,{error:"Rreshti "+line.line_no+": kodi nuk gjendet në katalogun zyrtar të materialeve."});
          updates.push({id:line.id,contract_item_id:null,item_code:code,unit_price:null,is_billable:false});
        }else return send(res,422,{error:"Rreshti "+line.line_no+": zgjidh pozicion kontraktual ose material jo të faturueshëm."});
      }
      for(const update of updates){
        const {error}=await admin.from("evo_historical_work_import_lines").update({
          contract_item_id:update.contract_item_id,item_code:update.item_code,unit_price:update.unit_price,is_billable:update.is_billable
        }).eq("id",update.id).eq("import_id",importId);
        if(error)throw error;
      }
      const {data:posted,error:postError}=await admin.from("evo_historical_work_imports").update({import_status:"posted"}).eq("id",importId).eq("import_status","draft").select("id,import_status").single();
      if(postError)throw postError;
      return send(res,200,{ok:true,import:posted,rows:updates.length});
    }

    return send(res,400,{error:"Veprimi i importit historik nuk është i vlefshëm."});
  }catch(error){
    console.error("[EVO historical import]",error?.message||"unknown_error");
    return send(res,500,{error:"Gabim gjatë importit historik. Të dhënat nuk u postuan."});
  }
};
