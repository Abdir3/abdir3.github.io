import assert from 'node:assert/strict'
import {randomBytes,randomUUID,createHmac} from 'node:crypto'
import {providers} from './provider-fixture.mjs'
import {sandbox,digest} from '../supabase/functions/coco-sandbox/gateway.mjs'
import {siteTest} from '../supabase/functions/coco/site-test.mjs'

const random=()=>randomBytes(16).toString('hex')
const marker='COCO_TEST_'
const identity=async token=>token==='staff'?'staff@example.invalid':token==='boss'?'boss@example.invalid':null

export async function privateFixture({site=false,defer,siteUrl}={}){
 const contact='+4790000000',merchant='acct_'+random()
 const f=await providers({env:{STRIPE_ACCOUNT:merchant}})
 const values={
   STRIPE_ACCOUNT:merchant,STRIPE_PUBLISHABLE_KEY:'pk_test_'+random(),STRIPE_SECRET_KEY:'sk_test_'+random(),
   STRIPE_WEBHOOK_SECRET:'whsec_'+random(),TWILIO_ACCOUNT_SID:'AC'+random(),TWILIO_KEY:'SK'+random(),
   TWILIO_MESSAGING_SERVICE_SID:'MG'+random(),TWILIO_SECRET:random(),TWILIO_AUTH_TOKEN:random(),
   RECIPIENT_SHA256:await digest(contact),WINDOW_UNTIL:new Date(Date.now()+1800_000).toISOString()
 }
 const raw={...Object.fromEntries(Object.entries(values).map(([k,v])=>[marker+k,v])),
   ...(site?{COCO_SITE_TEST:'enabled',COCO_SITE_SMS:'orders',COCO_TEST_WINDOW_UNTIL:'',SITE_ORIGIN:'https://abdir3.github.io'}:{}),
   ...(site&&siteUrl?{COCO_TEST_SITE_URL:siteUrl}:{}),
   SUPABASE_URL:'https://test.invalid',
   OWNER_EMAIL:'boss@example.invalid',GOOGLE_ENABLED:'true'}
 const base=raw.SUPABASE_URL+'/functions/v1/coco-sandbox'
 const connectionReads=[]
 const destination={url:base+'/stripe',livemode:false,status:'enabled',enabled_events:[
   'payment_intent.amount_capturable_updated','payment_intent.succeeded','payment_intent.canceled',
   'payment_intent.payment_failed','charge.updated']}
 f.stripe.webhookEndpoints={list:async()=>({data:[destination]})}
 const sender={account_sid:values.TWILIO_ACCOUNT_SID,service_sid:values.TWILIO_MESSAGING_SERVICE_SID,
   iso_country_code:'NO',alpha_sender:'Coco Food'}
 const messageId=i=>'SM'+String(i+1).padStart(32,'0')
 const mockMessages=[]
 const send=async (url,opts)=>{
   const response=await f.send(url,opts)
   if(!response.ok)return response
   const i=f.messages.length-1,record=f.messages[i]
   mockMessages.push({sid:messageId(i),account_sid:values.TWILIO_ACCOUNT_SID,from:'Coco Food',to:record.To,
    body:record.Body,messaging_service_sid:record.MessagingServiceSid,status:'delivered',num_segments:'1',
    error_code:null,date_sent:'Thu, 17 Dec 2026 12:41:00 +0000'})
   return Response.json({sid:messageId(i)})
 }
 const read=async (url,request)=>{
   if(url.startsWith('https://api.twilio.com/')){
     assert.equal(request.method,'GET')
     assert.equal(request.redirect,'error')
     const record=mockMessages.find(m=>url==='https://api.twilio.com/2010-04-01/Accounts/'+values.TWILIO_ACCOUNT_SID+'/Messages/'+m.sid+'.json')
     assert.ok(record)
     connectionReads.push('message')
     return Response.json(record)
   }
   assert.equal(url,'https://messaging.twilio.com/v1/Services/'+values.TWILIO_MESSAGING_SERVICE_SID+'/DestinationAlphaSenders?IsoCountryCode=NO')
   assert.equal(request.method,'GET')
   connectionReads.push('sender')
   return Response.json({alpha_senders:[sender]})
 }
 const make=(rawValues=raw,clock=Date.now)=>sandbox({raw:rawValues,db:f.db,makeStripe:()=>f.stripe,identity,defer,send,read,clock})
 const instance=await make()
 const confirmations=new Set()
 f.stripe.paymentIntents.confirm=async(id,data,opts)=>{
   assert.deepEqual(data,{payment_method:'pm_card_visa'})
   const pi=f.intents.get(id)
   assert.equal(pi.livemode,false)
   assert.equal(opts.idempotencyKey,'test-card-'+pi.metadata.order_id)
   if(!confirmations.has(id))Object.assign(pi,{status:'requires_capture'})
   confirmations.add(id)
   return pi
 }
 const build=async(rawOverride={},walletTransport)=>siteTest({raw:{...raw,...rawOverride},db:f.db,makeStripe:()=>f.stripe,identity,defer,send,walletTransport})
 const shop=site?await build():instance
 const api=(action,p={},token='boss',service=shop)=>service.respond(new Request(site?base.replace('-sandbox',''):base,{method:'POST',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,p})}))
 const rpc=async(...args)=>{
   const r=await api(...args),data=await r.json()
   assert.equal(r.status,200,'Sandbox '+args[0]+': '+data.message)
   return data
 }
 const signed=(kind,{valid=true,live=false,eventId=random(),account=merchant,pi=f.latest()}={})=>{
   const body=JSON.stringify({id:eventId,type:'payment_intent.'+kind,account,livemode:live,
      data:{object:{...pi,livemode:live}}})
   const stamp=Math.floor(Date.now()/1000)
   const hash=createHmac('sha256',valid?values.STRIPE_WEBHOOK_SECRET:random()).update(stamp+'.'+body).digest('hex')
   return instance.respond(new Request(base+'/stripe',{method:'POST',body,
    headers:{'Stripe-Signature':'t='+stamp+',v1='+hash}}))
 }
 const delivered=async index=>{
   const m=f.messages[index]
   const data={AccountSid:values.TWILIO_ACCOUNT_SID,MessageStatus:'delivered',MessageSid:messageId(index)}
   const signed=m.StatusCallback+Object.keys(data).sort().map(k=>k+data[k]).join('')
   const sig=createHmac('sha1',values.TWILIO_AUTH_TOKEN).update(signed).digest('base64')
   const r=await shop.respond(new Request(m.StatusCallback,{method:'POST',body:new URLSearchParams(data),
     headers:{'x-twilio-signature':sig}}))
   assert.equal(r.status,200)
 }
 return {f,instance,make,rpc,api,signed,raw,contact,delivered,connectionReads,destination,sender,mockMessages,shop,build,confirmations}
}
