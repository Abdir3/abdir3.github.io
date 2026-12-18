// A real COCO guest and kitchen use isolated Postgres and a simulated test wallet.
// Route every origin before opening a page. No real providers or customers.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import {vippsFixture} from './vipps-fixture.mjs'

const base='https://abdir3.github.io/street-duo/'
const act=(p,id)=>p.locator('[data-do="'+id+'"]:visible').first().click()
await mkdir('.coco/office',{recursive:true})
for(const engine of [chromium,webkit]){
 const name=engine.name(),profile=devices[engine===chromium?'Pixel 7':'iPhone 13']
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
 const s=await vippsFixture()
 const {f}=s
 const issues=[],calls=[]
 let provider=s.service
 const page=async (staff=false,lang='nb')=>{
   const ctx=await b.newContext({...profile,locale:'nb-NO',serviceWorkers:'block',
      viewport:engine===webkit?{width:320,height:568}:{width:360,height:740}})
   ctx.setDefaultTimeout(10000)
   ctx.on('page',p=>p.on('pageerror',e=>issues.push(e.message)))
   await ctx.addInitScript(({staff,lang})=>{
     if(location.origin!=='https://abdir3.github.io')return
     if(staff)localStorage.setItem('coco.session',JSON.stringify({access_token:'boss',expires_at:Date.now()/1000+3600}))
     localStorage.setItem('coco.lang',JSON.stringify(lang))
   },{staff,lang})
   await ctx.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.href===new URL('/api',base).href){
       const {action,p}=req.postDataJSON()
       calls.push(action)
       const auth=req.headers().authorization==='Bearer boss'?'boss':null
       const res=await s.api(action,p,auth,provider)
       return r.fulfill({status:res.status,json:await res.json()})
     }
     if(url.origin==='https://pay-mt.vipps.no'&&req.isNavigationRequest()){
       const wallet=[...s.wallet.values()].find(w=>w.redirectUrl===url.href)
       assert.ok(wallet)
       assert.equal(req.headers().referer,undefined)
       return r.fulfill({contentType:'text/html',body:'<a href="'+base+'?vipps_return='+wallet.reference+'">Return</a>'})
     }
     if(!url.href.startsWith(base)){issues.push(url.origin);return r.abort()}
     const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
     if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:`window.COCO_SITE={publicUrl:'${base}',api:'/api'}`})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return r.fulfill({path:'street-duo/'+file})
     return r.abort()
   })
   return ctx.newPage()
 }
 const shot=async(p,key)=>{
   await p.evaluate(()=>document.fonts.ready)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' overflow')
   await p.screenshot({path:'.coco/office/'+name+'-mt-'+key+'.png',scale:'css',fullPage:true,animations:'disabled'})
 }
 async function dish(p){
   await p.goto(base+'#menu-taco')
   await act(p,'dish:pollo')
   await p.check('#buildmeal [name=omit][value="0"]')
   await p.check('#buildmeal [name=extras][value="0"]')
   await act(p,'quantity:1')
   await p.click('#buildmeal .paybtn')
   await p.waitForSelector('#guest')
   assert.equal(new URL(p.url()).hash,'#checkout')
 }
 async function details(p){
   await p.fill('#guest [name=name]','Nora')
   await p.fill('#guest [name=phone]',s.base.contact.slice(3))
   await p.click('#guest .paybtn')
 }
 try{
   const p=await page()
   await dish(p)
   await details(p)
   assert.deepEqual(await p.locator('#guest input[name=payment]').evaluateAll(rows=>rows.map(row=>row.value)),['vipps','cash','stripe'])
   assert.ok(await p.isDisabled('#confirm-method'))
   await p.locator('.method-choice',{hasText:'Vipps'}).tap()
   assert.match(await p.innerText('#confirm-method'),/Vipps/)
   await p.click('.reviewback')
   await p.waitForSelector('#guest-mobile:visible')
   await act(p,'more:0')
   await act(p,'less:0')
   await p.waitForSelector('#guest .paybtn:enabled')
   await p.click('#guest .paybtn')
   assert.ok(await p.isChecked('#guest input[value=vipps]'))
   assert.equal(await p.inputValue('#guest [name=phone]'),s.base.contact.slice(3))
   await shot(p,'picker')
   await p.click('#confirm-method')
   await p.waitForSelector('.wallet-launch')
   const [w]=s.wallet.values()
   assert.equal(w.amount.value,28800)
   const reference=w.reference
   assert.equal(f.intents.size,0)
   assert.ok(!await p.evaluate(v=>JSON.stringify(localStorage).includes(v),s.base.contact))
   await p.reload()
   await p.waitForSelector('.wallet-launch')
   assert.equal(s.counters.created,1)
   assert.equal(await p.locator('.wallet-launch').getAttribute('href'),w.redirectUrl)
   await shot(p,'open')
   const back=base+'?vipps_return='+reference
   const other=await page(false,'en')
   const before=calls.length
   await other.goto(back)
   await other.waitForURL(base+'#vipps-return')
   assert.equal(await other.locator('#guest,.tickethead,.wallet-launch').count(),0)
   assert.ok(!calls.slice(before).some(a=>['checkout','track','confirmTest'].includes(a)))
   assert.doesNotMatch(await other.innerText('#app'),/Nora|D001/)
   await p.tap('.wallet-launch')
   await p.waitForSelector('a:has-text("Return")')
   assert.equal(p.url(),w.redirectUrl)
   s.authorize(reference)
   assert.equal((await s.hook(reference)).status,200)
   await s.service.work()
   await p.click('a')
   await p.waitForSelector('.tickethead strong')
   assert.equal(await p.innerText('.tickethead strong'),'D001')
   assert.doesNotMatch(await p.innerText('.tickethead'),/TEST/)
   assert.equal(new URL(p.url()).hash,'#order')
   assert.ok(!p.url().includes(reference))
   await p.click('.ticket-details summary')
   await p.waitForSelector('.ticket-details[open]')
   for(const line of ['+ Guacamole','Uten løk']){
     const mod=p.locator('.orderpaper small').filter({hasText:line})
     assert.ok(await mod.first().isVisible(),line+' must be visible on the receipt')
   }
   await shot(p,'ticket')
   await p.goto(back)
   await p.waitForSelector('.tickethead strong')
   assert.equal(await p.innerText('.tickethead strong'),'D001')
   assert.equal(s.counters.captured,1)
   assert.equal(f.messages.length,1)
   const k=await page(true)
   await k.goto(base+'#kitchen')
   await k.waitForSelector('.ticket-top .num')
   assert.equal(await k.innerText('.ticket-top .num'),'D001')
   assert.match(await k.innerText('article .priority'),/Vipps · TEST/)
   await shot(k,'kitchen')
   const [ticket]=await s.staff('queue')
   assert.equal(ticket.items[0].qty,2)
   assert.equal(ticket.items[0].omit[0],'Løk')
   assert.equal(ticket.items[0].extras[0].name,'Guacamole')
   for(const stage of [0,1]){
     if(stage===1)await act(k,'jump:1')
     await act(k,'move:'+ticket.num+':'+stage)
     await k.waitForSelector('[data-do="move:'+ticket.num+':'+(stage+1)+'"]',{state:'attached'})
   }
   await s.service.work()
   await p.waitForSelector('.orderpaper.done')
   assert.equal(f.messages.length,2)
   assert.doesNotMatch(await p.innerText('.tickethead'),/TEST/)
   const cancel=await page(false,'fa')
   await dish(cancel)
   await details(cancel)
   await cancel.check('#guest input[value=vipps]')
   await shot(cancel,'fa')
   await cancel.click('#confirm-method')
   await cancel.waitForSelector('.wallet-launch')
   await act(cancel,'abandon')
   await cancel.waitForSelector('#guest')
   assert.equal(s.counters.cancelled,1)
   await details(cancel)
   await cancel.check('#guest input[value=stripe]')
   await cancel.click('#confirm-method')
   await cancel.waitForSelector('#awaiting-payment')
   assert.equal(f.intents.size,1)
   assert.equal(s.counters.captured,1)
   assert.equal(f.messages.length,2)
   assert.equal(calls.filter(a=>a==='confirmTest').length,1)
   provider=await s.build({COCO_TEST_VIPPS_ENABLED:'false'})
   const noWallet=await page()
   await dish(noWallet)
   await details(noWallet)
   assert.ok(await noWallet.isDisabled('input[value=vipps]'))
   assert.deepEqual(await noWallet.locator('#guest input[name=payment]:enabled').evaluateAll(rows=>rows.map(row=>row.value)),['cash','stripe'])
   assert.deepEqual(issues,[])
   console.log('PASS',name,'Vipps MT QR basket + wallet redirect + private return + paid ticket + kitchen + ready + cancel to Stripe + off switch (isolated)')
 }finally{await b.close();await f.close()}
}
