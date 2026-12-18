// Read patterns and navigation races on a disposable local database. No
// external requests, real sessions, phones, charges or merchant data.
import assert from 'node:assert/strict'
import {office} from './office-fixture.mjs'

for(const engine of ['chromium','webkit'])await office(engine,48857,async({p,url,local,tap,model,snap})=>{
 const calls=[]
 const count=action=>calls.filter(v=>v===action).length
 let firstMenu=Promise.withResolvers(),firstStarted=Promise.withResolvers()
 let blockedPage=null,failPage=null
 await p.route(local+'api',async route=>{
   const req=route.request()
   const {action,p:payload}=req.postDataJSON()
   calls.push(action)
   if(action==='catalog'&&count(action)===1){
     firstStarted.resolve()
     await firstMenu.promise
   }
   if(action==='desk'&&blockedPage&&payload.section===blockedPage.page){
     blockedPage.started.resolve()
     await blockedPage.hold.promise
   }
   if(action==='desk'&&payload.section===failPage){
     failPage=null
     return route.fulfill({status:503,json:{message:'offline'}})
   }
   return route.fallback()
 })
 await p.route(/\.mp4(?:$|\?)/,route=>route.abort())
 await p.goto(local+'#home',{waitUntil:'domcontentloaded'})
 await firstStarted.promise
 await p.click('.maincta')
 await p.waitForFunction(()=>document.body.dataset.view==='market')
 firstMenu.resolve()
 await p.waitForSelector('#quickbag',{state:'attached'})
 assert.equal(count('catalog'),1,'The new route shares the pending public read')
 await p.goto(local+'#home')
 await p.waitForSelector('.maincta')
 await p.waitForFunction(()=>online&&!publicRead)
 const baseline=count('catalog')
 // Compress 120 seconds of idle time without changing real browser timers.
 await p.evaluate(async()=>{
   const real=Date.now
   let now=real()
   try{
     Date.now=()=>now
     lastFetch=now
     for(let i=0;i<48;i++){now+=2500;await poll()}
   }finally{Date.now=real;lastFetch=real();catalogUpdatedAt=real()-14000}
 })
 const idle=count('catalog')-baseline
 assert.ok(idle>=1&&idle<=2,'Idle film refreshed '+idle+' times in 120 seconds')
 await p.click('.maincta')
 await p.waitForSelector('#quickbag',{state:'attached'})
 assert.equal(count('catalog'),baseline+idle+1,'Opening an older menu rechecks availability')
 // A booking form may already be open when the current fleet arrives.
 await p.goto(local+'#book')
 await p.waitForSelector('#booking')
 await p.fill('#booking [name=event]','Sommerfest')
 await p.selectOption('#booking [name=truck]','taco')
 await p.evaluate(()=>{
   config=structuredClone(config)
   config.trucks=allTrucks().map(v=>v.id==='taco'?{...v,name:'Taco ved kaia'}:v)
   updateBookingTrucks()
 })
 assert.equal(await p.inputValue('#booking [name=truck]'),'taco')
 assert.equal(await p.innerText('#booking option:checked'),'Taco ved kaia')
 await p.evaluate(()=>{
   config.trucks=config.trucks.filter(v=>v.id!=='taco')
   updateBookingTrucks()
 })
 assert.equal(await p.inputValue('#booking [name=truck]'),'')
 assert.equal(await p.locator('#booking [name=truck]').evaluate(el=>el.checkValidity()),false)
 assert.equal(await p.inputValue('#booking [name=event]'),'Sommerfest')
 await tap('close')
 await p.goto(url)
 await p.waitForSelector('.shift-grid')
 await p.evaluate(()=>refreshShift())
 assert.equal(count('shift'),0,'No duplicate read on a fresh overview')
 const before=count('desk')
 blockedPage={page:'menu',started:Promise.withResolvers(),hold:Promise.withResolvers()}
 await tap('section:menu')
 await blockedPage.started.promise
 await p.waitForSelector('#panel[inert][aria-busy=true]')
 await tap('section:menu')
 await tap('section:finance')
 await p.waitForSelector('#finance-ledger')
 const finished=p.waitForEvent('requestfinished',r=>r.url()===local+'api'&&r.postDataJSON()?.p?.section==='menu')
 blockedPage.hold.resolve()
 await finished
 await p.waitForTimeout(150)
 assert.equal(count('desk')-before,2,'A repeated tap does not duplicate the request')
 assert.equal(await p.evaluate(()=>section),'finance')
 assert.ok(await p.locator('#finance-ledger').isVisible())
 blockedPage=null
 failPage='menu'
 await tap('section:menu')
 await p.waitForFunction(()=>!deskTransition)
 assert.equal(await p.evaluate(()=>section),'finance','Keep the working panel on a failed read')
 assert.ok(await p.locator('#finance-ledger').isVisible())
 assert.equal(await p.locator('#panel[inert]').count(),0)
 await tap('section:menu')
 await p.waitForSelector('.menu-board')
 await tap('addToMenu:gyros')
 await p.waitForSelector('#dishform')
 assert.equal(await p.inputValue('#dishform [name=truck]'),'gyros')
 await tap('close')
 await tap('section:trucks')
 await p.waitForSelector('.fleet-entry')
 assert.equal(await p.locator('.fleet-entry').count(),6)
 assert.equal(await p.locator('.fleet-entry [data-do^="truckRemove:"]').count(),0)
 await tap('truckMenu:crepe')
 await p.waitForSelector('.menu-board')
 assert.equal(await p.inputValue('[name=menuTruck]'),'crepe')
 await tap('section:settings')
 await p.waitForSelector('#settings')
 await p.click('.pause-list summary')
 const boxes=p.locator('.pause-row input')
 assert.equal(await boxes.count(),4,'Only published trucks are offered')
 const existing=await p.locator('.pause-row input:checked').count()
 await boxes.first().check()
 assert.equal(await p.locator('.pause-row input:checked').count(),existing+1)
 await snap('service-settings')
 assert.equal(count('config'),0,'A pause draft does not change service before save')
 await boxes.first().uncheck()
 assert.equal(await p.locator('.pause-row input:checked').count(),existing)
 assert.ok(calls.every(v=>['catalog','membership','desk','shift'].includes(v)),calls.join(', '))
 console.log('PASS',model,'one cold menu,',idle,'idle reads in 120 simulated seconds, fresh opening, no duplicate tabs, recovery, scoped menu and pause preview')
})
