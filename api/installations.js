const { createClient } = require("@supabase/supabase-js");
const webpush = require("web-push");
const send=(res,status,body)=>res.status(status).json(body);
const clean=(v,max=500)=>String(v??"").trim().slice(0,max);
const crypto=require("crypto");
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const identityKey=o=>{
 const name=norm(o.customer_name),area=norm(o.area),address=norm(o.address),phone=String(o.phone||"").replace(/\D/g,"");
 const ott=norm(o.ott_code).replace(/[^a-z0-9]/g,"");
 const usernames=String(o.ott_username||"").split(",").map(norm).filter(Boolean).sort();
 let identity="";
 const orderNo=norm(o.external_order_no).replace(/[^a-z0-9]/g,"");
 if(phone.length>=8&&name.length>=2)identity="person:"+name+"|"+phone;
 else if(ott.length>=4)identity="ott:"+ott;
 else if(orderNo.length>=4)identity="order:"+orderNo;
 else if(name.length>=2&&address.length>=3)identity="address:"+name+"|"+address+"|"+area;
 else if(name.length>=2&&usernames.length)identity="user:"+name+"|"+usernames.slice().sort().join("|");
 // Do not reject a valid named row just because OCR missed its phone and no stable secondary identifier exists.
 // Such rows remain separate and require director review; automatic duplicate detection is intentionally skipped.
 if(!identity)identity="review:"+crypto.randomUUID();
 return crypto.createHash("sha256").update(identity).digest("hex");
};
const prepareRows=(orders,batchId,uid,publishedAt)=>{
 const seen=new Set(),rows=[],withinDuplicates=[];
 for(const o of orders){
  const row={batch_id:batchId||null,external_order_no:clean(o.external_order_no,100)||null,customer_name:clean(o.customer_name,200),address:clean(o.address,500),area:clean(o.area,200),phone:clean(o.phone,60),service_type:clean(o.service_type||"Internet + TV",80),ott_username:clean(o.ott_username,200)||null,ott_code:clean(o.ott_code,200)||null,modem_code:clean(o.modem_code,100)||null,created_by:uid,published_at:publishedAt||null};
  if(row.customer_name.length<2)throw new Error("Çdo porosi duhet të ketë emrin e klientit.");
  row.identity_key=identityKey(row);
  if(seen.has(row.identity_key)){withinDuplicates.push(row.customer_name);continue}
  seen.add(row.identity_key);rows.push(row);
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
    db.from("evo_installation_batches").select("id,title,source,received_on,created_at,published_at,is_published").order("created_at",{ascending:false}).limit(120),
    ids.length?db.from("evo_installation_entries").select("*").in("installation_id",ids).order("created_at"):Promise.resolve({data:[],error:null}),
    admin&&ids.length?db.from("evo_installation_events").select("*").in("installation_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null})
   ]);
   if(be||ee||ve)throw be||ee||ve;
   const workerIds=[...new Set((orders||[]).map(x=>x.claimed_by).filter(Boolean))];
   const {data:workers,error:we}=workerIds.length?await db.from("profiles").select("id,full_name").in("id",workerIds):{data:[],error:null};if(we)throw we;
   const safeOrders=(orders||[]).map(x=>{if(admin||x.claimed_by===uid)return x;const {ott_username,ott_code,...safe}=x;return {...safe,ott_username:null,ott_code:null}});
   return send(res,200,{orders:safeOrders,batches:batches||[],entries:entries||[],events:events||[],workers:workers||[]});
  }
  if(action==="create_batch"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të krijojë lista."});
   const title=clean(b.title||"Instalimet e ditës",160),source=clean(b.source||"Telekomi",120),received=clean(b.received_on,10);
   if(title.length<2||source.length<2||(received&&!/^\d{4}-\d{2}-\d{2}$/.test(received)))return send(res,400,{error:"Të dhënat e listës nuk janë të vlefshme."});
   const {data,error}=await db.from("evo_installation_batches").insert({title,source,received_on:received||undefined,created_by:uid}).select("*").single();if(error)throw error;
   return send(res,201,{batch:data});
  }
  if(action==="check_duplicates"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të kontrollojë listat."});
   const orders=Array.isArray(b.orders)?b.orders:[];
   if(!orders.length||orders.length>300)return send(res,400,{error:"Dërgo 1–300 instalime për kontroll."});
   const prepared=prepareRows(orders,null,uid,null),keys=prepared.rows.map(x=>x.identity_key);
   const {data:existing,error}=await db.from("evo_installations").select("identity_key,customer_name").in("identity_key",keys);if(error)throw error;
   const oldKeys=new Set((existing||[]).map(x=>x.identity_key));
   const duplicate_count=prepared.withinDuplicates.length+(existing||[]).length;
   return send(res,200,{total:orders.length,new_count:prepared.rows.filter(x=>!oldKeys.has(x.identity_key)).length,duplicate_count,duplicate_names:[...prepared.withinDuplicates,...(existing||[]).map(x=>x.customer_name)]});
  }
  if(action==="add_orders"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të shtojë instalime."});
   const batchId=clean(b.batch_id,60),orders=Array.isArray(b.orders)?b.orders:[];
   if(!/^[0-9a-f-]{36}$/i.test(batchId)||!orders.length||orders.length>300)return send(res,400,{error:"Zgjidh listën dhe dërgo 1–300 instalime."});
   const {data:batch,error:be}=await db.from("evo_installation_batches").select("id,is_published").eq("id",batchId).maybeSingle();if(be)throw be;if(!batch)return send(res,404,{error:"Lista nuk u gjet."});
   const publishedAt=batch.is_published?new Date().toISOString():null;
   const prepared=prepareRows(orders,batchId,uid,publishedAt),keys=prepared.rows.map(x=>x.identity_key);
   const {data:existing,error:xe}=await db.from("evo_installations").select("identity_key,customer_name").in("identity_key",keys);if(xe)throw xe;
   const existingKeys=new Set((existing||[]).map(x=>x.identity_key));
   const fresh=prepared.rows.filter(x=>!existingKeys.has(x.identity_key));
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
   const now=new Date().toISOString();
   const {data:orders,error:oe}=await db.from("evo_installations").update({published_at:now,updated_at:now}).eq("batch_id",id).is("published_at",null).select("id");if(oe)throw oe;
   const {error:ue}=await db.from("evo_installation_batches").update({is_published:true,published_at:now}).eq("id",id);if(ue)throw ue;
   let sent=0,failed=0;
   if((orders||[]).length&&process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){
    webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {data:workers,error:we}=await db.from("profiles").select("id").eq("role","worker").eq("is_active",true);
    if(!we&&workers?.length){
     const {data:subs,error:se}=await db.from("push_subscriptions").select("id,user_id,subscription").in("user_id",workers.map(w=>w.id));
     if(!se)for(const sub of (subs||[])){try{await webpush.sendNotification(sub.subscription,JSON.stringify({title:"EVO – Instalime të reja",body:(orders.length)+" porosi të reja nga Telekomi janë publikuar.",url:"/?page=installations",tag:"evo-installations-"+id}));sent++}catch(err){failed++;if(err.statusCode===404||err.statusCode===410)await db.from("push_subscriptions").delete().eq("id",sub.id)}}
    }
   }
   return send(res,200,{published:orders?.length||0,sent,failed});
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
   const {data:row,error:re}=await db.from("evo_installations").select("id,status,claimed_by").eq("id",id).maybeSingle();if(re)throw re;if(!row||row.claimed_by!==uid)return send(res,403,{error:"Ky instalim nuk është marrë nga llogaria jote."});
   if(["completed","not_possible"].includes(row.status))return send(res,409,{error:"Instalimi është mbyllur. Kontakto administratorin për rihapje."});
   if(next==="not_possible"&&!comment)return send(res,400,{error:"Shkruaj arsyen pse instalimi nuk bëhet."});
   const now=new Date().toISOString(),patch={status:next,comment,updated_at:now,completed_at:["completed","not_possible"].includes(next)?now:null};
   const {data:updated,error:ue}=await db.from("evo_installations").update(patch).eq("id",id).eq("claimed_by",uid).in("status",["claimed","in_progress"]).select("*").maybeSingle();if(ue)throw ue;if(!updated)return send(res,409,{error:"Statusi ndryshoi në një pajisje tjetër. Rifresko."});
   const {error:ve}=await db.from("evo_installation_events").insert({installation_id:id,actor_id:uid,event_type:"status_changed",old_status:row.status,new_status:next,comment});if(ve)throw ve;
   return send(res,200,{order:updated});
  }
  if(action==="add_entry"){
   const id=clean(b.installation_id,60),description=clean(b.description,300),unit=clean(b.unit||"copë",40),entryType=clean(b.entry_type||"material",20),quantity=Number(b.quantity),amount=b.amount==null||b.amount===""?null:Number(b.amount);
   if(!/^[0-9a-f-]{36}$/i.test(id)||description.length<2||!Number.isFinite(quantity)||quantity<=0||!["material","expense","work"].includes(entryType)||(amount!==null&&(!Number.isFinite(amount)||amount<0)))return send(res,400,{error:"Pozicioni ose shpenzimi nuk është i vlefshëm."});
   const {data:order,error:oe}=await db.from("evo_installations").select("id,claimed_by,status").eq("id",id).maybeSingle();if(oe)throw oe;if(!order||(!admin&&order.claimed_by!==uid)||(!admin&&["completed","not_possible"].includes(order.status)))return send(res,403,{error:"Nuk ke leje për këtë instalim."});
   const {data,error}=await db.from("evo_installation_entries").insert({installation_id:id,created_by:uid,entry_type:entryType,description,quantity,unit,amount}).select("*").single();if(error)throw error;
   return send(res,201,{entry:data});
  }
  if(action==="reopen"){
   if(!admin)return send(res,403,{error:"Vetëm drejtori mund të rihapë porosinë."});
   const id=clean(b.installation_id,60);const {data:row,error:re}=await db.from("evo_installations").select("id,status").eq("id",id).maybeSingle();if(re)throw re;if(!row)return send(res,404,{error:"Porosia nuk u gjet."});
   const {data:updated,error}=await db.from("evo_installations").update({status:"available",claimed_by:null,claimed_at:null,completed_at:null,comment:"",updated_at:new Date().toISOString()}).eq("id",id).select("*").single();if(error)throw error;
   const {error:ve}=await db.from("evo_installation_events").insert({installation_id:id,actor_id:uid,event_type:"reopened",old_status:row.status,new_status:"available"});if(ve)throw ve;
   return send(res,200,{order:updated});
  }
  return send(res,400,{error:"Veprimi nuk njihet."});
 }catch(e){console.error("[EVO installations]",{message:e?.message,code:e?.code});return send(res,e?.code==="IDENTITY_REQUIRED"?400:500,{error:e?.code==="IDENTITY_REQUIRED"?e.message:"Veprimi me instalimet dështoi. Të dhënat ekzistuese nuk u prekën."})}
};
