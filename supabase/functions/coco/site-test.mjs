import {handler} from './http.mjs'
import {mobileNumber} from './service.mjs'
import {settings,digest} from './test-settings.mjs'
import {mtClient,mtConfigured} from './vipps-mt.mjs'
import {testWalletDomain} from './google-pay.mjs'
import {requireOK as ok,uuid} from './catalog.mjs'
import {shopAddress} from './site.mjs'
import {confirmationText} from './sms.mjs'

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

// One optional HTTPS root controlled by the operator. Never use an arbitrary
// request origin or a preview deployment as the storefront or SMS destination.
function testStorefront(value){
 if(!value)return null
 try{
   const url=new URL(value)
   const root=shopAddress({PUBLIC_SITE_URL:value,SITE_ORIGIN:url.origin})
   if(root!==url.origin+'/'||url.hostname.endsWith('.pages.dev')||root.length>65)return null
   return root
 }catch{return null}
}

function message(kind,number,token,snapshot,locale,ahead,custom){
 const truck=snapshot.truckName.replace(/ê/g,'e').replace(/[^a-zA-Z0-9åÅæÆøØ -]/g,'').trim().slice(0,20)||'COCO'
 const ref=number.replace(/^#/,'D')
 const lead='COCO '+ref+' - '+truck
 const receipt=(custom&&snapshot.receiptHome===custom?custom:home)+'#receipt-'+token
 const en=locale==='en'||locale==='fa'
 if(kind==='receipt')return confirmationText(ref,ahead,en,receipt)
 return lead+(en?'. Status: Ready. No food to collect.':'. Status: Klar. Ingen mat til henting.')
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
 const custom=testStorefront(raw.COCO_TEST_SITE_URL)
 const receiptPrefixes=[custom,home].filter(Boolean).map(root=>root+'#receipt-')
 // Only the fixed confirmation and ready templates can use this test
 // transport. Validate the exact confirmation including its first-party link.
 function validBody(body){
   if(!body||body.length>160)return false
   if(/^COCO D\d+ - [a-zA-Z0-9åÅæÆøØ -]{1,20}\. Status: (?:Klar\. Ingen mat til henting|Ready\. No food to collect)\.$/.test(body))return true
   const lines=body.split('\n'),link=lines.pop()
   const prefix=receiptPrefixes.find(start=>link.startsWith(start))
   if(!prefix||!uuid(link.slice(prefix.length)))return false
   const ref=lines.join('\n').match(/\bD\d+\b/)?.[0]
   const count=lines.at(-2)?.match(/^\d+/)?.[0]
   if(!ref||!count||!Number.isSafeInteger(Number(count)))return false
   return body===confirmationText(ref,Number(count),false,link)||body===confirmationText(ref,Number(count),true,link)
 }
 const sendOrderMessage=async (url,request)=>{
   const data=request.body
   if(!await recipient(data.get('To')||'')||data.get('MessagingServiceSid')!==env.TWILIO_MESSAGING_SERVICE_SID||
     !validBody(data.get('Body')))
     return new Response(null,{status:403})
   return send(url,{...request,redirect:'error'})
 }
 const wallet=mtConfigured(raw)?mtClient(raw,options.walletTransport,options.clock):null
 const stripe=stripeOK?makeStripe(env.STRIPE_SECRET_KEY):null
 const profile={isolated:true,site:true,home,open:()=>stripeOK,recipient,
   domain:raw.COCO_TEST_GOOGLE_PAY==='off'?null:testWalletDomain(stripe,options.clock),
   wallet,walletEnabled:!!wallet&&raw.COCO_TEST_VIPPS_ENABLED==='true',
    simulateVipps:!wallet&&raw.COCO_TEST_VIPPS_ENABLED!=='true'&&raw.COCO_TEST_VIPPS_SIMULATION==='on',
   formatMessage:(...args)=>message(...args,custom),finance:source.query}
 const shared={...options,db:siteTestDatabase(source),stripe,send:sendOrderMessage,allowTestTransport:true}
 const original=await handler({...shared,env,testProfile:profile})
 if(!custom)return original
 // Existing QR, callback and worker URLs stay intact. A second storefront
 // shares the same D ledger and staff, never the original wallet registration.
 const origin=new URL(custom).origin
 const branded=await handler({...shared,env:{...env,SITE_ORIGIN:origin},
   testProfile:{...profile,home:custom,custom:true,domain:null,wallet:null,walletEnabled:false}})
 return {work:original.work,respond:(req,ip)=>
   (req.headers.get('origin')===origin?branded:original).respond(req,ip)}
}
