import test from 'node:test'
import assert from 'node:assert/strict'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'

test('A verified second root shares D tickets without redirecting old QR visits or trusting arbitrary origins',async t=>{
 const {f,rpc,build,contact}=await privateFixture({site:true})
 t.after(f.close)
 await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
 const origin='https://www.coco.invalid'
 const original='https://abdir3.github.io'
 const brand=await build({COCO_TEST_SITE_URL:origin+'/'})
 const call=(app,site,action='catalog',p={},session='',method='POST')=>app.respond(new Request('https://api.invalid/functions/v1/coco',{
   headers:{Origin:site,'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session}:{})},
   method,body:method==='POST'?JSON.stringify({action,p}):undefined
 }))
 const request=async(...args)=>{
   const res=await call(brand,...args)
   assert.equal(res.status,200)
   assert.equal(res.headers.get('access-control-allow-origin'),args[0])
   return res.json()
 }
 const old=await request(original),shop=await request(origin)
 assert.equal(old.salesSite,original+'/street-duo/')
 assert.equal(shop.salesSite,origin+'/')
 assert.equal(shop.siteTest,true)
 assert.equal(shop.pk,null)
 assert.ok(shop.online&&shop.cash&&!shop.googlePay)
 assert.deepEqual(shop.paymentMethods,['stripe','cash'])
 assert.equal((await call(brand,origin,'catalog',{},'','OPTIONS')).headers.get('access-control-allow-origin'),origin)
 assert.equal((await call(brand,origin,'queue')).status,403)
 for(const invalid of [origin+'.other.invalid','https://other.invalid','http://www.coco.invalid','null']){
   const result=await call(brand,invalid)
   assert.equal(result.status,403)
   assert.notEqual(result.headers.get('access-control-allow-origin'),invalid)
 }
 for(const value of [undefined,'http://www.coco.invalid','https://preview.pages.dev',origin+'/admin',origin+'?test=yes',original+'/']){
   const app=await build({COCO_TEST_SITE_URL:value})
   assert.equal((await call(app,origin)).status,403)
   assert.equal((await call(app,original)).status,200)
 }
 for(const [site,receiptHome] of [[origin,shop.salesSite],[original,old.salesSite]]){
   const token=crypto.randomUUID()
   const p={token,rev:shop.rev,truck:'taco',items:[{id:'pollo',qty:1}],cents:12900,siteTest:true,
     payment:'cash',name:'Guest',phone:contact,consent:true,receiptHome:'https://other.invalid/',salesSite:'https://other.invalid/'}
   const slip=await request(site,'checkout',p)
   assert.equal(slip.state,'cash')
   const waiting=(await request(original,'queue',{withCash:true},'boss')).cashWaiting
   assert.equal(waiting.length,1)
   const paid=await request(original,'confirmCash',{id:waiting[0].id,truck:p.truck,cents:p.cents,pickup:slip.pickup},'boss')
   assert.equal(paid.pickup,slip.pickup)
   assert.ok(paid.siteTest)
   assert.equal((await request(origin,'track',{token})).pickup,slip.pickup)
   await brand.work()
   assert.ok(f.messages.at(-1).Body.endsWith(receiptHome+'#receipt-'+token))
   assert.ok(f.messages.at(-1).Body.length<=160)
 }
 assert.equal(f.messages.length,2)
 assert.equal((await rpc('desk')).sales.length,0)
 assert.equal(f.intents.size,0)
})
