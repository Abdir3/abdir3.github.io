// Private, disposable local databases and separate customer, kitchen and board
// contexts. Block every external request, including all payment/SMS providers.
import assert from 'node:assert/strict'
import {devices} from 'playwright-core'
import {office} from './office-fixture.mjs'

process.env.COCO_DEMO_ORDERS='true'
for(const [engine,port] of [['chromium',47921],['webkit',47922]]){
 await office(engine,port,async({b,p,url,tap,local,op,model,snap})=>{
   const errors=[],sent=[]
   const customer=await b.newContext({...devices[model],locale:'nb-NO',serviceWorkers:'block'})
   const buyer=await customer.newPage()
   const wall=await b.newPage({viewport:{width:1080,height:680},serviceWorkers:'block'})
   for(const tab of [buyer,wall]){
     tab.setDefaultTimeout(9000)
     tab.on('pageerror',e=>errors.push(e.message))
     await tab.route('**/*',async r=>{
       const req=r.request()
       if(!req.url().startsWith(local))return r.abort()
       if(req.url()===local+'api'){
         const {action,p}=req.postDataJSON()
         if(!['catalog','track','demoOrder','board','client'].includes(action))errors.push(action)
         if(action==='demoOrder'){
           sent.push(p)
           // In Chromium the connection drops just before the first POST.
           if(engine==='chromium'&&sent.length===1)return r.abort('failed')
           if(engine==='webkit'&&sent.length===1){
             // The kitchen got the order but our connection died before the reply.
             const response=await r.fetch()
             assert.equal(response.status(),200)
             return r.abort('failed')
           }
         }
       }
       return r.continue()
     })
   }
   const image=async(tab,key)=>{
     await tab.evaluate(()=>document.fonts.ready)
     assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' overflows')
     await tab.screenshot({scale:'css',path:'.coco/office/'+engine+'-demo-'+key+'.png'})
   }
   await p.goto(url);await p.waitForSelector('.shift-nav')
   await p.goto(local+'#kitchen');await p.waitForSelector('.kbar')
   await wall.goto(local+'#display');await wall.waitForSelector('.pickup')
   await buyer.goto(local+'#menu-taco')
   const click=async name=>buyer.click('[data-do="'+name+'"]')
   await click('dish:pollo')
   await buyer.locator('[name=omit]').first().check()
   await buyer.check('[name=extras]')
   await buyer.fill('[name=note]','Litt lime, takk')
   await click('quantity:1')
   await buyer.click('#buildmeal .paybtn')
   const submit=buyer.locator('[data-do=confirmDemo]')
   await submit.waitFor()
   assert.equal(buyer.url(),local+'#checkout')
   assert.match(await buyer.innerText('.cartline'),/Uten løk.*Guacamole.*Litt lime/i)
   assert.match(await submit.innerText(),/288/)
   await click('more:0')
   assert.match(await submit.innerText(),/432/)
   await click('less:0')
   await click('editline:0')
   await buyer.waitForSelector('#buildmeal')
   assert.equal(await buyer.inputValue('[name=note]'),'Litt lime, takk')
   await buyer.fill('[name=note]','Salsa ved siden av')
   await buyer.click('#buildmeal .paybtn')
   await submit.waitFor()
   assert.match(await buyer.innerText('.cartline'),/Salsa ved siden av/)
   await buyer.reload();await submit.waitFor()
   assert.equal(await buyer.locator('dialog[open],#guest,#stripeform').count(),0)
   assert.match(await submit.innerText(),/288/)
   await image(buyer,'review')
   for(const [w,h,lang] of [[320,568,'en'],[375,667,'fa'],[360,740,'nb']]){
     await buyer.setViewportSize({width:w,height:h})
     await buyer.selectOption('[data-lang]',lang)
     await buyer.waitForSelector('html[lang='+lang+'] .reviewfooter')
     await image(buyer,'review-'+lang)
     assert.ok(await submit.evaluate(el=>{const r=el.getBoundingClientRect();return r.y>=0&&r.bottom<=innerHeight+1}))
   }
   await submit.evaluate(b=>{b.click();b.click()})
   await buyer.waitForSelector('[data-do=checkDemo]')
   await buyer.reload()
   if(engine==='chromium'){
     await submit.click()
     assert.deepEqual(sent[0],sent[1])
   }
   await buyer.waitForSelector('.orderpaper .tickethead')
   assert.equal(buyer.url(),local+'#order')
   assert.equal(await buyer.innerText('.tickethead strong'),'D042')
   assert.equal(sent.length,engine==='chromium'?2:1)
   assert.deepEqual(Object.keys(sent[0]).sort(),['cents','items','rev','token','truck'])
   assert.doesNotMatch(await buyer.innerText('.orderpaper'),/Betalt|SMS/i)
   await image(buyer,'confirmed')
   await buyer.reload()
   await buyer.waitForSelector('.tickethead strong')
   await p.waitForSelector('[data-do="move:-42:0"]')
   assert.match(await p.innerText('.ticket'),/D042/)
   assert.match(await p.innerText('.ticket'),/Guacamole|گواکاموله/)
   assert.match(await p.innerText('.ticket'),/Salsa ved siden av/)
   assert.equal((await op('queue',{demo:true})).length,1)
   assert.equal((await op('queue')).length,0)
   await snap('demo-kitchen')
   for(let i=0;i<3;i++){
     if(i)await tap('jump:'+i)
     await tap('move:-42:'+i)
     await buyer.waitForSelector('.orderpaper[data-key^="-42.'+(i+1)+'."]')
     assert.equal(await p.locator('.pickup-badge,.pickup-summary').count(),0)
     assert.equal(await buyer.locator('.sms-tip').count(),0)
     if(i===1){
       await wall.waitForSelector('.pickup section:nth-child(2) bdi')
       assert.match(await wall.innerText('.pickup section:nth-child(2)'),/D042/)
       await image(wall,'readyboard')
       await image(buyer,'ready')
     }
   }
   await wall.waitForSelector('.pickup bdi',{state:'hidden'})
   assert.match(await buyer.innerText('.tickethead'),/Hentet/i)
   assert.equal((await op('queue',{demo:true})).length,0)
   assert.equal((await op('desk',{overview:true})).stats.active,0)
   assert.deepEqual(errors,[])
   console.log('PASS',engine,'review, editing, refresh, D042, kitchen, customer status and collection, provider isolation')
 })
}
