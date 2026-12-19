import {requireOK as ok, uuid, demoQuote} from './catalog.mjs'
import {countStations} from './station-counts.mjs'
import {withPrep} from './ticket-tools.mjs'
import {receiptWithQueue} from './pickup.mjs'

// Demo tickets are deliberately outside the payment lifecycle. A negative
// internal ID makes an accidental call to a paid ticket action fail closed.
export function ticket(row){
 const d=row.snapshot
 return {num:-row.number,pickup:row.number,truck:row.truck,truckName:d.truckName,
   location:d.location,created:new Date(row.created).toISOString(),eta:d.eta,
   ready:row.ready?new Date(row.ready).toISOString():null,status:d.kitchen?.removed?4:row.stage,...(d.kitchen?.removed?{removed:true}:{}),
   items:d.items,amount:d.cents/100,currency:'NOK',channel:'demo',demo:true}
}
const alive="created>now()-interval '24 hours'"
// This is the capacity of the legacy unpaid demonstration only. Stripe
// checkouts have their own lifecycle and never reserve a place in this table.
export const DEMO_CAPACITY=40000
const recent=`select * from coco_demo.tickets where token=$1 and ${alive}`
const waiting=`from coco_demo.tickets where stage<3 and ${alive}`

function selection(p){
 ok(uuid(p.token)&&typeof p.truck==='string'&&Number.isSafeInteger(p.cents))
 ok(Array.isArray(p.items)&&p.items.length>0&&p.items.length<=50)
 const items=p.items.map(i=>{
   ok(i&&typeof i.id==='string'&&Number.isInteger(i.qty)&&i.qty>=1&&i.qty<=99)
   ok(i.id.length<=100&&typeof (i.note??'')==='string'&&(i.note??'').length<=220)
   const omit=i.omit??[],extras=i.extras??[]
   ok([omit,extras].every(list=>Array.isArray(list)&&list.every(Number.isSafeInteger)))
   return {id:i.id,qty:i.qty,omit,extras,note:i.note??''}
 })
 return {truck:p.truck,cents:p.cents,items}
}

export function rehearsals(db,store){
 async function create(p){
   const draft=selection(p)
   const input=JSON.stringify(draft)
   ok(input.length<=24000,'size',413)
   return db.tx(async q=>{
     // Serialize briefly for the demo capacity limit and ambiguous retries.
     // This lock never touches the paid-order path.
     await q('select pg_advisory_xact_lock(911647, 1712)')
     const [prior]=await q(`select *,selection=$2::text::jsonb as matches from coco_demo.tickets where token=$1`,[p.token,input])
     if(prior){
       ok(prior.matches,'changed',409)
       const [row]=await q(recent,[p.token])
       ok(row,'expired',409)
       return ticket(row)
     }
     const {config,rev}=await store(q,true)
     ok(p.rev===rev,'changed',409)
     const snapshot=demoQuote(config,draft)
     const [room]=await q(`select count(*)<$1 as available ${waiting}`,[DEMO_CAPACITY])
     ok(room.available,'limit',429)
     // Expired tickets disappear from every view, then are pruned on new activity.
     await q(`delete from coco_demo.tickets where not (${alive})`)
     const [o]=await q(`insert into coco_demo.tickets(token,truck,selection,snapshot)
       values($1,$2,$3::text::jsonb,$4::text::jsonb) returning *`,
       [p.token,p.truck,input,JSON.stringify(snapshot)])
     return ticket(o)
   })
 }
 async function track(p,siteTest=false){
   ok(uuid(p.token))
   const row=p.withQueue===true?await receiptWithQueue(db.query,p.token,{demo:true,siteTest,page:p.queuePage}):(await db.query(recent,[p.token]))[0]
   ok(row,'missing',404)
   return {...ticket(row),...(row.public_queue?{queue:row.public_queue}:{}),...(row.queue_window?{queueWindow:row.queue_window}:{})}
 }
 async function queue(truck){
   return (await db.query(`select * ${waiting} and ($1::text is null or truck=$1) order by created,number`,[truck])).map(row=>withPrep(ticket(row),row))
 }
 async function board(){
   return db.query(`select number as num,truck,stage as status,true as demo ${waiting} order by created,number`)
 }
 async function move(p,truck){
   ok(Number.isSafeInteger(p.num)&&p.num<0&&Number.isInteger(p.from)&&p.from>=0&&p.from<=3&&Number.isSafeInteger(p.revision??0)&&Number.isInteger(p.status)&&
     Math.abs(p.status-p.from)===1&&p.status>=0&&p.status<=3)
   const [o]=await db.query(`update coco_demo.tickets set stage=$3,updated=now(),
     ready=case when $3=2 and $2=1 then now() when $3<2 then null else ready end
     where number=$1 and stage=$2 and ($4::text is null or truck=$4) and ${alive}
     and coalesce((snapshot->'kitchen'->>'revision')::int,0)=$5 and snapshot->'kitchen'->>'removed' is distinct from 'true'
     and ($3>$2 or updated>=now()-interval '10 seconds') returning number`,[-p.num,p.from,p.status,truck,p.revision??0])
   ok(o,'stale',409)
   return true
 }
 async function counts(){
   const rows=await db.query(`select truck,
     count(*) filter(where stage=0)::int as waiting,
     count(*) filter(where stage=1)::int as preparing,
     count(*) filter(where stage=2)::int as ready,
     count(*) filter(where stage<2 and created+(snapshot->>'eta')::int*interval '1 minute'<now())::int as late
     ${waiting} group by truck`)
   return countStations(rows)
 }
 const activeTrucks=()=>db.query(`select distinct truck ${waiting}`)
 return {create,track,queue,move,board,counts,activeTrucks}
}
