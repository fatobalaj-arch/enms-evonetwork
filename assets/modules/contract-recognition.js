/* EVO contract/construction description recognition module. Pure parser; no database or UI side effects. */
(function (global) {
  "use strict";
  function parseEvoConstructionWork(description,positions){
   const normalize=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}.]+/gu," ").trim();
   const segments=String(description||"").split(/[\n;]+|\b(?:dhe|edhe)\s+(?=\d|jan\b|kemi\b|eshte\b|u\b)/i).map(x=>x.trim()).filter(Boolean),out=[];
   const find=code=>(positions||[]).find(p=>p.is_active!==false&&(!p.category||p.category==="Punët ndërtimore dhe profesionale")&&String(p.code||p.position_no||"").replace(/^LOT4-/i,"").replace(/\.0$/,"")===String(code).replace(/\.0$/,""));
   const qty=(text,pattern)=>{const m=text.match(pattern);return m?Number(m[1].replace(",",".")):null};
   for(const line of segments){const n=normalize(line);let code=null,q=null,unit=null,ambiguous=false,candidates=[];
    const put=(c,v,u)=>{code=c;q=v;unit=u};
    if(/\b(puset|puseta|pusetat)\b/.test(n)&&/\b(pastr|pastrimi|pastruar|pastrimin|llum|berllok|uje|ujit)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:puseta|pusetat)\b/);put("25",q,"copë")}
    else if(/\b(vrima|vrime|shpim|shpime|shpuar)\b/.test(n)&&!(/\b(nen rruge|rruges)\b/.test(n)&&/\b(gyp|pehd|110|125)\b/.test(n))){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:vrima|vrime|shpime?)\b/);if(/\b(beton|betonarme|pllake|puset|arme)\w*/.test(n))put("13",q,"copë");else if(/\b(mur i brendshem|mure te brendshme|mur tulle|tulle|mur suvatuar|mur gipsi)\b/.test(n))put("12",q,"copë");else{ambiguous=true;unit="copë";candidates=["12","13"].map(find).filter(Boolean)}}
    else if(/\b(trase|kanal|grop|mih|germ|trasim)\w*/.test(n)&&/\b(m3|m³|meter kub|metra kub)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³|meter kub|metra kub)\b/);put(/\b(kategoria 4|kategoria e katert|kategoria 5|kategoria e peste)\b/.test(n)?"2":"1",q,"m³")}
    else if(/\b(rere|reres|ranor)\b/.test(n)&&/\b(m3|m³)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³)\b/);put("4",q,"m³")}
    else if(/\b(zhavor|zhavorit|fraksion iv)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³)\b/);put("5",q,"m³")}
    else if(/\b(beton mb 30|beton mb30|betonarme|betonim)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³)\b/);put("6",q,"m³")}
    else if(/\b(kub[eë]za|pllaka|trotuar|asfalt|kthim ne gjendjen paraprake)\b/.test(n)&&/\d+(?:[.,]\d+)?\s*(?:m2|m²|metra katror[eë])\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m2|m²|metra katror[eë])\b/);put("10",q,"m²")}
    else if(/\b(mont|vendos|instal)\w*\b/.test(n)&&/\b(puset|pusetat)\b/.test(n)&&/\b(prefabrik|beton|diameter 1000)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|puseta)\b/);put("15",q,"copë")}
    else if(/\b(bart|transport|largim)\w*\b/.test(n)&&/\b(dhe|dheut|depo|mbetje)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³)\b/);put("22",q,"m³")}
    else if(/\b(test|testimi|kontroll)\w*\b/.test(n)&&/\b(depertueshmeri|depertueshmerie|gypave|kanalizim)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);const d=n.match(/(?:ø|diametri?\s*)(\d{2,3})\b/);put(d?(Number(d[1])<=70?"26.1":"26.2"):null,q,"metër");if(!d){ambiguous=true;candidates=["26.1","26.2"].map(find).filter(Boolean)}}
    else if(/\b(fryrje|fryr|presion|blow)\w*\b/.test(n)&&/\b(kabll|flet|adss|fiber)\w*\b/.test(n)&&/\b(gyp|gypa|kanalizim)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|metra|meter)\b/);const f=qty(n,/(\d{1,3})\s*(?:fije|f)\b/),tier=f>=1&&f<=12?"1":f>=24&&f<=60?"2":f>=72&&f<=144?"3":null;put(tier?"30."+tier:null,q,"metër");if(!tier)continue}
    else if(/\b(fut|terheq|terheqje)\w*\b/.test(n)&&/\b(kabll|flet|adss|fiber)\w*\b/.test(n)&&/\b(gyp|gypa|kanalizim)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|metra|meter)\b/);const f=qty(n,/(\d{1,3})\s*(?:fije|f)\b/),tier=f>=1&&f<=12?"1":f>=24&&f<=60?"2":f>=72&&f<=144?"3":null;put(tier?"29."+tier:null,q,"metër");if(!tier)continue}
    else if(/\b(trase|trasim|kanal|mih|germim)\w*\b/.test(n)&&/\b(makine speciale|frez|asfalt|beton|zhavor i ngjeshur)\b/.test(n)&&/\d+(?:[.,]\d+)?\s*(?:m|meter|metra)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);put("3",q,"metër")}
    else if(/\b(thyer|prer|rren|demol)\w*\b/.test(n)&&/\b(beton|asfalt|trotuar|rruge)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³)\b/);put("7",q,"m³")}
    else if(/\b(asfalt|asfaltim|asfaltuar)\w*\b/.test(n)&&/\b(m3|m³)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m3|m³)\b/);put("8",q,"m3")}
    else if(/\b(armatur|hekur|rrjete armature)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*kg\b/);put("9",q,"kg")}
    else if(/\b(skajor|skajore|bordur)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);put("11",q,"m")}
    else if(/\b(shpim|shpuar|shpimi)\w*\b/.test(n)&&/\b(nen rruge|rruges)\b/.test(n)&&/\b(gyp|pehd|110|125)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);put("14",q,"metër")}
    else if(/\b(shtyll|shtylla)\w*\b/.test(n)&&/\b(dru|druri)\b/.test(n)&&/\b(mont|ngrit|vendos|hap)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|shtylla|shtylle)\b/);put("16",q,"copë")}
    else if(/\b(shtyll|shtylla)\w*\b/.test(n)&&/\b(beton|betoni)\b/.test(n)&&/\b(mont|ngrit|vendos|hap)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|shtylla|shtylle)\b/);put("17",q,"copë")}
    else if(/\b(fezn|fe zn|gyp metalik)\b/.test(n)&&/\b(ure|ura|ndertese)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);put("18",q,"metër")}
    else if(/\b(kapak|kapaku|kapake)\b/.test(n)&&/\b(puset|pusete|pusetes)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|kapak|kapake)\b/);put("21",q,"copë")}
    else if(/\b(pehd|gyp pe|gypa pe|tub pe)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);const d=n.match(/(?:ø|diametri?\s*)(32|50)\b/),dbl=/\b(2x|dy gyp|dy gypa)\b/.test(n);const code=d?.[1]==="32"?"23.1":d?.[1]==="50"?(dbl?"23.4":"23.2"):null;put(code,q,"metër");if(!code){ambiguous=true;candidates=["23.1","23.2","23.4"].map(find).filter(Boolean)}}
    else if(/\b(gyp i brinjezuar|gypa te brinjezuar|gyp fleksibel)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);const d=n.match(/(?:ø|diametri?\s*)(16|32)\b/);put(d?"24."+(d[1]==="16"?"1":"2"):null,q,"metër");if(!d){ambiguous=true;candidates=["24.1","24.2"].map(find).filter(Boolean)}}
    else if(/\b(test|testimi|kontroll)\w*\b/.test(n)&&/\b(depertueshmeri|gypave|kanalizim)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);const d=n.match(/(?:ø|diametri?\s*)(\d{2,3})\b/);put(d&&Number(d[1])<=70?"26.1":d?"26.2":null,q,"metër");if(!d){ambiguous=true;candidates=["26.1","26.2"].map(find).filter(Boolean)}}
    else if(/\b(nxjerr|njerr|heq)\w*\b/.test(n)&&/\b(kabll|optik|bakri|pehd)\w*\b/.test(n)&&/\b(depo|kanalizim|kanal)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|meter|metra)\b/);const gauge=qty(n,/(?:mbi\s*)?(\d{1,3})\s*x\s*4\b/);put(gauge&&gauge>150?"27.3":gauge&&gauge>40?"27.2":/\b(pehd|gyp)\b/.test(n)?"27.2":"27.1",q,"metër")}
    else if(/\b(ripar|suvat|rigips|fasad|keramik)\w*\b/.test(n)&&/\b(mure|mur|siperfaq|vrime)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|riparime)\b/);put("28",q,"copë")}
    else if(/\bodf\b/.test(n)&&/\b(mont|instal|vendos)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|njesi)\b/);const f=qty(n,/(48|72)\s*(?:fije|f)\b/);if(f===48)put("33.1",q,"copë");else if(f===72)put("33.2",q,"copë");else{ambiguous=true;unit="copë";candidates=["33.1","33.2"].map(find).filter(Boolean)}}
    else if(/\bpatch panel\b/.test(n)&&/\b(mont|instal|vendos)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|njesi)\b/);const f=qty(n,/(12|24)\s*(?:fije|f)\b/);if(f===12)put("34.1",q,"copë");else if(f===24)put("34.2",q,"copë");else{ambiguous=true;unit="copë";candidates=["34.1","34.2"].map(find).filter(Boolean)}}
    else if(/\b(kabinet|kabinete|dollap|dollape)\w*\b/.test(n)&&/\b(jasht|mont|instal)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|njesi)\b/);const u=qty(n,/(18|28)\s*u\b/);put(u===28?"35.2":"35.1",q,"copë");if(!u){ambiguous=true;candidates=["35.1","35.2"].map(find).filter(Boolean)}}
    else if(/\b(splitter|spliter|ndares optik)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|njesi)\b/);put("36",q,"copë")}
    else if(/\b(mbajtes|mbajtesi|mbajtesit)\w*\b/.test(n)&&/\b(metal|kabll|optik)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|njesi)\b/);put("37",q,"copë")}
    else if(/\b(priz|priza|prize|adapter|pigtail)\w*\b/.test(n)&&/\b(optik|sc|pc)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|priza)\b/);put("38",q,"copë")}
    else if(/\b(kuti degez|kuti shperndar|kuti terminal)\w*\b/.test(n)&&/\b(mont|instal|vendos)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|kuti)\b/);put("39",q,"copë")}
    else if(/\b(instalim klient|instalimi klient|ont|cpe|stb)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:klient|konsumator|instalime)\b/);put("43",q,"konsumator")}
    else if(/\b(drop|rrjet sekondar)\b/.test(n)&&/\b(klient|konsumator|prize)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:klient|konsumator|priza)\b/);put("44",q,"konsumator")}
    else if(/\b(rrjet i brendshem|instalim i brendshem)\b/.test(n)&&/\b(klient|konsumator|shtepi|banes)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:klient|konsumator|shtepi|banesa)\b/);put("42",q,"konsumator")}
    else if(/\b(punetor|inxhinier|bagerist|teknik instalues)\b/.test(n)&&/\b(ore|ore)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*ore\b/);put(/\b(inxhinier|udheheqes|kualifikuar)\b/.test(n)?"48.1":"48.2",q,"orë")}
    else if(/\b(kanalet|kanaleta|kanalete)\w*\b/.test(n)&&/\b(plastik|metal|u profil)\w*/.test(n)){const d=n.match(/(1\.6\s*x\s*1\.6|4\s*x\s*2\.5|4\s*x\s*4|6\.3\s*x\s*10|6\.3\s*x\s*13)/);const key=d?(d[1].replace(/\s/g,"")==="1.6x1.6"?"19.1":d[1].replace(/\s/g,"")==="4x2.5"?"19.2":d[1].replace(/\s/g,"")==="4x4"?"19.3":d[1].replace(/\s/g,"")==="6.3x10"?"20.1":"20.2"):null;q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|metra|meter)\b/);put(key,q,"metër");if(!key)ambiguous=true}
    else if(/\b(shtrir|shtrirje)\w*\b/.test(n)&&/\b(kabll|flet|adss|fiber)\w*\b/.test(n)&&/\b(ajror|shtyll)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|metra|meter)\b/);put("32",q,"metër")}
    else if(/\b(patch panel)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|njesi)\b/);const f=qty(n,/(12|24)\s*(?:fije|f)\b/);if(f===12)put("34.1",q,"copë");else if(f===24)put("34.2",q,"copë");else{ambiguous=true;unit="copë";candidates=["34.1","34.2"].map(find).filter(Boolean)}}
    else if(/\b(odf|dollap distributiv|kuti shperndares|xhunt|fdb)\b/.test(n)&&/\b(mont|instal|vendos)\w*/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:cope|copa|xhunta|fdb)\b/);put("40",q,"copë")}
    else if(/\b(spaj|splaj|splicing|fusion)\w*\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:fije|f)\b/);put("41",q,"fije")}
    else if(/\b(otdr|matje optike|testim optik)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:fije|f)\b/);put("45",q,"fije")}
    else if(/\b(dokumentacion|skeme e trases|projektim teknik)\b/.test(n)){q=qty(n,/(\d+(?:[.,]\d+)?)\s*(?:m|metra|meter)\b/);put("46",q,"metër")}
    if(!code&&!ambiguous){
     const amount=line.match(/(\d+(?:[.,]\d+)?)\s*(m³|m3|m²|m2|metra?|meter|copë|cope|konsumatorë?|fije|orë|ore|kg)\b/i);
     if(q==null&&amount)q=Number(amount[1].replace(",","."));
     const action=/\b(mont|shtr|fut|terheq|terhiq|fry|spaj|splaj|instal|vendos|mat|hap|mih|germ|ripar|ngrit|heq|pastr|bart|transport|test|ndert|ndër)\w*/.test(n);
     const ignored=new Set(["dhe","ose","per","nga","ne","me","sipas","deri","gjate","gjatesi","punet","pune","eshte","jane","kemi","u","te","i","e","të","në","për","nga","kabllo","kabllos","kabllon","optik","optike","rrjetit"]);
     const tokens=[...new Set(n.split(" ").filter(w=>w.length>=3&&!ignored.has(w)&&!/^\d/.test(w)).map(w=>w.length>=6?w.slice(0,5):w))];
     const ranked=(positions||[]).filter(p=>p.is_active!==false&&(!p.category||p.category==="Punët ndërtimore dhe profesionale")&&String(p.code||"").startsWith("LOT4-")).map(p=>{
      const text=normalize([p.name,p.description].filter(Boolean).join(" "));
      return {p,score:tokens.filter(w=>text.includes(w)).length};
     }).sort((a,b)=>b.score-a.score);
     if(action&&ranked[0]?.score>=2&&ranked[0].score-(ranked[1]?.score||0)>=2){
      const p=ranked[0].p;code=String(p.code||"").replace(/^LOT4-/i,"");unit=p.unit||unit;
     }else if(action&&ranked[0]?.score>=2){
      ambiguous=true;candidates=ranked.filter(x=>x.score>=ranked[0].score-1).slice(0,4).map(x=>x.p);unit=ranked[0].p.unit||unit;
     }
    }
    if(ambiguous){out.push({ambiguous:true,quantity:q,unit:unit||"copë",candidateIds:candidates.map(x=>x.id),label:"Përshkrimi kërkon verifikim. Zgjidh pozicionin e saktë të kontratës.",source_line:line});continue}
    if(code&&q>0){const p=find(code);if(p)out.push({position_id:p.id,quantity:q,unit:p.unit||unit,label:(p.code||code)+" — "+p.name,source_line:line})}
   }
   return out;
  }
  global.EvoContractRecognition = Object.freeze({ parse: parseEvoConstructionWork });
})(window);
