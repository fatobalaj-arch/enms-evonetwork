const CACHE_NAME="evo-shell-v91";
const APP_SHELL=["/","/assets/evo-shell.css?v=4","/assets/evo-one.css?v=39","/assets/evo-report-intelligence.js?v=5","/vendor/supabase.js?v=2","/assets/app.js?v=160"];
const SUPABASE_SDK_URL="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/dist/umd/supabase.js";
const NAVIGATION_TIMEOUT_MS=10000;
const ASSET_TIMEOUT_MS=12000;
async function cacheFreshAsset(cache,request,response){
 await cache.put(request,response.clone());
 const currentUrl=new URL(request.url);
 const currentVersion=currentUrl.searchParams.get("v");
 if(currentUrl.origin!==self.location.origin||!currentVersion)return;
 const keys=await cache.keys();
 await Promise.all(keys.filter(key=>{
  const oldUrl=new URL(key.url),oldVersion=oldUrl.searchParams.get("v");
  return oldUrl.origin===currentUrl.origin&&oldUrl.pathname===currentUrl.pathname&&oldVersion&&oldVersion!==currentVersion;
 }).map(key=>cache.delete(key)));
}
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  // Install atomically: do not activate a new worker until every critical shell asset is available.
  for(const asset of APP_SHELL){
   const controller=new AbortController();
   const timeout=setTimeout(()=>controller.abort(),ASSET_TIMEOUT_MS);
   try{
    const response=await fetch(asset,{cache:"reload",signal:controller.signal});
    if(!response||!response.ok)throw new Error("Critical shell asset unavailable: "+asset);
    const contentType=response.headers.get("content-type")||"";
    const assetPath=new URL(asset,self.location.origin).pathname;
    if(assetPath.endsWith(".css")&&!contentType.includes("text/css"))throw new Error("Invalid stylesheet response: "+asset);
    if(assetPath.endsWith(".js")&&!contentType.includes("javascript"))throw new Error("Invalid script response: "+asset);
    if(assetPath==="/"&&!contentType.includes("text/html"))throw new Error("Invalid HTML shell response");
    await cache.put(asset,response);
   }finally{clearTimeout(timeout)}
  }
  await self.skipWaiting();
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith("evo-shell-")&&key!==CACHE_NAME).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener("message",event=>{if(event.data&&event.data.type==="EVO_SKIP_WAITING")self.skipWaiting()});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(request.url===SUPABASE_SDK_URL){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE_NAME),cached=await cache.match(request);
   if(cached)return cached;
   try{
    const response=await fetch(request,{signal:AbortSignal.timeout(NAVIGATION_TIMEOUT_MS)});
    if(response&&response.ok&&response.type!=="opaque")await cacheFreshAsset(cache,request,response);
    return response;
   }catch(error){return Response.error()}
  })());
  return;
 }
 if(url.origin!==self.location.origin)return;
 if(url.pathname.startsWith("/api/"))return;
 if(url.pathname.startsWith("/assets/")||/\.(?:js|css|json|svg|png|webp|ico|woff2?)$/i.test(url.pathname)){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE_NAME);
   // Versioned assets are immutable for their URL: serve the cached copy instantly.
   // A changed release must use a new ?v= value in index.html.
   if(url.searchParams.has("v")){
    const cached=await cache.match(request);
    if(cached)return cached;
    try{
     const response=await fetch(request,{cache:"reload",signal:AbortSignal.timeout(ASSET_TIMEOUT_MS)});
     if(response&&response.ok&&response.type!=="opaque")await cacheFreshAsset(cache,request,response);
     return response;
    }catch(error){return Response.error()}
   }
   // Unversioned assets remain network-first to avoid stale application code.
   try{
    const response=await fetch(request,{cache:"no-store"});
    if(response&&response.ok)await cacheFreshAsset(cache,request,response);
    return response;
   }catch(error){
    const cached=await cache.match(request);
    return cached||Response.error();
   }
  })());
  return;
 }
 if(request.mode==="navigate"){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE_NAME);
   const cached=await cache.match("/");
   const refresh=async()=>{
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),NAVIGATION_TIMEOUT_MS);
    try{
     const response=await fetch(request,{cache:"reload",signal:controller.signal});
     if(response&&response.ok&&response.headers.get("content-type")?.includes("text/html"))await cache.put("/",response.clone());
     return response;
    }finally{clearTimeout(timeout)}
   };
   // Network-first for app navigation: never strand the installed app on an old cached shell.
   // The previous HTML remains available only as an offline fallback.
   try{return await refresh()}
   catch(error){
    if(cached)return cached;
    return new Response("<!doctype html><html lang='sq'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>EVO - Lidhja</title><body style='font:16px system-ui;background:#050608;color:#f5f5f7;padding:32px'><h2>EVO nuk arriti të lidhet</h2><p>Lidhja me serverin nuk u përfundua. Kontrollo internetin dhe provo përsëri.</p><button onclick='location.reload()'>Provo përsëri</button></body></html>",{status:200,headers:{"Content-Type":"text/html; charset=utf-8"}});
   }
  })());
  return;
 }
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  if(cached)return cached;
  try{
   const response=await fetch(request);
   if(response&&response.ok){const cache=await caches.open(CACHE_NAME);await cacheFreshAsset(cache,request,response)}
   return response;
  }catch(error){return cached||Response.error()}
 })());
});
self.addEventListener("push",event=>{
 let data={};try{data=event.data?event.data.json():{}}catch(_){}
 event.waitUntil(self.registration.showNotification(data.title||"EvoNetwork",{body:data.body||"Dërgo raportin e punës.",icon:"/evo-icon-v2.svg",badge:"/evo-icon-v2.svg",data:{url:data.url||"/"},tag:data.tag||"evonetwork-daily-report",renotify:false}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||"/",self.location.origin).href;
 event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
  for(const client of list){if(new URL(client.url).origin===self.location.origin)return client.focus().then(()=>client.navigate(target))}
  return clients.openWindow(target);
 }));
});
