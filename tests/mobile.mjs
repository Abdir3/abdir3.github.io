// Browser -> HTTP handler -> database -> signed events -> independent phones.
// All external hosts and transports are intercepted. No provider access or billing.
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
import {providers} from './provider-fixture.mjs'

const origin='https://coco.invalid',base=origin+'/street-duo/'
const tap=(p,id)=>p.locator('[data-do="'+id+'"]:visible').first().click()
const script=`window.Stripe=()=>({
 elements:()=>({create:(type,o)=>{
  if(type!=='payment'||o.wallets.applePay!=='auto'||o.wallets.googlePay!=='auto')throw Error('Wallet settings')
  return {mount(){},on(e,f){if(e==='ready')f()},destroy(){}}
 }}),
 confirmPayment:async()=>await (await fetch('/fixture',{method:'POST'})).json()
})`
for(const [engine,model,opts] of [[webkit,'iPhone 13',{}],[chromium,'Pixel 7',{channel:'chrome'}]]){
 const browser=await engine.launch({headless:true,...opts})
 const backend=await providers()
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
     if(url.origin!==origin)return route.abort()
     if(url.pathname==='/fixture'){
       if(decline){decline=false;return route.fulfill({json:{error:{message:'Kortet ble avvist'}}})}
       const pi=backend.latest()
       pi.status='requires_capture'
       assert.equal((await backend.event('amount_capturable_updated')).status,200)
       return route.fulfill({json:{}})
     }
     if(url.pathname==='/api'){
       const {action,p}=req.postDataJSON()
       requests.push([staff||'guest',action])
       const result=await backend.call(action,p,req.headers().authorization?.slice(7))
       const json=await result.json()
       if(!result.ok)errors.push(action+' '+result.status+' '+json.message)
       return route.fulfill({status:result.status,json})
     }
     const file=url.pathname.slice('/street-duo/'.length)||'index.html'
     if(file==='site.js')return route.fulfill({contentType:'application/javascript',body:"window.COCO_SITE={api:'/api'}"})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))
       return route.fulfill({path:'street-duo/'+file})
     return route.abort()
   })
   return page
 }
 try{
   for(const truck of ['taco','crepe'])await backend.op('staff',{email:truck+'@example.invalid',truck,role:'kitchen'})
   const a=await phone('taco'),b=await phone('crepe'),p=await phone()
   await a.goto(base+'#kitchen');await b.goto(base+'#kitchen')
   await a.waitForSelector('.lanes');await b.waitForSelector('.lanes')
   await p.goto(base+(engine===webkit?'#menu-taco':'#home'))
   if(engine===chromium){await p.click('.maincta');await p.click('a[href="#menu-taco"]')}
   await tap(p,'dish:pollo')
   await p.locator('input[name=omit]').first().check()
   await p.locator('input[name=extras]').first().check()
   await p.fill('textarea[name=note]','Litt lime, takk')
   await tap(p,'quantity:1');await p.click('#buildmeal .paybtn')
   await tap(p,'dish:birria');await p.click('#buildmeal .paybtn')
   await p.waitForSelector('.bagbar')
   await p.reload();await p.click('.bagbar');await tap(p,'pay')
   async function guest(){
     await p.fill('#guest input[name=name]','Nora')
     await p.fill('#guest input[name=phone]','90 00 00 00')
     await p.check('#guest input[name=sms]')
     await p.click('#guest .paybtn')
     await p.waitForSelector('#stripeform .paybtn:enabled')
   }
   await guest()
   await tap(p,'abandon')
   await guest()
   assert.equal(backend.intents.size,2)
   assert.equal(backend.latest().amount,43700)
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
   assert.match(await p.innerText('.tickethead'),/#001/)
   assert.match(await a.innerText('.lanes'),/#001/)
   assert.match(await a.innerText('.lanes'),/Litt lime, takk/)
   assert.equal(await b.locator('.nextstage').count(),0)
   assert.equal(backend.messages.length,1)
   const link=backend.messages[0].Body.match(/#receipt-[0-9a-f-]+/)[0]
   const other=await phone();await other.goto(base+link)
   await other.waitForSelector('.orderpaper')
   await a.locator('.nextstage:visible').first().click()
   await p.getByText(/Tilberedes/i).first().waitFor()
   await tap(a,'jump:1')
   await a.locator('.nextstage:visible').first().click()
   await p.waitForSelector('.orderpaper.done');await other.waitForSelector('.orderpaper.done')
   await backend.work()
   assert.equal(backend.messages.length,2)
   assert.match(backend.messages[1].Body,/#001 er klar/)
   assert.equal(await b.locator('.nextstage').count(),0)
   assert.equal(await p.innerText('.bagbtn span'),'0')
   for(const screen of [p,a,b,other])assert.equal(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   assert.deepEqual(errors,[])
   console.log('PASS',model,'multi-item + cancel + declined + retry + reload + signed event + kitchen separation + tracking on second phone + ready SMS')
 }catch(e){console.error(model,errors,requests.slice(-7));throw e}
 finally{await browser.close();await backend.close()}
}
