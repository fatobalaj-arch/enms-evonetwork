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
      text:String(w.text).trim(),
      x:(Number(w.bbox.x0)+Number(w.bbox.x1))/2,
      y:(Number(w.bbox.y0)+Number(w.bbox.y1))/2,
      h:Math.max(1,Number(w.bbox.y1)-Number(w.bbox.y0)),
      confidence:Number(w.confidence??100)
    })).sort((a,b)=>a.y-b.y||a.x-b.x);
    const heights=normalized.map(w=>w.h).sort((a,b)=>a-b);
    const medianH=heights[Math.floor(heights.length/2)]||16;
    const tolerance=Math.max(5,Math.min(12,medianH*.48));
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

    let edges=Array.isArray(boundaries)&&boundaries.length>=9?boundaries:null;
    if(!edges){
      const bins=[0,0,0,0,0,0,0,0];
      const cuts=[.126,.268,.354,.416,.487,.547,.727];
      for(const word of normalized){
        const p=word.x/width;
        let i=cuts.findIndex(c=>p<c);if(i<0)i=7;
        bins[i]++;
      }
      if(bins.filter(x=>x>=2).length>=6)edges=[0,...cuts.map(x=>x*width),width];
    }
    const multiColumn=!!edges;
    const orders=[];
    for(const row of rows.sort((a,b)=>a.y-b.y)){
      const cells=Array.from({length:multiColumn?8:4},()=>[]);
      for(const word of row.words.sort((a,b)=>a.x-b.x)){
        let index;
        if(multiColumn){
          index=edges.findIndex((edge,i)=>i>0&&word.x<edge)-1;
          if(index<0)index=7;
        }else{
          const p=word.x/width;
          index=p<.268?0:p<.325?1:p<.735?2:3;
        }
        cells[index].push(word.text);
      }
      const values=cells.map(parts=>parts.join(" ").replace(/\s+/g," ").trim());
      let parsed;
      if(multiColumn){
        const digits=values[2].replace(/\D/g,"");
        const lc=values[4],ott=values[5],username=values[6],comment=values[7];
        parsed={
          customer_name:values[0],
          address:values[1],
          phone:digits,
          area:values[3],
          lc,
          ott_code:ott,
          username,
          comment,
          service_type:"Internet + TV"
        };
      }else{
        const raw=values[2];
        parsed={
          customer_name:values[0]+" "+values[1],
          address:"",
          phone:raw.replace(/\D/g,""),
          area:"",
          username:values[3],
          service_type:"Internet + TV"
        };
      }
      parsed.customer_name=String(parsed.customer_name||"").replace(/^[-–\s]+|[-–\s]+$/g,"").replace(/\s+/g," ").trim();
      const phoneDigits=String(parsed.phone||"").replace(/\D/g,"");
      const hasStableId=String(parsed.lc||"").replace(/\W/g,"").length>=3||String(parsed.ott_code||"").replace(/\W/g,"").length>=4;
      const averageConfidence=row.words.reduce((sum,word)=>sum+word.confidence,0)/Math.max(1,row.words.length);
      if(parsed.customer_name.length>=3){
        parsed.phone=phoneDigits;
        const issues=[];
        if(phoneDigits.length<8&&!hasStableId)issues.push("Mungon telefoni ose identifikuesi LC/OTT; plotësoje manualisht.");
        if(averageConfidence<75)issues.push("Besueshmëri e ulët OCR ("+Math.round(averageConfidence)+"%).");
        parsed._ocr_line=issues.join(" ");
        orders.push(parsed);
      }
    }
    return orders;
  }

  return {detectVerticalBoundaries,parseWords};
});
