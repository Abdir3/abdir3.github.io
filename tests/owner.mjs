import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PGlite} from '@electric-sql/pglite'
import {googleLocal} from '../server/google-local.mjs'
import {migrateLocal} from '../server/migrate.mjs'
import {handler} from '../supabase/functions/coco/http.mjs'

// Explicit local check with the privately configured identity. No account
// is signed in or changed. All Auth responses and database rows are local.
test('Private Google profile grants Owner only to the matching verified identity',async t=>{
  const origin='http://localhost:3000'
  const {site,env}=await googleLocal(origin)
  assert.deepEqual(Object.keys(site).sort(),['api','publishable','supabase'])
  assert.equal(site.api,'/api')
  assert.ok(!JSON.stringify(site).toLowerCase().includes(env.OWNER_EMAIL.toLowerCase()))
  assert.equal(env.PAYMENTS_ENABLED,'false')
  assert.equal(env.SMS_ENABLED,'false')
  const pg=new PGlite()
  t.after(()=>pg.close())
  await migrateLocal(pg)
  const wrap=c=>async(sql,params)=>(await c.query(sql,params)).rows
  const db={query:wrap(pg),tx:fn=>pg.transaction(tx=>fn(wrap(tx)))}
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url!==site.supabase+'/auth/v1/user'||init.headers.apikey!==site.publishable)throw Error('Unexpected auth request')
    const bearer=init.headers.Authorization
    if(!['Bearer owner','Bearer guest','Bearer unverified'].includes(bearer))return new Response(null,{status:401})
    const email=bearer==='Bearer guest'?'visitor@example.invalid':env.OWNER_EMAIL.toUpperCase()
    return Response.json({email,email_confirmed_at:'2026-12-16T12:00:00Z',
      identities:[{provider:'google',identity_data:{email,email_verified:bearer!=='Bearer unverified'}}],
      user_metadata:{role:'owner',email:env.OWNER_EMAIL}})
  })
  const app=await handler({env,db})
  const ask=(action,token,p={})=>app.respond(new Request(origin+'/api',{
    method:'POST',headers:{'Content-Type':'application/json',origin,...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify({action,p})
  }))
  const catalog=await (await ask('catalog')).json()
  assert.ok(catalog.google&&!catalog.online&&!catalog.sms&&!catalog.role)
  assert.ok(!JSON.stringify(catalog).toLowerCase().includes(env.OWNER_EMAIL.toLowerCase()))
  assert.equal((await ask('desk')).status,403)
  assert.equal((await ask('desk','unverified')).status,401)
  assert.equal((await ask('desk','guest')).status,403)
  assert.equal((await ask('desk','operator')).status,401)
  const user=await (await ask('catalog','owner')).json()
  assert.equal(user.role,'owner')
  assert.ok(user.config.trucks.length>=4)
  const manager=await (await ask('desk','owner')).json()
  assert.equal(manager.staffScopes,true)
  assert.deepEqual(manager.staff,[])
  const cook={email:'cook@example.invalid',role:'kitchen',truck:'taco'}
  assert.equal((await ask('staff','owner',cook)).status,200)
  assert.equal((await ask('staff','owner',{email:cook.email,remove:true})).status,200)
  assert.deepEqual((await (await ask('desk','owner')).json()).staff,[])
})
