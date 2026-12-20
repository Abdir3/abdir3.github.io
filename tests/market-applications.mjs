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
 title:'Kun for inviterte',source:'https://another.example.invalid',vendorFit:'invite_only',applicationState:'closed',draftIntro:''},
 {...info,title:'Alternativt torg',date:'2030-08-12',end:'2030-08-13',location:'Uten kjent sted',region:'Halland',
  source:'https://else.example.invalid',vendorFit:'food_truck',vendorEvidence:'',draftIntro:''}]})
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
   assert.ok(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.market-sheet,.call-filters,.scope-report,.feed-start,.feed-start button,.linked-feed')].every(b=>b.scrollWidth-b.clientWidth<=2)),name)
   await snap('calls-'+name)
 }
 await tap('section:markets')
 await p.waitForSelector('.atlas-pin.area-pin')
 await p.waitForFunction(()=>['.sky-labels','.sky-surface'].every(sel=>getComputedStyle(document.querySelector(sel)).opacity==='1'))
 assert.ok(await p.evaluate(()=>document.querySelector('.sky-heading h2').getBoundingClientRect().height<30))
 assert.equal(target.data.lat,null)
 // Keep this a phone-side projection. An area is never written back as
 // a venue, and the locality must match its actual county and council.
 const areaCases=await p.evaluate(()=>{
   const row=desk.leads.find(v=>v.data.title==='Alternativt torg')
   const initial=row.data
   const check=(country,region,location)=>{
     row.data={...initial,opportunityType:'event',country,region,location}
     nordic.update()
     const item=[...document.querySelectorAll('.sky-ticket')].find(el=>el.textContent.includes(initial.title))
     return [item?.textContent.includes('Kun område')||false,row.data.lat]
   }
   try{return [
     check('SE','Skåne','Marknadsplatsen i centrala Sjöbo'),
     check('SE','Halland','Marknadsplatsen i centrala Sjöbo'),
     check('NO','Agder','Dølemo marknadsplass, Åmli'),
     check('NO','Agder','Dølemo marknadsplass, Ukjent bygd'),
     check('NO','Vestland','Dølemo marknadsplass, Åmli')
   ]}finally{row.data=initial;nordic.update()}
 })
 assert.deepEqual(areaCases,[[true,null],[false,null],[true,null],[false,null],[false,null]])
 await tap('mapCounts')
 const tally=await p.locator('.map-counts b').allInnerTexts()
 assert.equal(tally.length,3)
 assert.equal(tally[1],'1')
 assert.equal(tally[2],'1')
 assert.match(await p.innerText('.cluster-list .market-line'),/Alternativt torg/)
 await check('summary')
 await tap('close')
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
 // The date check ignores the active country filter. Only an actual booking
 // is a commitment. A permit, an archived call and a cutoff on the same
 // day do not occupy the truck. Contact and booking details stay private.
 const overlaps=await p.evaluate(()=>{
   const original={records:desk.records,leads:desk.leads,filters:atlasFilters}
   const selection=desk.leads.find(r=>r.data.title==='Matvagn på torget')
   const d={...selection.data,opportunityType:'event'}
   const event=(id,patch)=>({id,kind:'market',data:{...d,title:id,...patch}})
   try{
     atlasFilters={country:'SE'}
     desk.records=[
       {id:'b',kind:'booking',data:{event:'PRIVATE-NAME',email:'PRIVATE',status:'confirmed',date:d.date,truck:'taco'}},
       {id:'c',kind:'booking',data:{event:'PRIVATE',status:'new',date:d.date}},
       event('Utgått',{archived:true,status:'confirmed'}),
       event('Svar venter',{status:'sent'}),
       event('Annen søknad',{status:'apply'})
     ]
     desk.leads=[event('Marknad',{country:'NO',date:d.end,end:'2030-07-15'}),
       event('Tillatelse',{opportunityType:'permit'}),
       event('Bare frist',{date:'2030-07-14',end:'2030-07-20',deadline:d.date}),
       event('Forrige',{date:'2030-07-08',end:'2030-07-11'}),
       event('Stengt',{applicationState:'closed'}),event('Ukjent',{vendorFit:'unknown'}),event('Avslått',{status:'declined'})]
     const view=document.createElement('div')
     view.innerHTML=calendarCheck({...selection,data:d})
     const list=[...view.querySelectorAll('li')].map(el=>el.textContent.trim())
     return {list,booked:!!view.querySelector('.booked'),private:view.innerHTML.includes('PRIVATE'),
       permit:calendarCheck(selection),unknown:calendarCheck(event('Ukjent dato',{date:null}))}
   }finally{
     desk.records=original.records
     desk.leads=original.leads
     atlasFilters=original.filters
   }
 })
 assert.ok(overlaps.booked&&!overlaps.private)
 assert.equal(overlaps.list.length,4)
 assert.match(overlaps.list[0],/Privat booking[\s\S]*COCO Taco/)
 assert.match(overlaps.list[1],/Svar venter/)
 assert.match(overlaps.list[2],/Annen søknad/)
 assert.match(overlaps.list[3],/Marknad/)
 assert.equal(overlaps.permit+overlaps.unknown,'')
 const clocks=await p.evaluate(()=>{
  const at=(day,utc)=>callTime(new Date(day+'T'+utc+'Z'))
  const status=(day,utc)=>{
    const row={status:'plan',vendorFit:'food_truck',deadline:day,deadlineTime:'16:00',applicationState:'open'}
    const now=at(day,utc),test=tenderOptions(now).find(([k])=>k==='open')[2]
    return [test(row),!callExpired(row,now)]
  }
  const checked=(deadline,checked)=>checkAgain({status:'plan',vendorFit:'food_truck',deadline,checked,applicationState:'open'},at('2027-01-08','10:00:00'))
  return [status('2027-01-22','14:59:59'),status('2027-01-22','15:00:00'),
    status('2027-06-01','13:59:59'),status('2027-06-01','14:00:00'),
    checked('2027-01-22','2027-01-06'),checked('2027-01-23','2027-01-06'),checked('2027-01-23','2027-01-01')]
 })
 assert.deepEqual(clocks,[[true,true],[false,false],[true,true],[false,false],true,false,true])
 assert.match(await p.innerText('.feed-ideas'),/1 tekstforslag/)
 assert.match(await p.innerText('.linked-feed small'),/I dag/)
 await tap('profile')
 await p.waitForSelector('#market-profile')
 await tap('close')
 assert.equal(counts.profileSave,undefined)
 await tap('calls:ideas')
 assert.equal(await p.locator('.market-line').count(),1)
 assert.match(await p.innerText('.market-line'),/Matvagn på torget/)
 assert.match(await p.innerText('.suggestion-hint'),/Grok-utkast/)
 assert.ok(await p.evaluate(()=>{
   const info=document.querySelector('.linked-feed > div').getBoundingClientRect()
   const action=document.querySelector('.linked-feed .import-grok').getBoundingClientRect()
   return action.top<info.bottom&&info.top<action.bottom
 }),'Reports control should share the top row')
 await check('ideas')
 await tap('calls:open')
 assert.equal(await p.locator('.market-line').count(),2)
 await tap('callKind:ask')
 assert.match(await p.locator('.market-line').innerText(),/Alternativt torg/)
 await tap('callKind:permit')
 assert.match(await p.locator('.market-line').innerText(),/Matvagn på torget/)
 await tap('callKind:permit')
 assert.equal(await p.locator('.market-line').count(),2)
 await tap('calls:trucks')
 assert.equal(await p.locator('.market-line').count(),1)
 assert.match(await p.locator('.market-line').innerText(),/16:00/)
 assert.match(await p.locator('.market-line').innerText(),/Kommunal tillatelse|Municipal permit|مجوز شهرداری/)
 await check('list')
 await tap('calls:check')
 assert.match(await p.innerText('.atlas-list'),/Alternativt torg/)
 await tap('clearFilter')
 await tap('place:'+other.id)
 assert.equal(await p.locator('.apply-actions').count(),0)
 await tap('close')
 await tap('grok')
 assert.match(await p.innerText('.feed-feature'),/Sjekk kilden for matvognplass · 1/)
 await tap('reportCoverage')
 assert.equal(await p.locator('.county-check').count(),15)
 assert.equal(await p.locator('.county-check.partial').count(),1)
 await tap('reportCoverage:SE')
 assert.equal(await p.locator('.county-check').count(),21)
 assert.equal(await p.locator('.county-check.found').count(),1)
 await check('coverage')
 await p.click('.county-check.found button')
 assert.equal(await p.locator('.market-line').count(),2)
 await tap('calls:ideas')
 await tap('place:'+target.id)
 assert.match(await p.innerText('.vendor-check'),/Matvogner tillatt/)
 assert.match(await p.innerText('.shared-form'),/2 treff/)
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
 const editor=p.locator('dialog[open]')
 await editor.evaluate(el=>el.scrollTop=el.scrollHeight)
 assert.ok(await editor.evaluate(dialog=>{
   const top=dialog.querySelector('.application-head .x'),save=dialog.querySelector('.draft-save button:not([type=button])')
   return [top,save].every(el=>{
     const r=el.getBoundingClientRect()
     return r.width>=44&&r.height>=44&&r.top>=-.5&&r.bottom<=innerHeight+1&&
       el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   })
 }),'Save and close are reachable at the end of a long application')
 await tap('close')
 await p.waitForSelector('.draft-discard')
 assert.equal(await p.inputValue('#letter-editor textarea'),'Ändrat utkast')
 assert.equal(counts.letterReview,undefined)
 await check('discard')
 await p.click('.continue-edit')
 assert.equal(await p.locator('.draft-discard:visible').count(),0)
 await p.keyboard.press('Escape')
 await p.waitForSelector('.draft-discard')
 assert.equal(await p.inputValue('#letter-editor textarea'),'Ändrat utkast')
 await p.click('#letter-editor button:not([type=button])')
 await p.waitForSelector('#letter-editor',{state:'hidden'})
 const drafts=await op('letters',{market:target.id})
 assert.equal(drafts.length,1)
 assert.equal(drafts[0].state,'draft')
 assert.equal(drafts[0].contents.body,'Ändrat utkast')
 assert.equal(await p.getAttribute('[data-do="calls:working"]','aria-pressed'),'true')
 assert.equal(await p.locator('.feed-ideas').count(),0)
 await check('started')
 await tap('clearFilter')
 await tap('place:'+target.id)
 await tap('letters:'+target.id)
 await tap('readLetter:0')
 assert.equal(await p.inputValue('#letter-editor textarea'),'Ändrat utkast')
 await p.fill('#letter-editor [name=subject]','Ny tittel')
 await p.mouse.click(6,4)
 await p.waitForSelector('.draft-discard')
 await p.click('.discard-edit')
 await p.waitForSelector('#letter-editor',{state:'hidden'})
 const after=await op('letters',{market:target.id})
 assert.equal(after[0].contents.subject,drafts[0].contents.subject)
 assert.equal(after[0].contents.body,'Ändrat utkast')
 assert.equal(counts.letterReview,1)
 await tap('place:'+target.id)
 await tap('externalSubmission:'+target.id)
 const before=counts.marketSave
 await check('external')
 await p.click('#external-submission button')
 assert.equal(counts.marketSave,before,'Cannot mark a draft as filed without explicit confirmation')
 await p.check('#external-submission input')
 await p.click('#external-submission button')
 await p.waitForSelector('#external-submission',{state:'hidden'})
 await p.waitForFunction(id=>findMarket(id)?.data.status==='sent',target.id)
 assert.equal(counts.marketSave,before+1)
 await tap('place:'+target.id)
 assert.equal(await p.locator('.apply-actions,.external-mark').count(),0)
 await tap('letters:'+target.id)
 await tap('readLetter:0')
 assert.equal(await p.locator('#letter-editor').count(),0)
 assert.equal(await p.innerText('.letter-body'),'Ändrat utkast')
 assert.equal((await op('letters',{market:target.id}))[0].state,'draft','Never claim the COCO draft was delivered')
 await tap('close')
 await tap('place:'+data.leads.find(v=>v.data.title==='Alternativt torg').id)
 await p.waitForSelector('.shared-form.in-progress')
 assert.match(await p.innerText('.shared-form'),/allerede begynt/)
 await tap('close')
 await p.selectOption('[data-lang]','fa')
 await p.waitForSelector('html[dir=rtl] .linked-feed')
 await tap('grok')
 await tap('reportCoverage')
 await check('rtl')
 assert.equal(counts.letterDraft,1)
 assert.equal(counts.letterSend,undefined)
 assert.equal(counts.marketSearch,undefined)
 // Email-only calls keep a public source. The bot cannot choose a recipient.
 await tap('close')
 const emailPage='https://public.example.invalid/apply'
 const message=JSON.stringify({id:randomUUID(),summary:'E-post til arrangøren',createdAt:new Date().toISOString(),items:[{
   ...info,title:'E-postmarkedet',source:emailPage,apply:'mailto:unconfirmed@example.invalid',applyMethod:'email'
 }]})
 const ts=String(Math.floor(Date.now()/1000))
 const sig=sign(null,Buffer.from('COCO-MARKETS-1\n'+ts+'\n'+message),privateKey)
 const response=await fetch(local+'api/market-reports',{method:'POST',headers:{'Content-Type':'application/json',
   'X-Coco-Time':ts,'X-Coco-Signature':sig.toString('base64')},body:message})
 assert.equal(response.status,200)
 assert.equal((await response.json()).drafts,1)
 const emailLead=(await op('desk',{section:'markets',marketIndex:true})).leads.find(r=>r.data.title==='E-postmarkedet')
 await p.reload()
 await p.waitForSelector('.workspace')
 if(engine==='chromium')await p.selectOption('[data-lang]','nb')
 const dir=engine==='webkit'?'rtl':'ltr'
 await p.waitForSelector('html[dir='+dir+'] .shift-tab[data-do="section:markets"]')
 await tap('section:markets')
 await tap('atlasMode:list')
 await tap('place:'+emailLead.id)
 assert.equal(await p.getAttribute('.apply-actions a','href'),emailPage)
 await tap('prepare:'+emailLead.id)
 await tap('makeLetter:'+emailLead.id+':bot')
 await p.waitForSelector('#letter-editor')
 assert.equal(await p.getAttribute('.letter-email a','href'),emailPage)
 assert.equal(await p.locator('dialog[open] a[href^="mailto:"],#letter-editor .detail-fields,[data-do^="deliverLetter:"]').count(),0)
 await p.locator('.letter-email').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
 await check('email')
 await p.evaluate(()=>{
   window.copied=[]
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>window.copied.push(s)}})
 })
 for(const [field,value] of [['subject','En egen tittel'],['body','Ny söknadstext']]){
   await p.fill('#letter-editor [name='+field+']',value)
   await tap('copyAnswer:'+field)
   await p.waitForSelector('[data-do="copyAnswer:'+field+'"] .copy-ok')
   assert.equal(await p.locator('.copy-ok').count(),1)
 }
 assert.deepEqual(await p.evaluate(()=>window.copied),['En egen tittel','Ny söknadstext'])
 // No false success or duplicate textareas when the device blocks copying.
 await p.evaluate(()=>{
   navigator.clipboard.writeText=async()=>{throw Error('disabled in test')}
   document.execCommand=()=>false
 })
 await tap('copyAnswer:body')
 await p.waitForFunction(()=>document.activeElement?.name==='body')
 assert.equal(await p.locator('.copy-ok,.copy-fallback').count(),0)
 assert.equal(await p.evaluate(()=>document.activeElement.selectionEnd),'Ny söknadstext'.length)
 assert.equal(counts.letterDraft,2)
 assert.equal(counts.letterReview,1,'Copying is separate from saving')
 assert.equal(counts.letterSend,undefined)
 assert.equal(counts.marketSearch,undefined)
 console.log('PASS',model,'signed evidence, all 36 counties, source filters, Swedish form, email handoff, no sends or paid requests')
},{reportKey})
