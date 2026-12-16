const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../assets/app.js"),"utf8");
const start=source.indexOf("function installParseTelekomOcr(words,width){");
const end=source.indexOf("\nfunction installParseCsv",start);
assert(start>=0&&end>start,"OCR parser must exist in app.js");
const parser=vm.runInNewContext(source.slice(start,end)+"; installParseTelekomOcr");
const words=[];
function word(text,x,y,confidence=94){words.push({text,confidence,bbox:{x0:x-22,x1:x+22,y0:y-6,y1:y+6}})}
// Client 1: wrapped name/address/phone/package/credentials.
word("1",85,30);word("Nermin",155,30);word("Osmani",155,44);
word("Rr Veli",275,30);word("Ballazhi nr69",275,44);
word("044200",400,30);word("032",400,44);
word("Promo",550,30);word("int.100+valapremium.tel",550,44);
word("H.Elezit",750,30);
word("nosmani1fer@ptk",875,30);word("INT-DACD4",875,44);word("OTT-385408",875,58);
// Client 10: serial digits split into two baselines before the name.
word("1",85,100);word("0",85,114);word("Muhamet",155,128);word("Berisha",155,142);
word("FGoranc",275,128);word("049944680",400,128);word("Promo",550,128);
word("H.Elezit",750,128);word("mberisha6fer@ptk",875,128);word("INT-14CCE",875,142);word("OTT-949934",875,156);
const rows=parser(words,1000);
assert.equal(rows.length,2,"two numbered customer records expected");
assert.equal(rows[0].customer_name,"Nermin Osmani");
assert.equal(rows[0].address,"Rr Veli Ballazhi nr69");
assert.equal(rows[0].phone,"044200032");
assert.equal(rows[0].ott_username,"nosmani1fer@ptk");
assert.equal(rows[0].modem_code,"INT-DACD4");
assert.equal(rows[0].ott_code,"385408");
assert.equal(rows[0].service_type,"Promo int.100+valapremium.tel");
assert.equal(rows[1].customer_name,"Muhamet Berisha");
assert.equal(rows[1].address,"FGoranc");
assert.equal(rows[1].phone,"049944680");
assert.equal(rows[1].modem_code,"INT-14CCE");
assert.equal(rows[1].ott_code,"949934");

const second=[];
function secondWord(text,x,y){second.push({text,confidence:94,bbox:{x0:x-22,x1:x+22,y0:y-6,y1:y+6}})}
// Second supplied photo has a different page crop and table position.
secondWord("1",215,20);secondWord("3",215,34);secondWord("Xhemil",280,20);secondWord("Qajani",280,34);
secondWord("Lagje e re",395,20);secondWord("Nr.257",395,34);
secondWord("044",520,20);secondWord("608065",520,34);
secondWord("Promo",665,20);secondWord("int.100+valapremium.tel",665,34);
secondWord("H.Elezit",865,20);secondWord("Xqajani0fer@ptk",970,20);
secondWord("INT-DA22B",970,34);secondWord("OTT-335027",970,48);
const secondRows=parser(second,1056);
assert.equal(secondRows.length,1);
assert.equal(secondRows[0].customer_name,"Xhemil Qajani");
assert.equal(secondRows[0].address,"Lagje e re Nr.257");
assert.equal(secondRows[0].phone,"044608065");
assert.equal(secondRows[0].modem_code,"INT-DA22B");
assert.equal(secondRows[0].ott_code,"335027");

// Adjacent single-digit customer rows must never be merged into the prior customer.
const adjacent=[];
function adjacentWord(text,x,y){adjacent.push({text,confidence:94,bbox:{x0:x-22,x1:x+22,y0:y-6,y1:y+6}})}
adjacentWord("1",85,30);adjacentWord("Nermin Osmani",155,30);
adjacentWord("Rr Veli Ballazhi",275,30);adjacentWord("044200032",400,30);
adjacentWord("Promo",550,30);adjacentWord("nosmani1fer@ptk",875,30);
adjacentWord("INT-DACD4",875,44);adjacentWord("OTT-385408",875,58);
adjacentWord("2",85,72);adjacentWord("Arben Krasniqi",155,72);
adjacentWord("Rr Dardania",275,72);adjacentWord("049123456",400,72);
adjacentWord("Promo",550,72);adjacentWord("akrasniqi@ptk",875,72);
adjacentWord("INT-AB123",875,86);adjacentWord("OTT-123456",875,100);
const adjacentRows=parser(adjacent,1000);
assert.equal(adjacentRows.length,2,"adjacent numbered customers must remain separate");
assert.equal(adjacentRows[0].customer_name,"Nermin Osmani");
assert.equal(adjacentRows[1].customer_name,"Arben Krasniqi");

console.log("PASS: Telekom photo OCR groups wrapped rows across both supplied page layouts.");
