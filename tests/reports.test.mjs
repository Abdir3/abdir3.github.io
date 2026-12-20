import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import {providers} from './provider-fixture.mjs'
import {reviewed} from '../supabase/functions/coco/sources.mjs'

const origin='https://coco.invalid/api/market-reports'
const row={name:'Mat i parken 2030',place:'Göteborg',country:'SE',region:'Västra Götaland',start:'2030-07-03',
 end:'2030-07-04',checked:'2026-12-17',deadline:'2030-05-01',verified:true,applicationState:'open',
 fee:'1 000 SEK',source:'https://festival.example.invalid/food',mapSource:'https://map.example.invalid/location',
 apply:'https://festival.example.invalid/apply',lat:57.71,lng:11.96,evidence:'Ansökan öppnar snart'}
const report=(items,createdAt=new Date().toISOString())=>({id:randomUUID(),createdAt,summary:'Markeder i Norge og Sverige',items})
export const pair=()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const key=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('base64')
 const post=(v,opts={})=>{
   const {timestamp=Math.floor(Date.now()/1000),raw=JSON.stringify(v),send=raw,type='application/json'}=opts
   const domain=opts.focus?'COCO-MARKET-REQUESTS-1':'COCO-MARKETS-1'
   const signature=sign(null,Buffer.from(domain+'\n'+timestamp+'\n'+raw),privateKey)
   return new Request(opts.queue?origin.replace('reports','requests'):origin,{method:'POST',headers:{'Content-Type':type,'X-Coco-Time':String(timestamp),'X-Coco-Signature':signature.toString('base64')},body:send})
 }
 return {key,post}
}
test('Only signed, fresh research reaches staff. Replays, collisions, malformed rows and overlapping deliveries are safe.',async t=>{
 const {key,post}=pair()
 const p=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(p.close)
 const hear=async(v,expected=200,opts)=>{
   const r=await p.respond(post(v,opts))
   const data=await r.json()
   assert.equal(r.status,expected,JSON.stringify(data).slice(0,150))
   return data
 }
 const v=report([{...row,publish:true,archived:true,status:'confirmed',truck:'taco',kind:'staff',verified:true,notes:'Private'},
   row,{...row,name:'Other',source:'http://insecure.invalid'},
   {...row,name:'Town only',lat:50,lng:4,applicationState:'not_open',source:'https://other.example.invalid'},
   {...row,name:'Private',mapSource:'https://127.0.0.1/a'},{...row,name:'Bad deadline',deadline:'2030-05-99'},
   {...row,name:'Outside',country:'US'},{...row,name:'No pin',mapSource:null}])
 assert.equal((await p.respond(new Request(origin,{method:'POST',body:'{}',headers:{'content-type':'application/json'}}))).status,401)
 assert.equal((await p.respond(pair().post(v))).status,401)
 await hear(v,401,{send:JSON.stringify(v)+' '})
 await hear(v,401,{timestamp:Math.floor(Date.now()/1000)-401})
 await hear(v,415,{type:'text/plain'})
 await hear(v,413,{raw:'A'.repeat(512*1024+1)})
 await hear(v,400,{raw:'{'})
 await hear(report(Array(101).fill(row)),400)
 await hear({...v,id:'not-a-uuid'},400)
 await hear({...v,createdAt:'invalid'},400)
 assert.equal((await p.op('desk')).reports.length,0)
 const receipts=await Promise.all([hear(v),hear(v)])
 assert.deepEqual(receipts.map(r=>r.duplicate).sort(),[false,true])
 const [r]=receipts
 assert.equal(r.accepted,3);assert.equal(r.added,3);assert.equal(r.mapped,1)
 assert.deepEqual(r.skipped.map(x=>x.row),[2,3,5,6,7])
 await hear({...v,summary:'changed'},409)
 const desk=await p.op('desk')
 assert.equal(desk.providers.reports,true)
 assert.equal(desk.reports.length,1)
 assert.equal(desk.reports[0].id,v.id)
 assert.equal(desk.reports[0].findings,undefined)
 const feed=await p.op('marketFeed')
 assert.equal(feed.reports[0].id,v.id)
 assert.deepEqual(await p.op('marketFeed',{since:v.id}),{unchanged:true})
 const added=feed.leads.find(x=>x.data.title===row.name)
 assert.equal(added.data.country,'SE');assert.equal(added.data.applicationState,'open')
 assert.equal(added.data.verified,false);assert.equal(added.data.status,'plan')
 assert.equal(added.data.truck,'both');assert.equal(added.data.publish,false)
 assert.equal(added.data.notes,undefined);assert.equal(added.data.archived,undefined)
 for(const item of feed.leads.filter(x=>['Town only','No pin'].includes(x.data.title)))assert.equal(item.data.lat,null)
 const opened=await p.op('marketReport',{id:v.id})
 assert.equal(opened.findings.length,3)
 assert.equal(opened.findings[0].lead,added.id)
 assert.equal(opened.findings[0].data.research,undefined)
 assert.equal(opened.digest,undefined)
 assert.deepEqual(await p.op('olderReports',{before:v.id}),[])
 await p.op('staff',{email:'taco@example.invalid',role:'kitchen',truck:'taco'})
 for(const action of ['marketFeed','marketLead','marketReport','olderReports','requestResearch','cancelResearch','desk']){
   await assert.rejects(p.command(action,{id:v.id,before:v.id}),/denied/)
   await assert.rejects(p.command(action,{id:v.id,before:v.id},'taco'),/denied/)
 }
 assert.equal((await p.command('catalog')).reports,undefined)
 const device=await p.op('desk',{section:'markets'})
 assert.ok(device.marketVersion)
 const other=()=>p.op('marketFeed',{since:v.id,version:device.marketVersion})
 assert.deepEqual(await other(),{unchanged:true})
 const saved=await p.op('marketSave',{id:added.id,data:{...added.data,status:'apply',terms:'Do not touch'}})
 const resync=await other()
 assert.notEqual(resync.marketVersion,device.marketVersion)
 assert.equal(resync.records[0].data.terms,'Do not touch')
 assert.equal(resync.leads.some(r=>r.id===saved.id),false)
 assert.deepEqual(await p.op('marketFeed',{since:v.id,version:resync.marketVersion}),{unchanged:true})
 const updated=report([{...row,terms:'New',fee:'1 200 SEK'}])
 assert.equal((await hear(updated)).updated,1)
 assert.equal((await hear(report([row],new Date(Date.now()-100000).toISOString()))).older,1)
 const refreshed=await p.op('marketFeed',{since:v.id})
 assert.equal(refreshed.leads.some(x=>x.id===added.id),false)
 assert.deepEqual(refreshed.records[0].data,saved.data)
 assert.equal(refreshed.records[0].research.id,updated.id)
 assert.equal((await p.db.query("select data from coco.market_leads where id=$1",[added.id]))[0].data.fee,'1 200 SEK')
 assert.equal((await p.db.query("select count(*)::int n from coco.applications"))[0].n,0)
 assert.equal((await hear(report([]))).accepted,0)
 const weekly=(await p.op('desk',{section:'markets'})).marketWeek
 assert.equal(Object.keys(weekly).length,3)
 assert.equal(weekly[added.id],true)
 const stats=(await p.op('desk',{section:'overview'})).stats.research
 assert.equal(stats.added,3)
 assert.equal(stats.updated,0)
 assert.equal(stats.latest.accepted,0)
 // After a week a correction to the earlier event counts as an update.
 await p.db.query("update coco.market_reports set received=now()-interval '8 days' where id=$1",[v.id])
 const expired=(await p.op('desk',{section:'overview'})).stats.research
 assert.equal(expired.added,0)
 assert.equal(expired.updated,1)
 assert.equal(p.messages.length,0)
})
test('A deadline-only update keeps the same documented venue until the venue or date changes',async t=>{
 const {key,post}=pair()
 const p=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(p.close)
 const send=async item=>{
   const payload=report([item]),r=await p.respond(post(payload))
   assert.equal(r.status,200)
   return (await p.op('marketReport',{id:payload.id})).findings[0]
 }
 const first=await send(row)
 const partial={...row,lat:null,lng:null,mapSource:null,deadline:'2030-06-01'}
 const next=await send(partial)
 assert.equal(next.lead,first.lead)
 assert.equal(next.data.deadline,partial.deadline)
 assert.equal(next.data.lat,row.lat)
 assert.equal(next.data.mapSource,row.mapSource)
 assert.equal((await send(partial)).change,'unchanged')
 const noPoint=await send({...partial,clearPoint:true})
 assert.equal(noPoint.data.lat,null)
 assert.equal(noPoint.data.mapSource,'')
 await send(row)
 const moved=await send({...partial,place:'Malmö'})
 assert.equal(moved.data.lat,null)
 assert.equal(moved.data.mapSource,'')
 await send(row)
 assert.equal((await send({...partial,start:'2030-07-04'})).data.lat,null)
})
test('An undated annual watchlist item becomes a mapped opportunity once, without carrying contact addresses or blending years',async t=>{
 const {key,post}=pair()
 const p=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(p.close)
 const publish=async value=>{
   const body=report([value]),r=await p.respond(post(body))
   assert.equal(r.status,200)
   const result=await r.json()
   assert.deepEqual(result.skipped,[])
   return (await p.op('marketReport',{id:body.id})).findings[0]
 }
 const watch={...row,start:null,end:null,deadline:null,terms:'Dates pending',applicationState:'not_open',
   lat:null,lng:null,mapSource:null,location:'Göteborg centrum',source:'https://festival.example.invalid/faq',
   name:'Mat i parken 2030 (tidl. Kulinarisk helg)',apply:'mailto:vendor@example.invalid'}
 const first=await publish(watch)
 assert.equal(first.data.apply,'')
 assert.equal(first.data.lat,null)
 const dated=await publish(row)
 assert.equal(dated.lead,first.lead)
 assert.equal(dated.change,'updated')
 assert.equal(dated.data.mapSource,row.mapSource)
 assert.equal(dated.data.apply,row.apply)
 const another=await publish({...watch,name:'Mat i parken 2031',apply:''})
 assert.notEqual(another.lead,dated.lead)
 const unrelated=await publish({...watch,source:'https://another.example.invalid/faq',name:'Mat i parken 2030',apply:''})
 assert.notEqual(unrelated.lead,dated.lead)
 const inbox=await p.op('desk',{section:'markets'})
 assert.equal(inbox.leads.filter(l=>l.data.country==='SE').length,3)
 assert.ok(!JSON.stringify(inbox.leads).includes('vendor@example.invalid'))
})
test('Matching official deadlines retain reviewed evidence and a change always needs review',async t=>{
 const {key,post}=pair()
 const p=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(p.close)
 const future=reviewed.filter(v=>v.end>=new Date().toISOString().slice(0,10))
 const upload=async rows=>{
   const v=report(rows.map(r=>({...r,country:'NO',evidence:'AI claim'})))
   const res=await p.respond(post(v));assert.equal(res.status,200)
   const desk=await p.op('desk')
   assert.equal(desk.leads.length,future.length)
   return desk.leads
 }
 const leads=await upload(future.map(r=>r.name.startsWith('Tons of Rock')?{...r,name:r.name+' – Mat og handel'}:r))
 const v=future.find(l=>l.verified)
 if(v){
   const find=list=>list.find(r=>r.data.title===v.name).data
   assert.equal(find(leads).verified,true)
   assert.equal(find(leads).evidence,v.evidence)
   assert.equal(find(await upload([{...v,start:v.end}])).verified,false,'a changed event date needs its own review')
   assert.equal(find(await upload([{...v,deadline:null}])).verified,false)
 }
})
test('A touring market keeps separate dates and places on one organizer page, including after a later correction',async t=>{
 const {key,post}=pair()
 const p=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(p.close)
 const publish=async items=>{
   const v=report(items)
   const res=await p.respond(post(v))
   assert.equal(res.status,200)
   const r=await res.json()
   assert.deepEqual(r.skipped,[])
   return (await p.op('marketReport',{id:v.id})).findings
 }
 const second={...row,start:'2030-07-17',end:'2030-07-18',place:'Malmö',lat:55.60,lng:13.00}
 const third={...row,start:'2030-08-20',end:'2030-08-21'}
 const fourth={...row,place:'Umeå',lat:63.82,lng:20.26}
 // An existing, undated watch may turn into two weekends at the same city.
 // Use the original key to exercise an upgrade with an existing report history.
 const [watch]=await publish([{...row,start:null,end:null,deadline:null,terms:'Details to follow',lat:null,lng:null,mapSource:null}])
 await p.db.query('update coco.market_leads set locator=$1 where id=$2',[row.source+'|2030|mat i parken',watch.lead])
 const tour=[row,second,third,fourth]
 const findings=await publish(tour)
 assert.equal(new Set(findings.map(r=>r.lead)).size,4)
 assert.equal(findings[0].lead,watch.lead)
 assert.equal(findings.filter(r=>r.change==='added').length,3)
 const first=await p.op('marketSave',{id:findings[0].lead,data:findings[0].data})
 const recheck=await publish([fourth,{...second,fee:'730 SEK'},third,row])
 assert.deepEqual(recheck.map(r=>r.lead),[3,1,2,0].map(i=>findings[i].lead))
 assert.deepEqual(recheck.map(r=>r.change),['unchanged','updated','unchanged','unchanged'])
 let desk=await p.op('desk',{section:'markets'})
 assert.equal(desk.leads.filter(r=>r.data.title===row.name).length,3)
 assert.equal(desk.records.find(r=>r.id===first.id).research.lead,first.id)
 assert.equal(desk.leads.find(r=>r.id===findings[1].lead).data.fee,'730 SEK')
 assert.equal(Object.keys(desk.marketWeek).length,4)
 for(const r of recheck.slice(0,3))await p.op('marketSave',{id:r.lead,data:r.data})
 desk=await p.op('desk',{section:'markets'})
 assert.equal(desk.records.filter(r=>r.kind==='market').length,4)
 assert.equal(desk.leads.filter(r=>r.data.title===row.name).length,0)
 await assert.rejects(p.op('marketSave',{id:randomUUID(),data:findings[1].data}),/duplicate/)
})

