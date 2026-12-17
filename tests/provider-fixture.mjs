// Provider transports are local fixtures. Stripe's raw-body signature verification,
// the COCO service, SQL, transaction locks and Twilio signature checker are real.
import {randomBytes,createHmac} from 'node:crypto'
import Stripe from 'stripe'
import {PGlite} from '@electric-sql/pglite'
import {migrateLocal} from '../server/migrate.mjs'
import {handler} from '../supabase/functions/coco/http.mjs'

export async function providers(options={}){
 const origin=options.env?.SITE_ORIGIN||'https://coco.invalid'
 const random=()=>randomBytes(24).toString('hex')
 const env={OWNER_EMAIL:'owner@example.invalid',SITE_ORIGIN:origin,PUBLIC_SITE_URL:origin+'/street-duo/',PAYMENTS_ENABLED:'true',SMS_ENABLED:'true',
  STRIPE_ACCOUNT:'merchant_fixture',STRIPE_SECRET_KEY:'sk_test_'+random(),STRIPE_PUBLISHABLE_KEY:'pk_test_'+random(),STRIPE_WEBHOOK_SECRET:random(),
  TWILIO_KEY:random(),TWILIO_SECRET:random(),TWILIO_AUTH_TOKEN:random(),TWILIO_ACCOUNT_SID:'fixture',
  TWILIO_MESSAGING_SERVICE_SID:'fixture',TWILIO_CALLBACK:origin+'/api/twilio',SMS_SUPPORT:'support.invalid',...options.env}
 const pg=new PGlite()
 await migrateLocal(pg)
 const wrap=c=>async(text,params)=>(await c.query(text,params)).rows
 const db={query:wrap(pg),tx:f=>pg.transaction(q=>f(wrap(q)))}
 const intents=new Map(),messages=[],responses=[],refunds=new Map()
 const stripe={
  webhooks:new Stripe(random()).webhooks,accounts:{retrieve:options.account|| (async()=>({id:env.STRIPE_ACCOUNT}))},
  paymentIntents:{
   create:async (input,opts)=>{
    const id=opts.idempotencyKey
    if(!intents.has(id))intents.set(id,{...input,id,client_secret:'offline',livemode:false,status:'requires_payment_method'})
    return intents.get(id)
   },
   retrieve:async id=>intents.get(id),
   cancel:async id=>Object.assign(intents.get(id),{status:'canceled'}),
   capture:async id=>{
    const pi=intents.get(id)
    return Object.assign(pi,{status:'succeeded',amount_received:pi.amount})
   }
  },
  refunds:{create:async data=>{
    const r={...data,id:data.metadata.request,status:'succeeded',currency:'nok'}
    refunds.set(r.id,r);return r
  },retrieve:async id=>refunds.get(id)}
 }
 const send=async(_url,r)=>{
  messages.push(Object.fromEntries(r.body))
  if(responses.length)return responses.shift()()
  return Response.json({sid:'SM'+messages.length})
 }
 const api=await handler({env,stripe,db,send,allowTestTransport:options.testTransport!==false,clock:options.clock,readPlaces:options.readPlaces,marketTransport:options.marketTransport||(()=>{throw Error('External services must be mocked')}),identity:async s=>s==='operator'?env.OWNER_EMAIL:['taco','crepe'].includes(s)?s+'@example.invalid':null})
 const call=(action,p={},staff=false,device='local')=>api.respond(new Request(origin+'/api',{method:'POST',
  headers:{'Content-Type':'application/json',Origin:origin,...(staff?{Authorization:'Bearer '+(staff===true?'operator':staff)}:{})},
  body:JSON.stringify({action,p})}),device)
 const command=async(action,p={},staff=false)=>{
  const r=await call(action,p,staff),data=await r.json()
  if(!r.ok)throw Error(data.message)
  return data
 }
 const op=(action,p)=>command(action,p,true)
 const {config,rev}=await op('catalog')
 if(options.pickupText)config.copy={...config.copy,pickup:options.pickupText}
 for(const v of config.trucks)v.location=options.walkthrough?'Oslo · luke 2':'Oslo · '+v.id
 for(const m of config.menu){
  m.verified=true;m.allergens=options.walkthrough?'Demo · ikke bekreftet':'Fixture'
  for(const x of m.extras)x.allergens=m.allergens
 }
 const version=await op('config',{config,rev})
 await op('queue',{station:'both'})
 const latest=()=>[...intents.values()].at(-1)
 const event=async(type,pi=latest(),id=random(),valid=true)=>{
   const payload=JSON.stringify({id,type:'payment_intent.'+type,account:env.STRIPE_ACCOUNT,data:{object:pi}})
   const timestamp=Math.floor(Date.now()/1000)
   const digest=createHmac('sha256',valid?env.STRIPE_WEBHOOK_SECRET:random()).update(timestamp+'.'+payload).digest('hex')
   return api.respond(new Request(origin+'/api/stripe',{method:'POST',body:payload,headers:{'stripe-signature':'t='+timestamp+',v1='+digest}}))
 }
 const status=async(index,state,valid=true)=>{
   const callback=messages[index].StatusCallback
   const data={AccountSid:env.TWILIO_ACCOUNT_SID,MessageSid:'SM'+(index+1),MessageStatus:state}
   const signed=callback+Object.entries(data).map(([k,v])=>k+v).join('')
   const sig=createHmac('sha1',valid?env.TWILIO_AUTH_TOKEN:random()).update(signed).digest('base64')
   return api.respond(new Request(callback,{method:'POST',body:new URLSearchParams(data),headers:{'x-twilio-signature':sig}}))
 }
 return {respond:api.respond,call,command,op,event,status,version,latest,intents,db,stripe,send,messages,responses,work:api.work,close:()=>pg.close()}
}
