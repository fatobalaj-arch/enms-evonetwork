const CACHE_NAME="evo-shell-v35";
const APP_SHELL=["/"];
const SUPABASE_SDK_URL="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js";
const NAVIGATION_TIMEOUT_MS=8000;
// Cache only the latest versioned URL for each same-origin asset path.
// This prevents old ?v= JavaScript/CSS bundles from accumulating in PWA storage.
async function cacheFreshAsset(cache,request,response){
 await cache.put(request,response.clone());
 const currentUrl=new URL(request.url);
 const currentVersion=currentUrl.searchParams.get("v");
 if(currentUrl.origin!==self.location.origin||!currentVersion)return;
 const keys=await cache.keys();
 await Promise.all(keys.filter(key=>{
  const oldUrl=new URL(key.url);
  const oldVersion=oldUrl.searchParams.get("v");
  return oldUrl.origin===currentUrl.origin&&oldUrl.pathname===currentUrl.pathname&&oldVersion&&oldVersion!==currentVersion;
 }).map(key=>cache.delete(key)));
}
const isValidEvoShell=async response=>{
 if(!response||!response.ok)return false;
 try{
  const html=await response.clone().text();
  return html.includes('<html')&&html.includes('id="auth"')&&html.includes('id="app"')&&html.includes('/assets/app.js');
 }catch(_){return false}
};
const evoOfflinePage=()=>new Response("<!doctype html><html lang='sq'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='theme-color' content='#050608'><title>EVO - Lidhja</title><body style='font:16px system-ui;background:#050608;color:#f5f7fa;padding:28px;line-height:1.6'><main style='max-width:480px;margin:10vh auto;border:1px solid #25394c;border-radius:18px;padding:24px;background:#0b1522'><h2 style='color:#f2f5f8'>EVO nuk arriti të ngarkohet</h2><p>Serveri nuk ktheu faqen e EVO-s. Kontrollo lidhjen dhe provo përsëri.</p><button style='padding:14px 20px;background:#a80f2d;color:white;border:0;border-radius:10px;font-weight:700' onclick='location.reload()'>Provo përsëri</button></main></body></html>",{status:200,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  for(const path of APP_SHELL){
   try{
    const response=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(NAVIGATION_TIMEOUT_MS)});
    if(await isValidEvoShell(response))await cache.put(path,response.clone());
    else console.warn("[EVO SW] Refused invalid app shell cache",path);
   }catch(error){console.warn("[EVO SW] App shell cache skipped",path,error)}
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
   const cache=await caches.open(CACHE_NAME);
   const cached=await cache.match(request);
   if(cached)return cached;
   try{
    const response=await fetch(request,{signal:AbortSignal.timeout(NAVIGATION_TIMEOUT_MS)});
    if(response&&(response.ok||response.type==="opaque"))await cacheFreshAsset(cache,request,response);
    return response;
   }catch(error){
    // Let the page's independent UNPKG fallback load the same pinned SDK.
    return Response.error();
   }
  })());
  return;
 }
 if(url.origin!==self.location.origin)return;
 if(url.pathname.startsWith("/api/"))return;
 // Always request current same-origin application assets first. The cache is
 // only a fallback for offline use, so installed PWAs cannot stay on stale JS.
 if(url.pathname.startsWith("/assets/")||/\.(?:js|css|json|svg|png|webp|ico|woff2?)$/i.test(url.pathname)){
  event.respondWith((async()=>{
   try{
    const response=await fetch(request,{cache:"no-store"});
    if(response&&response.ok){
     const cache=await caches.open(CACHE_NAME);
     await cacheFreshAsset(cache,request,response);
    }
    return response;
   }catch(error){
    const cached=await caches.match(request);
    return cached||Response.error();
   }
  })());
  return;
 }
 if(request.mode==="navigate"){
  event.respondWith((async()=>{
   try{
    const response=await fetch(request,{cache:"no-store",signal:AbortSignal.timeout(NAVIGATION_TIMEOUT_MS)});
    if(await isValidEvoShell(response)){
     const cache=await caches.open(CACHE_NAME);
     await cache.put("/",response.clone());
     return response;
    }
    console.error("[EVO SW] Navigation returned an invalid/blank app shell.");
   }catch(error){console.warn("[EVO SW] Navigation failed; using verified shell if available.",error)}
   const cached=await caches.match("/");
   if(await isValidEvoShell(cached))return cached;
   return evoOfflinePage();
  })());
  return;
 }
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  if(cached)return cached;
  try{
   const response=await fetch(request);
   if(response&&response.ok){
    const cache=await caches.open(CACHE_NAME);
    await cacheFreshAsset(cache,request,response);
   }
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
