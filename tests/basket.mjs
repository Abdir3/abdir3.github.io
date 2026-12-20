// Headless customer journeys. Application files are local, HTTP terminates at
// a disposable in-memory database, payment and message transports are fakes.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import {providers} from './provider-fixture.mjs'
const base='https://coco.invalid/street-duo/',origin=new URL(base).origin
const stripe=`window.Stripe=()=>({elements:()=>({create:()=>({mount(){},on(e,fn){if(e==='ready')fn()},destroy(){}})}),
 confirmPayment:async()=>await(await fetch('/fixture-pay',{method:'POST'})).json()})`
const hold=()=>{
 let resolve
 const wait=new Promise((done,fail)=>{
   const timer=setTimeout(()=>fail(Error('Timed out waiting for delayed quote')),12000)
   resolve=()=>{clearTimeout(timer);done()}
 })
 return {wait,resolve}
}
const act=(p,command)=>p.locator('[data-do="'+command+'"]:visible').first().click()
const cartOf=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('coco.cart')||'[]'))
const review=p=>p.waitForSelector('.reviewpage .cartline')
async function device(engine,run,demo=false){
 const browser=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
 const backend=await providers({env:{PUBLIC_SITE_URL:base,...(demo?{DEMO_ORDERS_ENABLED:'true',BROWSE_DRAFT_MENU:'true',PAYMENTS_ENABLED:'false',SMS_ENABLED:'false'}:{})}})
 const mock={actions:[],errors:[],issued:0}
 const guest=async()=>{
   const ctx=await browser.newContext({...devices[engine===chromium?'Pixel 7':'iPhone 13'],locale:'nb-NO',serviceWorkers:'block'})
   ctx.setDefaultTimeout(8000)
   ctx.on('page',tab=>tab.on('pageerror',e=>mock.errors.push(e.message)))
   await ctx.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.href==='https://js.stripe.com/v3/')return r.fulfill({contentType:'application/javascript',body:stripe})
     if(url.origin!==origin)return r.abort()
     if(url.pathname==='/fixture-pay'){
       mock.issued++
       backend.latest().status='requires_capture'
       assert.equal((await backend.event('amount_capturable_updated')).status,200)
       return r.fulfill({json:{}})
     }
     if(url.pathname==='/api'){
       const {action,p}=req.postDataJSON()
       mock.actions.push(action)
       if(mock.before&&await mock.before({action,p,r}))return
       const result=await backend.call(action,p,false)
       const json=await result.json()
       if(mock.after&&await mock.after({action,p,r,json}))return
       return r.fulfill({json,status:result.status})
     }
     if(!url.href.startsWith(base))return r.abort()
     const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
     if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:`window.COCO_SITE={publicUrl:'${base}',api:'/api'}`})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return r.fulfill({path:'street-duo/'+file})
     return r.abort()
   })
   return ctx.newPage()
 }
 try{
   await mkdir('.coco/office',{recursive:true})
   const p=await guest()
   const shot=async tag=>{
     await p.evaluate(()=>document.fonts.ready)
     await p.screenshot({scale:'css',animations:'disabled',path:'.coco/office/'+engine.name()+'-basket-'+tag+'.png'})
   }
   await run({guest,p,backend,mock,shot})
   assert.deepEqual(mock.errors,[])
 }finally{await browser.close();await backend.close()}
}
async function add(p,id,{qty=1,note='',omit=[],extras=[]}={}){
 if(await p.locator('.reviewpage .addmore').isVisible())await p.click('.reviewpage .addmore')
 await act(p,'dish:'+id)
 await p.waitForSelector('#buildmeal')
 for(const n of omit)await p.check('#buildmeal [name=omit][value="'+n+'"]')
 for(const n of extras)await p.check('#buildmeal [name=extras][value="'+n+'"]')
 if(note)await p.fill('#buildmeal [name=note]',note)
 for(let i=1;i<qty;i++)await act(p,'quantity:1')
 await p.click('#buildmeal .paybtn')
 await review(p)
}
async function contact(p){
 await p.fill('#guest [name=name]','Nora')
 await p.fill('#guest [name=phone]','90 00 00 00')
 assert.equal(await p.getAttribute('#guest .paybtn','value'),'updates')
}
const guestValues=p=>p.locator('#guest').evaluate(el=>[el.elements.name.value,el.elements.phone.value,el.querySelector('.dial-button').dataset.country])

const totalOf=async(p,amount)=>{
 const exact=x=>Number(x.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)).replace(/[^\d]/g,''))
 assert.equal(exact(await p.innerText('.reviewpage .sumline b:last-child')),amount,'review total')
 const saved=await cartOf(p)
 assert.equal(saved.reduce((sum,i)=>sum+i.qty*i.unit,0),amount,'persisted total')
 assert.equal(await p.locator('.reviewpage .cartline').count(),saved.length)
 for(const [n,i] of saved.entries()){
   const row=p.locator('.cartline').nth(n)
   assert.equal(exact(await row.locator('.line-total').innerText()),i.qty*i.unit)
   assert.equal(exact(await row.locator('.stepper strong').innerText()),i.qty)
 }
 if(await p.locator('[data-do=confirmDemo]').isVisible())assert.equal(exact(await p.innerText('.reviewfooter strong')),amount)
}
const fits=async p=>assert.deepEqual(await p.evaluate(()=>{const bad=Array.from(document.querySelectorAll('.cartline button,.restore-line')).flatMap(el=>{
 const r=el.getBoundingClientRect()
 return r.width>0&&(r.x<-.5||r.right>innerWidth+.5||r.height<43.99||r.width<43.99)?[el.dataset.do,r.x,r.width,r.height]:[]
 })
 if(document.documentElement.scrollWidth>innerWidth+1)bad.push(document.documentElement.scrollWidth,innerWidth)
 return bad
}),[],'Order actions fit the screen and remain finger-sized')

