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
    {row_number:4,customer_name:"Klient pa ID",area:"Ferizaj",confidence:.9,issues:[]}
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

const gpon=normalizeDocumentResult({
  document_type:"gpon",
  title:"Raporti GPON",
  rows:[{row_number:1,description:"ADSS 72F",position_code:"GPON-01",quantity:"1.250",unit:"m",note:"Talinovc",source_text:"ADSS 72F 1.250m",confidence:.71,issues:["Sasia kërkon kontroll"]}]
},"gpon");
const gponRows=require("../assets/evo-document-intelligence.js").toGponReportItems(gpon);
assert.equal(gponRows[0].position_name,"ADSS 72F");
assert.equal(gponRows[0].quantity,"1.250");
assert.equal(gponRows[0].unit,"m");
assert.match(gponRows[0].note,/GPON-01/);
assert.match(gponRows[0].issue,/71%/);
const intervention=normalizeDocumentResult({
  document_type:"interventions",
  title:"Defekt klienti",
  rows:[{row_number:1,customer_name:"Arben Bajrami",address:"Rruga e Re",area:"Ferizaj",description:"Ndërrim FDB",quantity:"1",unit:"copë",note:"Pa sinjal",confidence:.93,issues:[]}]
},"interventions");
const draft=require("../assets/evo-document-intelligence.js").toInterventionDraft(intervention);
assert.equal(draft.client_name,"Arben Bajrami");
assert.equal(draft.title,"Defekt klienti");
assert.equal(draft.location,"Ferizaj · Rruga e Re");
assert.match(draft.description,/Ndërrim FDB/);

console.log("PASS universal document normalization and safe installation mapping.");
