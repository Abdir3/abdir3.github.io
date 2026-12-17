import {requireOK as ok,uuid} from './catalog.mjs'
import {normalizeMarket,locator,initialLeads} from './markets.mjs'

// Ed25519 gives the bot an upload-only identity. The Edge Function needs the
// public half only. Never reserialize body bytes before verifying a signature.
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
async function authenticate(req,env,now){
  const key=unbase64(env.COCO_MARKET_REPORT_KEY,32)
  ok(key,'reportOff',503)
  ok((req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()==='application/json','json',415)
  const time=req.headers.get('x-coco-time'),signature=unbase64(req.headers.get('x-coco-signature'),64)
  ok(signature&&/^\d{10}$/.test(time)&&Math.abs(now-time*1000)<=300000,'signature',401)
  const body=await readBody(req)
  const prefix=encode('COCO-MARKETS-1\n'+time+'\n')
  const bytes=new Uint8Array(prefix.length+body.length)
  bytes.set(prefix);bytes.set(body,prefix.length)
  const publicKey=await crypto.subtle.importKey('raw',key,'Ed25519',false,['verify'])
  ok(await crypto.subtle.verify('Ed25519',publicKey,signature,bytes),'signature',401)
  const hash=await crypto.subtle.digest('SHA-256',body)
  const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  let report
  try{report=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body))}
  catch{ok(false,'invalidJSON')}
  ok(uuid(report?.id)&&typeof report.createdAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(report.createdAt),'reportFields')
  const created=Date.parse(report.createdAt)
  ok(Number.isFinite(created)&&created<=now+300000,'reportDate')
  ok(typeof report.summary==='string'&&report.summary.trim()&&report.summary.length<=1200&&
     !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(report.summary),'reportSummary')
  ok(Array.isArray(report.items)&&report.items.length<=100,'marketCount')
  return {id:report.id.toLowerCase(),digest,created:new Date(created).toISOString(),summary:report.summary.trim(),items:report.items}
}
const inArea=(d,k)=>k==='SE'?d.lat>=55&&d.lat<=69.2&&d.lng>=10.8&&d.lng<=24.3:
 (d.lat>=57.8&&d.lat<=71.4&&d.lng>=4&&d.lng<=31.3)||(d.lat>=74&&d.lat<=81&&d.lng>=8&&d.lng<=36)
const keyOf=d=>d.title.toLowerCase().replace(/(?:\s+|^)20\d\d\b/g,'').replace(/['’\u2010-]/g,'').replace(/\s+/g,' ').trim()
const sameEvent=(a,b)=>a.date&&a.date===b.date&&keyOf(a)===keyOf(b)&&
  (a.location.toLowerCase()===b.location.toLowerCase()||a.lat!=null&&b.lat!=null&&
    Math.abs(a.lat-b.lat)<.025&&Math.abs(a.lng-b.lng)<.04)
function normalizeFinding(v,lastDate){
  const data=normalizeMarket(v)
  ok(['NO','SE'].includes(v.country),'country')
  ok(data.checked&&data.checked<=lastDate,'checked')
  ok(!data.end||data.end>=lastDate,'past')
  ok(data.date||data.deadline||data.terms||data.requirements,'missingDetails')
  ok(!data.apply||data.apply.startsWith('https://'),'marketLink')
  for(const url of [data.source,data.mapSource,data.feeSource,data.dateSource,data.apply].filter(Boolean)){
    const {hostname,port}=new URL(url)
    ok(!port&&/\.[a-z]{2,}$/i.test(hostname)&&!/\.(localhost|local|internal|lan|home)$/i.test(hostname),'marketLink')
  }
  if(!data.mapSource||!inArea(data,v.country))data.lat=data.lng=null
  return data
}
const byKey=(rows,d)=>rows.find(r=>r.locator===locator(d))||rows.find(r=>sameEvent(r.data,d))
const known=initialLeads.map(r=>({...r,locator:locator(r.data)}))

export async function receiveReport(req,db,env,now=Date.now()){
  const {id,digest,created,summary,items}=await authenticate(req,env,now)
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'}).format(new Date(now))
  const skipped=[],rows=[]
  for(const [i,v] of items.entries()){
    try{
      const data=normalizeFinding(v,day)
      ok(encode(locator(data)).length<2300,'marketLink')
      ok(!byKey(rows,data),'duplicate')
      rows.push({data,locator:locator(data)})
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
    const receipt={id,accepted:rows.length,added:0,updated:0,unchanged:0,older:0,mapped:0,skipped}
    for(const {data} of rows){
      const match=byKey(leads,data),curated=byKey(known,data)
      const old=match||curated
      const key=old?.locator||locator(data)
      const prior=old?.data
      let change=old?'updated':'added'
      if(prior?.checked>data.checked||prior?.research?.created>created)change='older'
      else if(prior&&Object.keys(data).every(field=>['checked','verified'].includes(field)||data[field]===prior[field]))change='unchanged'
      const suggestion={...data,research:{id,created}}
      let lead=old?.id
      if(change!=='older'){
        const [saved]=await q('insert into coco.market_leads(locator,data) values($1,$2::text::jsonb) '+
          'on conflict(locator) do update set data=excluded.data,checked=clock_timestamp() returning id',[key,JSON.stringify(suggestion)])
        lead=saved.id
      }
      receipt[change]++
      if(data.lat!=null)receipt.mapped++
      findings.push({lead,change,data})
    }
    await q('insert into coco.market_reports(id,digest,created,summary,receipt,findings) values($1,$2,$3,$4,$5::text::jsonb,$6::text::jsonb)',
      [id,digest,created,summary,JSON.stringify(receipt),JSON.stringify(findings)])
    return {...receipt,duplicate:false}
  })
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
