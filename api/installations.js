const { createClient } = require("@supabase/supabase-js");
const webpush = require("web-push");
const send=(res,status,body)=>res.status(status).json(body);
const clean=(v,max=500)=>String(v??"").trim().slice(0,max);
const crypto=require("crypto");
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const usernameKey=v=>norm(v).replace(/[^a-z0-9]/g,"");
const phoneKey=v=>String(v||"").replace(/\D/g,"");
const findUsernameConflicts=async(db,rows,excludeId=null)=>{
 const usernames=[...new Set(rows.map(row=>clean(row.username,200)).filter(Boolean))];
 if(!usernames.length)return [];
 let query=db.from("evo_installations").select("username,customer_name,phone,identity_key").in("username",usernames);
 if(excludeId)query=query.neq("id",excludeId);
 const {data,error}=await query;if(error)throw error;
 const conflicts=[];
 for(const existing of data||[]){
  const key=usernameKey(existing.username);
  for(const row of rows){
   if(usernameKey(row.username)!==key)continue;
   const sameClient=norm(existing.customer_name)===norm(row.customer_name)&&phoneKey(existing.phone)===phoneKey(row.phone);
   if(!sameClient&&existing.identity_key!==row.identity_key)conflicts.push(row.customer_name+" ("+row.username+")");
  }
 }
 return [...new Set(conflicts)];
};
const identityKey=o=>{
 const name=norm(o.customer_name),area=norm(o.area),address=norm(o.address),phone=String(o.phone||"").replace(/\D/g,"");
 const modem=norm(o.modem_code).replace(/[^a-z0-9]/g,"");
 const ott=norm(o.ott_code).replace(/[^a-z0-9]/g,"");
 const ottUser=norm(o.ott_username).replace(/[^a-z0-9]/g,"");
 const username=norm(o.username).replace(/[^a-z0-9]/g,"");
 const lc=norm(o.lc).replace(/[^a-z0-9]/g,"");
 let identity="";
 // Contract identifiers take precedence over shared customer details.
 if(modem.length>=3||ott.length>=4)identity="contract:modem:"+modem+"|ott:"+ott;
 else if(ottUser.length>=3)identity="contract:ott-user:"+ottUser+"|name:"+name;
 else if(username.length>=3)identity="contract:user:"+username+"|name:"+name;
 else if(lc.length>=3)identity="contract:lc:"+lc+"|name:"+name;
 else if(phone.length>=8&&name.length>=2)identity="person:"+name+"|"+phone;
 else if(name.length>=2&&address.length>=3&&area.length>=2)identity="address:"+name+"|"+address+"|"+area;
 if(!identity){const error=new Error("Ky rresht nuk ka identifikues të mjaftueshëm. Plotëso kodin e modemit, kodin OTT, username, LC ose telefon/adresë të mjaftueshme.");error.code="IDENTITY_REQUIRED";throw error;}
 return crypto.createHash("sha256").update(identity).digest("hex");
};
const prepareRows=(orders,batchId,uid,publishedAt)=>{
 const seen=new Set(),seenOtt=new Set(),seenUsernames=new Map(),rows=[],withinDuplicates=[];
 for(const o of orders){
  const user=clean(o.username||o.ott_username,200)||null;const row={batch_id:batchId||null,customer_name:clean(o.customer_name,200),address:clean(o.address,500),area:clean(o.area,200),phone:clean(o.phone,60),service_type:clean(o.service_type,120)||"Internet + TV",ott_username:user,ott_code:clean(o.ott_code,200)||null,modem_code:clean(o.modem_code,100)||null,lc:clean(o.lc,200)||null,username:user,created_by:uid,published_at:publishedAt||null};
  if(row.customer_name.length<2)throw new Error("Çdo porosi duhet të ketë emrin e klientit.");if(usernameKey(row.username).length<3)throw new Error("Çdo klient duhet të ketë username-in e vet (minimum 3 karaktere).");
  row.identity_key=identityKey(row);
  const ottKey=clean(row.ott_code,200).toUpperCase().replace(/\s+/g,"");
  if(seen.has(row.identity_key)||(ottKey.length>=4&&seenOtt.has(ottKey))){withinDuplicates.push(row.customer_name);continue}
  const userKey=usernameKey(row.username),prior=seenUsernames.get(userKey);if(prior&&(norm(prior.customer_name)!==norm(row.customer_name)||phoneKey(prior.phone)!==phoneKey(row.phone)))throw new Error("Username-i duhet të jetë unik për çdo klient: "+row.username);seenUsernames.set(userKey,row);seen.add(row.identity_key);if(ottKey.length>=4)seenOtt.add(ottKey);rows.push(row);
 }
 return {rows,withinDuplicates};
};

