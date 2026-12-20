// Real customer and staff JS + local Postgres. The only network handlers
// are the in-memory COCO route and files from this checkout.
import {chromium,webkit} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'

const home='https://local-site.invalid/street-duo/'
const supabase='https://test.invalid'
const site={supabase,api:supabase+'/functions/v1/coco',publishable:'sb_publishable_local_only'}
const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type'}
const output='.coco/kitchen-tools'
await mkdir(output,{recursive:true})
const engines={chromium,webkit}
for(const name of process.argv.length>2?process.argv.slice(2):Object.keys(engines)){
 const {f,rpc,api,contact}=await privateFixture({site:true})
 let browser,p
 try{
   await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
   const catalog=await rpc('catalog')
   const create=async()=>{
     const d={token:crypto.randomUUID(),rev:catalog.rev,truck:'taco',siteTest:true,
       items:[{id:'pollo',qty:2,omit:[0],extras:[0],note:'Uten løk på begge'}],
       cents:28800,name:'Nora',phone:contact,consent:true,payment:'cash'}
     await rpc('checkout',d,null)
     return d
   }
   const first=await create()
   const slip=(await rpc('queue',{station:'both',pages:[0,0,0],withCash:true})).cashWaiting[0]
   const o=await rpc('confirmCash',{id:slip.id,truck:'taco',pickup:slip.pickup,cents:28800})
   await create()
   const errors=[],traffic=[]
   let heldRead
   const holdRead=()=>{
     const {promise,resolve}=Promise.withResolvers()
     heldRead=promise
     return ()=>{heldRead=null;resolve()}
   }
   browser=await engines[name].launch({headless:true,...(name==='chromium'?{channel:'chrome'}:{})})
   const ctx=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
   ctx.setDefaultTimeout(9500)
   ctx.on('page',page=>page.on('pageerror',e=>{console.log('page',name,traffic.slice(-4),e.message,e.stack);errors.push(e.message)}))
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url()),auth=req.headers().authorization
     if(url.href===home+'state')return route.fulfill({contentType:'text/html',body:'Session'})
     if(url.href.startsWith(home)){
       const file=url.pathname.slice(new URL(home).pathname.length)||'index.html'
       if(file==='site.js')return route.fulfill({body:'window.COCO_SITE='+JSON.stringify(site),contentType:'application/javascript'})
       if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return route.fulfill({path:'street-duo/'+file})
     }
     if(url.href!==site.api)return route.abort()
     if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
     const {action,p}=req.postDataJSON()
     if(!['catalog','config','desk','shift','queue','ticketChange','removedTickets','clearStation','restoreStation','dismissCash','move','track','membership'].includes(action)){
       errors.push('unexpected action '+action)
       return route.abort()
     }
     const res=await api(action,p,auth==='Bearer local'?'boss':null)
     traffic.push([action,res.status])
     const json=await res.json()
     if(action==='queue'&&heldRead)await heldRead
     if(res.status>=400&&res.status!==409)console.log('response',action,res.status,json.message)
     return route.fulfill({headers,status:res.status,json})
   })
   p=await ctx.newPage()
   const tap=async action=>p.locator('[data-do="'+action+'"]:visible').first().click()
   const press=async action=>p.click('[data-te="'+action+'"]')
   const dialogClose=async()=>p.waitForSelector('dialog[open]',{state:'hidden'})
   const shot=async(id,view=p)=>{
     await view.evaluate(()=>document.fonts.ready)
     await view.screenshot({path:output+'/'+name+'-'+id+'.png',scale:'css'})
     const issues=await view.evaluate(()=>['html','body','dialog[open]','.te-panel','.ktools','.kbar','.ticket-copy','.ticket-actions','.ticket-top','.ticket','.lane','.kjump'].flatMap(s=>
       [...document.querySelectorAll(s)].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[s,e.scrollWidth,e.clientWidth])))
     assert.deepEqual(issues,[],name+' '+id+' overflow '+JSON.stringify(issues.slice(0,3)))
   }
   await p.goto(home+'state')
   await p.evaluate(()=>{
     localStorage.setItem('coco.session',JSON.stringify({flowId:'test',refresh_token:'none',access_token:'local',expires_at:Math.floor(Date.now()/1000)+3600}))
     localStorage.setItem('coco.staffLang',JSON.stringify('nb'))
   })
   await p.goto(home+'#manage')
   await p.waitForSelector('.shift-station')
   assert.equal(await p.innerText('.live-queue strong'),'1','Grey cash slip does not count as paid')
   assert.equal(await p.innerText('.shift-station .shift-waiting bdi'),'1')
   assert.equal(await p.innerText('.shift-station .shift-cash bdi'),'1')
   await shot('dashboard')
   await tap('addToMenu:gyros')
   await p.waitForSelector('#dishform')
   assert.equal(await p.inputValue('#dishform select[name=truck]'),'gyros')
   await tap('close')
   await p.evaluate(()=>replaceLang('fa'))
   await p.setViewportSize({width:320,height:650})
   await p.waitForSelector('[dir=rtl] .shift-station')
   await p.evaluate(()=>scrollTo(0,0))
   await shot('dashboard-rtl')
   await tap('focus:taco')
   await p.waitForSelector('.ticket')
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('coco.mode'))),'taco')
   await tap('moreKitchen');await tap('quit')
   await p.setViewportSize({width:360,height:740})
   await p.waitForSelector('.shift-station')
   await p.evaluate(()=>replaceLang('nb'))
   await p.waitForSelector('.shift-station')
   await tap('focus:both')
   await p.waitForSelector('.ticket')
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('coco.mode'))),'both')
   const edit=()=>tap('options:'+o.num)
   const move=i=>tap('move:'+o.num+':'+i)
   await p.waitForSelector('.ticket')
   await shot('start')
   if(!await p.isVisible('.kbar .find-ticket'))await tap('moreKitchen')
   await tap('findTicket')
   await p.fill('#find-code',String(slip.pickup))
   await p.press('#find-code','Enter')
   await p.waitForSelector('.ticket.located')
   await edit()
   await p.waitForSelector('#te-note')
   await p.fill('#te-note','Pakk separat <2> & 1')
   await p.check('.te-item input')
   await shot('edit')
   // While the server has accepted the note but the fresh ticket is still
   // in transit, the stale ticket must not invite a tap that does nothing.
   const resumeEdit=holdRead()
   try{
     await press('save')
     await dialogClose()
     assert.ok(await p.isDisabled('.ticket .nextstage'),'Start still active during note refresh')
     assert.ok(await p.isDisabled('.ticket .moreopt'))
     assert.equal(await p.innerText('#connection'),'Lagrer…')
   }finally{resumeEdit()}
   await p.waitForSelector('.ticket .prep-note')
   assert.equal(await p.locator('.ticket.located .prep-note').count(),1,'Keep the search highlight after editing')
   assert.ok(await p.isEnabled('.ticket .nextstage'))
   await tap('jump:-1')
   assert.equal(await p.innerText('.prep-note bdi'),'Pakk separat <2> & 1')
   assert.equal(await p.locator('.prep-line.packed').count(),1)
   await tap('moreKitchen')
   await tap('prepList')
   assert.equal(await p.locator('.te-group').count(),0)
   assert.match(await p.innerText('.te-summary'),/2 klargjort/)
   await tap('close')
   const resumeMove=holdRead()
   try{
     await move(0)
     await p.waitForSelector('#order-undo .reverse-order')
     assert.ok(await p.isDisabled('#order-undo .reverse-order'))
     assert.ok(await p.isDisabled('.ticket .nextstage'))
     assert.equal(traffic.filter(t=>t[0]==='move').length,1)
   }finally{resumeMove()}
   await p.waitForSelector('[data-ticket="'+o.num+'-1"]')
   assert.ok(await p.isEnabled('#order-undo .reverse-order'))
   await edit()
   await press('rewind')
   await press('confirm')
   await p.waitForSelector('[data-ticket="'+o.num+'-0"]')
   await edit()
   await press('remove')
   assert.ok(await p.isDisabled('[data-te=confirm]'))
   await p.selectOption('[name=reason]','duplicate')
   await shot('remove')
   await press('confirm')
   await dialogClose()
   await p.waitForSelector('.ticket',{state:'hidden'})
   const receipt=await ctx.newPage()
   await receipt.goto(home+'#receipt-'+first.token)
   await receipt.waitForSelector('.orderpaper[data-status="4"]')
   assert.match(await receipt.innerText('.orderpaper'),/Tatt ut av køen/i)
   assert.doesNotMatch(await receipt.innerText('.orderpaper'),/Pakk separat|Hentet/i)
   await shot('removed-customer',receipt)
   assert.equal(await receipt.locator('.new-order').count(),0)
   assert.equal(await receipt.locator('[data-do=refreshTicket]').count(),1)
   const sameTicket=await receipt.evaluate(()=>JSON.parse(localStorage.getItem('coco.receipt')))
   assert.equal(sameTicket.token,first.token)
   assert.deepEqual(Object.keys(sameTicket.point).sort(),['location','paid','removedAt','truck'])
   assert.ok(await receipt.evaluate(()=>receiptInterval()<=5000))
   await receipt.click('[data-do=finish]')
   await receipt.waitForSelector('.progresslink[href="#order"]')
   // A fresh server check on the landing page used to delete the shortcut.
   // Complete it on both sides of the reload, including WebKit.
   await receipt.waitForFunction(()=>lastReceiptCheck>0&&!polling)
   await receipt.reload()
   await receipt.waitForSelector('.progresslink[href="#order"]')
   await receipt.waitForFunction(()=>lastReceiptCheck>0&&!polling)
   await shot('return-removed',receipt)
   await receipt.click('.progresslink[href="#order"]')
   await receipt.waitForSelector('.orderpaper[data-status="4"]')
   await receipt.click('[data-do=refreshTicket]')
   await receipt.waitForSelector('[data-do=refreshTicket]:enabled')
   assert.equal(await receipt.evaluate(()=>JSON.parse(localStorage.getItem('coco.receipt')).point.removedAt),sameTicket.point.removedAt)
   await tap('moreKitchen')
   await shot('tools')
   await tap('removedTickets')
   await p.waitForSelector('.te-archived')
   await shot('archive')
   await p.click('.te-archived')
   await press('confirm')
   await p.waitForSelector('.ticket .prep-note')
   await receipt.waitForSelector('.orderpaper[data-status="0"]',{timeout:15000})
   assert.equal(await receipt.evaluate(()=>JSON.parse(localStorage.getItem('coco.receipt')).point.removedAt),undefined)
   assert.equal(await receipt.locator('.new-order').count(),1)
   await receipt.close()
   await p.click('.cash-number')
   await tap('dismissCash')
   await press('confirm')
   await p.waitForSelector('.cash-number',{state:'hidden'})
   assert.equal((await rpc('queue')).length,1)
   await edit()
   await p.fill('#te-note','stale')
   const [current]=await rpc('queue')
   await rpc('ticketChange',{operation:'prep',truck:'taco',num:o.num,from:0,revision:current.revision,note:'Other iPad',packed:[]})
   await press('save')
   await p.waitForSelector('.te-panel .err:not(:empty)')
   assert.ok(await p.isDisabled('[data-te=save]'))
   await tap('close')
   await p.waitForFunction(()=>document.querySelector('.prep-note')?.textContent.includes('Other iPad'))
   await tap('moreKitchen')
   await tap('adjust')
   await p.waitForSelector('#adjust')
   await p.click('.station-stock:visible button[value="20"]')
   await p.check('#adjust [name=pollo]')
   await shot('stock-filled')
   await p.selectOption('#adjust select','1')
   await p.click('.station-stock:visible button[value="10"]')
   await shot('stock')
   await p.click('#adjust button:not([type=button])')
   await dialogClose()
   const stock=(await rpc('catalog')).config
   assert.ok(stock.menu.find(x=>x.id==='pollo').sold)
   assert.equal(stock.trucks.filter(t=>!t.draft&&!t.archived)[0].eta,20)
   assert.equal(stock.trucks.filter(t=>!t.draft&&!t.archived)[1].eta,10)
   await tap('pause')
   await p.uncheck('#station-pause input[value="0"]')
   await shot('pause')
   await p.click('#station-pause button:not([type=button])')
   await dialogClose()
   assert.deepEqual((await rpc('catalog')).config.pause,['taco'])
   await tap('pause')
   await p.click('#station-pause [data-do=allOff]')
   await tap('close')
   assert.deepEqual((await rpc('catalog')).config.pause,['taco'])
   await tap('pause')
   await p.click('#station-pause [data-do=allOn]')
   await p.click('#station-pause button:not([type=button])')
   await dialogClose()
   assert.deepEqual((await rpc('catalog')).config.pause,[])
   // Use the same real RPC when hundreds of tickets are present. No mocks
   // for pagination, archive, control labels, filters or totals.
   await f.db.query(`insert into coco_site_test.orders
     (token,truck,channel,amount,state,num,paid,updated,snapshot,guest,locale,pickup_day,pickup_num,stage)
     select gen_random_uuid(),'taco','cash',12900,'paid',nextval('coco_site_test.pickup'),now(),now(),
     '{"siteTest":true,"truckName":"COCO Taco","eta":15,"items":[{"qty":1,"title":"Pollo Asado","extras":[],"omit":[]}]}',
     '','nb',current_date,i,i%3 from generate_series(3,656) i`)
   for(const [lang,width,height] of [['nb',360,740],['en',375,667],['fa',320,568],['en',740,360],['fa',820,1180],['nb',1180,820],['en',1600,900]]){
     await p.setViewportSize({width,height})
     await p.evaluate(l=>replaceLang(l),lang)
     await p.waitForFunction(l=>document.querySelector('.lanes.rush')?.dataset.language===l&&!!document.querySelector('.rush .ticket'),lang)
     assert.equal(await p.evaluate(()=>document.dir==='rtl'),lang==='fa')
     await shot('rush-'+lang+'-'+width)
     await tap('moreKitchen')
     await tap('prepList')
     await p.waitForSelector('.te-group')
     assert.equal(await p.locator('.te-group').count(),2)
     assert.equal(await p.locator('[data-part]').count(),5)
     assert.match(await p.innerText('.te-group:first-child'),/Other iPad/)
     assert.match(await p.innerText('.te-group:last-child'),/4×/)
     await shot('prep-'+lang+'-'+width)
     await p.click('[data-group-size="10"]')
     assert.equal(await p.locator('[data-part]').count(),10)
     await p.click('[data-group-stage="1"]')
     assert.equal(await p.locator('.te-group').count(),1)
     assert.match(await p.innerText('.te-group'),/10×/)
     await p.click('[data-group-stage="0"]')
     if(lang==='nb'&&width===360){
       // A second iPad can change the instructions while the cook reads.
       // Keep the list still, require a refresh and open the newer ticket.
       const [left]=(await rpc('queue')).filter(r=>r.num===o.num)
       await rpc('ticketChange',{operation:'prep',truck:'taco',num:o.num,from:0,revision:left.revision,note:'Pakk separat',packed:[]})
       await p.waitForSelector('[data-te=reload]')
       assert.ok(await p.isDisabled('[data-part="0"]'))
       await press('reload')
       assert.match(await p.innerText('.te-group:first-child'),/Pakk separat/)
       await rpc('ticketChange',{operation:'prep',truck:'taco',num:o.num,from:0,revision:left.revision+1,note:'Other iPad',packed:[]})
       await p.waitForSelector('[data-te=reload]')
       await press('reload')
     }
     await p.click('[data-part="0"]')
     await p.waitForSelector('#te-note')
     await shot('edit-'+lang+'-'+width)
     await tap('close')
     if(width===740){
       // Edit the last visible row of a deep page after rotating the phone.
       // A locator click can scroll an offscreen target back into view and
       // conceal a real missed tap. Verify the actual finger coordinates.
       await tap('findTicket')
       await p.fill('#find-code','654')
       await p.press('#find-code','Enter')
       const target=p.locator('.ticket.located')
       await target.locator('.moreopt').click()
       await p.fill('#te-note','Pack separately')
       await p.check('.te-item input')
       await press('save')
       await target.locator('.prep-note').waitFor()
       const next=target.locator('.nextstage')
       const point=()=>next.evaluate(b=>{
         const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
         return {x,y,available:!b.disabled&&b.contains(document.elementFromPoint(x,y))}
       })
       const first=await point()
       assert.ok(first.available,'Start must be reachable after saving')
       await p.waitForTimeout(350)
       assert.deepEqual(await point(),first,'Start moved after the editor closed')
       await p.touchscreen.tap(first.x,first.y)
       await target.waitFor({state:'detached'})
       await tap('undo')
       await p.waitForSelector('.ticket .prep-note')
       await tap('jump:-1')
       await p.waitForSelector('.lanes.rush.all-stages')
     }
     await tap('moreKitchen')
     await tap('clearStation')
     await press('0')
     await p.waitForSelector('[data-te=confirm]')
     assert.ok(await p.isDisabled('[data-te=confirm]'))
     await shot('clear-'+lang+'-'+width)
     if(width!==1600)await tap('close')
   }
   await p.check('.te-item input')
   await press('confirm')
   await p.waitForSelector('.ticket',{state:'hidden'})
   assert.equal((await rpc('queue')).length,0)
   assert.equal((await rpc('removedTickets')).rows.length,24)
   await p.setViewportSize({width:360,height:720})
   await tap('moreKitchen')
   await tap('removedTickets')
   await p.waitForSelector('.te-undo-group')
   assert.match(await p.innerText('.te-undo-group'),/655/)
   await shot('undo-clear')
   await press('group0')
   await press('confirm')
   await p.waitForSelector('.ticket')
   assert.equal((await rpc('queue')).length,655)
   assert.deepEqual(errors,[])
   assert.equal(traffic.filter(([action,code])=>action==='ticketChange'&&code===409).length,1)
   assert.equal(traffic.filter(([action,code])=>code>=400).length,1)
   console.log('PASS',name,'notes, packed dishes, return, remove, guest recovery, restore, cash, stale edit and 655 isolated orders across seven screens')
 }catch(e){
   if(p)await p.screenshot({path:output+'/'+name+'-failure.png',scale:'css'}).catch(()=>{})
   throw e
 }finally{
   await browser?.close()
   await f.close()
 }
}
