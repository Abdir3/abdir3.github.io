// Offline SQL boundary and payload test, not a hosted concurrency benchmark.
// Seed existing tickets in bulk so a rerun costs no payments, texts or network.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {providers} from './provider-fixture.mjs'
import {DEMO_CAPACITY} from '../supabase/functions/coco/demo.mjs'

const draft=rev=>({rev,token:randomUUID(),truck:'taco',cents:12900,items:[{id:'pollo',qty:1}]})
const size=40000
assert.equal(DEMO_CAPACITY,size)
const demo=await providers({env:{BROWSE_DRAFT_MENU:'true',DEMO_ORDERS_ENABLED:'true',PAYMENTS_ENABLED:'false',SMS_ENABLED:'false'}})
try{
 const {db,version,command,op}=demo
 await db.query(`insert into coco_demo.tickets(token,truck,selection,snapshot)
   select gen_random_uuid(),'taco','{}','{}' from generate_series(1,$1)`,[size-1])
 const order=draft(version),last=await command('demoOrder',order)
 assert.equal(last.pickup,40041)
 assert.equal((await command('demoOrder',order)).num,last.num)
 await assert.rejects(command('demoOrder',draft(version)),/limit/)
 const track=page=>command('track',{demo:true,token:order.token,withQueue:true,queuePage:page})
 const window=await op('queue',{demo:true,station:'taco',pages:[99999,0,0]})
 assert.equal(window.lanes[0].count,size)
 assert.equal(window.tickets.at(-1).pickup,last.pickup)
 assert.equal(window.tickets.length,16)
 const board=await command('board',{demo:true,pages:[0,0,0]})
 assert.equal(board.tickets.length,96)
 assert.ok(board.tickets.every(t=>t.demo&&Object.keys(t).length===4))
 const mine=await track(-1)
 assert.deepEqual(mine.queueWindow,{index:39999,start:39984,total:size,waiting:size,size:48})
 assert.equal(mine.queue.at(-1)[0],last.pickup)
 assert.equal((await track(0)).queue[0][0],42)
 assert.equal((await track(12000)).queue.at(-1)[0],last.pickup)
 assert.equal((await track(undefined)).queue,undefined)
 for(const from of [0,1,2])await op('move',{demo:true,num:last.num,from,status:from+1})
 assert.equal((await track(-1)).queue,undefined)
 assert.equal((await command('demoOrder',draft(version))).pickup,last.pickup+1)
 assert.equal((await db.query('select count(*)::int as n from coco_demo.tickets where stage<3'))[0].n,size)
 assert.equal(demo.intents.size+demo.messages.length,0)
 console.log('PASS 40,000 active demo tickets, duplicate, overflow, pickup and freed slot')
}finally{await demo.close()}

const service=await providers()
try{
 const {db,op,command,version}=service
 await db.query(`insert into coco.orders(token,truck,channel,amount,state,num,paid,updated,snapshot,guest,locale,pickup_day,pickup_num,stage)
   select gen_random_uuid(),'taco','terminal',12900,'paid',nextval('coco.pickup'),now()-interval '15 minutes'+i*interval '1 millisecond',now(),
   '{"truckName":"COCO Taco","eta":15,"items":[]}', 'Private','nb',(now() at time zone 'Europe/Oslo')::date,i,
   case when i<=4 then 2 when i<=12 then 1 else 0 end from generate_series(1,$1) i`,[size-1])
 await db.query(`insert into coco.pickup_counters(truck,day,last_num) values ('taco',(now() at time zone 'Europe/Oslo')::date,$1)`,[size-1])
 const p={...draft(version),channel:'terminal'}
 const order=await op('counter',p)
 assert.equal(order.pickup,size)
 const track=queuePage=>command('track',{token:p.token,withQueue:true,queuePage})
 const lanes=await op('queue',{station:'taco',pages:[0,0,0],withPickupSms:true})
 assert.deepEqual(lanes.lanes.map(l=>l.count),[39988,8,4])
 assert.equal(lanes.tickets.length,36)
 assert.ok(lanes.tickets.every(t=>t.truck==='taco'&&t.name==='Private'))
 const kitchenLast=await op('queue',{station:'taco',pages:[99999,0,0]})
 assert.equal(kitchenLast.tickets.at(-1).pickup,40000)
 const find=station=>op('queue',{station,findPickup:40000})
 assert.deepEqual((await find('taco')).matches,[{num:order.num,truck:'taco',stage:0,page:kitchenLast.lanes[0].page}])
 assert.deepEqual((await find('crepe')).matches,[])
 const display=await command('board',{station:'taco',pages:[0,0,0]})
 assert.deepEqual(display.lanes.map(l=>l.count),[39996,0,4])
 assert.equal(display.tickets.length,100)
 assert.ok(display.tickets.every(t=>Object.keys(t).sort().join(',')==='num,status,truck'&&t.truck==='taco'))
 assert.deepEqual((await command('board',{station:'crepe',pages:[0,0,0]})).tickets,[])
 const mine=await track(-1),first=await track(0)
 assert.deepEqual(mine.queueWindow,{index:39995,start:39984,total:size,waiting:39996,size:48})
 assert.deepEqual(mine.queue.slice(-5),[[40000,0],[1,2],[2,2],[3,2],[4,2]])
 assert.equal(first.queue.length,48)
 assert.deepEqual(first.queue[0],[5,1])
 assert.equal(first.queueWindow.index,39995)
 assert.ok(!JSON.stringify(first).includes('Private'))
 assert.ok(JSON.stringify(first).length<2400)
 for(const from of [0,1,2]){
   await op('move',{num:order.num,from,status:from+1})
   const receipt=await track(-1)
   assert.equal(receipt.status,from+1)
   if(from===1){
     assert.equal(receipt.queueWindow.index,39999)
     assert.equal(receipt.queueWindow.waiting,39995)
     assert.deepEqual(receipt.queue.at(-1),[40000,2])
   }
   if(from===2)assert.equal(receipt.queue,undefined)
 }
 await assert.rejects(op('move',{num:order.num,from:2,status:3}),/stale/)
 assert.deepEqual((await find('both')).matches,[])
 assert.equal(service.intents.size+service.messages.length,0)
 console.log('PASS 40,000 active same-truck sales fixtures, five-digit pickup, private paged rank, ready and collected once')
}finally{await service.close()}