module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"})}
 const url=process.env.VITE_SUPABASE_URL,anon=process.env.VITE_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!secret)return send(res,503,{error:"Konfigurimi i EVO nuk është i plotë."});
 try{
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return send(res,401,{error:"Duhet të jeni të kyçur."});
  const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:auth,error:ae}=await user.auth.getUser(token);if(ae||!auth.user)return send(res,401,{error:"Sesioni nuk është i vlefshëm."});
  const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:profile,error:pe}=await db.from("profiles").select("id,role,is_active,full_name").eq("id",auth.user.id).maybeSingle();
  if(pe||!profile||profile.is_active===false||!["admin","worker"].includes(profile.role))return send(res,403,{error:"Llogaria nuk është aktive."});
  const admin=profile.role==="admin",b=req.body||{},action=clean(b.action,40),uid=auth.user.id;
  if(action==="list"){
   let q=db.from("evo_installations").select("*").order("created_at",{ascending:false});
   if(!admin)q=q.or("status.eq.available,claimed_by.eq."+uid).not("published_at","is",null);
   const orders=[];let page=0,queryError=null;
   while(page<10){
    const {data,error}=await q.range(page*1000,page*1000+999);
    if(error){queryError=error;break}
    orders.push(...(data||[]));
    if(!data||data.length<1000)break;
    page++;
   }
   if(queryError)throw queryError;
   const ids=(orders||[]).map(x=>x.id);
   const [{data:batches,error:be},{data:entries,error:ee},{data:events,error:ve}]=await Promise.all([
    (admin?db.from("evo_installation_batches").select("id,title,source,received_on,created_at,published_at,is_published,project_id,threshold_120_notified_at").order("created_at",{ascending:false}).limit(120):db.from("evo_installation_batches").select("id,title,source,received_on,created_at,published_at,is_published,project_id").eq("is_published",true).order("created_at",{ascending:false}).limit(120)),
    ids.length?db.from("evo_installation_entries").select(admin?"*":"id,installation_id,created_by,entry_type,description,quantity,unit,created_at").in("installation_id",ids).order("created_at"):Promise.resolve({data:[],error:null}),
    admin&&ids.length?db.from("evo_installation_events").select("*").in("installation_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null})
   ]);
   if(be||ee||ve)throw be||ee||ve;
   const workerIds=[...new Set((orders||[]).map(x=>x.claimed_by).filter(Boolean))];
   // Admin-only dispatch roster; workers never receive other workers' profile data.
   const {data:workers,error:we}=admin?await db.from("profiles").select("id,full_name").eq("role","worker").eq("is_active",true).order("full_name"):(workerIds.length?await db.from("profiles").select("id,full_name").in("id",workerIds):{data:[],error:null});if(we)throw we;
   const safeOrders=orders||[];
   const enrichedBatches=(batches||[]).map(batch=>({...batch,installation_count:safeOrders.filter(o=>o.batch_id===batch.id).length}));
   return send(res,200,{orders:safeOrders,batches:enrichedBatches,entries:entries||[],events:events||[],workers:workers||[]});
  }
  if(action==="create_batch"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të krijojë lista."});
   const title=clean(b.title||"Instalimet",160),source=clean(b.source||"Telekomi",120),received=clean(b.received_on,10),projectId=clean(b.project_id,60);
   if(title.length<2||source.length<2||!/^[0-9a-f-]{36}$/i.test(projectId)||(received&&!/^\d{4}-\d{2}-\d{2}$/.test(received)))return send(res,400,{error:"Zgjidh projektin dhe kontrollo të dhënat e listës."});
   const {data,error}=await db.from("evo_installation_batches").insert({title,source,project_id:projectId,received_on:received||undefined,created_by:uid}).select("*").single();if(error)throw error;
   return send(res,201,{batch:data});
  }
  if(action==="check_duplicates"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të kontrollojë listat."});
   const orders=Array.isArray(b.orders)?b.orders:[];
   if(!orders.length||orders.length>300)return send(res,400,{error:"Dërgo 1–300 instalime për kontroll."});
   const prepared=prepareRows(orders,null,uid,null),keys=prepared.rows.map(x=>x.identity_key);const usernameConflicts=await findUsernameConflicts(db,prepared.rows);if(usernameConflicts.length)return send(res,409,{error:"Username-i është përdorur nga klient tjetër: "+usernameConflicts.join(", ")});
   const ottCodes=[...new Set(prepared.rows.map(x=>clean(x.ott_code,200)).filter(x=>x.length>=4))];
   const queries=[];
   if(keys.length)queries.push(db.from("evo_installations").select("id,identity_key,ott_code,customer_name").in("identity_key",keys));
   if(ottCodes.length)queries.push(db.from("evo_installations").select("id,identity_key,ott_code,customer_name").in("ott_code",ottCodes));
   const results=await Promise.all(queries);const err=results.find(x=>x.error);if(err)throw err;
   const existing=[...new Map(results.flatMap(x=>x.data||[]).map(x=>[x.id,x])).values()];
   const oldKeys=new Set(existing.map(x=>x.identity_key));
      const oldOtt=new Set(existing.map(x=>clean(x.ott_code,200).toUpperCase().replace(/\s+/g,"")).filter(x=>x.length>=4));
   const fresh=prepared.rows.filter(x=>!oldKeys.has(x.identity_key)&&!(clean(x.ott_code,200).length>=4&&oldOtt.has(clean(x.ott_code,200).toUpperCase().replace(/\s+/g,""))));
   const duplicateNames=[...prepared.withinDuplicates,...existing.filter(x=>prepared.rows.some(row=>row.identity_key===x.identity_key||(row.ott_code&&row.ott_code===x.ott_code))).map(x=>x.customer_name)];
   return send(res,200,{total:orders.length,new_count:fresh.length,duplicate_count:orders.length-fresh.length,duplicate_names:[...new Set(duplicateNames)]});
  }
  if(action==="add_orders"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të shtojë instalime."});
   const batchId=clean(b.batch_id,60),orders=Array.isArray(b.orders)?b.orders:[];
   if(!/^[0-9a-f-]{36}$/i.test(batchId)||!orders.length||orders.length>300)return send(res,400,{error:"Zgjidh listën dhe dërgo 1–300 instalime."});
   const {data:batch,error:be}=await db.from("evo_installation_batches").select("id,is_published").eq("id",batchId).maybeSingle();if(be)throw be;if(!batch)return send(res,404,{error:"Lista nuk u gjet."});
   const publishedAt=batch.is_published?new Date().toISOString():null;
   const prepared=prepareRows(orders,batchId,uid,publishedAt),keys=prepared.rows.map(x=>x.identity_key);const usernameConflicts=await findUsernameConflicts(db,prepared.rows);if(usernameConflicts.length)return send(res,409,{error:"Username-i është përdorur nga klient tjetër: "+usernameConflicts.join(", ")});
   const ottCodes=[...new Set(prepared.rows.map(x=>clean(x.ott_code,200)).filter(x=>x.length>=4))];
   const queries=[];
   if(keys.length)queries.push(db.from("evo_installations").select("id,identity_key,ott_code,customer_name").in("identity_key",keys));
   if(ottCodes.length)queries.push(db.from("evo_installations").select("id,identity_key,ott_code,customer_name").in("ott_code",ottCodes));
   const results=await Promise.all(queries);const err=results.find(x=>x.error);if(err)throw err;
   const existing=[...new Map(results.flatMap(x=>x.data||[]).map(x=>[x.id,x])).values()];
   const existingKeys=new Set(existing.map(x=>x.identity_key));
      const existingOtt=new Set(existing.map(x=>clean(x.ott_code,200).toUpperCase().replace(/\s+/g,"")).filter(x=>x.length>=4));
   const fresh=prepared.rows.filter(x=>!existingKeys.has(x.identity_key)&&!(clean(x.ott_code,200).length>=4&&existingOtt.has(clean(x.ott_code,200).toUpperCase().replace(/\s+/g,""))));
   let inserted=[];
   if(fresh.length){
    const {data,error}=await db.from("evo_installations").upsert(fresh,{onConflict:"identity_key",ignoreDuplicates:true}).select("id,customer_name");
    if(error)throw error;inserted=data||[];
   }
   const skipped=orders.length-inserted.length;
   return send(res,201,{inserted:inserted.length,skipped,duplicate_names:[...prepared.withinDuplicates,...(existing||[]).map(x=>x.customer_name)],orders:inserted});
  }
  if(action==="publish"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të publikojë instalimet."});
   const id=clean(b.batch_id,60);const {data:batch,error:be}=await db.from("evo_installation_batches").select("id,is_published").eq("id",id).maybeSingle();if(be)throw be;if(!batch)return send(res,404,{error:"Lista nuk u gjet."});
   const {data:publishedCount,error:publishError}=await db.rpc("evo_publish_installation_batch",{p_batch_id:id,p_admin_id:uid});if(publishError)throw publishError;
   const published=Number(publishedCount)||0;
   let sent=0,failed=0;
   if(published&&process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);
    if(!we&&workers?.length){
     const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",workers.map(w=>w.id));
     if(!se)for(const sub of (subs||[])){try{await webpush.sendNotification(sub.subscription,JSON.stringify({title:"EVO – Instalime të reja",body:published+" porosi të reja nga Telekomi janë publikuar.",url:"/?page=installations",tag:"evo-installations-"+id}));sent++}catch(err){failed++;if(err.statusCode===404||err.statusCode===410)await db.from("push_subscriptions").delete().eq("id",sub.id)}}
    }
   }
   return send(res,200,{published:published,sent,failed});
  }
  if(action==="update_order"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të ndryshojë instalimin."});
   const id=clean(b.installation_id,60);
   if(!/^[0-9a-f-]{36}$/i.test(id))return send(res,400,{error:"Instalimi nuk është i vlefshëm."});
   const next={customer_name:clean(b.customer_name,200),area:clean(b.area,200),address:clean(b.address,500),phone:clean(b.phone,60),service_type:clean(b.service_type,120)||"Internet + TV",modem_code:clean(b.modem_code,100)||null,ott_username:clean(b.username||b.ott_username,200)||null,ott_code:clean(b.ott_code,200)||null,lc:clean(b.lc,200)||null,username:clean(b.username||b.ott_username,200)||null};
   if(next.customer_name.length<2)return send(res,400,{error:"Emri i klientit duhet të ketë së paku 2 karaktere."});if(usernameKey(next.username).length<3)return send(res,400,{error:"Çdo klient duhet të ketë username-in e vet (minimum 3 karaktere)."});const usernameConflicts=await findUsernameConflicts(db,[next],id);if(usernameConflicts.length)return send(res,409,{error:"Username-i është përdorur nga klient tjetër: "+usernameConflicts.join(", ")});
   const nextIdentity=identityKey(next);
   const {data:updated,error}=await db.rpc("evo_admin_edit_installation",{
    p_installation_id:id,p_admin_id:uid,p_customer_name:next.customer_name,p_area:next.area,
    p_address:next.address,p_phone:next.phone,p_modem_code:next.modem_code,
    p_ott_username:next.ott_username,p_ott_code:next.ott_code,p_identity_key:nextIdentity,
    p_external_order_no:null,p_service_type:next.service_type,p_lc:next.lc,p_username:next.username
   });
   if(error)return send(res,error.message?.includes("identifikojnë")?409:400,{error:error.message||"Ndryshimi nuk u ruajt."});
   return send(res,200,{order:updated,history_saved:true});
  }
  if(action==="release"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund ta lirojë instalimin."});
   const id=clean(b.installation_id,60);
   if(!/^[0-9a-f-]{36}$/i.test(id))return send(res,400,{error:"Instalimi nuk është i vlefshëm."});
   const {data:updated,error}=await db.rpc("evo_release_installation",{p_installation_id:id,p_admin_id:uid,p_note:clean(b.note,1000)});
   if(error)return send(res,409,{error:error.message||"Instalimi nuk u lirua."});
   return send(res,200,{order:updated,status:"available"});
  }
  if(action==="claim"){
   if(admin||profile.role!=="worker")return send(res,403,{error:"Vetëm punëtori mund të marrë instalimin."});
   const id=clean(b.installation_id,60);if(!/^[0-9a-f-]{36}$/i.test(id))return send(res,400,{error:"Instalimi nuk është i vlefshëm."});
   const {data,error}=await db.rpc("evo_claim_installation",{p_installation_id:id,p_worker_id:uid});if(error)return send(res,409,{error:error.message||"Porosia u mor nga një punëtor tjetër."});
   return send(res,200,{order:data});
  }
  if(action==="update_status"){
   if(profile.role!=="worker")return send(res,403,{error:"Vetëm punëtori mund ta ndryshojë statusin."});
   const id=clean(b.installation_id,60),next=clean(b.status,30),comment=clean(b.comment,4000);
   if(!/^[0-9a-f-]{36}$/i.test(id)||!["in_progress","completed","not_possible"].includes(next))return send(res,400,{error:"Statusi nuk është i vlefshëm."});
   if(next==="not_possible"&&!comment)return send(res,400,{error:"Shkruaj arsyen pse instalimi nuk bëhet."});
   const {data:updated,error:ue}=await db.rpc("evo_update_installation_status",{p_installation_id:id,p_worker_id:uid,p_status:next,p_comment:comment});if(ue)return send(res,409,{error:ue.message||"Statusi nuk u ndryshua."});
   return send(res,200,{order:updated});
  }
  if(action==="add_entry"){
   const id=clean(b.installation_id,60),description=clean(b.description,300),unit=clean(b.unit||"copë",40),entryType=clean(b.entry_type||"material",20),quantity=Number(b.quantity),amount=b.amount==null||b.amount===""?null:Number(b.amount);
   if(!/^[0-9a-f-]{36}$/i.test(id)||description.length<2||!Number.isFinite(quantity)||quantity<=0||!["material","expense","work"].includes(entryType)||(amount!==null&&(!Number.isFinite(amount)||amount<0)))return send(res,400,{error:"Pozicioni ose shpenzimi nuk është i vlefshëm."});
   const {data:order,error:oe}=await db.from("evo_installations").select("id,claimed_by,status").eq("id",id).maybeSingle();if(oe)throw oe;if(!order||(!admin&&order.claimed_by!==uid)||(!admin&&["completed","not_possible"].includes(order.status)))return send(res,403,{error:"Nuk ke leje për këtë instalim."});
   const {data,error}=await db.from("evo_installation_entries").insert({installation_id:id,created_by:uid,entry_type:entryType,description,quantity,unit,amount:admin?amount:null}).select(admin?"*":"id,installation_id,created_by,entry_type,description,quantity,unit,created_at").single();if(error)throw error;
   return send(res,201,{entry:data});
  }
  if(action==="reopen"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të rihapë porosinë."});
   const id=clean(b.installation_id,60);if(!/^[0-9a-f-]{36}$/i.test(id))return send(res,400,{error:"Porosia nuk është e vlefshme."});
   const {data:updated,error}=await db.rpc("evo_reopen_installation",{p_installation_id:id,p_admin_id:uid});if(error)return send(res,409,{error:error.message||"Porosia nuk u rihap."});
   return send(res,200,{order:updated});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO installations]",{message:e?.message,code:e?.code});return send(res,e?.code==="IDENTITY_REQUIRED"?400:500,{error:e?.code==="IDENTITY_REQUIRED"?e.message:"Veprimi me instalimet dështoi. Të dhënat ekzistuese nuk u prekën."})}
};
