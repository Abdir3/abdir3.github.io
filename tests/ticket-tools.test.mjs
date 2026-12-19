import test from 'node:test'
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'

const read={station:'both',pages:[0,0,0],withCash:true,withPickupSms:true}
const draft=(rev,add={})=>({token:crypto.randomUUID(),rev,truck:'taco',items:[{id:'pollo',qty:2,omit:[0],extras:[0]}],
  cents:28800,name:'Nora',phone:'90 00 00 00',consent:true,payment:'cash',...add})
const slip=({id,pickup,truck,amount})=>({id,pickup,truck,cents:amount*100})
const cashOnly={env:{PAYMENTS_ENABLED:'false',COCO_CASH_ENABLED:'true'}}
async function staff(t){
  const f=await providers(cashOnly)
  t.after(f.close)
  for(const truck of ['taco','crepe'])await f.op('staff',{role:'kitchen',email:truck+'@example.invalid',truck})
  const create=async()=>{
    const order=draft(f.version)
    await f.command('checkout',order)
    const p=slip((await f.op('queue',read)).cashWaiting.at(-1))
    return {p,order,track:()=>f.command('track',{token:order.token,withQueue:true})}
  }
  return {...f,create}
}
test('Prep edits are station-bound and conflict-safe. Guest, payment and audit never receive kitchen notes',async t=>{
  const {command,op,call,create,db}=await staff(t)
  const {p,track}=await create()
  const {num,truck}=await op('confirmCash',p)
  const before=await track()
  const a={num,truck,from:0,revision:0,operation:'prep',note:'<Keep separate> سفارش',packed:[0]}
  assert.equal((await call('ticketChange',a)).status,403)
  assert.equal((await call('ticketChange',a,'crepe')).status,403)
  for(const bad of [{packed:[1]},{packed:[0,0]},{packed:[-1]},{note:'a'.repeat(181)},{from:3},{note:'\u0000'},{operation:'delete'}]){
    assert.equal((await call('ticketChange',{...a,...bad},true)).status,400,JSON.stringify(bad))
  }
  const writes=await Promise.all([call('ticketChange',a,'taco'),call('ticketChange',a,true)])
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409])
  const view=await op('queue',{...read,queueTag:''})
  const [o]=view.tickets
  assert.deepEqual([o.kitchenNote,o.revision,o.packed],[a.note,1,[0]])
  assert.deepEqual(await track(),before)
  assert.equal((await call('move',{num,from:0,status:1},true)).status,409)
  assert.equal((await call('ticketChange',a,true)).status,409)
  await op('ticketChange',{...a,revision:1,note:'',packed:[]})
  const refreshed=await op('queue',{...read,queueTag:view.queueTag})
  assert.equal(refreshed.tickets[0].kitchenNote,'')
  assert.deepEqual(refreshed.tickets[0].packed,[])
  assert.notEqual(view.queueTag,refreshed.queueTag)
  assert.ok(!JSON.stringify(await db.query('select * from coco.audit')).includes('Keep separate'))
  await op('move',{num,from:0,status:1,revision:2})
  assert.equal((await call('ticketChange',{...a,revision:2},true)).status,409)
  assert.deepEqual((await track()).items,before.items)
})
test('Back, remove and restore preserve a paid order without extra Ready texts or a false collection',async t=>{
  const {op,create,db,call,command,work,messages}=await staff(t)
  const {p,track}=await create()
  const {num,truck}=await op('confirmCash',p)
  await work()
  await op('move',{num,from:0,status:1})
  await op('move',{num,from:1,status:2})
  await work()
  assert.equal(messages.length,2)
  await db.query("update coco.orders set updated=now()-interval '8 minutes' where num=$1",[num])
  assert.equal((await call('move',{num,from:2,status:1},true)).status,409)
  await command('ticketChange',{num,truck,from:2,revision:0,operation:'back'},'taco')
  await op('move',{num,from:1,status:2,revision:1})
  await work()
  assert.equal(messages.length,2)
  const remove={num,truck,from:2,revision:1,operation:'remove',reason:'duplicate',confirm:true}
  assert.equal((await call('ticketChange',remove,'taco')).status,403)
  assert.equal((await call('removedTickets',{},'taco')).status,403)
  assert.equal((await call('ticketChange',{...remove,confirm:false},true)).status,400)
  assert.equal((await call('clearStation',{truck},true)).status,403)
  await op('ticketChange',remove)
  assert.equal((await op('queue',read)).tickets.length,0)
  assert.equal((await command('board')).length,0)
  const receipt=await track()
  assert.equal(receipt.status,4)
  assert.ok(receipt.removed&&!receipt.queue&&!receipt.kitchen&&!receipt.reason)
  assert.equal(receipt.refunded,0)
  assert.equal(receipt.amount,288)
  assert.equal((await call('move',{num,from:3,status:2,revision:2},true)).status,409)
  assert.equal((await call('move',{num,from:4,status:3},true)).status,400)
  const [row]=(await op('removedTickets',{station:'taco'})).rows
  assert.equal((await op('removedTickets',{station:'crepe'})).rows.length,0)
  assert.deepEqual([row.num,row.truck,row.reason,row.target],[num,truck,remove.reason,1])
  await op('ticketChange',{num,truck,from:3,revision:row.revision,operation:'restore'})
  assert.equal((await track()).status,1)
  assert.equal((await op('removedTickets')).rows.length,0)
  await op('move',{num,from:1,status:2,revision:3})
  await work()
  assert.equal(messages.length,2)
  await op('ticketChange',{...remove,revision:3})
  await db.query("update coco.orders set updated=now()-interval '16 minutes' where num=$1",[num])
  assert.equal((await op('removedTickets')).rows.length,0)
  assert.equal((await call('ticketChange',{num,truck,from:3,operation:'restore',revision:4},true)).status,409)
  assert.deepEqual(await db.query('select amount,refunded,state,num from coco.orders'),[{amount:28800,refunded:0,state:'paid',num}])
})
test('Cash removal needs the exact slip, permission and confirmation. A concurrent handoff only wins once',async t=>{
  const {op,create,call,work,messages}=await staff(t)
  const {p,track}=await create()
  const dismiss={...p,confirm:true}
  assert.equal((await call('dismissCash',p,true)).status,400)
  assert.equal((await call('dismissCash',dismiss,'crepe')).status,403)
  assert.equal((await call('dismissCash',{...dismiss,cents:100},true)).status,409)
  await op('dismissCash',dismiss)
  assert.equal((await track()).state,'rejected')
  assert.equal((await call('confirmCash',p,true)).status,409)
  assert.deepEqual((await op('queue',read)).cashWaiting,[])
  await work()
  assert.equal(messages.length,0)
  const next=await create()
  const pair=await Promise.all([call('confirmCash',next.p,true),call('dismissCash',{...next.p,confirm:true},'taco')])
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,409])
  assert.equal((await op('queue',read)).tickets.length,pair[0].ok?1:0)
})
test('Clearing one rehearsal station is reviewed, aborts on change and keeps customer sales and other trucks untouched',async t=>{
  const {f,rpc,api}=await privateFixture({site:true})
  t.after(f.close)
  await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
  const seed=async(truck,count,start)=>f.db.query(`insert into coco_site_test.orders
    (token,truck,channel,amount,state,num,paid,updated,snapshot,guest,locale,pickup_day,pickup_num,stage)
    select gen_random_uuid(),$1,'cash',12900,'paid',nextval('coco_site_test.pickup'),now(),now(),
    '{"siteTest":true,"items":[]}', '','nb',current_date,i,i%3 from generate_series($2::int,$3::int) i`,[truck,start,start+count-1])
  await seed('taco',654,1)
  await seed('crepe',3,1)
  const truck='taco'
  assert.equal((await api('clearStation',{truck},null)).status,403)
  assert.equal((await api('clearStation',{truck:'both'})).status,400)
  const first=await rpc('clearStation',{truck})
  assert.deepEqual(first.stages,[218,218,218])
  await seed('taco',1,655)
  assert.equal((await api('clearStation',{...first,truck,confirm:true})).status,409)
  const next=await rpc('clearStation',{truck})
  assert.equal(next.count,655)
  const [o]=(await rpc('queue',{...read,station:truck})).tickets
  await rpc('ticketChange',{truck,num:o.num,revision:0,from:o.status,operation:'prep',packed:[],note:'test'})
  assert.equal((await api('clearStation',{...next,truck,confirm:true})).status,409)
  const plan=await rpc('clearStation',{truck})
  assert.equal((await api('clearStation',{...plan,truck:'crepe',confirm:true})).status,409)
  assert.deepEqual(await rpc('clearStation',{...plan,truck,confirm:true}),{count:655})
  assert.equal((await api('clearStation',{...plan,truck,confirm:true})).status,409)
  assert.equal((await rpc('queue',read)).tickets.length,3)
  const archived=await rpc('removedTickets',{station:truck})
  assert.ok(archived.more&&archived.rows.length===24)
  const row=archived.rows[0]
  assert.equal(row.batch_count,655)
  const group={truck,batch:row.batch,count:655,confirm:true}
  assert.equal((await api('restoreStation',group,null)).status,403)
  assert.equal((await api('restoreStation',{...group,truck:'crepe'})).status,409)
  assert.equal((await api('restoreStation',{...group,confirm:false})).status,400)
  await rpc('ticketChange',{truck,num:row.num,revision:row.revision,from:3,operation:'restore'})
  assert.equal((await rpc('queue',read)).tickets.length,4)
  assert.equal((await api('restoreStation',group)).status,409)
  await seed('taco',2,656)
  const reduced={...group,count:654}
  assert.deepEqual(await rpc('restoreStation',reduced),{count:654})
  assert.equal((await api('restoreStation',reduced)).status,409)
  assert.equal((await rpc('removedTickets',{station:truck})).rows.length,0)
  const queue=await rpc('queue')
  assert.equal(queue.length,660)
  assert.equal(queue.filter(o=>o.truck===truck&&o.pickup<=655&&o.status===2).length,0)
  assert.equal(queue.filter(o=>o.truck===truck&&o.pickup<=655&&o.kitchenNote==='test').length,1)
  assert.equal((await f.db.query('select * from coco.orders')).length,0)
  assert.equal((await f.db.query("select * from coco.audit where action like 'ticket%'")).length,0)
})
