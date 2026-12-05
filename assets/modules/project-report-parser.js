/* EVO project text report parser. Pure mapping only; database approval stays in app core. */
(function(global){
  "use strict";
  const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL").replace(/[^a-z0-9]+/g," ").trim();
  function parse(description,positions,contractItems){
    const contractPriceById=new Map((contractItems||[]).map(item=>[item.id,Number(item.unit_price)]));
    const contractItemByCode=new Map((contractItems||[]).map(item=>[String(item.item_code||"").trim(),item]));
    const priceMap=new Map((positions||[]).filter(p=>p.contract_item_id&&contractPriceById.has(p.contract_item_id)).map(p=>[p.id,contractPriceById.get(p.contract_item_id)]));
    const pieces=String(description||"").split(/[,;\n]+|\s+dhe\s+/i).map(x=>x.trim()).filter(Boolean),parsed=[];
    for(const part of pieces){
    const m=part.match(/(\d+(?:[.,]\d+)?)\s*(?:m(?:etra)?|metra|km|cope|copa|copë|cope|fije|f|njësi|njesi)\b/i)||part.match(/(\d+(?:[.,]\d+)?)\s+([a-zëç]+)/i);
    if(!m)continue;
    let qty=Number(m[1].replace(",","."));if(!Number.isFinite(qty)||qty<=0)continue;
    const unitToken=(m[0].match(/(km|metra|m|cope|copa|copë|fije|f|njësi|njesi)\b/i)||[])[1]||"";
    let unit=/^km$/i.test(unitToken)?"km":/^(m|metra)$/i.test(unitToken)?"m":/^(f|fije)$/i.test(unitToken)?"fije":"cope";if(unit==="km"){qty*=1000;unit="m";}
    const desc=part.replace(m[0]," ").trim(),d=norm(desc);
    const fiber=(d.match(/\b(\d{1,3})\s*(?:f|fije)\b/)||[])[1]||null;
    const cableMention=/\b(kabllo|kabll|flet|flat|adss|fiber|fibre)\b/.test(d);
    if(cableMention&&unit==="m"){
    const fiberCount=fiber?Number(fiber):null;
    const tier=fiberCount>=1&&fiberCount<=12?"1":fiberCount>=24&&fiberCount<=60?"2":fiberCount>=72&&fiberCount<=144?"3":null;
    const aerial=/\b(ajror|ajrore|shtyll|shtylla)\b/.test(d);
    const blowing=/\b(fryrje|fryr|presion|blow)\b/.test(d);
    const pulling=/\b(terheqje|terheq|terhiq)\b/.test(d)&&/\b(gyp|gypa|kanalizim|kanalizimit|duct)\b/.test(d);
    const inside=/\b(brenda|galeri|tavan|pa gyp|pa kanaleta|pa kanalete)\b/.test(d);
    let itemCode=null;
    if(aerial&&fiberCount>=1&&fiberCount<=72)itemCode="32.0";
    else if(tier&&blowing)itemCode="30."+tier;
    else if(tier&&pulling)itemCode="29."+tier;
    else if(tier&&inside)itemCode="31."+tier;
    const officialItem=itemCode?contractItemByCode.get(itemCode):null;
    const mapped=(positions||[]).filter(p=>officialItem&&p.is_active!==false&&p.contract_item_id===officialItem.id);
    const preferred=mapped.find(p=>fiber&&norm(p.name).includes(fiber+"f"))||mapped[0]||null;
    const matched=!!(preferred&&officialItem&&officialItem.unit_price!==null&&officialItem.unit_price!==undefined);
    parsed.push({source_text:part,item_name:desc,quantity:qty,unit,dimensions:fiber?fiber+"F":null,item_type:matched?"work":"unknown",matched_position_id:matched?preferred.id:null,match_status:matched?"matched":"needs_review",approved_unit_price:matched?Number(officialItem.unit_price):null});
    continue;
    }
    const terms=d.split(" ").filter(x=>x.length>2),candidates=(positions||[]).filter(p=>{
    const pn=norm(p.name),pc=norm(p.category),combined=pn+" "+pc,positionUnit=norm(p.unit);if(positionUnit!==norm(unit)&&!(positionUnit==="cope"&&unit==="cope"))return false;
    if(fiber&&!combined.includes(fiber+"f")&&!combined.includes(fiber+" f")&&!combined.includes(fiber+" fije"))return false;
    if(/fundore/.test(d))return /fundore/.test(combined);
    if(/hallka/.test(d))return /hallka/.test(combined);
    if(/\bfdb\b/.test(d))return /\bfdb\b/.test(combined);
    if(/xhunt/.test(d))return /xhunt/.test(combined);
    if(/spais|spajs|splais|splice/.test(d))return /spais|spajs|splais|splice|spajsime/.test(combined);
    if(/flet|flat/.test(d))return /flet|flat/.test(combined)&&(!fiber||combined.includes(fiber));
    if(/adss/.test(d))return /adss/.test(combined)&&(!fiber||combined.includes(fiber));
    const hits=terms.filter(t=>combined.includes(t));return hits.length>=Math.min(2,terms.length)&&terms.length>0;
    });
    const position=candidates.length===1?candidates[0]:null,category=norm(position?.category);
    const itemType=!position?"unknown":/(material|kabllo|depo|pajisje|aksesore)/.test(category)?"material":/(pune|ndertim|profesional|instalim|montim|spajsime)/.test(category)?"work":"unknown";
    parsed.push({source_text:part,item_name:desc,quantity:qty,unit,dimensions:fiber?fiber+"F":null,item_type:itemType,matched_position_id:position?.id||null,match_status:position?"matched":"needs_review",approved_unit_price:position&&priceMap.has(position.id)?priceMap.get(position.id):null});
    }
    if(!parsed.length)throw new Error("Nuk u identifikuan sasi të qarta në raport. Korrigjo përshkrimin para aprovimit.");
    return {parsed,priceMap,norm};
  }
  global.EvoProjectReportParser=Object.freeze({parse});
})(window);
