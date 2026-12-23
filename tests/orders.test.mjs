import test from 'node:test'
import assert from 'node:assert/strict'
import {migrateLocal} from '../server/migrate.mjs'
import {PGlite,types} from '@electric-sql/pglite'
import {service,mobileNumber} from '../supabase/functions/coco/service.mjs'
import {orderMessage} from '../supabase/functions/coco/sms.mjs'
import {quote,initial,validate} from '../supabase/functions/coco/catalog.mjs'

// Isolated in-memory database. No credentials, messages, network or actual payment operations.
const id=()=>crypto.randomUUID()
const owner='owner@example.invalid',manager='manager@example.invalid'
test('live pickup messages match the language, truck and pickup point without leaking order details',()=>{
 const home='https://coco.invalid/street-duo/'
 const draft={token:id(),pickup_num:40000,ahead:3,snapshot:{truckName:'COCO\nTaco',location:'Torget\nOslo',
    items:[{note:'Private note'}]},guest:'Private name'}
 for(const [locale,accepted,ahead,next,ready] of [
   ['nb','Bestilling bekreftet!','3 foran deg.','SMS når maten er klar.','klar for henting'],
   ['en','Order confirmed!','3 orders ahead.','ready.','ready for pickup'],
   ['fa','سفارش شما تأیید شد!','۳ سفارش جلوتر از شماست.','دوباره پیامک','آمادهٔ تحویل']
 ]){
   const sent=orderMessage({...draft,locale,kind:'receipt'},home)
   const done=orderMessage({...draft,locale,kind:'ready'},home)
   const parts=sent.split('\n')
   assert.equal(parts.length,5)
   assert.equal(parts[0],accepted)
   assert.equal(parts[2],ahead)
   assert.ok(parts[3].includes(next))
   assert.equal(parts[4],home+'#receipt-'+draft.token)
   assert.doesNotMatch(done,/\n/)
   assert.ok(done.includes(ready)&&done.includes('Torget Oslo')&&!done.includes(draft.token))
   for(const msg of [sent,done]){
     assert.ok(msg.includes('#40000')&&msg.includes('COCO Taco'))
     assert.doesNotMatch(msg,/Private|\r/)
   }
   if(locale!=='fa')assert.ok(sent.length<=160&&done.length<=160)
 }
 const same={...draft,kind:'ready',snapshot:{truckName:'Holy Crêpe',location:'Holy Crêpe'}}
 assert.equal(orderMessage(same,home),'#40000 er klar for henting hos Holy Crêpe')
})

const jsonWrites=new Map()
const wrap=c=>async(s,params=[])=>{
  const i=params.findIndex(value=>typeof value==='string'&&(value.startsWith('{')||value.startsWith('[')))
  if(i>=0)jsonWrites.set(s,i)
  return (await c.query(s,params)).rows
}
const p=new PGlite()
const db={query:wrap(p),tx:fn=>p.transaction(q=>fn(wrap(q)))}
const intents=new Map(),sms=[]
let captureCalls=0
const stripe={
  paymentIntents:{
    create:async(input,k)=>{
      const pi={id:k.idempotencyKey,amount:input.amount,currency:'nok',metadata:input.metadata,livemode:false,status:'requires_payment_method',client_secret:'opaque'}
      if(!intents.has(pi.id))intents.set(pi.id,pi)
      return intents.get(pi.id)
    },
    retrieve:async id=>intents.get(id),
    cancel:async id=>Object.assign(intents.get(id),{status:'canceled'}),
    capture:async id=>{captureCalls++;const pi=intents.get(id);return Object.assign(pi,{status:'succeeded',amount_received:pi.amount})}
  },
  webhooks:{constructEventAsync:async(raw,sig)=>{if(sig!=='valid')throw Error();return JSON.parse(raw)}},
  refunds:{create:async input=>({...input,id:'r'+input.metadata.request,status:'succeeded',currency:'nok'})}
}
const env={OWNER_EMAIL:owner,SITE_ORIGIN:'https://coco.invalid',PUBLIC_SITE_URL:'https://coco.invalid/street-duo/',PAYMENTS_ENABLED:'true',STRIPE_WEBHOOK_SECRET:'unit',STRIPE_PUBLISHABLE_KEY:'pk_test_unit',STRIPE_ACCOUNT:'unit',
  SMS_ENABLED:'true',TWILIO_ACCOUNT_SID:'unit',TWILIO_MESSAGING_SERVICE_SID:'unit',TWILIO_KEY:'unit',TWILIO_SECRET:'unit',TWILIO_AUTH_TOKEN:'unit',TWILIO_CALLBACK:'unit',SMS_SUPPORT:'unit'}
