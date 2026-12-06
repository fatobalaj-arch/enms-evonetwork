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
    if(["cope","copë","copa","pcs","pc","njësi","njesi","fundore","kapse","fdb","xhunt","xhunta","spais","spajs","splaisime","spajsime"].includes(u))return "cope";
    return u;
  }
  const MATERIAL=/material|materiali|fundore|kapse|ankor|akses|pajisje|pigtell|pigta|consumable/;
  const VERBS=/\b(sot|kemi|kam|kane|kan|eshte|jane|u|te|ne|per|dhe|pastaj|montuar|montu|vendosur|vendos|shtrire|shtrir|terhequr|terheq|bere|behet|kryer|kryem|instaluar|instalu|punuar|realizuar|rregulluar|perfshire|perfshihet)\b/g;
  function classify(position){
    if(!position)return "unknown";
    const category=norm(position.category),name=norm(position.name);
    if(MATERIAL.test(category+" "+name))return "material";
    return position.contract_item_id?"work":"unknown";
  }
  function matchPosition(desc,qtyUnit,positions){
    const d=norm(desc),fiber=(d.match(/\b(2|4|8|12|24|48|72|96|144)\s*(?:f|fije)\b/)||[])[1]||null;
    const cleaned=d.replace(VERBS," ").replace(/\s+/g," ").trim();
    const candidates=(positions||[]).filter(p=>p&&p.is_active!==false&&unit(p.unit)===qtyUnit);
    const special=(pattern)=>candidates.filter(p=>pattern.test(norm(p.name)+" "+norm(p.category)));
    let matches=[];
    if(/\bfundore\b/.test(cleaned))matches=special(/\bfundore\b/);
    else if(/\bkapse\b/.test(cleaned))matches=special(/\bkapse\b/);
    else if(/\b(fdb|ftb)\b/.test(cleaned))matches=special(/\b(fdb|ftb)\b/);
    else if(/\b(xhunt|xhunta|junt|xhuntat)\b/.test(cleaned))matches=special(/xhunt|joint|junt/);
    else if(/\b(spais|spajs|splais|splice|splicing|spajsim|splaisim)\b/.test(cleaned))matches=special(/spais|spajs|splais|splice/);
    else if(/\b(flet|flat|adss|indoor|kabllo|kabllos)\b/.test(cleaned)){
      matches=candidates.filter(p=>{
        const label=norm(p.name)+" "+norm(p.code);
        const cable=/flet|flat|adss|indoor|kabllo/.test(cleaned);
        return cable&&(/flet|flat|adss|indoor|kabllo/.test(label)||norm(p.category)==="cable")&&
          (!fiber||new RegExp("\\b"+fiber+"\\s*f\\b").test(label.replace(/(\d+)f\b/g,"$1 f"))||label.includes(fiber+"f"));
      });
    } else {
      const terms=cleaned.split(" ").filter(x=>x.length>2);
      matches=candidates.filter(p=>{
        const label=norm(p.name)+" "+norm(p.code||"");
        return terms.length>0&&terms.filter(t=>label.includes(t)).length>=Math.min(2,terms.length);
      });
    }
    // A unique, semantically exact alias is safe. Ambiguous and fuzzy cases stay in review.
    if(matches.length===1)return {position:matches[0],fiber};
    return {position:null,fiber,candidates:matches};
  }
  function parse(description,positions,priceByPosition){
    const pieces=String(description??"").split(/[,;|\n]+|\s+dhe\s+|\s+pastaj\s+/i).map(x=>x.trim()).filter(Boolean);
    const parsed=[];
    const quantityPattern=/(\d+(?:[.,]\d+)?)\s*(km|kilomet(?:er|ra|ër)|metra|metër|meter|m|copë|cope|copa|pcs?|njësi|njesi|fije|fib(?:er|re)|fundore|kapse|fdb|ftb|xhunt(?:a)?|spais|spajs|splaisime|spajsime)\b/i;
    const fallbackPattern=/(\d+(?:[.,]\d+)?)\s+([a-zëç]+)/i;
    for(const part of pieces){
      const m=part.match(quantityPattern)||part.match(fallbackPattern);
      if(!m)continue;
      let quantity=Number(m[1].replace(",","."));
      if(!Number.isFinite(quantity)||quantity<=0)continue;
      const token=(m[2]||"").toLocaleLowerCase("sq-AL");
      let normalizedUnit=unit(token);
      if(normalizedUnit==="km"){quantity*=1000;normalizedUnit="m";}
      if(!["m","fije","cope"].includes(normalizedUnit))continue;
      const semanticUnit=["fundore","kapse","fdb","ftb","xhunt","xhunta","spais","spajs","splaisime","spajsime"].includes(norm(token));
      const descriptor=(semanticUnit?part.replace(m[1]," "):part.replace(m[0]," ")).replace(/^[\s:–—-]+|[\s:–—-]+$/g,"").trim();
      if(!descriptor)continue;
      const found=matchPosition(descriptor,normalizedUnit,positions);
      const position=found.position;
      const itemType=classify(position);
      const price=position&&priceByPosition instanceof Map?priceByPosition.get(position.id):null;
      parsed.push({
        source_text:part,item_name:descriptor,quantity,unit:normalizedUnit,
        dimensions:found.fiber?found.fiber+"F":null,item_type:itemType,
        matched_position_id:position?.id||null,
        match_status:position&&itemType!=="unknown"?"matched":"needs_review",
        approved_unit_price:itemType==="work"&&price!==undefined&&price!==null?Number(price):null,
        review_reason:!position?(found.candidates?.length>1?"ambiguous_position":"position_not_found"):
          itemType==="unknown"?"category_not_classified":itemType==="work"&&(price===undefined||price===null)?"contract_price_missing":null
      });
    }
    return parsed;
  }
  return {normalizeText:norm,normalizeUnit:unit,classify,parse};
});