async function groupOrder({p,backend,mock,shot}){
 await p.setViewportSize({width:320,height:568})
 await p.goto(base+'#menu-taco')
 await add(p,'pollo',{qty:3,note:'Mild'})
 await contact(p)
 const person=await guestValues(p)
 await act(p,'removeitem:0')
 await p.waitForSelector('.empty-review')
 await act(p,'restoreLine')
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.deepEqual(await guestValues(p),person)
 assert.equal(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state]).includes('Nora')),false)
 await totalOf(p,387)
 const one='#buildmeal input[name=portions][value=one]'
 const all='#buildmeal input[name=portions][value=all]'
 await act(p,'editline:0')
 await p.check(one)
 assert.equal(await p.locator('#buildmeal .stepper').isVisible(),false)
 assert.match(await p.innerText('#buildmeal .paybtn'),/129/)
 await p.click('#buildmeal .paybtn')
 await review(p)
 await totalOf(p,387)
 assert.equal((await cartOf(p)).length,1,'An unchanged single portion should stay grouped')
 await act(p,'editline:0')
 await p.check(one)
 await p.check('#buildmeal [name=omit][value="0"]')
 await p.check('#buildmeal [name=extras][value="0"]')
 await p.fill('#buildmeal textarea','Ekstra lime')
 await p.check(all)
 assert.equal(await p.innerText('#buildmeal .stepper strong'),'3')
 assert.match(await p.innerText('#buildmeal .paybtn'),/432/)
 await p.check(one)
 assert.match(await p.innerText('#buildmeal .paybtn'),/144/)
 await fits(p)
 await p.locator('.portion-choice').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}))
 await shot('one-portioned')
 await p.click('#buildmeal .paybtn')
 await review(p)
 await totalOf(p,402)
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.deepEqual(await guestValues(p),person)
 await fits(p);await shot('family')
 await act(p,'editline:1')
 await p.waitForSelector('#buildmeal')
 assert.equal(await p.locator('.portion-choice').count(),0)
 await act(p,'dishback');await review(p)
 await add(p,'verde')
 await totalOf(p,521)
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.deepEqual(await guestValues(p),person)
 await p.click('#guest .paybtn')
 await p.check('#guest input[value=stripe]')
 await p.click('#confirm-method')
 await p.click('#stripeform .paybtn:enabled')
 await p.waitForSelector('#awaiting-payment')
 await backend.event('succeeded')
 await p.waitForSelector('.orderpaper')
 assert.equal(mock.issued,1)
 const queue=await backend.op('queue')
 assert.equal(queue.length,1)
 assert.equal(queue[0].amount,521)
 assert.deepEqual(queue[0].items.map(l=>[l.id,l.qty,l.omit,l.extras.map(x=>x.name),l.note||'']),[
   ['pollo',2,[],[],'Mild'],['pollo',1,['Løk'],['Guacamole'],'Ekstra lime'],['verde',1,[],[],'']
 ])
 console.log('PASS undo retains contact in memory, split one portion, total and instructions to kitchen')
}

