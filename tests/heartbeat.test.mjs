import assert from 'node:assert/strict'
import test from 'node:test'
import {providers} from './provider-fixture.mjs'

test('A repeat poll can skip only an identical authorized view, including cash, stages and delivery changes',async t=>{
  const f=await providers({env:{PAYMENTS_ENABLED:'false',COCO_CASH_ENABLED:'true'}})
  t.after(f.close)
  const {op,command,call}=f
  const request={station:'both',pages:[0,0,0],withCash:true,withPickupSms:true}
  const poll=(queueTag='',extra={})=>op('queue',{...request,queueTag,...extra})
  const order={token:crypto.randomUUID(),rev:f.version,truck:'taco',items:[{id:'pollo',qty:1}],
    cents:12900,name:'Pickup',phone:'90 00 00 00',consent:true,payment:'cash'}
  await command('checkout',order)
  const waiting=await poll()
  assert.match(waiting.queueTag,/^[a-f0-9]{64}$/)
  const [row]=waiting.cashWaiting
  assert.deepEqual(await poll(waiting.queueTag),{unchanged:true})
  assert.equal((await call('queue',{...request,queueTag:waiting.queueTag})).status,403)
  assert.deepEqual((await poll(waiting.queueTag,{station:'crepe'})).cashWaiting,[])
  const paid=await op('confirmCash',{id:row.id,truck:row.truck,pickup:row.pickup,cents:12900})
  const next=await poll(waiting.queueTag)
  assert.equal(next.cashWaiting.length,0)
  assert.equal(next.tickets[0].num,paid.num)
  assert.deepEqual(await poll(next.queueTag),{unchanged:true})
  assert.equal((await op('queue',request)).queueTag,undefined)
  await f.work()
  for(const from of [0,1])await op('move',{num:paid.num,from,status:from+1})
  await f.work()
  const ready=await poll(next.queueTag)
  assert.equal(ready.tickets[0].status,2)
  assert.deepEqual(await poll(ready.queueTag),{unchanged:true})
  await op('move',{num:paid.num,from:2,status:3})
  const done=await poll(ready.queueTag)
  assert.deepEqual(done.tickets,[])
  assert.deepEqual(await poll(done.queueTag),{unchanged:true})
  assert.equal(f.messages.length,2)
  assert.ok((await f.status(1,'delivered')).ok)
  const report=await poll(done.queueTag)
  assert.equal(report.pickupMessages[0].pickupSms,'delivered')
  assert.deepEqual(await poll(report.queueTag),{unchanged:true})
  await op('staff',{email:'taco@example.invalid',role:'kitchen',truck:'taco'})
  const one=await command('queue',{...request,queueTag:report.queueTag},'taco')
  assert.notEqual(one.queueTag,report.queueTag,'The filtered view gets its own version')
  await op('staff',{email:'taco@example.invalid',remove:true})
  assert.equal((await call('queue',{...request,queueTag:one.queueTag},'taco')).status,403)
})

test('One kitchen heartbeat for the selected published trucks, with no full menu transfer',async t=>{
  const f=await providers({env:{BROWSE_DRAFT_MENU:'true',DEMO_ORDERS_ENABLED:'true',PAYMENTS_ENABLED:'false',SMS_ENABLED:'false'}})
  t.after(()=>f.close())
  const raw=f.db.query
  const refresh=station=>f.op('queue',{station,pages:[0,0,0],withPickupSms:true})
  const rows=()=>raw('select truck,seen from coco.presence order by truck')
  const {config}=await f.op('catalog')
  const trucks=config.trucks.filter(v=>!v.draft&&!v.archived).map(v=>v.id).sort()
  assert.ok(trucks.length>1&&trucks.length<config.trucks.length)
  await raw('delete from coco.presence')
  let heartbeats=0,menus=0
  f.db.query=(sql,params)=>{
    if(/insert into coco\.presence/.test(sql))heartbeats++
    if(/select \* from coco\.store/.test(sql))menus++
    return raw(sql,params)
  }
  await refresh('both')
  assert.equal(heartbeats,1)
  assert.equal(menus,0)
  const first=await rows()
  assert.deepEqual(first.map(r=>r.truck),trucks)
  await refresh('both')
  assert.deepEqual(await rows(),first,'Fast refresh must not rewrite recent timestamps')
  await raw("update coco.presence set seen=now()-interval '13 seconds'")
  const stale=await rows()
  await refresh('taco')
  for(const [i,row] of (await rows()).entries()){
    if(row.truck==='taco')assert.ok(row.seen>stale[i].seen)
    else assert.deepEqual(row,stale[i])
  }
  await raw("update coco.presence set seen=now()-interval '20 seconds'")
  const previous=await rows()
  await f.op('queue',{station:'both',demo:true,pages:[0,0,0]})
  await f.op('queue',{pages:[0,0,0]})
  assert.deepEqual(await rows(),previous,'A rehearsal or a read without a station never opens service')
})
