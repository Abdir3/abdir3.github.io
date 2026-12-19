import {requireOK as ok,uuid} from './catalog.mjs'
import {orderStillAvailable} from './payments.mjs'

// A cash slip reserves a display number only. The paid timestamp, internal
// ticket number and SMS jobs are assigned together by an authenticated till.
const minutes=15
const valid=`submitted > now() - interval '${minutes} minutes'`
export {valid as pendingCashWindow}
const discard=`update coco.orders set state='rejected',pickup_day=null,pickup_num=null,
  updated=now(),contact=null,consent=null,guest='' where channel='cash' and state='pending'`
const expiresAt=row=>new Date(new Date(row.submitted).getTime()+minutes*60000).toISOString()

export function cashDesk({db,store,price,siteTest,enabled,clock,ticket}){
  function status(row){
    if(row.state!=='pending')return {state:row.state}
    if(Date.parse(expiresAt(row))<=clock())return {state:'rejected'}
    return {state:'cash',pickup:row.pickup_num,truck:row.truck,amount:row.amount/100,
      truckName:row.snapshot.truckName,location:row.snapshot.location,siteTest,expiresAt:expiresAt(row)}
  }
  async function waiting(scope){
    const rows=await db.query(`select order_id,truck,pickup_num,amount,submitted,guest,snapshot,state
      from coco.orders where channel='cash' and state='pending' and ${valid}
      and ($1::text is null or truck=$1) order by submitted,pickup_num`,[scope])
    return rows.map(o=>({...status(o),id:o.order_id,name:o.guest,items:o.snapshot.items,
      channel:'cash',created:new Date(o.submitted).toISOString()})).filter(o=>o.state==='cash')
  }
  async function cancel(token){
    // Serialize against confirm on the same row. A lost race returns the
    // committed payment, so the phone never offers to place a duplicate.
    return db.tx(async q=>{
      const [row]=await q("select state from coco.orders where token=$1 and channel='cash' for update",[token])
      ok(row,'missing',404)
      if(row.state==='paid')return {state:'paid'}
      await q(discard+' and token=$1',[token])
      return {state:'rejected'}
    })
  }
  async function dismiss(p,actor,truck){
    ok(p.confirm===true&&uuid(p.id)&&typeof p.truck==='string'&&Number.isSafeInteger(p.pickup)&&Number.isSafeInteger(p.cents))
    ok(!truck||truck===p.truck,'denied',403)
    return db.tx(async q=>{
      const [o]=await q(discard+` and order_id=$1 and truck=$2 and pickup_num=$3 and amount=$4 and ${valid} returning order_id`,
        [p.id,p.truck,p.pickup,p.cents])
      ok(o,'stale',409)
      await q(`insert into ${siteTest?'coco_site_test':'coco'}.audit(actor,action,subject) values($1,'dismiss cash',$2)`,[actor,o.order_id])
      return true
    })
  }
  async function confirm(p,actor,truck){
    ok(uuid(p.id)&&typeof p.truck==='string'&&Number.isSafeInteger(p.pickup)&&Number.isSafeInteger(p.cents))
    ok(!truck||truck===p.truck,'denied',403)
    const paid=await db.tx(async q=>{
      // Same lock order as checkout. Never use the daily number as an ID.
      const {config}=await store(q,true)
      const [o]=await q(`select *,${valid} as fresh from coco.orders
        where channel='cash' and order_id=$1 and truck=$2 for update`,[p.id,p.truck])
      ok(o&&o.pickup_num===p.pickup&&o.amount===p.cents,'stale',409)
      if(o.state==='paid')return o
      ok(enabled&&o.state==='pending'&&o.fresh,'stale',409)
      if(!orderStillAvailable(price,config,o)){
        await q(discard+' and order_id=$1',[o.order_id])
        return null
      }
      const [row]=await q(`update coco.orders set state='paid',paid=clock_timestamp(),updated=clock_timestamp(),
        num=nextval('coco.pickup') where order_id=$1 and state='pending'
        and submitted>clock_timestamp()-interval '${minutes} minutes' returning *`,[o.order_id])
      ok(row,'stale',409)
      await q(`insert into ${siteTest?'coco_site_test':'coco'}.audit(actor,action,subject) values($1,'cash',$2)`,[actor,String(row.num)])
      if(row.contact&&row.consent)await q("insert into coco.outbox(num,kind,due) values($1,'receipt',now())",[row.num])
      return row
    })
    ok(paid,'unavailable',409)
    return ticket(paid)
  }
  const sweep=()=>db.query(`${discard} and not (${valid})`)
  return {status,waiting,confirm,cancel,dismiss,sweep}
}
