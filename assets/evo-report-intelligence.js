(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.EVOReportIntelligence=factory();
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function norm(value){
    return String(value??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
      .toLocaleLowerCase("sq-AL").replace(/[’'"]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
  }
  function unit(value){
    const u=norm(value);
    if(["m","meter","metra","metër","metre","meters"].includes(u))return "m";
    if(["km","kilometer","kilometra","kilometër"].includes(u))return "km";
    if(["fije","fiber","fibers","fibre","fibra","f"].includes(u))return "fije";
    if(["cope","copë","copa","pcs","pc","njësi","njesi","fundore","kapse","fdb","ftb","xhunt","xhunta","spais","spajs","splaisime","spajsime","k o"].includes(u))return "cope";
    return u;
  }
  const MATERIAL=/material|materiali|fundore|kapse|ankor|akses|pajisje|pigtell|pigta|consumable|\bk\s*o\b/;
  const VERBS=/\b(sot|kemi|kam|kane|kan|eshte|jane|u|te|ne|per|dhe|pastaj|montuar|montu|vendosur|vendos|shtrire|shtrir|shtruar|shtrim|terhequr|terheq|futur|futja|futje|fryrje|fryre|bere|behet|kryer|kryem|instaluar|instalu|punuar|realizuar|rregulluar|perfshire|perfshihet)\b/g;
  function classify(position,description){
    if(MATERIAL.test(norm(description)))return "material";
    if(!position)return "unknown";
    const category=norm(position.category),name=norm(position.name);
    if(MATERIAL.test(category+" "+name))return "material";
    return position.contract_item_id?"work":"unknown";
  }
  function fiberCount(value){
    const match=norm(value).match(/\b(2|4|8|12|24|48|60|72|96|144)\s*(?:f|fije)\b/);
    return match?Number(match[1]):null;
  }
  function expectedContractCode(description,qtyUnit,sourceText){
    const d=norm(description),s=norm(sourceText);
    if(qtyUnit==="cope"&&/\b(fdb|ftb|xhunt|xhunta|junt|xhuntat|odf|kuti shperndares|dollap distributiv)\b/.test(d))return "40.0";
    if(qtyUnit==="fije"&&/\b(spais|spajs|splais|splice|splicing|spllajsim|spllajsimi)\b/.test(d))return "41.0";
    if(qtyUnit!=="m"||!/\b(flet|flat|adss|indoor|kabllo|kabllos)\b/.test(d))return null;
    const fibers=fiberCount(d+" "+s);
    if(!fibers)return null;
    const range=fibers<=12?"1":fibers<=60?"2":fibers<=144?"3":null;
    if(!range)return null;
    // The operation, not the cable name alone, determines the contract position.
    const family=/\b(fryrje|fryrja|fryre|presion)\b/.test(s)?"30":
      /\b(gyp|gypa|futje|futja|futjen|futur|terheq|terheqja|terheqje)\b/.test(s)?"29":
      /\b(shtrir|shtrire|shtrirja|shtrirje|shtrirjen|shtrirjes|shtruar|shtrim|shtrimi|shtrime|kabllim|vendos|vendosje|montuar|instaluar)\b/.test(s)?"31":null;
    return family?family+"."+range:null;
  }
  function matchPosition(desc,qtyUnit,positions,sourceText){
    const d=norm(desc),fiber=fiberCount(d+" "+sourceText);
    const cleaned=d.replace(VERBS," ").replace(/\s+/g," ").trim();
    const candidates=(positions||[]).filter(p=>p&&p.is_active!==false&&unit(p.unit)===qtyUnit);
    const targetCode=expectedContractCode(desc,qtyUnit,sourceText);
    if(targetCode){
      const matches=candidates.filter(p=>String(p.contract_item_code||p.code||"").trim()===targetCode);
      if(matches.length===1)return {position:matches[0],fiber,contractCode:targetCode};
      return {position:null,fiber,candidates:matches,reason:matches.length?"duplicate_contract_code":"contract_position_not_found",contractCode:targetCode};
    }
    if(/\b(flet|flat|adss|indoor|kabllo|kabllos)\b/.test(cleaned)&&qtyUnit==="m"){
      return {position:null,fiber,candidates:[],reason:"cable_operation_or_fiber_range_missing"};
    }
    const special=(pattern)=>candidates.filter(p=>pattern.test(norm(p.name)+" "+norm(p.category)));
    let matches=[];
    if(/\bfundore\b/.test(cleaned))matches=special(/\bfundore\b/);
    else if(/\bkapse\b/.test(cleaned))matches=special(/\bkapse\b/);
    else if(/\b(fdb|ftb)\b/.test(cleaned))matches=special(/\b(fdb|ftb)\b|kuti shperndares|odf/);
    else if(/\b(xhunt|xhunta|junt|xhuntat)\b/.test(cleaned))matches=special(/xhunt|joint|junt|kuti shperndares|odf/);
    else if(/\b(spais|spajs|splais|splice|splicing|spllajsim|spllajsimi)\b/.test(cleaned))matches=special(/spais|spajs|splais|splice|spllajsim/);
    else {
      const terms=cleaned.split(" ").filter(x=>x.length>2);
      matches=candidates.filter(p=>{
        const label=norm(p.name)+" "+norm(p.code||"");
        return terms.length>0&&terms.filter(t=>label.includes(t)).length>=Math.min(2,terms.length);
      });
    }
    if(matches.length===1)return {position:matches[0],fiber};
    return {position:null,fiber,candidates:matches,reason:matches.length?"ambiguous_catalog_match":"no_catalog_match"};
  }
  function parse(description,positions,priceByPosition){
    const pieces=String(description??"").split(/[,;|\n]+|\s+dhe\s+|\s+pastaj\s+/i).map(x=>x.trim()).filter(Boolean);
    const parsed=[];
    const quantityPattern=/(\d+(?:[.,]\d+)?)\s*(km|kilomet(?:er|ra|ër)|metra|metër|meter|m|copë|cope|copa|pcs?|njësi|njesi|fije|fib(?:er|re)|fundore|kapse|fdb|ftb|xhunt(?:a)?|spais|spajs|splaisime|spajsime|k\.?o\.?)\b/i;
    const fallbackPattern=/(\d+(?:[.,]\d+)?)\s+([a-zëç.]+)/i;
    for(const part of pieces){
      const m=part.match(quantityPattern)||part.match(fallbackPattern);
      if(!m)continue;
      let quantity=Number(m[1].replace(",","."));
      if(!Number.isFinite(quantity)||quantity<=0||quantity>100000000)continue;
      const token=(m[2]||"").toLocaleLowerCase("sq-AL");
      let normalizedUnit=unit(token);
      if(normalizedUnit==="km"){quantity*=1000;normalizedUnit="m";}
      if(!["m","fije","cope"].includes(normalizedUnit))continue;
      const semanticUnit=["fundore","kapse","fdb","ftb","xhunt","xhunta","spais","spajs","splaisime","spajsime","k o","k.o"].includes(norm(token));
      const descriptor=(semanticUnit?part.replace(m[1]," "):part.replace(m[0]," ")).replace(/^[\s:–—-]+|[\s:–—-]+$/g,"").trim();
      if(!descriptor)continue;
      const found=matchPosition(descriptor,normalizedUnit,positions,part);
      const position=found.position;
      const itemType=classify(position,descriptor);
      const price=position&&priceByPosition instanceof Map?priceByPosition.get(position.id):null;
      const validPrice=price!==undefined&&price!==null&&Number.isFinite(Number(price))&&Number(price)>=0;
      const matchStatus=itemType==="material"?"matched":position&&itemType==="work"&&validPrice?"matched":"needs_review";
      parsed.push({
        source_text:part,item_name:descriptor,quantity,unit:normalizedUnit,
        dimensions:found.fiber?found.fiber+"F":null,item_type:itemType,
        matched_position_id:position?.id||null,
        contract_item_id:position?.contract_item_id||null,
        contract_item_code:position?.contract_item_code||found.contractCode||null,
        match_status:matchStatus,
        match_reason:matchStatus==="needs_review"?(found.reason||(!validPrice&&itemType==="work"?"contract_price_missing":"position_not_confirmed")):null,
        approved_unit_price:itemType==="work"&&validPrice?Number(price):null
      });
    }
    return parsed;
  }
  return {normalizeText:norm,normalizeUnit:unit,classify,expectedContractCode,parse};
});