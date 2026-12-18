import test from 'node:test'
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'

test('Staff tabs get only the records they display. Finance totals, pages and exports include sales, fees, refunds and manual entries exactly once.',async t=>{
 const {db,op,call,close}=await providers()
 t.after(close)
 const customer='Fixture customer'
 const privateMarker='internal-booking-fixture'
 await db.query(`insert into coco.orders(token,num,pickup_num,pickup_day,truck,channel,amount,refunded,stripe_fee,paid,ready,state,stage,snapshot,guest,locale)
   select gen_random_uuid(),n,n,current_date,case when n%2=1 then 'taco' else 'crepe' end,
   'stripe',10000,case when n=1 then 4000 else 0 end,200,now(),null,'paid',1,'{"items":[]}'::jsonb,$1,'nb'
   from generate_series(1,140) n`,[customer])
 const save=(kind,data)=>op('save',{id:crypto.randomUUID(),kind,data})
 await save('booking',{status:'new',event:'Night market',email:privateMarker+'@example.invalid',notes:privateMarker})
 await db.query(`insert into coco.records(id,kind,data) values(gen_random_uuid(),'market',
   '{"title":"Winter festival","location":"Oslo","notes":"staff-only-market-notes","date":"2030-01-06","status":"confirmed"}')`)
 const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'})
 const entry={date,truck:'taco',currency:'NOK',kind:'out',label:'Power',amount:'12.35'}
 for(const change of [{amount:'12.345'},{amount:''},{amount:0},{date:'2027-02-29'},{currency:'XYZ'},{label:' '}])
   await assert.rejects(save('entry',{...entry,...change}),/entry/)
 const id=crypto.randomUUID()
 const submit=(changes={},key=id)=>op('save',{id:key,kind:'entry',data:{...entry,...changes}})
 await submit()
 // A dropped response can be retried. A second device entering the
 // same transaction must not double count it or see an entire ledger.
 assert.equal(await submit({amount:12.35,market:''}),true)
 await assert.rejects(submit({amount:'91.00'}),/stale/)
 await assert.rejects(submit({amount:12.35,market:''},crypto.randomUUID()),/duplicateEntry/)
 await save('entry',{...entry,amount:'97.60',truck:'both',kind:'in',label:'Other sale',currency:'SEK'})
 await save('entry',{...entry,date:'2021-02-01',amount:'11.05',truck:'crepe'})
 for(const section of ['overview','menu','markets','trucks','bookings','finance','qr','settings']){
   const result=await op('desk',{section})
   assert.deepEqual(result.activeTrucks.sort(),['crepe','taco'])
   const text=JSON.stringify(result)
   assert.ok(!text.includes(customer))
   if(section!=='finance'){
     assert.equal(result.sales.length,0)
     assert.ok(!text.includes('Power'))
   }
   assert.equal(text.includes(privateMarker),section==='bookings')
   assert.equal(text.includes('staff-only-market-notes'),section==='markets')
   if(section!=='markets')assert.equal(result.reports.length,0)
   if(section==='markets')assert.ok(result.leads.length>0)
   if(['trucks','qr','menu','finance'].includes(section))assert.equal(result.records.length,0)
 }
 const a=await op('desk',{section:'finance',finance:true,filter:{period:'10'}})
 assert.equal(a.sales.length,100)
 assert.ok(a.sales.every(o=>o.amount>0))
 assert.equal(a.daily.reduce((n,row)=>n+row.count,0),140)
 assert.equal(a.ledger.total,282)
 assert.equal(a.ledger.rows.length,24)
 assert.equal(a.ledger.income,1400000)
 assert.equal(a.ledger.expense,4000+28000+1235)
 const {asOf}=a.ledger
 await save('entry',{...entry,amount:'88',label:'Next shift'})
 const page=(filter={})=>op('ledgerPage',{asOf,...filter})
 const all=await page({export:true})
 assert.equal(all.total,283)
 assert.equal(all.rows.length,283)
 assert.equal(all.expense,a.ledger.expense+1105)
 assert.ok(all.rows.every(r=>r.label!=='Next shift'))
 assert.equal(all.rows.filter(r=>r.part===1).length,1)
 const next=await page({page:1})
 const first=await page()
 assert.deepEqual(all.rows.slice(0,48),[...first.rows,...next.rows])
 assert.equal((await page({period:'7',truck:'taco'})).income,700000)
 assert.equal((await page({period:'4',truck:'taco'})).expense,19235)
 assert.equal((await page({currency:'SEK'})).income,9760)
 assert.equal((await page({currency:'SEK',truck:'crepe'})).total,0)
 assert.equal((await call('ledgerPage',{})).status,403)
 assert.equal((await call('desk',{section:'unknown'},true)).status,400)
 for(const filter of [{asOf:'wrong'},{currency:'USD'},{period:'0'},{page:-1},{page:1.2},{truck:"' OR 1"}])
    assert.equal((await call('ledgerPage',filter,true)).status,400)
 assert.equal((await page({asOf:null})).total,284)
 const repeat=()=>submit({market:'Bergen',amount:'21.5'},crypto.randomUUID())
 const responses=await Promise.allSettled([repeat(),repeat()])
 assert.equal(responses.filter(v=>v.status==='fulfilled').length,1)
 assert.match(responses.find(v=>v.status==='rejected').reason.message,/duplicateEntry/)
 assert.equal((await page({asOf:null})).total,285)
})