test('An operator can queue only directory areas. A separate signed read returns no staff data. Only a completed report consumes the request.',async t=>{
 const {key,post}=pair()
 const readPlaces=async country=>({country,version:1,places:[['Oslo','0301',59.91,10.75]],regions:{'03':'Oslo'},towns:{'0301':'Oslo'}})
 const p=await providers({env:{COCO_MARKET_REPORT_KEY:key},readPlaces})
 t.after(p.close)
 const area={country:'NO',place:'Oslo',lat:59.91,lng:10.75,rank:0,radiusKm:50,profile:'never send',email:'never send',region:'ignore'}
 for(const invalid of [{place:'different'},{country:'DK'},{rank:8},{lat:0},{radiusKm:987}])
   await assert.rejects(p.op('requestResearch',{...area,...invalid}),/directoryChanged|marketPoint/)
 const queued=await Promise.all([p.op('requestResearch',area),p.op('requestResearch',area)])
 assert.deepEqual(queued[0],queued[1])
 const [{id}]=queued[0]
 const noAccess=await p.respond(post({},{queue:true}))
 assert.equal(noAccess.status,401)
 assert.equal((await p.respond(post({},{focus:true}))).status,401)
 assert.equal((await p.respond(post({action:'desk'},{focus:true,queue:true}))).status,400)
 const get=async()=>await (await p.respond(post({},{focus:true,queue:true}))).json()
 assert.deepEqual(await get(),{requests:[{country:'NO',place:'Oslo',lat:59.91,lng:10.75,municipality:'Oslo',region:'Oslo',id,radiusKm:50}]})
 assert.deepEqual((await p.op('marketFeed')).requests,queued[0])
 assert.deepEqual(await p.op('marketFeed',{pending:id}),{unchanged:true})
 await p.respond(post({...report([{}]),requestIds:[id]}))
 assert.equal((await get()).requests.length,1)
 const batch={...report([]),requestIds:[id]}
 const receipt=await (await p.respond(post(batch))).json()
 assert.equal(receipt.areas.length,1)
 assert.deepEqual(await get(),{requests:[]})
 assert.deepEqual((await p.op('marketReport',{id:batch.id})).receipt.areas,receipt.areas)
 assert.deepEqual((await (await p.respond(post(batch))).json()).areas,receipt.areas)
 const [removed]=await p.op('requestResearch',area)
 await p.op('cancelResearch',{id:removed.id})
 const old=await p.respond(post({...report([]),requestIds:[removed.id]}))
 assert.deepEqual((await old.json()).areas,[])
 assert.deepEqual(await get(),{requests:[]})
})

