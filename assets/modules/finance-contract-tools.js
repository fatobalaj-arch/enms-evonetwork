/* EVO finance/contract workbook normalization and parsing. Pure transformation helpers. */
(function (global) {
  "use strict";
  function evoContractNorm(v){return String(v??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
  function evoReadContractExcel(wb,XLSX){
   const aliases={code:["kodi","kodi i pozicionit","nr pozicionit","item code","code","position code"],position:["poz","poz nr","position","position no"],description:["pershkrimi","pershkrimi i pozicionit","description","item description","emertimi"],specification:["specifikimi","specification"],unit:["njesia","njesia matese","unit"],quantity:["sasia","quantity","estimated quantity"],price:["cmimi","cmimi njesi","cmimi per njesi","unit price","price"]};
   const norm=evoContractNorm,items=[];
   for(const sheetName of wb.SheetNames){const matrix=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:"",raw:false});let header=-1,cols={};
    for(let i=0;i<Math.min(matrix.length,20);i++){const cells=(matrix[i]||[]).map(norm),found={};for(const [k,a] of Object.entries(aliases)){const ix=cells.findIndex(x=>a.some(y=>norm(y)===x));if(ix>=0)found[k]=ix}if(["code","description","unit","price"].filter(k=>found[k]!=null).length===4){header=i;cols=found;break}}
    if(header<0)continue;
    for(const row of matrix.slice(header+1)){const get=k=>cols[k]==null?"":String(row?.[cols[k]]??"").trim();const code=get("code")||get("position"),description=get("description"),unit=get("unit");if(!code&&!description)continue;const parse=v=>{let x=String(v||"").replace(/[^0-9,.-]/g,"");if(x.includes(",")&&x.includes("."))x=x.replace(/\./g,"").replace(",",".");else x=x.replace(",",".");return x?Number(x):null};const price=parse(get("price")),quantity=parse(get("quantity"));if(!code||!description||!unit||price==null||!Number.isFinite(price)||price<0)throw Error("Rresht jo i vlefshëm në fletën "+sheetName+": "+(code||description));items.push({item_code:code,position_no:get("position")||null,description,specification:get("specification")||null,unit,estimated_quantity:quantity,unit_price:price,sheet:sheetName})}
   }
   const seen=new Set();for(const x of items){const k=evoContractNorm(x.item_code);if(seen.has(k))throw Error("Kodi i dyfishtë: "+x.item_code);seen.add(k)}if(!items.length)throw Error("Nuk u gjetën kolona Kodi, Përshkrimi, Njësia dhe Çmimi.");return items;
  }
  global.EvoFinanceContractTools = Object.freeze({ evoContractNorm, evoReadContractExcel });
})(window);