async function mixed({p,backend,mock,shot}){
 await p.goto(base+'#menu-taco')
 await add(p,'pollo',{qty:2,note:'Salsa ved siden av',omit:[0],extras:[0]})
 await add(p,'birria',{omit:[1],note:'Ekstra lime'})
 await add(p,'pollo',{omit:[1],note:'Mild'})
 await add(p,'verde',{qty:2})
 await totalOf(p,804)
 const viewport=p.viewportSize()
 await p.setViewportSize({width:320,height:568})
 await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
 await p.waitForSelector('.jump-contact')
 assert.ok(await p.locator('.reviewtruck .addmore').isVisible())
 assert.match(await p.locator('.jump-contact').innerText(),/804/)
 assert.equal(await p.evaluate(()=>!!(document.querySelector('.jump-contact').compareDocumentPosition(document.querySelector('.review-items'))&Node.DOCUMENT_POSITION_FOLLOWING)),true)
 await shot('long-review')
 await p.locator('.jump-contact').tap()
 await p.waitForFunction(()=>document.activeElement.name==='name')
 assert.equal(mock.actions.includes('checkout'),false)
 await p.waitForSelector('.jump-contact',{state:'hidden'})
 await p.setViewportSize(viewport)
 await contact(p)
 const filled=await guestValues(p)
 const initial=await cartOf(p)
 await shot('mixed')
 const count=()=>mock.actions.filter(a=>a==='quote').length
 const old=count(),first=hold(),arrived=hold()
 mock.after=async({action,p:body})=>{
   if(action==='quote'&&body.items[0].qty===3){arrived.resolve();await first.wait}
 }
 const control=await p.locator('[data-do="more:0"]').elementHandle()
 await act(p,'more:0')
 await arrived.wait
 assert.equal(await p.locator('#guest .paybtn').isEnabled(),false)
 // Reverse the responses, and issue a burst of changes against two lines.
 await p.evaluate(()=>{
   for(const a of ['more:1','more:1','less:1','less:0'])document.querySelector('[data-do="'+a+'"]').click()
 })
 await p.waitForSelector('#guest .paybtn:enabled')
 const late=p.waitForEvent('requestfinished',req=>req.url()===origin+'/api'&&req.postDataJSON().action==='quote'&&req.postDataJSON().p.items[0].qty===3)
 first.resolve()
 await late
 await p.waitForFunction(()=>!document.querySelector('#guest')?.hasAttribute('aria-busy'))
 assert.equal(count()-old,2,'One fresh quote per burst')
 assert.ok(await control.evaluate(e=>e.isConnected),'Quantity controls must stay in place')
 assert.deepEqual(await guestValues(p),filled)
 assert.ok(!(await p.evaluate(()=>Object.values(localStorage).join(' '))).includes(filled[0]),'Guest name stays in memory only')
 mock.after=null
 await totalOf(p,953)
 await act(p,'removeitem:1')
 await totalOf(p,655)
 assert.deepEqual((await cartOf(p)).map(i=>i.note),['Salsa ved siden av','Mild',''])
 await act(p,'restoreLine')
 await totalOf(p,953)
 await act(p,'less:1')
 await act(p,'less:1')
 await totalOf(p,655)
 await act(p,'restoreLine')
 await totalOf(p,804)
 assert.deepEqual((await cartOf(p)).map(({attempt,...i})=>i),initial.map(({attempt,...i})=>i))
 await act(p,'editline:2')
 await p.waitForSelector('#buildmeal')
 assert.equal(await p.inputValue('[name=note]'),'Mild')
 assert.ok(await p.isChecked('[name=omit][value="1"]'))
 assert.equal(await p.isChecked('[name=extras]'),false)
 await p.check('[name=extras]')
 await p.fill('[name=note]','Ikke sterk')
 await p.click('#buildmeal .paybtn')
 await review(p)
 await totalOf(p,819)
 await p.goForward()
 await p.waitForURL('**/#checkout')
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.equal(await p.locator('#buildmeal').count(),0)
 assert.deepEqual(await guestValues(p),filled)
 await act(p,'removeitem:3')
 await totalOf(p,581)
 await p.waitForSelector('#guest .paybtn:enabled')
 await p.reload();await p.waitForSelector('#guest')
 assert.ok((await guestValues(p))[0]==='')
 await totalOf(p,581)
 assert.equal(await p.locator('.restore-line').count(),0)
 await contact(p)
 await backend.op('queue',{station:'both'})
 await p.click('#guest .paybtn')
 await p.check('#guest input[value=stripe]')
 await p.locator('#guest').evaluate(f=>{
   const pay=f.querySelector('#confirm-method')
   f.requestSubmit(pay);f.requestSubmit(pay)
 })
 await p.waitForSelector('#stripeform .paybtn:enabled')
 assert.equal(mock.actions.filter(a=>a==='checkout').length,1)
 assert.equal(backend.latest().amount,58100)
 await p.locator('#stripeform').evaluate(f=>{f.requestSubmit();f.requestSubmit()})
 await p.waitForSelector('#awaiting-payment')
 assert.equal(mock.issued,1)
 assert.equal((await backend.op('queue')).length,0)
 await backend.event('succeeded')
 await backend.event('succeeded')
 await p.waitForSelector('.orderpaper')
 assert.deepEqual(await cartOf(p),[])
 const queue=await backend.op('queue')
 assert.equal(queue.length,1)
 const [ticket]=queue
 assert.equal(ticket.amount,581)
 assert.deepEqual(ticket.items.map(l=>[l.id,l.qty,l.omit,l.extras.map(x=>x.name),l.note]),[
   ['pollo',2,['Løk'],['Guacamole'],'Salsa ved siden av'],
   ['birria',1,['Koriander'],[],'Ekstra lime'],
   ['pollo',1,['Koriander'],['Guacamole'],'Ikke sterk']
 ])
 assert.equal(await p.locator('.orderview .row:not(.sumline)').count(),3)
 assert.match(await p.innerText('.orderview'),/581/)
 await backend.work()
 for(const from of [0,1,2]){
   await backend.op('move',{num:ticket.num,from,status:from+1})
   await backend.work()
   await p.waitForSelector('.orderpaper[data-key^="'+ticket.num+'.'+(from+1)+'."]')
 }
 assert.equal(backend.messages.length,2)
 assert.deepEqual(await backend.op('queue'),[])
 console.log('PASS mixed order, independent options, edits, rapid quantity changes, stale responses, duplicate taps, checkout to collection')
}

