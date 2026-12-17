// Every request is intercepted. Real deployed services are never contacted.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'

const base='https://abdir3.github.io/street-duo/'
const act=(p,id)=>p.locator('[data-do="'+id+'"]:visible').first().click()
const report=async(p,suffix)=>{
 await p.evaluate(()=>document.fonts.ready)
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),suffix+' overflow')
 await p.screenshot({path:'.coco/office/'+suffix+'.png',scale:'css',fullPage:true,animations:'disabled'})
}
await mkdir('.coco/office',{recursive:true})
for(const engine of [chromium,webkit]){
 const name=engine.name(),profile=devices[engine===chromium?'Pixel 7':'iPhone 13']
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
 const s=await privateFixture({site:true})
 const {f,shop,contact}=s
 let drop=false
 const issues=[],calls=[]
 const page=async (staff=false)=>{
   const ctx=await b.newContext({...profile,locale:'nb-NO',serviceWorkers:'block',
      viewport:engine===webkit?{width:320,height:568}:{width:360,height:740}})
   ctx.setDefaultTimeout(9000)
   ctx.on('page',p=>p.on('pageerror',e=>issues.push(e.message)))
   if(staff)await ctx.addInitScript(()=>{
     if(location.origin!=='https://abdir3.github.io')return
     localStorage.setItem('coco.session',JSON.stringify({access_token:'boss',expires_at:Date.now()/1000+3600}))
   })
   await ctx.route('**/*',async r=>{
     const req=r.request(),url=new URL(req.url())
     if(url.href===new URL('/api',base).href){
       const {action,p}=req.postDataJSON()
       calls.push(action)
       const role=req.headers().authorization==='Bearer boss'?'boss':null
       const result=await s.api(action,p,role)
       const json=await result.json()
       if(action==='confirmTest'&&drop){drop=false;return r.abort()}
       return r.fulfill({status:result.status,json})
     }
     if(!url.href.startsWith(base)){issues.push(url.origin);return r.abort()}
     const file=url.pathname.slice(new URL(base).pathname.length)||'index.html'
     if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:`window.COCO_SITE={publicUrl:'${base}',api:'/api'}`})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return r.fulfill({path:'street-duo/'+file})
     return r.abort()
   })
   return ctx.newPage()
 }
 try{
   await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
   const p=await page()
   await p.goto(base+'#menu-taco')
   await act(p,'dish:pollo')
   await p.check('#buildmeal [name=omit][value="0"]')
   await p.check('#buildmeal [name=extras][value="0"]')
   await act(p,'quantity:1')
   await p.click('#buildmeal .paybtn')
   await p.waitForSelector('#guest')
   assert.equal(await p.locator('[data-do=confirmDemo]').count(),0)
   const phone=p.locator('#guest [name=phone]'),sms=p.locator('#guest [name=sms]')
   assert.ok(await phone.evaluate(e=>e.required))
   assert.ok(!await sms.isChecked())
   await p.fill('#guest [name=name]','Nora')
   await phone.fill('')
   await p.click('#guest .paybtn')
   await phone.fill('+47 1234')
   await p.click('#guest .paybtn')
   await p.waitForSelector('#guest .err:not(:empty)')
   assert.equal(f.intents.size,0)
   await phone.fill('+47 90 00 00 01')
   await sms.check()
   await p.click('#guest .paybtn')
   await p.waitForFunction(()=>document.querySelector('#guest .err')?.textContent.includes('test-SMS')||document.querySelector('#guest .err')?.textContent.includes('Test-SMS'))
   assert.equal(f.intents.size,0)
   await phone.fill('+47 '+contact)
   assert.ok(!await sms.isChecked())
   await sms.check()
   await act(p,'more:0')
   await act(p,'less:0')
   await p.waitForSelector('#guest .paybtn:enabled')
   assert.equal(await phone.inputValue(),'+47 '+contact)
   assert.ok(await sms.isChecked())
   await report(p,name+'-site-test-phone')
   await p.click('#guest .paybtn')
   await p.waitForSelector('#test-pay:enabled')
   assert.equal(await p.locator('#card,iframe').count(),0)
   assert.equal(f.latest().amount,28800)
   assert.equal(s.confirmations.size,0)
   assert.ok(!await p.evaluate(v=>JSON.stringify(localStorage).includes(v),contact))
   await p.reload()
   await p.waitForSelector('#test-pay:enabled')
   assert.equal(f.intents.size,1)
   assert.equal(s.confirmations.size,0)
   await report(p,name+'-site-test-pay')
   drop=true
   await p.click('#test-pay')
   await p.waitForSelector('#awaiting-payment')
   await p.waitForFunction(()=>!document.querySelector('#test-pay'))
   for(let i=0;i<50&&!s.confirmations.size;i++)await p.waitForTimeout(50)
   assert.equal(s.confirmations.size,1)
   assert.equal(f.latest().status,'succeeded')
   assert.equal(f.messages.length,0)
   assert.equal((await s.signed('succeeded')).status,200)
   await shop.work()
   await s.delivered(0)
   await p.waitForSelector('.tickethead strong')
   assert.equal(await p.innerText('.tickethead strong'),'D001')
   assert.equal(calls.filter(a=>a==='confirmTest').length,1)
   assert.equal(f.messages.length,1)
   assert.ok(await p.locator('.sms-tip').isVisible())
   await report(p,name+'-site-test-accepted')
   const k=await page(true),wall=await page()
   await k.goto(base+'#kitchen')
   const [ticket]=await s.rpc('queue')
   assert.equal(ticket.items[0].qty,2)
   assert.equal(ticket.items[0].omit[0],'Løk')
   assert.equal(ticket.items[0].extras[0].name,'Guacamole')
   await k.waitForSelector('.ticket-top .num')
   assert.equal(await k.innerText('.ticket-top .num'),'D001')
   assert.ok(!(await k.innerText('#app')).includes(contact))
   await report(k,name+'-site-test-kitchen')
   for(const stage of [0,1]){
     if(stage===1)await act(k,'jump:1')
     await act(k,'move:'+ticket.num+':'+stage)
     await k.waitForSelector('[data-do="move:'+ticket.num+':'+(stage+1)+'"]',{state:'attached'})
   }
   await shop.work()
   assert.equal(f.messages.length,2)
   await s.delivered(1)
   await wall.goto(base+'#display')
   await wall.waitForFunction(()=>document.body.textContent.includes('D001'))
   await p.waitForSelector('.orderpaper.done')
   const receipt=await page()
   const href=f.messages[0].Body.split(' ').at(-1)
   await receipt.goto(href)
   await receipt.waitForSelector('.orderpaper.done')
   assert.equal(await receipt.innerText('.tickethead strong'),'D001')
   await act(k,'jump:2')
   await act(k,'move:'+ticket.num+':2')
   await k.waitForSelector('.pickup-badge')
   await report(k,name+'-site-test-delivered')
   assert.equal((await s.rpc('queue')).length,0)
   assert.deepEqual((await s.rpc('desk')).sales,[])
   console.log('PASS',name,'D order · required mobile, extras, wrong SMS number, retry, dropped response, signed payment, kitchen, two SMS fixtures, receipt link, display')
   const q=await page()
   await q.goto(base+'#menu-crepe')
   await act(q,'dish:berry')
   await q.click('#buildmeal .paybtn')
   await q.waitForSelector('#guest')
   for(const language of ['en','fa']){
     await q.selectOption('[data-lang]',language)
     await q.waitForSelector('#guest')
     await report(q,name+'-site-test-'+language)
   }
   await q.fill('#guest [name=name]','آوا')
   await q.fill('#guest [name=phone]','۹۰۰۰۰۰۰۱')
   await q.click('#guest .paybtn')
   await q.waitForSelector('#test-pay:enabled')
   await report(q,name+'-site-test-rtl')
   await act(q,'abandon')
   await q.waitForSelector('#guest')
   await q.fill('#guest [name=name]','آوا')
   await q.fill('#guest [name=phone]','۹۰۰۰۰۰۰۱')
   await q.click('#guest .paybtn')
   await q.click('#test-pay:enabled')
   for(let i=0;i<50&&f.latest().status!=='succeeded';i++)await q.waitForTimeout(50)
   assert.equal(f.latest().status,'succeeded')
   assert.equal((await s.signed('succeeded')).status,200)
   await shop.work()
   await q.waitForSelector('.tickethead strong')
   assert.equal(await q.innerText('.tickethead strong'),'D001')
   assert.equal(f.messages.length,2)
   assert.equal(s.confirmations.size,2)
   assert.deepEqual(issues,[])
   console.log('PASS',name,'crêpe web-only, cancel and reorder, no SMS, Norwegian / English / Persian, small screens')
 }finally{await b.close();await f.close()}
}
