// Caller holds the order lock (or inserts the counter order) in this transaction.
export async function allocatePickup(q,truck,siteTest=false){
  const [row]=await q(`insert into coco.pickup_counters(truck,day,last_num)
    values ($1,(now() at time zone 'Europe/Oslo')::date,1)
    on conflict(truck,day) do update set last_num=coco.pickup_counters.last_num+1
    returning day::text as day,last_num as number`,[truck])
  // A festival may stay open past midnight. Include orders that can still be
  // restored with Undo. The upsert locks today's counter while we skip numbers.
  const earlier=await q(`select pickup_num from coco.orders where truck=$1 and state='paid'
    and pickup_day<>$2::date and pickup_num>=$3
    and (stage<3 or (stage=3 and updated>=now()-interval '10 seconds'))`,[truck,row.day,row.number])
  // Unexpired D tickets created before the switch share the same display.
  const previous=siteTest?await q(`select number as pickup_num from coco_demo.tickets
    where truck=$1 and number>=$2 and created>now()-interval '24 hours'
    and (stage<3 or updated>=now()-interval '10 seconds')`,[truck,row.number]):[]
  if(earlier.length||previous.length){
    const used=new Set([...earlier,...previous].map(o=>o.pickup_num))
    const first=row.number
    while(used.has(row.number))row.number++
    if(row.number!==first)await q('update coco.pickup_counters set last_num=$3 where truck=$1 and day=$2::date',[truck,row.day,row.number])
  }
  return row
}

export async function confirmPaid(db,orderId){
  return db.tx(async q=>{
    const [o]=await q('select * from coco.orders where order_id=$1 for update',[orderId])
    if(!o||o.state!=='reserved'||o.channel!=='stripe')return false
    const pickup=await allocatePickup(q,o.truck,o.snapshot.siteTest===true)
    const [paid]=await q(`update coco.orders set state='paid',paid=now(),updated=now(),num=nextval('coco.pickup'),
      pickup_day=$2,pickup_num=$3 where order_id=$1 and state='reserved' returning num`,[orderId,pickup.day,pickup.number])
    if(o.contact&&o.consent)await q("insert into coco.outbox(num,kind,due) values($1,'receipt',now()) on conflict do nothing",[paid.num])
    return true
  })
}
