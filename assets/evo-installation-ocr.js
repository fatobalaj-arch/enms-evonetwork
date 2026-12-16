(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.EVOInstallationOCR=factory();
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";

  function detectVerticalBoundaries(imageData){
    if(!imageData||!imageData.data||!imageData.width||!imageData.height)return null;
    const width=imageData.width,height=imageData.height,data=imageData.data;
    const dark=new Uint32Array(width);
    for(let y=0;y<height;y++){
      const offset=y*width*4;
      for(let x=0;x<width;x++){
        const i=offset+x*4;
        const luminance=(data[i]*299+data[i+1]*587+data[i+2]*114)/1000;
        if(luminance<145&&data[i+3]>100)dark[x]++;
      }
    }
    const threshold=0.22;
    const candidates=[];
    let start=-1;
    for(let x=1;x<width-1;x++){
      const ratio=dark[x]/height;
      if(ratio>=threshold){if(start<0)start=x}
      else if(start>=0){
        const end=x-1;
        if(end-start<=8){
          let best=start,bestCount=dark[start];
          for(let k=start+1;k<=end;k++)if(dark[k]>bestCount){best=k;bestCount=dark[k]}
          if(best>width*.025&&best<width*.975)candidates.push({x:best,ratio:bestCount/height});
        }
        start=-1;
      }
    }
    if(start>=0){
      const end=width-2;
      let best=start,bestCount=dark[start];
      for(let k=start+1;k<=end;k++)if(dark[k]>bestCount){best=k;bestCount=dark[k]}
      if(best>width*.025&&best<width*.975)candidates.push({x:best,ratio:bestCount/height});
    }
    candidates.sort((a,b)=>a.x-b.x);
    const minGap=Math.max(18,width*.035),separators=[];
    for(const candidate of candidates){
      const last=separators[separators.length-1];
      if(!last||candidate.x-last.x>=minGap)separators.push(candidate);
      else if(candidate.ratio>last.ratio)separators[separators.length-1]=candidate;
    }
    if(separators.length<5||separators.length>10)return null;
    return [0,...separators.map(x=>x.x),width];
  }

  function parseWords(words,width,boundaries){
    const valid=(words||[]).filter(w=>w&&w.text&&String(w.text).trim()&&Number(w.confidence??100)>=25&&w.bbox);
    if(!valid.length||!Number(width))return [];
    const normalized=valid.map(w=>({
      text:String(w.text).trim().replace(/\\s+/g," "),
      x:(Number(w.bbox.x0)+Number(w.bbox.x1))/2,
      y:(Number(w.bbox.y0)+Number(w.bbox.y1))/2,
      h:Math.max(1,Number(w.bbox.y1)-Number(w.bbox.y0)),
      confidence:Number(w.confidence??100)
    })).sort((a,b)=>a.y-b.y||a.x-b.x);
    const heights=normalized.map(w=>w.h).sort((a,b)=>a-b);
    const medianH=heights[Math.floor(heights.length/2)]||16;
    const tolerance=Math.max(4,Math.min(11,medianH*.5));
    const lines=[];
    for(const word of normalized){
      let line=null,best=Infinity;
      for(const candidate of lines){
        const delta=Math.abs(candidate.y-word.y);
        if(delta<=tolerance&&delta<best){line=candidate;best=delta}
      }
      if(!line){line={y:word.y,words:[]};lines.push(line)}
      line.words.push(word);
      const ys=line.words.map(w=>w.y).sort((a,b)=>a-b);
      line.y=ys[Math.floor(ys.length/2)];
    }
    const edges=Array.isArray(boundaries)&&boundaries.length>=9?boundaries:null;
    const columnCount=edges?edges.length-1:8;
    const cuts=[.04,.145,.30,.41,.615,.69,.77];
    function cellIndex(x){
      if(edges){
        let i=edges.findIndex((edge,n)=>n>0&&x<edge)-1;
        return Math.max(0,Math.min(columnCount-1,i<0?columnCount-1:i));
      }
      const p=x/width;
      return cuts.findIndex(c=>p<c)<0?7:cuts.findIndex(c=>p<c);
    }
    const lineRows=lines.sort((a,b)=>a.y-b.y).map(line=>{
      const cells=Array.from({length:columnCount},()=>[]);
      for(const word of line.words.sort((a,b)=>a.x-b.x))cells[cellIndex(word.x)].push(word);
      return cells.map(cell=>cell.map(w=>w.text).join(" ").replace(/\\s+/g," ").trim());
    });
    // A numbered first column marks the start of a customer record. Wrapped text
    // in every other cell is accumulated until the next numbered customer.
    const records=[];
    let current=null;
    if(columnCount<9){
      for(const cells of lineRows)records.push(Array.from({length:9},(_,i)=>cells[i]||""));
    }else for(const cells of lineRows){
      const serial=String(cells[0]||"").replace(/[^0-9]/g,"");
      const hasName=String(cells[1]||"").trim().length>1;
      const starts=!!serial&&hasName;
      if(starts){
        current=Array.from({length:8},(_,i)=>cells[i]||"");
        records.push(current);
      }else if(current){
        for(let i=1;i<8;i++){
          if(cells[i])current[i]=(current[i]?(current[i]+" "):"")+cells[i];
        }
        // Some OCR engines split serials 10, 11, ... over two baselines.
        if(serial&& !hasName && serial.length===1 && /^\\d$/.test(current[0]||"")){
          current[0]+=serial;
        }
      }else if(hasName){
        // Preserve an unnumbered row for manual review rather than dropping it.
        current=Array.from({length:8},(_,i)=>cells[i]||"");
        records.push(current);
      }
    }
    const orders=[];
    for(const cells of records){
      const customer=String(columnCount>=9?cells[1]:cells[0]).replace(/\\s+/g," ").trim();
      if(customer.length<3)continue;
      const phone=String(columnCount>=9?cells[3]:cells[2]).replace(/[^\\d+]/g,"");
      const packageText=String(columnCount>=9?cells[4]:"").trim();
      const credentials=String(columnCount>=9?cells[7]:cells[6]).replace(/\\s+/g," ").trim();
      const legacyLc=String(columnCount>=9?"":cells[4]||"").trim();
      const legacyOtt=String(columnCount>=9?"":cells[5]||"").trim();
      const intMatch=credentials.match(/\\bINT[-\\s]?([A-Z0-9]+)/i);
      const ottMatch=credentials.match(/\\bOTT[-\\s]?([A-Z0-9]+)/i);
      const username=credentials
        .replace(/\\bINT[-\\s]?[A-Z0-9]+/ig," ")
        .replace(/\\bOTT[-\\s]?[A-Z0-9]+/ig," ")
        .replace(/\\s+/g," ").trim();
      const issues=[];
      if(phone.replace(/\\D/g,"").length<8&&!intMatch&&!ottMatch)issues.push("Mungon telefoni ose kodi identifikues; kontrollo manualisht.");
      if(columnCount>=9&&!credentials)issues.push("Mungon username/kodi i instalimit; kontrollo manualisht.");
      orders.push({
        row_number:String(columnCount>=9?cells[0]:"").trim(),
        customer_name:customer,
        address:String(columnCount>=9?cells[2]:cells[1]||"").trim(),
        phone,
        service_type:packageText,
        initials:String(columnCount>=9?cells[5]:"").trim(),
        zone:String(columnCount>=9?cells[6]:"").trim(),
        area:String(columnCount>=9?cells[6]:cells[3]||"").trim(),
        lc:legacyLc,
        username,
        installation_code:intMatch?("INT-"+intMatch[1]):"",
        ott_code:ottMatch?("OTT-"+ottMatch[1]):legacyOtt,
        comment:String(columnCount>=9?"":cells[7]||"").trim(),
        _ocr_line:issues.join(" ")
      });
    }
    return orders;
  }

  return {detectVerticalBoundaries,parseWords};
});
