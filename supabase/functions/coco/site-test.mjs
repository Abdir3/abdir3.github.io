import {handler} from './http.mjs'
import {mobileNumber} from './service.mjs'
import {settings,digest} from './test-settings.mjs'
import {mtClient,mtConfigured} from './vipps-mt.mjs'
import {testWalletDomain} from './google-pay.mjs'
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

function message(kind,number,token,snapshot,locale){
 const truck=snapshot.truckName.replace(/ê/g,'e').replace(/[^a-zA-Z0-9åÅæÆøØ -]/g,'').trim().slice(0,20)||'COCO'
 const ref=number.replace(/^#/,'D')
 const lead='COCO TEST '+ref+' - '+truck
 if(locale==='en'||locale==='fa')return kind==='receipt'
  ?lead+'. No charge. Track / stop SMS: '+home+'#receipt-'+token
  :lead+' is ready. Test only. No food to collect.'
 return kind==='receipt'
  ?lead+'. Ingen trekk. Status / stopp SMS: '+home+'#receipt-'+token
  :lead+' er klar. Dette er en test. Ingen mat skal hentes.'
}

export async function siteTest({raw,db:source,makeStripe,send=fetch,...options}){
 const {env:secrets,stripeOK,smsOK,transportOK,contact}=settings(raw)
 // Test and live transports must never share a checkout. Fail closed on a
 // configuration conflict, even if a live key exists in the same project.
 ok(raw.COCO_SITE_TEST==='enabled'&&raw.SITE_ORIGIN?.replace(/\/$/,'')===new URL(home).origin&&
   raw.PAYMENTS_ENABLED!=='true'&&raw.SMS_ENABLED!=='true','mode',503)
 // Only this test storefront can opt into order-based messaging.
 // The private one-order sandbox still requires a matching recipient hash.
 const orderTexts=transportOK&&raw.COCO_SITE_SMS==='orders'
 const texts=orderTexts||(smsOK&&raw.COCO_SITE_SMS==='approved')
 const env={...raw,...secrets,STRIPE_SECRET_KEY:stripeOK?secrets.STRIPE_SECRET_KEY:'',
   PAYMENTS_ENABLED:String(stripeOK),SMS_ENABLED:String(texts),
   TWILIO_CALLBACK:raw.SUPABASE_URL+'/functions/v1/coco/twilio'}
 const recipient=async phone=>{
   try{return texts&&mobileNumber(phone)===phone&&(orderTexts||await digest(phone)===contact)}
   catch{return false}
 }
 const sendOrderMessage=async (url,request)=>{
   const data=request.body
   if(!await recipient(data.get('To')||'')||data.get('MessagingServiceSid')!==env.TWILIO_MESSAGING_SERVICE_SID||
      !/^COCO TEST D\d+ - [a-zA-Z0-9åÅæÆøØ .#:/-]+$/.test(data.get('Body')||'')||data.get('Body').length>160)
     return new Response(null,{status:403})
   return send(url,{...request,redirect:'error'})
 }
 const wallet=mtConfigured(raw)?mtClient(raw,options.walletTransport,options.clock):null
 const stripe=stripeOK?makeStripe(env.STRIPE_SECRET_KEY):null
 const profile={isolated:true,site:true,home,open:()=>stripeOK,recipient,
   domain:raw.COCO_TEST_GOOGLE_PAY==='off'?null:testWalletDomain(stripe,options.clock),
   wallet,walletEnabled:!!wallet&&raw.COCO_TEST_VIPPS_ENABLED==='true',
   formatMessage:message,finance:source.query}
 return handler({...options,env,db:siteTestDatabase(source),testProfile:profile,
   stripe,send:sendOrderMessage,allowTestTransport:true})
}
