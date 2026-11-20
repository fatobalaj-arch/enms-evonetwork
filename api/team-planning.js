const { createClient } = require("@supabase/supabase-js");

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info");
  res.setHeader("Access-Control-Max-Age", "86400");
}

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({error:"Method not allowed"}); }
  const url=process.env.VITE_SUPABASE_URL;
  const key=process.env.VITE_SUPABASE_ANON_KEY;
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!url||!key||!secret) return res.status(503).json({error:"Konfigurimi server-side i Supabase nuk është i plotë."});
  try {
    const token=String(req.headers.authorization||"").replace(/^Bearer /,"");
    if(!token) return res.status(401).json({error:"Duhet të jeni të kyçur."});
    const authClient=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:userData,error:userError}=await authClient.auth.getUser(token);
    if(userError||!userData.user) return res.status(401).json({error:"Sesioni nuk është i vlefshëm."});
    const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data:profile,error:profileError}=await admin.from("profiles").select("id,role,is_active").eq("id",userData.user.id).maybeSingle();
    const body=req.body||{}, action=String(body.action||"");
    if(action==="my_assignment") {
      if(!profile||profile.is_active===false||!["admin","worker"].includes(profile.role)) return res.status(403).json({error:"Llogaria nuk ka qasje në planifikimin ditor."});
      const date=String(body.work_date||new Date().toISOString().slice(0,10));
      const {data:member,error:memberError}=await admin.from("evo_team_daily_members").select("assignment_id,work_date").eq("worker_id",userData.user.id).eq("work_date",date).maybeSingle();
      if(memberError) throw memberError;
      if(!member) return res.status(200).json({assignment:null,work_date:date});
      const {data:assignment,error:assignmentError}=await admin.from("evo_team_daily_assignments").select("*,team:evo_teams(name,description),vehicle:evo_vehicles(name,plate_number),project:projects(name)").eq("id",member.assignment_id).maybeSingle();
      if(assignmentError) throw assignmentError;
      return res.status(200).json({assignment,work_date:date});
    }
    if(profileError||!profile||profile.role!=="admin"||profile.is_active===false) return res.status(403).json({error:"Vetëm administratori aktiv ka qasje në planifikimin e ekipeve."});
    if(action==="list") {
      const date=String(body.work_date||new Date().toISOString().slice(0,10));
      const [teams,vehicles,workers,projects,assignments]=await Promise.all([
        admin.from("evo_teams").select("*").order("name"),
        admin.from("evo_vehicles").select("*").order("name"),
        admin.from("profiles").select("id,full_name,is_active").eq("role","worker").neq("is_active",false).order("full_name"),
        admin.from("projects").select("id,name,status").eq("status","active").order("name"),
        admin.from("evo_team_daily_assignments").select("*,evo_teams(name),evo_vehicles(name,plate_number),projects(name),evo_team_daily_members(id,worker_id,worker:profiles!evo_team_daily_members_worker_id_fkey(full_name))").eq("work_date",date).order("created_at")
      ]);
      for(const x of [teams,vehicles,workers,projects,assignments]) if(x.error) throw x.error;
      return res.status(200).json({teams:teams.data,vehicles:vehicles.data,workers:workers.data,projects:projects.data,assignments:assignments.data,work_date:date});
    }
    if(action==="save_team") {
      const id=String(body.id||""),name=String(body.name||"").trim(),description=String(body.description||"").trim();
      if(name.length<2||name.length>80) return res.status(400).json({error:"Emri i ekipit duhet të ketë 2–80 karaktere."});
      if(!id) {
        const {count,error}=await admin.from("evo_teams").select("id",{count:"exact",head:true});
        if(error) throw error;
        if((count||0)>=3) return res.status(409).json({error:"Lejohen maksimumi 3 ekipe aktive në konfigurimin fillestar."});
      }
      const result=id
        ? await admin.from("evo_teams").update({name,description,updated_at:new Date().toISOString()}).eq("id",id).select("*").single()
        : await admin.from("evo_teams").insert({name,description}).select("*").single();
      if(result.error) throw result.error;
      return res.status(200).json({team:result.data});
    }
    if(action==="save_vehicle") {
      const id=String(body.id||""),name=String(body.name||"").trim(),plate=String(body.plate_number||"").trim()||null;
      if(name.length<2||name.length>80) return res.status(400).json({error:"Emri i automjetit duhet të ketë 2–80 karaktere."});
      if(!id) {
        const {count,error}=await admin.from("evo_vehicles").select("id",{count:"exact",head:true});
        if(error) throw error;
        if((count||0)>=10) return res.status(409).json({error:"Lejohen maksimumi 10 automjete në konfigurimin fillestar."});
      }
      const values={name,plate_number:plate,updated_at:new Date().toISOString()};
      const result=id
        ? await admin.from("evo_vehicles").update(values).eq("id",id).select("*").single()
        : await admin.from("evo_vehicles").insert(values).select("*").single();
      if(result.error) throw result.error;
      return res.status(200).json({vehicle:result.data});
    }
    if(action==="assign_daily") {
      const workDate=String(body.work_date||"");
      if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(workDate)) return res.status(400).json({error:"Data e planifikimit nuk është e vlefshme."});
      const workerIds=Array.isArray(body.worker_ids)?body.worker_ids.map(String):[];
      const {data,error}=await admin.rpc("evo_save_daily_team_assignment",{
        p_team_id:String(body.team_id||""),p_work_date:workDate,p_worker_ids:workerIds,
        p_vehicle_id:body.vehicle_id||null,p_project_id:body.project_id||null,
        p_notes:String(body.notes||""),p_actor_id:userData.user.id
      });
      if(error) {
        const conflict=/duplicate key|unique constraint/i.test(error.message||"");
        return res.status(conflict?409:400).json({error:error.message||"Planifikimi nuk u ruajt."});
      }
      return res.status(200).json({ok:true,assignment_id:data});
    }
    if(action==="toggle_team"||action==="toggle_vehicle") {
      const table=action==="toggle_team"?"evo_teams":"evo_vehicles",id=String(body.id||"");
      if(!id) return res.status(400).json({error:"Regjistri nuk u identifikua."});
      const {data,error}=await admin.from(table).update({is_active:body.is_active===true,updated_at:new Date().toISOString()}).eq("id",id).select("id,is_active").maybeSingle();
      if(error) throw error;
      if(!data) return res.status(404).json({error:"Regjistri nuk u gjet."});
      return res.status(200).json({record:data});
    }
    return res.status(400).json({error:"Veprim i panjohur."});
  } catch(error) {
    const message=String(error?.message||"Gabim i brendshëm.");
    console.error("[EVO team planning]",{message,code:error?.code||null});
    return res.status(/duplicate key|unique constraint/i.test(message)?409:500).json({error:/duplicate key|unique constraint/i.test(message)?"Ekipi, automjeti ose punëtori është caktuar tashmë për këtë datë.": "Planifikimi dështoi: "+message});
  }
};
