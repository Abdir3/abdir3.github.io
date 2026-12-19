// Independent phone, iPad and pickup display, sharing only the fixture database.
// Intercept all browser requests. No provider sessions, payments or real SMS.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import {providers} from './provider-fixture.mjs'
import {privateFixture} from './sandbox-fixture.mjs'

const base='https://coco.invalid/street-duo/'
const shotDir='.coco/cash-walk'
const screenshots=process.argv.includes('--walkthrough')
if(screenshots)await mkdir(shotDir,{recursive:true})
const action=(p,name)=>p.locator('[data-do="'+name+'"]:visible').first().click()
const waiting='[data-do^="cashTicket:"]'
const confirm='[data-do="confirmCash"]'
const cash='#guest input[name=payment][value=cash]'
async function gray(element){
 const color=await element.evaluate(el=>getComputedStyle(el).backgroundColor)
 const rgb=color.match(/\d+/g).slice(0,3).map(Number)
 assert.ok(Math.max(...rgb)-Math.min(...rgb)<32&&Math.max(...rgb)<255&&Math.min(...rgb)>30,
   'Expected a gray unpaid number, got '+color)
}

for(const siteTest of [true,false]){
 const engine=siteTest?chromium:webkit
 const model=siteTest?'Pixel 7':'iPhone 13'
 const code=siteTest?'D001':'#001'
 const browser=await engine.launch(siteTest?{channel:'chrome'}:{})
 const site=siteTest?await privateFixture({site:true}):null
 // The sales fixture deliberately has no card checkout.
 const f=site?.f??await providers({env:{COCO_CASH_ENABLED:'true',PAYMENTS_ENABLED:'false'}})
 const api=site?.api??f.call,work=site?.shop.work??f.work,queue=()=>site?site.rpc('queue'):f.op('queue')
 const errors=[],calls=[]
 const inspect=async (page,name)=>{
   await page.evaluate(()=>document.fonts.ready)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflows the viewport')
   if(screenshots)await page.screenshot({path:shotDir+'/'+engine.name()+'-'+name+'.png',scale:'css',animations:'disabled'})
 }
 const open=async (hash,device,staff=null)=>{
   const ctx=await browser.newContext({...devices[device],locale:'nb-NO',serviceWorkers:'block',reducedMotion:'reduce',
     ...(device===model?{viewport:siteTest?{width:360,height:740}:{width:320,height:568}}:{})})
   ctx.setDefaultTimeout(10000)
   if(staff)await ctx.addInitScript(({staff,rtl})=>{
     localStorage.setItem('coco.session',JSON.stringify({access_token:staff,expires_at:Date.now()/1000+3600}))
     localStorage.setItem('coco.staffLang',JSON.stringify(rtl?'fa':'en'))
   },{staff,rtl:!siteTest})
   await ctx.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.href===new URL('/api',base).href){
       const {action,p}=req.postDataJSON()
       calls.push(action)
       const result=await api(action,p,req.headers().authorization?.slice(7)??null)
       const json=await result.json()
       if(!result.ok)errors.push(action+' '+result.status+' '+json.message)
       return r.fulfill({status:result.status,json})
     }
     if(!url.href.startsWith(base)){errors.push(url.origin);return r.abort()}
     const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
     if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:"window.COCO_SITE={api:'/api'}"})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return r.fulfill({path:'street-duo/'+file})
     return r.abort()
   })
   const page=await ctx.newPage()
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(base+hash)
   return page
 }
 try{
   if(!siteTest)await f.op('staff',{email:'taco@example.invalid',truck:'taco',role:'kitchen'})
   const k=await open('#kitchen',siteTest?'iPad Pro 11 landscape':'iPad Mini',siteTest?'boss':'taco')
   const wall=await open('#display','iPad Pro 11 landscape')
   const p=await open('#menu-taco',model)
   await k.waitForSelector('.lanes')
   await wall.waitForSelector('.pickup')
   assert.equal(await k.evaluate(()=>document.documentElement.dir),siteTest?'ltr':'rtl')
   await action(p,'dish:pollo')
   await p.check('#buildmeal [name=omit][value="0"]')
   await p.check('#buildmeal [name=extras][value="0"]')
   await action(p,'quantity:1')
   await p.click('#buildmeal .paybtn')
   await p.waitForSelector('#guest')
   const order=async updates=>{
     await p.fill('#guest [name=name]','Nora')
     await p.fill('#guest [name=phone]','90 00 00 00')
     await p.click(updates?'#guest .paybtn':'#guest .web-only')
     assert.equal(await p.locator('#guest input[name=payment][value=stripe]:enabled').count(),siteTest?1:0)
     await p.check(cash)
     await inspect(p,'checkout')
     await p.click('#confirm-method')
     await p.waitForSelector('#cash-waiting')
     assert.equal(await p.locator('.cartsummary a[href^="#menu-"],.jump-contact,.cartline').count(),0,'A pending slip has to be cancelled before editing')
   }
   await order(true)
   assert.equal(await p.innerText('#cash-number'),code)
   assert.match(await p.innerText('#cash-waiting'),/288/)
   await gray(p.locator('.cash-slip'))
   await inspect(p,'waiting')
   await p.reload()
   await p.waitForSelector('#cash-waiting')
   assert.equal(await p.innerText('#cash-number'),code)
   assert.equal(await p.locator('.customer-line,.ordersteps,.tickethead strong').count(),0)
   await k.waitForSelector(waiting)
   assert.equal(await k.locator(waiting).count(),1)
   assert.ok((await k.innerText(waiting)).includes(code))
   await gray(k.locator(waiting))
   assert.ok((await k.locator(waiting).boundingBox()).height>=44)
   assert.equal(await k.locator('.lanes .ticket').count(),0)
   await inspect(k,'counter')
   await k.tap(waiting)
   await k.waitForSelector(confirm)
   await inspect(k,'confirm')
   assert.ok((await k.locator(confirm).boundingBox()).height>=44)
   assert.ok((await k.innerText('#sheet')).includes(code))
   assert.match(await k.innerText('#sheet'),/288|۲۸۸/)
   assert.doesNotMatch(await k.innerText('#sheet'),/90000000/)
   if(siteTest){
     await k.context().setOffline(true)
     await k.waitForSelector(confirm+':disabled')
     await k.context().setOffline(false)
     await k.waitForSelector(confirm+':enabled')
   }
   assert.equal(calls.includes('confirmCash'),false)
   assert.deepEqual(await queue(),[])
   assert.deepEqual(await api('board',{},null).then(r=>r.json()),[])
   assert.ok(!(await wall.innerText('.pickup')).includes(code))
   await work()
   assert.equal(f.messages.length,0)
   assert.equal(f.intents.size,0)

   await k.tap(confirm)
   await k.waitForSelector('.ticket-top .num')
   await k.waitForSelector(waiting,{state:'hidden'})
   await p.waitForSelector('.tickethead strong')
   assert.equal(await p.innerText('.tickethead strong'),code)
   assert.equal(await p.innerText('.line-grid [aria-current] bdi'),code)
   assert.equal(await k.innerText('.ticket-top .num'),code)
   assert.doesNotMatch(await k.innerText('.ticket .priority'),/Stripe|Vipps/)
   await wall.waitForFunction(code=>document.querySelector('.pickup').innerText.includes(code),code)
   assert.doesNotMatch(await wall.innerText('.pickup'),/Nora|Guacamole/)
   const tickets=await queue()
   assert.equal(tickets.length,1)
   const [ticket]=tickets
   assert.equal(ticket.channel,'cash')
   assert.equal(ticket.amount,288)
   assert.equal(ticket.status,0)
   assert.equal(ticket.items[0].qty,2)
   assert.deepEqual(ticket.items[0].omit,['Løk'])
   assert.equal(ticket.items[0].extras[0].name,'Guacamole')
   await inspect(k,'new')
   await inspect(p,'paid')
   await work()
   assert.equal(f.messages.length,1)
   for(const stage of [0,1,2]){
     if(await k.locator('[data-do="jump:'+stage+'"]').isVisible())await action(k,'jump:'+stage)
     await action(k,'move:'+ticket.num+':'+stage)
     if(stage<2)await k.waitForSelector('[data-do="move:'+ticket.num+':'+(stage+1)+'"]',{state:'attached'})
     if(stage===1){
       await p.waitForSelector('.orderpaper.done')
       await work()
       assert.equal(f.messages.length,2)
       assert.equal(await p.innerText('.tickethead strong'),code)
     }
   }
   await p.waitForSelector('.tickethead:has-text("Hentet")')
   assert.equal((await queue()).length,0)
   assert.equal(calls.filter(a=>a==='confirmCash').length,1)
   assert.equal(calls.filter(a=>a==='checkout').length,1)
   if(siteTest)assert.deepEqual((await site.rpc('desk')).sales,[])

   // Cancel while the cashier has the second slip open. A stale tap must be
   // blocked and the first order must not be mistaken for the current one.
   await p.goto(base+'#menu-taco')
   await action(p,'dish:birria')
   await p.click('#buildmeal .paybtn')
   await p.waitForSelector('#guest')
   await p.selectOption('[data-lang]','fa')
   await order(false)
   assert.equal(await p.evaluate(()=>document.documentElement.dir),'rtl')
   await inspect(p,'rtl')
   await k.waitForSelector(waiting)
   await k.tap(waiting)
   await k.waitForSelector(confirm+':enabled')
   await action(p,'abandon')
   await p.waitForSelector('#guest')
   await k.waitForSelector(confirm+':disabled')
   await k.click('#sheet [data-do=close]')
   await k.waitForSelector(waiting,{state:'hidden'})
   assert.equal(calls.filter(a=>a==='confirmCash').length,1)
   assert.equal(await p.locator('.cartline').count(),1)
   await work()
   assert.equal(f.intents.size,0)
   assert.equal(f.messages.length,2)
   assert.equal((await queue()).length,0)
   assert.deepEqual(errors,[])
   console.log('PASS',model,code,'cash reload, separate iPad confirmation, queue, display, two local SMS, collection, RTL cancellation')
 }catch(e){
   console.error(model,'last actions',calls.slice(-10),'errors',errors)
   throw e
 }finally{
   await browser.close()
   await f.close()
 }
}
