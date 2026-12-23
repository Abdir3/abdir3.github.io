import test from 'node:test'
import assert from 'node:assert/strict'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'
import {confirmationText} from '../supabase/functions/coco/sms.mjs'

const home='https://cocofood.no/'
const old='https://abdir3.github.io/street-duo/'
const newId=()=>crypto.randomUUID()
const link=(token,base=home)=>base+'#receipt-'+token
const expected=(n,ahead,token)=>[
  'Bestillingen er bekreftet!','Ordrenummer: D'+String(n).padStart(3,'0'),
  ahead+' foran deg.','Du får en ny SMS når maten er klar.',link(token)
].join('\n')

test('Confirmation identifies the order and queue, keeps the full receipt link even for long numbers',()=>{
 const longest='https://'+'a'.repeat(53)+'.no/'
 for(const base of [home,old,longest])for(const ahead of [0,1,2,99,100,654,39999])for(const en of [false,true]){
   const ref=ahead>999?'D40000':'D001',url=link(newId(),base)
   const message=confirmationText(ref,ahead,en,url)
   assert.ok(message.length<=160)
   assert.match(message,/^[A-Za-z0-9åÅøØæÆ !':.\/#\n-]+$/)
   const parts=message.split('\n')
   if(base===home)assert.equal(parts[0],en?'Order confirmed!':'Bestillingen er bekreftet!')
   assert.match(parts[0],en?/^Order confirmed!?$/:/^(?:Bestilling(en er)?|Ordre) bekreftet!$/)
   assert.ok(parts[1].endsWith(ref))
   assert.ok(parts[2].startsWith(ahead+' '))
   assert.match(parts[3],en?/ready\.?$/:/SMS når (maten er )?klar\.?$/)
   assert.equal(parts[4],url)
 }
})

// Local provider transports and a disposable database. Resolve only work
// explicitly scheduled by the HTTP entry points, as on the hosted service.
test('Card webhook, cash and simulated Vipps use one FIFO position per truck at dispatch',async t=>{
 const tasks=[]
 const s=await privateFixture({site:true,siteUrl:home,defer:task=>tasks.push(task)})
 t.after(s.f.close)
 const {f,contact,build}=s
 const settle=async()=>{while(tasks.length)await Promise.all(tasks.splice(0))}
 await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
 const shop=await build({COCO_TEST_VIPPS_SIMULATION:'on'})
 const call=async(action,p={},staff=false)=>{
   const res=await shop.respond(new Request('https://test.invalid/functions/v1/coco',{method:'POST',headers:{
     Origin:new URL(home).origin,'Content-Type':'application/json',...(staff?{Authorization:'Bearer boss'}:{})
   },body:JSON.stringify({action,p})}))
   const data=await res.json()
   assert.equal(res.status,200,action+' '+data.message)
   await settle()
   return data
 }
 const {rev}=await call('catalog')
 const order=(payment,crepe=false)=>({payment,token:newId(),rev,truck:crepe?'crepe':'taco',
   items:[{id:crepe?'berry':'pollo',qty:1}],cents:crepe?9900:12900,lang:'nb',siteTest:true,
   phone:contact,name:'Private guest',consent:true})
 const track=p=>call('track',{token:p.token,withQueue:true,queuePage:-1})
 const check=async(p,ahead)=>{
   const receipt=await track(p)
   const waiting=receipt.queue.filter(([,stage])=>stage<2)
   assert.equal(receipt.queueWindow?.index??waiting.findIndex(([id])=>id===receipt.pickup),ahead)
   const msgs=f.messages.filter(m=>m.Body.endsWith(link(p.token)))
   assert.equal(msgs.length,1)
   assert.equal(msgs[0].Body,expected(receipt.pickup,ahead,p.token))
   return receipt
 }
 const move=(o,from,status)=>call('move',{num:o.num,from,status},true)
 const first=order('vipps-sim')
 await call('checkout',first)
 const one=await check(first,0)
 await move(one,0,1)
 const cash=order('cash')
 await call('checkout',cash)
 assert.equal(f.messages.length,1)
 const other=order('vipps-sim',true)
 await call('checkout',other)
 await check(other,0)
 const card=order('stripe')
 await call('checkout',card)
 await call('confirmTest',{token:card.token,siteTest:true})
 assert.equal(f.messages.length,2)
 assert.equal((await s.signed('succeeded')).status,200)
 await settle()
 const three=await check(card,1)
 await move(one,1,2)
 const [waiting]=(await call('queue',{withCash:true},true)).cashWaiting
 const pay={truck:cash.truck,id:waiting.id,cents:cash.cents,pickup:waiting.pickup}
 await call('confirmCash',pay,true)
 await call('confirmCash',pay,true)
 const two=await check(cash,1)
 // The grey cash number is smaller, but the card was confirmed first.
 assert.ok(two.pickup<three.pickup)
 await move(three,0,1)
 await move(three,1,2)
 await move(three,2,1)
 await move(three,1,2)
 assert.equal(f.messages.filter(m=>m.Body.includes('D003')&&m.Body.includes('Status: Klar')).length,1)
 await move(three,2,3)
 const fourth=order('vipps-sim')
 await call('checkout',fourth)
 await check(fourth,1)
 const rows=await f.db.query('select num,kind,count(*) n from coco_site_test.outbox group by num,kind having count(*)<>1')
 assert.deepEqual(rows,[])
 assert.equal(f.messages.length,7)
})

test('A delayed SMS uses the entire active queue at send time, including yesterday’s unfinished tickets',async t=>{
 const {f,build,rpc,contact}=await privateFixture({site:true})
 t.after(f.close)
 await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
 const app=await build({COCO_TEST_VIPPS_SIMULATION:'on'})
 const {rev}=await rpc('catalog',{},null,app)
 await f.db.query(`insert into coco_site_test.orders
   (token,truck,channel,amount,state,num,paid,updated,snapshot,guest,locale,pickup_day,pickup_num,stage)
   select gen_random_uuid(),'taco','stripe',12900,'paid',nextval('coco_site_test.pickup'),
     now()-interval '1 day'+i*interval '1 millisecond',now(),'{"truckName":"COCO Taco","items":[]}'::jsonb,'','nb',
     (now() at time zone 'Europe/Oslo')::date-1,1000+i,i%2 from generate_series(1,654) i`)
 const token=newId(),watch=()=>rpc('track',{token,withQueue:true,queuePage:-1},null,app)
 await rpc('checkout',{token,rev,truck:'taco',items:[{id:'pollo',qty:1}],cents:12900,
   lang:'nb',payment:'vipps-sim',siteTest:true,phone:contact,name:'Customer',consent:true},null,app)
 assert.equal((await watch()).queueWindow.index,654)
 assert.equal(f.messages.length,0)
 await f.db.query('update coco_site_test.orders set stage=2,ready=now() where pickup_num=1001')
 await app.work()
 const tracked=await watch()
 assert.equal(tracked.queueWindow.index,653)
 assert.ok(tracked.queue.length<=48)
 assert.equal(f.messages.length,1)
 const body=f.messages[0].Body
 assert.equal(body,confirmationText('D001',653,false,link(token,old)))
 assert.match(body,/\n653 foran/)
 await f.db.query('update coco_site_test.orders set stage=2,ready=now() where pickup_num=1002')
 await app.work()
 assert.equal((await watch()).queueWindow.index,652)
 assert.equal(f.messages.length,1)
})
