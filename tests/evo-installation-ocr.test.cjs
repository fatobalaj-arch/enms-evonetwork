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

console.log("PASS Telekom spreadsheet OCR: dynamic grid columns, customer fields, identifiers and notes.");