async function assorted({p,backend,mock,shot}){
 await p.setViewportSize({width:320,height:568})
 await p.goto(base+'#market')
 await p.click('a[href="#menu-taco"]')
 await add(p,'verde',{qty:2,omit:[0,1],extras:[0],note:'Mais ved siden av'})
 await totalOf(p,268)
 await act(p,'removeitem:0')
 await p.waitForSelector('.empty-review')
 assert.equal(await p.locator('[data-do=confirmDemo],#guest').count(),0)
 assert.deepEqual(await cartOf(p),[])
 await fits(p);await shot('empty')
 await act(p,'restoreLine')
 await totalOf(p,268)
 await p.goto(base+'#menu-crepe')
 await act(p,'keeptruck')
 await p.waitForURL('**/#menu-taco')
 await act(p,'cart')
 await p.waitForSelector('.basketpanel')
 await act(p,'less:0')
 await act(p,'less:0')
 await p.waitForSelector('.basketpanel .basket-empty')
 assert.equal(await p.locator('[data-do=pay]').count(),0)
 await act(p,'restoreLine')
 await fits(p)
 await act(p,'more:0')
 assert.match(await p.innerText('.basketpanel .sumline'),/268/)
 await shot('sheet')
 await act(p,'pay')
 await totalOf(p,268)
 // A second tab must never overwrite a newer version of the same line.
 const second=await p.context().newPage()
 await second.goto(base+'#checkout')
 await second.waitForSelector('[data-do=confirmDemo]')
 await act(second,'editline:0')
 await second.waitForSelector('#buildmeal')
 await act(p,'more:0')
 await second.waitForSelector('#buildmeal .paybtn:disabled')
 await second.reload()
 await second.waitForSelector('.reviewpage .cartline')
 await totalOf(second,402)
 await second.close()
 await p.goto(base+'#menu-crepe')
 await act(p,'switchtruck:crepe')
 assert.deepEqual(await cartOf(p),[])
 await add(p,'berry',{qty:2,extras:[0],note:'Krem ved siden av'})
 await add(p,'choco',{note:'Godt stekt'})
 await add(p,'lemon',{extras:[0]})
 await totalOf(p,431)
 for(const lang of ['en','fa','nb']){
   await p.selectOption('.reviewhead [data-lang]',lang)
   await p.waitForSelector('html[lang='+lang+'] [data-do=confirmDemo]')
   await totalOf(p,431)
   await p.evaluate(()=>document.fonts.ready)
   await shot('crepe-'+lang)
   await fits(p)
 }
 await act(p,'removeitem:1')
 await totalOf(p,322)
 await act(p,'restoreLine')
 await totalOf(p,431)
 await p.reload()
 await totalOf(p,431)
 // Edit while the market is busy. A new price must require a fresh review.
 const {config,rev}=await backend.op('catalog')
 const berry=config.menu.find(i=>i.id==='berry')
 berry.price+=10
 berry.extras.unshift({name:'Sjokoladesaus',price:30,allergens:'Fixture'})
 config.menu.find(i=>i.id==='choco').sold=true
 await backend.op('config',{rev,config})
 await act(p,'confirmDemo')
 await p.waitForSelector('.cartline small.warn')
 assert.match(await p.innerText('.cartline[data-line="1"] .warn'),/Utsolgt/)
 assert.equal(await p.locator('[data-do=confirmDemo]').count(),0)
 assert.deepEqual(await backend.op('queue',{demo:true}),[])
 await shot('menu-changed')
 await act(p,'editline:0')
 await p.waitForSelector('.dish-change')
 assert.equal(await p.inputValue('[name=note]'),'Krem ved siden av')
 assert.equal(await p.innerText('#buildmeal .stepper strong'),'2')
 assert.equal(await p.isChecked('[name=extras][value="0"]'),false)
 assert.equal(await p.isChecked('[name=extras][value="1"]'),true)
 await p.click('#buildmeal .paybtn')
 await review(p)
 await act(p,'removeitem:1')
 await totalOf(p,342)
 await act(p,'confirmDemo')
 await p.waitForSelector('.orderpaper')
 assert.match(await p.innerText('.orderview'),/342/)
 const [ticket]=await backend.op('queue',{demo:true})
 assert.deepEqual(ticket.items.map(r=>[r.id,r.qty,r.extras.map(e=>e.name)]),[['berry',2,['Krem']],['lemon',1,['Krem']]])
 assert.equal(ticket.truck,'crepe')
 assert.deepEqual(await backend.op('queue'),[])
 assert.equal(mock.issued,0)
 assert.equal(backend.messages.length,0)
 console.log('PASS empty/undo, one truck at a time, basket sheet, competing tabs, three languages, crepes, sold out + changed extras')
}

