"use strict";
const assert=require("node:assert/strict");
const {detectVerticalBoundaries,parseWords}=require("../assets/evo-installation-ocr.js");

const width=1009,height=100;
const separators=[127,270,357,419,491,551,733];
const pixels=new Uint8ClampedArray(width*height*4);
for(let i=0;i<pixels.length;i+=4){pixels[i]=255;pixels[i+1]=255;pixels[i+2]=255;pixels[i+3]=255}
for(const x of separators)for(let y=0;y<height;y++){
  const i=(y*width+x)*4;pixels[i]=0;pixels[i+1]=0;pixels[i+2]=0;
}
const detected=detectVerticalBoundaries({data:pixels,width,height});
assert.ok(detected,"spreadsheet grid separators should be detected");
for(let i=0;i<separators.length;i++)assert.ok(Math.abs(detected[i+1]-separators[i])<=1);

const words=[];
function add(text,x0,x1,y=50,confidence=90){
  words.push({text,confidence,bbox:{x0,x1,y0:y-5,y1:y+5}});
}
add("Arben",15,65);add("Bajrami",68,120);
add("Rruga",140,185);add("e",188,196);add("Kosoves",200,255);
add("37744556677",278,350);
add("Ferizaj",365,414);
add("LC123",425,485);
add("987654",500,545);
add("arben.bajrami@ptk",560,720);
add("Nuk",740,780);add("jemi",785,820);add("te",825,840);add("pranishem",845,990);
const rows=parseWords(words,width,detected);
assert.equal(rows.length,1);
assert.equal(rows[0].customer_name,"Arben Bajrami");
assert.equal(rows[0].address,"Rruga e Kosoves");
assert.equal(rows[0].phone,"37744556677");
assert.equal(rows[0].area,"Ferizaj");
assert.equal(rows[0].lc,"LC123");
assert.equal(rows[0].ott_code,"987654");
assert.equal(rows[0].username,"arben.bajrami@ptk");
assert.equal(rows[0].comment,"Nuk jemi te pranishem");

const uncertain=[];
function addUncertain(text,x0,x1,confidence=70){uncertain.push({text,confidence,bbox:{x0,x1,y0:80,y1:90}})}
addUncertain("Besnik",15,65);addUncertain("Hoxha",68,120);
const uncertainRows=parseWords(uncertain,width,detected);
assert.equal(uncertainRows.length,1,"a customer name must remain visible even when identity fields are missing");
assert.match(uncertainRows[0]._ocr_line,/Mungon telefoni/);


const multi=[];
function addMulti(text,x0,x1,y,confidence=92){multi.push({text,confidence,bbox:{x0,x1,y0:y-5,y1:y+5}})}
// Two customer rows with wrapped cells and a two-line serial number (10).
addMulti("1",8,25,10);addMulti("Nermin",40,100,10);addMulti("Osmani",40,100,22);
addMulti("Rr Veli",110,205,10);addMulti("Ballazhi nr69",110,205,22);
addMulti("044200",210,300,10);addMulti("032",210,300,22);
addMulti("Promo",310,405,10);addMulti("int.100+valapremium.tel",310,405,22);
addMulti("initial",415,485,10);addMulti("H.Elezit",495,565,10);
addMulti("Nosmani1fer@ptk",575,720,10);addMulti("INT-DACD4",575,720,22);addMulti("OTT-385408",575,720,34);
addMulti("1",8,25,60);addMulti("0",8,25,72);addMulti("Muhamet",40,100,60);addMulti("Berisha",40,100,72);
addMulti("FGoranc",110,205,60);addMulti("049944680",210,300,60);addMulti("Promo",310,405,60);
addMulti("int.100+valapremium.tel",310,405,72);addMulti("initial",415,485,60);addMulti("H.Elezit",495,565,60);
addMulti("Mberisha6fer@ptk",575,720,60);addMulti("INT-14CCE",575,720,72);addMulti("OTT-949934",575,720,84);
const multiRows=parseWords(multi,740,[0,30,108,208,308,410,490,570,730,740]);
assert.equal(multiRows.length,2,"wrapped table rows should produce two customers");
assert.equal(multiRows[0].customer_name,"Nermin Osmani");
assert.equal(multiRows[0].address,"Rr Veli Ballazhi nr69");
assert.equal(multiRows[0].phone,"044200032");
assert.equal(multiRows[0].installation_code,"INT-DACD4");
assert.equal(multiRows[0].ott_code,"OTT-385408");
assert.equal(multiRows[1].row_number,"10","split serial digits should be joined");
assert.equal(multiRows[1].customer_name,"Muhamet Berisha");
assert.equal(multiRows[1].installation_code,"INT-14CCE");
assert.equal(multiRows[1].ott_code,"OTT-949934");

console.log("PASS Telekom OCR: dynamic columns, wrapped customer rows, identifiers and manual-review warnings.");