test('Signed county checks and Grok openings stay private, versioned and reviewable without paid calls',async t=>{
 const {key,post}=pair()
 const f=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(f.close)
 const day=new Date().toISOString().slice(0,10)
 const intro='Vi är intresserade av att delta med en foodtruck i Varberg. Vilka platser har tillgång till el?'
 const item={...row,name:'Ny matplats 2030',place:'Varberg',region:'Hallands län',checked:day,
   vendorFit:'food_truck',vendorEvidence:'Foodtrucks får delta.',applyMethod:'form',draftIntro:intro}
 const coverage=[
   {country:'SE',region:'Hallands län',checked:day,outcome:'found',source:'https://festival.example.invalid/info?private=1'},
   {country:'NO',region:'Telemark',checked:day,outcome:'partial',source:'https://example.invalid/nytt/'},
   {country:'NO',region:'Oslo',checked:day,outcome:'none',source:'https://example.invalid/'},
   {country:'SE',region:'Halland',checked:day,outcome:'none',source:'https://example.invalid/'},
   {country:'NO',region:'Vestland',checked:'2090-01-01',outcome:'found',source:'https://example.invalid/'},
   {country:'NO',region:'Troms',checked:day,outcome:'found',source:'http://invalid.local/'}
 ]
 const r={...report([item,
   {...item,name:'Invite only',vendorFit:'invite_only',date:'2030-07-04',source:'https://other.example.invalid/'},
   {...item,name:'Keep the finding',draftIntro:'Contact person at private@example.invalid and open https://test.invalid/',source:'https://third.example.invalid/'}
 ]),coverage}
 const result=await (await f.respond(post(r))).json()
 assert.equal(result.accepted,3)
 assert.equal(result.drafts,1)
 assert.deepEqual(result.draftIssues,[2,3])
 assert.deepEqual(result.coverage.map(it=>it.region),['Halland','Telemark','Oslo'])
 assert.equal(result.coverageIssues,3)
 assert.equal(result.coverage[0].source,'https://festival.example.invalid/info')
 assert.equal((await f.respond(post(r))).status,200)
 const desk=await f.op('desk',{section:'markets',marketIndex:true})
 assert.deepEqual(desk.reports[0].receipt.coverage,result.coverage)
 assert.equal(desk.providers.regions.NO.length,15)
 assert.equal(desk.providers.regions.SE.length,21)
 const lead=desk.leads.find(r=>r.data.title===item.name)
 assert.equal(lead.data.vendorFit,'food_truck')
 assert.equal(lead.data.draftIntro,intro)
 assert.equal(lead.data.verified,false)
 const other=desk.leads.find(r=>r.data.title==='Invite only')
 assert.equal(other.data.draftIntro,undefined)
 assert.ok(!JSON.stringify(desk.leads).includes('private@example.invalid'))
 assert.ok(!JSON.stringify(await f.command('catalog')).includes(intro))
 assert.equal((await f.db.query('select * from coco.applications')).length,0)
 await f.op('marketSave',{id:lead.id,data:{...lead.data,draftIntro:'Tampered'}})
 await f.op('marketSave',{id:other.id,data:other.data})
 await f.op('profileSave',{data:{name:'Kjøkken',contact:'Team',menu:'Tacos',power:'16A',space:'4m',org:'123456789',email:'contact@example.invalid',phone:'+4790000000'}})
 const draft={market:lead.id,lead:lead.id,botReport:r.id}
 await assert.rejects(f.op('letterDraft',{...draft,market:other.id}),/marketStatus/)
 await assert.rejects(f.op('letterDraft',{...draft,botReport:randomUUID()}),/stale/)
 await assert.rejects(f.op('letterDraft',{...draft,lead:other.id}),/stale/)
 const made=await f.op('letterDraft',draft)
 assert.equal(made.contents.botReport,r.id)
 assert.ok(made.contents.body.includes(intro)&&made.contents.body.includes('Kjøkken')&&!made.contents.body.includes('Tampered'))
 assert.equal(made.contents.language,'sv')
 assert.equal(made.contents.enquiry,false)
 assert.equal(made.state,'draft')
 const local=await f.op('letterDraft',{market:lead.id})
 assert.equal(local.contents.generated,false)
 assert.match(local.contents.body,/Vänliga hälsningar/)
 await f.op('letterReview',{id:made.id,market:lead.id,changed:made.changed,subject:made.contents.subject,body:'Private revised copy'})
 const next=report([{...item,fee:'1 500 SEK'}])
 assert.equal((await f.respond(post(next))).status,200)
 await assert.rejects(f.op('letterDraft',draft),/stale/)
 await assert.rejects(f.op('letterDraft',{...draft,botReport:next.id}),/stale/)
 assert.equal((await f.op('letters',{market:lead.id})).length,2)
 // A later, less specific feed must not silently keep the old truck assurance.
 const generic=report([{...item,fee:'1 500 SEK',vendorFit:undefined,vendorEvidence:undefined,draftIntro:undefined}])
 const downgrade=await (await f.respond(post(generic))).json()
 assert.equal(downgrade.updated,1)
 assert.equal(downgrade.drafts||0,0)
 assert.equal((await f.db.query('select * from coco.research_usage')).length,0)
 assert.equal(f.messages.length,0)
})

