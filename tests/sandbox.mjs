// All requests are intercepted. Every provider operation stays in memory.
import {privateFixture} from './sandbox-fixture.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,devices,webkit} from 'playwright-core'
const base='https://abdir3.github.io/street-duo/',page=base+'sandbox.html'
const out='.coco/office'
await mkdir(out,{recursive:true})
for(const [engine,name] of [[chromium,'Pixel 7'],[webkit,'iPhone 13']]){
 const {f,instance,make,raw,signed,delivered,contact}=await privateFixture()
 const off=await make({...raw,COCO_TEST_WINDOW_UNTIL:''})
 let api=await make({...raw,COCO_TEST_STRIPE_WEBHOOK_SECRET:'',COCO_TEST_TWILIO_KEY:''})
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
 try{
   const ctx=await b.newContext({...devices[name],serviceWorkers:'block',locale:'nb-NO'})
   const errors=[]
   const shot=async(tab,key)=>{
     await tab.evaluate(()=>document.fonts.ready)
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' overflow')
     await tab.screenshot({path:out+'/'+engine.name()+'-sandbox-'+key+'.png',scale:'css'})
   }
   ctx.on('page',tab=>{tab.on('pageerror',e=>errors.push(e.message));tab.setDefaultTimeout(8500)})
   const handle=async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.hostname==='js.stripe.com')return r.fulfill({contentType:'application/javascript',body:`window.Stripe=key=>{
       if(!key.startsWith('pk_test_'))throw Error('Expected test mode')
       return {elements:()=>({create:()=>({mount(){},on(e,f){if(e==='ready')f()},destroy(){}})}),
        async confirmPayment(options){await fetch('/fixture',{method:'POST',body:options.confirmParams.return_url});return {}}}
     }`})
     if(url.pathname==='/functions/v1/coco-sandbox'){
       const res=await api.respond(new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()}))
       return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})
     }
     if(url.pathname==='/fixture'){
       assert.equal(req.postData(),page+'?payment=return#checkout')
       f.latest().status='requires_capture'
       assert.equal((await signed('amount_capturable_updated')).status,200)
       return r.fulfill({json:{}})
     }
     if(!url.href.startsWith(base)||req.method()!=='GET'){
       errors.push(req.method()+' '+url.pathname)
       return r.abort()
     }
     const file=url.pathname.slice(new URL(base).pathname.length)
     if(!/^(?:assets\/)?[\w.-]+$/.test(file))return r.abort()
     return r.fulfill({path:'street-duo/'+file})
   }
   await ctx.route('**/*',handle)
   const buyer=await ctx.newPage(),k=await ctx.newPage()
   await buyer.goto(page)
   await buyer.waitForSelector('#trial-stage p')
   assert.equal(await buyer.locator('.trial .paybtn').count(),0)
   await buyer.evaluate(()=>{
     localStorage.setItem('coco.session',JSON.stringify({access_token:'boss',expires_at:Date.now()/1000+900}))
     localStorage.setItem('coco.cart','["PUBLIC"]')
     localStorage.setItem('coco.pending','{"token":"unrelated"}')
   })
   await buyer.reload()
   await buyer.waitForSelector('.trial-state')
   assert.equal(await buyer.locator('.trial .paybtn').count(),0)
   await buyer.click('#test-setup summary')
   assert.equal(await buyer.locator('#test-setup li').count(),2)
   assert.ok((await buyer.innerText('#test-setup')).includes('COCO_TEST_STRIPE_WEBHOOK_SECRET'))
   assert.match(await buyer.innerText('.trial-url'),/coco-sandbox\/stripe$/)
   await shot(buyer,'setup')
   api=off
   await buyer.reload()
   await buyer.click('#trial-check')
   await buyer.waitForSelector('#trial-result .trial-row')
   assert.equal(await buyer.locator('#trial-result .ok').count(),3)
   assert.equal(f.intents.size,0)
   assert.equal(f.messages.length,0)
   await shot(buyer,'closed')
   api=instance
   await k.goto(page+'#kitchen')
   await k.waitForSelector('.kbar')
   assert.equal(await k.locator('[data-do=walkup]').count(),0)
   await buyer.reload()
   await buyer.waitForSelector('.trial a[href="#menu-taco"]')
   await buyer.click('.trial a[href="#menu-taco"]')
   await buyer.click('[data-do="dish:pollo"]')
   await buyer.locator('[name=omit]').first().check()
   await buyer.check('[name=extras]')
   await buyer.click('[data-do="quantity:1"]')
   await buyer.click('#buildmeal .paybtn')
   await buyer.waitForSelector('#guest')
   assert.equal(buyer.url(),page+'#checkout')
   assert.match(await buyer.innerText('.sumline'),/288/)
   await buyer.fill('#guest input[name=name]','QA')
   await buyer.fill('#guest input[name=phone]',contact)
   await buyer.check('#guest [name=sms]')
   await buyer.click('#guest .paybtn')
   await buyer.click('#stripeform .paybtn:enabled')
   await buyer.waitForSelector('#awaiting-payment')
   assert.equal(f.messages.length,0)
   assert.equal((await signed('succeeded')).status,200)
   await instance.work()
   await buyer.waitForSelector('.tickethead')
   assert.equal(f.messages.length,1)
   await delivered(0)
   const anonymous=await b.newContext({...devices[name],serviceWorkers:'block',locale:'nb-NO'})
   await anonymous.route('**/*',handle)
   const phone=await anonymous.newPage()
   phone.setDefaultTimeout(8500)
   phone.on('pageerror',e=>errors.push(e.message))
   await phone.goto(f.messages[0].Body.split(' ').at(-1))
   await phone.waitForSelector('.tickethead')
   assert.match(await phone.innerText('.tickethead'),/001/)
   assert.equal(await phone.evaluate(()=>localStorage.getItem('coco.session')),null)
   await anonymous.close()
   const ticket=k.locator('.ticket').first()
   await ticket.waitFor()
   assert.match(await ticket.innerText(),/Pollo Asado/)
   for(let i=0;i<3;i++){
     if(i)await k.click('[data-do="jump:'+i+'"]')
     await k.click('[data-do="move:1:'+i+'"]')
     await buyer.waitForSelector('.orderpaper[data-key^="1.'+(i+1)+'."]')
     if(i===1){
       await instance.work()
       assert.equal(f.messages.length,2)
       await delivered(1)
     }
   }
   await buyer.goto(page+'#home')
   await buyer.waitForSelector('.trial-state')
   assert.equal((await buyer.innerText('.trial-state')).split('Levert').length,3)
   await shot(buyer,'complete')
   await buyer.click('#check-sms')
   await buyer.waitForSelector('#delivery-details .trial-row')
   assert.equal(await buyer.locator('#delivery-details .ok').count(),8)
   assert.equal(f.messages.length,2)
   assert.ok(!(await buyer.innerText('#delivery-details')).includes(contact))
   await shot(buyer,'messages')
   assert.deepEqual(await buyer.evaluate(()=>[localStorage.getItem('coco.cart'),localStorage.getItem('coco.pending')]),['["PUBLIC"]','{"token":"unrelated"}'])
   assert.deepEqual(errors,[])
   console.log('PASS',name,'owner gate, test-only Stripe UI, signed success, two restricted mock SMS jobs and isolated browser storage')
 }finally{await b.close();await f.close()}
}
