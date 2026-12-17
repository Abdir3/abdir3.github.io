import test from 'node:test'
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'
import {shopAddress} from '../supabase/functions/coco/site.mjs'

// No Stripe network access. Even a failing account lookup should leave the
// existing receipt, staff, and kitchen service online.
test('Stripe outage closes sales and preserves existing orders until revalidation',async t=>{
 let now=Date.now(),calls=0,state='up'
 const p=await providers({clock:()=>now,account:async()=>{
   calls++
   if(state==='down')throw Error('Offline fixture')
   return {id:state==='wrong'?'unrelated':'merchant_fixture'}
 }})
 t.after(p.close)
 const data={truck:'taco',rev:p.version,token:crypto.randomUUID(),cents:12900,
   items:[{id:'pollo',qty:1}],name:'Nora',phone:'90000000',consent:true}
 await p.command('checkout',data)
 p.latest().status='requires_capture'
 await p.event('amount_capturable_updated')
 await p.event('succeeded')
 const ticket=await p.command('track',{token:data.token})
 assert.equal(ticket.pickup,1)
 assert.equal(calls,1)
 state='down';now+=610000
 const degraded=await Promise.all([p.command('catalog'),p.command('catalog')])
 assert.equal(calls,2)
 for(const x of degraded){
   assert.equal(x.online,false)
   assert.equal(x.pk,null)
   assert.equal(x.demo,false)
   assert.ok(x.config.menu.length)
 }
 assert.equal((await p.op('queue',{station:'taco'}))[0].pickup,1)
 assert.equal((await p.command('track',{token:data.token})).pickup,1)
 assert.equal((await p.event('succeeded')).status,503)
 assert.equal((await p.call('checkout',{...data,token:crypto.randomUUID()})).status,409)
 assert.equal(p.intents.size,1)
 state='wrong';now+=31000
 assert.equal((await p.command('catalog')).online,false)
 state='up';now+=31000
 assert.equal((await p.command('catalog')).online,true)
 assert.equal((await p.event('succeeded')).status,200)
 assert.equal((await p.op('queue',{station:'taco'})).length,1)
})
test('A misplaced private field cannot be served as the publishable key',async t=>{
 let calls=0
 const p=await providers({env:{STRIPE_PUBLISHABLE_KEY:'not-a-publishable-key'},account:async()=>{calls++}})
 t.after(p.close)
 const c=await p.command('catalog')
 assert.ok(!c.pk&&!c.online)
 assert.equal(calls,0)
 assert.equal((await p.op('desk',{overview:true})).staffScopes,true)
 assert.equal((await p.call('desk')).status,403)
})
test('Storefront URLs are operator-supplied HTTPS addresses matching the configured origin',()=>{
 const origin='https://shop.example.invalid'
 const read=(value,host=origin)=>shopAddress({PUBLIC_SITE_URL:value,SITE_ORIGIN:host})
 assert.equal(read(origin),origin+'/')
 assert.equal(read(origin+'/food/market-1'),origin+'/food/market-1/')
 for(const bad of [undefined,origin+'/../',origin+'/x?key=bad',origin+'/cart#home',origin+'//',origin+'/duplicate//slash','https://shop.example.invalid:443/','https://shop.invalid/','https://id@shop.example.invalid/'])assert.equal(read(bad),null)
 for(const host of ['http://shop.invalid','https://localhost','https://127.0.0.1','https://abdir3.github.io','https://test.github.io'])assert.equal(read(host+'/',host),null)
})
test('A public Pages demo cannot take live sales, even with a fully configured merchant',async t=>{
 const env={SITE_ORIGIN:'https://abdir3.github.io',STRIPE_SECRET_KEY:'sk_'+'live_'+'fixture',STRIPE_PUBLISHABLE_KEY:'pk_'+'live_'+'fixture'}
 const p=await providers({testTransport:false,env,account:async()=>({id:'merchant_fixture',charges_enabled:true,payouts_enabled:true,details_submitted:true})})
 t.after(p.close)
 const c=await p.command('catalog')
 assert.ok(!c.online&&!c.pk&&!c.sms&&!c.salesSite)
 assert.equal((await p.call('quote',{rev:p.version,truck:'taco'})).status,409)
 assert.equal(p.intents.size,0)
})
test('A configured sales host still rejects test credentials outside the local simulator',async t=>{
 const p=await providers({testTransport:false})
 t.after(p.close)
 const c=await p.command('catalog')
 assert.equal(c.salesSite,'https://coco.invalid/street-duo/')
 assert.ok(!c.online&&!c.pk)
})
test('The public demo rejects sandbox checkout',async t=>{
 const p=await providers({env:{SITE_ORIGIN:'https://abdir3.github.io'}})
 t.after(p.close)
 const c=await p.command('catalog')
 assert.ok(!c.online&&!c.pk)
 assert.deepEqual(c.selling,[])
})
test('Unfinished live onboarding cannot open checkout',async t=>{
 const env={STRIPE_SECRET_KEY:'sk_'+'live_'+'fixture',STRIPE_PUBLISHABLE_KEY:'pk_'+'live_'+'fixture',BROWSE_DRAFT_MENU:'true'}
 const p=await providers({env,account:async()=>({id:'merchant_fixture',charges_enabled:true,payouts_enabled:false,details_submitted:true})})
 t.after(p.close)
 const c=await p.command('catalog')
 assert.ok(!c.online&&!c.demo&&!c.pk)
 assert.deepEqual(c.selling,[])
})
