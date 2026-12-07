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
      const comment=[row.note,...row.issues].filter(Boolean).join(" | ");
      const order={
        customer_name:row.customer_name,
        external_order_no:row.external_order_no,
        service_type:row.service_type||"Internet + TV",
        area:row.area,
        address:row.address,
        phone:String(row.phone||"").replace(/\D/g,""),
        lc:row.lc,
        username:row.username,
        ott_username:row.ott_username,
        ott_code:row.ott_code,
        modem_code:row.modem_code,
        comment
      };
      const identity=order.phone.replace(/\D/g,"").length>=8||
        String(order.external_order_no||"").replace(/\W/g,"").length>=2||
        String(order.modem_code||"").replace(/\W/g,"").length>=3||
        String(order.ott_code||"").replace(/\W/g,"").length>=4||
        String(order.lc||"").replace(/\W/g,"").length>=3||
        String(order.username||order.ott_username||"").replace(/\W/g,"").length>=3||
        (String(order.address||"").length>=3&&String(order.area||"").length>=2);
      order._ocr_line=row.confidence<0.82||row.issues.length
        ? "Besueshmëria "+Math.round(row.confidence*100)+"%. Verifiko: "+[...row.issues].join("; ")
        : "";
      return {order,identity};
    }).filter(item=>item.order.customer_name.length>=2&&item.identity).map(item=>item.order);
  }
  return {modules,normalizeDocumentResult,toInstallationOrders};
});
