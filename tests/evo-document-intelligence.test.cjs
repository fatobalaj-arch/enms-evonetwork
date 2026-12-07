"use strict";
const assert=require("node:assert/strict");
const {normalizeDocumentResult,toInstallationOrders}=require("../assets/evo-document-intelligence.js");
const parsed=normalizeDocumentResult({
  document_type:"installations",
  title:"Instalimet Telekom",
  document_date:"2026-12-07",
  rows:[
    {row_number:2,customer_name:"Arben Bajrami",address:"Rruga e Kosovës",phone:"377 4455 6677",area:"Ferizaj",lc:"LC123",username:"arben@ptk",ott_code:"998877",note:"Nuk jemi të pranishëm",confidence:.96,issues:[]},
    {row_number:3,customer_name:"Emër i paqartë",phone:"",area:"Ferizaj",lc:"LC456",confidence:.45,issues:["Numri i telefonit nuk lexohet"]},
    {row_number:4,customer_name:"Klient pa ID",address:"Rruga e re",area:"Ferizaj",confidence:.9,issues:[]}
  ]
},"installations");
const rows=toInstallationOrders(parsed);
assert.equal(rows.length,3);
assert.equal(rows[0].phone,"37744556677");
assert.equal(rows[0].comment,"Nuk jemi të pranishëm");
assert.equal(rows[0]._ocr_line,"");
assert.match(rows[1]._ocr_line,/45%/);assert.match(rows[2]._ocr_line,/Mungon identifikuesi/);
assert.throws(()=>normalizeDocumentResult({document_type:"materials",rows:[]},"installations"),/jo si installations/);
assert.throws(()=>toInstallationOrders({document_type:"materials",rows:[]}),/nuk është listë instalimesh/);
console.log("PASS universal document normalization and safe installation mapping.");
