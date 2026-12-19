import {requireOK as ok} from './catalog.mjs'
import {reportEnabled,recentReports,pendingRequests,marketWeek} from './reports.mjs'
import {shift} from './shift.mjs'
import {ledgerPage,salesToday} from './ledger.mjs'

// Use the established desktop response for clients from earlier releases.
// A scoped phone view must not download a kitchen's tickets, staff list,
// accounting history or customer contact details to open an unrelated tab.
const kinds={
  overview:"'market','booking'",markets:"'market','booking','profile'",
  bookings:"'booking','market'",finance:'',settings:"'profile'",
  trucks:'',menu:'',qr:''
}
function planning(record){
 const {id,kind,data:d}=record
 const {title,event,location,date,end,status,verified,deadline,deadlineTime,applicationState,vendorFit,archived,truck}=d
 return {id,kind,data:{title,event,location,date,end,status,verified,deadline,deadlineTime,applicationState,vendorFit,archived,truck}}
}
// Poll a small change marker so staff edits and manual imports on another
// device can refresh the map even when the last Grok report is unchanged.
// Include Oslo's date so yesterday's events and deadlines roll over.
export async function marketHead(query){
 const [row]=await query(`select
    (select id from coco.market_reports order by received desc,id desc limit 1) as id,
    concat(to_char(now() at time zone 'Europe/Oslo','YYYYMMDD'),'/',
      (select concat(count(*),':',sum(extract(epoch from changed))) from coco.records where kind='market'),'/',
      (select concat(count(*),':',sum(extract(epoch from checked))) from coco.market_leads)
    ) as version`)
 return row
}
export async function readDesk(p,{role,db,env,finance,research,dashboard,practice}){
 const section=p.section
 const legacy=section===undefined,owner=role==='owner'
 ok(legacy||typeof section==='string'&&Object.hasOwn(kinds,section))
 const overview=legacy?p.overview===true:section==='overview'
 const inbox=legacy||section==='markets'
 const ledger=legacy?!overview:section==='finance'
 const staff=owner&&(legacy&&!overview||section==='settings')
 const result={records:[],sales:[],reports:[],requests:[],leads:[],staff:[],staffScopes:owner,
   providers:{...research.capabilities,reports:reportEnabled(env)}}
 if(section==='markets')result.marketVersion=(await marketHead(db.query)).version
 if(legacy||kinds[section]){
   // The only interpolated SQL comes from the fixed list above.
   const filter=legacy?'':' where kind in ('+kinds[section]+')'
   const rows=await db.query('select * from coco.records'+filter+' order by changed desc')
   if(inbox){
     if(!legacy)result.marketWeek=await marketWeek(db.query)
     result.reports=await recentReports(db)
     result.requests=await pendingRequests(db.query)
     result.leads=await research.leads(rows,{index:p.marketIndex===true})
   }else if(overview){
     const leads=await research.leads(rows,{index:true})
     // Include the next few reported deadlines for review, without
     // downloading full research, drafts or unverified contact details.
     const candidates=leads.filter(r=>r.data.deadline&&r.data.status==='plan'&&
       !['not_open','closed'].includes(r.data.applicationState)&&!['invite_only','excluded'].includes(r.data.vendorFit))
     const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'}).format(new Date())
     const upcoming=candidates.filter(r=>!r.data.verified&&r.data.deadline>=day)
       .sort((a,b)=>a.data.deadline.localeCompare(b.data.deadline)).slice(0,5)
     result.leads=[...candidates.filter(r=>r.data.verified),...upcoming].map(planning)
   }
   result.records=legacy?rows:rows.map(row=>{
     if(overview||section==='markets'&&row.kind==='booking'||section==='bookings'&&row.kind==='market')return planning(row)
     return row
   })
 }
 if(staff)result.staff=await db.query('select email,truck from coco.staff order by email')
 if(!legacy){
   // Archive checks only need a set of occupied trucks. persistConfig also
   // checks the orders in its transaction, including in-flight reservations.
   const busy=await db.query("select distinct truck from coco.orders where state='reserved' or (state='paid' and stage<3)")
   result.activeTrucks=[...new Set([...busy,...(practice?await practice.activeTrucks():[])].map(r=>r.truck))]
 }
 if(overview)result.stats=await dashboard()
 if(ledger){
   // finance always targets the real ledger. db.query can be the isolated
   // D-order adapter when the customer site is in test mode.
   if(p.finance||!legacy)result.stats=await shift(finance)
   if(!legacy){
     result.ledger=await ledgerPage(finance,{...p.filter,export:false,page:0,asOf:null})
     result.daily=await salesToday(finance)
     if(owner&&env.COCO_SITE_TEST!=='enabled'){
       const refundable=await finance("select num,pickup_num as pickup,truck,channel,paid as date,amount,refunded from coco.orders where channel='stripe' and state='paid' and amount>refunded order by paid desc,num desc limit 100")
       result.sales=refundable.map(s=>({...s,currency:'NOK',amount:(s.amount-s.refunded)/100,refunded:s.refunded/100}))
     }
     return result
   }
   const sales=await finance(`select o.num,o.pickup_num as pickup,truck,paid as date,amount,refunded,stripe_fee,channel,stage,ready,
     (select jsonb_object_agg(b.kind,b.state) from coco.outbox b where b.num=o.num) as sms,
     (snapshot->>'vatCents')::int as vat_cents from coco.orders o where o.state='paid' order by paid desc,num desc`)
   result.sales=sales.map(s=>({...s,currency:'NOK',gross:s.amount/100,amount:(s.amount-s.refunded)/100,refunded:s.refunded/100}))
 }
 return result
}
