const { createClient } = require("@supabase/supabase-js");
const { randomUUID } = require("crypto");

function applyMobileCors(req, res) {
  const allowedOrigins = new Set([
    "https://localhost",
    "capacitor://localhost",
    "http://localhost",
    "http://localhost:5173"
  ]);
  const origin = req.headers.origin;
  const isEvoVercelOrigin = typeof origin === "string" &&
    /^https:\/\/(?:[a-z0-9-]+-)?evonetwork\.vercel\.app$/i.test(origin);
  res.setHeader("Vary", "Origin");
  if (origin && !allowedOrigins.has(origin) && !isEvoVercelOrigin) {
    return false;
  }
  if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  res.setHeader("Access-Control-Max-Age", "86400");
  return true;
}

module.exports = async function handler(req, res) {
  if (!applyMobileCors(req, res)) return res.status(403).json({ error: "Origin not allowed." });
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "no-store");
  const url=process.env.VITE_SUPABASE_URL;
  const key=process.env.VITE_SUPABASE_ANON_KEY;
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!url||!key) return res.status(503).json({error:"Konfigurimi publik i Supabase në Vercel nuk është i plotë."});
  const body=req.body||{};
  try {
    if(req.method==="POST" && body.action==="login") {
      if(!secret) return res.status(503).json({error:"Shërbimi i hyrjes nuk është konfiguruar."});
      const identity=String(body.identity||"").trim();
      const password=String(body.password||"");
      if(!identity||!password) return res.status(400).json({error:"Plotëso emrin/emailin dhe fjalëkalimin."});
      let email=identity;
      if(!identity.includes("@")) {
        const adminClient=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
        const {data,error}=await adminClient.from("profiles").select("email,is_active,role").ilike("full_name",identity).in("role",["admin","worker"]).limit(2);
        if(error||!data||data.length!==1||data[0].is_active===false) return res.status(401).json({error:"Emri ose fjalëkalimi nuk përputhet me llogarinë."});
        email=data[0].email;
      }
      const loginClient=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
      const {data,error}=await loginClient.auth.signInWithPassword({email,password});
      if(error||!data.session) return res.status(401).json({error:"Emri/emaili ose fjalëkalimi nuk përputhet me llogarinë."});
      return res.status(200).json({session:data.session});
    }
    const token=(req.headers.authorization||"").replace(/^Bearer /,"");
    if(!token) return res.status(401).json({error:"Duhet të jeni të kyçur."});
    const userClient=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:userData,error:userError}=await userClient.auth.getUser(token);
    if(userError||!userData.user) return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
    if(body.action==="get_my_profile") {
      // The JWT is verified above with Supabase Auth. Use the server-side
      // service-role client for the profile lookup so login is not blocked by
      // client-role table grants or RLS policy configuration.
      if(!secret) return res.status(503).json({error:"Mungon SUPABASE_SERVICE_ROLE_KEY në Vercel."});
      const profileClient=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
      const {data:profile,error:profileError}=await profileClient.from("profiles").select("*").eq("id",userData.user.id).maybeSingle();
      if(profileError) {
        console.error("[ENMS get_my_profile]",{code:profileError.code,message:profileError.message,details:profileError.details,hint:profileError.hint});
        return res.status(500).json({error:"Profili nuk u lexua: "+profileError.message,diagnostic_code:profileError.code||"UNKNOWN"});
      }
      if(!profile) return res.status(404).json({error:"Nuk ekziston profili për këtë llogari."});
      if(profile.is_active===false) return res.status(403).json({error:"Kjo llogari është çaktivizuar."});
      if(!["admin","worker"].includes(profile.role)) return res.status(403).json({error:"Roli i llogarisë nuk është i vlefshëm."});
      return res.status(200).json({profile});
    }
    if(!secret) return res.status(503).json({error:"Mungon çelësi server-side i Supabase në Vercel."});
    const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:profile,error:profileError}=await admin.from("profiles").select("*").eq("id",userData.user.id).maybeSingle();
    if(profileError||!profile||profile.role!=="admin"||profile.is_active===false) return res.status(403).json({error:"Autorizimi i administratorit dështoi: "+(profileError?.message||"Profili nuk është administrator aktiv.")});
    if(req.method!=="POST") {res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
    if(body.action==="list_workers") {
      // Read profiles and Auth users together. Older registrations may exist in
      // Auth without a correctly synchronized worker profile; recover only
      // accounts explicitly marked as workers in their Auth metadata.
      const [{data:profiles,error:profileListError},{data:authData,error:authListError}]=await Promise.all([
        admin.from("profiles").select("id,email,full_name,role,is_active,created_at").order("full_name",{ascending:true}),
        admin.auth.admin.listUsers({page:1,perPage:1000})
      ]);
      if(profileListError) {
        console.error("[ENMS list_workers profiles]",{code:profileListError.code,message:profileListError.message});
        return res.status(500).json({error:"Lista e profileve nuk u lexua: "+profileListError.message,diagnostic_code:profileListError.code||"UNKNOWN"});
      }
      if(authListError) {
        console.error("[ENMS list_workers auth]",{message:authListError.message});
        return res.status(500).json({error:"Llogaritë Auth nuk u lexuan: "+authListError.message});
      }
      const profileRows=profiles||[];
      const byId=new Map(profileRows.map(p=>[p.id,p]));
      const authUsers=authData?.users||[];
      // Profiles are the source of truth for the worker directory. Include
      // every worker profile first, then merge/recover Auth-only worker users.
      const workerMap=new Map(
        profileRows
          .filter(p=>String(p.role||"").trim().toLowerCase()==="worker")
          .map(p=>[p.id,{...p,role:"worker"}])
      );
      for(const u of authUsers) {
        if(u.id===userData.user.id) continue;
        const p=byId.get(u.id);
        const authRole=String(u.app_metadata?.role||u.user_metadata?.role||"").trim().toLowerCase();
        const profileRole=String(p?.role||"").trim().toLowerCase();
        if(profileRole!=="worker"&&authRole!=="worker") continue;
        let row=p||{
          id:u.id,email:u.email||"",full_name:u.user_metadata?.full_name||u.user_metadata?.name||"",
          role:"worker",is_active:true,created_at:u.created_at
        };
        if(authRole==="worker"&&(!p||profileRole!=="worker")) {
          const repaired={id:u.id,email:u.email||p?.email||"",full_name:p?.full_name||u.user_metadata?.full_name||u.user_metadata?.name||"",role:"worker",is_active:p?.is_active!==false};
          const {error:repairError}=await admin.from("profiles").upsert(repaired,{onConflict:"id"});
          if(repairError) {
            console.error("[ENMS list_workers profile repair]",{userId:u.id,code:repairError.code,message:repairError.message});
          } else {
            row={...row,...repaired};
          }
        }
        workerMap.set(u.id,{...row,role:"worker"});
      }
      const workers=[...workerMap.values()].sort((a,b)=>String(a.full_name||"").localeCompare(String(b.full_name||""),"sq"));
      const roleCounts=profileRows.reduce((acc,p)=>{const role=String(p.role||"").trim().toLowerCase()||"(bosh)";acc[role]=(acc[role]||0)+1;return acc;},{});
      const authWorkerCount=authUsers.filter(u=>String(u.app_metadata?.role||u.user_metadata?.role||"").trim().toLowerCase()==="worker").length;
      console.log("[ENMS list_workers diagnostic]",{profile_count:profileRows.length,auth_user_count:authUsers.length,auth_worker_count:authWorkerCount,worker_count:workers.length,role_counts:roleCounts});
      return res.status(200).json({workers,worker_count:workers.length,profile_count:profileRows.length,auth_user_count:authUsers.length,auth_worker_count:authWorkerCount,role_counts:roleCounts});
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
      if(error) return res.status(400).json({error:error.message});
      const createdUser=data.user;
      const {error:profileInsertError}=await admin.from("profiles").upsert({
        id:createdUser.id,
        email,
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
      return res.status(200).json({ok:true,user_id:createdUser.id});
    }
    if(body.action==="update_worker") {
      const id=String(body.user_id||""),name=String(body.full_name||"").trim();
      if(!id||name.length<2) return res.status(400).json({error:"Emri duhet të ketë së paku 2 karaktere."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {data:duplicates,error:duplicateError}=await admin.from("profiles").select("id").ilike("full_name",name).neq("id",id).limit(1);
      if(duplicateError) return res.status(500).json({error:"Nuk u verifikua emri i ri."});
      if(duplicates&&duplicates.length) return res.status(409).json({error:"Ekziston tashmë një punëtor me këtë emër."});
      const {error}=await admin.from("profiles").update({full_name:name}).eq("id",id);
      if(error) return res.status(400).json({error:"Emri nuk u ndryshua: "+error.message});
      return res.status(200).json({ok:true});
    }
    if(body.action==="toggle_worker") {
      const id=String(body.user_id||""),is_active=body.is_active===true;
      if(!id) return res.status(400).json({error:"Punëtori nuk u identifikua."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role").eq("id",id).maybeSingle();
      if(targetError||!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet."});
      const {error}=await admin.from("profiles").update({is_active}).eq("id",id);
      if(error) return res.status(400).json({error:"Statusi nuk u ndryshua."});
      return res.status(200).json({ok:true});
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
      const id=String(body.user_id||"");
      if(!id) return res.status(400).json({error:"Punëtori nuk u identifikua."});
      const {data:target,error:targetError}=await admin.from("profiles").select("id,role,full_name").eq("id",id).maybeSingle();
      if(targetError) return res.status(500).json({error:"Gabim gjatë leximit të profilit: "+targetError.message,diagnostic_code:targetError.code||null});
      if(!target||target.role!=="worker") return res.status(404).json({error:"Punëtori nuk u gjet ose nuk është llogari punëtori."});
      const checks=await Promise.all([
        admin.from("work_reports").select("id",{count:"exact",head:true}).eq("worker_id",id),
        admin.from("work_reports").select("id",{count:"exact",head:true}).eq("reviewed_by",id),
        admin.from("team_members").select("team_id",{count:"exact",head:true}).eq("worker_id",id),
        admin.from("teams").select("id",{count:"exact",head:true}).eq("leader_id",id),
        admin.from("vehicles").select("id",{count:"exact",head:true}).eq("assigned_worker",id)
      ]);
      const labels=["work_reports.worker_id","work_reports.reviewed_by","team_members.worker_id","teams.leader_id","vehicles.assigned_worker"];
      const failedIndex=checks.findIndex(x=>x.error);
      if(failedIndex>=0) {
        const failure=checks[failedIndex].error;
        return res.status(500).json({
          error:"Kontrolli i lidhjes dështoi te "+labels[failedIndex]+": "+(failure.message||"Gabim databaze"),
          diagnostic_code:failure.code||null,
          diagnostic_details:failure.details||null,
          diagnostic_hint:failure.hint||null
        });
      }
      const linkedLabels=["raporte pune","raporte të shqyrtuara","anëtarësi ekipesh","ekipe të udhëhequra","pikapë të caktuar"];
      const linked=checks.map((x,i)=>({label:linkedLabels[i],count:x.count||0})).filter(x=>x.count>0);
      if(linked.length) return res.status(409).json({error:"Punëtori ka ende të dhëna të lidhura ("+linked.map(x=>x.count+" "+x.label).join(", ")+"). Për të ruajtur historikun, hiqi caktimet ose lidhjet para fshirjes."});
      const {error:deleteError}=await admin.auth.admin.deleteUser(id);
      if(deleteError) return res.status(500).json({error:"Llogaria Auth nuk u fshi: "+deleteError.message});
      const {data:remaining,error:checkError}=await admin.from("profiles").select("id").eq("id",id).maybeSingle();
      if(checkError) return res.status(500).json({error:"Llogaria u fshi nga Auth, por nuk u verifikua fshirja e profilit. Kontrollo profiles."});
      if(remaining) {
        const {error:profileDeleteError}=await admin.from("profiles").delete().eq("id",id);
        if(profileDeleteError) return res.status(500).json({error:"Llogaria Auth u fshi, por profili mbeti: "+profileDeleteError.message});
      }
      return res.status(200).json({ok:true,deleted_user_id:id});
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
  } catch(e) { return res.status(500).json({error:"Gabim i brendshëm."}); }
};