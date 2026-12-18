import {test} from 'node:test'
import assert from 'node:assert/strict'
import {googleFixture,domainName,tokenId} from './google-pay-fixture.mjs'

async function fixture(t,state){
 const s=await googleFixture(state)
 t.after(s.f.close)
 return s
}
test('Only a verified owner can register the fixed sandbox domain. Guest reads and repeated registrations have no side effects',async t=>{
 const {f,draft,control,api,rpc,build}=await fixture(t,'missing')
 const setup={domain:domainName,siteTest:true},command='registerGooglePayTest'
 const guest=await rpc('catalog')
 assert.equal(guest.googlePay,false)
 assert.equal(guest.googlePayDomain,undefined)
 assert.equal((await rpc('catalog',{},'boss')).googlePayDomain,'missing')
 assert.deepEqual(await rpc('checkout',draft),{state:'pending',testCard:true})
 for(const [p,user] of [[setup,null],[setup,'staff'],[{...setup,domain:'wrong.invalid'},'boss'],[{...setup,siteTest:false},'boss']]){
   assert.equal((await api(command,p,user)).status,403)
 }
 assert.equal(control.creates,0)
 const run=()=>rpc(command,setup,'boss')
 assert.deepEqual(await Promise.all([run(),run(),run()]),Array(3).fill({status:'active'}))
 assert.deepEqual(await run(),{status:'active'})
 assert.equal(control.creates,1)
 assert.equal((await rpc('catalog')).googlePay,true)
 assert.ok((await rpc('resume',draft)).googlePay)
 const off=await build({COCO_TEST_GOOGLE_PAY:'off'})
 assert.equal((await api(command,setup,'boss',off)).status,403)
 assert.deepEqual(await rpc('resume',draft,null,off),{state:'pending',testCard:true})
 for(const patch of [{enabled:false},{google_pay:{status:'inactive'}},{domain_name:'wrong.invalid'},{livemode:true}]){
   const old=control.domain
   control.domain={...old,...patch}
   const other=await build()
   assert.equal((await rpc('catalog',{},null,other)).googlePay,false)
   assert.notEqual((await rpc(command,setup,'boss',other)).status,'active')
   control.domain=old
 }
 control.failure='list'
 const outage=await build()
 assert.deepEqual(await rpc('resume',draft,null,outage),{state:'pending',testCard:true})
 assert.equal(control.creates,1)
 assert.equal(f.intents.size,1)
 assert.equal(f.messages.length,0)
})
test('An active domain cannot override an unavailable wallet or a non-default, foreign or live configuration',async t=>{
 const {f,draft,control,api,rpc,build,pay}=await fixture(t)
 const [enabled]=control.methods
 const off={...enabled,google_pay:{available:false}}
 control.methods=[off,{...enabled,is_default:false},{...enabled,application:'other'}]
 // The fixture's draft already read the initial catalog. Use a new instance
 // to exercise the merchant check without relying on its earlier cached value.
 const instance=await build()
 assert.equal((await rpc('catalog',{},'boss',instance)).googlePayDomain,'method_off')
 assert.equal((await rpc('catalog',{},null,instance)).googlePay,false)
 assert.equal((await rpc('quote',{...draft,walletPreview:true},null,instance)).googlePay,undefined)
 assert.deepEqual(await rpc('checkout',draft,null,instance),{state:'pending',testCard:true})
 assert.equal((await api('googlePayTest',pay,null,instance)).status,403)
 assert.equal(control.tokens.length,0)
 for(const patch of [{is_default:false},{active:false},{livemode:true},{parent:'other'},{google_pay:null}]){
   control.methods=[{...enabled,...patch}]
   const other=await build()
   assert.equal((await rpc('catalog',{},'boss',other)).googlePayDomain,'unavailable')
 }
 control.failure='configuration'
 assert.deepEqual(await rpc('resume',draft,null,await build()),{state:'pending',testCard:true})
 assert.equal(control.creates,0)
 assert.equal(f.messages.length,0)
})
test('Google Pay uses the same Stripe intent, reserves once, and waits for the signed sandbox event before releasing a D ticket',async t=>{
 const {f,control,api,rpc,draft,pay,shop,signed}=await fixture(t)
 const preview=await rpc('quote',{...draft,walletPreview:true})
 assert.equal(f.intents.size,0)
 assert.equal(preview.secret,undefined)
 const ready=await rpc('checkout',draft)
 assert.deepEqual(preview.googlePay,ready.googlePay)
 assert.equal(ready.testCard,true)
 assert.equal(ready.googlePay.amount,28800)
 assert.equal(ready.googlePay.currency,'nok')
 assert.match(ready.googlePay.pk,/^pk_test_/)
 assert.deepEqual(ready,await rpc('resume',draft))
 assert.equal(ready.secret,undefined)
 assert.equal((await rpc('catalog')).pk,null)
 assert.equal(control.reads,1)
 assert.equal((await rpc('googlePayTest',pay)).state,'reserved')
 assert.equal((await rpc('googlePayTest',pay)).state,'reserved')
 assert.equal((await rpc('confirmTest',draft)).state,'reserved')
 assert.equal(f.intents.size,1)
 assert.equal(f.latest().amount_received,28800)
 assert.equal(control.confirmations.length,1)
 assert.equal(control.tokens.length,1)
 const queue=()=>rpc('queue',{},'boss')
 assert.deepEqual(await queue(),[])
 for(const bad of [{valid:false},{live:true}])assert.notEqual((await signed('succeeded',bad)).status,200)
 assert.equal((await rpc('track',pay)).state,'reserved')
 for(let i=0;i<2;i++)assert.equal((await signed('succeeded',{eventId:'one-wallet-event'})).status,200)
 const tickets=await queue()
 assert.equal(tickets.length,1)
 const ticket=tickets[0]
 assert.ok(ticket.siteTest&&ticket.pickup===1&&ticket.truck==='taco')
 assert.equal(ticket.items[0].qty,2)
 assert.equal((await rpc('googlePayTest',pay)).state,'paid')
 for(let from=0;from<3;from++)await rpc('move',{num:ticket.num,from,status:from+1},'boss')
 assert.equal((await rpc('track',pay)).status,3)
 await shop.work()
 assert.deepEqual(await queue(),[])
 assert.deepEqual(await rpc('board'),[])
 assert.equal(f.messages.length,0)
 assert.deepEqual(await f.db.query('select 1 from coco.orders'),[])
 assert.deepEqual(await f.db.query('select 1 from coco_sandbox.orders'),[])
 assert.equal((await api('googlePayTest',{...pay,siteTest:false})).status,403)
})
test('Reject a changed amount, foreign currency, wrong or previously consumed wallet approvals and unverified merchants',async t=>{
 const {f,control,rpc,api,draft,pay,build}=await fixture(t)
 await rpc('checkout',draft)
 const call=(change={},server)=>api('googlePayTest',{...pay,...change},null,server)
 for(const bad of [{cents:1},{currency:'eur'},{siteTest:false},{confirmation:'pm_card_visa'},{confirmation:42}]){
   assert.ok((await call(bad)).status>=400)
 }
 assert.equal(control.tokens.length,0)
 for(const bad of [{livemode:true},{id:tokenId()},{created:0},{expires_at:0},{setup_intent:'used'},
   {payment_intent:'used'},{return_url:'https://wrong.invalid'},{setup_future_usage:'off_session'},
   {payment_method_preview:{type:'card',card:{wallet:{type:'apple_pay'}}}},
   {payment_method_preview:{type:'card'}},{payment_method_preview:{type:'link'}}]){
   control.change=bad
   assert.equal((await call({},await build())).status,409)
 }
 const merchant=await build({COCO_TEST_STRIPE_ACCOUNT:'acct_other'})
 assert.equal((await call({},merchant)).status,503)
 assert.equal(control.confirmations.length,0)
 assert.equal(f.latest().status,'requires_payment_method')
 assert.equal(f.messages.length,0)
})
test('A declined Google Pay approval keeps the Visa fallback. An unavailable dish cancels the authorization',async t=>{
 const {f,control,rpc,draft,pay}=await fixture(t)
 await rpc('checkout',draft)
 control.failure='declined'
 assert.ok((await rpc('googlePayTest',pay)).testCard)
 assert.equal((await rpc('confirmTest',draft)).state,'reserved')
 assert.equal(f.intents.size,1)
 const token=crypto.randomUUID()
 await rpc('checkout',{...draft,token})
 control.failure=null
 await f.db.query("update coco.store set config=jsonb_set(config,'{pause}',to_jsonb(array['taco']))")
 assert.equal((await rpc('googlePayTest',{...pay,token,confirmation:tokenId()})).state,'rejected')
 assert.equal(f.latest().status,'canceled')
 assert.deepEqual(await rpc('queue',{},'boss'),[])
 assert.equal(f.messages.length,0)
})
