const { createClient } = require("@supabase/supabase-js");
const { requireEvoOwner } = require("../../lib/evo-owner-auth.cjs");
const { normalizeText, normalizeUnit } = require("../../lib/evo-intelligence.cjs");
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const xmlCell=(v,type)=>'<Cell><Data ss:Type="'+(type||"String")+'">'+esc(v)+'</Data></Cell>';
function canonicalGponItem(name,category,unit){
 const original=String(name||"").trim(),raw=(original+" "+String(category||"")).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
 const fiber=(raw.match(/\b(\d{1,3})\s*(?:fije|f|fib(?:er|re))\b/)||raw.match(/\b(?:xhunt|flet|flat|adss)\s*(\d{1,3})\b/)||[])[1];
 if(/spl[ae]is|spaj(?:sim|sime)|splice|splicing/.test(raw))return {position_name:"Splaisime",category:"Spajsime",unit:"fije"};
 if(/\bfundore\b/.test(raw))return {position_name:"FUNDORE",category:"Fundore",unit:"copë"};
 if(/\bkapse\s*flat\b/.test(raw))return {position_name:"KAPSE FLAT",category:"Kapse",unit:"copë"};
 if(/\badss\b/.test(raw)&&/ankor|mbajt/.test(raw))return {position_name:"PAJISJE ANKORUESE ADSS",category:"Pajisje ankoruese ADSS",unit:"copë"};
 if(/pajisje ankoruese per flet/.test(raw))return {position_name:"PAJISJE ANKORUESE PËR FLET",category:"Pajisje ankoruese për FLET",unit:"copë"};
 if(/\bfdb\b|\bf\s*\.?d\s*\.?b\b|\bftb\s*1x8\b|1x8.{0,30}sc\s*\/\s*upc|kuti\s+shperndares.{0,80}spliter\s+te\s+integruar|16\s*fije.*(?:kuti|shperndar|distribut)|(?:kuti|shperndar|distribut).*16\s*fije/.test(raw))return {position_name:"FDB",category:"FDB",unit:"copë"};
 if(/\bsplitter\b|\bspliter\b/.test(raw))return {position_name:"SPLITER",category:"SPLITER",unit:"copë"};
 if(/gjetja.*pastrimi.*puset|pastrimi.*puset/.test(raw))return {position_name:"PASTRIMI I PUSETEVE",category:"Punë infrastrukturore",unit:"copë"};
 if(/\badss\b/.test(raw)&&fiber==="18")return {position_name:"ADSS (kapaciteti për verifikim)",category:"Kabllo",unit:unit||"m"};
 if(/\bkabllo optike 12f\b/.test(raw))return {position_name:"Flet 12F",category:"Flet",unit:"m"};
 if(/\bflet\b|\bflat\b/.test(raw)&&fiber&&["2","4","8","12"].includes(fiber))return {position_name:"Flet "+fiber+"F",category:"Flet",unit:"m"};
 if(/\bflet\b|\bflat\b/.test(raw))return {position_name:"Flet (kapaciteti për verifikim)",category:"Flet",unit:unit||"m"};
 if(/\bkabllo optike 72f\b/.test(raw))return {position_name:"ADSS 72F",category:"Kabllo",unit:"m"};
 if(/\badss\b/.test(raw)&&fiber)return {position_name:"ADSS "+fiber+"F",category:"Kabllo",unit:unit||"m"};
 return {position_name:original,category:String(category||"").trim()||null,unit:String(unit||"").trim()};
}


