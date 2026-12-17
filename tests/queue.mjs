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
 const name=engine.name(),token=randomUUID()
 const profile=devices[engine===chromium?'Pixel 7':'iPhone 13']
 const p=await b.newPage({...profile,locale:'nb-NO',serviceWorkers:'block',
   viewport:engine===chromium?{width:360,height:740}:{width:320,height:568}})
 const problems=[]
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>problems.push(e.message))
 const o={num:1000000003,pickup:3,siteTest:true,status:0,truck:'taco',truckName:'COCO Taco',
   items:[{title:'Pollo Asado',qty:2,price:144,extras:[{name:'Guacamole'}],omit:['Løk']}],
   amount:288,smsOptIn:true,created:new Date().toISOString(),eta:15,
   queue:[[98,1],[1,2],[2,0],[3,0],[4,0],[5,0]]}
 let offline=false
 const shot=async id=>{
   await p.evaluate(()=>document.fonts.ready)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' overflow')
   await p.screenshot({fullPage:true,animations:'disabled',scale:'css',path:'.coco/office/'+name+'-line-'+id+'.png'})
 }
 try{
   await p.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.origin!==new URL(base).origin)return r.abort()
     if(url.pathname==='/api'){
       const {action,p}=req.postDataJSON()
       if(action==='catalog')return r.fulfill({json:{config:initial,rev:1,siteTest:true,online:true,sms:true}})
       if(action==='track'&&p.token===token&&p.withQueue===true){
         if(offline)return r.abort()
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
   assert.equal(await toggle.isVisible(),false)
   await shot('active')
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
   await expectCount('Klar til henting')
   assert.equal(await p.locator('.line-position:visible').count(),0)
   assert.equal(await mine.innerText(),'D003')
   assert.ok(!await p.locator('.customer-line').getByText('foran deg',{exact:false}).count())
   await shot('ready')
   // A staff undo returns this receipt to its original place.
   o.status=o.queue[2][1]=1
   await refresh()
   await expectCount('1 foran deg')
   o.siteTest=false
   o.queue=Array.from({length:301},(_,i)=>[i===288?3:1000+i,i===288?1:0])
   o.num=17
   await p.reload()
   await expectCount('288 foran deg')
   assert.equal(await mine.innerText(),'#003')
   assert.equal(await p.innerText('.line-position'),'Nr. 289 av 301')
   await toggle.click()
   assert.equal(await grid.count(),301)
   assert.equal(await p.locator('.line-grid bdi').last().innerText(),'#1300')
   await grid.last().scrollIntoViewIfNeeded()
   assert.ok(await toggle.evaluate(e=>e.getBoundingClientRect().top>=0))
   await toggle.click()
   assert.ok(await mine.evaluate(e=>e.getBoundingClientRect().top>=0&&e.getBoundingClientRect().bottom<=innerHeight))
   await toggle.click()
   await grid.last().scrollIntoViewIfNeeded()
   o.status=o.queue[288][1]=2
   await refresh()
   await expectCount('Klar til henting')
   assert.equal(await p.evaluate(()=>scrollY),0)
   assert.equal(await toggle.getAttribute('aria-expanded'),'false')
   assert.equal(await mine.innerText(),'#003')
   o.status=3
   delete o.queue
   await refresh()
   assert.equal(await p.locator('.customer-line').count(),0)
   assert.deepEqual(problems,[])
   console.log('PASS',name,'queue, live progress, parallel prep, ready, undo, receipt link, reload, offline, 301 tickets, privacy, RTL')
 }finally{await b.close()}
}
