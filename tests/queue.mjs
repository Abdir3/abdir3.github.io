import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import {initial} from '../supabase/functions/coco/catalog.mjs'

// Synthetic responses at a reserved origin. This exercise never checks out,
// calls a hosted service, moves a kitchen ticket or requests a text.
const base='https://queue.invalid/street-duo/'
await mkdir('.coco/office',{recursive:true})
for(const engine of [chromium,webkit]){
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
 const name=engine.name(),token=randomUUID(),otherToken=randomUUID()
 const profile=devices[engine===chromium?'Pixel 7':'iPhone 13']
 const ctx=await b.newContext({...profile,locale:'nb-NO',serviceWorkers:'block',
   viewport:engine===chromium?{width:360,height:740}:{width:320,height:568}})
 const p=await ctx.newPage()
 const problems=[]
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>problems.push(e.message))
 const o={num:1000000003,pickup:3,siteTest:true,status:0,truck:'taco',truckName:'COCO Taco',
   items:[{title:'Pollo Asado',qty:2,price:144,extras:[{name:'Guacamole'}],omit:['Løk']}],
   amount:288,smsOptIn:true,created:new Date().toISOString(),eta:15,
   queue:[[98,1],[1,2],[2,0],[3,0],[4,0],[5,0]]}
 const other={...o,num:1000000011,truck:'crepe',truckName:'COCO Crêpe',queue:[[3,0]]}
 let offline=false
 const shot=async id=>{
   await p.evaluate(()=>document.fonts.ready)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' overflow')
   if(['active','long','english','ready','40k','collected'].includes(id)){
     assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),id+' needs vertical scrolling')
   }
   await p.screenshot({fullPage:true,animations:'disabled',scale:'css',path:'.coco/office/'+name+'-line-'+id+'.png'})
 }
 try{
   await ctx.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.origin!==new URL(base).origin)return r.abort()
     if(url.pathname==='/api'){
       const {action,p}=req.postDataJSON()
       if(action==='catalog')return r.fulfill({json:{config:initial,rev:1,siteTest:true,online:true,sms:true}})
       if(action==='track'&&p.token===otherToken&&p.withQueue===true)return r.fulfill({json:other})
       if(action==='track'&&p.token===token&&p.withQueue===true){
         if(offline)return r.abort()
         if(o.queue?.length>48){
           const rows=[...o.queue.filter(r=>r[1]<2),...o.queue.filter(r=>r[1]===2)]
           const index=rows.findIndex(([n])=>n===o.pickup),total=rows.length
           const start=p.queuePage>=0?Math.min(p.queuePage,Math.floor((total-1)/48))*48:Math.floor(index/48)*48
           return r.fulfill({json:{...o,queueWindow:{index,total,start,size:48,waiting:rows.filter(r=>r[1]<2).length},queue:rows.slice(start,start+48)}})
         }
         return r.fulfill({json:o})
       }
       problems.push('unexpected request '+action)
       return r.abort()
     }
     const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
     if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:"window.COCO_SITE={api:'/api'}"})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return r.fulfill({path:'street-duo/'+file})
     return r.abort()
   })
   await p.goto(base+'#receipt-'+token)
   const grid=p.locator('.line-grid li'),mine=p.locator('.line-grid [aria-current] bdi')
   const title=p.locator('.line-head [role=status]'),toggle=p.locator('.line-toggle')
   const refresh=async()=>p.evaluate(()=>track())
   const expectCount=async text=>p.waitForFunction(s=>document.querySelector('.line-head [role=status]')?.textContent===s,text)
   await expectCount('2 foran deg')
   assert.equal(await p.innerText('.line-position'),'Nr. 3 av 5')
   assert.equal(await mine.innerText(),'D003')
   assert.equal(await grid.count(),6)
   assert.deepEqual(await p.locator('.line-grid bdi').allTextContents(),['D098','D002','D003','D004','D005','D001'])
   assert.equal(await toggle.isVisible(),true)
   await shot('active')
   o.smsIssue=true
   await refresh()
   await p.waitForSelector('.sms-issue')
   assert.match(await p.innerText('.sms-issue'),/Følg bestillingen her/)
   o.smsIssue=false
   await refresh()
   assert.equal(await p.locator('.sms-issue').count(),0)
   await p.reload()
   await expectCount('2 foran deg')
   o.queue[0][1]=2
   // Our own ticket hasn't changed. A regular foreground poll should still update the count.
   await expectCount('1 foran deg')
   assert.equal(await p.innerText('.line-position'),'Nr. 2 av 4')
   o.queue[2][1]=2
   await refresh()
   await expectCount('Ingen foran deg')
   o.queue[2][1]=1
   await refresh()
   await expectCount('1 foran deg')
   o.queue=Array.from({length:18},(_,i)=>[i+1,i<2?1:i===8?2:0])
   await refresh()
   await expectCount('2 foran deg')
   assert.equal(await grid.count(),3)
   assert.equal(await mine.innerText(),'D003')
   assert.equal(await toggle.getAttribute('aria-expanded'),'false')
   await shot('long')
   await toggle.click()
   assert.equal(await grid.count(),18)
   assert.equal(await toggle.getAttribute('aria-expanded'),'true')
   o.queue[0][1]=2
   await refresh()
   await expectCount('1 foran deg')
   assert.equal(await grid.count(),18)
   o.status=o.queue[2][1]=1
   await refresh()
   assert.equal(await grid.count(),18)
   assert.equal(await mine.innerText(),'D003')
   assert.equal(await p.locator('.customer-line').getByText('D017').count(),1)
   assert.ok(!await p.evaluate(()=>JSON.stringify(localStorage).includes('D017')||JSON.stringify(localStorage).includes('queue')))
   await shot('open')
   await toggle.click()
   assert.equal(await grid.count(),3)
   offline=true
   await refresh()
   await p.waitForSelector('#pickup-gap')
   assert.equal(await title.isVisible(),false)
   offline=false
   await refresh()
   await title.waitFor()
   assert.equal(await p.locator('#pickup-gap').count(),0)
   o.queue.push([3,1])
   await refresh()
   assert.equal(await title.isVisible(),false,'Do not imply a position from ambiguous numbers')
   o.queue=o.queue.slice(0,6)
   await refresh()
   await title.waitFor()
   await p.selectOption('[data-lang]','en')
   await expectCount('1 order ahead')
   assert.equal(await p.innerText('.line-position'),'2 of 5')
   await shot('english')
   await p.selectOption('[data-lang]','fa')
   await p.waitForSelector('html[dir=rtl] .line-toggle')
   await toggle.click()
   await p.waitForSelector('html[dir=rtl] .line-grid')
   assert.match(await title.innerText(),/۱ سفارش/)
   assert.equal(await mine.innerText(),'D003')
   assert.ok(await p.evaluate(()=>{
     const cells=document.querySelectorAll('.line-grid li')
     return cells[0].getBoundingClientRect().x>cells[1].getBoundingClientRect().x
   }))
   await shot('rtl')
   await p.selectOption('[data-lang]','nb')
   await expectCount('1 foran deg')
   o.status=o.queue[2][1]=2
   await refresh()
   await expectCount('Markert som klar')
   assert.doesNotMatch(await p.innerText('.customer-line'),/til henting/i)
   assert.match(await p.innerText('#show-pickup'),/Vis ordrenummer/)
   assert.equal(await p.locator('.line-position:visible').count(),0)
   assert.equal(await mine.innerText(),'D003')
   assert.ok(!await p.locator('.customer-line').getByText('foran deg',{exact:false}).count())
   await shot('ready')
   await p.click('#show-pickup')
   await p.waitForSelector('dialog.pickup-pass[open]')
   assert.equal(await p.innerText('.pass-face strong'),'D003')
   assert.equal(await p.innerText('.pass-face p'),'Ingen mat utleveres')
   await p.waitForFunction(()=>{const r=document.querySelector('.pickup-pass').getBoundingClientRect();return r.width>=innerWidth-1&&r.height>=innerHeight-1&&Math.abs(r.y)<2})
   await shot('pass')
   // A staff undo returns this receipt to its original place.
   o.status=o.queue[2][1]=1
   await refresh()
   await expectCount('1 foran deg')
   assert.equal(await p.locator('dialog.pickup-pass[open]').count(),0)
   o.siteTest=false
   o.kitchenStale=true
   await refresh()
   await p.waitForSelector('.pickup-eta.outdated')
   assert.equal(await p.locator('.customer-line:visible').count(),0)
   o.kitchenStale=false
   o.created=new Date(Date.now()-45*60e3).toISOString()
   await refresh()
   await p.waitForSelector('.pickup-eta:not(.outdated)')
   assert.match(await p.innerText('.pickup-eta'),/lengre tid/)
   o.queue=Array.from({length:301},(_,i)=>[i===288?3:1000+i,i===288?1:0])
   o.num=17
   await p.reload()
   await expectCount('288 foran deg')
   assert.equal(await mine.innerText(),'#003')
   assert.equal(await p.innerText('.line-position'),'Nr. 289 av 301')
   await toggle.click()
   assert.equal(await grid.count(),13)
   assert.equal(await p.innerText('.line-pages strong'),'Side 7 / 7')
   assert.equal(await p.locator('.line-grid bdi').last().innerText(),'#1300')
   await p.getByRole('button',{name:'Først',exact:true}).click()
   await p.waitForFunction(()=>document.querySelector('.line-pages strong')?.textContent==='Side 1 / 7')
   assert.equal(await grid.count(),48)
   assert.equal(await mine.count(),0)
   assert.equal(await p.innerText('.line-position'),'Nr. 289 av 301')
   await p.getByRole('button',{name:'Neste side'}).click()
   await p.waitForFunction(()=>document.querySelector('.line-pages strong')?.textContent==='Side 2 / 7')
   await grid.last().scrollIntoViewIfNeeded()
   assert.ok(await toggle.evaluate(e=>e.getBoundingClientRect().top>=0))
   await toggle.click()
   await mine.waitFor({state:'attached'})
   assert.ok(await title.evaluate(e=>e.getBoundingClientRect().top>=0&&e.getBoundingClientRect().bottom<=innerHeight))
   await toggle.click()
   await grid.last().scrollIntoViewIfNeeded()
   o.status=o.queue[288][1]=2
   await refresh()
   await expectCount('Klar til henting')
   assert.equal(await p.evaluate(()=>scrollY),0)
   assert.equal(await toggle.getAttribute('aria-expanded'),'false')
   assert.equal(await mine.innerText(),'#003')
   await p.click('#show-pickup')
   await p.waitForSelector('dialog.pickup-pass[open]')
   assert.match(await p.innerText('#show-pickup'),/Vis hentenummer/)
   assert.equal(await p.innerText('.pass-face p'),'Vis dette nummeret ved henting')
   offline=true
   await refresh()
   assert.equal(await p.locator('dialog.pickup-pass[open]').count(),0)
   assert.ok(!(await p.locator('#show-pickup').isVisible()))
   offline=false
   await refresh()
   await p.waitForSelector('#show-pickup')
   o.status=0;o.pickup=40000;o.siteTest=true;o.num=40000
   o.queue=Array.from({length:40000},(_,i)=>[i+1,0])
   await p.reload()
   await p.waitForFunction(()=>document.querySelector('.line-position')?.textContent.replace(/\s/g,'')==='Nr.40000av40000')
   assert.equal(await mine.innerText(),'D40000')
   await shot('40k')
   await toggle.click()
   assert.equal(await p.innerText('.line-pages strong'),'Side 834 / 834')
   await p.getByRole('button',{name:'Først',exact:true}).click()
   await p.waitForFunction(()=>document.querySelector('.line-pages strong')?.textContent==='Side 1 / 834')
   assert.equal(await p.innerText('.line-grid li:first-child bdi'),'D001')
   await p.getByRole('button',{name:'Min ordre',exact:true}).click()
   await mine.waitFor({state:'attached'})
   assert.ok(await grid.count()<=48)
   assert.ok(await p.locator('.line-grid bdi').evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)))
   await shot('40k-open')
   o.status=o.queue.at(-1)[1]=2
   await refresh()
   await p.click('#show-pickup')
   await p.waitForSelector('dialog.pickup-pass[open]')
   assert.ok(await p.locator('.pass-face strong').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await shot('40k-pass')
   o.status=3
   delete o.queue
   await refresh()
   assert.equal(await p.locator('.customer-line').count(),0)
   assert.equal(await p.locator('dialog.pickup-pass[open]').count(),0)
   assert.equal(await p.evaluate(()=>receiptInterval()),1500)
   assert.equal(await p.locator('#show-pickup,.pickup-note,.sms-tip,.pickup-eta').count(),0)
   await shot('collected')
   // A group can keep different trucks' tickets open on the same phone.
   // Both trucks issued 003. Neither an older poll nor a kitchen correction
   // should switch the primary receipt or lose the reinstated number.
   o.status=2;o.pickup=3;o.queue=[[3,2]]
   await refresh()
   await p.waitForSelector('#show-pickup')
   const second=await ctx.newPage()
   second.on('pageerror',e=>problems.push(e.message))
   await second.goto(base+'#receipt-'+otherToken)
   await second.waitForSelector('.other-ticket')
   const saved=()=>second.evaluate(()=>JSON.parse(localStorage.getItem('coco.receipt')))
   const checkBoth=async()=>{
     const data=await saved()
     assert.equal(data.token,otherToken,'Keep the latest purchase primary')
     assert.equal(data.others?.[0]?.token,token,'The kitchen put the older order back')
     assert.equal(data.others.length,1)
     await second.waitForSelector('.other-ticket',{timeout:5100})
     assert.match(await second.innerText('.other-ticket'),/D003[\s\S]*COCO Taco/)
   }
   await checkBoth()
   o.status=3;delete o.queue
   await refresh()
   await p.waitForSelector('.orderpaper[data-status="3"]')
   await second.waitForSelector('.other-ticket',{state:'detached',timeout:5100})
   o.status=2;o.queue=[[3,2]]
   await refresh()
   await p.waitForSelector('#show-pickup')
   await checkBoth()
   o.status=4;o.removed=true;delete o.queue
   await refresh()
   await p.waitForSelector('.orderpaper[data-status="4"]')
   await checkBoth()
   assert.ok(Number.isFinite((await saved()).others[0].point.removedAt))
   o.status=1;o.queue=[[3,1]];delete o.removed
   await refresh()
   await p.waitForSelector('.orderpaper[data-status="1"]')
   assert.equal((await saved()).others[0].point.removedAt,undefined)
   await p.close()
   offline=true
   const reopened=await ctx.newPage()
   reopened.on('pageerror',e=>problems.push(e.message))
   await reopened.goto(base+'#receipt-'+token)
   await reopened.waitForSelector('#pickup-gap',{timeout:7000})
   assert.match(await reopened.innerText('#pickup-gap .tickethead'),/D003[\s\S]*COCO Taco/)
   assert.equal((await saved()).token,otherToken)
   await reopened.close()
   offline=false
   await second.reload()
   await checkBoth()
   await second.click('.other-ticket')
   await second.waitForSelector('.orderpaper[data-status="1"]')
   assert.equal((await saved()).token,token)
   assert.match(await second.innerText('.other-ticket'),/D003[\s\S]*COCO Crêpe/)
   console.log('PASS',name,'two tabs with the same pickup code, undo, removal and recovery without losing the newer receipt')
   assert.deepEqual(problems,[])
   console.log('PASS',name,'queue, live progress, parallel prep, ready, undo, receipt link, reload, offline, 301 and 40,000 tickets, failed SMS, privacy, RTL')
 }finally{await b.close()}
}
