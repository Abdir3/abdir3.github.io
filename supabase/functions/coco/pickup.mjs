// Both the public receipt and the SMS use this same truck, payment and
// service-date policy. "mine" always comes from a trusted local SQL alias.
function truckLine({demo=false,siteTest=false}){
  const orders=`select pickup_num as pickup,stage,paid as placed from coco.orders
      where truck=mine.truck and state='paid' and stage<3`
  const rehearsals=`select number as pickup,stage,created as placed from coco_demo.tickets
      where truck=mine.truck and stage<3 and created>now()-interval '24 hours'`
  return siteTest?orders+' union all '+rehearsals:demo?rehearsals:orders
}

// Count at claim time, including older preparing tickets and excluding
// ready ones. Project only a count, even when the queue spans many pages.
export function aheadForReceipt(siteTest){
  return `(select count(*)::int from (${truckLine({siteTest})}) waiting
    where waiting.stage<2 and (waiting.placed,waiting.pickup)<(mine.paid,mine.pickup_num))`
}

// Read the receipt and its truck's line from ONE database snapshot. The token
// chooses the truck, never a caller-supplied truck or a guessable pickup number.
// Only two integers per neighbour leave the database: pickup number and stage.
export async function receiptWithQueue(query,token,{demo=false,siteTest=false,page}={}){
  const line=truckLine({demo,siteTest})
  const source=demo?'coco_demo.tickets':'coco.orders'
  const mine=demo?'mine.number':'mine.pickup_num'
  const when=demo?'mine.created':'mine.paid'
  const paged=Number.isSafeInteger(page)&&page>=-1&&page<=1000000
  // Give older clients complete small queues. A partial list without the
  // true rank would make them claim the guest is further ahead than they are.
  // The first page follows the guest. Explicit pages are clamped following
  // collections. No names, contents, contacts or tokens of neighbours leave SQL.
  const [row]=await query(`select mine.*,
    ${demo||siteTest?'false':`mine.state='paid' and mine.stage<2 and not exists (
      select 1 from coco.presence where truck=mine.truck and seen>now()-interval '75 seconds'
    )`} as kitchen_stale,
    ${demo?'false':`exists (select 1 from coco.outbox b where b.num=mine.num and b.state in ('failed','undelivered','unknown')
         and b.kind=case when mine.stage=2 then 'ready' else 'receipt' end)`} as sms_issue,
    case when mine.stage<3 ${demo?'':"and mine.state='paid'"} then (
      with line as materialized (${line}),
      stats as (
        select count(*)::int as total,
               (count(*) filter(where stage<2))::int as waiting,
               (count(*) filter(where pickup=${mine}))::int as matches,
               (count(*) filter(where ((stage=2),placed,pickup)<((mine.stage=2),${when},${mine})))::int as slot
        from line
      ), bounds as (
        select *,case when $2::int<0 then slot/$3::int else least($2::int,(total-1)/$3::int) end*$3::int as first
        from stats where matches=1
      )
      select jsonb_build_object('index',slot,'waiting',waiting,'total',total,'start',first,'size',$3::int,
        'rows',(select jsonb_agg(jsonb_build_array(pickup,stage) order by done,placed,pickup) from (
           select pickup,stage,placed,total>$3::int and stage=2 as done from line
           order by done,placed,pickup offset first limit $3::int
        ) batch))
      from bounds
    ) end as public_queue
    from ${source} mine where mine.token=$1 ${demo?"and mine.created>now()-interval '24 hours'":''}`,[token,paged?page:-1,48])
  if(row?.public_queue){
    const {rows,...info}=row.public_queue
    row.public_queue=rows
    if(info.total>info.size){
      if(paged)row.queue_window=info
      else delete row.public_queue
    }
  }
  return row
}

// Ranking and lookup must agree even when trucks share a pickup number.
const laneSize=24
function activeTickets({demo,siteTest}){
  const live=`select num,truck,pickup_num,stage,paid from coco.orders
    where state='paid' and stage<3 and ($1::text is null or truck=$1)`
  const rehearsal=`select -number as num,truck,number as pickup_num,stage,created as paid from coco_demo.tickets
    where stage<3 and created>now()-interval '24 hours' and ($1::text is null or truck=$1)`
  return demo?rehearsal:siteTest?live+' union all '+rehearsal:live
}
// Staff only. Return a position, never a guest name, order or receipt.
export function locatePickup(query,{truck,siteTest,demo,pickup}){
  const source=activeTickets({demo,siteTest})
  return query(`with active as (${source}), ranked as (
      select num,truck,stage,pickup_num,
        row_number() over (partition by stage order by paid,pickup_num,num) as pos
      from active
    )
    select num,truck,stage,((pos-1)/$3::int)::int as page
    from ranked where pickup_num=$2::int order by truck,stage,num`,[truck??null,pickup,laneSize])
}

