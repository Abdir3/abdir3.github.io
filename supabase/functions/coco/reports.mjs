import {requireOK as ok,uuid} from './catalog.mjs'
import {normalizeMarket,locator,initialLeads,sameEvent} from './markets.mjs'

// Ed25519 gives the bot an upload-only identity. The Edge Function needs the
// public half only. Never reserialize body bytes before verifying a signature.
import {checkedAreas,cleanIntro,matchesDraft} from './market-evidence.mjs'

const maxSize=512*1024
const encode=s=>new TextEncoder().encode(s)
const unbase64=(s,n)=>{
  if(typeof s!=='string'||s.length!==4*Math.ceil(n/3))return
  try{
    const bytes=atob(s)
    if(bytes.length===n&&btoa(bytes)===s)return Uint8Array.from(bytes,c=>c.charCodeAt(0))
  }catch{/* Invalid base64. */}
}
export const reportEnabled=env=>!!unbase64(env.COCO_MARKET_REPORT_KEY,32)
async function readBody(req){
  ok(+req.headers.get('content-length')<=maxSize,'size',413)
  const reader=req.body?.getReader()
  ok(reader,'empty')
  const chunks=[]
  let size=0
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>maxSize){await reader.cancel();ok(false,'size',413)}
    chunks.push(value)
  }
  const body=new Uint8Array(size)
  let position=0
  for(const chunk of chunks){body.set(chunk,position);position+=chunk.length}
  return body
}
async function authenticate(req,env,now,domain){
  const key=unbase64(env.COCO_MARKET_REPORT_KEY,32)
  ok(key,'reportOff',503)
  ok((req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()==='application/json','json',415)
  const time=req.headers.get('x-coco-time'),signature=unbase64(req.headers.get('x-coco-signature'),64)
  ok(signature&&/^\d{10}$/.test(time)&&Math.abs(now-time*1000)<=300000,'signature',401)
  const body=await readBody(req)
  const prefix=encode(domain+'\n'+time+'\n')
  const bytes=new Uint8Array(prefix.length+body.length)
  bytes.set(prefix);bytes.set(body,prefix.length)
  const publicKey=await crypto.subtle.importKey('raw',key,'Ed25519',false,['verify'])
  ok(await crypto.subtle.verify('Ed25519',publicKey,signature,bytes),'signature',401)
  const hash=await crypto.subtle.digest('SHA-256',body)
  const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  let report
  try{report=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body))}
  catch{ok(false,'invalidJSON')}
  return {report,digest}
}
async function decodeReport(req,env,now){
  const {report,digest}=await authenticate(req,env,now,'COCO-MARKETS-1')
  ok(uuid(report?.id)&&typeof report.createdAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(report.createdAt),'reportFields')
  const created=Date.parse(report.createdAt)
  ok(Number.isFinite(created)&&created<=now+300000,'reportDate')
  ok(typeof report.summary==='string'&&report.summary.trim()&&report.summary.length<=1200&&
     !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(report.summary),'reportSummary')
  ok(Array.isArray(report.items)&&report.items.length<=100,'marketCount')
  const requestIds=report.requestIds??[]
  ok(Array.isArray(requestIds)&&requestIds.length<=5&&requestIds.every(uuid),'requestIds')
  return {id:report.id.toLowerCase(),digest,created:new Date(created).toISOString(),summary:report.summary.trim(),items:report.items,requestIds,coverage:report.coverage}
}
const inArea=(d,k)=>k==='SE'?d.lat>=55&&d.lat<=69.2&&d.lng>=10.8&&d.lng<=24.3:
 (d.lat>=57.8&&d.lat<=71.4&&d.lng>=4&&d.lng<=31.3)||(d.lat>=74&&d.lat<=81&&d.lng>=8&&d.lng<=36)
function normalizeFinding(v,lastDate){
  const data=normalizeMarket(v)
  ok(['NO','SE'].includes(v.country),'country')
  ok(data.checked&&data.checked<=lastDate,'checked')
  ok(!data.end||data.end>=lastDate,'past')
  ok(data.date||data.deadline||data.terms||data.requirements,'missingDetails')
  // Some public calls for vendors list only an email. Keep the organizer's
  // HTTPS page and discard the email instead of dropping the whole finding.
  if(data.apply.startsWith('mailto:'))data.apply=''
  ok(!data.apply||data.apply.startsWith('https://'),'marketLink')
  for(const url of [data.source,data.mapSource,data.feeSource,data.dateSource,data.apply].filter(Boolean)){
    const {hostname,port}=new URL(url)
    ok(!port&&/\.[a-z]{2,}$/i.test(hostname)&&!/\.(localhost|local|internal|lan|home)$/i.test(hostname),'marketLink')
  }
  if(!data.mapSource||!inArea(data,v.country))data.lat=data.lng=null
  return data
}
const byKey=(rows,d)=>{
  const key=locator(d)
  return rows.find(r=>r.locator===key)||rows.find(r=>sameEvent(r.data,d))
}
const known=initialLeads.map(r=>({...r,locator:locator(r.data)}))

