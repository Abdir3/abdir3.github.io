import {office} from './office-fixture.mjs'
import {readFile} from 'node:fs/promises'
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import {reviewed} from '../supabase/functions/coco/sources.mjs'
import assert from 'node:assert/strict'

// Never use the actual bot private key. Only replay sanitized, public market
// facts in an isolated local database, behind a fresh single-use verifier.
const liveFacts=process.argv.includes('--local-facts')
const day=new Date().toISOString().slice(0,10)
const extra={country:'SE',title:'Mat i Göteborg',location:'Göteborg',checked:day,
 source:'https://food.example.invalid/2028',mapSource:'https://map.example.invalid/2028',date:'2030-06-23',
 lat:57.704,lng:11.955,applicationState:'open',fee:'500 SEK',terms:'<img src=x onerror="throw 1">'}
const batches=liveFacts?JSON.parse(await readFile('.coco/actual-market-reports.json','utf8')).map(r=>({
  summary:r.summary,items:r.findings.map(f=>f.data)
})):[
 {summary:'Tre norske markeder',items:reviewed.map(v=>({...v,country:'NO',applicationState:'open'}))},
 {summary:'Nytt fra Sverige · <script>bad()</script>',items:[extra,{...extra,title:'En festival i Malmö',location:'Malmö',
   source:'https://events.example.invalid',applicationState:'not_open',lat:null,lng:null,mapSource:null}]}
]
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const reportKey=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64')
const send=async(local,batch)=>{
 const body=JSON.stringify({...batch,id:randomUUID(),createdAt:new Date().toISOString()})
 const time=String(Math.floor(Date.now()/1000))
 const signature=sign(null,Buffer.from('COCO-MARKETS-1\n'+time+'\n'+body),privateKey)
 const response=await fetch(local+'api/market-reports',{method:'POST',body,headers:{
  'Content-Type':'application/json','X-Coco-Time':time,'X-Coco-Signature':signature.toString('base64')
 }})
 const data=await response.json()
 assert.equal(response.status,200)
 assert.deepEqual(data.skipped,[])
 return data
}
const expected=batches.flatMap(r=>r.items),mapped=expected.filter(r=>r.lat!=null)
const se=mapped.filter(r=>r.country==='SE')
const anchor=se.find(v=>v.title.includes('Göteborg'))
for(const engine of ['chromium','webkit'])await office(engine,48832,async({p,tap,snap,op,url,local,model})=>{
 const phone=engine==='webkit'?{width:320,height:568}:{width:360,height:740}
 await p.setViewportSize(phone)
 const errors=[]
 p.on('response',r=>{if(r.url()===local+'api'&&!r.ok())errors.push(r.status())})
 const first=await send(local,batches[0])
 assert.equal(first.added,0)
 await p.goto(url)
 await p.waitForSelector('.workspace')
 await p.selectOption('[data-lang]','nb')
 await p.getByText('Vognene i dag').waitFor()
 await tap('section:markets')
 await p.waitForSelector('.sky-ready',{timeout:22000})
 assert.equal(await p.locator('.sky-ticket').count(),3)
 await p.waitForSelector('.sky-reports.recent')
 const latest=await send(local,batches[1])
 const current=await op('desk')
 assert.equal(current.leads.length,expected.length)
 assert.equal(current.reports.length,2)
 assert.equal(current.leads.filter(x=>x.data.title.includes('Tons of Rock')).length,1)
 const gothenburg=current.leads.find(x=>x.data.title===anchor.title)
 assert.equal(gothenburg.data.verified,false)
 const mapCount=async n=>p.waitForFunction(count=>document.querySelectorAll('.sky-ticket').length===count&&
   Array.from(document.querySelectorAll('.atlas-pin')).reduce((sum,b)=>sum+Number(b.dataset.count),0)===count,n,{timeout:27000})
 await mapCount(mapped.length)
 await snap('feed-map')
 await p.fill('#town-search','Göteborg')
 await tap('pickTown:0')
 await p.waitForSelector('.area-selection .ask-area')
 await snap('feed-area')
 await tap('askArea')
 await p.waitForSelector('.ask-view')
 await tap('queueArea')
 await p.waitForSelector('.feed-pending')
 await snap('feed-pending')
 const [request]=(await op('desk')).requests
 assert.equal(request.area.country,'SE')
 assert.equal(request.area.radiusKm,50)
 assert.match(request.area.place,/Göteborg/)
 await tap('unqueueArea:'+request.id)
 await p.waitForSelector('.feed-pending',{state:'detached'})
 assert.deepEqual((await op('desk')).requests,[])
 await tap('close')
 await tap('clearTown')
 await tap('mapCountry:SE');await mapCount(se.length)
 await tap('grok')
 await p.waitForSelector('.report-inbox')
 await snap('feed-inbox')
 if(liveFacts)assert.ok(await p.locator('.feed-feature .full').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
 assert.equal(await p.locator('.report-inbox script,.report-inbox img').count(),0)
 await tap('readReport:'+latest.id)
 await p.waitForSelector('.feed-query input')
 assert.equal(await p.locator('.feed-finding').count(),batches[1].items.length)
 await p.fill('.feed-query input','goteborg')
 await snap('feed-search')
 assert.ok(await p.locator('.feed-finding:visible').count()>=1)
 await tap('reportPin:'+gothenburg.id)
 await p.waitForSelector('.sky-focus')
 assert.match(await p.innerText('.sky-description'),/Göteborg/i)
 await p.click('.sky-description')
 await p.waitForSelector('.market-view .feed-source')
 assert.equal(await p.locator('.market-view .feed-source').getAttribute('data-do'),'readReport:'+latest.id)
 await snap('feed-venue')
 await tap('close')
 await tap('atlasMode:list')
 await p.waitForSelector('.linked-feed')
 assert.equal(await p.locator('.market-line').count(),expected.length)
 await snap('feed-list')
 await tap('grok')
 await tap('readReport:'+first.id)
 await p.waitForSelector('.feed-finding')
 assert.equal(await p.locator('.feed-finding').count(),3)
 await p.click('dialog [data-do=grok]');await tap('reportRefresh')
 await p.waitForSelector('.report-inbox')
 await tap('grokManual')
 await p.waitForSelector('#lead-file',{state:'attached'})
 await tap('close')
 for(const lang of ['en','fa']){
   await p.selectOption('[data-lang]',lang)
   await p.waitForSelector('html[dir="'+(lang==='fa'?'rtl':'ltr')+'"] .linked-feed')
   await tap('grok');await tap('readReport:'+latest.id)
   await p.waitForSelector('.feed-finding')
   await snap('feed-report-'+lang)
   assert.equal(await p.locator('.market-sheet').evaluate(el=>el.scrollWidth-el.clientWidth),0)
   await tap('reportPin:'+gothenburg.id)
   await p.waitForSelector('.sky-focus',{timeout:20000})
   await p.waitForSelector('.sky-ready',{timeout:20000})
   await p.waitForFunction(()=>{
     const marker=document.querySelector('.atlas-pin.chosen i')?.getBoundingClientRect()
     const below=document.querySelector('.sky-dock')?.getBoundingClientRect()
     return marker&&below&&marker.bottom<below.top-12&&marker.top>document.querySelector('.sky-top').getBoundingClientRect().bottom
   },null,{timeout:9000})
   await snap('feed-point-'+lang)
   await tap('atlasMode:list')
 }
 assert.deepEqual(errors,[])
 assert.equal((await op('desk')).records.filter(r=>r.kind==='market').length,0)
 console.log(model+' '+phone.width+'px · '+expected.length+' findings, '+mapped.length+' map pins, '+se.length+' in Sweden · automatic update, review, search, map selection, EN, NO, FA passed')
},{reportKey})
