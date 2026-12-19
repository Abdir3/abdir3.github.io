// Static GETs only. Never persist API requests, OAuth returns or payment data.
const cacheName='coco-public-20261219-payment-2'
const root=new URL('./',self.location)
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 // A new worker must not seed its offline copy from the previous release's
 // still-fresh browser cache. Keep the current worker if any file is missing.
 const files=['./','./site.js','./app.js','./store.js','./operations.js','./management.js','./kitchen.js','./style.css','./cinema.css','./dish.css']
 files.push('./assets/vipps-orange.svg','./assets/kroner.svg','./assets/bank-card.svg')
 await cache.addAll(files.map(path=>new Request(new URL(path,root),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('coco-public-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||r.headers.has('authorization'))return
 if(u.search){
   // The document URL still carries the reference for the browser. Only
   // read a previously cached, bare shell. Never cache a return URL.
   if(r.mode==='navigate'&&u.pathname===root.pathname&&/^\?(?:vipps_return=coco-test-[a-f0-9-]{36}|payment=return)$/.test(u.search)){
     e.respondWith((async()=>{
       try{
         const shell=await (await caches.open(cacheName)).match('./')
         if(shell)return shell
       }catch{}
       return fetch(r)
     })())
   }
   return
 }
 const file=u.pathname.slice(root.pathname.length)
 if(!/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w-]+\.(?:woff2|webp|svg|js)|assets\/places-(?:no|se)\.json|assets\/places-notice\.txt|assets\/(?:nord-(?:data\.json|sources\.txt|elevation\.png)|(?:maplibre|leaflet)\.css))?$/.test(file))return
 // The network gets first chance to pick up a release. A long stall or
 // temporary host failure should not strand an already-loaded menu or ticket.
 const open=caches.open(cacheName).catch(()=>null)
 const request=fetch(r,{cache:file.startsWith('assets/')?'default':'no-cache'}).catch(()=>null)
 e.waitUntil(request.then(async res=>{
  if(!res?.ok||res.redirected)return
  const copy=res.clone()
  await (await open)?.put(r,copy)
 }).catch(()=>{}))
 e.respondWith((async()=>{
  let timer
  const result=await Promise.race([request,new Promise(done=>{timer=setTimeout(()=>done(null),1000)})])
  clearTimeout(timer)
  if(result&&result.status<500)return result
  try{
   const cache=await open
   const saved=await cache?.match(r,{ignoreVary:true})||(r.mode==='navigate'&&await cache?.match('./'))
   if(saved)return saved
  }catch{}
  return result||await request||Response.error()
 })())
})
