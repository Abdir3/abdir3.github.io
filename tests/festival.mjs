// Opt-in, long-running correctness exercise. The only database is in memory.
// The provider fixture signs events locally and never requests a payment or SMS.
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'

const size=40000,group=process.argv.includes('--large-queue')?800:400
const fleet=['taco','gyros','crepe','thai','truck5','truck6']
const api=await providers()
const start=Date.now()
const report=(count)=>console.log('Verified',count,'orders through collection in',Math.round((Date.now()-start)/1000),'s')
const each=async(list,run)=>{
 for(let i=0;i<list.length;i+=12)await Promise.all(list.slice(i,i+12).map((row,j)=>run(row,i+j)))
}
try{
 const {config,rev}=await api.op('catalog')
 for(const [i,t] of config.trucks.entries()){
   assert.equal(t.id,fleet[i])
   t.name='Station '+(i+1)
   t.draft=false
   config.menu.push({id:'dish-'+i,title:'Fixture '+i,verified:true,truck:t.id,allergens:'Fixture',price:120+i,vat:15})
 }
 const version=await api.op('config',{config,rev})
 const kitchen=()=>api.op('queue',{station:'both',pages:[0,0,0]})
 const drain=async expected=>{
   for(let i=0;i<=Math.ceil(group/12);i++){
     if(api.messages.length===expected)return
     await api.work()
   }
   assert.equal(api.messages.length,expected)
 }
 let retries=0
 for(let at=0;at<size;at+=group){
   assert.equal((await kitchen()).tickets.length,0)
   const orders=Array.from({length:group},(_,i)=>{
     const n=at+i,j=n%fleet.length,qty=1+n%3
     return {token:crypto.randomUUID(),name:'Fixture '+n,phone:'90000000',consent:true,
       truck:fleet[j],rev:version,cents:qty*(120+j)*100,items:[{id:'dish-'+j,qty}]}
   })
   await each(orders,async (p,i)=>{
     const submit=()=>api.call('checkout',p,false,'local-guest-'+(at+i))
     const requests=[submit()]
     if(i%10===0){requests.push(submit());retries++}
     const responses=await Promise.all(requests)
     assert.ok(responses.every(r=>r.ok))
   })
   const total=at+group
   assert.equal(api.intents.size,total)
   assert.equal((await kitchen()).tickets.length,0)
   const intents=Array.from(api.intents.values()).slice(-group).reverse()
   await each(intents,async pi=>{
     pi.status='requires_capture'
     assert.ok((await api.event('amount_capturable_updated',pi)).ok)
   })
   assert.equal((await kitchen()).tickets.length,0)
   await each(intents,async (pi,i)=>{
     const id=crypto.randomUUID()
     assert.ok((await api.event('succeeded',pi,id)).ok)
     if(i%10===0)assert.ok((await api.event('succeeded',pi,id)).ok)
   })
   const list=await api.op('queue')
   assert.equal(list.length,group)
   assert.equal(new Set(list.map(t=>t.num)).size,group)
   const head=await kitchen()
   assert.equal(head.lanes[0].count,group)
   assert.equal(head.tickets.length,head.lanes[0].size)
   if(group>500){
     const poll=queueTag=>api.op('queue',{station:'both',pages:[0,0,0],queueTag,withCash:true,withPickupSms:true})
     const view=await poll('')
     assert.deepEqual(view.tickets,head.tickets)
     assert.deepEqual(await poll(view.queueTag),{unchanged:true})
     const pages=Math.ceil(group/head.lanes[0].size)
     const tail=await api.op('queue',{station:'both',pages:[pages-1,0,0]})
     assert.equal(tail.lanes[0].page,pages-1)
     assert.equal(tail.tickets.length,group-(pages-1)*head.lanes[0].size)
     const visible=new Set(head.tickets.map(t=>t.num))
     assert.ok(tail.tickets.every(t=>!visible.has(t.num)))
     const last=tail.tickets.at(-1)
     const {matches}=await api.op('queue',{station:'both',findPickup:last.pickup})
     assert.equal(matches.length,list.filter(t=>t.pickup===last.pickup).length)
     assert.deepEqual(matches.find(m=>m.num===last.num),{num:last.num,truck:last.truck,stage:0,page:pages-1})
   }
   const receipt=await api.command('track',{token:orders[0].token,withQueue:true,queuePage:-1})
   assert.ok(receipt.queue.some(r=>r[0]===receipt.pickup))
   assert.equal(receipt.truck,orders[0].truck)
   await drain(at*2+group)
   const move=(t,from)=>api.call('move',{num:t.num,from,status:from+1},true)
   for(const stage of [0,1]){
     await each(list,async (t,i)=>{
       assert.ok((await move(t,stage)).ok)
       if(stage===1&&i%10===0)assert.equal((await move(t,stage)).status,409)
     })
     assert.equal((await kitchen()).lanes[stage+1].count,group)
   }
   await drain(total*2)
   const board=await api.command('board',{pages:[0,0,0]})
   assert.equal(board.lanes[2].count,group)
   assert.equal(board.tickets.length,96)
   await each(list,async t=>assert.ok((await move(t,2)).ok))
   if(group>500)assert.deepEqual(await api.op('queue',{station:'both',findPickup:list[0].pickup}),{matches:[]})
   assert.equal((await api.command('track',{token:orders[0].token})).status,3)
   if(total===group||total%2000===0)report(total)
 }
 const byTruck=await api.db.query(`select truck, count(*)::int as n,
   count(distinct (pickup_day,pickup_num))::int as unique_n from coco.orders
   where state='paid' and stage=3 group by truck`)
 assert.equal(byTruck.length,6)
 assert.ok(byTruck.every(r=>r.n===r.unique_n&&r.n>=Math.floor(size/6)))
 assert.equal(byTruck.reduce((n,r)=>n+r.n,0),size)
 const [stats]=await api.db.query(`select count(*)::int as jobs,count(distinct num)::int as notified
   from coco.outbox where state='sent'`)
 assert.equal(stats.notified,size)
 assert.equal(stats.jobs,size*2)
 assert.equal((await kitchen()).tickets.length,0)
 console.log('PASS',size,'orders,',retries,'checkout retries, duplicate webhooks and stale Ready taps,',stats.jobs,'mock SMS and six empty kitchens')
}finally{await api.close()}
