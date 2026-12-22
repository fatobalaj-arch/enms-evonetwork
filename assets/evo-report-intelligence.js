(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.EVOReportIntelligence=factory();
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";

  function norm(value){
    return String(value??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
      .toLocaleLowerCase("sq-AL").replace(/[’'"]/g,"")
      .replace(/[^\p{L}\p{N}.]+/gu," ").trim().replace(/\s+/g," ");
  }

  function unit(value){
    const u=norm(value);
    if(["m","meter","metra","metre","meters","ml"].includes(u))return "m";
    if(["km","kilometer","kilometra","kilometër"].includes(u))return "km";
    if(["m3","meter kub","metra kub","meterkub","metrakub"].includes(u))return "m3";
    if(["m2","meter katror","metra katror","meterkatror","metrakatror"].includes(u))return "m2";
    if(["kg","kilogram","kilogramë","kilograme"].includes(u))return "kg";
    if(["ore","hour","hours","h"].includes(u))return "ore";
    if(["konsumator","konsumatore","klient","kliente","customer","ont","cpe","stb","gpon","drop"].includes(u))return "konsumator";
    if(["fije","fiber","fibers","fibre","fibra","f"].includes(u))return "fije";
    if([
      "cope","copë","copa","pcs","pc","njësi","njesi","fundore","kapse","kapse flat",
      "k o","k.o","k.o.","fdb","ftb","xhunt","xhunta","spais","spajs","spajsim",
      "splaisime","spajsime","puset","puseta","pusete","pusetat","vrima","vrime","shtylla","shtylle",
      "kabinet","kabinete","dollap","dollape","odf","patch panel","rack","splitter","spliter",
      "mbajtese","mbajtes","mbajtesi","prize","priza","kuti","kuti degezues","kapak","kapake",
      "kanaleta","kanalete","kanalet","gyp","gypa","pigtail","riparime","riparim","suvatime","suvatim"
    ].includes(u))return "cope";
    return u;
  }
  function isMaterialDescription(description){
    const d=norm(description);
    const hasCableContext=/\b(kabllo|kabllos|flet|adss|indoor|gyp|gypa|pehd|kanaleta|kanalete)\b/.test(d);
    const hasCableAction=/\b(shtrir|shtrire|shtrirja|mont|fryr|fut|terheq|vendos|instal)\w*\b/.test(d);
    const socketContext=/\b(prize|priza|adapter|pigtail)\b/.test(d);
    if(/\bk\.?\s*o\.?\b/.test(d))return !(hasCableContext&&hasCableAction);
    if(/\bkapse\s+flat\b|\bkapse\s+flate\b/.test(d))return !(hasCableContext&&hasCableAction);
    if(/\bfundore\b/.test(d))return !socketContext&&!(hasCableContext&&hasCableAction);
    if(/\bankorues\w*\b/.test(d))return !(hasCableContext&&hasCableAction);
    if(/\bmaterial i implementuar\b|\bmaterial i vendosur\b|\bmateriale te implementuara\b/.test(d))return !(hasCableContext&&hasCableAction);
    return false;
  }
  function classify(position,description){
    if(isMaterialDescription(description))return "material";
    if(!position)return "unknown";
    const category=norm(position.category),name=norm(position.name);
    if(/\bmateriale?\b/.test(category)||isMaterialDescription(name))return "material";
    return position.contract_item_id?"work":"unknown";
  }

  function fiberCount(value){
    const match=norm(value).match(/\b(2|4|8|12|24|48|60|72|96|144)\s*(?:f|fije)\b/);
    return match?Number(match[1]||match[2]||match[3]):null;
  }

  function diameter(value){
    const raw=String(value??"").toLocaleLowerCase("sq-AL");
    const match=raw.match(/(?:ø|diametri?\s*|fi\s*)(\d{1,3})\s*(?:mm)?\b|\b(\d{1,3})\s*mm\b/i)
      || raw.match(/\b(?:pehd|gyp|tub)\s*(?:ø\s*)?(\d{1,3})\b/i);
    return match?Number(match[1]||match[2]||match[3]):null;
  }
  function dimensions(value){
    const raw=String(value??"").toLocaleLowerCase("sq-AL").replace(/,/g,".");
    const match=raw.match(/(1\.6|4|6\.3)\s*x\s*(1\.6|2\.5|4|10|13)\b/);
    return match?match[1]+"x"+match[2]:null;
  }

  function expectedContractCode(description,qtyUnit,sourceText){
    const d=norm(description),s=norm(sourceText),all=(d+" "+s).trim();
    const has=re=>re.test(all);
    const fibers=fiberCount(all);
    const range=fibers&&fibers<=12?"1":fibers&&fibers<=60?"2":fibers&&fibers<=144?"3":null;

    if(qtyUnit==="m"){
      // Field reports commonly say "testuar gypat ekzistues"; map only when
      // the duct diameter identifies the contract's permeability-test tier.
      if(has(/\b(test|testuar|testimi|kontroll)\w*\b/)&&has(/\b(gypat|gypave|gyp|kanalizim)\b/)){
        const dia=diameter(all);
        if(dia&&dia<=70)return "26.1";
        if(dia&&dia>70)return "26.2";
      }
    }

    if(qtyUnit==="m3"){
      if(has(/\b(trase|kanal|grop|mih|germ|trasim)\w*\b/)){
        if(has(/\b(kategoria\s*(?:e\s*)?(?:4|5)|kategori(?:a)?\s*(?:4|5)|e katert|e peste|kater|peste)\b/))return "2.0";
        if(has(/\b(kategoria\s*(?:e\s*)?(?:2|3)|kategori(?:a)?\s*(?:2|3)|e dyte|e trete|dyte|trete)\b/))return "1.0";
        return null;
      }
      if(has(/\b(rere|reres|ranor|sand)\b/))return "4.0";
      if(has(/\b(zhavor|zhavorit|fraksion iv|gravel)\b/))return "5.0";
      if(has(/\b(thyer|thyerje|prer|rren|demol)\w*\b/)&&has(/\b(beton|asfalt|trotuar|rruge)\w*\b/))return "7.0";
      if(has(/\b(beton mb 30|beton mb30|betonarme|betonim)\b/))return "6.0";
      if(has(/\b(asfalt|asfaltim|asfaltuar)\w*\b/))return "8.0";
      if(has(/\b(bart|transport|largim)\w*\b/)&&has(/\b(dhe|dheut|depo|mbetje)\b/))return "22.0";
    }

    if(qtyUnit==="m2"&&has(/\b(kubez\w*|pllaka\w*|trotuar\w*)\b/)&&has(/\b(heq|vendos|nivelim|kthim|ripar)\w*\b/))return "10.0";
    if(qtyUnit==="kg"&&has(/\b(armatur|hekur|rrjete armature)\w*\b/))return "9.0";

    if(qtyUnit==="ore"){
      if(has(/\b(inxhinier|udheheqes|kualifikuar)\b/))return "48.1";
      if(has(/\b(teknik|instalues|bagerist|pakualifikuar)\b/))return "48.2";
      return null;
    }

    if(qtyUnit==="konsumator"){
      if(has(/\b(drop|rrjet sekondar ajror)\b/))return "44.0";
      if(has(/\b(gpon|ont|cpe|stb|konfigur|konfigurim|pranimi i sherbimit|instalim klient|aktivizim klient)\b/))return "43.0";
      if(has(/\b(rrjet i brendshem|ndertim i rrjetit te brendshem|nga kuti degez|deri ne prize|banes|shtepi)\b/))return "42.0";
      return null;
    }

    if(qtyUnit==="fije"){
      if(has(/\b(spais|spaisuar|spajs|spajsuar|splaisuar|splajsuar|spajsim\w*|splais|splice|splicing|fusion|spllajsim|spllajsimi)\b/))return "41.0";
      if(has(/\b(otdr|matje optike|testim optik)\b/))return "45.0";
      return null;
    }

    if(qtyUnit==="m"){
      if(has(/\b(trase|trasim|kanal|mih|germim)\w*\b/)&&has(/\b(makine speciale|frez|zhavor i ngjeshur)\b/))return "3.0";
      if(has(/\b(fezn|fe zn|gyp metalik)\b/))return "18.0";
      if(has(/\b(shpim|shpuar|shpimi)\w*\b/)&&has(/\b(nen rruge|nen rrugen|rruges)\b/)&&has(/\b(gyp|pehd|110|125)\b/))return "14.0";
      if(has(/\b(test|testimi|kontroll)\w*\b/)&&has(/\b(depertueshmer\w*|gypave|kanalizim)\b/)){
        const dia=diameter(all);
        return dia&&dia<=70?"26.1":dia&&dia>70?"26.2":null;
      }
      if(has(/\b(nxjerr|njerr|heq)\w*\b/)&&has(/\b(kabll|optik|bakri|pehd)\w*\b/)){
        const gauge=all.match(/\b(\d{1,3})\s*x\s*4\b/);
        const size=gauge?Number(gauge[1]):null;
        return size&&size>150?"27.3":size&&size>40?"27.2":has(/\b(pehd|gyp)\b/)?"27.2":"27.1";
      }
      if(has(/\b(pehd|gyp pe|gypa pe|tub pe)\b/)){
        const dia=diameter(all),double=/(?:2\s*x\s*(?:ø\s*)?50|dy\s+gyp|dy\s+gypa|dyfish)/i.test(String(description)+" "+String(sourceText));
        return dia===32?"23.1":dia===50?(double?"23.4":"23.2"):null;
      }
      if(has(/\b(gyp i brinjezuar|gypa te brinjezuar|gyp fleksibel)\b/)){
        const dia=diameter(all);
        return dia===16?"24.1":dia===32?"24.2":null;
      }
      if(has(/\b(kanalet|kanaleta|kanalete)\w*\b/)&&has(/\b(plastik\w*)\b/)){
        const dim=dimensions(sourceText+" "+description);
        return dim==="1.6x1.6"?"19.1":dim==="4x2.5"?"19.2":dim==="4x4"?"19.3":null;
      }
      if(has(/\b(kanalet|kanaleta|kanalete|u profil|profil metalik)\w*\b/)&&has(/\b(metal|u profil|zink|ngjyros)\w*\b/)){
        const dim=dimensions(sourceText+" "+description);
        return dim==="6.3x10"?"20.1":dim==="6.3x13"?"20.2":null;
      }
      if(has(/\b(skajor|skajore|bordur)\w*\b/))return "11.0";
      if(has(/\b(dokumentacion|skeme e trases|projektim teknik|gjendjes faktike)\b/))return "46.0";
      if(has(/\b(kabllo|kabll|flet|flat|adss|fiber|indoor)\w*\b/)){
        // 32.0 = aerial on poles; 29.x = pulled through ducts; 31.x = indoor gallery laying.
        const aerial=has(/\b(ajror|ajrore|shtyll|shtylla|shtylle|ankor|ankoruese)\w*\b/);
        const duct=has(/\b(gyp|gypa|gypave|kanalizim|duct|tub)\b/);
        const pulled=has(/\b(futje|futja|futur|terheq|terheqja|terheqje|terhequr)\w*\b/);
        const gallery=has(/\b(indoor|galeri|galerite|galerive|tavan|tavane|trar|metalike|brenda)\w*\b/);
        if(aerial)return "32.0";
        if(duct&&pulled)return range?"29."+range:null;
        // "Fryrje" is itself the named cable-installation method in the contract;
        // do not require the report to repeat the already implied duct context.
        if(has(/\b(fryrje|fryr|presion|blow)\b/))return range?"30."+range:null;
        if(gallery&&!duct)return range?"31."+range:null;
        // ADSS without a stated installation method must be reviewed, never guessed as aerial.
        if(has(/\b(adss)\b/))return null;
        if(has(/\b(futje|futja|futur|terheq|terheqja|terheqje|gyp|kanalizim|duct)\b/))return range?"29."+range:null;
        if(has(/\b(shtrir|shtrire|shtrirja|shtrirje|shtrirjen|shtrirjes|vendos|mont|instal|horizontal|vertikal|brenda|tavan|pa gyp|pa kanaleta)\w*\b/))return range?"31."+range:null;
        return null;
      }
    }

    if(qtyUnit==="cope"){
      if(has(/\b(puset|puseta|pusete|pusetat)\b/)&&has(/\b(pastr|pastrimi|pastruar|llum|berllok|uje|ujit)\w*\b/))return "25.0";
      if(has(/\b(puset|puseta|pusete|pusetat)\b/)&&has(/\b(prefabrik\w*|beton\w*|diameter 1000)\b/))return "15.0";
      if(has(/\b(vrima|vrime|shpim|shpuar|shpimi)\w*\b/)){
        if(has(/\b(beton|betonarme|pllake|puset|arme)\w*\b/))return "13.0";
        if(has(/\b(mur i brendshem|mure te brendshme|mur tulle|tulle|mur suvatuar|mur gipsi)\b/))return "12.0";
        return null;
      }
      if(has(/\b(kapak|kapaku|kapake)\b/)&&has(/\b(puset|pusete|pusetes)\b/))return "21.0";
      if(has(/\b(shtyll|shtylla|shtylle)\w*\b/)&&has(/\b(dru|druri)\b/))return "16.0";
      if(has(/\b(shtyll|shtylla|shtylle)\w*\b/)&&has(/\b(beton|betoni)\b/))return "17.0";
      if(has(/\bodf\b/)){
        const f=fiberCount(all);
        return f===48?"33.1":f===72?"33.2":null;
      }
      if(has(/\bpatch panel\b/)){
        const f=fiberCount(all);
        return f===12?"34.1":f===24?"34.2":null;
      }
      if(has(/\b(kabinet|kabinete|dollap|dollape|rack)\b/)){
        const size=all.match(/\b(18|28)\s*u\b|\b(18|28)u\b/);
        const value=size?Number(size[1]||size[2]):null;
        return value===18?"35.1":value===28?"35.2":null;
      }
      if(has(/\b(splitter|spliter|ndares optik)\b/))return "36.0";
      if(has(/\b(mbajtes\w*)\b/)&&has(/\b(metal|kabll|optik)\w*\b/))return "37.0";
      if(has(/\b(priz|priza|prize|adapter|pigtail)\w*\b/)&&has(/\b(optik|sc|pc|pigtail|adapter)\b/))return "38.0";
      if(has(/\b(kuti degez\w*|kuti shperndar\w*|kuti terminal\w*)\b/)&&has(/\b(kaset|spllas|splais|katet|degez)\w*\b/))return "39.0";
      if(has(/\b(fdb|ftb|xhunt|xhunta|junt|xhuntat|dollap distributiv|kuti shperndares optike)\b/))return "40.0";
      if(has(/\b(ripar|suvat|rigips|fasad|keramik)\w*\b/)&&has(/\b(mure|mur|siperfaq|vrime)\w*\b/))return "28.0";
    }
    return null;
  }

  function normalizeCode(value){
    return String(value||"").trim().replace(/^LOT4-/i,"").replace(/\.0$/,"");
  }

  function matchPosition(description,qtyUnit,positions,sourceText){
    const targetCode=expectedContractCode(description,qtyUnit,sourceText);
    const candidates=(positions||[]).filter(p=>p&&p.is_active!==false&&unit(p.unit)===qtyUnit);
    if(targetCode){
      const matches=candidates.filter(p=>normalizeCode(p.contract_item_code||p.code)===normalizeCode(targetCode));
      if(matches.length===1)return {position:matches[0],contractCode:targetCode};
      return {position:null,candidates:matches,reason:matches.length?"duplicate_contract_code":"contract_position_not_found",contractCode:targetCode};
    }
    const d=norm(description);
    if(qtyUnit==="m"&&/\b(flet|flat|adss|indoor|kabllo|kabllos)\b/.test(d)){
      return {position:null,candidates:[],reason:"cable_operation_or_fiber_range_missing"};
    }
    const terms=d.split(" ").filter(x=>x.length>2);
    const suggestions=candidates.map(position=>{
      const label=norm([position.name,position.contract_item_code].filter(Boolean).join(" "));
      const score=terms.filter(term=>label.includes(term)).length;
      return {position,score};
    }).filter(item=>item.score>=2).sort((a,b)=>b.score-a.score).slice(0,4);
    return {position:null,candidates:suggestions.map(item=>item.position),reason:suggestions.length?"fuzzy_match_requires_review":"no_catalog_match"};
  }

  function splitCompositePart(part,pattern){
    const globalPattern=new RegExp(pattern.source,"giu");
    const matches=[...part.matchAll(globalPattern)];
    if(matches.length<=1)return [part];
    const splitPoints=[];
    for(let i=1;i<matches.length;i++){
      const current=matches[i];
      const prefix=norm(part.slice(0,current.index));
      const currentUnit=unit(current[2]);
      const isFiberDimension=currentUnit==="fije"&&/\b(flet|flat|adss|indoor|kabllo|odf|patch panel|fdb|ftb|xhunt)\b/.test(prefix);
      // A cable's fibre count (e.g. "kabllo 48 fije 2000m") is a
      // descriptor, not a separate work quantity; keep the following metres.
      const isCableLengthAfterFiberCount=currentUnit==="m"
        &&/\b(flet|flat|adss|indoor|kabllo|kabllos)\b.*\b\d+\s*fije\b/.test(prefix);
      if(!isFiberDimension&&!isCableLengthAfterFiberCount)splitPoints.push(current.index);
    }
    if(!splitPoints.length)return [part];
    const output=[];
    let start=0;
    for(const point of splitPoints){
      const segment=part.slice(start,point).trim();
      if(segment)output.push(segment);
      start=point;
    }
    const tail=part.slice(start).trim();
    if(tail)output.push(tail);
    return output;
  }

  function splitWorkOperations(description){
    const clauses=String(description??"").split(/[,;|\n]+|\s+dhe\s+|\s+pastaj\s+|\s+\+\s+/i);
    const operationStart=/\b(?:jan(?:e)?|jane|eshte|esht|u)\s+(?:testuar|futur|vendosur|vendos|ber|bërë|mihur|shtrir\w*|terheq\w*|fryr\w*|montuar|montu\w*|pastruar|hapur)\b/giu;
    return clauses.flatMap(clause=>{
      const starts=[...clause.matchAll(new RegExp(operationStart.source,"giu"))];
      if(starts.length<2)return [clause.trim()].filter(Boolean);
      const output=[];
      const prefix=clause.slice(0,starts[0].index).trim();
      if(prefix)output.push(prefix);
      for(let i=0;i<starts.length;i++){
        const start=starts[i].index;
        const end=i+1<starts.length?starts[i+1].index:clause.length;
        const segment=clause.slice(start,end).trim();
        if(segment)output.push(segment);
      }
      return output;
    });
  }

  function parse(description,positions,priceByPosition){
    const pieces=splitWorkOperations(description).map(x=>x.trim()).filter(Boolean);
    const parsed=[];
    const quantityPattern=/(\d+(?:[.,]\d+)?)\s*(metra\s+kub|meter\s+kub|metra\s+katror|meter\s+katror|m³|m3|m²|m2|kg|kilogram|konsumator(?:ë|e)?|klient(?:ë|e|a)?|orë|ore|kilomet(?:er|ra|ër)|km|metra?|metër|meter|m|copë|cope|copa|pcs?|njësi|njesi|fije|fib(?:er|re)|fundore|kapse\s+flat|kapse|fdb|ftb|xhunt(?:a)?|spais|spajs|splaisime|spajsime|k\.?o\.?|puset(?:a|e|ë|at)?|puseta(?:t)?|pusetë|vrima|vrimë|shtylla|shtyllë|riparime|riparim|suvatime|suvatim|kabinete?|dollape?|odf|patch\s*panel|rack|splitter|spliter|mbajtëse|mbajtese|priza|prizë|kuti|kapak|drop|ont|cpe|stb|gpon|pigtail)(?=$|[^\p{L}\p{N}])/iu;
    for(const part of pieces.flatMap(piece=>splitCompositePart(piece,quantityPattern))){
      const quantityMatches=[...part.matchAll(new RegExp(quantityPattern.source,"giu"))];
      const m=quantityMatches.find(candidate=>{
        const prefix=norm(part.slice(0,candidate.index));
        const isFiberDimension=unit(candidate[2])==="fije"
          &&/\b(flet|flat|adss|indoor|kabllo|odf|patch panel|fdb|ftb|xhunt)\b/.test(prefix);
        return !isFiberDimension;
      });
      if(!m)continue;
      let quantity=Number(m[1].replace(",","."));
      if(!Number.isFinite(quantity)||quantity<=0||quantity>100000000)continue;
      const token=m[2]||"";
      let normalizedUnit=unit(token);
      if(normalizedUnit==="km"){quantity*=1000;normalizedUnit="m";}
      if(!["m","m3","m2","kg","ore","konsumator","fije","cope"].includes(normalizedUnit))continue;
      const semanticUnit=[
        "fundore","kapse flat","kapse","fdb","ftb","xhunt","xhunta","spais","spajs","spajsim","splaisime","spajsime",
        "k o","k.o","k.o.","puset","puseta","pusetat","pusete","vrima","vrime","shtylla","shtylle",
        "riparime","riparim","suvatime","suvatim","kabinet","kabinete","dollap","dollape",
        "odf","patch panel","rack","splitter","spliter","mbajtese","mbajtes","prize","priza",
        "kuti","kapak","drop","ont","cpe","stb","gpon","klient","kliente","konsumator","konsumatore","pigtail"
      ].includes(norm(token));
      const descriptor=(semanticUnit?part.replace(m[1]," "):part.replace(m[0]," "))
        .replace(/^[\s:–—-]+|[\s:–—-]+$/g,"").trim();
      if(!descriptor)continue;
      const found=matchPosition(descriptor,normalizedUnit,positions,part);
      const position=found.position;
      const itemType=classify(position,descriptor);
      const price=position&&priceByPosition instanceof Map?priceByPosition.get(position.id):null;
      const validPrice=price!==undefined&&price!==null&&Number.isFinite(Number(price))&&Number(price)>=0;
      const matchStatus=itemType==="material"?"matched":position&&itemType==="work"&&validPrice?"matched":"needs_review";
      const resolvedUnit=position?(position.contract_item_unit||position.unit||normalizedUnit):normalizedUnit;
      parsed.push({
        source_text:part,item_name:descriptor,quantity,unit:resolvedUnit,
        dimensions:fiberCount(descriptor+" "+part)?fiberCount(descriptor+" "+part)+"F":null,
        item_type:itemType,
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
