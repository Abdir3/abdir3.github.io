import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {providers} from './provider-fixture.mjs'

const draft=rev=>({token:randomUUID(),truck:'taco',rev,cents:28800,items:[
  {id:'pollo',qty:2,omit:[0],extras:[0],note:'Salsa ved siden av',unit:1}
]})
const env={BROWSE_DRAFT_MENU:'true',DEMO_ORDERS_ENABLED:'true',PAYMENTS_ENABLED:'false',SMS_ENABLED:'false'}
test('Demo orders require both explicit demo flags and a closed payment gate',async t=>{
 for(const flags of [{...env,PAYMENTS_ENABLED:'true'},{...env,DEMO_ORDERS_ENABLED:'false'},{...env,BROWSE_DRAFT_MENU:'false'}]){
  const f=await providers({env:flags})
  try{
   assert.equal((await f.command('catalog')).demoOrders,false)
   await assert.rejects(f.command('demoOrder',draft(f.version)),/closed/)
   await assert.rejects(f.op('queue',{demo:true}),/closed/)
  }finally{await f.close()}
 }
})
test('Isolated demo tickets are quoted on the server, retried once, truck-scoped, never charged or messaged',async t=>{
 const f=await providers({env})
 t.after(f.close)
 const {command,op,db}=f
 const {config:menu,rev:first}=await op('catalog')
 menu.menu[0].verified=false
 menu.trucks[0].location=''
 const rev=await op('config',{config:menu,rev:first})
 const catalog=await command('catalog')
 assert.equal(catalog.demoOrders,true)
 assert.equal(catalog.online,false)
 const data=draft(rev)
 await assert.rejects(command('demoOrder',{...data,cents:100}),/changed/)
 await assert.rejects(command('demoOrder',{...data,rev:first}),/changed/)
 await assert.rejects(command('demoOrder',{...data,truck:'crepe'}),/unavailable/)
 await assert.rejects(command('demoOrder',{...data,items:[{...data.items[0],extras:[0,0]}]}),/invalid/)
 await assert.rejects(command('demoOrder',{...data,items:[null]}),/invalid/)
 await assert.rejects(command('demoOrder',null),/invalid/)
 await assert.rejects(command('demoOrder',{...data,items:[{id:'pollo',qty:1,omit:{}}]}),/invalid/)
 await assert.rejects(command('demoOrder',{...data,items:[{id:'pollo',qty:100}]}),/invalid/)
 await assert.rejects(command('quote',data),/closed/)
 await assert.rejects(op('counter',{...data,channel:'terminal'}),/closed/)
 const [a,b]=await Promise.all([command('demoOrder',data),command('demoOrder',data)])
 assert.deepEqual(a,b)
 assert.equal(a.demo,true)
 assert.equal(a.pickup,42)
 assert.equal(a.num,-42)
 assert.equal(a.amount,288)
 assert.equal(a.items[0].price,144)
 assert.deepEqual(a.items[0].omit,['Løk'])
 assert.equal(a.items[0].extras[0].name,'Guacamole')
 assert.equal(a.items[0].note,'Salsa ved siden av')
 assert.ok(!('token' in a)&&!('vatCents' in a))
 const view={demo:true},tracking={...view,token:data.token}
 assert.deepEqual(await command('track',tracking),a)
 assert.deepEqual((await command('track',{...tracking,withQueue:true})).queue,[[42,0]])
 await assert.rejects(command('track',{token:data.token}),/missing/)
 await assert.rejects(command('track',{...view,token:randomUUID()}),/missing/)
 await assert.rejects(command('demoOrder',{...data,items:[{...data.items[0],note:'different'}]}),/changed/)
 const {config}=await op('catalog')
 config.menu[0].sold=true
 const next=await op('config',{config,rev})
 assert.deepEqual(await command('demoOrder',data),a)
 await assert.rejects(command('demoOrder',draft(next)),/unavailable/)
 assert.deepEqual(await command('board',view),[{truck:'taco',num:42,demo:true,status:0}])
 assert.deepEqual(await command('board'),[])
 await op('staff',{email:'taco@example.invalid',role:'kitchen',truck:'taco'})
 await op('staff',{email:'crepe@example.invalid',role:'kitchen',truck:'crepe'})
 await assert.rejects(command('queue',view),/denied/)
 assert.deepEqual(await command('queue',view,'crepe'),[])
 assert.deepEqual(await command('queue',view,'taco'),[a])
 assert.deepEqual(await op('queue'),[])
 const step=(from,status,staff='taco',num=-42)=>command('move',{...view,num,from,status},staff)
 await assert.rejects(step(0,1,null),/denied/)
 await assert.rejects(step(0,1,'crepe'),/stale/)
 await assert.rejects(step(0,1,'taco',42),/invalid/)
 await assert.rejects(step(0,2),/invalid/)
 assert.equal((await op('desk',{overview:true})).stats.demoQueue.active,1)
 assert.equal((await op('desk',{overview:true})).stats.active,0)
 await step(0,1)
 await assert.rejects(step(0,1),/stale/)
 await step(1,2)
 assert.equal((await command('track',tracking)).status,2)
 assert.equal((await command('board',view))[0].status,2)
 await step(2,1)
 await step(1,2)
 await step(2,3)
 assert.equal((await command('track',tracking)).status,3)
 assert.deepEqual(await op('queue',view),[])
 assert.deepEqual(await command('board',view),[])
 assert.equal((await op('desk',{overview:true})).stats.demoQueue.active,0)
 for(const table of ['orders','outbox'])assert.deepEqual(await db.query('select 1 from coco.'+table),[])
 assert.equal(f.intents.size,0)
 assert.deepEqual(f.messages,[])
 await db.query("update coco_demo.tickets set created=now()-interval '25 hours'")
 await assert.rejects(command('track',tracking),/missing/)
 await assert.rejects(command('demoOrder',data),/expired/)
})