const failStorage=async(p,key=null)=>p.evaluate(key=>{
 window.testWrite??=Storage.prototype.setItem
 Storage.prototype.setItem=function(k,v){
   if(key&&k==='coco.'+key)throw new DOMException('No space','QuotaExceededError')
   return window.testWrite.call(this,k,v)
 }
},key)
async function recovery({p,backend,mock,shot}){
 await p.goto(base+'#menu-taco')
 await backend.op('queue',{station:'both'})
 await act(p,'dish:pollo')
 await p.fill('#buildmeal [name=note]','Ved siden av')
 await failStorage(p,'cart')
 await p.click('#buildmeal .paybtn')
 await p.waitForSelector('.dishalert:not(:empty)')
 assert.deepEqual(await cartOf(p),[])
 assert.equal(await p.inputValue('[name=note]'),'Ved siden av')
 await failStorage(p)
 await p.click('#buildmeal .paybtn')
 await p.waitForSelector('#guest .paybtn:enabled')
 await failStorage(p,'cart')
 await act(p,'more:0')
 await p.waitForSelector('.basket-warning:not(:empty)')
 await totalOf(p,129)
 await failStorage(p)
 const required=await p.locator('#guest').evaluate(f=>{
   const {name,phone,sms}=f.elements
   return [name.required,phone.required,!!sms,!!f.querySelector('.web-only')]
 })
 assert.deepEqual(required,[true,true,false,true])
 await contact(p)
 const values=await guestValues(p)
 await p.fill('#guest [name=phone]','')
 await p.click('#guest .paybtn')
 assert.ok(await p.locator('#guest [name=phone]').evaluate(el=>el.validity.valueMissing))
 await p.fill('#guest [name=phone]',values[1])
 assert.equal(mock.actions.includes('checkout'),false)
 assert.ok(await p.locator('#guest .paybtn[value=updates]').isVisible())
 await p.evaluate(()=>{
   Object.defineProperty(navigator,'onLine',{configurable:true,value:false})
   dispatchEvent(new Event('offline'))
 })
 await p.waitForSelector('.offline-menu')
 assert.equal(await p.locator('#guest,#stripeform,[data-do=confirmDemo]').count(),0)
 await act(p,'more:0')
 await totalOf(p,258)
 await p.evaluate(()=>{delete navigator.onLine;dispatchEvent(new Event('online'))})
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.deepEqual(await guestValues(p),values)
 await totalOf(p,258)
 // A failed reprice must not give access to the previous payment action.
 mock.before=async({action,r})=>{
   if(action==='quote'){await r.abort('failed');return true}
 }
 await act(p,'less:0')
 await p.waitForSelector('#paymentbody [data-do=retry]')
 await totalOf(p,129)
 assert.equal(await p.locator('#guest').count(),0)
 mock.before=null
 await act(p,'retry')
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.deepEqual(await guestValues(p),values)
 await p.fill('#guest [name=name]','   ')
 await p.click('#guest .paybtn')
 await p.waitForSelector('#guest .err:not(:empty)')
 assert.equal(await p.locator('#guest [aria-invalid=true]').getAttribute('name'),'name')
 assert.equal(await p.evaluate(()=>document.activeElement.name),'name')
 await p.fill('#guest [name=phone]','90000000')
 assert.ok(await p.locator('#guest [name=name][aria-invalid=true]').count())
 assert.ok(await p.innerText('#contact-error'))
 await p.fill('#guest [name=name]',values[0])
 await p.fill('#guest [name=phone]','+47 1234')
 await p.click('#guest .paybtn')
 await p.waitForSelector('#guest .err:not(:empty)')
 assert.equal(await p.locator('#guest [aria-invalid=true]').getAttribute('name'),'phone')
 assert.equal(await p.evaluate(()=>document.activeElement.name),'phone')
 await p.fill('#guest [name=phone]','+۴۷ ۹۰ ۰۰ ۰۰ ۰۰')
 assert.equal(await p.locator('#guest [aria-invalid=true]').count(),0)
 await failStorage(p,'pending')
 await p.click('#guest .paybtn')
 await p.check('#guest input[value=stripe]');await p.click('#confirm-method')
 await p.waitForFunction(()=>document.querySelector('#guest .err')?.textContent.includes('lagring'))
 assert.equal(mock.actions.filter(a=>a==='checkout').length,0)
 await failStorage(p)
 // Gateway accepted, response lost. Reopen the same attempt and cancel it.
 const key=(await cartOf(p))[0].attempt
 mock.after=async({action,r})=>{
   if(action==='checkout'){await r.abort('failed');return true}
 }
 await p.click('#confirm-method')
 await p.waitForSelector('#awaiting-payment')
 assert.equal(await p.locator('.cartsummary .addmore,.cartline,.jump-contact').count(),0)
 assert.equal(backend.latest().amount,12900)
 await p.reload()
 await p.waitForSelector('#stripeform .paybtn:enabled')
 await shot('resumed')
 assert.equal(mock.actions.filter(a=>a==='checkout').length,1)
 assert.equal(await p.locator('.cartline button').count(),0)
 assert.match(await p.innerText('.cartsummary'),/Ved siden av/)
 await act(p,'abandon')
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.equal(await p.locator('.reviewtruck a.addmore:visible').count(),1)
 assert.notEqual((await cartOf(p))[0].attempt,key)
 assert.equal(backend.latest().status,'canceled')
 await add(p,'birria',{omit:[0]})
 await totalOf(p,278)
 await contact(p)
 mock.after=null
 await p.click('#guest .paybtn')
 await p.check('#guest input[value=stripe]');await p.click('#confirm-method')
 await p.waitForSelector('#stripeform .paybtn:enabled')
 assert.equal(backend.latest().amount,27800)
 await p.click('#stripeform .paybtn')
 await p.waitForSelector('#awaiting-payment')
 await failStorage(p,'receipt')
 await backend.event('succeeded')
 await p.waitForSelector('.orderpaper')
 assert.ok(await p.evaluate(()=>!!JSON.parse(localStorage.getItem('coco.pending'))),'If a receipt fails to persist, retain the recovery key')
 await p.reload()
 await p.waitForSelector('.orderpaper')
 assert.equal(await p.evaluate(()=>!!JSON.parse(localStorage.getItem('coco.pending'))),false)
 assert.equal(await p.evaluate(()=>!!JSON.parse(localStorage.getItem('coco.receipt'))),true)
 assert.deepEqual(await cartOf(p),[])
 assert.equal(mock.issued,1)
 const rows=await backend.op('queue')
 assert.equal(rows.length,1);assert.equal(rows[0].amount,278)
 console.log('PASS storage failures, offline edits, network interruption, restored payment, cancel and retry, receipt recovery')
}