export async function receiveReport(req,db,env,now=Date.now()){
  const {id,digest,created,summary,items,requestIds,coverage}=await decodeReport(req,env,now)
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'}).format(new Date(now))
  const skipped=[],rows=[],draftIssues=[],vendorEvidenceIssues=[]
  for(const [i,v] of items.entries()){
    try{
      const data=normalizeFinding(v,day)
      if(v.draftIntro){
        const intro=cleanIntro(v.draftIntro,data,day,now)
        if(intro)data.draftIntro=intro
        else draftIssues.push(i+1)
      }
      ok(encode(locator(data)).length<2300,'marketLink')
      ok(!byKey(rows,data),'duplicate')
      // Preserve the opportunity, but tell the sender which rows lost
      // their food-truck claim because the evidence was absent or unsafe.
      if(v.vendorFit==='food_truck'&&data.vendorFit==='unknown')vendorEvidenceIssues.push(i+1)
      rows.push({data,locator:locator(data),keepVenue:v.clearPoint!==true&&v.lat==null&&v.lng==null&&!v.mapSource})
    }catch(e){
      if(!e.status)throw e
      skipped.push({row:i+1,reason:e.message})
    }
  }
  return db.tx(async q=>{
    // One order of commits for competing runs and safe retries. No ticket,
    // menu or application locks are taken here.
    await q('select pg_advisory_xact_lock(617714159)')
    const [existing]=await q('select digest,receipt from coco.market_reports where id=$1',[id])
    if(existing){
      ok(existing.digest===digest,'reportConflict',409)
      return {...existing.receipt,duplicate:true}
    }
    const [limit]=await q("select count(*)::int n from coco.market_reports where received>now()-interval '1 hour'")
    ok(limit.n<24,'limit',429)
    const leads=await q("select id,locator,data from coco.market_leads where coalesce(data->>'end','9999')>=$1 order by checked desc",[day])
    const findings=[]
    const receipt={id,accepted:rows.length,added:0,updated:0,unchanged:0,older:0,mapped:0,skipped,...checkedAreas(coverage,day),
      ...(vendorEvidenceIssues.length?{vendorEvidenceIssues}:{}),...(draftIssues.length?{draftIssues}:{})}
    for(const {data,keepVenue} of rows){
      const match=byKey(leads,data),curated=byKey(known,data)
      const old=match||curated
      const key=old?.locator||locator(data)
      const prior=old?.data
      // A new deadline or fee often comes without a fresh map lookup.
      // Carry only a sourced point for the identical event and venue.
      // A move, a new date, an invalid replacement or an explicit removal
      // must not put an obsolete pin back on the operator's map.
      if(keepVenue&&prior?.mapSource&&prior.lat!=null&&prior.lng!=null&&prior.country===data.country&&
          data.date&&data.date===prior.date&&data.location===prior.location&&inArea(prior,data.country)){
        Object.assign(data,{lat:prior.lat,lng:prior.lng,mapSource:prior.mapSource})
      }
      // A signed draft can change without turning an unchanged opportunity
      // into another alert. Never inherit the old draft after a material edit.
      let change=old?'updated':'added'
      if(prior?.checked>data.checked||prior?.research?.created>created)change='older'
      else if(prior&&matchesDraft(prior,data)&&Object.keys(data).every(field=>['checked','verified','draftIntro'].includes(field)||data[field]===prior[field]))change='unchanged'
      if(change==='unchanged'&&!data.draftIntro&&prior?.draftIntro){
        const intro=cleanIntro(prior.draftIntro,data,day,now)
        if(intro)data.draftIntro=intro
      }
      if(change!=='older'&&data.draftIntro)receipt.drafts=(receipt.drafts||0)+1
      const suggestion={...data,research:{id,created}}
      let lead=old?.id
      if(change!=='older'){
        const [saved]=await q('insert into coco.market_leads(locator,data) values($1,$2::text::jsonb) '+
          'on conflict(locator) do update set data=excluded.data,checked=clock_timestamp() returning id',[key,JSON.stringify(suggestion)])
        lead=saved.id
        // A provisional, undated listing can become several dates in a
        // single report. Only the first occurrence inherits its history.
        if(match)match.data=suggestion
        else leads.push({id:lead,locator:key,data:suggestion})
      }
      receipt[change]++
      if(data.lat!=null)receipt.mapped++
      findings.push({lead,change,data})
    }
    await q('insert into coco.market_reports(id,digest,created,summary,receipt,findings) values($1,$2,$3,$4,$5::text::jsonb,$6::text::jsonb)',
      [id,digest,created,summary,JSON.stringify(receipt),JSON.stringify(findings)])
    if(requestIds.length&&!skipped.length){
      receipt.areas=[]
      for(const requestId of new Set(requestIds)){
        const [linked]=await q('update coco.market_requests set report=$1 where id=$2 and report is null and cancelled is null returning area',[id,requestId])
        if(linked)receipt.areas.push(linked.area)
      }
      await q('update coco.market_reports set receipt=$2::text::jsonb where id=$1',[id,JSON.stringify(receipt)])
    }
    return {...receipt,duplicate:false}
  })
}

