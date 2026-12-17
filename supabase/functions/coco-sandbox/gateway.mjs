import {handler} from '../coco/http.mjs'
import {initial,uuid} from '../coco/catalog.mjs'
import {mobileNumber} from '../coco/service.mjs'

// This entry point is separate from the public shop. It exercises the same
// checkout, signed webhooks, receipt, kitchen and delivery state machine.
const origin='https://abdir3.github.io'
const home=origin+'/street-duo/sandbox.html'
const path='/coco-sandbox'
const allowed=new Set(['catalog','checkout','quote','resume','cancel','queue','move','board','track','noSMS','membership','sandboxStatus','sandboxCheck','sandboxMessages'])
const supported=new Set(['payment_intent.amount_capturable_updated','payment_intent.succeeded',
 'payment_intent.canceled','payment_intent.payment_failed','charge.updated'])
const encoder=new TextEncoder()
export async function digest(value){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))
 return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
}

// Every shared statement is server-owned and parameterized. Do not substitute
// request values or use search_path, which cannot redirect a qualified name.
export function sandboxDatabase(db){
 const bind=q=>(text,values=[])=>{
   if(!/\bcoco\./.test(text)||/\bcoco_|\bpublic\.|"/i.test(text))throw Error('Unexpected namespace')
   const sql=text.replace(/\bcoco\.(\w+)/g,(_,table)=>{
     if(!/^(?:store|presence|staff|orders|outbox|events|pickup|pickup_counters|refunds|audit)$/.test(table))
       throw Error('Table unavailable in sandbox')
     return 'coco_sandbox.'+table
   })
   if(/\bcoco\./i.test(sql))throw Error('Unexpected namespace')
   return q(sql,values)
 }
 return {query:bind(db.query),tx:f=>db.tx(q=>f(bind(q)))}
}
// Both Norwegian messages fit in one GSM-7 segment, including the private status URL.
function formatMessage(kind,code,token){
 return kind==='receipt'
   ?'COCO TEST - Taco '+code+' mottatt. Du får SMS når den er klar. '+home+'#receipt-'+token
   :'COCO TEST - '+code+' er klar for henting hos COCO Taco! Sted: Test - COCO Taco'
}
function fixture(){
 const menu=structuredClone(initial)
 menu.trucks=[{...menu.trucks[0],location:'Test · COCO Taco'}]
 const dish=menu.menu[0]
 dish.verified=true
 dish.allergens='TEST · Ikke mat for salg'
 dish.extras[0].allergens=dish.allergens
 menu.menu=[dish]
 return menu
}
function intended(p){
 const i=p?.items?.[0]
 return p?.truck==='taco'&&p.cents===28800&&Array.isArray(p.items)&&p.items.length===1&&
   i?.id==='pollo'&&i.qty===2&&i.omit?.length===1&&i.omit[0]===0&&i.extras?.length===1&&i.extras[0]===0
}

export function settings(raw,clock=Date.now){
 // Never import ordinary Stripe or Twilio settings into this function.
 const names=['STRIPE_ACCOUNT','STRIPE_PUBLISHABLE_KEY','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET',
  'TWILIO_ACCOUNT_SID','TWILIO_MESSAGING_SERVICE_SID','TWILIO_KEY','TWILIO_SECRET','TWILIO_AUTH_TOKEN']
 const env=Object.fromEntries(names.map(k=>[k,raw['COCO_TEST_'+k]||'']))
 const contact=raw.COCO_TEST_RECIPIENT_SHA256||''
 const checks={
   STRIPE_ACCOUNT:/^acct_[a-zA-Z0-9]+$/.test(env.STRIPE_ACCOUNT),
   STRIPE_PUBLISHABLE_KEY:/^pk_test_[a-zA-Z0-9]+$/.test(env.STRIPE_PUBLISHABLE_KEY),
   STRIPE_SECRET_KEY:/^(?:sk|rk)_test_[a-zA-Z0-9]+$/.test(env.STRIPE_SECRET_KEY),
   STRIPE_WEBHOOK_SECRET:/^whsec_[a-zA-Z0-9]+$/.test(env.STRIPE_WEBHOOK_SECRET),
   RECIPIENT_SHA256:/^[0-9a-f]{64}$/.test(contact),
   TWILIO_ACCOUNT_SID:/^AC[0-9a-f]{32}$/i.test(env.TWILIO_ACCOUNT_SID),
   TWILIO_MESSAGING_SERVICE_SID:/^MG[0-9a-f]{32}$/i.test(env.TWILIO_MESSAGING_SERVICE_SID),
   TWILIO_KEY:/^SK[0-9a-f]{32}$/i.test(env.TWILIO_KEY),
   TWILIO_SECRET:/^\S{12,}$/.test(env.TWILIO_SECRET),
   TWILIO_AUTH_TOKEN:/^\S{12,}$/.test(env.TWILIO_AUTH_TOKEN)
 }
 const missing=Object.keys(checks).filter(key=>!checks[key])
 const stripeOK=!missing.some(key=>key.startsWith('STRIPE_'))
 const smsOK=!missing.some(key=>!key.startsWith('STRIPE_'))
 const project=raw.SUPABASE_URL
 const end=Date.parse(raw.COCO_TEST_WINDOW_UNTIL||'')
 const open=()=>stripeOK&&smsOK&&clock()<end&&end-clock()<=3600_000
 Object.assign(env,{SITE_ORIGIN:origin,OWNER_EMAIL:raw.OWNER_EMAIL,GOOGLE_ENABLED:raw.GOOGLE_ENABLED,
  SUPABASE_URL:project,SUPABASE_ANON_KEY:raw.SUPABASE_ANON_KEY,COCO_PUBLISHABLE_KEY:raw.COCO_PUBLISHABLE_KEY,
  TWILIO_CALLBACK:project+'/functions/v1/coco-sandbox/twilio',SMS_SUPPORT:'Coco Food',
  BROWSE_DRAFT_MENU:'false',DEMO_ORDERS_ENABLED:'false',SMS_ENABLED:String(smsOK),PAYMENTS_ENABLED:String(open())})
 return {stripeOK,smsOK,env,contact,open,missing:missing.map(key=>'COCO_TEST_'+key)}
}
// Explicit owner action only. These are read operations, independent of
// the checkout and SMS transports. No provider identifiers leave the server.
async function checkConnections({stripe,env,smsOK,read}){
 const options={timeout:5000,maxNetworkRetries:0}
 const verifyAccount=async()=>{
   if(!stripe)return null
   const account=await stripe.accounts.retrieve(options)
   return account.id===env.STRIPE_ACCOUNT
 }
 const verifyDestination=async()=>{
   if(!stripe)return null
   const entries=await stripe.webhookEndpoints.list({limit:100},options)
   const matches=entries.data.filter(x=>x.url===env.SUPABASE_URL+'/functions/v1/coco-sandbox/stripe'&&
     x.status==='enabled'&&x.livemode===false)
   if(entries.has_more&&!matches.length)return null
   return matches.length===1&&[...supported].every(type=>matches[0].enabled_events.includes(type)||
     matches[0].enabled_events.includes('*'))
 }
 const verifySender=async()=>{
   if(!smsOK)return null
   const endpoint='https://messaging.twilio.com/v1/Services/'+env.TWILIO_MESSAGING_SERVICE_SID+'/DestinationAlphaSenders?IsoCountryCode=NO'
   const result=await read(endpoint,{method:'GET',redirect:'error',signal:AbortSignal.timeout(5000),
     headers:{Authorization:'Basic '+btoa(env.TWILIO_KEY+':'+env.TWILIO_SECRET)}})
   if(!result.ok)return null
   const entries=(await result.json()).alpha_senders
   if(!Array.isArray(entries))return null
   return entries.length===1&&entries[0].iso_country_code==='NO'&&entries[0].alpha_sender==='Coco Food'&&
     entries[0].account_sid===env.TWILIO_ACCOUNT_SID&&entries[0].service_sid===env.TWILIO_MESSAGING_SERVICE_SID
 }
 const [account,webhook,sender]=await Promise.all([verifyAccount(),verifyDestination(),verifySender()].map(r=>r.catch(()=>null)))
 return {account,webhook,sender}
}
// Only look up jobs already attached to this sandbox's single paid order.
// Do not accept provider IDs, destinations or URLs from the browser. Return
// checks, not the recipient, message contents or private receipt link.
async function inspectMessages({db,env,smsOK,contact,read}){
 const jobs=await db.query("select b.sid,b.kind,b.attempts,o.pickup_num,o.token from coco.outbox b join coco.orders o using(num) where o.state='paid' order by case b.kind when 'receipt' then 0 else 1 end limit 2")
 const supportedStatus=new Set(['accepted','queued','sending','sent','delivered','failed','undelivered','canceled'])
 const account=env.TWILIO_ACCOUNT_SID
 return Promise.all(jobs.map(async job=>{
   const result={kind:job.kind,attempts:job.attempts,available:false}
   if(!smsOK||!/^SM[0-9a-f]{32}$/i.test(job.sid||''))return result
   try{
     const response=await read('https://api.twilio.com/2010-04-01/Accounts/'+account+'/Messages/'+job.sid+'.json',{
       method:'GET',redirect:'error',signal:AbortSignal.timeout(5000),
       headers:{Authorization:'Basic '+btoa(env.TWILIO_KEY+':'+env.TWILIO_SECRET)}})
     if(!response.ok)return {...result,http:response.status}
     const m=await response.json()
     if(m.sid!==job.sid||m.account_sid!==account)return result
     const code='#'+String(job.pickup_num).padStart(3,'0')
     const stamp=Date.parse(m.date_sent)
     return {...result,available:true,status:supportedStatus.has(m.status)?m.status:'unknown',
       sender:m.from==='Coco Food',service:m.messaging_service_sid===env.TWILIO_MESSAGING_SERVICE_SID,
       recipient:m.to?await digest(m.to)===contact:null,
       content:m.body?m.body===formatMessage(job.kind,code,job.token):null,
       segments:/^\d{1,3}$/.test(m.num_segments)?Number(m.num_segments):null,
       sent:Number.isFinite(stamp)?new Date(stamp).toISOString():null,
       error:/^\d{1,6}$/.test(m.error_code)?Number(m.error_code):null}
   }catch{return result}
 }))
}

const response=(message,status=200)=>Response.json(typeof message==='string'?{message}:message,{
 status,headers:{'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store',
 'Access-Control-Allow-Headers':'authorization, content-type, apikey','Access-Control-Allow-Methods':'OPTIONS, POST'}
})
export async function sandbox({raw,db:source,makeStripe,send=fetch,read=fetch,identity,defer,clock=Date.now}){
 const {env,stripeOK,smsOK,contact,open,missing}=settings(raw,clock)
 const db=sandboxDatabase(source)
 const stripe=stripeOK?makeStripe(env.STRIPE_SECRET_KEY):null
 const sendOne=async (url,opts)=>{
   const data=opts.body
   if(!open()||data.get('MessagingServiceSid')!==env.TWILIO_MESSAGING_SERVICE_SID||
      await digest(data.get('To')||'')!==contact)return new Response(null,{status:403})
   const body=data.get('Body')||''
   if(!/^COCO TEST - [a-zA-Z0-9åÅæÆøØ .!#:/-]+$/.test(body)||body.length>160)
     return new Response(null,{status:400})
   return send(url,opts)
 }
 const api=await handler({env,db,stripe,identity,defer,clock,send:sendOne,allowTestTransport:true,
    testProfile:{home,menu:fixture(),isolated:true,open,formatMessage}})
 const proxy=(req,action,p,bearer)=>{
   const headers=new Headers({'content-type':'application/json','origin':origin})
   if(bearer)headers.set('authorization',bearer)
   return api.respond(new Request(req.url,{method:'POST',headers,body:JSON.stringify({action,p})}))
 }
 async function respond(req){
   const url=new URL(req.url),route=url.pathname.replace(/^\/functions\/v1/,'')
   if(req.method==='OPTIONS')return response(true)
   if(req.method!=='POST')return response('method',405)
   if(route===path+'/stripe'){
     const sig=req.headers.get('stripe-signature')
     if(!sig)return response('signature',400)
     if(!stripeOK)return response('sandbox_setup',503)
     let e
     try{e=await stripe.webhooks.constructEventAsync(await req.clone().text(),sig,env.STRIPE_WEBHOOK_SECRET)}
     catch{return response('signature',400)}
     if(e.livemode!==false||e.data?.object?.livemode!==false)return response('mode',403)
     if(e.account&&e.account!==env.STRIPE_ACCOUNT)return response('account',403)
     if(!supported.has(e.type))return response({ignored:true})
     return api.respond(req)
   }
   if(route===path+'/twilio'){
     if(!req.headers.get('x-twilio-signature'))return response('signature',403)
     if(!smsOK)return response('sandbox_setup',503)
     return api.respond(req)
   }
   if(route!==path)return response('missing',404)
   if(req.headers.has('origin')&&req.headers.get('origin')!==origin)return response('origin',403)
   if(!req.headers.get('content-type')?.startsWith('application/json'))return response('json',415)
   const text=await req.text()
   if(text.length>28000)return response('size',413)
   let input
   try{input=JSON.parse(text)}catch{return response('invalid',400)}
   const {action,p={}}=input||{}
   if(!allowed.has(action)||!p||typeof p!=='object'||p.demo)return response('denied',403)
   if(action==='track'||action==='noSMS'){
     if(!uuid(p.token))return response('missing',404)
     return proxy(req,action,{token:p.token})
   }
   const bearer=req.headers.get('authorization')
   if(!bearer?.startsWith('Bearer '))return response('denied',403)
   const access=await proxy(req,'membership',{},bearer)
   if(!access.ok)return access
   if((await access.json()).role!=='owner')return response('denied',403)
   if(action==='sandboxMessages'){
     if(Object.keys(p).length)return response('invalid',400)
     return response(await inspectMessages({db,env,smsOK,contact,read}))
   }
   if(action==='sandboxCheck')return response(await checkConnections({stripe,env,smsOK,read}))
   if(action==='sandboxStatus'){
     const [order]=await db.query('select state,stage,pickup_num from coco.orders limit 1')
     const jobs=await db.query("select kind,state from coco.outbox order by case kind when 'receipt' then 0 else 1 end")
     return response({sandbox:true,stripe:stripeOK,sms:smsOK,authorized:open(),missing,order:order||null,jobs})
   }
   if(['checkout','quote'].includes(action)){
     if(!open())return response('closed',409)
     if(!intended(p))return response('selection',409)
     if(action==='checkout'){
       let phone
       try{phone=mobileNumber(p.phone)}catch{return response('phone',400)}
       if(p.consent!==true||await digest(phone)!==contact)return response('phone',400)
     }
   }
   const asGuest=action==='catalog'&&p.staff!==true
   const result=await proxy(req,action,p,asGuest?null:bearer)
   if(action==='catalog'&&result.ok){
     const data=await result.json()
     if(!open()){data.online=false;data.pk=null;data.selling=[]}
     return response({...data,sandbox:true})
   }
   return result
 }
 return {respond,work:api.work}
}
