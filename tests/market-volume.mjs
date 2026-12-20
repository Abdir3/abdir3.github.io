// Many reports without network traffic. 16 deliveries, 1,600 distinct future
// venues, 16 retries. Each phone runs its own ephemeral store and signing key.
import assert from 'node:assert/strict'
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto'
import {office} from './office-fixture.mjs'
import {reviewed} from '../supabase/functions/coco/sources.mjs'

const day=new Date().toISOString().slice(0,10)
const destinations=[
 ['Oslo','NO',59.91,10.75],['Bergen','NO',60.39,5.32],
 ['Stockholm','SE',59.33,18.07],['Göteborg','SE',57.71,11.97],
 ['Tromsø','NO',69.65,18.96],['Umeå','SE',63.83,20.26],
 ['Malmö','SE',55.6,13],['Kristiansand','NO',58.15,8]
]
const markets=n=>{
 const [city,country,y,x]=destinations[n%destinations.length]
 const date=new Date(Date.UTC(2035,0,1+(n%330))).toISOString().slice(0,10)
 return {title:'Fjordmarked nr. '+String(n).padStart(4,'0'),country,
    location:'Festivalplassen '+n+', '+city,lat:y+(n%11)*0.001,lng:x+(n%13)*0.001,
    source:'https://festival.example.invalid/e/'+n,mapSource:'https://map.example.invalid/point/'+n,
    date,checked:day,terms:'Oppmøte tidlig. '+('Strøm og vann er tilgjengelig. '.repeat(5)),
    requirements:'Strøm og plass',fee:'500 '+(country==='SE'?'SEK':'NOK'),applicationState:'open'}
}
const rows=1600,curated=reviewed.filter(v=>v.end>=day).length
for(const browser of ['chromium','webkit']){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const reportKey=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64')
 await office(browser,48836,async({p,tap,op,url,local,model})=>{
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(20000)
   await p.setViewportSize(browser==='webkit'?{width:320,height:568}:{width:360,height:740})
   const started=performance.now(),ids=[]
   for(let base=0;base<rows;base+=100){
     const id=randomUUID()
     ids.push(id)
     const payload={id,createdAt:new Date().toISOString(),summary:'Local batch '+base,
       items:Array.from({length:100},(_,i)=>markets(base+i))}
     const body=JSON.stringify(payload),time=String(Math.floor(Date.now()/1000))
     const signature=sign(null,Buffer.from('COCO-MARKETS-1\n'+time+'\n'+body),privateKey).toString('base64')
     const deliver=async()=>{
       const response=await fetch(local+'api/market-reports',{method:'POST',body,headers:{
           'Content-Type':'application/json','X-Coco-Time':time,'X-Coco-Signature':signature}})
       assert.equal(response.status,200)
       return response.json()
     }
     const res=await deliver()
     assert.equal(res.accepted,100)
     assert.equal(res.added,100)
     assert.equal((await deliver()).duplicate,true)
   }
   const sent=performance.now()
   const stats=await op('desk',{section:'overview'})
   const inbox=await op('desk',{section:'markets',marketIndex:true})
   const bytes=Buffer.byteLength(JSON.stringify(inbox))
   const found=inbox.leads.filter(r=>r.data.title.startsWith('Fjordmarked nr.')).length
   console.log(model,'signed batches and retries',ids.length,'in',Math.round(sent-started),'ms. Overview',stats.stats.research.added,'leads',found,'of',rows,'payload',bytes)
   assert.equal(stats.stats.research.added,rows)
   assert.equal(inbox.reports.length,12)
   const legacy=await op('desk',{section:'markets'})
   assert.equal(legacy.leads.length,rows+curated)
   assert.ok(legacy.leads.some(r=>r.data.requirements==='Strøm og plass'))
   const refresh=await op('marketFeed',{marketIndex:true,force:true})
   assert.deepEqual(refresh.leads,inbox.leads)
   assert.ok(bytes<Buffer.byteLength(JSON.stringify(legacy)))
   assert.equal(Object.keys(inbox.marketWeek).length,rows)
   assert.equal((await op('olderReports',{before:inbox.reports.at(-1).id})).at(-1).id,ids[0])
   await p.goto(url)
   await p.waitForSelector('.workspace')
   await p.selectOption('[data-lang]','en')
   await p.waitForSelector('.shift-reports')
   const open=performance.now()
   await tap('shiftReports')
   await p.waitForSelector('.feed-home',{timeout:40000})
   await p.waitForSelector('.sky-ready',{timeout:40000})
   const map=performance.now()
   const rail=await p.locator('.sky-ticket').count()
   await tap('olderReports:'+inbox.reports.at(-1).id)
   await p.waitForSelector('[data-do="readReport:'+ids[0]+'"]')
   await tap('close')
   await tap('moreStops')
   assert.ok(await p.locator('.sky-ticket').count()>rail)
   await tap('grok')
   const beforeList=performance.now()
   await tap('reportWeek')
   await p.waitForSelector('.market-line',{timeout:40000})
   const list=performance.now()
   const rendered=await p.locator('.market-line').count()
   console.log(model,'map ms',Math.round(map-open),'timeline cards',rail,'list ms',Math.round(list-beforeList),'visible results',rendered)
   assert.equal(found,rows,'no earlier upcoming dates may silently disappear from the map')
   assert.equal(inbox.leads.length,rows+curated)
   assert.ok(bytes<rows*600,'index should omit long notes and external links')
   assert.ok(inbox.leads.some(r=>r.brief&&!r.data.terms&&!r.data.apply&&!r.data.source))
   assert.ok(rail>0&&rail<=60)
   assert.ok(rendered>0&&rendered<=60)
   // Limit the visible list to verified truck access without losing
   // the total of this week's calls or the original order on return.
   const openCount=p.locator('[data-do="calls:open"]')
   const top=await p.locator('.market-line').first().getAttribute('data-do')
   assert.equal(await openCount.getAttribute('aria-label'),'Open calls · '+rows)
   await tap('calls:trucks')
   assert.equal(await p.locator('.market-line').count(),0)
   assert.equal(await openCount.getAttribute('aria-label'),'Open calls · '+rows)
   await tap('calls:trucks')
   assert.equal(await p.locator('.market-line').first().getAttribute('data-do'),top)
   await tap('moreMarkets')
   assert.ok(await p.locator('.market-line').count()>rendered)
   const earliest=inbox.leads.find(r=>r.data.title===markets(0).title)
   const latest=inbox.leads.find(r=>r.data.title===markets(rows-1).title)
   const search=async r=>{
      await p.fill('#town-search',r.data.title)
      await tap('seekMarket:'+r.id)
   }
   // A slow response to a closed dialog must not replace another event.
   // A failed detail call must not expose editing of a partial record.
   const paused=Promise.withResolvers(),startedFetch=Promise.withResolvers()
   let attempts=0
   await p.route(local+'api',async route=>{
      const data=route.request().postDataJSON()
      if(data?.action==='marketLead'){
        assert.ok(route.request().headers().authorization?.startsWith('Bearer '))
        attempts++
        if(attempts===1){
          startedFetch.resolve()
          await paused.promise
        }else if(attempts===2)return route.fulfill({status:503,json:{message:'offline'}})
      }
      return route.continue()
   })
   const other=inbox.leads.find(r=>r.data.title===markets(1).title)
   await search(other)
   await p.waitForSelector('.fetch-market')
   await startedFetch.promise
   await tap('close')
   await search(earliest)
   await p.waitForSelector('dialog [data-do="place:'+earliest.id+'"]')
   assert.equal(await p.locator('dialog [data-do^="editMarket:"]').count(),0)
   await p.click('dialog [data-do="place:'+earliest.id+'"]')
   await p.waitForSelector('.market-view h3')
   const firstResponse=p.waitForResponse(response=>response.url()===local+'api'&&response.request().postDataJSON()?.p?.id===other.id)
   paused.resolve()
   await firstResponse
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
   assert.equal(attempts,3)
   assert.equal(await p.innerText('.market-view h3'),earliest.data.title)
   assert.ok((await p.innerText('.market-view')).includes('Strøm og plass'))
   await tap('reportPin:'+earliest.id)
   await p.waitForSelector('.sky-ready')
   await p.waitForSelector('.sky-focus')
   assert.ok((await p.innerText('.sky-description')).includes(earliest.data.title))
   await search(latest)
   await p.waitForFunction(title=>document.querySelector('.sky-description')?.textContent.includes(title),latest.data.title)
   await p.click('.sky-description')
   await p.waitForSelector('.market-view')
   assert.equal(await p.innerText('.market-view h3'),latest.data.title)
   await tap('editMarket:'+latest.id)
   assert.equal(await p.inputValue('#market-editor [name=terms]'),markets(rows-1).terms.trim())
   assert.equal(await p.inputValue('#market-editor [name=source]'),markets(rows-1).source)
   await tap('close')
   assert.equal((await op('desk',{section:'markets',marketIndex:true})).records.filter(r=>r.kind==='market').length,0)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
   assert.deepEqual(errors,[])
   console.log('PASS',model,'1600 events, 16 retries, older receipts, paging, slow and failed details, search, map and editor')
 },{reportKey})
}
