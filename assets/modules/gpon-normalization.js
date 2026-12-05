/* EVO GPON product and unit normalization. Pure classification helpers. */
(function (global) {
  "use strict";
  const normalizeGponProduct=(item)=>{
      const identity=[item.position_code,item.position_name].filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
      const raw=[identity,item.category||""].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("sq-AL");
      const fiber=(identity.match(/\b(\d{1,3})\s*(?:fije|f|fib(?:er|re))\b/)||identity.match(/\b(?:xhunt|flet|flat|adss)\s*(\d{1,3})\b/)||[])[1];
      if(/spl[ae]is|spaj(?:sim|sime)|splice|splicing/.test(identity))return "Splaisime";
      if(/\badss\b/.test(identity)&&/ankor|mbajt|fundore/.test(identity))return "PAJISJE ANKORUESE ADSS";
      if(/pajisje ankoruese per flet|\bkapse\s*flat\b/.test(identity))return "PAJISJE ANKORUESE PËR FLET";
      if(/\bfundore\b/.test(identity))return "PAJISJE ANKORUESE – LLOJI PËR VERIFIKIM";
      if(/\b(?:xhunt|xhunte)\b/.test(identity))return fiber?("XHUNT "+fiber+"F"):"XHUNT";
      if(/\bfdb\b|\bf\s*\.?d\s*\.?b\b|\bftb\s*1x8\b|1x8.{0,30}sc\s*\/\s*upc|kuti\s+shperndares.{0,80}spliter\s+te\s+integruar|16\s*fije.*(?:kuti|shperndar|distribut)|(?:kuti|shperndar|distribut).*16\s*fije/.test(identity+" "+raw))return "FDB";
      if(/\bsplitter\b|\bspliter\b/.test(identity))return "SPLITER";
      if(/gjetja.*pastrimi.*puset|pastrimi.*puset/.test(identity))return "PASTRIMI I PUSETEVE";
      // Legacy generic 12F optical-cable labels in GPON reports are FLET 12F, not an unspecified cable type. Apply this rule to every report before aggregation.
      if(/\bkabllo(?:\s+optike)?\s+12\s*(?:f|fije|fib(?:er|re))\b/.test(identity))return "Flet 12F";
      if(/\bkabllo optike 12f\b/.test(identity))return "Flet 12F";
      if(/\b(?:flet|flat)\b/.test(identity))return fiber&&["2","4","8","12"].includes(fiber)?("Flet "+fiber+"F"):"Flet (kapaciteti për verifikim)";
      if(/\bkabllo optike 72f\b/.test(identity))return "ADSS 72F";
      if(/\badss\b/.test(identity)||(/kabllot optike ajrore adss/.test(raw)&&fiber))return fiber==="18"?"ADSS (kapaciteti për verifikim)":fiber?("ADSS "+fiber+"F"):"ADSS (lloji për verifikim)";
      if(/\bkaset(?:e|a)?\b/.test(identity))return "Kasetë";
      return String(item.position_name||item.position_code||"Pozicion pa emër").trim().replace(/\s+/g," ");
     };
     const normalizeGponUnit=(unit)=>{
      const value=String(unit||"").trim().toLocaleLowerCase("sq-AL");
      if(["cop","copë","cope","copë.","cop."].includes(value))return "copë";
      if(["m","metër","meter","metra"].includes(value))return "m";
      if(["fije","fijë"].includes(value))return "fije";
      return String(unit||"").trim();
     };
  global.EvoGponNormalization = Object.freeze({ normalizeGponProduct, normalizeGponUnit });
})(window);
