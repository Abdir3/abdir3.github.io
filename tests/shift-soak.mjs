// Single-run shift endurance test. All pages, session renewals, research,
// payments, orders and message traffic go to an in-memory fixture. Each
// browser gets a fresh database. No remote URLs or site keys are accepted.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {providers} from './provider-fixture.mjs'

const minutes=Number(process.argv[2]??1)
assert.ok(minutes>=0.5&&minutes<=600,'Usage: node tests/shift-soak.mjs [minutes from 0.5 to 600]')
const home='https://coco.invalid/street-duo/'
const origin=new URL(home).origin
const supabase='https://local-shift.invalid'
const site={supabase,api:supabase+'/functions/v1/coco',publishable:'sb_publishable_local_shift_only'}
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type'}
const engines={chromium,webkit}
const selected=process.argv[3]?[process.argv[3]]:Object.keys(engines)

async function exercise(name){
 const engine=engines[name]
 assert.ok(engine?.launch)
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const key=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64')
 const f=await providers({env:{GOOGLE_ENABLED:'true',COCO_MARKET_REPORT_KEY:key,SITE_ORIGIN:origin}})
 let browser,stopping=false
 const errors=[]
 const counters={refresh:0,marketFeed:0,shift:0,queue:0,orders:0,reports:0}
 const makeSession=(n,ttl)=>({flowId:'local-shift',refresh_token:'fixture-r-'+n,access_token:'fixture-'+n,expires_at:Math.floor(Date.now()/1000)+ttl})
 let auth=makeSession(0,51)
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
     if(bearer)errors.push('staff session on an external request')
     return route.abort()
   }
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
   if(url.pathname==='/auth/v1/token'){
     await delay(150)
     if(req.postDataJSON().refresh_token!==auth.refresh_token){
       errors.push('refresh reuse at '+seconds())
       return route.fulfill({headers,status:400,json:{message:'expired'}})
     }
     auth=makeSession(++counters.refresh,minutes>=20?3600:95)
     console.log(name,seconds(),'s renewal',counters.refresh)
     return route.fulfill({headers,json:auth})
   }
   assert.equal(url.href,site.api)
   const {action,p}=req.postDataJSON()
   if(!['catalog','desk','membership','queue','shift','marketFeed','move','history','marketReport'].includes(action)){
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
   return route.fulfill({headers,status:res.status,json:await res.json()})
 }
 async function report(markets,n){
   const update={
     title:'Mat på kaia 2034',country:'NO',location:'Bergen',date:'2034-05-17',
     checked:new Date().toISOString().slice(0,10),source:'https://market.example.invalid/info',
     fee:'NOK '+n,region:'Vestland',applicationState:'open'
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
   await markets.waitForFunction(id=>desk.reports?.[0]?.id===id,received.id,{timeout:41000})
   const item=markets.locator('.market-line').filter({hasText:update.title})
   assert.equal(await item.count(),1)
   const current=await markets.evaluate(()=>desk.leads.find(l=>l.data.title==='Mat på kaia 2034')?.data.fee)
   assert.equal(current,update.fee)
   counters.reports++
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
   const [ticket]=await f.op('queue')
   assert.equal(ticket.truck,p.truck)
   const move=step=>'[data-do="move:'+ticket.num+':'+step+'"]'
   await kitchen.waitForSelector(move(0),{state:'attached'})
   assert.equal(await kitchen.locator('.ticket').count(),1)
   await desk.waitForFunction(()=>window.document.querySelector('.shift-now')&&globalThis.document.visibilityState==='visible'&&
     Boolean(globalThis.document.querySelector('.shift-reports'))&&Array.isArray(desk.stats?.totals)&&desk.stats.active===1,null,{timeout:25000})
   for(const step of [0,1,2]){
     await kitchen.waitForSelector(move(step),{state:'attached'})
     if(!await kitchen.locator(move(step)).isVisible())await kitchen.locator('[data-do="jump:'+step+'"]').click()
     await kitchen.locator(move(step)).click()
     await kitchen.waitForSelector(move(step),{state:'detached'})
   }
   assert.equal((await f.op('queue')).length,0)
   assert.equal((await f.command('track',{token:p.token})).status,3)
   await desk.waitForFunction(()=>desk.stats?.active===0,null,{timeout:26000})
   assert.equal(f.messages.length,0)
   counters.orders++
 }
 try{
   browser=await engine.launch({headless:true,...(name==='chromium'?{channel:'chrome'}:{})})
   const ctx=await browser.newContext({viewport:name==='webkit'?{width:320,height:568}:{width:360,height:740},serviceWorkers:'block',hasTouch:true})
   ctx.setDefaultTimeout(24000)
   ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)).on('crash',()=>errors.push('tab crashed')))
   await ctx.route('**/*',r=>serviceRoute(r).catch(async e=>{
     if(!stopping)errors.push(String(e.message).slice(0,90))
     await r.abort().catch(()=>{})
   }))
   const [overview,markets,kitchen]=await Promise.all([ctx.newPage(),ctx.newPage(),ctx.newPage()])
   await overview.goto(home+'state')
   await overview.evaluate(s=>{
     localStorage.setItem('coco.session',JSON.stringify(s))
     localStorage.setItem('coco.staffLang',JSON.stringify('en'))
   },auth)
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
   const start=Date.now(),end=start+minutes*60000
   const interval=minutes>=20?15*60*1000:Math.max(30000,minutes*30000)
   console.log(name,'ready, local pages only')
   for(let i=1;;i++){
     await check()
     await Promise.all([report(markets,i),serve(kitchen,overview,i)])
     await check()
     console.log(name,seconds(),'s',JSON.stringify(counters))
     const due=start+i*interval
     if(due>=end||Date.now()>=end)break
     await delay(Math.max(0,due-Date.now()))
   }
   await delay(Math.max(0,end-Date.now()))
   await check()
   assert.ok(counters.refresh>=Math.max(1,Math.floor(minutes/60)))
   assert.equal(counters.orders,counters.reports)
   assert.equal(f.intents.size,counters.orders)
   assert.equal((await f.db.query('select count(*)::int n from coco.market_leads'))[0].n,1)
   assert.equal((await f.db.query('select count(*)::int n from coco.orders where stage=3'))[0].n,counters.orders)
   console.log('PASS',name,seconds(),'s',JSON.stringify(counters),'all tickets collected, all report retries deduplicated, zero external traffic')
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
