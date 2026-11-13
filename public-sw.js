const CACHE_NAME="evo-shell-v1";
const APP_SHELL=["/"];
const SUPABASE_SDK_URL="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js";
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{const cache=await caches.open(CACHE_NAME);try{await cache.addAll(APP_SHELL)}catch(error){console.warn("[EVO SW] App shell cache skipped",error)}await self.skipWaiting()})());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith("evo-shell-")&&key!==CACHE_NAME).map(key=>caches.delete(key)));await self.clients.claim()})());
});
self.addEventListener("message",event=>{if(event.data&&event.data.type==="EVO_SKIP_WAITING")self.skipWaiting()});
self.addEventListener("fetch",event=>{
 const request=event.request;if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(request.url===SUPABASE_SDK_URL){
  event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);const cached=await cache.match(request);if(cached)return cached;const response=await fetch(request);if(response&&(response.ok||response.type==="opaque"))await cache.put(request,response.clone());return response})());
  return;
 }
 if(url.origin!==self.location.origin)return;
 if(url.pathname.startsWith("/api/"))return;
 if(request.mode==="navigate"){
  event.respondWith((async()=>{try{const response=await fetch(request);if(response&&response.ok){const cache=await caches.open(CACHE_NAME);cache.put("/",response.clone())}return response}catch(error){const cached=await caches.match("/");if(cached)return cached;throw error}})());
  return;
 }
 event.respondWith((async()=>{const cached=await caches.match(request);if(cached)return cached;try{const response=await fetch(request);if(response&&response.ok){const cache=await caches.open(CACHE_NAME);cache.put(request,response.clone())}return response}catch(error){return cached||Response.error()}})());
});
self.addEventListener("push",event=>{let data={};try{data=event.data?event.data.json():{}}catch(_){}
 event.waitUntil(self.registration.showNotification(data.title||"EvoNetwork",{body:data.body||"Dërgo raportin e punës.",icon:"/evo-icon-v2.svg",badge:"/evo-icon-v2.svg",data:{url:data.url||"/"},tag:data.tag||"evonetwork-daily-report",renotify:false}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();const target=new URL(event.notification.data?.url||"/",self.location.origin).href;
 event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{for(const client of list){if(new URL(client.url).origin===self.location.origin)return client.focus().then(()=>client.navigate(target))}return clients.openWindow(target)}));
});
