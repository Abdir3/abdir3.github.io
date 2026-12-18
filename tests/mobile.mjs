// Browser -> HTTP handler -> database -> signed events -> independent phones.
// All external hosts and transports are intercepted. No provider access or billing.
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
import {providers} from './provider-fixture.mjs'
import {buildShop,checkSign,folder,api} from './shop-build.mjs'
import {mkdir} from 'node:fs/promises'

const walkthrough=process.argv.includes('--walkthrough')
const expectedTicket=walkthrough?'#042':'#001'
if(walkthrough)await mkdir('.coco/walk',{recursive:true})

const origin='https://coco.invalid'
const tap=(p,id)=>p.locator('[data-do="'+id+'"]:visible').first().click()
const script=`window.Stripe=()=>({
 elements:()=>({create:(type,o)=>{
  if(type!=='payment'||o.wallets.applePay!=='auto'||o.wallets.googlePay!=='auto')throw Error('Wallet settings')
  return {mount(){},on(e,f){if(e==='ready')f()},destroy(){}}
 }}),
 confirmPayment:async options=>await (await fetch('/fixture',{method:'POST',body:options.confirmParams.return_url})).json()
})`
for(const [engine,model,opts] of [[webkit,'iPhone 13',{}],[chromium,'Pixel 7',{channel:'chrome'}]]){
 const base=origin+(engine===webkit?'/street-duo/':'/')
 const htmlHeaders=await buildShop(base)
 const browser=await engine.launch({headless:true,...opts})
 const pickupText={nb:'Vis nummeret ditt i henteluken.',en:'Show your number at the pickup window.',fa:'شماره سفارش را در محل تحویل نشان دهید.'}
 const backend=await providers({walkthrough,pickupText,env:{PUBLIC_SITE_URL:base}})
 const shot=async (page,name)=>{
   if(!walkthrough)return
   await page.evaluate(()=>document.fonts.ready)
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
   await page.screenshot({scale:'css',animations:'disabled',path:'.coco/walk/'+engine.name()+'-'+name+'.png'})
 }
 const errors=[],requests=[]
 let decline=true
 async function phone(staff=null){
   const ctx=await browser.newContext({...devices[model],locale:'nb-NO',serviceWorkers:'block',reducedMotion:'reduce'})
   const page=await ctx.newPage()
   page.setDefaultTimeout(8500)
   page.on('pageerror',e=>errors.push(e.message))
   if(staff)await page.addInitScript(s=>{
     localStorage.setItem('coco.session',JSON.stringify({access_token:s,expires_at:Date.now()/1000+600}))
     localStorage.setItem('coco.staffLang','"nb"')
   },staff)
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url())
     if(url.hostname==='js.stripe.com')return route.fulfill({contentType:'application/javascript',body:script})
     if(url.href===api){
       const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'content-type, authorization','access-control-allow-methods':'POST, OPTIONS'}
       if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
       const {action,p}=req.postDataJSON()
       requests.push([staff||'guest',action])
       const result=await backend.call(action,p,req.headers().authorization?.slice(7))
       const json=await result.json()
       if(!result.ok)errors.push(action+' '+result.status+' '+json.message)
       return route.fulfill({status:result.status,headers,json})
     }
     if(url.origin!==origin)return route.abort()
     if(url.pathname==='/fixture'){
       assert.equal(req.postData(),base+'?payment=return#checkout')
       if(decline){decline=false;return route.fulfill({json:{error:{message:'Kortet ble avvist'}}})}
       const pi=backend.latest()
       pi.status='requires_capture'
       assert.equal((await backend.event('amount_capturable_updated')).status,200)
       return route.fulfill({json:{}})
     }
     if(!url.href.startsWith(base))return route.abort()
     const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))
       return route.fulfill({path:folder+file,headers:file==='index.html'?htmlHeaders:{}})
     return route.abort()
   })
   return page
 }
 try{
   for(const truck of ['taco','crepe'])await backend.op('staff',{email:truck+'@example.invalid',truck,role:'kitchen'})
   if(walkthrough)await backend.db.query(`insert into coco.pickup_counters(truck,day,last_num) values('taco',(now() at time zone 'Europe/Oslo')::date,41)`)
   await checkSign(await phone('operator'),base)
   const a=await phone('taco'),b=await phone('crepe'),p=await phone()
   await a.goto(base+'#kitchen');await b.goto(base+'#kitchen')
   await a.waitForSelector('.lanes');await b.waitForSelector('.lanes')
   await p.goto(base+(engine===webkit?'#menu-taco':'#home'))
   if(engine===chromium||walkthrough){
     if(engine===webkit)await p.goto(base+'#market')
     else await p.click('.maincta')
     await p.waitForSelector('a[href="#menu-taco"]')
     await shot(p,'market')
     await p.click('a[href="#menu-taco"]')
   }
   await p.waitForSelector('.buyline')
   await shot(p,'menu')
   await tap(p,'dish:pollo')
   await p.waitForSelector('#buildmeal')
   await shot(p,'dish')
   await p.locator('input[name=omit]').first().check()
   await p.locator('input[name=extras]').first().check()
   await p.fill('textarea[name=note]','Litt lime, takk')
   await tap(p,'quantity:1')
   await p.locator('#buildmeal').evaluate(form=>form.scrollIntoView({block:'end'}))
   await shot(p,'plate')
   await p.click('#buildmeal .paybtn')
   if(!walkthrough){await p.click('.reviewpage .addmore');await tap(p,'dish:birria');await p.click('#buildmeal .paybtn')}
   await p.waitForSelector('.reviewpage .cartline')
   assert.equal(p.url(),base+'#checkout')
   const second=await p.context().newPage()
   second.setDefaultTimeout(8500)
   second.on('pageerror',e=>errors.push(e.message))
   await second.goto(base+'#menu-taco')
   await second.waitForSelector('.bagbar')
   await p.reload()
   await p.waitForSelector('#guest')
   assert.equal(await p.locator('.reviewpage .cartline').count(),walkthrough?1:2)
   await shot(p,'basket')
   if(walkthrough){
     await p.waitForSelector('#guest')
     await p.locator('#guest .paybtn').scrollIntoViewIfNeeded()
     await shot(p,'guest')
   }
   async function guest(){
     await p.fill('#guest input[name=name]','Nora')
     await p.fill('#guest input[name=phone]','90 00 00 00')
     assert.equal(await p.getAttribute('#guest .paybtn','value'),'updates')
     await p.click('#guest .paybtn')
     await p.check('#guest input[value=stripe]');await p.click('#confirm-method')
     await p.waitForSelector('#stripeform .paybtn:enabled')
   }
   if(!walkthrough){
     await tap(p,'more:0')
     await second.waitForFunction(()=>document.querySelector('.bagbtn span')?.textContent==='4')
     await tap(p,'less:0')
     await second.waitForFunction(()=>document.querySelector('.bagbtn span')?.textContent==='3')
   }
   await guest()
   await second.waitForSelector('a[href="#checkout"].progresslink')
   await second.goto(base+'#checkout')
   await second.waitForSelector('#stripeform .paybtn:enabled')
   assert.equal(backend.intents.size,1)
   const cancelledLink=await p.evaluate(()=>'#receipt-'+pending.token)
   await tap(p,'abandon')
   await second.waitForSelector('#guest')
   await guest()
   await second.waitForSelector('#stripeform .paybtn:enabled')
   assert.equal(backend.intents.size,2)
   assert.equal(backend.latest().amount,walkthrough?28800:43700)
   await p.click('#stripeform .paybtn')
   await p.getByText('Kortet ble avvist').waitFor()
   await p.reload()
   await p.click('#stripeform .paybtn')
   await p.waitForSelector('#awaiting-payment')
   assert.equal(backend.intents.size,2)
   assert.equal((await backend.op('queue')).length,0)
   await backend.event('succeeded')
   await backend.work()
   await p.waitForSelector('.orderpaper');await a.waitForSelector('.nextstage')
   assert.ok((await p.innerText('.tickethead')).includes(expectedTicket))
   assert.ok((await a.innerText('.lanes')).includes(expectedTicket))
   await second.waitForSelector('.orderpaper')
   assert.ok((await second.innerText('.tickethead')).includes(expectedTicket))
   await second.goto(base+'#menu-taco')
   await second.reload()
   await second.waitForSelector('.buyline')
   assert.equal(await second.innerText('.bagbtn span'),'0')
   assert.equal(backend.intents.size,2)
   await shot(p,'receipt');await shot(a,'new')
   const offlineReceipt=await p.evaluate(()=>JSON.parse(localStorage.getItem('coco.receipt')))
   assert.equal(offlineReceipt.point.truck,'COCO Taco')
   assert.doesNotMatch(JSON.stringify(offlineReceipt),/Nora|lime|Guacamole|Pollo|\+4790000000/)
   // Let the paid page finish its previous requests before we introduce a
   // failure. Reloading during a cross-origin poll can instead cancel the old
   // page in WebKit, which does not exercise offline receipt recovery.
   await p.waitForLoadState('networkidle')
   await p.waitForFunction(()=>!ticketRequest&&!polling)
   const isTracking=r=>r.url()===api&&r.method()==='POST'&&r.postDataJSON()?.action==='track'
   const dropStatus=r=>isTracking(r.request())?r.abort('internetdisconnected'):r.fallback()
   await p.route(api,dropStatus)
   const lost=p.waitForEvent('requestfailed',isTracking)
   await p.reload()
   await lost
   await p.waitForSelector('#pickup-gap .tickethead')
   assert.match(await p.innerText('#pickup-gap'),/Lagret hentenummer/i)
   assert.ok((await p.innerText('#pickup-gap')).includes(expectedTicket))
   assert.doesNotMatch(await p.innerText('#pickup-gap'),/Maten er klar|Betalt|Nora|lime/i)
   await shot(p,'saved-number')
   // Test the manual retry while the link is still down, then restore it.
   // A successful background poll legitimately removes the retry button.
   const retry=p.waitForEvent('requestfailed',isTracking)
   await tap(p,'refreshTicket')
   await retry
   await p.waitForSelector('#pickup-gap [data-do=refreshTicket]:enabled')
   await p.unroute(api,dropStatus)
   await p.evaluate(()=>window.dispatchEvent(new Event('online')))
   await p.waitForSelector('.ordersteps')
   assert.equal(await p.locator('#pickup-gap').count(),0)
   assert.equal(backend.intents.size,2)
   if(walkthrough){
     // Show the kitchen overrun style with an isolated, short-lived ticket timestamp.
     await a.evaluate(()=>{
       const row=queue.find(o=>o.pickup===42)
       row.created=new Date(Date.now()-(row.eta+3)*60000).toISOString()
       timers()
     })
     await a.waitForSelector('.ticket.urgent')
     await shot(a,'late')
     await a.evaluate(async()=>{await syncQueue()})
     await a.waitForSelector('.ticket:not(.urgent)')
   }
   assert.match(await a.innerText('.lanes'),/Litt lime, takk/)
   assert.equal(await b.locator('.nextstage').count(),0)
   assert.equal(backend.messages.length,1)
   const link=backend.messages[0].Body.match(/#receipt-[0-9a-f-]+/)[0]
   assert.ok(backend.messages[0].Body.endsWith(base+link))
   const other=await phone();await other.goto(base+link)
   await other.waitForSelector('.orderpaper')
   for(const device of [p,other])assert.equal(await device.innerText('.pickup-note'),pickupText.nb)
   await other.locator('[data-lang]').first().selectOption('fa')
   await other.getByText(pickupText.fa,{exact:true}).waitFor()
   assert.equal(await other.evaluate(()=>document.documentElement.dir),'rtl')
   await other.reload();await other.getByText(pickupText.fa,{exact:true}).waitFor()
   // An old cancelled link must neither spin forever nor displace a valid receipt.
   await other.goto(base+cancelledLink)
   await other.waitForSelector('#expired-ticket')
   await other.goto(base+'#order')
   await other.getByText(pickupText.fa,{exact:true}).waitFor()
   const wall=walkthrough?await phone():null
   if(wall){
     await wall.goto(base+'#display')
     await wall.waitForSelector('.pickup')
     assert.ok((await wall.innerText('.pickup')).includes(expectedTicket))
     assert.doesNotMatch(await wall.innerText('.pickup'),/Nora|lime/)
     await shot(wall,'display')
   }
   await a.locator('.nextstage:visible').first().click()
   await p.getByText(/Tilberedes/i).first().waitFor()
   await tap(a,'jump:1')
   await shot(p,'making');await shot(a,'cook')
   await a.locator('.nextstage:visible').first().click()
   await p.waitForSelector('.orderpaper.done');await other.waitForSelector('.orderpaper.done')
   await backend.work()
   assert.equal(backend.messages.length,2)
   assert.ok(backend.messages[1].Body.includes(expectedTicket+' er klar'))
   assert.ok(backend.messages[0].Body.includes(expectedTicket))
   if(wall){
     await wall.waitForSelector('.pickup section:nth-child(2) b')
     await tap(a,'jump:2')
     await shot(a,'pickup');await shot(p,'ready');await shot(wall,'board')
     await a.locator('.nextstage:visible').first().click()
     await wall.waitForSelector('.pickup b',{state:'hidden'})
     await backend.work()
     assert.equal(backend.messages.length,2)
   }
   assert.equal(await b.locator('.nextstage').count(),0)
   assert.equal(await p.innerText('.bagbtn span'),'0')
   for(const screen of [p,a,b,other])assert.equal(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   assert.deepEqual(errors,[])
   console.log('PASS',model,'shop at',new URL(base).pathname,walkthrough?'#042 two tacos + wall + collection':'multi-item','+ two tabs + cancel + decline + retry + reload + offline pickup + signed event + kitchen separation + private link + ready SMS')
 }catch(e){console.error(model,errors,requests.slice(-7));throw e}
 finally{await browser.close();await backend.close()}
}
