/* EVO installation-import parsing module. Parsing only; upload orchestration stays in app core. */
(function (global) {
  "use strict";
  function installNormalizeHeader(value){return String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
  function installMapRecords(rows){
   const aliases={
    customer_name:["emri dhe mbiemri","emri mbiemri","emri i klientit","emri klientit","klienti","abonenti","customer name","customer","full name","name","emri"],
    address:["adresa e instalimit","adresa","address","rruga","lokacioni","installation address"],
    area:["fshati","zona","qyteti","vendbanimi","area","region","municipality","komuna"],
    phone:["nr telefoni","nr tel","telefoni","telefon","phone","mobile","contact","kontakt","msisdn"],
    external_order_no:["id e porosise","id porosise","nr porosise","numri i porosise","order id","order number","order no","external order no","reference"],
    lc:["lc","lc code","kodi lc","kod lc","contract lc"],
    username:["username","user name","user","login","account username"],
    ott_username:["ott username","username ott","ott user","ott user name","ott login","ott account","ott email","email ott"],
    ott_code:["kodi ott","ott code","ott password","password ott","password","pin","activation code","activation pin","kodi"],
    modem_code:["modemi","modem","modem code","serial modem","model modem","router code"]
   };
   const normalize=installNormalizeHeader;
   const normalized=(rows||[]).map(row=>Object.fromEntries(Object.entries(row||{}).map(([key,value])=>[normalize(key),String(value??"").trim()])));
   return normalized.filter(row=>Object.values(row).some(Boolean)).map(row=>{
    const order={};for(const [key,names] of Object.entries(aliases)){
     const match=names.map(normalize).find(name=>row[name]!==undefined&&row[name]!=="");
     order[key]=match?row[match]:"";
    }
    return order;
   }).filter(x=>x.customer_name.length>1);
  }
  function installTelekomRow(b,c,e,f){
   const raw=String(e||"").trim();
   if(!raw)return null;
   const normalized=raw.replace(/[‐‑‒–—]/g,"-").replace(/\s+/g," ").trim();
   const match=normalized.match(/^(.*?)\s*-\s*(\+?\d[\d\s()-]{6,18})\s*-\s*(.+)$/i);
   const parts=String(f||"").split(",").map(x=>x.trim()).filter(Boolean);
   const name=match?match[1].trim():normalized;
   const phone=match?match[2].replace(/\D/g,""):"";
   let modem="",ott="";
   if(match){
    const tail=match[3].replace(/\s+/g,"").replace(/\s*-\s*OTT\s*-\s*/ig,"-OTT-");
    const ottMatch=tail.match(/^(.*?)-OTT-([A-Z0-9]{4,})$/i);
    if(ottMatch){modem=ottMatch[1].replace(/-+$/,"");ott=ottMatch[2]}
  
   }
   return {customer_name:name,address:String(b||"").trim(),area:String(c||"").trim(),phone,modem_code:modem,ott_username:parts[0]||"",ott_code:ott};
  }
  function installParseTelekomSheet(sheet,XLSX){
   const matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:"",raw:false});
   if(!matrix.length)return [];
   const norm=installNormalizeHeader;
   const headerAliases=["customer name","full name","emri i klientit","emri","ott username","username","ott code","kodi ott","phone","telefoni","address","adresa"];
   let headerIndex=-1,bestScore=0;
   for(let i=0;i<Math.min(matrix.length,15);i++){
    const cells=(matrix[i]||[]).map(norm);
    const score=headerAliases.filter(h=>cells.includes(norm(h))).length;
    if(score>bestScore){bestScore=score;headerIndex=i}
   }
   if(bestScore>=2){
    const headers=matrix[headerIndex].map((h,i)=>String(h||"Kolona "+(i+1)).trim());
    const records=matrix.slice(headerIndex+1).filter(row=>(row||[]).some(v=>String(v??"").trim())).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row?.[i]??""])));
    const mapped=installMapRecords(records);
    if(mapped.length)return mapped;
   }
   // Legacy Telekom export: keep the historic layout as a fallback only when no usable header row exists.
   const data=matrix.map(r=>installTelekomRow(r[1],r[2],r[4],r[5])).filter(Boolean);
   if(data.length)return data;
   return installMapRecords(XLSX.utils.sheet_to_json(sheet,{defval:"",raw:false}));
  }
  function installParseLabeledOcr(text){
   const lines=String(text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
   const find=re=>{for(const line of lines){const m=line.match(re);if(m&&m[1])return m[1].replace(/^[:：= -]+|[:：= -]+$/g,"").trim()}return ""};
   const name=find(/^(?:EMRI(?:\s+I\s+KLIENTIT)?|KLIENTI|CUSTOMER(?:\s+NAME)?|FULL\s+NAME)\s*[:：= -]?\s*(.+)$/i);
   const area=find(/^(?:ZONA|FSHATI|QYTETI|VENDBANIMI|AREA)\s*[:：= -]?\s*(.+)$/i);
   const phoneRaw=find(/^(?:NUMRI(?:\s+I)?|NR(?:\s+TEL)?|TELEFONI|PHONE|MOBILE)\s*[:：= -]?\s*(.+)$/i);
   const modem=find(/^(?:MODEMI|MODEM(?:\s+CODE)?)\s*[:：= -]?\s*(.+)$/i);
   const ott=find(/^(?:OTT(?:\s+CODE)?|KODI\s+OTT)\s*[:：= -]?\s*(.+)$/i);
   const username=find(/^(?:USERNAME(?:\s+OTT)?|OTT\s+USERNAME|USER\s+NAME)\s*[:：= -]?\s*(.+)$/i);
   const phone=phoneRaw.replace(/[^\d+]/g,"");
   if(name.length<3||phone.replace(/\D/g,"").length<8)return [];
   return [{customer_name:name,area,phone,modem_code:modem,ott_code:ott,ott_username:username,_ocr_line:"Verifiko të gjitha fushat e lexuara nga formulari para ruajtjes."}];
  }
  function installParseTelekomOcr(words,width){
   const valid=(words||[]).filter(w=>w.text&&w.text.trim()&&w.confidence>=35&&w.bbox);
   const normalized=valid.map(w=>({text:w.text.trim(),x:(w.bbox.x0+w.bbox.x1)/2,y:(w.bbox.y0+w.bbox.y1)/2,h:w.bbox.y1-w.bbox.y0})).sort((a,b)=>a.y-b.y);
   const heights=normalized.map(w=>w.h).filter(h=>h>0).sort((a,b)=>a-b);
   const medianH=heights.length?heights[Math.floor(heights.length/2)]:18;
   const tolerance=Math.max(4,Math.min(9,medianH*.34));
   const rows=[];
   for(const word of normalized){
    let row=null,best=Infinity;
    for(const candidate of rows){
     const delta=Math.abs(candidate.y-word.y);
     if(delta<=tolerance&&delta<best){row=candidate;best=delta}
    }
    if(!row){row={y:word.y,words:[]};rows.push(row)}
    row.words.push(word);
    const ys=row.words.map(w=>w.y).sort((a,b)=>a-b);
    row.y=ys[Math.floor(ys.length/2)];
   }
   const orders=[];
   for(const row of rows.sort((a,b)=>a.y-b.y)){
    const cells=["","","",""];
    for(const w of row.words.sort((a,b)=>a.x-b.x)){
     const p=w.x/width,idx=p<.268?0:p<.325?1:p<.735?2:3;
     cells[idx]+=(cells[idx]?" ":"")+w.text;
    }
    const parsed=installTelekomRow("",[cells[0],cells[1]].filter(Boolean).join(" "),cells[2],cells[3]);
    if(parsed&&parsed.customer_name.length>2&&parsed.phone.length>=8){
     parsed.customer_name=parsed.customer_name.replace(/^[-–\s]+|[-–\s]+$/g,"").trim();
     orders.push(parsed);
    }
   }
   return orders;
  }
  function installParseCsv(text){
   const records=[],rows=[];let field="",row=[],quoted=false;
   for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted}else if(ch===','&&!quoted){row.push(field);field=""}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=""}else field+=ch}
   row.push(field);if(row.some(x=>x.trim()))rows.push(row);
   const head=rows.shift()||[];for(const cells of rows)records.push(Object.fromEntries(head.map((key,i)=>[key,cells[i]||""])));return records;
  }
  global.EvoInstallationImport = Object.freeze({ installNormalizeHeader, installMapRecords, installTelekomRow, installParseTelekomSheet, installParseLabeledOcr, installParseTelekomOcr, installParseCsv });
})(window);
