import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("sq").normalize("NFKC");
const unit=(v:unknown)=>{const value=norm(v).replace(/\s+/g," ");return value==="cop"||value==="cope"?"copë":value;};
async function rows(table:string,select="*",configure?:(q:any)=>any){const out:any[]=[];for(let from=0;;from+=1000){let q:any=db.from(table).select(select);if(configure)q=configure(q);const {data,error}=await q.range(from,from+999);if(error)throw new Error(table+": "+error.message);out.push(...(data||[]));if(!data||data.length<1000)break;}return out;}
async function refresh(p:any){
 const pid=p.id,{data:st,error:se}=await db.from("evo_project_closeout_state").select("source_revision").eq("project_id",pid).maybeSingle();if(se)throw se;const rev=Number(st?.source_revision||0);
 const [reports,items,gponReports,gponItems,positions,contractItems,batches,installs,entries,projectPositions,mappings,tasks,finances,finItems,expenseReports,expenseItems,historicalImports,historicalLines,installationBillingRows,materialCatalogRows]=await Promise.all([
 rows("work_reports","*",q=>q.eq("project_id",pid).eq("status","approved").is("source_intervention_task_id",null)),rows("work_report_items"),
 rows("evo_gpon_reports","*",q=>q.eq("project_id",pid).eq("status","approved")),rows("evo_gpon_report_items"),
 rows("work_positions","id,name,unit,code,source_catalog_id,qualification_position_id"),rows("evo_contract_items","*",q=>q.order("item_code")),
 rows("evo_installation_batches","*",q=>q.eq("project_id",pid)),rows("evo_installations"),
 rows("project_work_entries","*",q=>q.eq("project_id",pid)),rows("project_positions","id,name,unit,code,category,source_catalog_id,qualification_position_id,contract_item_id",q=>q.eq("project_id",pid)),
 rows("evo_project_closeout_mappings","*",q=>q.eq("project_id",pid)),
 rows("evo_priority_tasks","id,closed_at",q=>q.eq("project_id",pid)),rows("evo_intervention_finance","id,priority_task_id"),
 rows("evo_intervention_finance_items","id,intervention_finance_id,position_id,quantity,unit,unit_price,line_total"),
 rows("evo_intervention_expense_reports","id,priority_task_id,status,calculated_total"),rows("evo_intervention_expense_report_items","id,report_id,position_id,quantity,unit,unit_price_snapshot,line_total"),rows("evo_historical_work_imports","id,project_id,import_status",q=>q.eq("project_id",pid).eq("import_status","posted")),rows("evo_historical_work_import_lines","id,import_id,description,quantity,unit,contract_item_id,item_code,unit_price,is_billable"),rows("evo_billing_entries","source_record_id,contract_item_id,item_code,description_snapshot,unit_snapshot,quantity,unit_price_snapshot,billing_status",q=>q.eq("project_id",pid).eq("source_module","installation").eq("billing_status","posted")),
 rows("lot4_ferizaj_catalog","id,code,name,category,unit,quantity,price_with_vat,sort_order")
 ]);
 const contractId=p.contract_id||null;if(!contractId)throw new Error("Projekti nuk ka kontratë të lidhur.");
 const ci=contractItems.filter((x:any)=>x.contract_id===contractId),catalog=await rows("evo_catalog_contract_mappings","catalog_item_id,contract_item_id",q=>q.eq("contract_id",contractId)),catMap=new Map(catalog.map((x:any)=>[x.catalog_item_id,x.contract_item_id]));
 const reportIds=new Set(reports.map((x:any)=>x.id)),gponIds=new Set(gponReports.map((x:any)=>x.id)),gItems=gponItems.filter((x:any)=>gponIds.has(x.report_id)),pp=new Map(projectPositions.map((x:any)=>[x.id,x])),pos=new Map(positions.map((x:any)=>[x.id,x]));
 const closed=new Set(tasks.filter((x:any)=>x.closed_at!=null).map((x:any)=>x.id)),approvedExpense=expenseReports.filter((x:any)=>x.status==="approved"&&closed.has(x.priority_task_id)),expenseIds=new Set(approvedExpense.map((x:any)=>x.id)),expenseRows=expenseItems.filter((x:any)=>expenseIds.has(x.report_id)),tasksExpense=new Set(approvedExpense.map((x:any)=>x.priority_task_id)),legacyIds=new Set(finances.filter((x:any)=>closed.has(x.priority_task_id)&&!tasksExpense.has(x.priority_task_id)).map((x:any)=>x.id)),legacy=finItems.filter((x:any)=>legacyIds.has(x.intervention_finance_id));
 const linkedGponBySource=new Map(gItems.filter((x:any)=>x.source_report_item_id).map((x:any)=>[x.source_report_item_id,x])),linkedProjectSources=new Set(entries.map((x:any)=>x.source_report_item_id).filter(Boolean)),src:any[]=[];
 for(const x of items.filter((x:any)=>reportIds.has(x.report_id)&&!linkedProjectSources.has(x.id))){
  const z:any=pos.get(x.position_id),linkedGpon:any=linkedGponBySource.get(x.id),materialItem=materialCatalogRows.find((m:any)=>m.category==="Materiali"&&m.id===z?.source_catalog_id),sourceName=norm(z?.name||x.description||"Pozicion pa përshkrim");
  if(linkedGpon){
   if(materialItem){src.push({key:"work-material:"+x.id,source:"Materialet e raportuara",name:materialItem.name||z?.name||x.description||"Material",unit:materialItem.unit||x.unit||z?.unit||"",catalogItemId:materialItem.id,isMaterial:true,materialCode:materialItem.code,materialName:materialItem.name,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});continue;}
   const targetName=norm(linkedGpon.position_name||linkedGpon.position_code||""),sourceCapacity=sourceName.match(/(?:24f|48f|72f)/),targetCapacity=targetName.match(/(?:24f|48f|72f)/),sameXhunt=sourceName.includes("xhunt")&&targetName.includes("xhunt")&&sourceCapacity?.[0]===targetCapacity?.[0]&&unit(x.unit)===unit(linkedGpon.unit);
   if(sourceName===targetName&&unit(x.unit)===unit(linkedGpon.unit)||sameXhunt)continue;
   src.push({key:"source-link-review:"+x.id,source:"Kontrolli i lidhjes GPON",name:"Kontrollo lidhjen: "+(z?.name||x.description||"Pozicion burimor")+" ↔ "+(linkedGpon.position_name||linkedGpon.position_code||"Pozicion GPON"),unit:x.unit||z?.unit||"",quantity:Number(x.quantity||0),price:null,sourceId:x.id,isSourceMismatch:true});continue;
  }
  src.push({key:"work:"+x.id,source:"Raportet e punës",name:z?.name||x.description||"Pozicion pa përshkrim",unit:x.unit||z?.unit||"",catalogItemId:z?.source_catalog_id||null,contractItemId:x.contract_item_id||null,qualificationPositionId:z?.qualification_position_id||null,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});
 }
 for(const x of gItems){const z:any=pp.get(x.position_id);const testSignalEvidence=!x.contract_item_id&&x.approved_unit_price==null&&x.unit_price==null&&/testim|matje sinjali/.test(norm(String(x.position_name||"")+" "+String(x.category||"")))&&/nuk lidhet me financa|pa faturim kontraktual|pa pozicion kontraktual/.test(norm(x.note||""));src.push({key:"gpon:"+x.id,source:"Raportet GPON",name:z?.name||x.position_name||x.position_code||"Pozicion GPON",unit:z?.unit||x.unit||"",catalogItemId:z?.source_catalog_id||null,contractItemId:x.contract_item_id||z?.contract_item_id||null,qualificationPositionId:z?.qualification_position_id||null,isNonBillableEvidence:testSignalEvidence,nonBillableReason:testSignalEvidence?"Testim/matje sinjali – evidencë operative pa faturim":null,quantity:Number(x.approved_quantity??x.quantity??0),price:x.approved_unit_price==null?(x.unit_price==null?null:Number(x.unit_price)):Number(x.approved_unit_price),sourceId:x.id});}
 for(const x of legacy){const z:any=pos.get(x.position_id);const codeMatch=String(z?.code||"").match(/^LOT4-(\d+(?:\.\d+)?)$/i);const codePosition=codeMatch?String(Number(codeMatch[1].split(".")[0])):null;const mapped=codePosition?ci.find((c:any)=>Number(c.position_no)===Number(codePosition)&&unit(c.unit)===unit(x.unit||z?.unit||"")):null;src.push({key:"intervention:"+x.id,source:"Intervenimet e mbyllura",name:z?.name||"Pozicion intervenimi",unit:x.unit||z?.unit||"",catalogItemId:z?.source_catalog_id||null,contractItemId:mapped?.id||null,qualificationPositionId:z?.qualification_position_id||null,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});}
 for(const x of expenseRows){const z:any=pos.get(x.position_id);src.push({key:"intervention-expense:"+x.id,source:"Raportet e aprovuara të intervenimeve",name:z?.name||"Pozicion intervenimi",unit:x.unit||z?.unit||"",catalogItemId:z?.source_catalog_id||null,contractItemId:x.contract_item_id||null,qualificationPositionId:z?.qualification_position_id||null,quantity:Number(x.quantity||0),price:x.unit_price_snapshot==null?null:Number(x.unit_price_snapshot),sourceId:x.id});}
 for(const x of entries.filter((x:any)=>!x.source_report_item_id)){const z:any=pp.get(x.project_position_id);src.push({key:"project-entry:"+x.id,source:"Evidenca e projektit",name:z?.name||"Pozicion i projektit",unit:z?.unit||"",catalogItemId:z?.source_catalog_id||null,contractItemId:x.contract_item_id||z?.contract_item_id||null,qualificationPositionId:z?.qualification_position_id||null,quantity:Number(x.quantity||0),price:x.approved_unit_price_snapshot==null?null:Number(x.approved_unit_price_snapshot),sourceId:x.id});}
 const historicalIds=new Set(historicalImports.map((x:any)=>x.id));
 for(const x of historicalLines.filter((x:any)=>historicalIds.has(x.import_id))){
  if(x.is_billable){src.push({key:"historical-import:"+x.id,source:"Importi historik PDF – Punë",name:x.description||"Pozicion nga importi historik",unit:x.unit||"",contractItemId:x.contract_item_id||null,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});}
  else{
   const importedCode=String(x.item_code||"").trim(),materialItem=materialCatalogRows.find((item:any)=>item.category==="Materiali"&&String(item.code||"").trim()===importedCode&&unit(item.unit)===unit(x.unit));
   src.push({key:"historical-material:"+importedCode+"|"+unit(x.unit),source:"Materiali nga importi historik PDF",name:materialItem?.name||x.description||"Material i importuar",unit:materialItem?.unit||x.unit||"",catalogItemId:materialItem?.id||null,materialCode:importedCode,materialName:materialItem?.name||x.description||"Material i importuar",isMaterial:true,quantity:Number(x.quantity||0),price:x.unit_price==null?null:Number(x.unit_price),sourceId:x.id});
  }
 }
 const batchIds=new Set(batches.map((x:any)=>x.id)),completed=installs.filter((x:any)=>batchIds.has(x.batch_id)&&x.status==="completed"),completedIds=new Set(completed.map((x:any)=>x.id));
 const billed=installationBillingRows.filter((x:any)=>completedIds.has(x.source_record_id)),billedIds=new Set(billed.map((x:any)=>x.source_record_id));
 for(const x of billed){src.push({key:"installation:"+x.source_record_id,source:"Instalimet e përfunduara",name:x.description_snapshot||"Instalim i përfunduar",unit:x.unit_snapshot||"konsumator",contractItemId:x.contract_item_id||null,quantity:Number(x.quantity||0),price:x.unit_price_snapshot==null?null:Number(x.unit_price_snapshot),sourceId:x.source_record_id});}
 for(const x of completed.filter((x:any)=>!billedIds.has(x.id))){src.push({key:"installation-unbilled:"+x.id,source:"Instalimet e përfunduara",name:"Instalim i përfunduar – faturim i paregjistruar",unit:"konsumator",quantity:1,price:null,sourceId:x.id});}
 const grouped=new Map();for(const x of src){const unitKey=unit(x.unit),cableType=/^(?:adss|flet)\s+\d+\s*f$/i.test(norm(x.name))?norm(x.name):null,key=cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?"catalog:"+x.catalogItemId+"|"+unitKey:x.contractItemId?"contract:"+x.contractItemId+"|"+unitKey:x.qualificationPositionId?"qualification:"+x.qualificationPositionId+"|"+unitKey:norm(x.name)+"|"+unitKey,r:any=grouped.get(key)||{key,name:x.name,unit:x.unit,quantity:0,price:null,sources:[],sourceIds:[],catalogItemIds:[],contractItemIds:[],contractItemCodes:[],isMaterial:false,isSourceMismatch:false,isNonBillableEvidence:false,nonBillableReasons:[],materialCode:null,materialName:null};r.quantity+=x.quantity;if(x.isSourceMismatch)r.isSourceMismatch=true;if(x.isMaterial){r.isMaterial=true;if(x.materialCode&&!r.materialCode)r.materialCode=x.materialCode;if(x.materialName&&!r.materialName)r.materialName=x.materialName;}if(x.catalogItemId&&!r.catalogItemIds.includes(x.catalogItemId))r.catalogItemIds.push(x.catalogItemId);if(x.price!==null&&Number.isFinite(x.price)){if(r.price===null)r.price=x.price;else if(Math.abs(r.price-x.price)>1e-6)r.price="CONFLICT";}r.sources.push(x.source);if(x.isNonBillableEvidence){r.isNonBillableEvidence=true;if(x.nonBillableReason&&!r.nonBillableReasons.includes(x.nonBillableReason))r.nonBillableReasons.push(x.nonBillableReason);}if(Array.isArray(x.sourceIds))r.sourceIds.push(...x.sourceIds);else if(x.sourceId)r.sourceIds.push(x.sourceId);if(x.contractItemId&&!r.contractItemIds.includes(x.contractItemId))r.contractItemIds.push(x.contractItemId);if(Array.isArray(x.contractItemIds))for(const id of x.contractItemIds)if(id&&!r.contractItemIds.includes(id))r.contractItemIds.push(id);grouped.set(key,r);}
 const materialById=new Map(materialCatalogRows.filter((x:any)=>x.category==="Materiali").map((x:any)=>[x.id,x]));
 const saved=new Map(mappings.map((x:any)=>[x.source_key,x])),result=[...grouped.values()].sort((a:any,b:any)=>a.name.localeCompare(b.name,"sq"));
 for(const r of result){
  r.nonBillableReason=(r.nonBillableReasons||[]).join("; ")||null;
  const materialItem=r.catalogItemIds.map((id:string)=>materialById.get(id)).find(Boolean) as any;
  if(materialItem){
   r.isMaterial=true;r.materialCatalogId=materialItem.id;r.materialCode=materialItem.code;r.materialName=materialItem.name;r.name=materialItem.name;r.unit=materialItem.unit;
   const catalogPrice=Number(materialItem.price_with_vat);
   if(!Number.isFinite(catalogPrice)||r.price==="CONFLICT")r.price="CONFLICT";
   else if(r.price!==null&&(!Number.isFinite(Number(r.price))||Math.abs(Number(r.price)-catalogPrice)>1e-6))r.price="CONFLICT";
   else r.price=catalogPrice;
   r.match=null;r.isExtra=false;r.contractItemCode=null;r.contractItemCodes=[];continue;
  }
  if(r.isMaterial){r.materialCode=r.materialCode||"—";r.materialName=r.materialName||r.name;r.match=null;r.isExtra=false;r.contractItemCode=null;r.contractItemCodes=[];continue;}
  const mappedItems=r.contractItemIds.map((id:string)=>ci.find((c:any)=>c.id===id)).filter(Boolean);
  const exact=mappedItems[0]||r.catalogItemIds.map((id:string)=>catMap.get(id)).filter(Boolean).map((id:string)=>ci.find((c:any)=>c.id===id)).find((c:any)=>c&&unit(c.unit)===unit(r.unit))||ci.find((c:any)=>norm(c.description)===norm(r.name)&&unit(c.unit)===unit(r.unit))||ci.find((c:any)=>norm(c.position_no)===norm(r.name)&&unit(c.unit)===unit(r.unit));
  const m:any=saved.get(r.key),savedContractItem=ci.find((c:any)=>c.id===m?.contract_item_id),resolved=m?.is_extra?null:(savedContractItem||exact);
  r.match=m?.is_extra?null:(resolved?.id||null);r.isExtra=!!m?.is_extra;r.contractItemCodes=mappedItems.map((c:any)=>c.item_code);r.contractItemCode=resolved?.item_code||null;r.contractItemIds=mappedItems.map((c:any)=>c.id);
  if(resolved?.unit_price!=null&&r.price!==null&&r.price!=="CONFLICT"&&Math.abs(Number(r.price)-Number(resolved.unit_price))>1e-6)r.price="CONFLICT";
  const normalized=norm(r.name),accessory=["fundore","kapse flat","pajisje ankoruese adss","pajisje ankoruese per flet","pajisje ankoruese për flet"].includes(normalized);
  if(accessory){const cable=ci.find((c:any)=>String(c.item_code)==="32.0");r.match=cable?.id||r.match;r.contractItemCode="32.0";r.contractItemCodes=["32.0"];r.price=null;r.includedInContractItem=cable?.id||null;r.isIncluded=true;r.materialStatus="included_in_cable_laying";}
  const patchCable=/^sc\/upc\s*-\s*sc\/apc,\s*\d+\s*m$/i.test(String(r.name||"").trim());
  if(patchCable){r.match=null;r.price=null;r.isNonBillableEvidence=true;r.materialStatus="non_billable";r.nonBillableReason="Patch cable – evidencë operative pa faturim";}
  if(norm(r.name)==="flet 12f")r.materialStatus="implemented";
 }
 const unknown=result.filter((r:any)=>!r.isMaterial&&!r.isIncluded&&!r.isNonBillableEvidence&&(r.price===null||r.price==="CONFLICT")).length,unmatched=result.filter((r:any)=>!r.match&&!r.isIncluded&&!r.isNonBillableEvidence&&!r.isMaterial).length,{data:last,error:le}=await db.from("evo_project_closeout_state").select("source_revision").eq("project_id",pid).maybeSingle();if(le)throw le;if(Number(last?.source_revision||0)!==rev)return {project:p.name,stale:true};
 const snapshot={project_id:pid,project_name:p.name,contract_id:contractId,calculated_at:new Date().toISOString(),rows:result.map((r:any)=>({key:r.key,name:r.name,unit:r.unit,quantity:r.quantity,price:r.price,match:r.match,contract_item_code:r.contractItemCode||null,contract_item_codes:r.contractItemCodes||[],contract_item_ids:r.contractItemIds||[],is_composite:false,is_extra:r.isExtra,is_included:!!r.isIncluded,is_source_mismatch:!!r.isSourceMismatch,is_non_billable_evidence:!!r.isNonBillableEvidence,non_billable_reason:r.nonBillableReason||null,included_in_contract_item:r.includedInContractItem||null,material_status:r.materialStatus||null,is_material:!!r.isMaterial,material_catalog_id:r.materialCatalogId||null,material_code:r.materialCode||null,sources:[...new Set(r.sources)],source_ids:r.sourceIds})),summary:{positions:result.length,approved_work_reports:reports.length,approved_gpon_reports:gponReports.length,completed_installations:completed.length,historical_import_lines:historicalLines.filter((x:any)=>historicalIds.has(x.import_id)&&x.is_billable).length,historical_material_lines:historicalLines.filter((x:any)=>historicalIds.has(x.import_id)&&!x.is_billable).length,non_billable_evidence:result.filter((r:any)=>r.isNonBillableEvidence).length,material_positions:result.filter((r:any)=>r.isMaterial).length,unpriced_or_conflicting:unknown,unmatched}};
 const {error}=await db.from("evo_project_closeout_state").update({contract_id:contractId,status:(unknown||unmatched)?"review_needed":"ready",snapshot,refreshed_revision:rev,refreshed_at:new Date().toISOString(),last_error:null,updated_at:new Date().toISOString()}).eq("project_id",pid).eq("source_revision",rev);if(error)throw error;return {project:p.name,status:(unknown||unmatched)?"review_needed":"ready",positions:result.length,unpriced_or_conflicting:unknown,unmatched};
}
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-evo-closeout-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return new Response("Method not allowed",{status:405,headers:corsHeaders});
 let body:any={};try{body=await req.json();}catch(_){}
 const bearer=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
 if(bearer&&body?.project_id){
  const {data:authData,error:authError}=await db.auth.getUser(bearer);
  if(!authError&&authData?.user){
   const {data:profile,error:profileError}=await db.from("profiles").select("role,is_active").eq("id",authData.user.id).maybeSingle();
   if(!profileError&&profile?.role==="admin"&&profile.is_active!==false){
    const projectId=String(body.project_id);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId))return Response.json({error:"ID e projektit nuk është i vlefshëm."},{status:400,headers:corsHeaders});
    const {data:project,error}=await db.from("projects").select("id,name,status,closed_at,contract_id").eq("id",projectId).maybeSingle();
    if(error)return Response.json({error:error.message},{status:500,headers:corsHeaders});
    if(!project)return Response.json({error:"Projekti nuk u gjet."},{status:404,headers:corsHeaders});
    try{const result=await refresh(project);return Response.json({ok:result.status==="ready",processed:1,results:[result]},{headers:corsHeaders});}
    catch(e){const message=String((e as Error)?.message||e);await db.from("evo_project_closeout_state").update({status:"error",last_error:message.slice(0,1000),updated_at:new Date().toISOString()}).eq("project_id",projectId);return Response.json({ok:false,error:message},{status:500,headers:corsHeaders});}
   }
  }
 }
 const token=req.headers.get("x-evo-closeout-token");
 const {data:authorized,error:authError}=await db.rpc("evo_validate_closeout_cron_token",{p_token:token});
 if(authError||authorized!==true)return Response.json({error:"Unauthorized"},{status:401,headers:corsHeaders});
 const {data:projects,error}=await db.from("projects").select("id,name,status,closed_at,contract_id");
 if(error)return Response.json({error:error.message},{status:500,headers:corsHeaders});
 const results=[];
 for(const p of projects||[]){try{const {data:s}=await db.from("evo_project_closeout_state").select("source_revision,refreshed_revision,status").eq("project_id",p.id).maybeSingle();if(!s||(Number(s.source_revision)<=Number(s.refreshed_revision)&&s.status!=="pending"&&s.status!=="error"))continue;results.push(await refresh(p));}catch(e){await db.from("evo_project_closeout_state").update({status:"error",last_error:String((e as Error)?.message||e).slice(0,1000),updated_at:new Date().toISOString()}).eq("project_id",p.id);results.push({project:p.name,error:String((e as Error)?.message||e)});}}
 return Response.json({ok:results.every((x:any)=>!x.error&&x.status!=="review_needed"),processed:results.length,results},{headers:corsHeaders});
});