test('Local application cutoffs use the same Nordic time across summer, winter and permit edits',async()=>{
 const {draftAllowed,matchesDraft,vendorFacts}=await import('../supabase/functions/coco/market-evidence.mjs')
 const data={opportunityType:'permit',deadline:'2027-01-22',deadlineTime:'16:00',vendorFit:'food_vendor',applicationState:'open'}
 assert.equal(vendorFacts(data).deadlineTime,'16:00')
 assert.equal(vendorFacts(data).opportunityType,'permit')
 assert.equal(vendorFacts({...data,deadlineTime:'24:00'}).deadlineTime,undefined)
 assert.equal(vendorFacts({...data,deadline:null}).deadlineTime,undefined)
 assert.equal(draftAllowed(data,data.deadline,Date.parse('2027-01-22T14:59:45Z')),true)
 assert.equal(draftAllowed(data,data.deadline,Date.parse('2027-01-22T15:00:00Z')),false)
 assert.equal(draftAllowed({...data,deadline:'2027-06-01'},'2027-06-01',Date.parse('2027-06-01T14:00:00Z')),false)
 assert.equal(matchesDraft({...data,deadlineTime:'17:00'},data),false)
 assert.equal(matchesDraft({...data,opportunityType:null},data),false)
})

test('Large market indexes preserve relevant Grok drafts and identify shared application links',async t=>{
 const {key,post}=pair()
 const f=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(f.close)
 const intro='Vi är intresserade av en plats för vår foodtruck. Vilka dagar finns det plats?'
 const shared='https://forms.example.invalid/summer'
 const list=Array.from({length:70},(_,i)=>({...row,name:'Stadsfestival '+i,location:'Stad '+i,
   source:'https://tour.example.invalid/event/'+i,apply:i<3?shared:shared+'/'+i,
   applyMethod:'form',vendorFit:'food_truck',vendorEvidence:'Foodtrucks får delta.',
   terms:'Föranmälan krävs',draftIntro:i===69?'':intro}))
 const payload=report(list)
 assert.equal((await (await f.respond(post(payload))).json()).accepted,70)
 const read=()=>f.op('desk',{section:'markets',marketIndex:true})
 const map=await read()
 const first=map.leads.find(v=>v.data.title===list[0].name)
 assert.equal(first.brief,true)
 assert.equal(first.hasIntro,true)
 assert.equal(map.leads.find(v=>v.data.title===list[69].name).hasIntro,undefined)
 assert.equal(map.leads.filter(v=>v.hasIntro).length,69)
 assert.equal(first.data.draftIntro,undefined)
 assert.equal(first.data.apply,undefined)
 const lead=await f.op('marketLead',{id:first.id})
 await f.op('marketSave',{id:first.id,data:{...lead.data,status:'apply'}})
 const board=await read()
 const saved=board.records.find(v=>v.id===first.id)
 assert.equal(saved.research.draftIntro,intro)
 assert.deepEqual(saved.sharedForm,{count:3,started:0})
 const same=board.leads.find(v=>v.data.title===list[1].name)
 const other=board.leads.find(v=>v.data.title===list[3].name)
 assert.deepEqual(same.sharedForm,{count:3,started:1})
 assert.equal(other.sharedForm,undefined)
 const latest=await f.op('marketFeed',{marketIndex:true,force:true})
 assert.equal(latest.records.find(v=>v.id===first.id).research.draftIntro,intro)
 await f.op('marketSave',{id:first.id,changed:saved.changed,data:{...saved.data,terms:'Andra villkor',apply:'https://other.example.invalid/form'}})
 const after=await read()
 const stale=after.records.find(v=>v.id===first.id)
 assert.equal(stale.research.draftIntro,undefined)
 assert.equal(stale.sharedForm,undefined)
 assert.deepEqual(after.leads.find(v=>v.id===same.id).sharedForm,{count:2,started:0})
 assert.equal((await f.db.query('select * from coco.applications')).length,0)
})

