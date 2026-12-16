// Static GETs only. Never persist API requests, OAuth returns or Stripe data.
const cacheName='coco-public-20261217-reconnect'
const root=new URL('./',self.location)
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(['./','./site.js','./app.js','./store.js','./operations.js','./management.js','./kitchen.js','./style.css','./cinema.css','./dish.css'])
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('coco-public-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||u.search||r.headers.has('authorization'))return
 const file=u.pathname.slice(root.pathname.length)
 if(!/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w-]+\.(?:woff2|webp|svg|js))?$/.test(file))return
 e.respondWith((async()=>{
  const cache=await caches.open(cacheName)
  try{
   const res=await fetch(r,{cache:file.startsWith('assets/')?'default':'no-cache'})
   if(res.ok&&!res.redirected)await cache.put(r,res.clone()).catch(()=>{})
   return res
  }catch(e){
   const saved=await cache.match(r,{ignoreVary:true})||(r.mode==='navigate'&&await cache.match('./'))
   if(saved)return saved
   throw e
  }
 })())
})
