import test from 'node:test'
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'
import {withinHours,quote,validate,initial} from '../supabase/functions/coco/catalog.mjs'

test('Oslo opening hours, summer time, overnight closing boundary and manual pause',()=>{
 const night={sat:['22:00','02:00']}
 assert.equal(withinHours(night,new Date('2026-12-19T20:59:00Z')),false)
 assert.equal(withinHours(night,new Date('2026-12-19T21:00:00Z')),true)
 assert.equal(withinHours(night,new Date('2026-12-20T00:59:00Z')),true)
 assert.equal(withinHours(night,new Date('2026-12-20T01:00:00Z')),false)
 assert.equal(withinHours({sat:['12:00','20:00']},new Date('2026-07-11T10:00:00Z')),true)
 const c=structuredClone(initial)
 c.trucks[0].hours={sat:['12:00','12:00']}
 assert.throws(()=>validate(c),/hours/)
 c.trucks[0].hours={}
 assert.throws(()=>quote(c,{truck:'taco'}),/closed/)
 delete c.trucks[0].hours
 c.pause.push('taco')
 assert.throws(()=>quote(c,{truck:'taco'}),/closed/)
})

test('Shift service, finance periods, hours, restricted history and safe undo across sessions',async t=>{
 const p=await providers();t.after(p.close)
 const config=async()=>p.op('catalog')
 const edit=async(fn,source='manual')=>{
   const {rev,config:c}=await config()
   fn(c)
   return p.op('config',{config:c,rev,source})
 }
 await p.op('staff',{email:'taco@example.invalid',role:'kitchen',truck:'taco'})
 for(const action of ['shift','history','undoConfig']){
   await assert.rejects(p.command(action),/denied/)
   await assert.rejects(p.command(action,{},'taco'),/denied/)
 }
 const first=await edit(c=>{c.menu[0].price=159;c.menu[0].category='Taco';c.copy={order:{en:'Choose lunch'}}},'voice')
 assert.equal((await p.op('history'))[0].origin,'voice')
 const second=await edit(c=>{c.trucks[0].location='Brygga'})
 const undone=await p.op('undoConfig',{target:first,rev:second})
 const after=(await config()).config
 assert.equal(after.trucks[0].location,'Brygga')
 assert.equal(after.menu[0].price,129)
 assert.equal(after.copy,undefined)
 await assert.rejects(p.op('undoConfig',{target:first,rev:undone}),/stale/)
 const last=await edit(c=>{c.trucks[0].location='Torget'})
 await assert.rejects(p.op('undoConfig',{target:second,rev:last}),/conflict/)
 await assert.rejects(edit(c=>{c.trucks[0].id='reassigned';c.menu.forEach(m=>{if(m.truck==='taco')m.truck='reassigned'})}),/identity/)
 await edit(c=>{c.trucks[0].hours={}})
 assert.ok(!(await p.command('catalog')).selling.includes('taco'))
 await edit(c=>{delete c.trucks[0].hours})
 assert.ok((await p.command('catalog')).selling.includes('taco'))
 const order={truck:'taco',token:crypto.randomUUID(),rev:(await config()).rev,
   items:[{id:'pollo',qty:2},{id:'birria',qty:1}],cents:40700,name:'Ada',channel:'terminal'}
 await p.op('counter',order)
 const stats=await p.op('shift')
 assert.equal(stats.active,1)
 assert.equal(stats.totals.length,3)
 for(const span of ['day','week','month']){
   assert.equal(stats.totals.find(v=>v.span===span).net,40700)
   assert.equal(stats.items.find(v=>v.span===span&&v.id==='pollo').units,2)
 }
 assert.deepEqual((await p.op('desk',{overview:true})).sales,[])
 await p.db.query("update coco.orders set paid=now()-interval '1 hour',refunded=1000 where state='paid'")
 const late=await p.op('shift')
 assert.equal(late.late,1)
 assert.ok(late.totals.every(v=>v.net===39700))
 await p.db.query("update coco.orders set paid=now()-interval '50 days'")
 assert.deepEqual((await p.op('shift')).totals,[])
})
