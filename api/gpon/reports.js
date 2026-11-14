const { createClient } = require("@supabase/supabase-js");
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const xmlCell=(v,type)=>'<Cell><Data ss:Type="'+(type||"String")+'">'+esc(v)+'</Data></Cell>';
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!key)return res.status(503).json({error:"Konfigurimi i Supabase në Vercel nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");if(!token)return res.status(401).json({error:"Duhet të kyçeni."});
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false}});
  const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:a,error:ae}=await authClient.auth.getUser(token);if(ae||!a.user)return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
  const {data:profile,error:pe}=await admin.from("profiles").select("id,role,is_active,full_name").eq("id",a.user.id).maybeSingle();
  if(pe||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return res.status(403).json({error:"Llogaria nuk ka leje."});
  const isAdmin=profile.role==="admin",body=req.body||{},action=String(body.action||"");
  const {data:project,error:prErr}=await admin.from("projects").select("id,name,status").eq("name","Rahovica – Zgjerimi GPON").maybeSingle();
  if(prErr||!project)return res.status(404).json({error:"Projekti Rahovica – Zgjerimi GPON nuk u gjet."});
  if(action==="list"){
   let q=admin.from("evo_gpon_reports").select("*,evo_gpon_report_items(*)").eq("project_id",project.id).order("report_date",{ascending:false}).order("submitted_at",{ascending:false});
   if(!isAdmin)q=q.eq("submitted_by",a.user.id);
   const [{data:reports,error},{data:finalization},{data:positions}] = await Promise.all([q,admin.from("evo_gpon_finalizations").select("id,finalized_at,report_count").eq("project_id",project.id).maybeSingle(),admin.from("project_positions").select("id,code,name,category,unit,planned_quantity").eq("project_id",project.id).eq("is_active",true).order("sort_order")]);
   if(error)return res.status(500).json({error:"Raportet nuk u lexuan."});
   return res.status(200).json({ok:true,reports:reports||[],finalization:finalization||null,positions:positions||[]});
  }
  if(action==="submit"){
   if(!Array.isArray(body.items)||!body.items.length||body.items.length>100)return res.status(400).json({error:"Raporti duhet të ketë 1–100 pozicione."});
   if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(body.report_date||"")))return res.status(400).json({error:"Data nuk është valide."});
   if(!isAdmin&&profile.role!=="worker")return res.status(403).json({error:"Nuk keni leje."});
   const clean=[];
   for(const x of body.items){
    const name=String(x.position_name||"").trim(),unit=String(x.unit||"").trim(),qty=Number(x.quantity);
    if(!name||name.length>180||!unit||unit.length>30||!Number.isFinite(qty)||qty<=0||qty>100000000)return res.status(400).json({error:"Kontrollo emrin, njësinë dhe sasinë e çdo pozicioni."});
    clean.push({position_id:UUID.test(String(x.position_id||""))?x.position_id:null,position_code:String(x.position_code||"").slice(0,50)||null,position_name:name,category:String(x.category||"").slice(0,120)||null,unit,quantity:qty,note:String(x.note||"").slice(0,1000)||null});
   }
   const {data:r,error:re}=await admin.from("evo_gpon_reports").insert({project_id:project.id,report_date:body.report_date,location:String(body.location||"").slice(0,200)||null,submitted_by:a.user.id,submitter_name:profile.full_name||a.user.email||"Punëtor",description:String(body.description||"").slice(0,3000)||null,status:"submitted"}).select("*").single();
   if(re)return res.status(500).json({error:"Raporti nuk u regjistrua: "+re.message});
   const {error:ie}=await admin.from("evo_gpon_report_items").insert(clean.map(x=>({...x,report_id:r.id})));
   if(ie){await admin.from("evo_gpon_reports").delete().eq("id",r.id);return res.status(500).json({error:"Pozicionet nuk u ruajtën: "+ie.message});}
   await admin.from("evo_gpon_report_events").insert({report_id:r.id,actor_id:a.user.id,action:"submitted",note:"Raporti u dorëzua."});
   return res.status(201).json({ok:true,report_id:r.id});
  }
  if(action==="review"){
   if(!isAdmin)return res.status(403).json({error:"Vetëm administratori mund të aprovojë raportet."});
   const id=String(body.report_id||"");if(!UUID.test(id))return res.status(400).json({error:"Raporti nuk është valid."});
   const status=body.status==="approved"?"approved":body.status==="returned"?"returned":null;
   if(!status)return res.status(400).json({error:"Zgjedh aprovim ose kthim për korrigjim."});
   const {data:r,error:rr}=await admin.from("evo_gpon_reports").select("id,status").eq("id",id).eq("project_id",project.id).maybeSingle();
   if(rr||!r)return res.status(404).json({error:"Raporti nuk u gjet."});
   if(r.status==="approved")return res.status(409).json({error:"Raporti është aprovuar dhe nuk mund të ndryshohet."});
   if(status==="returned"&&!String(body.note||"").trim())return res.status(400).json({error:"Shkruaj arsyen e kthimit."});
   if(status==="approved"){
    const items=Array.isArray(body.items)?body.items:[];
    for(const item of items){
     if(!UUID.test(String(item.id||"")))continue;
     const update={approved_quantity:Number(item.approved_quantity),offered_quantity:item.offered_quantity===""||item.offered_quantity==null?null:Number(item.offered_quantity),approved_unit_price:item.approved_unit_price===""||item.approved_unit_price==null?null:Number(item.approved_unit_price)};
     if(!Number.isFinite(update.approved_quantity)||update.approved_quantity<0||update.approved_quantity>100000000||(update.offered_quantity!==null&&(!Number.isFinite(update.offered_quantity)||update.offered_quantity<0))||(update.approved_unit_price!==null&&(!Number.isFinite(update.approved_unit_price)||update.approved_unit_price<0)))return res.status(400).json({error:"Sasia ose çmimi i aprovuar nuk është valid."});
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
   const {data:items,error:itemsErr}=await admin.from("evo_gpon_report_items").select("*").in("report_id",ids);
   if(itemsErr)return res.status(500).json({error:"Pozicionet nuk u lexuan."});
   const grouped=new Map();
   for(const x of items||[]){
    const qty=Number(x.approved_quantity??x.quantity),price=x.approved_unit_price??x.unit_price;
    const k=[x.position_code||"",x.position_name,x.category||"",x.unit].join("|");
    const g=grouped.get(k)||{position_code:x.position_code,position_name:x.position_name,category:x.category,unit:x.unit,approved_quantity:0,offered_quantity:x.offered_quantity==null?null:Number(x.offered_quantity),unit_price:price==null?null:Number(price),source_report_ids:[]};
    g.approved_quantity+=qty;if(x.offered_quantity!=null)g.offered_quantity=(g.offered_quantity||0)+Number(x.offered_quantity);if(price!=null){if(g.unit_price!=null&&Number(g.unit_price)!==Number(price))return res.status(409).json({error:"Çmimet për të njëjtin pozicion nuk përputhen. Korrigjo raportet para kolaudimit."});g.unit_price=Number(price);}if(!g.source_report_ids.includes(x.report_id))g.source_report_ids.push(x.report_id);grouped.set(k,g);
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
   const {data:lines,error:le}=await admin.from("evo_gpon_finalization_items").select("*").eq("finalization_id",f.id).order("position_name");
   if(le)return res.status(500).json({error:"Të dhënat për Excel nuk u lexuan."});
   const rows=[["Poz.","Kodi","Përshkrimi i pozicionit","Kategoria","Njësia","Sasia e ofruar","Sasia e realizuar","Çmimi","Totali"]];
   (lines||[]).forEach((x,i)=>rows.push([i+1,x.position_code||"",x.position_name,x.category||"",x.unit,x.offered_quantity??"",x.approved_quantity,x.unit_price??"",x.total??""]));
   const sheet=rows.map(row=>"<Row>"+row.map((v,i)=>xmlCell(v,typeof v==="number"?"Number":"String")).join("")+"</Row>").join("");
   const workbook='<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Kolaudimi GPON"><Table>'+sheet+'</Table></Worksheet></Workbook>';
   res.setHeader("Content-Type","application/vnd.ms-excel; charset=utf-8");res.setHeader("Content-Disposition",'attachment; filename="Rahovica-GPON-Kolaudimi.xls"');return res.status(200).send("\uFEFF"+workbook);
  }
  return res.status(400).json({error:"Veprim i panjohur."});
 }catch(e){console.error("[EVO GPON]",e);return res.status(500).json({error:"Gabim gjatë procesimit të raportit GPON."});}
};