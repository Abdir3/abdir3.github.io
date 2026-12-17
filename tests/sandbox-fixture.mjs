import assert from 'node:assert/strict'
import {randomBytes,randomUUID,createHmac} from 'node:crypto'
import {providers} from './provider-fixture.mjs'
import {sandbox,digest} from '../supabase/functions/coco-sandbox/gateway.mjs'

const random=()=>randomBytes(16).toString('hex')
const marker='COCO_TEST_'
const identity=async token=>token==='staff'?'staff@example.invalid':token==='boss'?'boss@example.invalid':null

export async function privateFixture(){
 const contact='+4790000000',merchant='acct_'+random()
 const f=await providers({env:{STRIPE_ACCOUNT:merchant}})
 const values={
   STRIPE_ACCOUNT:merchant,STRIPE_PUBLISHABLE_KEY:'pk_test_'+random(),STRIPE_SECRET_KEY:'sk_test_'+random(),
   STRIPE_WEBHOOK_SECRET:'whsec_'+random(),TWILIO_ACCOUNT_SID:'AC'+random(),TWILIO_KEY:'SK'+random(),
   TWILIO_MESSAGING_SERVICE_SID:'MG'+random(),TWILIO_SECRET:random(),TWILIO_AUTH_TOKEN:random(),
   RECIPIENT_SHA256:await digest(contact),WINDOW_UNTIL:new Date(Date.now()+1800_000).toISOString()
 }
 const raw={...Object.fromEntries(Object.entries(values).map(([k,v])=>[marker+k,v])),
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
 const read=async (url,request)=>{
   assert.equal(url,'https://messaging.twilio.com/v1/Services/'+values.TWILIO_MESSAGING_SERVICE_SID+'/DestinationAlphaSenders?IsoCountryCode=NO')
   assert.equal(request.method,'GET')
   connectionReads.push('sender')
   return Response.json({alpha_senders:[sender]})
 }
 const make=(rawValues=raw,clock=Date.now)=>sandbox({raw:rawValues,db:f.db,makeStripe:()=>f.stripe,identity,send:f.send,read,clock})
 const instance=await make()
 const api=(action,p={},token='boss',service=instance)=>service.respond(new Request(base,{method:'POST',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,p})}))
 const rpc=async(...args)=>{
   const r=await api(...args),data=await r.json()
   assert.equal(r.status,200,'Sandbox '+args[0]+': '+data.message)
   return data
 }
 const signed=(kind,{valid=true,live=false,eventId=random(),account=merchant}={})=>{
   const pi=f.latest()
   const body=JSON.stringify({id:eventId,type:'payment_intent.'+kind,account,livemode:live,
      data:{object:{...pi,livemode:live}}})
   const stamp=Math.floor(Date.now()/1000)
   const hash=createHmac('sha256',valid?values.STRIPE_WEBHOOK_SECRET:random()).update(stamp+'.'+body).digest('hex')
   return instance.respond(new Request(base+'/stripe',{method:'POST',body,
    headers:{'Stripe-Signature':'t='+stamp+',v1='+hash}}))
 }
 const delivered=async index=>{
   const m=f.messages[index]
   const data={AccountSid:values.TWILIO_ACCOUNT_SID,MessageStatus:'delivered',MessageSid:'SM'+(index+1)}
   const signed=m.StatusCallback+Object.keys(data).sort().map(k=>k+data[k]).join('')
   const sig=createHmac('sha1',values.TWILIO_AUTH_TOKEN).update(signed).digest('base64')
   const r=await instance.respond(new Request(m.StatusCallback,{method:'POST',body:new URLSearchParams(data),
     headers:{'x-twilio-signature':sig}}))
   assert.equal(r.status,200)
 }
 return {f,instance,make,rpc,api,signed,raw,contact,delivered,connectionReads,destination,sender}
}
