// Single-run shift endurance test. All pages, session renewals, research,
// payments, orders and message traffic go to an in-memory fixture. Each
// browser gets a fresh database. No remote URLs or site keys are accepted.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {providers} from './provider-fixture.mjs'

const reconnect=process.argv.includes('--reconnect')
const drops=process.argv.includes('--drops')
const rollover=drops||process.argv.includes('--rollover')
const steady=process.argv.includes('--steady')
const rush=steady||rollover||process.argv.includes('--rush')
const baseline=rush?654:0
assert.ok(!(reconnect&&rush))
const args=process.argv.slice(2).filter(v=>!['--reconnect','--rush','--rollover','--drops','--steady'].includes(v))
const minutes=Number(args[0]??1)
assert.ok(minutes>=0.5&&minutes<=600,'Usage: node tests/shift-soak.mjs [minutes from 0.5 to 600] [chromium|webkit] [--reconnect|--rush|--rollover|--drops|--steady]')
const home='https://coco.invalid/street-duo/'
const origin=new URL(home).origin
const supabase='https://local-shift.invalid'
const site={supabase,api:supabase+'/functions/v1/coco',publishable:'sb_publishable_local_shift_only'}
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type'}
const engines={chromium,webkit}
const selected=args[1]?[args[1]]:Object.keys(engines)

