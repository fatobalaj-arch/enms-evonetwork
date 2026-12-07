(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.EVODocumentIntelligence=factory();
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const modules=["installations","work_reports","gpon","interventions","contract_catalog","materials","historical_work","project_closeout","unknown"];
  const fields=["customer_name","address","phone","area","lc","username","ott_username","ott_code","modem_code","external_order_no","service_type","description","position_code","quantity","unit","unit_price","project_name","worker_name","report_date","note","source_text"];
  const clean=(value,max=2000)=>String(value??"").replace(/\u0000/g,"").trim().slice(0,max);
  function normalizeDocumentResult(value,targetModule="auto"){
    if(!value||typeof value!=="object")throw new Error("Përgjigjja e përpunimit nuk është e vlefshme.");
    const documentType=modules.includes(value.document_type)?value.document_type:"unknown";
    if(targetModule!=="auto"&&targetModule!==documentType)throw new Error("Dokumenti u identifikua si "+documentType+", jo si "+targetModule+". Të dhënat nuk u importuan.");
    const rows=(Array.isArray(value.rows)?value.rows:[]).slice(0,300).map((row,index)=>{
      const result={row_number:Number.isInteger(row?.row_number)?row.row_number:index+1};
      for(const field of fields)result[field]=clean(row?.[field],field==="source_text"?3000:1000);
      result.confidence=Math.max(0,Math.min(1,Number(row?.confidence)||0));
      result.issues=Array.isArray(row?.issues)?row.issues.map(x=>clean(x,300)).filter(Boolean).slice(0,12):[];
      return result;
    }).filter(row=>fields.some(field=>row[field]));
    return {
      document_type:documentType,
      title:clean(value.title,200),
      document_date:clean(value.document_date,40),
      warnings:Array.isArray(value.warnings)?value.warnings.map(x=>clean(x,400)).filter(Boolean).slice(0,20):[],
      rows
    };
  }
  function toInstallationOrders(document){
    if(document?.document_type!=="installations")throw new Error("Ky dokument nuk është listë instalimesh.");
    return (document.rows||[]).map(row=>{
      const phone=String(row.phone||"").replace(/\D/g,"");
      const identity=phone.length>=8||
        String(row.external_order_no||"").replace(/\W/g,"").length>=2||
        String(row.modem_code||"").replace(/\W/g,"").length>=3||
        String(row.ott_code||"").replace(/\W/g,"").length>=4||
        String(row.lc||"").replace(/\W/g,"").length>=3||
        String(row.username||row.ott_username||"").replace(/\W/g,"").length>=3||
        (String(row.address||"").length>=3&&String(row.area||"").length>=2);
      const issues=[...(row.issues||[])];
      if(!identity)issues.push("Mungon identifikuesi i sigurt; plotëso telefonin, LC, username ose kodin para ruajtjes.");
      if(!row.customer_name)issues.push("Emri i klientit nuk u lexua; plotësoje para ruajtjes.");
      const comment=[row.note,row.source_text&&!row.customer_name?row.source_text:"",...issues].filter(Boolean).join(" | ");
      return {
        customer_name:row.customer_name,
        external_order_no:row.external_order_no,
        service_type:row.service_type||"Internet + TV",
        area:row.area,
        address:row.address,
        phone,
        lc:row.lc,
        username:row.username,
        ott_username:row.ott_username,
        ott_code:row.ott_code,
        modem_code:row.modem_code,
        comment,
        _ocr_line:row.confidence<0.82||issues.length
          ? "Besueshmëria "+Math.round(row.confidence*100)+"%. Verifiko: "+issues.join("; ")
          : ""
      };
    }).filter(order=>order.customer_name.length>=2||order.comment.length>=3);
  }
  function toGponReportItems(document){
    if(document?.document_type!=="gpon")throw new Error("Ky dokument nuk është raport GPON.");
    return (document.rows||[]).map(row=>{
      const issues=[...(row.issues||[])];
      if(row.confidence<0.82)issues.push("Besueshmëri "+Math.round(row.confidence*100)+"% – verifiko me origjinalin.");
      return {
        position_name:clean(row.description||row.position_code||row.source_text,180),
        quantity:clean(row.quantity,40),
        unit:clean(row.unit,30),
        category:"",
        note:[row.position_code?"Kodi: "+row.position_code:"",row.note,row.source_text,issues.length?"Kontroll: "+issues.join("; "):""].filter(Boolean).join(" | ").slice(0,1000),
        issue:issues.join("; ")
      };
    });
  }
  function toWorkReportDraft(document){
    if(document?.document_type!=="work_reports")throw new Error("Ky dokument nuk është raport pune.");
    const lines=(document.rows||[]).map((row,index)=>{
      const parts=[
        row.project_name?"Projekti: "+row.project_name:"",
        row.report_date?"Data: "+row.report_date:"",
        row.worker_name?"Punëtori: "+row.worker_name:"",
        row.position_code?"Pozicioni: "+row.position_code:"",
        row.description,
        row.quantity?[row.quantity,row.unit].filter(Boolean).join(" "):"",
        row.note,
        row.source_text,
        row.issues?.length?"Kontroll: "+row.issues.join("; "):""
      ].filter(Boolean);
      return (index+1)+". "+parts.join(" | ");
    });
    const projectNames=[...new Set((document.rows||[]).map(row=>clean(row.project_name,200)).filter(Boolean))];
    const dates=[...new Set((document.rows||[]).map(row=>clean(row.report_date,40)).filter(value=>/^\d{4}-\d{2}-\d{2}$/.test(value)))];
    return {
      description:[document.warnings?.length?"Vërejtje të dokumentit: "+document.warnings.join("; "):"",...lines].filter(Boolean).join("\n").slice(0,5000),
      project_name:projectNames.length===1?projectNames[0]:"",
      report_date:dates.length===1?dates[0]:""
    };
  }
  function toInterventionExpenseDraft(document){
    if(document?.document_type!=="interventions")throw new Error("Ky dokument nuk është raport i shpenzimeve të intervenimit.");
    return (document.rows||[]).map((row,index)=>({
      line_no:index+1,
      position_code:clean(row.position_code,100),
      description:clean(row.description||row.source_text,1000),
      quantity:clean(row.quantity,40),
      unit:clean(row.unit,40),
      note:[row.note,row.source_text&&row.source_text!==row.description?"Burimi: "+row.source_text:"",row.issues?.length?"Kontroll: "+row.issues.join("; "):"",row.confidence<0.82?"Besueshmëri "+Math.round(row.confidence*100)+"% – verifiko.":""].filter(Boolean).join(" | ").slice(0,1500)
    })).filter(row=>row.description||row.position_code);
  }
  function toHistoricalWorkDraft(document){
    if(document?.document_type!=="historical_work")throw new Error("Ky dokument nuk është evidencë historike e punëve.");
    return (document.rows||[]).map((row,index)=>({
      line_no:index+1,
      work_code:clean(row.position_code,100),
      description:clean(row.description||row.source_text,1000),
      client_location:[clean(row.area,200),clean(row.address,400)].filter(Boolean).join(" · "),
      quantity:clean(row.quantity,40),
      unit:clean(row.unit,40),
      worker_name:clean(row.worker_name,200),
      note:[row.note,row.source_text&&row.source_text!==row.description?"Burimi: "+row.source_text:"",row.issues?.length?"Kontroll: "+row.issues.join("; "):"",row.confidence<0.82?"Besueshmëri "+Math.round(row.confidence*100)+"% – verifiko me origjinalin.":""].filter(Boolean).join(" | ").slice(0,2000),
      estimated_quantity:"",
      section_title:"",
      confidence:row.confidence
    })).filter(row=>row.description||row.work_code);
  }
  function toInterventionDraft(document){
    if(document?.document_type!=="interventions")throw new Error("Ky dokument nuk është dokument intervenimi.");
    const first=document.rows?.[0]||{};
    const lines=(document.rows||[]).map((row,index)=>{
      const parts=[row.description,row.quantity?[row.quantity,row.unit].filter(Boolean).join(" "):"",row.project_name?"Projekti: "+row.project_name:"",row.worker_name?"Punëtori: "+row.worker_name:"",row.note,row.source_text,row.issues?.length?"Kontroll: "+row.issues.join("; "):""].filter(Boolean);
      return (index+1)+". "+parts.join(" | ");
    });
    return {
      client_name:clean(first.customer_name,200),
      title:clean(document.title||first.description,160),
      location:[clean(first.area,200),clean(first.address,500)].filter(Boolean).join(" · ").slice(0,300),
      description:[document.warnings?.length?"Vërejtje të dokumentit: "+document.warnings.join("; "):"",...lines].filter(Boolean).join("\n").slice(0,4000)
    };
  }
  return {modules,normalizeDocumentResult,toInstallationOrders,toGponReportItems,toInterventionDraft,toWorkReportDraft,toHistoricalWorkDraft,toInterventionExpenseDraft};
});
