// Isolated UI contract. No traffic leaves the browser. The fake button below
// exists only inside the intercepted Stripe script, never in the storefront.
import {chromium,webkit,devices} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {googleFixture} from './google-pay-fixture.mjs'
const base='https://abdir3.github.io/street-duo/'
const tap=(page,cmd)=>page.locator('[data-do="'+cmd+'"]:visible').first().click()
const stripeFixture=`window.Stripe=(pk,locale)=>{
 const g=window.mockWallet={pk,locale,events:{},submits:0,tokens:0,failed:0,closed:0,rejected:0,opened:0}
 const e=g.events
 const ui={
   async submit(){g.submits++;return window.issue==='submit'?{error:true}:{}},
   create(type,options){
     g.type=type;g.options=options
     return {
       on:(name,fn)=>e[name]=fn,
       mount(el){
         const b=document.createElement('button')
         b.type='button';b.id='mock-wallet';b.textContent='Wallet fixture'
         b.style='background:#000;color:white;border:0;border-radius:14px;width:100%;height:54px'
         b.onclick=()=>e.click({expressPaymentType:'google_pay',resolve(){g.opened++},reject(){g.rejected++}})
         el.append(b)
         if(window.issue==='loaderror')e.loaderror()
         else if(window.issue==='legacy')e.ready({availablePaymentMethods:{googlePay:true}})
         else if(window.issue!=='hang'){
           const publish=available=>e.availablepaymentmethodschange({paymentMethods:available?{googlePay:{available:true}}:undefined})
           publish(!['late','unsupported'].includes(window.issue))
           e.ready({elementType:'expressCheckout'})
           if(window.issue==='late')setTimeout(()=>publish(true),180)
         }
       },
       destroy(){g.closed++}
     }
   }
 }
 g.confirm=()=>e.confirm({expressPaymentType:'google_pay',paymentFailed(){g.failed++}})
 return {
   elements(params){g.params=params;return ui},
   async createConfirmationToken({elements}){
     if(elements!==ui)throw Error('unexpected Elements instance')
     g.tokens++
     if(window.issue==='token')return {error:true}
     if(window.issue==='live')return {confirmationToken:{id:'ctoken_wrongfixture',livemode:true}}
     return {confirmationToken:{id:'ctoken_'+crypto.randomUUID().replaceAll('-',''),livemode:false,billing_details:{name:'private_wallet_fixture'}}}
   }
 }
}`
await mkdir('.coco/office',{recursive:true})
for(const engine of [chromium,webkit]){
 const name=engine.name(),small=engine===webkit
 const b=await engine.launch({headless:true,...(small?{}:{channel:'chrome'})})
 const s=await googleFixture('missing')
 const errors=[],calls=[]
 let dropped=false
 async function create(staff=false,language='nb'){
   const ctx=await b.newContext({...devices[small?'iPhone 13':'Pixel 7'],locale:'nb-NO',serviceWorkers:'block',
     viewport:small?{width:320,height:568}:{width:360,height:740}})
   ctx.setDefaultTimeout(13000)
   await ctx.addInitScript(({staff,language})=>{
     if(location.origin!=='https://abdir3.github.io')return
     localStorage.setItem('coco.lang',JSON.stringify(language))
     if(staff){
       localStorage.setItem('coco.staffLang',JSON.stringify(language))
       localStorage.setItem('coco.session',JSON.stringify({access_token:'boss',expires_at:Date.now()/1000+3600}))
     }
   },{staff,language})
   ctx.on('page',p=>p.on('pageerror',error=>errors.push(error.message)))
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url())
     if(url.href==='https://js.stripe.com/v3/'){
       if(req.headers().authorization)errors.push('Token on SDK request')
       return route.fulfill({body:stripeFixture,contentType:'application/javascript'})
     }
     if(url.href==='https://abdir3.github.io/api'){
       const {action,p}=req.postDataJSON()
       if(action==='googlePayTest'){
         if(Object.keys(p).sort().join()!=='cents,confirmation,currency,siteTest,token')errors.push('wallet data leakage')
         if(p.cents!==28800||p.currency!=='nok'||!p.siteTest)errors.push('wallet total changed')
       }
       if(req.postData().includes('private_wallet_fixture'))errors.push('billing leak')
       calls.push(action)
       const r=await s.api(action,p,req.headers().authorization==='Bearer boss'?'boss':null)
       if(dropped&&action==='googlePayTest'){dropped=false;return route.abort()}
       return route.fulfill({status:r.status,json:await r.json()})
     }
     if(url.href.startsWith(base)){
       const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
       if(file==='site.js')return route.fulfill({contentType:'application/javascript',body:'window.COCO_SITE={publicUrl:"'+base+'",api:"/api"}'})
       if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return route.fulfill({path:'street-duo/'+file})
     }
     errors.push('Unrecognized request to '+url.hostname)
     return route.abort()
   })
   return ctx.newPage()
 }
 const snap=async(p,screen)=>{
   await p.evaluate(()=>document.fonts.ready)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+screen)
   if(screen!=='owner')assert.ok(await p.evaluate(()=>{
     const button=document.querySelector('#test-pay')
     const label=button.querySelector('span')
     return getComputedStyle(label).color===getComputedStyle(button).color&&
       getComputedStyle(label).color!==getComputedStyle(button).backgroundColor&&
       label.offsetWidth>50&&button.scrollWidth<=button.offsetWidth+1
   }),'card label contrast and fit')
   await p.screenshot({path:'.coco/office/'+name+'-gpay-'+screen+'.png',scale:'css',animations:'disabled'})
 }
 const start=async(language='nb',issue='')=>{
   const p=await create(false,language)
   await p.goto(base+'#menu-taco')
   await tap(p,'dish:pollo')
   await p.check('#buildmeal [name=omit][value="0"]')
   await p.check('#buildmeal [name=extras][value="0"]')
   await tap(p,'quantity:1')
   await p.click('#buildmeal .paybtn')
   await p.waitForSelector('#guest')
   assert.equal(await p.locator('.express-slot').count(),0)
   await p.fill('#guest [name=name]','Test')
   await p.fill('#guest [name=phone]',s.contact.slice(3))
   await p.evaluate(v=>window.issue=v,issue)
   await p.click('#guest .web-only')
   await p.check('#guest input[value=stripe]');await p.click('#confirm-method')
   await p.waitForSelector('#test-pay:enabled')
   return p
 }
 const available=async p=>p.waitForSelector('.express-slot:not([inert]) #mock-wallet')
 const approve=async p=>{
   await p.click('#mock-wallet')
   await p.evaluate(()=>window.mockWallet.confirm())
 }
 try{
   const admin=await create(true,small?'fa':'en')
   await admin.goto(base+'#manage')
   await tap(admin,'moreTools')
   await tap(admin,'salesCheck')
   await admin.click('[data-step=google-pay]')
   await admin.waitForSelector('[data-do^=googlePayRegister]')
   assert.equal(s.control.creates,0)
   await snap(admin,'owner')
   await admin.click('[data-do^=googlePayRegister]')
   await admin.waitForSelector('.is-ready[data-step=google-pay]')
   assert.equal(s.control.creates,1)
   await admin.click('.is-ready[data-step=google-pay]')
   await admin.waitForSelector('#wallet-device[data-state=available]')
   assert.ok(await admin.locator('#wallet-sample').evaluate(el=>el.inert))
   assert.equal(await admin.evaluate(()=>typeof mockWallet.events.confirm),'undefined')
   assert.equal(await admin.evaluate(()=>mockWallet.submits),0)
   assert.equal(s.f.intents.size,0)
   assert.equal(s.f.messages.length,0)
   assert.ok(!calls.includes('checkout')&&calls.includes('quote'))
   await tap(admin,'close')
   await admin.waitForFunction(()=>mockWallet.closed===1)
   if(!small){
     await admin.setViewportSize({width:1360,height:840})
     await tap(admin,'section:settings')
     await tap(admin,'salesCheck')
     await admin.waitForSelector('.is-ready[data-step=google-pay]')
   }
   await admin.context().close()
   console.log('PASS',name,'owner setup, domain and device check, zero orders')
   const p=await start()
   await available(p)
   const cfg=await p.evaluate(()=>({opts:mockWallet.options,params:mockWallet.params,type:mockWallet.type,key:mockWallet.pk.startsWith('pk_test_')}))
   assert.equal(cfg.type,'expressCheckout')
   assert.ok(cfg.key)
   assert.equal(cfg.params.captureMethod,'manual')
   assert.equal(cfg.params.amount,28800)
   assert.equal(cfg.params.currency,'nok')
   assert.deepEqual(cfg.params.paymentMethodTypes,['card'])
   assert.equal(cfg.opts.paymentMethods.googlePay,'always')
   assert.ok(Object.entries(cfg.opts.paymentMethods).every(([k,v])=>k==='googlePay'||v==='never'))
   assert.equal(await p.locator('#card, #stripeform').count(),0)
   await snap(p,'nb')
   await p.click('#mock-wallet')
   assert.ok(await p.locator('#test-pay').evaluate(b=>b.inert))
   await p.evaluate(()=>mockWallet.events.cancel())
   assert.ok(!await p.locator('#test-pay').evaluate(b=>b.inert))
   assert.equal(s.control.confirmations.length,0)
   await p.reload()
   await available(p)
   assert.equal(s.f.intents.size,1)
   for(const problem of ['submit','token','live']){
     await p.evaluate(v=>window.issue=v,problem)
     await approve(p)
     await p.waitForSelector('.payment-choices .err:not(:empty)')
     assert.equal(s.control.confirmations.length,0)
   }
   await p.evaluate(()=>window.issue='')
   await p.context().setOffline(true)
   await p.click('#mock-wallet')
   assert.ok(await p.evaluate(()=>mockWallet.rejected>0))
   await p.context().setOffline(false)
   await p.click('#mock-wallet')
   dropped=true
   await p.evaluate(()=>Promise.all([mockWallet.confirm(),mockWallet.confirm()]))
   await p.waitForSelector('#awaiting-payment')
   assert.equal(s.control.confirmations.length,1)
   assert.equal(calls.filter(a=>a==='googlePayTest').length,1)
   assert.equal(s.f.latest().status,'succeeded')
   assert.deepEqual(await s.rpc('queue',{},'boss'),[])
   await p.reload()
   await p.waitForSelector('#awaiting-payment')
   assert.equal((await s.signed('succeeded')).status,200)
   await p.waitForSelector('.tickethead strong')
   assert.equal(await p.innerText('.tickethead strong'),'D001')
   assert.ok(!await p.evaluate(()=>/ctoken_|private_wallet_fixture|pk_test_/.test(JSON.stringify(localStorage))))
   const [ticket]=await s.rpc('queue',{},'boss')
   assert.equal(ticket.items[0].qty,2)
   assert.equal(ticket.items[0].omit[0],'Løk')
   assert.equal(ticket.items[0].extras[0].name,'Guacamole')
   for(let from=0;from<2;from++)await s.rpc('move',{num:ticket.num,from,status:from+1},'boss')
   await p.waitForSelector('.orderpaper.done')
   await s.rpc('move',{num:ticket.num,from:2,status:3},'boss')
   await p.waitForSelector('.tickethead:has-text("Hentet")')
   await p.context().close()
   console.log('PASS',name,'wallet cancellation, offline tap, duplicate approval, lost response, signed payment, D001 to collection')
   const decline=await start('en','late')
   await available(decline)
   s.control.failure='declined'
   await approve(decline)
   await decline.waitForSelector('.payment-choices .err:not(:empty)')
   await snap(decline,'declined')
   await decline.click('#test-pay')
   await decline.waitForSelector('#awaiting-payment')
   assert.equal(s.f.intents.size,2)
   assert.equal(s.confirmations.size,1)
   await decline.context().close()
   s.control.failure=null
   const fa=await start('fa','legacy')
   await available(fa)
   assert.equal(await fa.evaluate(()=>document.dir),'rtl')
   await snap(fa,'fa')
   await tap(fa,'abandon')
   await fa.waitForSelector('#guest')
   assert.equal(s.f.latest().status,'canceled')
   await fa.evaluate(()=>mockWallet.confirm())
   assert.equal(calls.filter(a=>a==='googlePayTest').length,2)
   await fa.context().close()
   for(const mode of ['unsupported','loaderror','hang']){
     const fallback=await start('en',mode)
     if(mode!=='hang')await fallback.waitForSelector('.express-slot',{state:'detached'})
     assert.ok(await fallback.locator('#test-pay').isEnabled())
     await tap(fallback,'abandon')
     await fallback.waitForSelector('#guest')
     await fallback.context().close()
   }
   assert.equal(s.f.messages.length,0)
   assert.deepEqual(errors,[])
   console.log('PASS',name,'no wallet, stalled SDK, decline to test card, RTL and stale callbacks, no external traffic')
 }finally{await b.close();await s.f.close()}
}
