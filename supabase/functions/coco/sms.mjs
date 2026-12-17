import {requireOK as ok,uuid} from './catalog.mjs'

// One logical job per (paid order, notification kind). Only an explicit
// non-acceptance can be retried without risking a duplicate handset message.
const code=o=>'#'+String(o.pickup_num).padStart(3,'0')
// This is the sales template. The private sandbox and public test site
// supply their own clearly labelled messages and never use a live locale
// template. Only trusted truck details may appear in the message.
export function orderMessage(o,home){
  const label=s=>s.replace(/[\r\n]+/g,' ').trim()
  const ref=code(o),truck=label(o.snapshot.truckName)
  const url=home+'#receipt-'+o.token
  const location=label(o.snapshot.location||'')
  const at=location&&location!==truck?' - '+location:''
  const received=o.kind==='receipt'
  if(o.locale==='en')return received
    ?'Order '+ref+' at '+truck+' received. Track or stop texts: '+url
    :ref+' is ready for pickup at '+truck+at
  if(o.locale==='fa')return received
    ?'سفارش \u2066'+ref+'\u2069 در \u2066'+truck+'\u2069 ثبت شد. پیگیری یا لغو پیامک: '+url
    :'سفارش \u2066'+ref+'\u2069 در \u2066'+truck+'\u2069 آمادهٔ تحویل است.'+at
  return received
    ?'Bestilling '+ref+' hos '+truck+' er mottatt. Status / stopp SMS: '+url
    :ref+' er klar for henting hos '+truck+at
}
export function messages({db,env,send=fetch,home,formatTest}){
  const {TWILIO_ACCOUNT_SID:account,TWILIO_MESSAGING_SERVICE_SID:service,TWILIO_KEY:key,TWILIO_SECRET:secret,TWILIO_AUTH_TOKEN:auth,TWILIO_CALLBACK:url,SMS_SUPPORT:support}=env
  const enabled=!!(home&&account&&service&&key&&secret&&auth&&url&&support&&env.SMS_ENABLED==='true')
  const statusURL=id=>url+'?job='+id
  async function deliver(o){
    const text=formatTest?formatTest(o.kind,code(o),o.token,o.snapshot,o.locale):orderMessage(o,home)
    let state='unknown',sid=null,reason='no_response',delay=0
    try{
      const r=await send('https://api.twilio.com/2010-04-01/Accounts/'+account+'/Messages.json',{
        method:'POST',headers:{Authorization:'Basic '+btoa(key+':'+secret)},
        body:new URLSearchParams({MessagingServiceSid:service,To:o.contact,Body:text,StatusCallback:statusURL(o.delivery_id)}),
        signal:AbortSignal.timeout(8000)
      })
      if(r.ok){
        sid=(await r.json()).sid||null
        if(sid){state='sent';reason=null}
      }else if(r.status===429&&o.attempts<5){
        state='queued';reason='rate_limit'
        delay=Math.max(2**o.attempts,Math.min(120,Number(r.headers?.get('retry-after'))||0))
      }else{
        if(r.status<500)state='failed'
        reason='http_'+r.status
      }
    }catch{/* Use the signed callback to settle ambiguous network failures. */}
    if(reason)console.warn('COCO SMS',o.kind,state,reason)
    await db.query(`update coco.outbox set state=$2,sid=$3,reason=$4,due=now()+$5::integer*interval '1 second'
      where delivery_id=$1 and state='sending'`,[o.delivery_id,state,sid,reason,delay])
  }
  async function drain(){
    if(!enabled)return
    await db.query("update coco.outbox set state='unknown',reason='worker_timeout' where state='sending' and (claimed_at is null or claimed_at<now()-interval '60 seconds')")
    const jobs=await db.query(`with pending as (
        select b.delivery_id from coco.outbox b join coco.orders o using(num)
        where b.state='queued' and b.due<=now() and o.state='paid' and o.stage<3
          and o.consent is not null and o.contact is not null and o.paid>now()-interval '4 hours'
          and (b.kind='receipt' or (o.stage=2 and not exists(
            select 1 from coco.outbox r where r.num=b.num and r.kind='receipt' and r.state in ('queued','sending')
          )))
        order by b.due limit 12 for update of b skip locked
      )
      update coco.outbox b set state='sending',claimed_at=now(),attempts=attempts+1
      from coco.orders o,pending p where b.delivery_id=p.delivery_id and o.num=b.num and b.state='queued'
      returning b.delivery_id,b.kind,b.attempts,o.token,o.pickup_num,o.snapshot,o.contact,o.locale`)
    const results=await Promise.allSettled(jobs.map(deliver))
    if(results.some(r=>r.status==='rejected'))console.warn('COCO SMS job storage failure')
  }
  async function callback(raw,sig,id){
    ok(enabled&&sig&&uuid(id),'signature',403)
    const fields=new URLSearchParams(raw),enc=new TextEncoder()
    const data=statusURL(id)+[...new Set(fields.keys())].sort().map(k=>k+[...new Set(fields.getAll(k))].sort().join(k)).join('')
    const hmac=await crypto.subtle.importKey('raw',enc.encode(auth),{name:'HMAC',hash:'SHA-1'},false,['verify'])
    let valid=false
    try{valid=await crypto.subtle.verify('HMAC',hmac,Uint8Array.from(atob(sig),c=>c.charCodeAt(0)),enc.encode(data))}catch{}
    ok(valid&&fields.get('AccountSid')===account,'signature',403)
    const state=fields.get('MessageStatus'),sid=fields.get('MessageSid')
    if(!sid||!['accepted','queued','sent','delivered','failed','undelivered'].includes(state))return
    const failed=['failed','undelivered'].includes(state)
    if(failed)console.warn('COCO SMS delivery failed')
    await db.query(`update coco.outbox set state=$2,sid=$3,reason=$4 where delivery_id=$1
      and (sid is null or sid=$3) and state not in ('delivered','failed','undelivered')`,
      [id,['accepted','queued'].includes(state)?'sent':state,sid,failed?'delivery_failed':null])
  }
  return {enabled,callback,drain}
}