async function exercise(name){
 const engine=engines[name]
 assert.ok(engine?.launch)
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const key=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64')
 const f=await providers({env:{GOOGLE_ENABLED:'true',COCO_MARKET_REPORT_KEY:key,SITE_ORIGIN:origin}})
 let browser,stopping=false
 const errors=[]
 const counters={refresh:0,marketFeed:0,shift:0,queue:0,unchanged:0,orders:0,reports:0,ticketChange:0}
 const makeSession=(n,ttl)=>({flowId:'local-shift',refresh_token:'fixture-r-'+n,access_token:'fixture-'+n,expires_at:Math.floor(Date.now()/1000)+ttl})
 let disconnected=false
 // Cross the 45-second renewal threshold midway through even a short
 // outage. Longer runs retain the normal one-hour session lifetime.
 let auth=makeSession(0,reconnect?Math.min(3600,45+Math.floor(minutes*30)):51)
 const seconds=()=>Math.round((Date.now()-began)/1000)
 const began=Date.now()
 const serviceRoute=async route=>{
   const req=route.request(),url=new URL(req.url()),bearer=req.headers().authorization
   if(url.href===home+'state')return route.fulfill({body:'session store',contentType:'text/html'})
   if(url.href.startsWith(home)){
     if(bearer)errors.push('staff session on a static asset')
     const file=url.pathname.slice(new URL(home).pathname.length)||'index.html'
     if(file==='site.js')return route.fulfill({body:'window.COCO_SITE='+JSON.stringify(site),contentType:'application/javascript'})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return route.fulfill({path:'street-duo/'+file})
   }
   if(url.origin!==supabase){
     if(reconnect&&!bearer&&url.origin==='https://tile.openstreetmap.org'){
       // The local image represents a healthy tile. No external requests.
       return route.fulfill({path:'street-duo/assets/nord-elevation.png',contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}})
     }
     if(bearer)errors.push('staff session on an external request')
     return route.abort()
   }
   if(disconnected)return route.abort('internetdisconnected')
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
   if(url.pathname==='/auth/v1/token'){
     await delay(150)
     if(req.postDataJSON().refresh_token!==auth.refresh_token){
       errors.push('refresh reuse at '+seconds())
       return route.fulfill({headers,status:400,json:{message:'expired'}})
     }
     auth=makeSession(++counters.refresh,reconnect||minutes>=20?3600:95)
     console.log(name,seconds(),'s renewal',counters.refresh)
     return route.fulfill({headers,json:auth})
   }
   assert.equal(url.href,site.api)
   const {action,p}=req.postDataJSON()
   if(!['catalog','desk','membership','queue','shift','marketFeed','move','ticketChange','history','marketReport'].includes(action)){
     errors.push('unexpected action '+action)
     return route.abort()
   }
   if(bearer!=='Bearer '+auth.access_token||auth.expires_at<=Date.now()/1000){
     errors.push('stale session on '+action+' at '+seconds())
     return route.fulfill({headers,status:401,json:{message:'expired'}})
   }
   if(Object.hasOwn(counters,action))counters[action]++
   const res=await f.call(action,p,true)
   if(!res.ok)errors.push('fixture '+action+' returned '+res.status)
   const json=await res.json()
   if(action==='queue'&&json.unchanged)counters.unchanged++
   // Exercise the interval between saving a change and refreshing the page.
   if(steady&&action==='queue'&&!json.unchanged)await delay([0,80,380,700][counters.queue%4])
   return route.fulfill({headers,status:res.status,json})
 }
 async function publish(n,location={}){
   const update={
     title:'Mat på kaia 2034',country:'NO',location:'Bergen',date:'2034-05-17',
     checked:new Date().toISOString().slice(0,10),source:'https://market.example.invalid/info',
     fee:'NOK '+n,region:'Vestland',applicationState:'open',...location
   }
   const body=JSON.stringify({id:randomUUID(),summary:'Local fixture '+n,createdAt:new Date().toISOString(),items:[update]})
   const time=Math.floor(Date.now()/1000).toString()
   const signature=sign(null,Buffer.from('COCO-MARKETS-1\n'+time+'\n'+body),privateKey).toString('base64')
   const submit=()=>f.respond(new Request(origin+'/api/market-reports',{method:'POST',body,
     headers:{'Content-Type':'application/json','X-Coco-Time':time,'X-Coco-Signature':signature}}))
   const received=await (await submit()).json()
   assert.equal(received.accepted,1)
   assert.equal(received[n===1?'added':'updated'],1)
   assert.equal((await (await submit()).json()).duplicate,true)
   counters.reports++
   return {...update,id:received.id}
 }
 async function report(markets,n){
   const update=await publish(n)
   await markets.waitForFunction(id=>desk.reports?.[0]?.id===id,update.id,{timeout:41000})
   const item=markets.locator('.market-line').filter({hasText:update.title})
   assert.equal(await item.count(),1)
   const current=await markets.evaluate(()=>desk.leads.find(l=>l.data.title==='Mat på kaia 2034')?.data.fee)
   assert.equal(current,update.fee)
 }
 // One map and one unsaved form, sharing a staff login. Reports still
 // arrive at the server while both screens are disconnected.
 async function checkReconnect(ctx,mapPage,draft){
   const send=n=>publish(n,n===8?{clearPoint:true,region:''}:n===7?{clearPoint:true}:{
     // Report 6 has the same coordinates as the center of Bergen. Even
     // here retracting a street address must leave the detailed zoom.
     lat:n===1?60.390:n===6?60.393:60.348,lng:n===1?5.325:n===6?5.324:5.386,mapSource:'https://market.example.invalid/venue'
   })
   const waitFor=(page,id)=>page.waitForFunction(id=>desk.reports?.[0].id===id,id,{timeout:56000})
   const first=await send(1)
   await Promise.all([mapPage,draft].map(async page=>{
     await page.goto(home+'#manage')
     await page.waitForSelector('.workspace')
     await page.click('[data-do="section:markets"]')
     await page.waitForSelector('.sky-ready')
   }))
   await draft.click('[data-do="atlasMode:list"]')
   await draft.click('[data-do="editMarket:new"]')
   const field=draft.locator('#market-editor [name="title"]')
   const title='Unsaved local draft'
   await field.fill(title)
   await mapPage.locator('.sky-ticket').filter({hasText:'Mat på kaia'}).click()
   await mapPage.waitForSelector('.sky-focus')
   await mapPage.waitForFunction(()=>marketMap.getZoom()>11)
   const id=await mapPage.getAttribute('.sky-focus','data-market')
   const pinInView=()=>mapPage.waitForFunction(id=>{
     const point=desk.leads.find(v=>v.id===id)?.data
     if(point?.lat==null||!document.querySelector('.atlas-pin.chosen'))return false
     const {x,y}=marketMap.project([point.lng,point.lat])
     return x>0&&x<innerWidth&&y>0&&y<innerHeight
   },id,{timeout:9500})
   await pinInView()
   const start=Date.now(),span=minutes*60000
   console.log(name,'isolating two staff tabs for',minutes,'minutes')
   disconnected=true
   await ctx.setOffline(true)
   let latest
   for(let n=2;n<=4;n++){
     await delay(Math.max(0,start+(n-1)*span/4-Date.now()))
     latest=await send(n)
     assert.equal(await field.inputValue(),title)
     assert.equal(await mapPage.evaluate(()=>desk.reports?.[0].id),first.id)
     console.log(name,seconds(),'s, offline draft intact, signed report and retry',n)
   }
   await delay(Math.max(0,start+span-Date.now()))
   assert.equal(counters.refresh,0,'staff session changed before reconnection')
   assert.ok(auth.expires_at*1000<Date.now()+45000,'staff session must require renewal')
   disconnected=false
   await ctx.setOffline(false)
   await waitFor(mapPage,latest.id)
   assert.equal(await field.inputValue(),title)
   assert.equal(await mapPage.getAttribute('.sky-focus','data-market'),id)
   await pinInView()
   await draft.click('[data-do="close"]')
   await waitFor(draft,latest.id)

   // Keep the manual zoom on a new price. An address correction and
   // a withdrawal each need their own camera, even at the same point.
   // Short screens leave zooming to pinch gestures. Give the explicit
   // controls room for this step, retaining the same narrow width.
   if(!await mapPage.locator('[data-do="mapZoom:out"]').isVisible()){
     await mapPage.setViewportSize({...mapPage.viewportSize(),height:780})
     await mapPage.waitForSelector('[data-do="mapZoom:out"]')
     await pinInView()
   }
   const zoom=()=>mapPage.evaluate(()=>marketMap.getZoom())
   const before=await zoom()
   await mapPage.click('[data-do="mapZoom:out"]')
   await mapPage.waitForFunction(z=>marketMap.getZoom()<z-.7,before)
   const manual=await zoom()
   await waitFor(mapPage,(await send(5)).id)
   assert.ok(Math.abs(await zoom()-manual)<.01)
   await waitFor(mapPage,(await send(6)).id)
   await pinInView()
   assert.ok(await zoom()>11)
   await waitFor(mapPage,(await send(7)).id)
   await mapPage.waitForSelector('.atlas-pin.chosen.area-pin')
   assert.match(await mapPage.locator('.sky-focus').innerText(),/Area only/)
   assert.ok(await zoom()<=8.1,'a town alone must always leave the venue zoom')
   assert.equal(await mapPage.evaluate(id=>desk.leads.find(v=>v.id===id)?.data.lat,id),null)
   await waitFor(mapPage,(await send(8)).id)
   await mapPage.waitForFunction(()=>!document.querySelector('.sky-focus')&&marketMap.getZoom()<8)
   assert.equal((await f.db.query('select count(*)::int n from coco.market_leads'))[0].n,1)
   assert.equal((await f.db.query('select count(*)::int n from coco.market_reports'))[0].n,8)
   assert.equal(f.intents.size,0)
   assert.equal(counters.refresh,1,'both tabs should share a single session renewal')
   assert.deepEqual(errors,[])
   console.log('PASS',name,seconds(),'s, renewals',counters.refresh,'draft, reconnect, moved and withdrawn pins, manual zoom, zero external traffic')
 }
 async function prepareRush(){
   // Leave the entire background queue intact. Every arriving ticket must
   // be reached on a later page of each stage, and only that one may move.
   // Exercise yesterday's still active Taco numbers alongside today's
   // independently numbered Crêpe orders, also when run during daylight.
   const day="(now() at time zone 'Europe/Oslo')::date"+(rollover?' - 1':'')
   await f.db.query(`insert into coco.orders(token,truck,channel,amount,state,num,paid,updated,snapshot,guest,locale,pickup_day,pickup_num,stage,ready)
    select gen_random_uuid(),'taco','terminal',12900,'paid',nextval('coco.pickup'),now()-interval '${steady?194:20} min'+i*interval '1 ms',now(),
    '{"truckName":"COCO Taco","eta":15,"items":[{"qty":1,"title":"Pollo Asado","extras":[],"omit":[]}]}',
    'Local','nb',${day},i,
    case when i<=510 then 0 when i<=554 then 1 else 2 end,case when i>554 then now() end from generate_series(1,$1) i`,[baseline])
   await f.db.query(`insert into coco.pickup_counters(truck,day,last_num)
     select id,${day},$1 from (values ('taco'),('crepe')) trucks(id)`,[baseline])
 }
 async function find(kitchen,ticket,step,n){
   const [width,height]=[[320,568],[393,740],[1180,820],[768,1024],[740,360]][(n+step-1)%5]
   await kitchen.setViewportSize({width,height})
   // WebKit may still report the previous layout just after rotating.
   // A visible header behind a modal is not an available touch target.
   await kitchen.waitForFunction(w=>innerWidth===w,width)
   const direct=kitchen.locator('.kbar .find-ticket')
   if(await direct.isVisible())await direct.click()
   else{
     await kitchen.click('[data-do=moreKitchen]')
     await kitchen.click('#sheet[open] [data-do=findTicket]')
   }
   await kitchen.fill('#find-code',String(ticket.pickup))
   await kitchen.press('#find-code','Enter')
   const card='[data-ticket="'+ticket.num+'-'+step+'"].located'
   await kitchen.waitForSelector('.find-results button,'+card)
   // Different trucks can have the same pickup number, especially after
   // midnight. Staff must choose a truck without changing either ticket.
   const matches=await kitchen.locator('.find-results button').count()
   if(rollover&&n===2)assert.equal(matches,2)
   if(matches){
     assert.equal(await kitchen.locator(card).count(),0)
     const label=await kitchen.evaluate(id=>truckName(id),ticket.truck)
     const match=kitchen.locator('.find-results button').filter({has:kitchen.getByText(label,{exact:true})})
     assert.equal(await match.count(),1)
     await match.click()
   }
   await kitchen.waitForSelector(card)
   assert.ok(await kitchen.locator('.ticket').count()<=72)
   assert.equal(await kitchen.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
 }
 async function serve(kitchen,desk,n){
   const taco=n%2===1
   const p={token:randomUUID(),truck:taco?'taco':'crepe',name:'Local fixture '+n,phone:'90000000',
     items:[{id:taco?'pollo':'berry',qty:2}],cents:taco?25800:19800,rev:f.version,webOnly:true,consent:false}
   await f.command('checkout',p)
   const pi=f.latest()
   pi.status='requires_capture'
   assert.equal((await f.event('amount_capturable_updated',pi)).status,200)
   assert.equal((await f.event('succeeded',pi)).status,200)
   assert.equal((await f.event('succeeded',pi)).status,200)
   const ticket=rush?await f.command('track',{token:p.token}):(await f.op('queue'))[0]
   assert.equal(ticket.truck,p.truck)
   const move=step=>'[data-do="move:'+ticket.num+':'+step+'"]'
   if(!rush){
     await kitchen.waitForSelector(move(0),{state:'attached'})
     assert.equal(await kitchen.locator('.ticket').count(),1)
   }
   await desk.waitForFunction(count=>window.document.querySelector('.shift-now')&&globalThis.document.visibilityState==='visible'&&
     Boolean(globalThis.document.querySelector('.shift-reports'))&&Array.isArray(desk.stats?.totals)&&desk.stats.active===count,baseline+1,{timeout:25000})
   for(const step of [0,1,2]){
     if(rush)await find(kitchen,ticket,step,n)
     await kitchen.waitForSelector(move(step),{state:'attached'})
     if(!await kitchen.locator(move(step)).isVisible())await kitchen.locator('[data-do="jump:'+step+'"]').click()
     const card=kitchen.locator('[data-ticket="'+ticket.num+'-'+step+'"]')
     const note='Separat '+n
     if(!step){
       await card.locator('[data-do^="options:"]').click()
       await kitchen.fill('#te-note',note)
       await kitchen.check('.te-item input')
       await kitchen.click('[data-te=save]')
       await kitchen.waitForSelector('#te-note',{state:'detached'})
     }
     await card.locator('.prep-note bdi').waitFor()
     assert.equal(await card.locator('.prep-note bdi').innerText(),note)
     assert.equal(await card.locator('.prep-line.packed').count(),1)
     if(rush)assert.ok(await card.evaluate(el=>el.classList.contains('located')),'Keep the found ticket highlighted until it moves')
     const next=kitchen.locator(move(step))
     if(steady&&!step){
       // Use the visible target, without the test runner scrolling it back
       // into view after an edit. Exercise both touch and mouse presses.
       const {x,y,ready}=await next.evaluate(b=>{
         const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
         return {x,y,ready:!b.disabled&&b.contains(document.elementFromPoint(x,y))}
       })
       assert.ok(ready,'The edited ticket moved out of reach')
       if(n%2)await kitchen.touchscreen.tap(x,y)
       else await kitchen.mouse.click(x,y)
     }else if(steady&&(n+step)%2)await next.tap()
     else await next.click()
     await kitchen.waitForSelector(move(step),{state:'detached'})
     if(rush){
       const label=await kitchen.evaluate(id=>truckName(id),ticket.truck)
       assert.equal(await kitchen.locator('#order-undo .move-vehicle').innerText(),label)
       assert.ok(await kitchen.evaluate(()=>{
         const undo=document.querySelector('#order-undo').getBoundingClientRect()
         const toast=document.querySelector('#toast.show')
         return !toast||toast.getBoundingClientRect().bottom<=undo.top
       }),'Feedback should leave Undo visible')
     }
     // A single-ticket board puts the next action at the same coordinates.
     // Serve deliberately. The double-tap case has its own site-test check.
     if(step<2)await delay(1000)
   }
   if(rush){
     await kitchen.click('[data-do="jump:-1"]')
     await kitchen.waitForSelector('.lanes.rush.all-stages')
     const group=await f.op('queue',{pages:[0,0,0]})
     assert.deepEqual(group.lanes.map(row=>row.count),[510,44,100])
   }else assert.equal((await f.op('queue')).length,0)
   assert.equal((await f.command('track',{token:p.token})).status,3)
   await desk.waitForFunction(count=>desk.stats?.active===count,baseline,{timeout:26000})
   assert.equal(f.messages.length,0)
   counters.orders++
 }
 try{
   if(rush)await prepareRush()
   browser=await engine.launch({headless:true,...(name==='chromium'?{channel:'chrome'}:{})})
   const ctx=await browser.newContext({viewport:name==='webkit'?{width:320,height:568}:{width:360,height:740},serviceWorkers:'block',hasTouch:true,reducedMotion:reconnect?'reduce':'no-preference'})
   ctx.setDefaultTimeout(24000)
   ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)).on('crash',()=>errors.push('tab crashed')))
   await ctx.route('**/*',r=>serviceRoute(r).catch(async e=>{
     if(!stopping)errors.push(String(e.message).slice(0,90))
     await r.abort().catch(()=>{})
   }))
   const [overview,markets,kitchen]=await Promise.all([ctx.newPage(),ctx.newPage(),reconnect?null:ctx.newPage()])
   await overview.goto(home+'state')
   await overview.evaluate(s=>{
     localStorage.setItem('coco.session',JSON.stringify(s))
     localStorage.setItem('coco.staffLang',JSON.stringify('en'))
   },auth)
   if(reconnect){
     await checkReconnect(ctx,overview,markets)
     return
   }
   await Promise.all([overview.goto(home+'#manage'),markets.goto(home+'#manage'),kitchen.goto(home+'#kitchen')])
   await Promise.all([overview.waitForSelector('.workspace'),markets.waitForSelector('.workspace'),kitchen.waitForSelector('.lanes')])
   await markets.click('[data-do="section:markets"]')
   await markets.click('[data-do="atlasMode:list"]')
   await markets.waitForSelector('.linked-feed')
   const check=async()=>{
     assert.deepEqual(errors,[])
     for(const [page,selector] of [[overview,'.shift-now'],[markets,'.linked-feed'],[kitchen,'.lanes']]){
       assert.equal(await page.locator(selector).isVisible(),true,selector)
       assert.equal(await page.evaluate(()=>document.hidden),false)
       assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
     }
   }
   const interrupt=async n=>{
     // Both the kitchen and management screens lose connectivity while the
     // server receives a guest order and the next signed market report.
     disconnected=true
     await ctx.setOffline(true)
     await kitchen.waitForFunction(()=>!navigator.onLine&&queueStatus==='offline'&&cashBlocked())
     const stamp=await kitchen.evaluate(()=>lastSynced)
     return async()=>{
       // The first outage crosses the initial session renewal boundary.
       await delay(n===1?8000:1500+n%4*700)
       assert.ok(await kitchen.evaluate(last=>lastSynced===last&&cashBlocked()&&
         document.querySelector('#connection')?.classList.contains('bad'),stamp))
       disconnected=false
       await ctx.setOffline(false)
       await kitchen.waitForFunction(last=>navigator.onLine&&queueStatus==='ok'&&!cashBlocked()&&lastSynced>last,stamp)
       counters.reconnected=(counters.reconnected||0)+1
     }
   }
   const start=Date.now(),end=start+minutes*60000
   // A busier kitchen need not increase the rate of market reports.
   const interval=steady?45000:minutes>=20?15*60*1000:Math.max(30000,minutes*30000)
   const reportEvery=steady?10:1
   console.log(name,'ready, local pages only')
   for(let i=1;;i++){
     await check()
     const restore=drops?await interrupt(i):null
     const research=(i-1)%reportEvery===0?report(markets,counters.reports+1):null
     await Promise.all([research,serve(kitchen,overview,i),restore?.()])
     await check()
     console.log(name,seconds(),'s',JSON.stringify(counters))
     const due=start+i*interval
     if(rollover&&i===1&&due>=end)continue
     if(due>=end||Date.now()>=end)break
     await delay(Math.max(0,due-Date.now()))
   }
   await delay(Math.max(0,end-Date.now()))
   await check()
   assert.ok(counters.refresh>=Math.max(1,Math.floor(minutes/60)))
   if(rush)assert.ok(counters.unchanged>0,'Unchanged rush polls should skip ticket downloads')
   if(drops)assert.equal(counters.reconnected,counters.orders)
   assert.equal(Math.ceil(counters.orders/reportEvery),counters.reports)
   assert.equal(counters.orders,counters.ticketChange)
   assert.equal(f.intents.size,counters.orders)
   assert.equal((await f.db.query('select count(*)::int n from coco.market_leads'))[0].n,1)
   assert.equal((await f.db.query('select count(*)::int n from coco.orders where stage=3'))[0].n,counters.orders)
   console.log('PASS',name,seconds(),'s',JSON.stringify(counters),'all arrivals collected,',baseline,'background tickets preserved, all report retries deduplicated, zero external traffic')
 }catch(e){
   if(errors.length)console.error(name,errors.slice(0,3))
   throw e
 }finally{
   stopping=true
   await browser?.close()
   await f.close()
 }
}
await Promise.all(selected.map(exercise))