// Page each lane independently. Only IDs and ranks are sorted, then full
// kitchen details are loaded for the selected tickets. The public display
// never selects a name, phone, token, order contents or internal order ID.
export async function laneWindow(query,{truck,siteTest=false,demo=false,board=false,pages}){
  const take=board?96:laneSize
  const requested=Array.from({length:3},(_,i)=>Number.isSafeInteger(pages?.[i])&&pages[i]>=0&&pages[i]<=1000000?pages[i]:0)
  const source=activeTickets({demo,siteTest})
  const bucket=board?'case when stage=2 then 2 else 0 end':'stage'
  const details=board?'':`, p.num,p.paid,p.newest
    ${demo?'':',o.guest,o.channel,o.amount,o.refunded,b.state as message_state'}
    ${demo?',d.ready,d.snapshot':siteTest?',coalesce(o.ready,d.ready) as ready,coalesce(o.snapshot,d.snapshot) as snapshot':',o.ready,o.snapshot'}`
  const joins=board?'':`
    ${demo?'':`left join coco.orders o on o.num=p.num
      left join coco.outbox b on b.num=o.num and b.kind=case when o.stage=2 then 'ready' else 'receipt' end`}
    ${demo||siteTest?'left join coco_demo.tickets d on d.number=-p.num':''}`
  const rows=await query(`with active as (${source}), ranked as (
      select num,truck,stage,pickup_num,paid,${bucket} as lane,
        row_number() over w as pos,count(*) over w as total,max(num) over w as newest
      from active window w as (partition by ${bucket} order by paid,pickup_num,num rows between unbounded preceding and unbounded following)
    ), positioned as (
      select *,least((total-1)/$5::int,case lane when 0 then $2::int when 1 then $3::int else $4::int end) as page
      from ranked
    ), visible as materialized (
      select * from positioned where pos>page*$5::int and pos<=(page+1)*$5::int
    )
    select p.lane,p.total::int,p.page::int,p.truck,p.pickup_num,p.stage,p.num<0 as rehearsal ${details}
      from visible p ${joins}
      order by p.paid,p.pickup_num,p.num`,[truck??null,...requested,take])
  const lanes=[0,1,2].map(()=>({page:0,count:0,size:take}))
  for(const r of rows){
    const lane=lanes[r.lane]
    lane.count=r.total
    lane.page=r.page
    if(!board)lane.newest=r.newest
  }
  if(!board)return {rows,lanes}
  return {lanes,tickets:rows.map(o=>({num:o.pickup_num,truck:o.truck,status:o.stage,
    ...(o.rehearsal?{demo:true}:siteTest?{siteTest:true}:{})}))}
}

// Caller holds the order lock (or inserts the counter order) in this transaction.
export async function allocatePickup(q,truck,siteTest=false){
  const [row]=await q(`insert into coco.pickup_counters(truck,day,last_num)
    values ($1,(now() at time zone 'Europe/Oslo')::date,1)
    on conflict(truck,day) do update set last_num=coco.pickup_counters.last_num+1
    returning day::text as day,last_num as number`,[truck])
  // A festival may stay open past midnight. Include orders that can still be
  // restored with Undo. The upsert locks today's counter while we skip numbers.
  const earlier=await q(`select pickup_num from coco.orders where truck=$1
    and pickup_day<>$2::date and pickup_num>=$3
    and ((state='paid' and (stage<3 or (stage=3 and (updated>=now()-interval '10 seconds'
          or (snapshot->'kitchen'->>'removed'='true' and updated>=now()-interval '15 minutes')))))
      or (channel='cash' and state='pending'))`,[truck,row.day,row.number])
  // Unexpired D tickets created before the switch share the same display.
  const previous=siteTest?await q(`select number as pickup_num from coco_demo.tickets
    where truck=$1 and number>=$2 and created>now()-interval '24 hours'
    and (stage<3 or updated>=now()-interval '10 seconds'
      or (snapshot->'kitchen'->>'removed'='true' and updated>=now()-interval '15 minutes'))`,[truck,row.number]):[]
  if(earlier.length||previous.length){
    const used=new Set([...earlier,...previous].map(o=>o.pickup_num))
    const first=row.number
    while(used.has(row.number))row.number++
    if(row.number!==first)await q('update coco.pickup_counters set last_num=$3 where truck=$1 and day=$2::date',[truck,row.day,row.number])
  }
  return row
}

export async function confirmPaid(db,orderId,channel='stripe'){
  return db.tx(async q=>{
    const [o]=await q('select * from coco.orders where order_id=$1 for update',[orderId])
    if(!o||o.state!=='reserved'||o.channel!==channel||o.needs_release)return false
    if(channel!=='stripe'&&!(channel==='vipps'&&o.snapshot.siteTest===true&&o.intent==='coco-test-'+orderId))return false
    const pickup=await allocatePickup(q,o.truck,o.snapshot.siteTest===true)
    const [paid]=await q(`update coco.orders set state='paid',paid=now(),updated=now(),num=nextval('coco.pickup'),
      pickup_day=$2,pickup_num=$3 where order_id=$1 and state='reserved' returning num`,[orderId,pickup.day,pickup.number])
    if(o.contact&&o.consent)await q("insert into coco.outbox(num,kind,due) values($1,'receipt',now()) on conflict do nothing",[paid.num])
    return true
  })
}
