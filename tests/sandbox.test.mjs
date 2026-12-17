import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {settings,sandboxDatabase} from '../supabase/functions/coco-sandbox/gateway.mjs'
import {privateFixture} from './sandbox-fixture.mjs'
const random=()=>randomBytes(16).toString('hex')
test('Owner-only sandbox accepts one specific order and its signed events, stores no sales in the demo or production',async t=>{
 const {f,instance,make,rpc,api,signed,raw,contact,delivered,connectionReads,mockMessages}=await privateFixture()
 t.after(f.close)
 const db=sandboxDatabase(f.db)
 assert.throws(()=>db.query('delete from coco_demo.tickets'),/namespace/)
 assert.throws(()=>db.query('select * from coco.records'),/unavailable/)
 const live={...raw,COCO_TEST_STRIPE_SECRET_KEY:'sk_live_'+random()}
 assert.equal(settings(live).stripeOK,false)
 assert.equal(settings({...raw,COCO_TEST_STRIPE_PUBLISHABLE_KEY:'pk_live_'+random()}).stripeOK,false)
 const off=await make({...raw,COCO_TEST_WINDOW_UNTIL:''})
 assert.equal((await rpc('sandboxStatus',{},'boss',off)).authorized,false)
 for(const key of ['quote','checkout','queue','board','move','sandboxStatus','sandboxCheck','sandboxMessages','catalog']){
   assert.equal((await api(key,{},null)).status,403)
   assert.equal((await api(key,{},'staff')).status,403)
 }
 for(const key of ['book','staff','refund','counter','demoOrder','config','work'])assert.equal((await api(key)).status,403)
 await rpc('queue',{station:'taco'})
 const catalog=await rpc('catalog')
 assert.equal(catalog.online,true)
 assert.equal(catalog.sandbox,true)
 assert.equal(catalog.sms,true)
 assert.equal(catalog.config.menu.length,1)
 const order={token:randomUUID(),cents:28800,truck:'taco',rev:catalog.rev,items:[{id:'pollo',qty:2,omit:[0],extras:[0]}],
   name:'Test',phone:contact,consent:true,lang:'nb'}
 assert.equal((await api('checkout',order,'boss',off)).status,409)
 assert.equal((await api('checkout',order,'boss',await make(live))).status,409)
 assert.equal((await api('checkout',{...order,phone:'+4790000001'})).status,400)
 assert.equal((await api('checkout',{...order,consent:false})).status,400)
 assert.equal((await api('checkout',{...order,cents:14400})).status,409)
 assert.equal(f.intents.size,0)
 assert.equal((await rpc('quote',order)).cents,28800)
 const results=await Promise.all([api('checkout',order),api('checkout',{...order,token:randomUUID()})])
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
 assert.equal(f.intents.size,1)
 const [saved]=await db.query('select token from coco.orders')
 const token=saved.token
 assert.equal((await rpc('checkout',{...order,token})).state,'pending')
 f.latest().status='requires_capture'
 assert.equal((await signed('amount_capturable_updated',{valid:false})).status,400)
 assert.equal((await signed('amount_capturable_updated',{live:true})).status,403)
 assert.equal((await signed('amount_capturable_updated',{account:'different'})).status,403)
 assert.equal((await signed('amount_capturable_updated')).status,200)
 assert.deepEqual(await rpc('queue'),[])
 assert.equal(f.messages.length,0)
 assert.equal(f.latest().status,'succeeded')
 const eventId=random()
 assert.equal((await signed('succeeded',{eventId})).status,200)
 assert.equal((await signed('succeeded',{eventId})).status,200)
 await instance.work()
 const queue=await rpc('queue')
 assert.equal(queue.length,1)
 assert.equal(queue[0].amount,288)
 assert.equal(f.messages.length,1)
 await delivered(0)
 const move=(from,status)=>rpc('move',{num:queue[0].num,from,status})
 await move(0,1)
 await move(1,2)
 await instance.work()
 await delivered(1)
 await move(2,1)
 await move(1,2)
 await instance.work()
 assert.equal(f.messages.length,2)
 assert.ok(f.messages.every(x=>x.To===contact&&x.Body.startsWith('COCO TEST - ')&&x.Body.length<=160))
 assert.match(f.messages[0].Body,/sandbox\.html#receipt-/)
 assert.match(f.messages[1].Body,/klar for henting/)
 assert.equal((await rpc('track',{token},null)).status,2)
 await move(2,3)
 assert.equal((await rpc('track',{token},null)).status,3)
 assert.equal((await api('sandboxMessages',{sid:'arbitrary'})).status,400)
 assert.deepEqual(connectionReads,[])
 const verified=await rpc('sandboxMessages',{},'boss',off)
 assert.deepEqual(verified,['receipt','ready'].map(kind=>({kind,attempts:1,available:true,
    sender:true,service:true,recipient:true,content:true,segments:1,status:'delivered',
    sent:'2026-12-17T12:41:00.000Z',error:null})))
 assert.deepEqual(connectionReads,['message','message'])
 for(const secret of [contact,token,mockMessages[0].sid,raw.COCO_TEST_TWILIO_ACCOUNT_SID,raw.COCO_TEST_TWILIO_SECRET]){
   assert.ok(!JSON.stringify(verified).includes(secret))
 }
 Object.assign(mockMessages[0],{to:'wrong',from:'unexpected',messaging_service_sid:'other',body:'different',status:'undelivered',error_code:30007})
 const mismatch=(await rpc('sandboxMessages'))[0]
 assert.deepEqual([mismatch.recipient,mismatch.sender,mismatch.service,mismatch.content,mismatch.error],[false,false,false,false,30007])
 assert.equal(f.messages.length,2)
 const status=await rpc('sandboxStatus')
 assert.deepEqual(status.jobs,[{kind:'receipt',state:'delivered'},{kind:'ready',state:'delivered'}])
 for(const table of ['coco.orders','coco.events','coco.outbox','coco_demo.tickets'])
   assert.deepEqual(await f.db.query('select 1 from '+table),[])
 assert.equal((await api('checkout',{...order,token:randomUUID()})).status,409)
})

test('Owner can check provider setup without placing orders or sending messages',async t=>{
 const {f,make,rpc,api,raw,connectionReads,destination,sender}=await privateFixture()
 t.after(f.close)
 const closed=await make({...raw,COCO_TEST_WINDOW_UNTIL:''})
 const check=(service=closed)=>rpc('sandboxCheck',{},'boss',service)
 const missing=await make({...raw,COCO_TEST_STRIPE_SECRET_KEY:'',COCO_TEST_TWILIO_SECRET:''})
 const s=await rpc('sandboxStatus',{},'boss',missing)
 assert.deepEqual(s.missing,['COCO_TEST_STRIPE_SECRET_KEY','COCO_TEST_TWILIO_SECRET'])
 assert.equal(s.authorized,false)
 assert.deepEqual(await check(missing),{account:null,webhook:null,sender:null})
 assert.equal((await api('sandboxCheck',{},null,closed)).status,403)
 assert.deepEqual(connectionReads,[])
 assert.deepEqual(await check(),{account:true,webhook:true,sender:true})
 destination.enabled_events.pop()
 sender.iso_country_code='SE'
 assert.deepEqual(await check(),{account:true,webhook:false,sender:false})
 destination.enabled_events=['*']
 destination.livemode=true
 f.stripe.accounts.retrieve=async()=>({id:'other'})
 assert.deepEqual(await check(),{account:false,webhook:false,sender:false})
 f.stripe.accounts.retrieve=async()=>{throw Error('network')}
 assert.deepEqual(await check(),{account:null,webhook:false,sender:false})
 assert.equal(f.intents.size,0)
 assert.equal(f.messages.length,0)
})

test('A warm service cannot resume a payment after the test window closes',async t=>{
 const {f,make,rpc,raw,contact}=await privateFixture()
 t.after(f.close)
 let now=Date.now()
 const service=await make({...raw,COCO_TEST_WINDOW_UNTIL:new Date(now+60000).toISOString()},()=>now)
 const call=(action,p)=>rpc(action,p,'boss',service)
 await call('queue',{station:'taco'})
 const {rev}=await call('catalog')
 const token=randomUUID()
 await call('checkout',{token,cents:28800,truck:'taco',rev,items:[{id:'pollo',qty:2,omit:[0],extras:[0]}],
   name:'Test',phone:contact,consent:true,lang:'nb'})
 now+=61000
 assert.equal((await call('sandboxStatus')).authorized,false)
 assert.deepEqual(await call('resume',{token}),{state:'rejected'})
 assert.equal(f.latest().status,'canceled')
 assert.equal(f.messages.length,0)
})
