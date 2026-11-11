self.addEventListener("install",event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener("activate",event=>{event.waitUntil(self.clients.claim());});
self.addEventListener("message",event=>{
 if(event.data&&event.data.type==="EVO_SKIP_WAITING")self.skipWaiting();
});
self.addEventListener("push",event=>{let data={};try{data=event.data?event.data.json():{}}catch(_){}
 event.waitUntil(self.registration.showNotification(data.title||"EvoNetwork",{
  body:data.body||"Dërgo raportin e punës.",
  icon:"/evo-icon-v2.svg",
  badge:"/evo-icon-v2.svg",
  data:{url:data.url||"/"},
  tag:data.tag||"evonetwork-daily-report",
  renotify:false
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||"/",self.location.origin).href;
 event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
  for(const client of list){if(new URL(client.url).origin===self.location.origin)return client.focus().then(()=>client.navigate(target));}
  return clients.openWindow(target);
 }));
});