async function interruptedStart({p,backend,mock,shot}){
 await p.setViewportSize({width:320,height:568})
 await p.goto(base+'#menu-taco')
 await add(p,'pollo',{note:'Lime ved siden av'})
 await add(p,'birria',{note:'Saus ved siden av'})
 const bag=await cartOf(p)
 await contact(p)
 const person=await guestValues(p)
 const chooseCard=async()=>{
   await p.click('#guest .paybtn')
   await p.check('#guest input[value=stripe]')
   await p.click('#confirm-method')
   await p.waitForSelector('#awaiting-payment')
 }
 const count=kind=>mock.actions.filter(a=>a===kind).length
 // First the request never reaches the service. Never repeat checkout
 // for the visitor. Return the same basket once the server has no record.
 mock.before=async({action,r})=>{
   if(action==='checkout'){await r.abort('failed');return true}
 }
 await chooseCard()
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.deepEqual(await cartOf(p),bag)
 assert.deepEqual(await guestValues(p),person)
 assert.match(await p.innerText('.basket-return'),/ingen bestilling/)
 assert.equal(count('checkout'),1)
 assert.equal(count('resume'),1)
 assert.equal(backend.intents.size,0)
 // Now the reply is lost after acceptance. The visitor stays on this
 // screen and goes offline. No further taps or reloads are needed.
 let resuming
 mock.before=async({action,r})=>{
   if(action==='resume'){
     if(count('resume')===2){await r.abort('failed');return true}
     await resuming.wait
   }
 }
 mock.after=async({action,r})=>{
   if(action==='checkout'){
     await p.evaluate(()=>{
       Object.defineProperty(navigator,'onLine',{configurable:true,value:false})
       dispatchEvent(new Event('offline'))
     })
     await r.abort('failed')
     return true
   }
 }
 await chooseCard()
 await p.waitForSelector('#awaiting-payment.offline-menu')
 const summary=p.locator('.submitted-items summary')
 assert.equal(await summary.count(),1)
 assert.equal(await p.locator('.submitted-line:visible').count(),0)
 const status=p.locator('#awaiting-payment')
 assert.ok(await status.evaluate(e=>e.getBoundingClientRect().top>=0&&e.getBoundingClientRect().bottom<=innerHeight))
 assert.equal(await p.locator('.basket-return,#toast.show').count(),0)
 const cancel=p.locator('.pending-check [data-do=abandon]')
 assert.ok(await cancel.evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight))
 assert.equal(await p.locator('.pending-check button:disabled').count(),2)
 await shot('checking')
 await summary.tap()
 assert.equal(await p.locator('.submitted-line:visible').count(),2)
 assert.match(await p.innerText('.submitted-items'),/Lime ved siden av/)
 await summary.tap()
 assert.deepEqual(await cartOf(p),bag)
 assert.equal(count('resume'),1)
 assert.equal(count('track'),0)
 assert.equal(count('checkout'),2)
 assert.equal(backend.intents.size,1)
 resuming=hold()
 await p.evaluate(()=>{delete navigator.onLine;dispatchEvent(new Event('online'))})
 await p.waitForFunction(()=>document.querySelector('#awaiting-payment')?.backoff===5000)
 assert.equal(count('resume'),2)
 assert.equal(count('checkout'),2)
 await p.waitForSelector('#awaiting-payment[aria-busy=true]',{timeout:12000})
 await p.evaluate(()=>{
   for(const name of ['resume','abandon','resume'])document.querySelector('#paymentbody [data-do="'+name+'"]').click()
 })
 resuming.resolve()
 await p.waitForSelector('#stripeform .paybtn:enabled')
 assert.equal(count('checkout'),2)
 assert.equal(count('resume'),3)
 assert.equal(count('cancel'),0)
 assert.equal(count('confirmTest'),0)
 assert.equal(backend.intents.size,1)
 assert.equal(mock.issued,0)
 assert.deepEqual(await backend.op('queue'),[])
 assert.equal(backend.messages.length,0)
 await act(p,'abandon')
 await p.waitForSelector('#guest .paybtn:enabled')
 assert.equal(backend.latest().status,'canceled')
 console.log('PASS lost before and after acceptance, offline, automatic status recovery and compact multi-item order')
}

async function limits({p,backend,mock,shot}){
 await p.setViewportSize({width:320,height:568})
 await p.goto(base+'#menu-taco')
 // An incomplete local draft cannot crash the site or create a partial ticket.
 await p.evaluate(()=>localStorage.setItem('coco.cart',JSON.stringify([{id:'pollo',qty:1},null])))
 await p.reload()
 await add(p,'pollo',{omit:[0,1],extras:[0],note:'a'.repeat(220)})
 await totalOf(p,144)
 await p.evaluate(()=>{
   const up=document.querySelector('[data-do="more:0"]')
   for(let n=1;n<104;n++)up.click()
 })
 await totalOf(p,14256)
 assert.ok(await p.isDisabled('[data-do="more:0"]'))
 await act(p,'editline:0')
 assert.ok(await p.isDisabled('[data-do="quantity:1"]'))
 await act(p,'quantity:-1')
 await p.click('#buildmeal .paybtn')
 await review(p)
 await totalOf(p,14112)
 // Derive a boundary case from a real saved line, including its menu version.
 await p.evaluate(()=>{
   const [item]=JSON.parse(localStorage.getItem('coco.cart'))
   const rows=Array.from({length:50},(_,n)=>n?{...item,qty:1,note:'Rettnummer '+(n+1),attempt:undefined}:item)
   localStorage.setItem('coco.cart',JSON.stringify(rows))
 })
 await p.reload()
 await review(p)
 await p.waitForSelector('.reviewfooter .paybtn:enabled')
 await p.evaluate(()=>document.fonts.ready)
 await fits(p)
 await shot('large')
 await totalOf(p,21168)
 assert.match(await p.innerText('.basket-limit'),/50/)
 assert.equal(await p.locator('.reviewpage .addmore').count(),0)
 await p.click('.reviewback')
 await act(p,'dish:birria')
 await review(p)
 assert.equal((await cartOf(p)).length,50)
 assert.equal(await p.locator('#buildmeal').count(),0)
 const remove=p.locator('[data-do="removeitem:48"]')
 await remove.evaluate(b=>b.scrollIntoView({block:'center',behavior:'instant'}))
 await remove.tap()
 await p.waitForSelector('[data-do=restoreLine]')
 assert.equal(await p.locator('.basket-limit').count(),0)
 await totalOf(p,21024)
 await add(p,'birria',{note:'Siste rett'})
 await totalOf(p,21173)
 assert.equal((await cartOf(p)).length,50)
 await act(p,'confirmDemo')
 await p.waitForSelector('.orderpaper')
 const tickets=await backend.op('queue',{demo:true})
 assert.equal(tickets.length,1)
 assert.equal(tickets[0].items.length,50)
 assert.equal(tickets[0].items[0].note.length,220)
 assert.equal(tickets[0].items[49].note,'Siste rett')
 assert.equal(tickets[0].amount,21173)
 assert.equal(mock.issued,0)
 assert.deepEqual(await backend.op('queue'),[])
 assert.equal(backend.messages.length,0)
 console.log('PASS malformed drafts, 99 per dish, 220-character notes, 50 lines, limit and recovery')
}