function excelColumn(n){let out="";while(n>0){const r=(n-1)%26;out=String.fromCharCode(65+r)+out;n=Math.floor((n-1)/26);}return out;}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function makeXlsx(sheets){
 const entries=[];
 const escXml=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
 const xmlRows=rows=>rows.map((row,ri)=>'<row r="'+(ri+1)+'">'+row.map((v,ci)=>{
  const ref=excelColumn(ci+1)+(ri+1);
  if(typeof v==="number"&&Number.isFinite(v))return '<c r="'+ref+'" t="n"><v>'+v+'</v></c>';
  return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+escXml(v??"")+'</t></is></c>';
 }).join("")+'</row>').join("");
 const sheetDefs=sheets.map((sheet,i)=>({name:String(sheet.name||("Sheet "+(i+1))).slice(0,31),rows:sheet.rows||[]}));
 const contentOverrides=sheetDefs.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("");
 const sheetLinks=sheetDefs.map((s,i)=>'<sheet name="'+escXml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("");
 const rels=sheetDefs.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("");
 const files={
  "[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+contentOverrides+'</Types>',
  "_rels/.rels":'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheetLinks+'</sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels+'</Relationships>'
 };
 sheetDefs.forEach((s,i)=>{files["xl/worksheets/sheet"+(i+1)+".xml"]='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><sheetData>'+xmlRows(s.rows)+'</sheetData></worksheet>';});
 const locals=[],centrals=[];let offset=0;
 for(const [name,content] of Object.entries(files)){
  const nb=Buffer.from(name,"utf8"),data=Buffer.from(content,"utf8"),crc=crc32(data);
  const lh=Buffer.alloc(30);lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0,6);lh.writeUInt16LE(0,8);lh.writeUInt16LE(0,10);lh.writeUInt16LE(0,12);lh.writeUInt32LE(crc,14);lh.writeUInt32LE(data.length,18);lh.writeUInt32LE(data.length,22);lh.writeUInt16LE(nb.length,26);lh.writeUInt16LE(0,28);
  locals.push(lh,nb,data);
  const ch=Buffer.alloc(46);ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(0,8);ch.writeUInt16LE(0,10);ch.writeUInt16LE(0,12);ch.writeUInt16LE(0,14);ch.writeUInt32LE(crc,16);ch.writeUInt32LE(data.length,20);ch.writeUInt32LE(data.length,24);ch.writeUInt16LE(nb.length,28);ch.writeUInt16LE(0,30);ch.writeUInt16LE(0,32);ch.writeUInt16LE(0,34);ch.writeUInt16LE(0,36);ch.writeUInt32LE(0,38);ch.writeUInt32LE(offset,42);
  centrals.push(ch,nb);offset+=lh.length+nb.length+data.length;
 }
 const cd=Buffer.concat(centrals),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(0,4);end.writeUInt16LE(0,6);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);end.writeUInt16LE(0,20);
 return Buffer.concat([...locals,cd,end]);
}
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!key)return res.status(503).json({error:"Konfigurimi i Supabase në Vercel nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return res.status(401).json({error:"Duhet të kyçeni."});
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false}});
  const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:a,error:ae}=await authClient.auth.getUser(token);if(ae||!a.user)return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
  const {data:profile,error:pe}=await admin.from("profiles").select("id,role,is_active,full_name").eq("id",a.user.id).maybeSingle();
  if(pe||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return res.status(403).json({error:"Llogaria nuk ka leje."});
   if(profile.role==="admin"&&!requireEvoOwner(a.user.id,res))return;
  const isAdmin=profile.role==="admin",body=req.body||{},action=String(body.action||"");
  const requestedProjectId=isAdmin?String(body.project_id||req.query?.project_id||""):"";
  let project=null,prErr=null;
  if(UUID.test(requestedProjectId)){
   const result=await admin.from("projects").select("id,name,status,contract_id").eq("id",requestedProjectId).eq("status","active").maybeSingle();
   project=result.data;prErr=result.error;
  }else{
   const {data:linkedReports,error:linkedReportsError}=await admin.from("evo_gpon_reports").select("project_id").not("project_id","is",null).limit(1000);
   if(linkedReportsError)prErr=linkedReportsError;
   else{
    const linkedProjectIds=[...new Set((linkedReports||[]).map(x=>x.project_id).filter(Boolean))];
    if(linkedProjectIds.length===1){
     const result=await admin.from("projects").select("id,name,status,contract_id").eq("id",linkedProjectIds[0]).eq("status","active").maybeSingle();
     project=result.data;prErr=result.error;
    }else if(linkedProjectIds.length>1){
     return res.status(409).json({error:isAdmin?"Raportet GPON janë të lidhura me disa projekte. Zgjidh projektin administrativisht.":"Moduli GPON kërkon verifikim nga drejtori."});
    }else{
     const result=await admin.from("projects").select("id,name,status,contract_id").eq("name","Rahovica").eq("status","active").maybeSingle();
     project=result.data;prErr=result.error;
    }
   }
  }
  if(prErr||!project)return res.status(404).json({error:isAdmin?"Projekti aktiv i raporteve GPON nuk u gjet.":"Moduli GPON nuk është gati. Kontakto drejtorin."});
  if(action==="list"){
   if(!isAdmin){
    const {data:reports,error}=await admin.from("evo_gpon_reports").select("id,report_date,description,status,submitted_at").eq("project_id",project.id).eq("submitted_by",a.user.id).order("report_date",{ascending:false}).order("submitted_at",{ascending:false});
    if(error)return res.status(500).json({error:"Raportet nuk u lexuan. Kontakto drejtorin."});
    return res.status(200).json({ok:true,reports:reports||[],finalization:null,positions:[],subprojects:[]});
   }
   const [{data:reports,error},{data:finalization},{data:positions}] = await Promise.all([
    admin.from("evo_gpon_reports").select("*,evo_gpon_report_items(*)").eq("project_id",project.id).order("report_date",{ascending:false}).order("submitted_at",{ascending:false}),
    admin.from("evo_gpon_finalizations").select("id,finalized_at,report_count").eq("project_id",project.id).maybeSingle(),
    admin.from("project_positions").select("id,code,name,category,unit,planned_quantity,contract_item_id").eq("project_id",project.id).eq("is_active",true).order("sort_order")
   ]);
   if(error)return res.status(500).json({error:"Raportet nuk u lexuan."});
   const {data:subprojects,error:subprojectError}=await admin.from("evo_project_subprojects").select("id,project_id,name,location_aliases").eq("project_id",project.id).eq("is_active",true).order("name");
   if(subprojectError)return res.status(500).json({error:"Nënprojektet e projektit GPON nuk u lexuan."});
   return res.status(200).json({ok:true,reports:reports||[],finalization:finalization||null,positions:positions||[],subprojects:subprojects||[],project:{id:project.id,name:project.name}});
  }
  if(action==="submit"){
   if(project.status!=="active")return res.status(409).json({error:"Projekti GPON nuk është aktiv dhe nuk pranon raporte të reja."});
   const {data:finalized,error:finalizedErr}=await admin.from("evo_gpon_finalizations").select("id").eq("project_id",project.id).maybeSingle();
   if(finalizedErr)return res.status(500).json({error:"Statusi i kolaudimit nuk u verifikua."});
   if(finalized)return res.status(409).json({error:"Projekti është kolauduar përfundimisht dhe nuk pranon raporte të reja."});
   if(!isAdmin){
    const description=String(body.description||"").trim();
    if(description.length<5||description.length>3000)return res.status(400).json({error:"Shkruaj raportin e punës së realizuar."});
    const reportDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Belgrade",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const {data:report,error:reportError}=await admin.from("evo_gpon_reports").insert({
     project_id:project.id,project_subproject_id:null,report_date:reportDate,location:null,
     submitted_by:a.user.id,submitter_name:profile.full_name||a.user.email||"Punëtor",
     description,status:"submitted"
    }).select("id").single();
    if(reportError||!report)return res.status(500).json({error:"Raporti nuk u ruajt. Kontakto drejtorin."});
    const {error:eventError}=await admin.from("evo_gpon_report_events").insert({report_id:report.id,actor_id:a.user.id,action:"submitted",note:"Raporti u dorëzua."});
    if(eventError)console.error("[EVO GPON report event]",eventError.message);
    return res.status(201).json({ok:true,report_id:report.id});
   }
   if(!Array.isArray(body.items)||!body.items.length||body.items.length>100)return res.status(400).json({error:"Raporti administrativ duhet të ketë 1–100 pozicione."});
   const reportDate=String(body.report_date||"");
   const parsedDate=new Date(reportDate+"T00:00:00Z");
   if(!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)||!Number.isFinite(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==reportDate)return res.status(400).json({error:"Data nuk është valide."});
   if(!isAdmin&&profile.role!=="worker")return res.status(403).json({error:"Nuk keni leje."});
   const positionIds=[...new Set(body.items.map(x=>String(x.position_id||"")).filter(id=>UUID.test(id)))];
   let catalogById=new Map();
   if(positionIds.length){
    const {data:catalog,error:catalogError}=await admin.from("project_positions").select("id,code,name,category,unit").eq("project_id",project.id).eq("is_active",true).in("id",positionIds);
    if(catalogError)return res.status(500).json({error:"Katalogu GPON nuk u lexua."});
    catalogById=new Map((catalog||[]).map(row=>[row.id,row]));
    if(catalogById.size!==positionIds.length)return res.status(400).json({error:"Një pozicion i zgjedhur nuk është aktiv në katalogun e këtij projekti."});
   }
   const clean=[];
   for(const x of body.items){
    const rawPositionId=String(x.position_id||"").trim();
    if(rawPositionId&&!UUID.test(rawPositionId))return res.status(400).json({error:"Identifikuesi i pozicionit nuk është i vlefshëm."});
    const name=String(x.position_name||"").trim(),positionId=rawPositionId||null,selected=positionId?catalogById.get(positionId):null;
    let unit=String(x.unit||"").trim();
    if(!unit&&selected)unit=String(selected.unit||"").trim();
    const qty=Number(x.quantity);
    if(!name||name.length>180||!unit||unit.length>30||!Number.isFinite(qty)||qty<=0||qty>100000000)return res.status(400).json({error:"Kontrollo emrin, njësinë dhe sasinë e çdo pozicioni."});
    if(selected&&normalizeUnit(x.unit||selected.unit)!==normalizeUnit(selected.unit))return res.status(400).json({error:"Njësia nuk përputhet me katalogun e pozicionit të zgjedhur."});
    const canonical=canonicalGponItem(name,x.category,unit);
    if(/^kuti(?:\\b|\\s*[–-])/.test(canonical.position_name.toLocaleLowerCase("sq-AL"))||/objekti 9 vizioni/i.test(name))return res.status(400).json({error:"Pozicioni KUTI regjistrohet vetëm në projektet e objekteve banesore, jo në GPON Rahovica."});
    clean.push({position_id:positionId,position_code:String(x.position_code||selected?.code||"").slice(0,50)||null,position_name:canonical.position_name,category:canonical.category||selected?.category||null,unit:canonical.unit||unit,quantity:qty,note:String(x.note||"").slice(0,1000)||null});
   }
   const itemKeys=new Set();
   for(const item of clean){
    const key=item.position_id?"id:"+item.position_id:"name:"+normalizeText(item.position_name)+"|"+normalizeUnit(item.unit);
    if(itemKeys.has(key))return res.status(400).json({error:"I njëjti pozicion është përsëritur në raportin GPON. Bashko sasitë në një rresht."});
    itemKeys.add(key);
   }
   let projectSubprojectId=String(body.project_subproject_id||"");
   const {data:subprojects,error:subprojectError}=await admin.from("evo_project_subprojects").select("id,name,location_aliases").eq("project_id",project.id).eq("is_active",true);
   if(subprojectError)return res.status(500).json({error:"Nënprojektet e Rahovicës nuk u lexuan."});
   if(projectSubprojectId){
    if(!UUID.test(projectSubprojectId)||!(subprojects||[]).some(x=>x.id===projectSubprojectId))return res.status(400).json({error:"Nënprojekti nuk i përket projektit Rahovica."});
   }else if((subprojects||[]).length){
    const source=[body.location,body.description].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
    const matches=(subprojects||[]).filter(sub=>[sub.name,...(sub.location_aliases||[])].some(alias=>{
     const key=String(alias||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
     return key.length>=3&&source.includes(key);
    }));
    const unique=[...new Map(matches.map(x=>[x.id,x])).values()];
    if(unique.length===1)projectSubprojectId=unique[0].id;
    else return res.status(400).json({error:unique.length>1?"Raporti përmend disa lokacione. Zgjidhe nënprojektin e saktë.":"Zgjidhe nënprojektin/lokacionin e raportit GPON."});
   }
   const {data:r,error:re}=await admin.from("evo_gpon_reports").insert({project_id:project.id,project_subproject_id:projectSubprojectId||null,report_date:body.report_date,location:String(body.location||"").slice(0,200)||null,submitted_by:a.user.id,submitter_name:profile.full_name||a.user.email||"Punëtor",description:String(body.description||"").slice(0,3000)||null,status:"submitted"}).select("*").single();
   if(re)return res.status(500).json({error:"Raporti nuk u regjistrua: "+re.message});
   const {error:ie}=await admin.from("evo_gpon_report_items").insert(clean.map(x=>({...x,report_id:r.id})));
   if(ie){await admin.from("evo_gpon_reports").delete().eq("id",r.id);return res.status(500).json({error:"Pozicionet nuk u ruajtën: "+ie.message});}
   await admin.from("evo_gpon_report_events").insert({report_id:r.id,actor_id:a.user.id,action:"submitted",note:"Raporti u dorëzua."});
   return res.status(201).json({ok:true,report_id:r.id});
  }
  if(action==="assign_location"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të caktojë lokacionin."});
   const reportId=String(body.report_id||""),location=String(body.location||"").trim().slice(0,200),projectSubprojectId=String(body.project_subproject_id||"");
   if(!UUID.test(reportId))return res.status(400).json({error:"Raporti nuk është valid."});
   if(!location&&!projectSubprojectId)return res.status(400).json({error:"Cakto lokacionin ose nënprojektin."});
   const {data:finalized,error:finalErr}=await admin.from("evo_gpon_finalizations").select("id").eq("project_id",project.id).maybeSingle();
   if(finalErr)return res.status(500).json({error:"Statusi i kolaudimit nuk u verifikua."});
   if(finalized)return res.status(409).json({error:"Pas kolaudimit final lokacioni nuk mund të ndryshohet."});
   const {data:report,error:reportErr}=await admin.from("evo_gpon_reports").select("id,project_id,status,location,project_subproject_id").eq("id",reportId).eq("project_id",project.id).maybeSingle();
   if(reportErr||!report)return res.status(404).json({error:"Raporti nuk u gjet."});
   if(!["submitted","returned"].includes(report.status))return res.status(409).json({error:"Lokacioni nuk mund të ndryshohet pas aprovimit."});
   const {data:subprojects,error:subprojectError}=await admin.from("evo_project_subprojects").select("id").eq("project_id",project.id).eq("is_active",true);
   if(subprojectError)return res.status(500).json({error:"Lokacionet nuk u lexuan."});
   if((subprojects||[]).length&&!projectSubprojectId)return res.status(400).json({error:"Cakto nënprojektin/lokacionin për këtë raport."});
   if(projectSubprojectId&&(!UUID.test(projectSubprojectId)||!(subprojects||[]).some(x=>x.id===projectSubprojectId)))return res.status(400).json({error:"Nënprojekti nuk i përket projektit GPON."});
   const before={location:report.location,project_subproject_id:report.project_subproject_id};
   const after={location:location||null,project_subproject_id:projectSubprojectId||null,updated_at:new Date().toISOString()};
   const {error:updateError}=await admin.from("evo_gpon_reports").update(after).eq("id",report.id);
   if(updateError)return res.status(500).json({error:"Lokacioni nuk u ruajt."});
   const {error:eventError}=await admin.from("evo_gpon_report_events").insert({report_id:report.id,actor_id:a.user.id,action:"location_assigned",note:"Administratori caktoi lokacionin dhe nënprojektin.",payload:{before,after}});
   if(eventError)console.error("[EVO GPON location audit]",eventError.message);
   return res.status(200).json({ok:true,report_id:report.id,location:after.location,project_subproject_id:after.project_subproject_id});
  }
  if(action==="add_item"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të shtojë pozicione."});
   const reportId=String(body.report_id||""),positionId=String(body.position_id||""),customName=String(body.position_name||"").trim();
   const quantity=Number(body.quantity);
   if(!UUID.test(reportId)||!Number.isFinite(quantity)||quantity<=0||quantity>100000000)return res.status(400).json({error:"Kontrollo raportin dhe sasinë."});
   const {data:finalized,error:finalErr}=await admin.from("evo_gpon_finalizations").select("id").eq("project_id",project.id).maybeSingle();
   if(finalErr)return res.status(500).json({error:"Statusi i kolaudimit nuk u verifikua."});
   if(finalized)return res.status(409).json({error:"Pas kolaudimit final nuk mund të shtohen pozicione."});
   const {data:report,error:reportErr}=await admin.from("evo_gpon_reports").select("id,project_id,status").eq("id",reportId).eq("project_id",project.id).maybeSingle();
   if(reportErr||!report)return res.status(404).json({error:"Raporti nuk u gjet."});
   if(!["submitted","returned"].includes(report.status))return res.status(409).json({error:"Pozicione të reja mund të shtohen vetëm para aprovimit."});
   let position=null,positionName="",positionCode=null,category="",unit="",contractItemId=null,unitPrice=null;
   if(positionId){
    if(!UUID.test(positionId))return res.status(400).json({error:"Pozicioni i zgjedhur nuk është valid."});
    const {data:catalogPosition,error:catalogError}=await admin.from("project_positions").select("id,code,name,category,unit,contract_item_id").eq("id",positionId).eq("project_id",project.id).eq("is_active",true).maybeSingle();
    if(catalogError||!catalogPosition)return res.status(404).json({error:"Pozicioni nuk gjendet në katalogun aktiv të projektit."});
    position=catalogPosition;positionName=position.name;positionCode=position.code;category=position.category||"";unit=position.unit||"";
    if(position.contract_item_id&&project.contract_id){
     const {data:contractItem,error:contractItemError}=await admin.from("evo_contract_items").select("id,unit_price").eq("id",position.contract_item_id).eq("contract_id",project.contract_id).maybeSingle();
     if(contractItemError)return res.status(500).json({error:"Çmimi i kontratës nuk u lexua."});
     if(contractItem){contractItemId=contractItem.id;unitPrice=Number(contractItem.unit_price);}
    }
   }else{
    const canonical=canonicalGponItem(customName,String(body.category||""),String(body.unit||""));
    positionName=canonical.position_name;category=canonical.category||"";unit=canonical.unit||"";
    if(!positionName||!unit)return res.status(400).json({error:"Zgjidh pozicionin ose plotëso emërtimin dhe njësinë."});
   }
   if(!positionName||positionName.length>180||!unit||unit.length>30)return res.status(400).json({error:"Emërtimi ose njësia nuk është valide."});
   const {data:existingItems,error:existingError}=await admin.from("evo_gpon_report_items").select("id,position_id,position_name,unit").eq("report_id",report.id);
   if(existingError)return res.status(500).json({error:"Pozicionet ekzistuese nuk u lexuan."});
   const duplicate=(existingItems||[]).some(x=>(positionId&&x.position_id===positionId)||(normalizeText(x.position_name)===normalizeText(positionName)&&normalizeUnit(x.unit)===normalizeUnit(unit)));
   if(duplicate)return res.status(409).json({error:"Ky pozicion ekziston në raport. Ndrysho rreshtin ekzistues në vend të dublimit."});
   const itemPayload={report_id:report.id,position_id:position?.id||null,position_code:positionCode,position_name:positionName,category:category||null,unit,quantity,unit_price:unitPrice,contract_item_id:contractItemId,approved_quantity:null,approved_unit_price:null,offered_quantity:null,note:String(body.note||"").trim().slice(0,1000)||null};
   const {data:item,error:itemError}=await admin.from("evo_gpon_report_items").insert(itemPayload).select("*").single();
   if(itemError||!item)return res.status(500).json({error:"Pozicioni nuk u shtua në raport."});
   const {error:eventError}=await admin.from("evo_gpon_report_events").insert({report_id:report.id,actor_id:a.user.id,action:"item_added",note:"Administratori shtoi pozicionin: "+positionName,payload:{item_id:item.id,item:itemPayload}});
   if(eventError)console.error("[EVO GPON item audit]",eventError.message);
   return res.status(201).json({ok:true,item});
  }
  if(action==="classify"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të verifikojë pozicionet."});
   const itemId=String(body.item_id||""),positionId=String(body.position_id||"");
   if(!UUID.test(itemId)||!UUID.test(positionId))return res.status(400).json({error:"Pozicioni ose evidenca nuk është valide."});
   const {data:item,error:itemErr}=await admin.from("evo_gpon_report_items").select("id,report_id,position_id,position_code,position_name,category,unit,quantity,contract_item_id,unit_price").eq("id",itemId).maybeSingle();
   if(itemErr||!item)return res.status(404).json({error:"Evidenca nuk u gjet."});
   const {data:report,error:reportErr}=await admin.from("evo_gpon_reports").select("id,project_id,status").eq("id",item.report_id).eq("project_id",project.id).maybeSingle();
   if(reportErr||!report)return res.status(404).json({error:"Raporti nuk i përket këtij projekti."});
   if(!["submitted","returned"].includes(report.status))return res.status(409).json({error:"Pozicioni nuk mund të ndryshohet pas aprovimit."});
   const {data:position,error:positionErr}=await admin.from("project_positions").select("id,code,name,category,unit,contract_item_id").eq("id",positionId).eq("project_id",project.id).eq("is_active",true).maybeSingle();
   if(positionErr||!position)return res.status(404).json({error:"Pozicioni i zgjedhur nuk është në katalogun e Rahovicës."});
   let contractItemId=null,unitPrice=null;
   if(position.contract_item_id&&project.contract_id){
    const {data:contractItem,error:contractItemError}=await admin.from("evo_contract_items").select("id,unit_price").eq("id",position.contract_item_id).eq("contract_id",project.contract_id).maybeSingle();
    if(contractItemError)return res.status(500).json({error:"Çmimi i kontratës nuk u lexua."});
    if(contractItem){contractItemId=contractItem.id;unitPrice=Number(contractItem.unit_price);}
   }
   const before={position_id:item.position_id,position_code:item.position_code,position_name:item.position_name,category:item.category,unit:item.unit,contract_item_id:item.contract_item_id,unit_price:item.unit_price};
   const after={position_id:position.id,position_code:position.code,position_name:position.name,category:position.category,unit:position.unit,contract_item_id:contractItemId,unit_price:unitPrice};
   const {error:updateErr}=await admin.from("evo_gpon_report_items").update(after).eq("id",item.id).eq("report_id",report.id);
   if(updateErr)return res.status(500).json({error:"Korrigjimi nuk u ruajt: "+updateErr.message});
   const {error:eventErr}=await admin.from("evo_gpon_report_events").insert({report_id:report.id,actor_id:a.user.id,action:"position_verified",note:"Pozicioni u verifikua dhe u korrigjua: "+item.position_name+" → "+position.name,payload:{item_id:item.id,before,after,quantity:item.quantity}});
   if(eventErr)return res.status(500).json({error:"Pozicioni u ndryshua, por evidenca e auditimit dështoi: "+eventErr.message});
   return res.status(200).json({ok:true,item_id:item.id,position:after,quantity:item.quantity});
  }
  if(action==="edit_item"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të ndryshojë evidencat."});
   const itemId=String(body.item_id||"");
   if(!UUID.test(itemId))return res.status(400).json({error:"Evidenca nuk është valide."});
   const {data:finalized,error:finalErr}=await admin.from("evo_gpon_finalizations").select("id").eq("project_id",project.id).maybeSingle();
   if(finalErr)return res.status(500).json({error:"Statusi i kolaudimit nuk u verifikua."});
   if(finalized)return res.status(409).json({error:"Projekti është kolauduar finalisht. Evidencat nuk mund të ndryshohen."});
   const {data:item,error:itemErr}=await admin.from("evo_gpon_report_items").select("*").eq("id",itemId).maybeSingle();
   if(itemErr||!item)return res.status(404).json({error:"Evidenca nuk u gjet."});
   const {data:report,error:reportErr}=await admin.from("evo_gpon_reports").select("id,project_id,status").eq("id",item.report_id).eq("project_id",project.id).maybeSingle();
   if(reportErr||!report)return res.status(404).json({error:"Raporti nuk i përket projektit Rahovica GPON."});
   const requestedName=String(body.position_name||"").trim(),requestedCategory=String(body.category||"").trim(),requestedUnit=String(body.unit||"").trim();
   const canonical=canonicalGponItem(requestedName,requestedCategory,requestedUnit);
   const name=canonical.position_name,category=canonical.category||"",unit=canonical.unit;
   if(/^kuti(?:\b|\s*[–-])/.test(name.toLocaleLowerCase("sq-AL"))||/objekti 9 vizioni/i.test(requestedName))return res.status(400).json({error:"Pozicioni KUTI i përket projektit të objekteve banesore, jo GPON Rahovica."});
   const quantity=Number(body.quantity),approved=Number(body.approved_quantity),price=body.approved_unit_price===""||body.approved_unit_price==null?null:Number(body.approved_unit_price);
   if(!name||name.length>180||!unit||unit.length>30||!Number.isFinite(quantity)||quantity<0||quantity>100000000||!Number.isFinite(approved)||approved<0||approved>100000000||(price!==null&&(!Number.isFinite(price)||price<0||price>100000000)))return res.status(400).json({error:"Kontrollo emërtimin, njësinë, sasitë dhe çmimin."});
   const keepCatalogMapping=!!item.position_id&&normalizeText(item.position_name)===normalizeText(name)&&normalizeUnit(item.unit)===normalizeUnit(unit);
   const before={position_id:item.position_id,position_code:item.position_code,position_name:item.position_name,category:item.category,unit:item.unit,quantity:item.quantity,approved_quantity:item.approved_quantity,approved_unit_price:item.approved_unit_price,contract_item_id:item.contract_item_id,unit_price:item.unit_price};
   const after={position_id:keepCatalogMapping?item.position_id:null,position_code:keepCatalogMapping?item.position_code:null,position_name:name,category:category||null,unit,quantity,approved_quantity:approved,approved_unit_price:price,contract_item_id:keepCatalogMapping?item.contract_item_id:null,unit_price:keepCatalogMapping?item.unit_price:null};
   const {error:updateErr}=await admin.from("evo_gpon_report_items").update(after).eq("id",itemId).eq("report_id",report.id);
   if(updateErr)return res.status(500).json({error:"Ndryshimi nuk u ruajt: "+updateErr.message});
   const {error:eventErr}=await admin.from("evo_gpon_report_events").insert({report_id:report.id,actor_id:a.user.id,action:"item_edited",note:"Administratori ndryshoi evidencën: "+item.position_name+" → "+name,payload:{item_id:itemId,before,after}});
   if(eventErr)return res.status(500).json({error:"Ndryshimi u ruajt, por regjistrimi i historikut dështoi: "+eventErr.message});
   return res.status(200).json({ok:true,item_id:itemId,before,after});
  }
  if(action==="review"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të aprovojë raportet."});
   const id=String(body.report_id||"");if(!UUID.test(id))return res.status(400).json({error:"Raporti nuk është valid."});
   const status=body.status==="approved"?"approved":body.status==="returned"?"returned":null;
   if(!status)return res.status(400).json({error:"Zgjedh aprovim ose kthim për korrigjim."});
   const {data:r,error:rr}=await admin.from("evo_gpon_reports").select("id,status,location,project_subproject_id").eq("id",id).eq("project_id",project.id).maybeSingle();
   if(rr||!r)return res.status(404).json({error:"Raporti nuk u gjet."});
   if(r.status==="approved")return res.status(409).json({error:"Raporti është aprovuar dhe nuk mund të ndryshohet."});
    if(!["submitted","returned"].includes(r.status))return res.status(409).json({error:"Vetëm raportet në pritje ose të kthyera mund të shqyrtohen."});
    if(status==="returned"&&!String(body.note||"").trim())return res.status(400).json({error:"Shkruaj arsyen e kthimit."});
    if(status==="approved"){
     const items=Array.isArray(body.items)?body.items:[];
     const {data:storedItems,error:storedErr}=await admin.from("evo_gpon_report_items").select("id,unit_price,contract_item_id,offered_quantity").eq("report_id",id);
     if(storedErr)return res.status(500).json({error:"Pozicionet e raportit nuk u lexuan."});
     const storedById=new Map((storedItems||[]).map(x=>[x.id,x]));
     const storedIds=new Set(storedById.keys());
     const incomingIds=items.map(x=>String(x.id||""));
     if(!storedIds.size||incomingIds.length!==storedIds.size||new Set(incomingIds).size!==incomingIds.length||incomingIds.some(x=>!UUID.test(x)||!storedIds.has(x)))return res.status(400).json({error:"Për aprovim duhet të dërgohen të gjitha pozicionet e raportit, pa përsëritje."});
     const {data:activeSubprojects,error:activeSubprojectError}=await admin.from("evo_project_subprojects").select("id").eq("project_id",project.id).eq("is_active",true);
     if(activeSubprojectError)return res.status(500).json({error:"Lokacionet e projektit nuk u verifikuan."});
     if((activeSubprojects||[]).length&&!r.project_subproject_id)return res.status(409).json({error:"Cakto nënprojektin/lokacionin para aprovimit."});
     if(!String(r.location||"").trim()&&!r.project_subproject_id)return res.status(409).json({error:"Cakto lokacionin para aprovimit."});
     for(const item of items){
      const stored=storedById.get(String(item.id));
      const approvedQuantity=Number(item.approved_quantity);
      const offeredQuantity=item.offered_quantity===""||item.offered_quantity==null?null:Number(item.offered_quantity);
      if(!stored.contract_item_id||stored.unit_price==null||!Number.isFinite(Number(stored.unit_price)))return res.status(409).json({error:"Një ose më shumë pozicione nuk janë lidhur me çmimin e kontratës. Verifiko pozicionet para aprovimit."});
      if(!Number.isFinite(approvedQuantity)||approvedQuantity<0||approvedQuantity>100000000||(offeredQuantity!==null&&(!Number.isFinite(offeredQuantity)||offeredQuantity<0)))return res.status(400).json({error:"Sasia e aprovuar nuk është valide."});
      const update={approved_quantity:approvedQuantity,approved_unit_price:Number(stored.unit_price)};
      if(offeredQuantity!==null)update.offered_quantity=offeredQuantity;
      const {error}=await admin.from("evo_gpon_report_items").update(update).eq("id",item.id).eq("report_id",id);if(error)return res.status(500).json({error:"Ndryshimi i pozicionit dështoi."});
     }
   }
   const {error:up}=await admin.from("evo_gpon_reports").update({status,reviewed_by:a.user.id,reviewed_at:new Date().toISOString(),review_note:String(body.note||"").slice(0,2000),updated_at:new Date().toISOString()}).eq("id",id);
   if(up)return res.status(500).json({error:"Statusi i raportit nuk u ruajt."});
   await admin.from("evo_gpon_report_events").insert({report_id:id,actor_id:a.user.id,action:status,note:String(body.note||"")});
   return res.status(200).json({ok:true,status});
  }
  if(action==="finalize"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të bëjë kolaudimin final."});
   const {data:existing}=await admin.from("evo_gpon_finalizations").select("id").eq("project_id",project.id).maybeSingle();
   if(existing)return res.status(409).json({error:"Kolaudimi final është krijuar më parë. Nuk krijohet dublikatë."});
   const {data:reports,error}=await admin.from("evo_gpon_reports").select("id,status").eq("project_id",project.id);
   if(error)return res.status(500).json({error:"Raportet nuk u lexuan."});
   if(!reports?.length||reports.some(x=>x.status!=="approved"))return res.status(409).json({error:"Kolaudimi final lejohet vetëm kur çdo raport është aprovuar."});
   const ids=reports.map(x=>x.id);
   const [{data:items,error:itemsErr},{data:catalog,error:catalogErr}]=await Promise.all([
    admin.from("evo_gpon_report_items").select("*").in("report_id",ids),
    admin.from("project_positions").select("code,name,category,unit").eq("project_id",project.id).eq("is_active",true).order("sort_order")
   ]);
   if(itemsErr||catalogErr)return res.status(500).json({error:"Pozicionet ose katalogu nuk u lexuan."});
   if((items||[]).some(x=>Number(x.approved_quantity??x.quantity)>0&&(!x.contract_item_id||x.unit_price==null)))return res.status(409).json({error:"Kolaudimi nuk mund të krijohet: ka pozicione të aprovuara pa lidhje me çmimin e kontratës."});
   const grouped=new Map();
   const positionKey=(name,category,unit)=>[normalizeText(name),normalizeText(category),normalizeUnit(unit)].join("|");
   for(const x of items||[]){
    const qty=Number(x.approved_quantity??x.quantity),price=x.approved_unit_price??x.unit_price;
    const k=positionKey(x.position_name,x.category,x.unit);
    const g=grouped.get(k)||{position_code:x.position_code,position_name:x.position_name,category:x.category,unit:x.unit,approved_quantity:0,offered_quantity:null,unit_price:price==null?null:Number(price),source_report_ids:[]};
    g.approved_quantity+=qty;if(x.offered_quantity!=null)g.offered_quantity=(g.offered_quantity||0)+Number(x.offered_quantity);if(price!=null){if(g.unit_price!=null&&Number(g.unit_price)!==Number(price))return res.status(409).json({error:"Çmimet për të njëjtin pozicion nuk përputhen. Korrigjo raportet para kolaudimit."});g.unit_price=Number(price);}if(!g.source_report_ids.includes(x.report_id))g.source_report_ids.push(x.report_id);grouped.set(k,g);
   }
   for(const p of catalog||[]){
    const k=positionKey(p.name,p.category,p.unit);
    if(!grouped.has(k))grouped.set(k,{position_code:p.code,position_name:p.name,category:p.category,unit:p.unit,approved_quantity:0,offered_quantity:null,unit_price:null,source_report_ids:[]});
   }
   const {data:f,error:fe}=await admin.from("evo_gpon_finalizations").insert({project_id:project.id,finalized_by:a.user.id,report_count:reports.length}).select("*").single();
   if(fe)return res.status(500).json({error:"Kolaudimi nuk u krijua: "+fe.message});
   const lines=[...grouped.values()].map(x=>({...x,finalization_id:f.id,total:x.unit_price==null?null:Number((x.approved_quantity*x.unit_price).toFixed(4))}));
   const {error:li}=await admin.from("evo_gpon_finalization_items").insert(lines);
   if(li){await admin.from("evo_gpon_finalizations").delete().eq("id",f.id);return res.status(500).json({error:"Përmbledhja nuk u ruajt."});}
   return res.status(201).json({ok:true,finalization_id:f.id,position_count:lines.length});
  }
  if(action==="export"){
   if(!isAdmin)return res.status(403).json({error:"Eksporti final është vetëm për administratorin."});
   const {data:f,error:fe}=await admin.from("evo_gpon_finalizations").select("*").eq("project_id",project.id).maybeSingle();
   if(fe||!f)return res.status(409).json({error:"Së pari përfundo kolaudimin final."});
   const [{data:lines,error:le},{data:reports,error:re}]=await Promise.all([
    admin.from("evo_gpon_finalization_items").select("*").eq("finalization_id",f.id).order("category").order("position_name"),
    admin.from("evo_gpon_reports").select("id,report_date,submitter_name,location,status,description,reviewed_at,review_note,evo_gpon_report_items(*)").eq("project_id",project.id).eq("status","approved").order("report_date")
   ]);
   if(le||re)return res.status(500).json({error:"Të dhënat e kolaudimit nuk u lexuan."});
   const positionRows=[["Poz.","Kodi","Përshkrimi i pozicionit","Kategoria","Njësia","Sasia e ofruar","Sasia e aprovuar","Çmimi/njësi (€)","Vlera (€)","Raporte burimore"]];
   (lines||[]).forEach((x,i)=>positionRows.push([i+1,x.position_code||"",x.position_name,x.category||"",x.unit,x.offered_quantity??"",Number(x.approved_quantity)||0,x.unit_price??"",x.total??"",Array.isArray(x.source_report_ids)?x.source_report_ids.length:0]));
   const reportRows=[["Data","Punëtori / Ekipi","Lokacioni","Statusi","Numri i pozicioneve","Përshkrimi","Data e shqyrtimit","Vërejtja e administratorit"]];
   const detailRows=[["Data","Punëtori / Ekipi","Lokacioni","Pozicioni","Kategoria","Njësia","Sasia e raportuar","Sasia e ofruar","Sasia e aprovuar","Çmimi/njësi (€)","Vlera (€)","Shënim"]];
   for(const r of reports||[]){
    const items=r.evo_gpon_report_items||[];
    reportRows.push([r.report_date,r.submitter_name,r.location||"",r.status,items.length,r.description||"",r.reviewed_at||"",r.review_note||""]);
    for(const x of items)detailRows.push([r.report_date,r.submitter_name,r.location||"",x.position_name,x.category||"",x.unit,Number(x.quantity)||0,x.offered_quantity??"",Number(x.approved_quantity??0)||0,x.approved_unit_price??x.unit_price??"",x.approved_unit_price==null&&x.unit_price==null?"":Number((Number(x.approved_quantity??0)*Number(x.approved_unit_price??x.unit_price)).toFixed(4)),x.note||""]);
   }
   const normKey=(name,category,unit)=>[normalizeText(name),normalizeText(category),normalizeUnit(unit)].join("|");
   const known=new Set((lines||[]).map(x=>normKey(x.position_name,x.category,x.unit)));
   const missingCatalog=await admin.from("project_positions").select("code,name,category,unit").eq("project_id",project.id).eq("is_active",true).order("sort_order");
   if(missingCatalog.error)return res.status(500).json({error:"Katalogu i pozicioneve nuk u lexua për Excel."});
   let serial=(lines||[]).length;
   for(const p of missingCatalog.data||[])if(!known.has(normKey(p.name,p.category,p.unit)))positionRows.push([++serial,p.code||"",p.name,p.category||"",p.unit,0,0,"","",0]);
   const pricedTotal=(lines||[]).reduce((n,x)=>n+(x.total==null?0:Number(x.total)),0);
   const pricedCount=(lines||[]).filter(x=>x.total!=null).length;
   const summaryRows=[["KOLAUDIMI FINAL – RAHOVICA GPON"],["Data e kolaudimit",f.finalized_at],["Raporte të aprovuara",f.report_count],["Pozicione në katalog",missingCatalog.data?.length||0],["Pozicione në kolaudim",(lines||[]).length],["Pozicione me çmim",pricedCount],["Vlera e llogaritur (€)",pricedTotal],["Shënim","Vlera financiare përfshin vetëm pozicionet me çmim të regjistruar; pozicionet pa çmim mbeten bosh."]];
   const workbook=makeXlsx([{name:"Përmbledhje",rows:summaryRows},{name:"Kolaudimi final",rows:positionRows},{name:"Raportet",rows:reportRows},{name:"Detajet",rows:detailRows}]);
    res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition",'attachment; filename="Rahovica-GPON-Kolaudimi.xlsx"');
    return res.status(200).send(workbook);
  }
  return res.status(400).json({error:"Veprim i panjohur."});
 }catch(e){console.error("[EVO GPON]",e);return res.status(500).json({error:"Gabim gjatë procesimit të raportit GPON."});}
};