// Count a festival once across retries, corrections and rechecks. An
// event first added during this window stays "new" after a correction.
// The range includes today and the six prior calendar days in Oslo.
const week=`select item->>'lead' as lead, bool_or(item->>'change'='added') as added
  from coco.market_reports r cross join lateral jsonb_array_elements(r.findings) as f(item)
  where received >= (date_trunc('day',now() at time zone 'Europe/Oslo') - interval '6 days') at time zone 'Europe/Oslo'
    and item->>'lead' is not null and item->>'change' in ('added','updated')
  group by item->>'lead'`
export async function marketWeek(query){
 const [row]=await query(`select coalesce(jsonb_object_agg(lead,added),'{}'::jsonb) as changes from (${week}) events`)
 return row.changes
}

// A shift overview needs just the latest arrival and counts. Full reports
// and public evidence are read only when the operator opens Markets.
export async function reportSummary(query){
 const [row]=await query(`select
   (select jsonb_build_object('received',received,'accepted',receipt->'accepted','added',receipt->'added',
      'mapped',receipt->'mapped','skipped',jsonb_array_length(receipt->'skipped'))
    from coco.market_reports order by received desc,id desc limit 1) as latest,
   (select count(*)::int from coco.market_requests where report is null and cancelled is null) as pending,
   count(*) filter(where added)::int as added,count(*) filter(where not added)::int as updated
   from (${week}) events`)
 return row
}

export const recentReports=(db,before=null)=>db.query(
 'select id,created,received,summary,receipt from coco.market_reports '+
 (before?'where (received,id)<(select received,id from coco.market_reports where id=$1) ':'')+
 'order by received desc,id desc limit 12',before?[before]:[])
export async function openReport(db,id){
  ok(uuid(id))
  const [report]=await db.query('select id,created,received,summary,receipt,findings from coco.market_reports where id=$1',[id])
  ok(report,'marketMissing',404)
  return report
}

// Use the approved, read-only COCO directory. Never relay a search string,
// an arbitrary URL, a staff name or an order detail to the desktop bot.
const directory=new Map()
async function lookup(p,readPlaces){
 const {country,rank,radiusKm}=p
 ok(['NO','SE'].includes(country)&&Number.isInteger(rank)&&rank>=0&&rank<100000&&[10,50,100,200].includes(radiusKm),'marketPoint')
 const path='https://abdir3.github.io/street-duo/assets/places-'+country.toLowerCase()+'.json'
 let index
 try{
   if(readPlaces)index=await readPlaces(country)
   else{
     const cached=directory.get(country)
     if(cached&&Date.now()-cached.fetched<3600000)index=cached.index
     else{
       const r=await fetch(path,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8500)})
       if(!r.ok)throw Error('directory')
       index=await r.json()
       if(index.version===1&&index.country===country)directory.set(country,{index,fetched:Date.now()})
     }
   }
 }catch{ok(false,'directory',503)}
 ok(index?.country===country&&index.version===1&&Array.isArray(index.places),'directory',503)
 const row=index.places[rank]
 ok(row&&row[0]===p.place&&row[2]===p.lat&&row[3]===p.lng,'directoryChanged',409)
 const [place,code,lat,lng]=row
 return {place,country,lat,lng,region:index.regions[code.slice(0,2)]||'',municipality:index.towns[code]||'',radiusKm}
}
const activeRequests="select id,area,created from coco.market_requests where report is null and cancelled is null order by created,id"
export const pendingRequests=async q=>q(activeRequests)
export async function queueRequest(db,env,p,readPlaces){
 ok(reportEnabled(env),'reportOff',409)
 const area=await lookup(p,readPlaces)
 return db.tx(async q=>{
   await q('select pg_advisory_xact_lock(617714159)')
   const rows=await pendingRequests(q)
   if(rows.some(r=>r.area.country===area.country&&r.area.lat===area.lat&&r.area.lng===area.lng&&r.area.radiusKm===area.radiusKm))return rows
   ok(rows.length<100,'limit',429)
   const [saved]=await q('insert into coco.market_requests(area) values($1::text::jsonb) returning id,area,created',[JSON.stringify(area)])
   return [...rows,saved]
 })
}
export async function cancelRequest(db,id){
 ok(uuid(id))
 return db.tx(async q=>{
   await q("update coco.market_requests set cancelled=clock_timestamp() where id=$1 and cancelled is null and report is null",[id])
   return pendingRequests(q)
 })
}
export async function readRequests(req,db,env,now=Date.now()){
 const {report}=await authenticate(req,env,now,'COCO-MARKET-REQUESTS-1')
 ok(report&&typeof report==='object'&&!Array.isArray(report)&&!Object.keys(report).length,'request')
 const rows=await db.query(activeRequests+' limit 5')
 return {requests:rows.map(({id,area})=>({id,...area}))}
}
