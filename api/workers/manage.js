const { createClient } = require("@supabase/supabase-js");
const { randomUUID } = require("crypto");

function supabaseFetch(timeoutMs) {
  return (input, init = {}) => fetch(input, {
    ...init,
    signal: init.signal || AbortSignal.timeout(timeoutMs)
  });
}

function applyMobileCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  res.setHeader("Access-Control-Max-Age", "86400");
}

module.exports = async function handler(req, res) {
  applyMobileCors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "no-store");
  const url=process.env.VITE_SUPABASE_URL;
  const key=process.env.VITE_SUPABASE_ANON_KEY;
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!url||!key) return res.status(503).json({error:"Konfigurimi publik i Supabase në Vercel nuk është i plotë."});
  const body=req.body||{};
  if(!body.action){
    const legacy=new URL(req.url||"/","http://localhost").searchParams.get("legacy");
    if(legacy==="list")body.action="list_workers";
    if(legacy==="invite")body.action="invite_worker";
  }
  try {
    if(req.method==="POST" && body.action==="login") {
      if(!secret) return res.status(503).json({error:"Shërbimi i hyrjes nuk është konfiguruar."});
      const identity=String(body.identity||"").trim().replace(/\s+/g," ");
      const password=String(body.password||"");
      if(!identity||!password) return res.status(400).json({error:"Plotëso emrin/emailin dhe fjalëkalimin."});
      let email=identity.toLowerCase();
      if(!identity.includes("@")) {
        const adminClient=createClient(url,secret,{global:{fetch:supabaseFetch(18000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
        const {data:matches,error:lookupError}=await adminClient.from("profiles")
          .select("email,is_active,role")
          .ilike("full_name",identity)
          .in("role",["admin","worker"])
          .limit(2);
        if(lookupError) {
          console.error("[EVO login profile lookup]",{code:lookupError.code,message:lookupError.message});
          return res.status(500).json({error:"Nuk u verifikua emri në databazë. Provo përsëri.",diagnostic_code:lookupError.code||"PROFILE_LOOKUP"});
        }
        if(!matches||matches.length!==1||matches[0].is_active===false||!matches[0].email) {
          return res.status(401).json({error:"Emri ose fjalëkalimi nuk përputhet me llogarinë."});
        }
        email=String(matches[0].email).trim().toLowerCase();
      }
      const loginClient=createClient(url,key,{
        global:{fetch:supabaseFetch(12000)},
        auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}
      });
      const loginStartedAt=Date.now();
      let loginData=null,loginError=null;
      try {
        const result=await loginClient.auth.signInWithPassword({email,password});
        loginData=result.data;loginError=result.error;
      } catch(authRequestError) {
        console.error("[EVO login auth request failed]",{name:authRequestError?.name||"Error",message:authRequestError?.message||String(authRequestError),elapsedMs:Date.now()-loginStartedAt});
        return res.status(503).json({error:"Shërbimi i autentikimit nuk u përgjigj. Provo përsëri pas pak."});
      }
      if(loginError||!loginData?.session) {
        console.warn("[EVO login rejected]",{code:loginError?.code||loginError?.status||"NO_SESSION",message:loginError?.message||"Auth returned no session"});
        return res.status(401).json({error:"Emri/emaili ose fjalëkalimi nuk përputhet me llogarinë."});
      }
      return res.status(200).json({session:loginData.session});
    }
    const token=(req.headers.authorization||"").replace(/^Bearer /,"");
    if(!token) return res.status(401).json({error:"Duhet të jeni të kyçur."});
    const userClient=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token},fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:userData,error:userError}=await userClient.auth.getUser(token);
    if(userError||!userData.user) return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
    if(body.action==="get_my_profile") {
      // The JWT is verified above with Supabase Auth. Use the server-side
      // service-role client for the profile lookup so login is not blocked by
      // client-role table grants or RLS policy configuration.
      if(!secret) return res.status(503).json({error:"Mungon SUPABASE_SERVICE_ROLE_KEY në Vercel."});
      const profileClient=createClient(url,secret,{global:{fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
      const {data:profile,error:profileError}=await profileClient.from("profiles").select("*").eq("id",userData.user.id).maybeSingle();
      if(profileError) {
        console.error("[ENMS get_my_profile]",{code:profileError.code,message:profileError.message,details:profileError.details,hint:profileError.hint});
        return res.status(500).json({error:"Profili nuk u lexua: "+profileError.message,diagnostic_code:profileError.code||"UNKNOWN"});
      }
      if(!profile) return res.status(404).json({error:"Nuk ekziston profili për këtë llogari."});
      if(profile.is_active===false) return res.status(403).json({error:"Kjo llogari është çaktivizuar."});
      if(!["admin","worker"].includes(profile.role)) return res.status(403).json({error:"Roli i llogarisë nuk është i vlefshëm."});
      if(profile.role==="worker"){
        const safeProfile={id:profile.id,full_name:profile.full_name,role:profile.role,is_active:profile.is_active,phone:profile.phone,created_at:profile.created_at};
        return res.status(200).json({profile:safeProfile});
      }
      return res.status(200).json({profile});
    }
    if(!secret) return res.status(503).json({error:"Mungon çelësi server-side i Supabase në Vercel."});
    const admin=createClient(url,secret,{global:{fetch:supabaseFetch(12000)},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:profile,error:profileError}=await admin.from("profiles").select("*").eq("id",userData.user.id).maybeSingle();
    if(profileError||!profile||profile.role!=="admin"||profile.is_active===false) return res.status(403).json({error:"Autorizimi i administratorit dështoi: "+(profileError?.message||"Profili nuk është administrator aktiv.")});
    if(req.method!=="POST") {res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
    if(body.action==="list_workers") {
      // Read profiles and Auth users concurrently. Keep Auth metadata fallback so
      // worker accounts remain visible even when a profile role is unsynchronized.
      const [{data:profiles,error:profileListError},{data:authData,error:authListError}]=await Promise.all([
        admin.from("profiles").select("id,email,full_name,role,is_active,created_at").order("full_name",{ascending:true}),
        admin.auth.admin.listUsers({page:1,perPage:1000})
      ]);
      if(profileListError) {
        console.error("[EVO list_workers profiles]",{code:profileListError.code,message:profileListError.message});
        return res.status(500).json({error:"Lista e profileve nuk u lexua: "+profileListError.message,diagnostic_code:profileListError.code||"UNKNOWN"});
      }
      if(authListError) {
        console.error("[EVO list_workers auth]",{message:authListError.message});
        return res.status(500).json({error:"Llogaritë e punëtorëve nuk u lexuan: "+authListError.message});
      }
      const byId=new Map((profiles||[]).map(p=>[p.id,p]));
      const workerMap=new Map();
      for(const u of (authData?.users||[])) {
        if(u.id===userData.user.id) continue;
        const p=byId.get(u.id);
        const authRole=String(u.app_metadata?.role||u.user_metadata?.role||"").trim().toLowerCase();
        const profileRole=String(p?.role||"").trim().toLowerCase();
        if(profileRole!=="worker"&&authRole!=="worker") continue;
        workerMap.set(u.id,{
          ...(p||{}),
          id:u.id,
          email:p?.email||u.email||"",
          full_name:p?.full_name||u.user_metadata?.full_name||u.user_metadata?.name||"",
          role:"worker",
          is_active:p?.is_active!==false,
          created_at:p?.created_at||u.created_at
        });
      }
      // Also retain worker profiles whose Auth row is not returned in this page.
      for(const p of (profiles||[])) {
        if(p.id!==userData.user.id&&String(p.role||"").trim().toLowerCase()==="worker"&&!workerMap.has(p.id)) {
          workerMap.set(p.id,{...p,role:"worker"});
        }
      }
      const workers=[...workerMap.values()].sort((a,b)=>String(a.full_name||"").localeCompare(String(b.full_name||""),"sq"));
      return res.status(200).json({workers,worker_count:workers.length,profile_count:(profiles||[]).length,source:"profiles+auth"});
    }
    if(body.action==="invite_worker") {
      const email=String(body.email||"").trim().toLowerCase(),fullName=String(body.full_name||"").trim(),phone=String(body.phone||"").trim();
      if(!email||!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)||!fullName)return res.status(400).json({error:"Emri dhe emaili i vlefshëm janë të detyrueshëm."});
      const {count:workerCount,error:countError}=await admin.from("profiles").select("id",{count:"exact",head:true}).eq("role","worker");
      if(countError)return res.status(500).json({error:"Nuk mund të verifikohet kufiri i llogarive të punëtorëve."});
      if((workerCount||0)>=20)return res.status(409).json({error:"Është arritur kufiri fillestar prej 20 llogarive të punëtorëve."});
      const {data:invitedUser,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name:fullName,phone}});
      if(inviteError){const status=/already|exists|registered/i.test(inviteError.message)?409:400;return res.status(status).json({error:inviteError.message});}
      return res.status(200).json({ok:true,user_id:invitedUser.user?.id||null,email:invitedUser.user?.email||email});
    }
    if(body.action==="create") {
      const name=String(body.full_name||"").trim(), password=String(body.password||"");
      if(name.length<2||password.length<8) return res.status(400).json({error:"Emri është i detyrueshëm dhe fjalëkalimi duhet të ketë së paku 8 karaktere."});
      const {data:existing,error:findError}=await admin.from("profiles").select("id").ilike("full_name",name).eq("role","worker").limit(1);
      if(findError) { console.error("[ENMS worker-create name-check]", { code: findError.code, message: findError.message, details: findError.details, hint: findError.hint }); return res.status(500).json({error:"Verifikimi i emrit dështoi në databazë.", diagnostic_code:findError.code||"UNKNOWN", diagnostic_message:findError.message||"Pa detaje nga Supabase."}); }
      if(existing&&existing.length) return res.status(409).json({error:"Ekziston tashmë një llogari me këtë emër. Përdor një emër dallues."});
      const {count:workerCount,error:countError}=await admin
        .from("profiles")
        .select("id",{count:"exact",head:true})
        .eq("role","worker");
      if(countError) return res.status(500).json({error:"Nuk mund të verifikohet kufiri i llogarive të punëtorëve."});
      if((workerCount||0)>=20) return res.status(409).json({error:"Është arritur kufiri fillestar prej 20 llogarive të punëtorëve."});

      const email="worker-"+randomUUID()+"@enms.evonetwork.local";
      const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:name,role:"worker"}});
      if(error) {
        console.error("[ENMS worker-create auth failed]",{code:error.code||"AUTH_CREATE",message:error.message||"Unknown Auth error"});
        return res.status(400).json({error:"Llogaria nuk u krijua në Auth: "+error.message,diagnostic_code:error.code||"AUTH_CREATE"});
      }
      const createdUser=data?.user;
      if(!createdUser?.id){
        return res.status(500).json({error:"Supabase Auth nuk ktheu identifikuesin e llogarisë së krijuar."});
      }
      // Supabase's on_auth_user_created trigger may already have inserted the
      // profile. Upsert by Auth UUID makes both trigger and no-trigger setups safe.
      const {error:profileInsertError}=await admin.from("profiles").upsert({
        id:createdUser.id,
        email:createdUser.email||email,
        full_name:name,
        role:"worker",
        is_active:true
      },{onConflict:"id"});
      if(profileInsertError){
        console.error("[ENMS worker-create profile upsert failed]",{
          code:profileInsertError.code||"UNKNOWN",
          message:profileInsertError.message||"No database message",
          details:profileInsertError.details||null,
          hint:profileInsertError.hint||null,
          userId:createdUser.id
        });
        const rollback=await admin.auth.admin.deleteUser(createdUser.id);
        if(rollback.error) console.error("[ENMS worker-create rollback failed]",{
          message:rollback.error.message,
          userId:createdUser.id
        });
        return res.status(500).json({
          error:"Llogaria nuk u ruajt në profilin e punëtorit: "+(profileInsertError.message||"Gabim i panjohur nga databaza."),
          diagnostic_code:profileInsertError.code||"UNKNOWN",
          diagnostic_message:profileInsertError.details||profileInsertError.hint||"",
          rollback_ok:!rollback.error
        });
      }
      const {data:verifiedProfile,error:verifyError}=await admin.from("profiles")
        .select("id,email,full_name,role,is_active").eq("id",createdUser.id).maybeSingle();
      if(verifyError||!verifiedProfile||verifiedProfile.role!=="worker"||verifiedProfile.is_active===false){
        console.error("[ENMS worker-create verification failed]",{code:verifyError?.code||"PROFILE_VERIFY",message:verifyError?.message||"Worker profile missing or invalid",userId:createdUser.id});
        const rollback=await admin.auth.admin.deleteUser(createdUser.id);
        return res.status(500).json({
          error:"Llogaria u krijua në Auth, por profili i punëtorit nuk u verifikua. Krijimi u anulua.",
          diagnostic_code:verifyError?.code||"PROFILE_VERIFY",
          rollback_ok:!rollback.error
        });
      }
      return res.status(200).json({ok:true,user_id:createdUser.id,worker:verifiedProfile});
    }
    if(body.action==="update_worker") {
      const id=String(body.user_id||""),name=String(body.full_name||"").trim();
      if(!id||name.length<2) return res.status(400).json({error:"Emri duhet të ketë së paku 2 karaktere."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {data:duplicates,error:duplicateError}=await admin.from("profiles").select("id").ilike("full_name",name).neq("id",id).limit(1);
      if(duplicateError) return res.status(500).json({error:"Nuk u verifikua emri i ri."});
      if(duplicates&&duplicates.length) return res.status(409).json({error:"Ekziston tashmë një punëtor me këtë emër."});
      const {data:updated,error}=await admin.from("profiles").update({full_name:name}).eq("id",id)
        .select("id,full_name,role,is_active").maybeSingle();
      if(error) return res.status(400).json({error:"Emri nuk u ndryshua: "+error.message,diagnostic_code:error.code||"PROFILE_UPDATE"});
      if(!updated) return res.status(409).json({error:"Punëtori nuk u ndryshua. Rifresko listën dhe provo përsëri."});
      return res.status(200).json({ok:true,worker:updated});
    }
    if(body.action==="toggle_worker") {
      const id=String(body.user_id||""),is_active=body.is_active===true;
      if(!id) return res.status(400).json({error:"Punëtori nuk u identifikua."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {data:targetState,error:stateError}=await admin.from("profiles").select("is_active").eq("id",id).maybeSingle();
      if(stateError||!targetState) return res.status(404).json({error:"Gjendja e llogarisë nuk u verifikua."});
      const previousActive=targetState.is_active!==false;
      const {data:updated,error}=await admin.from("profiles").update({is_active}).eq("id",id)
        .select("id,full_name,role,is_active").maybeSingle();
      if(error) return res.status(400).json({error:"Statusi nuk u ndryshua: "+error.message,diagnostic_code:error.code||"PROFILE_STATUS"});
      if(!updated) return res.status(409).json({error:"Statusi i punëtorit nuk u ndryshua. Rifresko listën."});
      // Also revoke existing Auth sessions when disabling an account, and
      // remove the ban only after an explicit admin reactivation.
      const {error:authStatusError}=await admin.auth.admin.updateUserById(id,{ban_duration:is_active?"none":"876000h"});
      if(authStatusError){
        await admin.from("profiles").update({is_active:previousActive}).eq("id",id);
        console.error("[EVO worker auth status sync]",{code:authStatusError.code||"AUTH_STATUS",message:authStatusError.message,userId:id});
        return res.status(502).json({error:"Statusi i profilit u kthye në gjendjen e mëparshme sepse Auth nuk konfirmoi bllokimin/riaktivizimin."});
      }
      return res.status(200).json({ok:true,worker:updated,auth_access:is_active?"restored":"revoked"});
    }
    if(body.action==="set_report_item_price") {
      const itemId=String(body.item_id||"");
      const price=Number(body.unit_price);
      if(!itemId||!Number.isFinite(price)||price<0||price>1000000) return res.status(400).json({error:"Çmimi duhet të jetë numër i vlefshëm dhe jo negativ."});
      const {data:item,error:itemError}=await admin.from("work_report_items").select("id,report_id,unit_price").eq("id",itemId).maybeSingle();
      if(itemError||!item) return res.status(404).json({error:"Pozicioni i raportit nuk u gjet."});
      if(item.unit_price!==null) return res.status(409).json({error:"Ky pozicion tashmë ka çmim historik. Nuk lejohet mbishkrimi."});
      const {data:updated,error:updateError}=await admin.from("work_report_items").update({unit_price:price}).eq("id",itemId).is("unit_price",null).select("id,unit_price").maybeSingle();
      if(updateError) return res.status(400).json({error:"Çmimi i raportit nuk u ruajt: "+updateError.message});
      if(!updated) return res.status(409).json({error:"Pozicioni u ndryshua njëkohësisht. Rifresko raportin."});
      return res.status(200).json({ok:true,item:updated,scope:"report_item_only"});
    }
    if(body.action==="review_report") {
      const id=String(body.report_id||""),status=String(body.status||""),note=String(body.note||"").slice(0,2000);
      if(!id||!["approved","rejected"].includes(status)) return res.status(400).json({error:"Të dhënat e miratimit nuk janë të vlefshme."});
      if(status==="rejected"&&!note.trim()) return res.status(400).json({error:"Shkruaj arsyen e refuzimit."});
      const {data:report,error:reportError}=await admin.from("work_reports").select("id,status").eq("id",id).maybeSingle();
      if(reportError||!report) return res.status(404).json({error:"Raporti nuk u gjet."});
      if(report.status!=="pending") return res.status(409).json({error:"Ky raport është shqyrtuar më parë."});
      const {data:updated,error}=await admin.from("work_reports")
        .update({status,review_note:note,reviewed_by:userData.user.id,reviewed_at:new Date().toISOString()})
        .eq("id",id).eq("status","pending").select("id").maybeSingle();
      if(error) return res.status(400).json({error:"Miratimi i raportit dështoi."});
      if(!updated) return res.status(409).json({error:"Raporti është shqyrtuar nga një administrator tjetër. Rifresko listën."});
      return res.status(200).json({ok:true});
    }
    if(body.action==="delete_worker") {
      // Preserve worker identity and all linked operational history.
      // "Delete" is intentionally implemented as deactivation (soft delete).
      const id=String(body.user_id||"");
      if(!id) return res.status(400).json({error:"Punëtori nuk u identifikua."});
      const {data:target,error:targetError}=await admin.from("profiles")
        .select("id,role,is_active,full_name").eq("id",id).maybeSingle();
      if(targetError) return res.status(500).json({error:"Profili nuk u verifikua."});
      if(!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      if(target.is_active===false) return res.status(200).json({ok:true,already_deactivated:true,deactivated_user_id:id});
      const {data:updated,error:updateError}=await admin.from("profiles")
        .update({is_active:false}).eq("id",id).eq("role","worker").eq("is_active",true)
        .select("id").maybeSingle();
      if(updateError) return res.status(500).json({error:"Llogaria nuk u çaktivizua: "+updateError.message});
      if(!updated) return res.status(409).json({error:"Statusi i llogarisë ndryshoi njëkohësisht. Rifresko listën."});
      const {error:authBanError}=await admin.auth.admin.updateUserById(id,{ban_duration:"876000h"});
      if(authBanError){
        await admin.from("profiles").update({is_active:true}).eq("id",id);
        console.error("[EVO worker deactivation Auth ban]",{code:authBanError.code||"AUTH_BAN",message:authBanError.message,userId:id});
        return res.status(502).json({error:"Çaktivizimi u anulua sepse Supabase Auth nuk konfirmoi bllokimin e hyrjes."});
      }
      return res.status(200).json({ok:true,deactivated_user_id:id,history_preserved:true,auth_access:"revoked"});
    }
    if(body.action==="reset") {
      const id=String(body.user_id||""),password=String(body.password||"");
      if(!id||password.length<8) return res.status(400).json({error:"Fjalëkalimi duhet të ketë së paku 8 karaktere."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {error}=await admin.auth.admin.updateUserById(id,{password});
      if(error) return res.status(400).json({error:error.message});
      return res.status(200).json({ok:true});
    }
    return res.status(400).json({error:"Veprim i panjohur."});
  } catch(e) { console.error("[EVO workers/manage]",{message:e?.message||String(e),name:e?.name||"Error"}); return res.status(500).json({error:"Gabim i brendshëm gjatë kërkesës. Provo përsëri."}); }
};