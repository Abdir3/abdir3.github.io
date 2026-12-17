import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'

// Reproduce a deploy while the browser may still use its fresh HTTP responses.
// All documents and the worker are served from a private, temporary origin.
const worker=await readFile('street-duo/sw.js','utf8')
for(const engine of [chromium,webkit]){
 let generation=1
 const host=createServer((req,res)=>{
  const path=req.url.slice('/shop/'.length)
  if(path==='sw.js'){
   res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'})
   return res.end(worker.replace(/const cacheName='[^']*'/,"const cacheName='coco-public-test-"+generation+"'"))
  }
  if((generation===3&&path==='store.js')||generation===4){
   res.writeHead(503,{'Cache-Control':'no-store'})
   return res.end('busy')
  }
  const mime=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'public, max-age=600'})
  res.end(path?'/* release '+generation+' */':'<main>release '+generation+'</main>')
 })
 host.listen(0,'127.0.0.1')
 await once(host,'listening')
 let browser
 try{
  browser=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
  const page=await browser.newPage()
  page.setDefaultTimeout(9000)
  await page.goto('http://127.0.0.1:'+host.address().port+'/shop/')
  await page.evaluate(async()=>{
   await navigator.serviceWorker.register('./sw.js')
   await navigator.serviceWorker.ready
  })
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  const snapshot=n=>page.evaluate(async id=>{
   const name='coco-public-test-'+id
   if(!(await caches.has(name)))return []
   const cache=await caches.open(name)
   return Promise.all(['./','store.js','app.js','cinema.css'].map(async k=>(await cache.match(k))?.text()))
  },n)
  const expected=n=>['<main>release '+n+'</main>',...Array(3).fill('/* release '+n+' */')]
  assert.deepEqual(await snapshot(1),expected(1))
  const change=()=>page.evaluate(async()=>{
   const r=await navigator.serviceWorker.getRegistration()
   const result=new Promise(resolve=>{
    const watch=w=>{
     if(!w)return
     const check=()=>{if(['redundant','activated'].includes(w.state))resolve(w.state)}
     w.addEventListener('statechange',check)
     check()
    }
    r.addEventListener('updatefound',()=>watch(r.installing),{once:true})
    setTimeout(()=>resolve('timeout'),7500)
   })
   await r.update().catch(()=>{})
   return result
  })
  // Publish a complete update before the previous max-age expires.
  generation=2
  assert.equal(await change(),'activated')
  assert.deepEqual(await page.evaluate(()=>caches.keys()),['coco-public-test-2'])
  assert.deepEqual(await snapshot(2),expected(2),'stale documents survived a successful update in '+engine.name())
  // A failed install must leave the last complete cache available.
  generation=3
  const failed=await change()
  assert.equal(failed,'redundant','an incomplete release must not replace the current one')
  assert.deepEqual(await snapshot(2),expected(2))
  // Lose the origin altogether and check every fallback.
  generation=4
  const recovered=await page.evaluate(async()=>Promise.all(['./','store.js','app.js','cinema.css'].map(async u=>(await fetch(u)).text())))
  assert.deepEqual(recovered,expected(2))
  console.log('PASS',engine.name(),'fresh upgrade, rejected incomplete shell and preserved offline fallback')
 }finally{
  await browser?.close()
  host.closeAllConnections()
  host.close()
 }
}
