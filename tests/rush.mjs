// A whole market day's business invariants, with simulated card and SMS transports.
// PGlite serializes transactions. This is a data correctness test, not a hosted load benchmark.
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'
const a=await providers()
try{
 const {config,rev}=await a.op('catalog')
 const names=['taco','gyros','crepe','thai','truck5','truck6']
 for(const [i,truck] of config.trucks.entries()){
   truck.name='Station '+(i+1)
   truck.draft=false
   const id='lunch-'+i
   config.menu.push({id,truck:truck.id,title:'Fixture '+i,verified:true,allergens:'Fixture',vat:15,price:120+i})
 }
 const version=await a.op('config',{config,rev})
 await a.op('queue',{station:'both'})
 for(const truck of ['taco','crepe'])await a.op('staff',{email:truck+'@example.invalid',truck,role:'kitchen'})
 const batches=async(list,fn,n=12)=>{
   for(let i=0;i<list.length;i+=n)await Promise.all(list.slice(i,i+n).map(fn))
 }
 const requests=Array.from({length:300},(_,i)=>{
   const j=i%names.length
   return {truck:names[j],rev:version,token:crypto.randomUUID(),name:'Guest '+i,phone:'90000000',
     consent:true,items:[{id:'lunch-'+j,qty:1,price:1}],cents:(120+j)*100}
 })
 await batches(requests,async (p,i)=>{
   const submit=()=>a.call('checkout',p,false,'fixture-'+p.truck)
   const list=await Promise.all(i<3?[submit(),submit()]:[submit()])
   assert.ok(list.every(r=>r.ok),'Every request must return a usable payment')
 })
 assert.equal(a.intents.size,300)
 console.log('PASS 300 checkouts and 75 overlapping retries produced 300 intents')
 await a.op('queue',{station:'both'})
 const intents=[...a.intents.values()].reverse()
 await batches(intents,async pi=>{
   pi.status='requires_capture'
   assert.equal((await a.event('amount_capturable_updated',pi)).status,200)
 })
 assert.equal((await a.op('queue')).length,0)
 await batches(intents,async (pi,i)=>{
   const id=crypto.randomUUID()
   const success=()=>a.event('succeeded',pi,id)
   const all=await Promise.all(i<4?[success(),success(),a.event('succeeded',pi)]:[success()])
   assert.ok(all.every(r=>r.status===200))
 })
 const tickets=await a.op('queue')
 assert.equal(tickets.length,300)
 assert.equal(new Set(tickets.map(t=>t.num)).size,300)
 const days=await a.db.query("select truck,pickup_day,count(*)::int as n,count(distinct pickup_num)::int as unique_n,min(pickup_num) as first,max(pickup_num) as last from coco.orders group by truck,pickup_day")
 assert.ok(days.every(r=>r.n===r.unique_n&&r.first===1&&r.last===r.n))
 for(const truck of names)assert.equal(tickets.filter(t=>t.truck===truck).length,50)
 for(const truck of ['taco','crepe']){
   const scoped=await a.command('queue',{station:truck},truck)
   assert.equal(scoped.length,50)
   assert.ok(scoped.every(x=>x.truck===truck))
   assert.equal((await a.call('shift',{},truck)).status,403)
 }
 const total=await a.db.query("select sum(amount)::int as n from coco.orders where state='paid'")
 assert.equal(total[0].n,requests.reduce((sum,o)=>sum+o.cents,0))
 const board=await a.command('board')
 assert.equal(board.length,300)
 assert.ok(board.every(t=>Object.keys(t).sort().join(',')==='num,status,truck'))
 console.log('PASS 500 signed success deliveries, 300 paid tickets, six scoped queues and daily pickup numbering')
 // Four explicit refusals may safely retry. No retry on ambiguous provider acceptance.
 for(let i=0;i<4;i++)a.responses.push(()=>new Response(null,{status:429}))
 async function drain(){
   for(let i=0;i<33;i++){
     await a.work()
     const [pending]=await a.db.query("select count(*)::int as n from coco.outbox where state='queued'")
     if(!pending.n)return
     await a.db.query("update coco.outbox set due=now() where state='queued' and due>now()")
   }
   throw Error('SMS backlog')
 }
 await drain()
 const advance=(t,from)=>a.call('move',{num:t.num,from,status:from+1},true)
 await batches(tickets,async t=>assert.equal((await advance(t,0)).status,200))
 await batches(tickets,async t=>{
   const results=await Promise.all([advance(t,1),advance(t,1)])
   assert.deepEqual(results.map(x=>x.status).sort(),[200,409])
 })
 await drain()
 const count=await a.db.query("select num,count(*)::int as n,count(distinct kind)::int as kinds from coco.outbox where state='sent' group by num")
 assert.equal(count.length,300)
 assert.ok(count.every(r=>r.n===2&&r.kinds===2))
 assert.equal(a.messages.length,604)
 assert.ok((await a.command('board')).every(o=>o.status===2))
 await batches(tickets,async t=>assert.equal((await advance(t,2)).status,200))
 assert.equal((await a.op('queue')).length,0)
 assert.equal((await a.command('board')).length,0)
 assert.equal((await a.op('shift')).active,0)
 console.log('PASS 300 repeated Ready taps, 600 accepted local message jobs, four controlled retries, all collected')
}finally{await a.close()}
