// Real service worker on loopback. Simulate a slow festival network, then
// restore the connection with a different price or stock state.
import {createServer} from 'node:http'
import {readFile,mkdir} from 'node:fs/promises'
import {initial} from '../supabase/functions/coco/catalog.mjs'
import assert from 'node:assert/strict'
import {webkit,chromium} from 'playwright-core'
const dir='.coco/weak-signal'
await mkdir(dir,{recursive:true})
for(const [engine,opts] of [[chromium,{channel:'chrome'}],[webkit,{}]]){
 const config=structuredClone(initial),events=[],errors=[]
 const taco=config.menu.find(d=>d.id==='pollo')
 for(const item of config.menu){item.verified=true;item.category=item===taco?'Kylling':'Andre'}
 config.trucks.find(v=>v.id==='taco').location='Bjørvika · ved hovedinngangen'
 let documentMode='normal',unreachable=false
 let initialFaults=[]
 let version=1,mode='normal',held=[]
 const flush=next=>{mode=next;for(const done of held)done();held=[]}
 const server=createServer(async(req,res)=>{
  if(unreachable){req.socket.destroy();return}
  const file=req.url.slice(1)||'index.html'
  try{
   if(file==='index.html'&&documentMode==='stall')await new Promise(done=>held.push(done))
   if(file==='index.html'&&documentMode==='error'){res.writeHead(503);res.end();return}
   if(file==='rpc'){
    const chunks=[]
    for await(const part of req)chunks.push(part)
    const {action}=JSON.parse(Buffer.concat(chunks))
    events.push(action)
    if(action==='catalog'&&initialFaults.length){
      const status=initialFaults.shift()
      if(status==='disconnect')return req.socket.destroy()
      res.writeHead(status);res.end(status===503?'Temporarily unavailable':'{"message":"network"}');return
    }
    if(mode==='slow')await new Promise(r=>held.push(r))
    if(mode==='lost'){res.writeHead(503);res.end('{"message":"network"}');return}
    res.setHeader('content-type','application/json')
    if(action==='resume')return res.end(JSON.stringify({state:'paid'}))
    if(action==='track')return res.end(JSON.stringify({num:425,pickup:42,status:1,state:'paid',eta:10,amount:129,items:[],truckName:'COCO Taco',location:'Bjørvika',created:new Date().toISOString()}))
    return res.end(JSON.stringify({config,rev:version,selling:['taco'],open:['taco'],online:true,demo:false}))
   }
   if(!/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))throw Error()
   const ext=file.split('.').at(-1)
   const type={js:'application/javascript',css:'text/css',html:'text/html',woff2:'font/woff2',webp:'image/webp',svg:'image/svg+xml'}[ext]
   res.setHeader('content-type',type||'application/octet-stream')
   res.end(file==='site.js'?"window.COCO_SITE={api:'/rpc'}":await readFile('street-duo/'+file))
  }catch{res.writeHead(404);res.end()}
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port+'/'
 const browser=await engine.launch(opts)
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'nb-NO',serviceWorkers:'allow'})
  const page=await ctx.newPage()
  // Playwright's WebKit offline switch can prevent navigation before a worker
  // handles the request. Drop the local origin while the device still has signal.
  const signalLost=async value=>{
   if(engine===chromium)return ctx.setOffline(value)
   unreachable=value
   if(value)server.closeAllConnections()
   else await page.evaluate(()=>dispatchEvent(new Event('online')))
  }
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6500)
  const online=()=>page.evaluate(async()=>{lastFetch=0;await poll()})
  const first=page.locator('[data-do="dish:pollo"]')
  const snap=async id=>{
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))))
    await page.screenshot({animations:'disabled',path:dir+'/'+engine.name()+'-'+id+'.png'})
  }
  // First visit by QR, before any offline menu exists. A quick temporary
  // outage should be invisible. A repeated failure must leave a real retry
  // button. Never issue a second request on a denial or a rate limit.
  for(const [faults,expected] of [[['disconnect'],'menu'],[[503],'menu'],[[502,504],'retry'],[[403],'retry'],[[429],'retry']]){
   const cold=await browser.newPage({locale:'nb-NO',viewport:{width:360,height:740},serviceWorkers:'block'})
   cold.on('pageerror',e=>errors.push(e.message))
   const at=events.length
   initialFaults=[...faults]
   await cold.goto(url+'#menu-taco',{waitUntil:'domcontentloaded'})
   const state=await cold.waitForFunction(()=>document.querySelector('.buyline:enabled')?'menu':
     document.querySelector('.receipt [data-do="retry"]')?'retry':null,null,{timeout:4200})
   assert.equal(await state.jsonValue(),expected,engine.name()+' initial menu response '+faults.join(','))
   if(expected==='retry')await cold.waitForTimeout(450)
   assert.deepEqual(events.slice(at),Array(faults.length+(expected==='menu'?1:0)).fill('catalog'))
   if(expected==='retry')await cold.click('.receipt [data-do="retry"]')
   await cold.waitForSelector('[data-do="dish:pollo"]:enabled',{timeout:3600})
   assert.equal(new URL(cold.url()).hash,'#menu-taco')
   assert.deepEqual(initialFaults,[])
   await cold.close()
  }
  console.log('PASS',engine.name(),'first-time QR recovers one drop or 503, stops on repeated errors, 403 and 429')
  await page.goto(url+'#menu-taco')
  await first.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await snap('normal')
  assert.match(await page.innerText('.subrow'),/Åpent/)
  {
   await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
   // A captive/stalled network may never deliver a response to reload.
   documentMode='stall'
   await page.reload({waitUntil:'domcontentloaded',timeout:4200})
   await first.waitFor()
   assert.ok(held.length)
   documentMode='error';flush('normal')
   await page.reload()
   await first.waitFor()
   documentMode='normal'
   await signalLost(true)
   await page.reload()
   await page.waitForSelector('.offline-menu')
   await first.waitFor()
   assert.equal(await page.evaluate(()=>navigator.onLine),engine===webkit)
   await signalLost(false)
   await page.waitForSelector('.offline-menu',{state:'hidden'})
  }
  mode='slow'
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForSelector('.offline-menu',{timeout:3200})
  await first.waitFor()
  assert.doesNotMatch(await page.innerText('.subrow'),/Åpent/)
  await page.locator('.category',{hasText:'Kylling'}).click()
  assert.equal(await page.locator('.buyline:visible').count(),1)
  await snap('saved')
  await first.click()
  await page.fill('#buildmeal textarea','Ta med litt lime')
  await page.check('input[name=extras]')
  flush('lost')
  await page.click('#buildmeal .paybtn')
  await page.waitForSelector('.reviewpage .offline-menu')
  assert.match(await page.innerText('.reviewpage'),/Ta med litt lime/)
  assert.equal(await page.locator('#guest,[data-do=confirmDemo]').count(),0)
  await page.goBack()
  await first.waitFor()
  assert.equal(await page.locator('.buyline:visible').count(),1)
  await page.click('.bagbtn')
  await page.waitForSelector('#sheet .offline-menu')
  const pay=page.locator('#sheet [data-do=pay]')
  assert.ok(await pay.isDisabled())
  assert.match(await page.innerText('#sheet'),/Ta med litt lime/)
  await snap('basket')
  taco.price+=10;version++;mode='normal'
  await online()
  await page.waitForSelector('#sheet .warn')
  assert.ok(await pay.isDisabled())
  assert.equal(await page.locator('.offline-menu').count(),0)
  await page.click('#sheet [data-do=close]')
  await first.click()
  mode='lost'
  await online()
  await page.waitForSelector('.offline-menu')
  await page.fill('#buildmeal textarea','Takk!')
  taco.sold=true;version++;mode='normal'
  await online()
  await page.waitForSelector('#buildmeal .paybtn:disabled')
  assert.equal(await page.inputValue('#buildmeal textarea'),'Takk!')
  assert.equal(await page.locator('.offline-menu').count(),0)
  await page.goto(url+'#menu-crepe')
  await page.waitForSelector('.closed-truck')
  mode='lost'
  await page.reload()
  await page.waitForSelector('.closed-truck')
  assert.equal(await page.locator('.buyline').count(),0)
  await page.evaluate(()=>localStorage.removeItem('coco.menuCache'))
  await page.reload()
  await page.waitForSelector('[data-do=retry]')
  assert.ok(events.every(e=>e==='catalog'))
  {
   mode='normal'
   const id=await page.evaluate(()=>crypto.randomUUID())
   await page.goto(url+'#receipt-'+id)
   await page.waitForSelector('.ordersteps')
   assert.equal(new URL(page.url()).hash,'#order')
   await signalLost(true)
   await page.reload()
   await page.waitForSelector('#pickup-gap .tickethead')
   assert.match(await page.innerText('.tickethead'),/#042/)
   assert.match(await page.innerText('.tickethead'),/Bjørvika/)
   assert.equal(await page.locator('.ordersteps').count(),0)
   await signalLost(false)
   await page.waitForSelector('.ordersteps')
   await page.evaluate(()=>{
    const r=JSON.parse(localStorage.getItem('coco.receipt'))
    r.point.paid=new Date(Date.now()-5*3600000).toISOString()
    localStorage.setItem('coco.receipt',JSON.stringify(r))
   })
   await signalLost(true)
   await page.reload()
   await page.waitForSelector('#pickup-gap')
   assert.doesNotMatch(await page.innerText('#pickup-gap'),/#042/)
   assert.ok(events.every(e=>['catalog','track'].includes(e)))
   // The test wallet can switch back to the browser before the phone has
   // signal. An offline return is recoverable. Never start a second charge.
   const ref=await page.evaluate(()=>{
     const reference='coco-test-'+crypto.randomUUID()
     localStorage.setItem('coco.pending',JSON.stringify({token:crypto.randomUUID(),truck:'taco',
       payment:'vipps',siteTest:true,reference,cents:12900,label:'COCO Taco',bag:'[]'}))
     return reference
   })
   await page.goto(url+'?vipps_return='+ref,{waitUntil:'domcontentloaded'})
   await page.waitForSelector('#unverified-payment')
   assert.equal(new URL(page.url()).hash,'#checkout')
   assert.equal(new URL(page.url()).search,'')
   await signalLost(false)
   await page.waitForSelector('.ordersteps')
   assert.equal(new URL(page.url()).hash,'#order')
   assert.equal(events.filter(a=>a==='resume').length,1)
   assert.ok(!events.some(a=>['checkout','confirmTest','cancel'].includes(a)))
   const urls=await page.evaluate(async()=>Promise.all((await caches.keys()).map(async k=>(await (await caches.open(k)).keys()).map(r=>r.url))))
   assert.ok(urls.flat().every(x=>!x.includes('?')&&!x.includes('rpc')&&!x.includes('receipt')))
   console.log('PASS',engine.name(),'offline payment return and pickup with real SW, stale details hidden, static cache only, stalled and 503 reloads')
  }
  assert.deepEqual(errors,[])
  console.log('PASS',engine.name(),'slow menu + categories + price change + stock + saved basket + closed QR'+(engine===chromium?' + offline reload':' + reload with unreachable server'))
 }catch(e){console.error(engine.name(),events.slice(-5),errors);throw e}
 finally{flush('lost');await browser.close();server.closeAllConnections();server.close()}
}
