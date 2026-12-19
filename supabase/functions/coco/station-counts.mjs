import {pendingCashWindow} from './cash.mjs'

// The unit here is a ticket, not a dish. A grey number at the till does not
// count as a kitchen order and can never inflate the paid queue or its ETA.
export const queueBreakdown=`select truck,
  count(*) filter(where stage=0)::int as waiting,
  count(*) filter(where stage=1)::int as preparing,
  count(*) filter(where stage=2)::int as ready,
  count(*) filter(where stage=-1)::int as cash,
  count(*) filter(where stage in (0,1) and due<now())::int as late
 from (
  select truck,stage,paid+coalesce((snapshot->>'eta')::int,15)*interval '1 minute' as due
  from coco.orders where state='paid' and stage<3
  union all
  select truck,-1,null from coco.orders
  where channel='cash' and state='pending' and ${pendingCashWindow}
 ) open_work group by truck order by truck`

export function countStations(rows){
 const trucks=new Map()
 let active=0,late=0
 for(const row of rows){
   const truck=row.truck
   if(!trucks.has(truck))trucks.set(truck,{truck,waiting:0,preparing:0,ready:0,cash:0,late:0})
   const station=trucks.get(truck)
   for(const key of ['waiting','preparing','ready','cash','late'])station[key]+=row[key]||0
   active+=row.waiting+row.preparing+row.ready
   late+=row.late
 }
 return {active,late,stations:[...trucks.values()].sort((a,b)=>a.truck.localeCompare(b.truck))}
}