async function separate({p,mock,backend,shot}){
 await p.setViewportSize({width:320,height:568})
 // Add an unfamiliar menu through staff config in this disposable database.
 const {config,rev}=await backend.op('catalog')
 config.menu.push({id:'pita',truck:'gyros',title:'Pita med kylling',description:'Hjemmelaget pita',
   price:149,allergens:'Fixture',verified:true,vat:15,omit:['Løk','Tomat','Chili'],
   extras:['Feta','Oliven','Tzatziki'].map((name,i)=>({name,price:(i+1)*5,allergens:'Fixture'}))})
 config.menu.push({id:'salat',truck:'gyros',title:'Gresk salat',price:89,allergens:'Fixture',verified:true,vat:15,omit:['Løk'],extras:[]})
 await backend.op('config',{config,rev})
 const pay=async()=>{
   await backend.op('queue',{station:'both'})
   await contact(p)
   await p.click('#guest .paybtn')
   await p.check('#guest input[value=stripe]');await p.click('#confirm-method')
   await p.waitForSelector('#stripeform .paybtn:enabled')
   await p.click('#stripeform .paybtn')
   await p.waitForSelector('#awaiting-payment')
   await backend.event('succeeded')
   await p.waitForSelector('.orderpaper .tickethead')
 }
 await p.goto(base+'#menu-taco')
 await add(p,'birria')
 await pay()
 assert.match(await p.innerText('.tickethead'),/#001[\s\S]*COCO Taco/)
 await p.goBack()
 await p.waitForSelector('.buyline')
 assert.equal(new URL(p.url()).hash,'#menu-taco')
 await p.goForward()
 await p.waitForSelector('.orderpaper')
 assert.equal(mock.issued,1)
 assert.deepEqual(await cartOf(p),[])
 await p.click('.new-order')
 await p.click('a[href="#menu-gyros"]')
 // A focused ingredient has to be immediately tappable, including the
 // choices that start behind the sticky bar on a short screen. Exercise
 // the actual hit target, with no retry or pause for animated scrolling.
 await act(p,'dish:pita')
 await p.waitForSelector('#buildmeal')
 await p.evaluate(()=>document.fonts.ready)
 // Older WebViews can ignore margin on a partly visible checkbox. Reserve
 // the bar on the scrolling element itself as well as checking hit targets.
 assert.ok(await p.evaluate(()=>{
   const reserved=parseFloat(getComputedStyle(document.scrollingElement).scrollPaddingBottom)
   return innerHeight-reserved<=document.querySelector('.dishbar').getBoundingClientRect().top
 }),'document focus area ends above the action bar')
 for(const n of [0,2,3,4,5,4,3,2,0,5]){
   const input=p.locator('#buildmeal label.option input').nth(n)
   const point=await input.evaluate(el=>{
     el.focus({preventScroll:true})
     el.scrollIntoView({block:'nearest'})
     const {left,top,width,height,bottom}=el.getBoundingClientRect()
     const x=left+width/2,y=top+height/2
     return {x,y,checked:el.checked,visible:top>=0&&bottom<=document.querySelector('.dishbar').getBoundingClientRect().top&&
       document.elementFromPoint(x,y)===el}
   })
   assert.ok(point.visible,'choice '+n+' remains above the order button')
   await p.touchscreen.tap(point.x,point.y)
   assert.equal(await input.isChecked(),!point.checked,'one tap toggles choice '+n)
 }
 await act(p,'dishback')
 await p.waitForSelector('.buyline')
 assert.deepEqual(await cartOf(p),[])
 await add(p,'pita',{qty:2,omit:[0,2],extras:[0,1,2],note:'Feta ved siden av <3'})
 await add(p,'salat',{omit:[0]})
 await totalOf(p,447)
 await pay()
 assert.match(await p.innerText('.tickethead'),/#001[\s\S]*Holy Gyros/)
 const rows=await backend.op('queue')
 assert.equal(mock.issued,2)
 assert.equal(rows.length,2)
 const first=rows.find(o=>o.truck==='taco'),second=rows.find(o=>o.truck==='gyros')
 assert.equal(first.amount,149)
 assert.equal(second.amount,447)
 assert.equal(first.pickup,second.pickup)
 assert.notEqual(first.num,second.num)
 assert.deepEqual(second.items[0].omit,['Løk','Chili'])
 assert.deepEqual(second.items[0].extras.map(x=>x.name),['Feta','Oliven','Tzatziki'])
 assert.equal(second.items[0].note,'Feta ved siden av <3')
 assert.deepEqual(second.items[1].extras,[])
 assert.match(await p.innerText('.other-ticket'),/#001[\s\S]*COCO Taco/)
 const saved=await p.evaluate(()=>localStorage.getItem('coco.receipt'))
 assert.doesNotMatch(saved,/Birria|90000000|Feta|Nora|note|phone|name/)
 await shot('two-pickups')
 await act(p,'watch:0')
 await p.waitForSelector('.orderpaper[data-key^="'+first.num+'.0."]')
 await p.reload()
 await p.waitForSelector('.orderpaper[data-key^="'+first.num+'.0."]')
 assert.match(await p.innerText('.other-ticket'),/Holy Gyros/)
 await p.selectOption('[data-lang]','fa')
 await p.waitForSelector('html[lang=fa] .other-ticket')
 await p.evaluate(()=>document.fonts.ready)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await shot('two-pickups-fa')
 await p.selectOption('[data-lang]','nb')
 await p.waitForSelector('html[lang=nb] .other-ticket')
 for(let from=0;from<3;from++)await backend.op('move',{num:first.num,from,status:from+1})
 await p.waitForSelector('.orderpaper[data-key^="'+first.num+'.3."]')
 await act(p,'finish')
 await p.waitForSelector('.progresslink[href="#order"]')
 await p.click('.progresslink[href="#order"]')
 await p.waitForSelector('.orderpaper[data-key^="'+second.num+'.0."]')
 assert.equal(await p.locator('.other-ticket').count(),0)
 assert.equal((await backend.op('queue')).length,1)
 assert.equal(mock.issued,2)
 console.log('PASS two trucks, two bills, identical pickup numbers, dynamic menu, multiple extras, tracking and collection')
}

async function doubleTouch({p,mock,backend},delayed=false){
 // These layouts put the next step under the same thumb. Generate two
 // physical taps, so the browser can hit-test each one on a different screen.
 await p.setViewportSize({width:412,height:783})
 await p.goto(base+'#menu-crepe')
 await act(p,'dish:berry')
 await p.waitForSelector('#buildmeal .paybtn')
 const box=await p.locator('#buildmeal .paybtn').boundingBox()
 const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2)
 // Simulate a first press that the browser only renders a second later.
 // Exercise the paint guard even when the test machine is otherwise idle.
 await p.evaluate(()=>window.addEventListener('pointerdown',e=>{
   Object.defineProperty(e,'timeStamp',{value:e.timeStamp-1050})
 },{capture:true,once:true}))
 await p.evaluate(()=>window.addEventListener('click',e=>{
   Object.defineProperty(e,'timeStamp',{value:e.timeStamp-1050})
   const now=performance.now.bind(performance)
   Object.defineProperty(performance,'now',{value:()=>now()-1050,configurable:true})
   const reset=()=>{delete performance.now}
   window.addEventListener('click',reset,{once:true})
   setTimeout(reset,0)
 },{capture:true,once:true}))
 await p.touchscreen.tap(x,y)
 if(delayed){
   // The confirm button has painted. The second finger lands right then
   // but a busy browser dispatches its synthetic click much later.
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
     window.addEventListener('pointerdown',e=>{
       Object.defineProperty(e,'timeStamp',{value:orderTap.frame+35})
     },{capture:true,once:true})
     window.addEventListener('click',e=>{
       Object.defineProperty(e,'timeStamp',{value:e.timeStamp+770})
       const now=performance.now.bind(performance)
       Object.defineProperty(performance,'now',{value:()=>now()+770,configurable:true})
       setTimeout(()=>{delete performance.now},0)
     },{capture:true,once:true})
     resolve()
   }))))
 }
 await p.touchscreen.tap(x,y)
 await p.waitForSelector('.reviewfooter [data-do=confirmDemo]')
 // Simulate time to read the price before the next intentional tap.
 await p.waitForTimeout(700)
 await totalOf(p,99)
 assert.equal(mock.actions.includes('demoOrder'),false)
 assert.equal(new URL(p.url()).hash,'#checkout')
 assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('button')?.dataset.do,{x,y}),'confirmDemo')
 await p.touchscreen.tap(x,y)
 await p.touchscreen.tap(x,y)
 await p.waitForSelector('.orderpaper .tickethead')
 assert.equal(new URL(p.url()).hash,'#order')
 assert.equal(mock.actions.filter(a=>a==='demoOrder').length,1)
 assert.equal((await backend.op('queue',{demo:true})).length,1)
 assert.equal(mock.issued,0)
 assert.equal(backend.messages.length,0)
 console.log('PASS two fast touchscreen taps never skip review or dismiss the receipt',delayed?'with delayed click':'')
}

for(const engine of [chromium,webkit]){
 console.log('Customer checkout on',engine.name())
 if(process.argv.includes('--choices-only')){await device(engine,separate);continue}
 if(process.argv.includes('--recovery-only')){
   await device(engine,interruptedStart)
   await device(engine,recovery)
   continue
 }
 await device(engine,groupOrder)
 if(process.argv.includes('--group-only'))continue
 await device(engine,mixed)
 await device(engine,assorted,true)
 await device(engine,interruptedStart)
 await device(engine,recovery)
 await device(engine,limits,true)
 await device(engine,separate)
 await device(engine,doubleTouch,true)
 await device(engine,data=>doubleTouch(data,true),true)
}
