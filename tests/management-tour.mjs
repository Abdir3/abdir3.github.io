// Visit every real management panel with an isolated backend, no remote
// requests. Check reachability above the sticky navigation at phone widths.
import {office} from './office-fixture.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

for(const engine of ['chromium','webkit'])await office(engine,48883,async({p,url,op,snap,model,tap,local})=>{
 const small=engine==='webkit'
 await p.setViewportSize(small?{width:320,height:568}:{width:360,height:740})
 p.setDefaultTimeout(13000)
 const requests=[]
 p.on('request',r=>{if(r.url()===local+'api'&&r.method()==='POST')requests.push(r.postDataJSON().action)})
 const officeDay=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'})
 for(let n=0;n<28;n++)await op('save',{id:crypto.randomUUID(),kind:'entry',data:{
   kind:n%2?'in':'out',label:n?'Local entry '+n:'  =1+1',date:officeDay,truck:n%2?'taco':'crepe',
   market:'Akerselva · Oslo',currency:n===27?'SEK':'NOK',amount:'129.50'}})
 await op('save',{id:crypto.randomUUID(),kind:'booking',data:{date:'2030-07-20',event:'Bryllup',location:'Nesodden',status:'new',truck:'taco',guests:60}})
 const coverage=new Set(),errors=[]
 p.on('response',r=>{if(r.url()===local+'api'&&!r.ok())errors.push(r.status())})
 const safe=async(selector,key)=>{
   const item=p.locator(selector+':visible').last()
   await item.waitFor()
   await item.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
   const issue=await item.evaluate(el=>{
     const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
     const hit=document.elementFromPoint(x,y)
     return [document.documentElement.scrollWidth-innerWidth,
        !hit||!(el.contains(hit)||hit===el)?hit?.className||'outside view':'',r.width,r.height]
   })
   assert.ok(issue[0]<=1&&!issue[1]&&issue[2]>15&&issue[3]>20,key+': '+issue.join(' / '))
 }
 const stop=async(lang,key,selector)=>{
   if(key!=='overview')await tap('section:'+key)
   await p.waitForSelector(selector)
   assert.equal(await p.locator('html').getAttribute('lang'),lang)
   assert.equal(await p.evaluate(()=>document.dir),lang==='fa'?'rtl':'ltr')
   assert.ok(!/\bundefined\b|\bNaN\b|\[object Object\]/.test(await p.innerText('#app')),key+' invalid copy')
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' overflow')
   coverage.add(key+'-'+lang)
 }
 const bookReady=async()=>{
   await p.waitForSelector('#finance-ledger:not([aria-busy=true])')
   await p.evaluate(()=>document.fonts.ready)
 }
 await p.goto(url)
 await p.waitForSelector('.shift-grid')
 for(const lang of ['nb','en','fa']){
   await p.selectOption('[data-lang]',lang)
   await p.waitForSelector('html[lang='+lang+'] .shift-grid')
   await stop(lang,'overview','.shift-now')
   await safe('.easy-edits button','overview bottom')
   await stop(lang,'menu','.menu-board')
   await safe('.dish-open','last dish')
   await tap('edit:pollo')
   await p.waitForSelector('#dishform')
   await safe('#dishform button[type=submit],#dishform button:not([type])','dish editor')
   await tap('close')
   await stop(lang,'markets','.atlas')
   if(await p.locator('.sky-desk').count())await tap('atlasMode:list')
   await p.waitForSelector('.atlas-list')
   await safe('.market-line','market list')
   await stop(lang,'finance','#finance-ledger')
   await bookReady()
   assert.equal(await p.locator('.ledger-entry').count(),24)
   await safe('.ledger-pages button:not(:disabled)','ledger pages')
   await tap('ledgerPage:1')
   await p.waitForFunction(()=>document.querySelectorAll('.ledger-entry').length===3)
   await snap('tour-'+lang+'-ledger')
   await tap('ledgerPage:0')
   await p.waitForFunction(()=>document.querySelectorAll('.ledger-entry').length===24)
   if(lang==='nb'){
     const [download]=await Promise.all([p.waitForEvent('download'),tap('csv')])
     const body=await readFile(await download.path(),'utf8')
     assert.equal(body.trim().split(/\r?\n/).length,28,'CSV must include entries beyond visible page')
     assert.ok(body.includes("\"'  =1+1\""),'spreadsheet formula must stay plain text')
   }
   await p.selectOption('[name=cur]','SEK')
   await p.waitForFunction(()=>document.querySelectorAll('.ledger-entry').length===1)
   await p.selectOption('[name=ft]','crepe')
   await p.waitForSelector('#finance-ledger .empty')
   await p.selectOption('[name=ft]','both')
   await p.waitForFunction(()=>document.querySelectorAll('.ledger-entry').length===1)
   await p.selectOption('[name=cur]','NOK')
   await p.waitForFunction(()=>document.querySelectorAll('.ledger-entry').length===24)
   await tap('entry')
   await p.waitForSelector('#entryform')
   await tap('close')
   await stop(lang,'trucks','[data-do="truckEdit:new"]')
   await safe('#panel [data-do^="truckEdit:"]','last truck')
   await tap('truckEdit:taco')
   await p.waitForSelector('dialog[open] input[name=name]')
   await tap('close')
   await stop(lang,'bookings','[data-do="record:booking"]')
   assert.match(await p.innerText('#panel'),/Bryllup/)
   await tap('record:booking')
   await p.waitForSelector('dialog[open] input[name=event]')
   await tap('close')
   await stop(lang,'qr','#qr')
   await p.selectOption('[name=destination]',{label:'COCO Taco'})
   await p.waitForSelector('#target[href*="menu-taco"]')
   await p.waitForSelector('#download[href]')
   await safe('#download-pdf','QR PDF')
   await stop(lang,'settings','#settings')
   await safe('#panel [data-do=webCopy]','settings bottom')
   await snap('tour-'+lang+'-settings')
   await tap('profile')
   await p.waitForSelector('#market-profile')
   await tap('close')
   await tap('section:overview')
   await p.waitForSelector('.shift-grid')
   console.log('PASS',model,lang,'all eight management tabs, editors, paged finance, filters, QR destination and action visibility')
 }
 assert.equal(coverage.size,24)
 assert.deepEqual(errors,[])
 assert.ok(!requests.some(a=>['queue','checkout','move','refund','marketSearch','letterSend','config','save'].includes(a)),requests)
})
