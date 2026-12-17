import {handler} from './http.mjs'
import {settings,digest} from './test-settings.mjs'
import {requireOK as ok} from './catalog.mjs'

const home='https://abdir3.github.io/street-duo/'
const testOrders=/\bcoco\.(orders|outbox|events|pickup_counters|pickup|presence)\b/g

// Only server-owned SQL runs through this adapter. Staff, menu, bookings and
// market tools stay in place. No order statement can touch the sales ledger.
export function siteTestDatabase(source){
 const wrap=q=>(text,values=[])=>{
   if(/\bcoco\.(?:refunds|demo)\b/i.test(text))throw Error('No test refunds')
   const sql=text.replace(testOrders,'coco_site_test.$1')
   if(/\bcoco\.(orders|outbox|events|pickup_counters|pickup|presence)\b/i.test(sql))
     throw Error('Order namespace')
   return q(sql,values)
 }
 return {query:wrap(source.query),tx:f=>source.tx(q=>f(wrap(q)))}
}

function message(kind,number,token,snapshot){
 const truck=snapshot.truckName.replace(/ê/g,'e').replace(/[^a-zA-Z0-9åÅæÆøØ -]/g,'').trim().slice(0,24)||'COCO'
 const ref=number.replace(/^#/,'D')
 return kind==='receipt'
  ?'COCO TEST '+ref+' - '+truck+'. Ingen trekk. Status / stopp SMS: '+home+'#receipt-'+token
  :'COCO TEST '+ref+' - '+truck+' er klar. Dette er en test. Ingen mat skal hentes.'
}

export async function siteTest({raw,db:source,makeStripe,send=fetch,...options}){
 const {env:secrets,stripeOK,smsOK,contact}=settings(raw)
 // Test and live transports must never share a checkout. Fail closed on a
 // configuration conflict, even if a live key exists in the same project.
 ok(raw.COCO_SITE_TEST==='enabled'&&raw.SITE_ORIGIN?.replace(/\/$/,'')===new URL(home).origin&&
   raw.PAYMENTS_ENABLED!=='true'&&raw.SMS_ENABLED!=='true','mode',503)
 const texts=smsOK&&raw.COCO_SITE_SMS==='approved'
 const env={...raw,...secrets,STRIPE_SECRET_KEY:stripeOK?secrets.STRIPE_SECRET_KEY:'',
   PAYMENTS_ENABLED:String(stripeOK),SMS_ENABLED:String(texts),
   TWILIO_CALLBACK:raw.SUPABASE_URL+'/functions/v1/coco/twilio'}
 const recipient=async phone=>texts&&await digest(phone)===contact
 const sendApproved=async (url,request)=>{
   const data=request.body
   if(!await recipient(data.get('To')||'')||data.get('MessagingServiceSid')!==env.TWILIO_MESSAGING_SERVICE_SID||
      !/^COCO TEST D\d+ - [a-zA-Z0-9åÅæÆøØ .#:/-]+$/.test(data.get('Body')||'')||data.get('Body').length>160)
     return new Response(null,{status:403})
   return send(url,{...request,redirect:'error'})
 }
 // Called while holding the store lock. Parallel submissions and separate
 // isolates share these limits, and a retry reuses the existing reservation.
 async function limit(q,consent){
   const [counts]=await q(`select count(*) filter(where submitted>now()-interval '10 minutes')::int as recent,
     count(*) filter(where consent is not null and state<>'rejected')::int as texts,
     count(*) filter(where consent is not null and state<>'rejected' and submitted>now()-interval '30 seconds')::int as burst
     from coco.orders where submitted>now()-interval '24 hours'`)
   ok(counts.recent<40,'limit',429)
   if(consent)ok(counts.texts<5&&counts.burst===0,'sms_limit',429)
 }
 const profile={isolated:true,site:true,home,open:()=>stripeOK,recipient,limit,
   formatMessage:message,finance:source.query}
 return handler({...options,env,db:siteTestDatabase(source),testProfile:profile,
   stripe:stripeOK?makeStripe(env.STRIPE_SECRET_KEY):null,send:sendApproved,allowTestTransport:true})
}
