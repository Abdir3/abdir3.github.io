import {office} from './office-fixture.mjs'
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'

// A one-use verifier and in-memory signed research. No external page loads,
// paid research, email transport, real application or production writes.
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const reportKey=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64')
const day=new Date().toISOString().slice(0,10)
const intro='Vi är intresserade av en plats för vår foodtruck i Varberg. Vilka platser är lediga under högsäsongen?'
const source='https://festival.example.invalid/food'
const info={country:'SE',location:'Torget, Varberg',region:'Halland',checked:day,title:'Matvagn på torget',
  date:'2030-07-12',end:'2030-07-13',deadline:'2030-01-15',deadlineTime:'16:00',opportunityType:'permit',source,lat:null,lng:null,mapSource:null,
  applicationState:'open',apply:source,applyMethod:'form',vendorFit:'food_truck',vendorEvidence:'Foodtrucks är välkomna.',
  draftIntro:intro,fee:'1 200 SEK',terms:'Svar inom sju dagar.',requirements:'Ange strömbehov.'}
const body=JSON.stringify({id:randomUUID(),createdAt:new Date().toISOString(),summary:'Funn for matvogner',
 coverage:[{country:'NO',region:'Vestland',checked:day,outcome:'partial',source},
 {country:'SE',region:'Halland',checked:day,outcome:'found',source}],
 items:[info,{...info,country:'NO',location:'Hamar',lat:60.79,lng:11.09,mapSource:source,region:'Innlandet',
 title:'Kun for inviterte',source:'https://another.example.invalid',vendorFit:'invite_only',draftIntro:''}]})
for(const engine of ['chromium','webkit'])await office(engine,48848,async({p,tap,snap,op,url,local,model})=>{
 const {width,height}=engine==='webkit'?{width:320,height:568}:{width:390,height:844}
 await p.setViewportSize({width,height})
 const time=String(Math.floor(Date.now()/1000))
 const signature=sign(null,Buffer.from('COCO-MARKETS-1\n'+time+'\n'+body),privateKey)
 const r=await fetch(local+'api/market-reports',{method:'POST',headers:{'Content-Type':'application/json',
   'X-Coco-Time':time,'X-Coco-Signature':signature.toString('base64')},body})
 assert.equal(r.status,200)
 assert.equal((await r.json()).drafts,1)
 const counts={}
 p.on('request',req=>{if(req.url()===local+'api'&&req.method()==='POST'){
   const k=req.postDataJSON().action
   counts[k]=(counts[k]||0)+1
 }})
 await p.goto(url)
 await p.waitForSelector('.workspace')
 await p.selectOption('[data-lang]','nb')
 await p.getByText('Vognene i dag').waitFor()
 const data=await op('desk',{section:'markets',marketIndex:true})
 const target=data.leads.find(r=>r.data.title===info.title)
 const other=data.leads.find(r=>r.data.vendorFit==='invite_only')
 assert.ok(target&&other)
 const check=async name=>{
   assert.ok(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.market-sheet,.call-filters,.scope-report')].every(b=>b.scrollWidth-b.clientWidth<=2)),name)
   await snap('calls-'+name)
 }
 await tap('section:markets')
 await p.waitForSelector('.atlas-pin.area-pin')
 assert.equal(target.data.lat,null)
 await p.click('.atlas-pin.area-pin')
 await p.waitForSelector('.sky-focus')
 assert.match(await p.innerText('.sky-description'),/Kun område/)
 await p.waitForFunction(()=>marketMap?.getZoom()>=7.8)
 await check('area')
 await p.click('.sky-description')
 await p.waitForSelector('.venue-unknown')
 assert.equal(await p.locator('.directions-link').count(),0)
 await tap('close')
 await tap('mapExit')
 await tap('atlasMode:list')
 await p.waitForSelector('.call-filters')
 await tap('calls:trucks')
 assert.equal(await p.locator('.market-line').count(),1)
 assert.match(await p.locator('.market-line').innerText(),/16:00/)
 assert.match(await p.locator('.market-line').innerText(),/Kommunal tillatelse|Municipal permit|مجوز شهرداری/)
 await check('list')
 await tap('clearFilter')
 await tap('place:'+other.id)
 assert.equal(await p.locator('.apply-actions').count(),0)
 await tap('close')
 await tap('grok')
 await tap('reportCoverage')
 assert.equal(await p.locator('.county-check').count(),15)
 assert.equal(await p.locator('.county-check.partial').count(),1)
 await tap('reportCoverage:SE')
 assert.equal(await p.locator('.county-check').count(),21)
 assert.equal(await p.locator('.county-check.found').count(),1)
 await check('coverage')
 await p.click('.county-check.found button')
 assert.equal(await p.locator('.market-line').count(),1)
 await tap('place:'+target.id)
 assert.match(await p.innerText('.vendor-check'),/Matvogner tillatt/)
 await check('source')
 await tap('prepare:'+target.id)
 await p.waitForSelector('#market-profile')
 assert.ok((await p.innerText('.intro-review')).includes(intro))
 await p.fill('#market-profile [name=name]','COCO kitchen')
 await tap('useMenu')
 const filled=await p.inputValue('#market-profile [name=menu]')
 assert.match(filled,/Pollo Asado/i)
 await tap('useMenu')
 assert.equal(await p.inputValue('#market-profile [name=menu]'),filled)
 await p.click('#market-profile button:not([type=button])')
 await p.waitForSelector('[data-do$=":bot"]')
 await check('choose')
 await tap('makeLetter:'+target.id+':bot')
 await p.waitForSelector('#letter-editor')
 const text=await p.inputValue('#letter-editor textarea')
 assert.ok(text.includes(intro)&&text.includes('COCO kitchen')&&text.includes('Vänliga hälsningar'))
 assert.ok(text.includes('[saknas]')&&!text.includes('[mangler]'))
 assert.equal(await p.locator('[data-do^="deliverLetter:"]').count(),0)
 await check('unsent')
 await p.fill('#letter-editor textarea','Ändrat utkast')
 await p.click('#letter-editor button:not([type=button])')
 await p.waitForSelector('#letter-editor',{state:'hidden'})
 const drafts=await op('letters',{market:target.id})
 assert.equal(drafts.length,1)
 assert.equal(drafts[0].state,'draft')
 assert.equal(drafts[0].contents.body,'Ändrat utkast')
 await tap('place:'+target.id)
 await tap('letters:'+target.id)
 await tap('readLetter:0')
 assert.equal(await p.inputValue('#letter-editor textarea'),'Ändrat utkast')
 await tap('close')
 await p.selectOption('[data-lang]','fa')
 await p.waitForSelector('html[dir=rtl] .linked-feed')
 await tap('grok')
 await tap('reportCoverage')
 await check('rtl')
 assert.equal(counts.letterDraft,1)
 assert.equal(counts.letterSend,undefined)
 assert.equal(counts.marketSearch,undefined)
 console.log('PASS',model,'signed evidence, all 36 counties, source filters, saved Swedish draft, no sends or paid requests')
},{reportKey})