const app=service({db,env,stripe,identity:async b=>b,send:async(url,r)=>{sms.push(r.body);return Response.json({sid:'unit'+sms.length})}})
const op=(a,data)=>app.command(a,data,owner)
const meal=(rev=2)=>({rev,token:id(),truck:'taco',items:[{id:'pollo',qty:2,omit:[0],extras:[0],note:'Ingen chili'}],cents:28800})
const checkoutData=(rev=2)=>({...meal(rev),name:'Nora',phone:'90 00 00 00',consent:true})
const latest=()=>[...intents.values()].at(-1)
const event=(o,n=1)=>JSON.stringify({id:o.token+n,type:n===1?'payment_intent.amount_capturable_updated':'payment_intent.succeeded',data:{object:latest()}})
const reject=(promise,message)=>assert.rejects(promise,e=>e.message===message)
test('COCO transaction flow',async t=>{
 await migrateLocal(p)
 await app.init()
 await t.test('only verified menus, staff and one truck per sale',async()=>{
  const cat=await app.command('catalog')
  assert.equal(cat.config.trucks.length,4)
  assert.equal(cat.config.menu.length,0)
  await reject(app.command('queue'),'denied')
  await reject(app.command('place',meal()),'denied')
  await reject(app.command('config',{rev:1,config:cat.config},manager),'denied')
  await op('staff',{email:manager,role:'manager'})
  assert.equal((await app.command('catalog',{},manager)).role,'manager')
  await reject(app.command('staff',{email:owner},manager),'denied')
  await op('staff',{email:manager,remove:true})
  await reject(app.command('desk',{},manager),'denied')
  const {config}=await op('catalog')
  config.trucks[0].location='A'
  assert.throws(()=>quote(config,meal()))
  Object.assign(config.menu[0],{verified:true,allergens:'fixture'});config.menu[0].extras[0].allergens='fixture'
  assert.equal(quote(config,meal()).cents,28800)
  assert.equal(quote(config,{...meal(),vat:0}).vatCents,3757)
  assert.equal(mobileNumber('90 00 00 00'),'+4790000000')
  assert.equal(mobileNumber('0047 90000000'),'+4790000000')
  assert.equal(mobileNumber('+44 7911 123456'),'+447911123456')
  assert.throws(()=>mobileNumber('+47 22000000'))
  assert.throws(()=>quote(config,{...meal(),cents:1}))
  assert.throws(()=>quote(config,{...meal(),items:[{id:'berry',qty:1}]}))
  assert.throws(()=>quote(config,{...meal(),items:[{id:'pollo',qty:1,omit:[0,0]}]}))
  assert.equal(await op('config',{rev:1,config}),2)
  await reject(op('config',{rev:1,config}),'refresh')
  await reject(app.command('checkout',meal()),'name')
  await reject(app.command('checkout',{...meal(),name:'Nora'}),'phone')
  await reject(app.command('checkout',checkoutData()),'closed')
  await op('queue',{station:'taco'})
 })
 await t.test('verified completion, duplicate requests, signed event replay, keep customer data private',async()=>{
  const m=checkoutData()
  assert.deepEqual(await app.command('quote',m),{cents:28800,vatCents:3757,netCents:25043})
  await app.command('checkout',m);await app.command('checkout',m)
  // A retry may reuse the original attempt, never change a same-price line
  // or direct the acknowledgement to a different guest.
  await reject(app.command('checkout',{...m,items:[{...m.items[0],omit:[1]}]}),'changed')
  await reject(app.command('checkout',{...m,items:[{...m.items[0],note:'Annen saus'}]}),'changed')
  await reject(app.command('checkout',{...m,phone:'90000001'}),'changed')
  assert.equal(intents.size,1)
  assert.equal((await op('queue')).length,0)
  const pi=latest();pi.status='requires_capture'
  assert.equal(pi.metadata.truck_id,'taco')
  assert.notEqual(pi.metadata.order_id,m.token)
  assert.equal((await db.query('select contact from coco.orders where order_id=$1',[pi.metadata.order_id]))[0].contact,'+4790000000')
  const evt=event(m)
  await reject(app.pay.webhook(evt,'bad'),'signature')
  await app.pay.webhook(evt,'valid')
  await app.pay.webhook(evt,'valid')
  assert.equal(captureCalls,1)
  assert.deepEqual(await app.command('resume',{token:m.token}),{state:'reserved'})
  assert.deepEqual(await op('queue'),[])
  assert.equal((await db.query('select * from coco.outbox')).length,0)
  const success=event(m,2)
  await reject(app.pay.webhook(success,'bad'),'signature')
  await Promise.all([app.pay.webhook(success,'valid'),app.pay.webhook(event(m,3),'valid')])
  await app.pay.webhook(success,'valid')
  await Promise.all([app.sms.drain(),app.sms.drain()])
  assert.equal(sms.length,1)
  assert.ok(sms[0].get('Body').includes('#001 hos COCO Taco'))
  assert.ok(sms[0].get('Body').endsWith('#receipt-'+m.token))
  const ticket=await app.command('track',{token:m.token})
  assert.equal(ticket.amount,288)
  assert.equal(ticket.items[0].omit[0],'Løk')
  assert.equal(ticket.num,1)
  assert.equal((await op('queue')).length,1)
  assert.deepEqual((await app.command('board')),[{num:1,status:0,truck:'taco'}])
  assert(!JSON.stringify(ticket).includes(m.phone))
  await op('move',{num:1,from:0,status:1})
  await reject(op('move',{num:1,from:0,status:1}),'stale')
  await op('move',{num:1,from:1,status:2})
  await app.sms.drain()
  assert.equal(sms.length,2)
  await op('move',{num:1,from:2,status:1})
  assert.equal((await db.query('select * from coco.outbox')).length,2)
  await op('move',{num:1,from:1,status:2})
  await db.query("update coco.outbox set due=now()-interval '1 second'")
  await app.sms.drain();await app.sms.drain()
  assert.equal(sms.length,2)
  assert.match(sms[1].get('Body'),/#001 er klar/)
  assert.equal(sms[0].get('MessagingServiceSid'),'unit')
  await op('move',{num:1,from:2,status:3})
  assert.equal((await app.command('board')).length,0)
  const r={num:1,id:id(),cents:800}
  await op('refund',r);await op('refund',r)
  assert.equal((await op('desk')).sales[0].amount,280)
  await reject(op('refund',{num:1,id:id(),cents:28800}),'refund')
 })
 await t.test('counter sale never calls payment provider; simultaneous requests issue one ticket',async()=>{
  const m={...meal(),channel:'terminal'}
  const [a,b]=await Promise.all([op('counter',m),op('counter',m)])
  assert.equal(a.num,b.num);assert.equal(intents.size,1)
  assert.equal((await op('queue')).length,1)
 })
 await t.test('sold out after card entry releases authorization, no paid ticket',async()=>{
  const m=checkoutData()
  await app.command('checkout',m)
  const {rev,config}=await op('catalog')
  config.menu[0].sold=true;await op('config',{rev,config})
  const pi=latest()
  pi.status='requires_capture'
  await app.pay.webhook(event(m),'valid')
  assert.equal(pi.status,'canceled');assert.equal(captureCalls,1)
  assert.equal((await op('desk')).sales.length,2)
 })
 await t.test('busy day: 300 distinct counter tickets, two channels, ordered queue, offline gate',async()=>{
  const {rev,config}=await op('catalog')
  config.menu[0].sold=false
  const v=await op('config',{rev,config})
  const requests=Array.from({length:300},(_,i)=>({...meal(v),channel:i%10?'terminal':'vipps'}))
  for(let i=0;i<300;i+=10)await Promise.all(requests.slice(i,i+10).map(m=>op('counter',m)))
  const tickets=await op('queue')
  assert.equal(tickets.length,301)
  assert.equal(tickets.filter(o=>o.channel==='vipps').length,30)
  assert.equal(new Set(tickets.map(t=>t.num)).size,301)
  assert.equal(tickets.every((t,i)=>!i||tickets[i-1].created<=t.created),true)
  const track=queuePage=>app.command('track',{token:requests.at(-1).token,withQueue:true,queuePage})
  const receipt=await track(-1)
  assert.equal(receipt.queueWindow.total,tickets.length)
  assert.equal(receipt.queueWindow.index,tickets.findIndex(t=>t.pickup===receipt.pickup))
  const pages=[]
  for(let i=0;i<Math.ceil(tickets.length/receipt.queueWindow.size);i++){
    const part=await track(i)
    assert.ok(part.queue.length<=48)
    pages.push(...part.queue)
  }
  assert.deepEqual(pages,tickets.map(o=>[o.pickup,o.status]))
  assert.ok(JSON.stringify(receipt.queue).length<1100)
  await db.query("update coco.presence set seen=now()-interval '90 seconds'")
  await reject(app.command('checkout',checkoutData(v)),'closed')
  assert.deepEqual((await app.command('catalog')).selling,[])
 })
 await t.test('Postgres.js receives pre-serialized JSON as text for every write',async()=>{
  await app.command('book',{id:id(),name:'Guest',email:manager,event:'Festival',location:'Oslo',date:'2030-12-10',guests:'20'})
  await op('save',{id:id(),kind:'profile',data:{name:'Test'}})
  await op('staff',{email:manager,role:'kitchen',truck:'taco'})
  const {rev}=await op('catalog')
  await app.command('availability',{rev,truck:'taco',paused:false,eta:null,sold:[]},manager)
  assert.equal(jsonWrites.size,6)
  for(const [sql,i] of jsonWrites){
   const {queryParams}=await p.describeQuery(sql)
   assert.equal(queryParams[i].dataTypeID,types.TEXT,sql)
  }
 })
 await p.close()
})
