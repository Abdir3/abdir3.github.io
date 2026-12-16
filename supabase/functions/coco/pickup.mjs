// Caller holds the order lock (or inserts the counter order) in this transaction.
export async function allocatePickup(q,truck){
  const [row]=await q(`insert into coco.pickup_counters(truck,day,last_num)
    values ($1,(now() at time zone 'Europe/Oslo')::date,1)
    on conflict(truck,day) do update set last_num=coco.pickup_counters.last_num+1
    returning day::text as day,last_num as number`,[truck])
  return row
}

export async function confirmPaid(db,orderId){
  return db.tx(async q=>{
    const [o]=await q('select * from coco.orders where order_id=$1 for update',[orderId])
    if(!o||o.state!=='reserved'||o.channel!=='stripe')return false
    const pickup=await allocatePickup(q,o.truck)
    const [paid]=await q(`update coco.orders set state='paid',paid=now(),updated=now(),num=nextval('coco.pickup'),
      pickup_day=$2,pickup_num=$3 where order_id=$1 and state='reserved' returning num`,[orderId,pickup.day,pickup.number])
    if(o.contact&&o.consent)await q("insert into coco.outbox(num,kind,due) values($1,'receipt',now()) on conflict do nothing",[paid.num])
    return true
  })
}
