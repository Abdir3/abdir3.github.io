import test from 'node:test'
import assert from 'node:assert/strict'
import {vippsFixture} from './vipps-fixture.mjs'
import {mtLanding} from '../supabase/functions/coco/vipps-mt.mjs'

const setup=async t=>{
 const s=await vippsFixture()
 t.after(s.f.close)
 return s
}
test('Vipps MT only. A verified capture generates exactly one D ticket, never a live sale, even if callbacks and browser race.',async t=>{
 const {f,base,catalog,api,rpc,staff,draft,hook,service,authorize,counters,calls,faults,env}=await setup(t)
 assert.deepEqual(catalog.paymentMethods,['stripe','vipps','cash'])
 assert.equal(catalog.vippsTest,undefined)
 assert.equal((await staff('catalog')).vippsTest,'enabled')
 for(const secret of Object.values(env).filter(v=>v.length>10))assert.ok(!JSON.stringify(catalog).includes(secret))
 const p=draft()
 assert.equal((await api('checkout',{...p,cents:1})).status,409)
 assert.equal((await api('checkout',{...p,phone:''})).status,400)
 assert.equal((await api('checkout',{...p,payment:'bank'})).status,400)
 faults.unauthorized=true
 const start=await rpc('checkout',p)
 assert.equal(start.state,'pending')
 assert.equal(start.vipps,true)
 assert.match(start.redirectUrl,/^https:\/\/pay-mt\.vipps\.no\//)
 assert.equal(counters.tokens,2)
 assert.equal(counters.created,1)
 assert.equal(f.intents.size,0)
 for(const value of [p.name,p.phone,p.token])assert.ok(!JSON.stringify(calls).includes(value))
 const {reference}=start
 assert.deepEqual(await rpc('checkout',p),start)
 assert.equal((await api('checkout',{...p,payment:'stripe'})).status,409)
 assert.equal((await api('confirmTest',{token:p.token,siteTest:true})).status,400)
 assert.deepEqual(await staff('queue'),[])
 for(const options of [{wrong:true},{tamper:true},{suffix:'?unexpected=1'},{date:new Date(0).toUTCString()}])
   assert.equal((await hook(reference,'AUTHORIZED',options)).status,401)
 assert.equal((await hook(reference,'AUTHORIZED',{patch:{msn:'123456'}})).status,403)
 assert.equal((await hook(reference,'AUTHORIZED',{patch:{amount:{currency:'SEK',value:p.cents}}})).status,409)
 // A valid notification is only a signal to read the merchant API.
 assert.equal((await hook(reference,'CAPTURED')).status,503)
 assert.deepEqual(await staff('queue'),[])
 const w=authorize(reference)
 const [event,browser,again]=await Promise.all([hook(reference),rpc('resume',{token:p.token}),hook(reference)])
 assert.equal(event.status,200);assert.equal(again.status,200);assert.equal(browser.state,'paid')
 assert.equal(counters.captured,1)
 assert.equal((await hook(reference,'CAPTURED')).status,200)
 await service.work()
 const tickets=await staff('queue')
 assert.equal(tickets.length,1)
 const [o]=tickets
 assert.equal(o.siteTest,true)
 assert.equal(o.channel,'vipps')
 assert.equal(o.pickup,1)
 assert.equal(o.amount,407)
 assert.equal(o.items[0].qty,2)
 assert.ok(!JSON.stringify(o).includes(p.phone))
 assert.equal(f.messages.length,1)
 assert.equal(f.messages[0].To,p.phone)
 await base.delivered(0)
 const move=(from,status)=>staff('move',{num:o.num,from,status})
 await move(0,1);await move(1,2);await service.work()
 await move(2,1);await move(1,2);await service.work()
 assert.equal(f.messages.length,2)
 await base.delivered(1)
 await move(2,3)
 const feedback=await staff('queue',{withPickupSms:true})
 assert.equal(feedback.pickupMessages[0].pickupSms,'delivered')
 assert.deepEqual((await staff('desk')).sales,[])
 const finance=await staff('desk',{finance:true,section:'finance'})
 assert.equal(finance.stats.totals.length,0,'wallet D order leaked into Finance charts')
 assert.deepEqual(finance.sales,[])
 assert.deepEqual((await staff('shift')).totals,[])
 assert.equal((await rpc('track',{token:p.token})).status,3)
 assert.equal((await f.db.query('select count(*)::int n from coco.orders'))[0].n,0)
 assert.equal((await f.db.query('select count(*)::int n from coco_site_test.events'))[0].n,2)
 assert.equal((await hook(reference,'REFUNDED')).status,503)
 assert.equal((await rpc('track',{token:p.token})).refunded,0)
 w.aggregate.refundedAmount={...w.amount}
 assert.equal((await hook(reference,'REFUNDED')).status,200)
 assert.equal((await rpc('track',{token:p.token})).refunded,407)
})
test('No wallet on an incomplete setup. Counter recording is separate. Hosted test links are strictly allowlisted.',async t=>{
 const {f,base,api,build,counters,draft,env}=await setup(t)
 for(const key of Object.keys(env)){
   const service=await build({[key]:''})
   const cat=await (await api('catalog',{},null,service)).json()
   assert.deepEqual(cat.paymentMethods,['stripe','cash'])
   assert.equal((await api('checkout',draft(),null,service)).status,409)
 }
 assert.equal((await base.api('checkout',draft(),null)).status,409)
 assert.equal((await f.call('checkout',{...draft(),siteTest:false})).status,409)
 assert.equal((await api('counter',{...draft(),channel:'vipps'},'boss')).status,409)
 assert.equal(counters.created,0)
 await assert.rejects(build({PAYMENTS_ENABLED:'true'}),/mode/)
 for(const target of ['https://pay.vipps.no','https://pay-mt.vipps.no.evil.invalid','https://test@pay-mt.vipps.no',
   'https://pay-mt.vipps.no:88','http://pay-mt.vipps.no/','javascript:alert(1)',''])
   assert.throws(()=>mtLanding(target),/vippsRedirect/)
})
test('Availability changes, abandoned payments and cancellation cannot release food in the Vipps test ledger.',async t=>{
 const {f,rpc,staff,draft,hook,wallet,authorize,counters,service,api,faults}=await setup(t)
 const stopped=draft()
 const stoppedRef=(await rpc('checkout',stopped)).reference
 const beforeCancel=authorize(stoppedRef)
 assert.equal((await hook(stoppedRef,'CANCELLED')).status,503)
 assert.equal(counters.captured,0)
 beforeCancel.aggregate.cancelledAmount={...beforeCancel.amount}
 assert.equal((await hook(stoppedRef,'CANCELLED')).status,200)
 assert.equal((await rpc('resume',stopped)).state,'rejected')
 for(const state of ['EXPIRED','ABORTED','TERMINATED']){
   const p=draft(),{reference}=await rpc('checkout',p)
   wallet.get(reference).state=state
   assert.equal((await hook(reference,state)).status,200)
   assert.equal((await rpc('resume',{token:p.token})).state,'rejected')
 }
 const cancelled=draft()
 await rpc('checkout',cancelled)
 faults.modifyLost=true
 assert.equal((await api('cancel',cancelled)).status,503)
 assert.equal((await rpc('resume',cancelled)).state,'rejected')
 const p=draft(),{reference}=await rpc('checkout',p)
 authorize(reference)
 await f.db.query("update coco.store set config=jsonb_set(config,'{menu,0,sold}','true')")
 assert.equal((await rpc('resume',p)).state,'rejected')
 assert.equal(counters.captured,0)
 assert.equal(counters.cancelled,2)
 assert.equal(wallet.get(reference).aggregate.cancelledAmount.value,p.cents)
 await service.work()
 assert.deepEqual(await staff('queue'),[])
 assert.equal(f.messages.length,0)
})
test('Lost create, capture and webhook recover on the original reference. Wrong amounts, methods and currency fail closed.',async t=>{
 const {rpc,api,staff,draft,service,wallet,authorize,faults,counters,f}=await setup(t)
 const p={...draft(),consent:false}
 faults.createLost=true
 assert.equal((await api('checkout',p)).status,503)
 const {reference}=await rpc('resume',p)
 assert.equal(counters.created,1)
 const w=authorize(reference)
 for(const bad of [{reference:'other'},{amount:{value:10,currency:'NOK'}},{amount:{value:p.cents,currency:'SEK'}},
  {paymentMethod:{type:'CARD'}},{aggregate:null},{aggregate:{...w.aggregate,capturedAmount:{currency:'NOK',value:123}}}]){
   faults.result=bad
   assert.equal((await api('resume',p)).status,409)
 }
 faults.result=null
 assert.equal(counters.captured,0)
 faults.modifyLost=true
 assert.equal((await api('resume',p)).status,503)
 assert.equal(wallet.get(reference).aggregate.capturedAmount.value,p.cents)
 assert.equal((await rpc('cancel',p)).state,'reserved')
 assert.equal((await rpc('resume',p)).state,'paid')
 assert.equal((await rpc('resume',p)).state,'paid')
 assert.equal(counters.captured,1)
 await service.work()
 assert.equal((await staff('queue')).length,1)
 assert.equal(f.messages.length,0)
 const [row]=await f.db.query('select contact from coco_site_test.orders where token=$1',[p.token])
 assert.equal(row.contact,null)
})
test('Worker recovers a captured wallet payment independently of the Stripe test merchant',async t=>{
 const {f,rpc,api,build,draft,authorize,counters}=await setup(t)
 const service=await build({COCO_TEST_STRIPE_SECRET_KEY:'',BROWSE_DRAFT_MENU:'true',DEMO_ORDERS_ENABLED:'true'})
 const cat=await rpc('catalog',{},null,service)
 assert.equal(cat.demo,false)
 assert.equal(cat.demoOrders,false)
 assert.deepEqual(cat.paymentMethods,['vipps'])
 assert.ok(cat.online)
 const p=draft()
 assert.equal((await api('checkout',{...p,payment:'stripe'},null,service)).status,409)
 const {reference}=await rpc('checkout',p,null,service)
 authorize(reference)
 await f.db.query("update coco_site_test.orders set updated=now()-interval '1 minute' where token=$1",[p.token])
 await service.work()
 assert.equal(counters.captured,1)
 assert.equal((await rpc('track',p,null,service)).pickup,1)
})
