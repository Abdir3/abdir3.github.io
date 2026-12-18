import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {migrateLocal} from '../server/migrate.mjs'
import {service} from '../supabase/functions/coco/service.mjs'
import {handler} from '../supabase/functions/coco/http.mjs'

// In-memory PostgreSQL only. No provider credentials, payments, SMS or remote requests.
const owner='owner@example.invalid',manager='manager@example.invalid'
const taco='taco@example.invalid',crepe='crepe@example.invalid',guest='guest@example.invalid'
const env={OWNER_EMAIL:owner,GOOGLE_ENABLED:'true',SUPABASE_URL:'https://project.invalid',SUPABASE_ANON_KEY:'dummy'}
const denied=promise=>assert.rejects(promise,{message:'denied',status:403})
const wrap=c=>async(sql,params)=>(await c.query(sql,params)).rows

test('COCO staff permissions',async t=>{
  const pg=new PGlite()
  t.after(()=>pg.close())
  await pg.exec('create role anon; create role authenticated')
  await migrateLocal(pg)
  const db={query:wrap(pg),tx:fn=>pg.transaction(tx=>fn(wrap(tx)))}
  const app=service({db,env,identity:async email=>email})
  await app.init()
  const as=email=>(action,p)=>app.command(action,p,email)
  const admin=as(owner),lead=as(manager),cook=as(taco),baker=as(crepe)
  const {config,rev}=await admin('catalog')
  for(const truck of config.trucks)if(['taco','crepe'].includes(truck.id))truck.location=truck.id
  for(const item of config.menu.filter(d=>['pollo','berry'].includes(d.id))){
    Object.assign(item,{verified:true,allergens:'fixture'})
    for(const extra of item.extras)extra.allergens='fixture'
  }
  config.stops=[{truck:'taco'},{truck:'crepe'}]
  const version=await admin('config',{config,rev})
  const order=(truck,id,cents,name)=>({truck,rev:version,token:crypto.randomUUID(),channel:'terminal',name,
    items:[{id,qty:1,note:'Private note for '+name}],cents})
  const lunch=order('taco','pollo',12900,'Nora'),dessert=order('crepe','berry',9900,'Ola')

  await t.test('only the owner grants an explicit role and an active kitchen assignment',async()=>{
    await denied(as(guest)('queue',{role:'owner'}))
    for(const params of [{},{role:'kitchen'},{role:'kitchen',truck:'truck5'},{role:'manager',truck:'taco'}]){
      await assert.rejects(admin('staff',{email:guest,...params}),{message:'invalid'})
    }
    await admin('staff',{email:manager,role:'manager'})
    await admin('staff',{email:taco,role:'kitchen',truck:'taco'})
    await admin('staff',{email:crepe,role:'kitchen',truck:'crepe'})
    await assert.rejects(admin('staff',{email:taco,role:'manager'}),{message:'existing'})
    assert.equal((await admin('desk')).staff.length,3)
    assert.equal((await lead('catalog')).role,'manager')
    for(const user of [lead,cook]){
      await denied(user('staff',{email:guest,role:'manager'}))
      await denied(user('staff',{email:crepe,remove:true}))
      await denied(user('refund',{}))
    }
    for(const action of ['desk','save','config'])await denied(cook(action,{rev:version,config}))
  })

  await t.test('kitchen scope controls catalog, presence, counter sales, private queues and ticket updates',async()=>{
    const menu=await cook('catalog')
    assert.deepEqual(await cook('membership'),{role:'kitchen',truck:'taco'})
    assert.equal(menu.role,'kitchen')
    assert.equal(menu.truck,'taco')
    assert.deepEqual(menu.config.trucks.map(v=>v.id),['taco'])
    assert.ok(menu.config.menu.length && menu.config.menu.every(m=>m.truck==='taco'))
    assert.deepEqual(menu.config.stops,[{truck:'taco'}])
    await denied(cook('queue',{station:'crepe'}))
    await cook('queue',{station:'both'})
    assert.deepEqual(await db.query('select truck from coco.presence'),[{truck:'taco'}])
    assert.deepEqual((await lead('catalog')).stations,['taco'])
    assert.deepEqual((await admin('catalog')).stations,['taco'])
    assert.equal((await app.command('catalog')).stations,undefined)
    assert.equal((await baker('catalog')).stations,undefined)
    await denied(cook('counter',dessert))
    const a=await cook('counter',lunch),b=await baker('counter',dessert)
    await denied(cook('counter',dessert))
    assert.deepEqual(await cook('queue',{station:'both'}),[a])
    assert.deepEqual(await baker('queue'),[b])
    assert.deepEqual(await lead('queue'),[a,b])
    const search={station:'both',findPickup:1}
    const result=o=>({num:o.num,truck:o.truck,stage:0,page:0})
    await denied(app.command('queue',search))
    await denied(cook('queue',{...search,station:'crepe'}))
    assert.deepEqual(await cook('queue',search),{matches:[result(a)]})
    assert.deepEqual(await baker('queue',{findPickup:1}),{matches:[result(b)]})
    assert.deepEqual(await lead('queue',search),{matches:[result(b),result(a)]})
    assert.deepEqual(await lead('queue',{...search,findPickup:99999}),{matches:[]})
    for(const findPickup of [null,0,-1,1.5,'1',2147483648])await assert.rejects(lead('queue',{findPickup}),{message:'invalid'})
    const desk=await lead('desk')
    assert.equal(desk.sales.length,2)
    assert.deepEqual(desk.staff,[])
    await assert.rejects(cook('move',{num:b.num,truck:'taco',from:0,status:1}),{message:'stale'})
    await cook('move',{num:a.num,from:0,status:1})
    assert.deepEqual(await app.command('board'),[
      {num:1,truck:'taco',status:1},{num:1,truck:'crepe',status:0}
    ])
    await assert.rejects(app.command('track',{num:b.num}),{message:'invalid'})
    assert.equal((await app.command('track',{token:dessert.token})).name,'Ola')
  })

  await t.test('availability only changes pause, ETA and sellability of assigned items',async()=>{
    const change={rev:version,truck:'taco',paused:true,eta:22,sold:['pollo']}
    await denied(cook('availability',{...change,truck:'crepe',sold:['berry']}))
    await denied(cook('availability',{...change,sold:['berry']}))
    const expected=(await admin('catalog')).config
    expected.pause.push('taco')
    expected.trucks.find(v=>v.id==='taco').eta=22
    for(const dish of expected.menu.filter(m=>m.truck==='taco'))dish.sold=dish.id==='pollo'
    await cook('availability',{...change,menu:[],price:1,trucks:[],config:{pause:['crepe']}})
    assert.deepEqual((await admin('catalog')).config,expected)
    await assert.rejects(cook('availability',change),{message:'refresh'})
  })

  await t.test('HTTP requires a matching verified Google identity and rechecks membership after revocation',async ctx=>{
    const profile=(email,verified=true)=>({email,email_confirmed_at:'2026-01-01T00:00:00Z',
      identities:[{provider:'google',identity_data:{email,email_verified:verified}}],
      user_metadata:{email:owner,role:'owner',truck:'crepe'}})
    const users={unverified:profile(owner,false),mismatch:{...profile(guest),email:owner},
      unconfirmed:{...profile(owner),email_confirmed_at:null},outsider:profile(guest),assigned:profile(taco)}
    ctx.mock.method(globalThis,'fetch',async(url,options)=>{
      assert.equal(url,env.SUPABASE_URL+'/auth/v1/user')
      const headers=new Headers(options.headers)
      assert.equal(headers.get('apikey'),env.SUPABASE_ANON_KEY)
      const user=users[headers.get('authorization').replace(/^Bearer /,'')]
      return user?Response.json(user):new Response(null,{status:401})
    })
    const api=await handler({db,env})
    const request=token=>api.respond(new Request(env.SUPABASE_URL+'/functions/v1/coco',{method:'POST',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'queue'})}))
    for(const token of ['expired','unverified','mismatch','unconfirmed'])assert.equal((await request(token)).status,401)
    assert.equal((await request('outsider')).status,403)
    const first=await request('assigned')
    assert.equal(first.status,200)
    assert.deepEqual((await first.json()).map(o=>o.truck),['taco'])
    await admin('staff',{email:taco,remove:true})
    assert.equal((await request('assigned')).status,403)
    await denied(cook('membership'))
    await denied(cook('move',{num:1,from:1,status:2}))
    await admin('staff',{email:taco,role:'kitchen',truck:'crepe'})
    const {rev}=await admin('catalog')
    const next=await cook('catalog',{role:'kitchen',truck:'taco',rev})
    assert.deepEqual(next.config.trucks.map(v=>v.id),['crepe'])
    assert.deepEqual((await (await request('assigned')).json()).map(o=>o.truck),['crepe'])
  })

  await t.test('browser roles cannot access the private schema and RLS denies rows even with grants',async()=>{
    assert.equal((await db.query('select * from coco.orders')).length,2)
    for(const role of ['anon','authenticated']){
      const [priv]=await db.query("select has_schema_privilege($1,'coco','usage') as allowed",[role])
      assert.equal(priv.allowed,false)
      // Temporarily grant SQL privileges in this in-memory transaction to test RLS independently.
      await db.tx(async q=>{
        await q('grant usage on schema coco to '+role)
        await q('grant select, update on coco.orders, coco.staff to '+role)
        await q('set local role '+role)
        assert.deepEqual(await q('select * from coco.orders'),[])
        assert.deepEqual(await q('select * from coco.staff'),[])
        assert.deepEqual(await q('update coco.orders set stage=3 returning num'),[])
        await q('reset role')
        await q('revoke all on coco.orders, coco.staff from '+role)
        await q('revoke all on schema coco from '+role)
      })
    }
    assert.equal((await app.command('board')).length,2)
  })
})
