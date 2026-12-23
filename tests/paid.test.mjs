import test from 'node:test'
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'

test('Customers with the same pickup number receive only their own texts, even after an opt-out',async t=>{
 const backend=await providers()
 t.after(backend.close)
 const people=[
  {truck:'taco',id:'pollo',cents:12900,phone:'90 00 00 00',to:'+4790000000'},
  {truck:'crepe',id:'berry',cents:9900,phone:'+47 90 00 00 01',to:'+4790000001'},
  {truck:'taco',id:'birria',cents:14900,phone:'90000002',to:'+4790000002',optOut:true}
 ]
 for(const person of people){
   const {truck,id,phone,cents}=person
   const token=crypto.randomUUID()
   person.token=token
   const input={token,rev:backend.version,truck,items:[{id,qty:1}],cents,phone,name:'Nora',consent:true}
   await assert.rejects(backend.command('checkout',{...input,phone:''}),/phone/)
   await assert.rejects(backend.command('checkout',{...input,phone:'+47'}),/phone/)
   await assert.rejects(backend.command('checkout',{...input,consent:false}),/consent/)
   await backend.command('checkout',input)
   backend.latest().status='requires_capture'
   assert.ok((await backend.event('amount_capturable_updated')).ok)
   assert.ok((await backend.event('succeeded')).ok)
   const ticket=await backend.command('track',{token})
   Object.assign(person,{num:ticket.num,title:ticket.truckName})
 }
 await backend.work()
 const q=await backend.op('queue')
 assert.equal(q.length,3)
 assert.deepEqual((await backend.command('track',{token:people[0].token,truck:'crepe',withQueue:true})).queue,[[1,0],[2,0]])
 assert.deepEqual((await backend.command('track',{token:people[1].token,truck:'taco',withQueue:true})).queue,[[1,0]])
 assert.equal(q.find(o=>o.num===people[0].num).pickup,q.find(o=>o.num===people[1].num).pickup)
 assert.equal(backend.messages.length,3)
 for(const p of people){
   const m=backend.messages.find(s=>s.Body.endsWith(p.token))
   assert.ok(m&&m.To===p.to&&m.Body.includes(p.title))
   assert.equal(m.Body.split('\n')[2],(p===people[2]?1:0)+' foran deg.')
   assert.ok(!JSON.stringify(q).includes(p.to))
   if(p.optOut)await backend.command('noSMS',{token:p.token})
 }
 for(const {num} of [...people].reverse()){
   await backend.op('move',{num,from:0,status:1})
   const tries=await Promise.allSettled(Array.from({length:2},()=>backend.op('move',{num,from:1,status:2})))
   assert.equal(tries.filter(r=>r.status==='fulfilled').length,1)
 }
 await backend.work()
 await backend.work()
 const texts=backend.messages.slice(3)
 assert.equal(texts.length,2)
 for(const person of people){
   const messages=texts.filter(s=>s.To===person.to)
   assert.equal(messages.length,person.optOut?0:1)
   if(!person.optOut)assert.ok(messages[0].Body.includes(person.title)&&messages[0].Body.includes('#001'))
 }
})

