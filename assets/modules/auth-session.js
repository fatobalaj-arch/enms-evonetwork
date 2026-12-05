/* EVO authentication session transport. Session verification is proxied through the server. */
(function(global){
 "use strict";
 function createEvoAuthFetch(fetchImpl){
  if(typeof fetchImpl!=="function")throw new TypeError("EVO auth fetch requires a fetch implementation.");
  return async function evoAuthFetch(input,init={}){
   const requestUrl=typeof input==="string"?input:(input&&input.url)||String(input||"");
   if(requestUrl.includes("/auth/v1/user")){
    const requestHeaders=new Headers(init.headers||(input&&input.headers)||{});
    const authorization=requestHeaders.get("Authorization")||"";
    if(!authorization)return new Response(JSON.stringify({message:"Missing authorization"}),{status:401,headers:{"Content-Type":"application/json"}});
    const proxyResponse=await fetchImpl("/api/workers/manage",{method:"POST",headers:{"Content-Type":"application/json","Authorization":authorization,"Cache-Control":"no-store"},cache:"no-store",signal:init.signal||(input&&input.signal),body:JSON.stringify({action:"verify_session"})});
    let proxyData={};try{proxyData=await proxyResponse.json()}catch(_){}
    return new Response(JSON.stringify(proxyResponse.ok&&proxyData.user?proxyData.user:proxyData),{status:proxyResponse.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
   }
   return fetchImpl(input,init);
  };
 }
 global.EvoAuthSession=Object.freeze({createEvoAuthFetch});
})(window);