test('Research receipt identifies unsupported truck claims without exposing rejected evidence',async t=>{
 const {key,post}=pair()
 const f=await providers({env:{COCO_MARKET_REPORT_KEY:key}})
 t.after(f.close)
 const base={...row,vendorFit:'food_truck'}
 const payload=report([undefined,'x'.repeat(301),'Private address a@example.invalid','Arrangören välkomnar matvagnar.']
   .map((vendorEvidence,i)=>({...base,name:'Festival '+i,place:'Place '+i,source:'https://example.invalid/v/'+i,vendorEvidence})))
 const reply=await (await f.respond(post(payload))).json()
 assert.equal(reply.accepted,4)
 assert.deepEqual(reply.vendorEvidenceIssues,[1,2,3])
 const {leads,reports}=await f.op('desk',{section:'markets',marketIndex:true})
 const rows=leads.filter(v=>/^Festival [0-3]$/.test(v.data.title))
 assert.equal(rows.filter(v=>v.data.vendorFit==='food_truck').length,1)
 assert.equal(rows.filter(v=>v.data.vendorFit==='unknown').length,3)
 assert.deepEqual(reports[0].receipt.vendorEvidenceIssues,[1,2,3])
 assert.doesNotMatch(JSON.stringify([reply,rows]),/a@example\.invalid/)
 const retry=await (await f.respond(post(payload))).json()
 assert.equal(retry.duplicate,true)
 assert.deepEqual(retry.vendorEvidenceIssues,[1,2,3])
})