test('Signed payment and transactional messaging',async t=>{
 const p=await providers()
 t.after(p.close)
 const request=(truck='taco')=>({truck,rev:p.version,token:crypto.randomUUID(),cents:truck==='taco'?12900:9900,
   items:[{id:truck==='taco'?'pollo':'berry',qty:1,price:1}],name:'Nora',phone:'90000000',consent:true})
 async function authorization(order){
   await p.command('checkout',order)
   const pi=p.latest()
   pi.status='requires_capture'
   assert.equal((await p.event('amount_capturable_updated')).status,200)
   assert.equal(pi.status,'succeeded')
   return pi
 }
 const lunch=request(),pancake=request('crepe')
 await t.test('raw signatures, amount, metadata, no success from redirect or worker',async()=>{
   await assert.rejects(p.command('checkout',{...lunch,cents:100}),/changed/)
   const pi=await authorization(lunch)
   assert.equal(pi.amount,12900)
   assert.equal((await p.event('succeeded',pi,'bad',false)).status,400)
   assert.equal((await p.event('succeeded',{...pi,amount_received:1})).status,409)
   assert.equal((await p.event('succeeded',{...pi,metadata:{...pi.metadata,truck_id:'thai'}})).status,409)
   assert.equal((await p.command('resume',{token:lunch.token})).state,'reserved')
   await p.work()
   assert.equal(p.messages.length,0)
   assert.deepEqual(await p.op('queue'),[])
   const events=await Promise.all(['one','one','two'].map(id=>p.event('succeeded',pi,id)))
   assert.ok(events.every(r=>r.status===200))
   assert.equal((await p.op('queue')).length,1)
   assert.equal((await p.command('track',{token:lunch.token})).pickup,1)
 })
 await t.test('rate-limit retries, verified callback, duplicate ready and SMS failure',async()=>{
   p.responses.push(()=>new Response(null,{status:429}))
   await p.work()
   const attempts=await p.db.query('select attempts,state from coco.outbox')
   assert.deepEqual(attempts,[{attempts:1,state:'queued'}])
   await p.db.query("update coco.outbox set due=now()-interval '1 second'")
   await p.work()
   assert.equal(p.messages.length,2)
   assert.equal(p.messages[0].Body,p.messages[1].Body)
   assert.equal(p.messages[1].To,'+4790000000')
   assert.equal((await p.status(1,'failed',false)).status,403)
   assert.equal((await p.status(1,'delivered')).status,200)
   const [{num}]=await p.op('queue')
   await p.op('move',{num,from:0,status:1})
   const taps=await Promise.allSettled([1,2].map(()=>p.op('move',{num,from:1,status:2})))
   assert.equal(taps.filter(v=>v.status==='fulfilled').length,1)
   await p.work();await p.work()
   assert.equal(p.messages.length,3)
   assert.match(p.messages[2].Body,/#001 er klar/)
   assert.equal((await p.status(2,'delivered',false)).status,403)
   assert.equal((await p.op('queue',{withPickupSms:true})).tickets[0].pickupSms,'sent')
   assert.equal((await p.status(2,'undelivered')).status,200)
   assert.equal((await p.op('shift')).pickupMessages[0].pickupSms,'undelivered')
   assert.equal((await p.op('desk',{overview:true})).stats.pickupMessages[0].pickupSms,'undelivered')
   assert.equal((await p.command('track',{token:lunch.token})).pickupSms,undefined)
   assert.equal((await p.command('board'))[0].pickupSms,undefined)
   assert.equal((await p.op('queue'))[0].smsIssue,true)
   assert.equal((await p.command('track',{token:lunch.token})).status,2)
   assert.equal((await p.op('desk')).sales.length,1)
   assert.deepEqual((await p.op('desk')).sales[0].sms,{receipt:'delivered',ready:'undelivered'})
 })
 await t.test('same visible pickup per truck, separate internal tickets, independent Oslo days',async()=>{
   await authorization(pancake)
   await p.event('succeeded')
   const queue=await p.op('queue')
   assert.deepEqual(queue.map(o=>o.pickup),[1,1])
   assert.notEqual(queue[0].num,queue[1].num)
   p.responses.push(()=>{throw Error('ambiguous connection timeout')})
   await p.work();await p.work()
   assert.equal(p.messages.length,4)
   assert.equal((await p.op('queue')).find(o=>o.truck==='crepe').smsIssue,true)
   assert.equal((await p.status(3,'delivered')).status,200)
   assert.equal((await p.op('queue')).find(o=>o.truck==='crepe').smsIssue,false)
   await p.op('staff',{email:'crepe@example.invalid',role:'kitchen',truck:'crepe'})
   await p.op('staff',{email:'taco@example.invalid',role:'kitchen',truck:'taco'})
   const options={station:'both',withPickupSms:true}
   assert.deepEqual((await p.command('queue',options,'crepe')).pickupMessages,[])
   assert.deepEqual((await p.op('queue',{...options,station:'crepe'})).pickupMessages,[])
   assert.deepEqual((await p.command('queue',options,'taco')).pickupMessages.map(r=>r.truck),['taco'])
   await assert.rejects(p.command('queue',{...options,station:'taco'},'crepe'),/denied/)
   await p.db.query("update coco.orders set pickup_day=pickup_day-1 where truck='taco'")
   await p.db.query("update coco.pickup_counters set day=day-1 where truck='taco'")
   const next=request()
   await authorization(next);await p.event('succeeded')
   // Taco #001 is still waiting at the window from the previous day.
   assert.equal((await p.command('track',{token:next.token})).pickup,2)
   assert.deepEqual((await p.command('board')).filter(o=>o.truck==='taco').map(o=>o.num),[1,2])
   const second=request()
   await authorization(second);await p.event('succeeded')
   assert.equal((await p.command('track',{token:second.token})).pickup,3)
   await p.command('noSMS',{token:next.token})
   await p.work()
   assert.equal(p.messages.length,5)
   assert.ok(p.messages[4].Body.endsWith(second.token))
   await p.db.query("update coco.orders set stage=3,updated=now()-interval '1 minute',pickup_day=pickup_day-1 where truck='crepe'")
   await p.db.query("update coco.pickup_counters set day=day-1 where truck='crepe'")
   const tomorrow=request('crepe')
   await authorization(tomorrow);await p.event('succeeded')
   assert.equal((await p.command('track',{token:tomorrow.token})).pickup,1)
   const rows=await p.op('queue')
   for(const pickup of [2,3]){
     const {num}=rows.find(r=>r.truck==='taco'&&r.pickup===pickup)
     for(const from of [0,1,2])await p.op('move',{num,from,status:from+1})
   }
   const messages=(await p.op('shift')).pickupMessages
   assert.equal(messages.some(r=>r.pickup===2),false,'No delivery claim after opting out')
   assert.equal(messages.find(r=>r.pickup===3).pickupSms,'skipped','Collected before any send')
   assert.equal(p.messages.length,5)
   await p.db.query("update coco.orders set paid=now()-interval '25 hours' where truck='taco'")
   assert.deepEqual((await p.op('shift')).pickupMessages,[])
 })
})
