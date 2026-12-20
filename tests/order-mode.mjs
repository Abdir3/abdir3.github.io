// A busy local board. No hosted calls, staff sessions, orders or messages.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {office} from './office-fixture.mjs'

const sizes=[[320,568],[360,640],[393,740],[430,932],[568,320],[640,360],
 [740,360],[760,1024],[768,1024],[820,1180],[879,940],[880,610],
 [912,1368],[1024,768],[1180,820],[1366,768],[1920,1080]]
const check=async(p,label)=>{
 const issues=await p.evaluate(()=>{
   const selectors=['html','body','#app','.shift-title','.shift-nav','.kbar','.ktools','.kjump',
     '.lanes','.lane','.lane-pages','.stack','.ticket','.ticket-top','.ticket-copy','.ticket-actions','.ticketlines','.priority',
     '.nextstage','.cashWaiting','.cash-list','.cash-number','.cash-pages','.cash-directory','.cash-filter','#order-undo','dialog[open]','.lane-range','.range-choice']
   const failures=[]
   for(const el of document.querySelectorAll(selectors.join(','))){
     const {x,width}=el.getBoundingClientRect()
     if(width>0&&(el.scrollWidth>el.clientWidth+1||x< -1||x+width>innerWidth+1)){
       failures.push([el.className||el.tagName,el.clientWidth,el.scrollWidth,x])
     }
   }
   for(const el of document.querySelectorAll('.cash-number>bdi,.ticket-top .num,.kjump b')){
     const style=getComputedStyle(el)
     const h=el.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)
     if(h>1.4*parseFloat(style.fontSize)||el.scrollWidth>el.clientWidth+1)failures.push(['wrapped ID',el.textContent])
   }
   // A changing digit must never add a line and move another ticket.
   for(const timer of document.querySelectorAll('.ticket-clock .timer')){
     if(!timer.offsetWidth)continue
     const clock=timer.closest('.ticket-clock'),ticket=timer.closest('.ticket')
     const original=timer.textContent
     let h
     for(const elapsed of ['09:59','194:08','888:58','1439:59']){
       timer.textContent=elapsed
       h??=ticket.clientHeight
       if(timer.clientHeight>1.45*parseFloat(getComputedStyle(timer).fontSize)||
          clock.scrollWidth>clock.clientWidth+1||ticket.clientHeight!==h)
         failures.push(['unstable clock',elapsed,clock.clientWidth,clock.scrollWidth])
     }
     timer.textContent=original
   }
   return failures.slice(0,4)
 })
 assert.deepEqual(issues,[],label+' overflow '+JSON.stringify(issues))
}
for(const engine of ['chromium','webkit'])await office(engine,48654,async({p,url,tap,local,snap})=>{
 const tickets=Array.from({length:9},(_,i)=>({
   truck:i%2?'taco':'crepe',truckName:i%2?'COCO Taco':'COCO Crêpe',num:30000+i,pickup:30000+i,
   status:i%3,created:new Date(Date.now()-(1800-i*15)*1000).toISOString(),siteTest:true,
   channel:'vipps',vippsSimulated:true,name:i?'Nora':'S'.repeat(40),
   items:[{qty:2,title:'Pollo Asado',omit:['Løk'],extras:[{name:'Guacamole'}],note:i?'':'L'.repeat(85)}],
   amount:288,ready:i%3===2?new Date().toISOString():null,smsIssue:i===2
 }))
 const waiting=Array.from({length:17},(_,i)=>({...tickets[i%9],id:randomUUID(),channel:'cash',
   pickup:31000+i,amount:1254,expiresAt:new Date(Date.now()+600000).toISOString()}))
 let rush=true
 await p.route(local+'api',async r=>{
   const {action,p:payload}=r.request().postDataJSON()
   if(action!=='queue')return r.fallback()
   if(payload.findPickup)return r.fulfill({json:{matches:payload.findPickup===30000?[
     {truck:'crepe',num:30000,page:0,stage:0},{truck:'taco',num:42000,page:1,stage:1}
   ]:[]}})
   if(!rush)return r.fulfill({json:{tickets,cashWaiting:[],pickupMessages:[]}})
   return r.fulfill({json:{tickets,cashWaiting:waiting,pickupMessages:[],
     lanes:[0,1,2].map(()=>({count:40000,page:0,size:48,newest:30008}))}})
 })
 await p.goto(url)
 await p.waitForSelector('.shift-grid')
 await p.selectOption('[data-lang]','nb')
 await p.waitForSelector('html[lang=nb] .shift-mode')
 await p.setViewportSize({width:360,height:680})
 await snap('orders-shortcut')
 await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
 await p.waitForTimeout(90)
 assert.ok(await p.locator('.shift-mode').evaluate(el=>el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().bottom<=innerHeight))
 await check(p,engine+' management')
 await tap('ordersNow')
 await p.waitForSelector('.cashWaiting .cash-number')
 assert.ok(p.url().endsWith('#kitchen'))
 assert.equal(await p.locator('dialog[open]').count(),0)
 assert.equal(await p.getAttribute('.lanes','data-mode'),'both')
 for(const lang of ['nb','en','fa']){
   await p.evaluate(lang=>replaceLang(lang),lang)
   await p.waitForSelector('.lanes[data-language="'+lang+'"] .ticket')
   for(const [width,height] of sizes){
     await p.setViewportSize({width,height})
     await p.evaluate(()=>document.fonts.ready)
     const label=engine+' '+lang+' '+width+'x'+height
     await check(p,label)
     const perStage=width>=1520?3:width>=980?2:1
     assert.equal(await p.locator('.ticket:visible').count(),3*perStage,label)
     assert.equal(await p.locator('.lane-turn:visible').count(),0,label)
     assert.ok(await p.evaluate(n=>[...document.querySelectorAll('.lane')].every(lane=>{
       const all=[...lane.querySelectorAll('.ticket')]
       return all.every((el,i)=>!!el.offsetWidth===(i<n))
     }),perStage),label+' show the oldest work in each stage')
     assert.equal(await p.locator('.kjump button:visible').count(),4,label)
     assert.equal(await p.locator('.kjump button[aria-pressed=true] b').innerText(),'120000',label)
     assert.ok(await p.locator('.lanes').evaluate(el=>el.clientHeight>=100),label+' no ticket space')
     assert.ok(await p.locator('.ticket').first().evaluate(el=>{
       const stub=el.querySelector('.ticket-top').getBoundingClientRect()
       const food=el.querySelector('.ticketlines').getBoundingClientRect()
       return document.dir==='rtl'?stub.left>=food.right:stub.right<=food.left
     }),label+' horizontal ticket')
     if((lang==='nb'&&[360,768,880,1024].includes(width))||(lang==='fa'&&[320,740,820].includes(width))){
       await snap('board-'+lang+'-'+width)
     }
   }
 }
 await p.setViewportSize({width:320,height:568})
 for(const stage of [1,2,0]){
   await tap('jump:'+stage)
   assert.equal(await p.locator('.lane.selected[data-stage="'+stage+'"] .ticket:visible').count(),3)
   assert.equal(await p.locator('.ticket:visible').count(),3)
   await check(p,engine+' RTL '+stage)
 }
 await tap('laneRanges:0')
 assert.equal(await p.locator('.range-choice').count(),29)
 await check(p,engine+' RTL queue groups')
 await p.locator('.range-choice').last().click()
 assert.equal(await p.locator('.range-choice').count(),22)
 await check(p,engine+' RTL queue pages')
 await tap('close')
 await tap('jump:-1')
 assert.equal(await p.locator('.ticket:visible').count(),3)
 assert.equal(await p.locator('.callout:visible').count(),1)
 await tap('moreKitchen')
 // A rotation with the menu open must not strand search behind the dialog.
 const menuSearch=p.locator('#sheet[open] [data-do=findTicket]')
 await menuSearch.waitFor()
 await p.setViewportSize({width:740,height:360})
 await p.waitForFunction(()=>innerWidth===740)
 assert.ok(await menuSearch.isVisible(),'Find order disappeared from the open menu after rotation')
 await menuSearch.click()
 await p.fill('#find-code','۳۰۰۰۰')
 await p.setViewportSize({width:320,height:568})
 await p.waitForFunction(()=>innerWidth===320)
 assert.equal(await p.inputValue('#find-code'),'۳۰۰۰۰')
 await p.click('#find-ticket button[type=submit]')
 await p.waitForSelector('.find-results button')
 assert.equal(await p.locator('.find-results button').count(),2)
 assert.equal(await p.locator('.ticket.located').count(),0)
 await check(p,engine+' identical pickup numbers on different trucks')
 await snap('find-pickup-fa')
 await p.locator('.find-results button').first().click()
 await p.waitForSelector('.ticket.located[data-ticket="30000-0"]')
 await tap('jump:-1')
 await p.setViewportSize({width:390,height:760})
 await tap('findTicket')
 await p.fill('#find-code','31016')
 await p.press('#find-code','Enter')
 await p.waitForSelector('.cash-check')
 assert.match(await p.innerText('.cash-check h3'),/31016/)
 assert.equal(await p.locator('.cash-heading b').innerText(),'17','Finding an unpaid number must not collect payment')
 await tap('close')
 await p.setViewportSize({width:320,height:568})
 await p.locator('.lane0 .moreopt:visible').first().click()
 await p.waitForSelector('dialog[open] .ticketlines')
 assert.ok((await p.locator('dialog[open]').innerText()).includes('S'.repeat(40)))
 await tap('close')
 await tap('allCash')
 await p.waitForSelector('.cash-directory')
 assert.equal(await p.locator('.cash-directory .cash-number').count(),waiting.length)
 await check(p,engine+' all unpaid')
 await p.locator('.cash-directory .cash-number').last().click()
 await p.waitForSelector('.cash-check')
 assert.match(await p.innerText('.cash-check h3'),/31016/)
 await check(p,engine+' cash check')
 await tap('close')
 // A large line of unpaid slips must never hide a paid ticket or leave
 // hundreds of numbers mounted, including inside the all-cash directory.
 const newCash=i=>({...waiting[0],id:randomUUID(),pickup:31000+i})
 const regular=waiting.slice()
 while(waiting.length<520)waiting.push(newCash(waiting.length))
 await p.evaluate(()=>syncQueue())
 await p.waitForFunction(()=>document.querySelector('.cash-heading b')?.textContent==='520')
 assert.equal(await p.locator('.cash-list .cash-number').count(),24)
 await tap('allCash')
 const before=p.locator('.cash-pages button').first(),after=p.locator('.cash-pages button').last()
 const matches=p.locator('.cash-directory .cash-number')
 assert.equal(await matches.count(),24)
 assert.ok(await before.isDisabled())
 for(const [width,height] of [[320,568],[568,320],[768,1024]]){
   await p.setViewportSize({width,height})
   await check(p,engine+' cash pages '+width)
   assert.ok(await matches.first().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
 }
 await snap('unpaid-index-fa')
 await after.click()
 assert.match(await matches.first().innerText(),/31024/)
 await before.click()
 await p.fill('#cash-code','D۳۱۵۱۹')
 assert.equal(await matches.count(),1)
 assert.match(await matches.first().innerText(),/31519/)
 await p.press('#cash-code','Enter')
 assert.equal(await p.locator('.cash-check').count(),0,'Typing does not confirm payment')
 await p.fill('#cash-code','99999')
 assert.equal(await matches.count(),0)
 assert.ok(await p.locator('.cash-directory [role=status]').innerText())
 await p.fill('#cash-code','#31000')
 const old=await matches.first().boundingBox()
 const lost=waiting.shift()
 waiting.push(newCash(520))
 await p.evaluate(()=>syncQueue())
 await p.waitForSelector('.cash-directory .cash-number:disabled')
 assert.deepEqual(await matches.first().boundingBox(),old,'A withdrawn slip stays in place')
 await p.fill('#cash-code','31520')
 assert.equal(await matches.count(),1,'A fresh search sees incoming cash')
 await matches.first().click()
 assert.match(await p.innerText('.cash-check h3'),/31520/)
 await tap('close')
 waiting.splice(0,waiting.length,lost,...regular.slice(1))
 await p.evaluate(()=>syncQueue())
 await p.waitForFunction(()=>document.querySelector('.cash-heading b')?.textContent==='17')
 await p.setViewportSize({width:320,height:568})
 await tap('mode')
 await tap('focus:taco')
 await p.waitForSelector('.lanes[data-mode=taco]')
 await tap('moreKitchen')
 await tap('quit')
 await p.waitForSelector('.shift-mode')
 await tap('ordersNow')
 await p.waitForSelector('.lanes[data-mode=taco]')
 assert.equal(await p.locator('.ticket-truck').count(),0)
 // A new order must not stretch or move the button under an operator's hand.
 rush=false
 tickets.splice(0,tickets.length,{...tickets[3],name:'Nora',num:42,pickup:42})
 await p.setViewportSize({width:1024,height:768})
 await p.evaluate(()=>syncQueue())
 const first=p.locator('[data-do="move:42:0"]')
 await first.waitFor()
 const rect=await first.boundingBox()
 const point=[rect.x+rect.width/2,rect.y+rect.height/2]
 await p.mouse.move(...point)
 await p.mouse.down()
 tickets.push({...tickets[0],num:43,pickup:43,created:new Date().toISOString()})
 await p.evaluate(()=>syncQueue())
 assert.equal(await p.locator('.ticket').count(),1)
 await p.mouse.move(0,0)
 await p.mouse.up()
 await p.waitForSelector('[data-do="move:43:0"]')
 assert.deepEqual(await first.boundingBox(),rect)
 const cards=await p.locator('.ticket').evaluateAll(els=>els.map(t=>t.getBoundingClientRect().top))
 assert.equal(cards[0],cards[1],engine+' side-by-side orders on a tablet')
 await tap('jump:2')
 assert.equal(await p.locator('.vacant:visible').count(),1)
 await tap('jump:-1')
 tickets.length=0
 await p.evaluate(()=>syncQueue())
 assert.equal(await p.locator('.vacant:visible').count(),1)
 assert.equal(await p.locator('.kjump [data-count="-1"]').innerText(),'0')
 console.log('PASS',engine,'one-tap Order Mode, saved truck, 17 screen sizes × 3 languages, 40k totals, all unpaid numbers and confirmation')
})
