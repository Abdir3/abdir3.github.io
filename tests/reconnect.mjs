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
 let version=1,mode='normal',held=[]
 const flush=next=>{mode=next;for(const done of held)done();held=[]}
 const server=createServer(async(req,res)=>{
  const file=req.url.slice(1)||'index.html'
  try{
   if(file==='rpc'){
    const chunks=[]
    for await(const part of req)chunks.push(part)
    const {action}=JSON.parse(Buffer.concat(chunks))
    events.push(action)
    if(mode==='slow')await new Promise(r=>held.push(r))
    if(mode==='lost'){res.writeHead(503);res.end('{"message":"network"}');return}
    res.setHeader('content-type','application/json')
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
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6500)
  const online=()=>page.evaluate(async()=>{lastFetch=0;await poll()})
  const first=page.locator('[data-do="dish:pollo"]')
  const snap=async id=>{
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))))
    await page.screenshot({animations:'disabled',path:dir+'/'+engine.name()+'-'+id+'.png'})
  }
  await page.goto(url+'#menu-taco')
  await first.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await snap('normal')
  assert.match(await page.innerText('.subrow'),/Åpent/)
  if(engine===chromium){
   await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
   await ctx.setOffline(true)
   await page.reload()
   await page.waitForSelector('.offline-menu')
   await first.waitFor()
   assert.ok(await page.evaluate(()=>!navigator.onLine))
   await ctx.setOffline(false)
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
  assert.deepEqual(errors,[])
  console.log('PASS',engine.name(),'slow menu + categories + price change + stock + saved basket + closed QR'+(engine===chromium?' + full offline reload':''))
 }catch(e){console.error(engine.name(),events.slice(-5),errors);throw e}
 finally{flush('lost');await browser.close();server.closeAllConnections();server.close()}
}
