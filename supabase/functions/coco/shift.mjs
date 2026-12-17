import {requireOK as ok,validate} from './catalog.mjs'

// Aggregate on the server so the dashboard can refresh without fetching every
// customer, receipt or application. Periods are Oslo calendar days, not UTC.
export async function shift(query){
 const [row]=await query(`with d as (select now() at time zone 'Europe/Oslo' as local_now),
 periods as (
  select span,date_trunc(span,d.local_now) at time zone 'Europe/Oslo' as start_time
  from d,unnest(array['day','week','month']) span
 ), revenue as (
  select p.span,o.truck,o.amount,o.refunded,o.snapshot->'items' as lines,
         o.paid at time zone 'Europe/Oslo' as local_paid
  from periods p join coco.orders o on o.paid>=p.start_time and o.paid<=now() where o.state='paid'
 ), totals as (
  select span,truck,count(*) as orders,sum(amount) as gross,sum(refunded) as refunded,
         sum(amount-refunded) as net from revenue group by span,truck
 ), trend as (
  select span,truck,case span
   when 'day' then extract(hour from local_paid)::int
   when 'week' then extract(isodow from local_paid)::int-1
   else extract(day from local_paid)::int-1 end as bucket,
   count(*)::int as orders,sum(amount-refunded) as net
  from revenue group by span,truck,bucket
 ), ranked as (
  select span,truck,item->>'id' as id,max(item->>'title') as title,sum((item->>'qty')::int) as units
  from revenue, lateral jsonb_array_elements(lines) item
  where amount>refunded group by span,truck,item->>'id'
 )
 select (select to_char(local_now,'YYYY-MM-DD') from d) as "chartDate",
        (select extract(hour from local_now)::int from d) as "chartHour",
        (select coalesce(jsonb_agg(t order by t.span,t.truck),'[]'::jsonb) from totals t) as totals,
        (select coalesce(jsonb_agg(v order by v.span,v.truck,v.bucket),'[]'::jsonb) from trend v) as trend,
        (select coalesce(jsonb_agg(r order by r.span,r.truck,r.id),'[]'::jsonb) from ranked r) as items,
        (select count(*)::int from coco.records where kind='booking' and data->>'status'='new') as requests,
        (select count(*)::int from coco.orders where state='paid' and stage<3) as active,
        (select count(*)::int from coco.orders where state='paid' and stage<2 and
           paid+coalesce((snapshot->>'eta')::int,15)*interval '1 minute'<now()) as late`)
 return row
}

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const fields=['menu','trucks']
const plain=['pause','currency','eta','stops','copy']
const mutable=k=>!['__proto__','prototype','constructor'].includes(k)
export function changes(before,after){
 const rows=[]
 function put(area,id,field,a,b){
   if(equal(a,b))return
   ok(mutable(field))
   rows.push({area,id,field,before:a,after:b})
 }
 for(const field of plain)put('general','',field,before[field],after[field])
 for(const area of fields){
  const a=new Map(before[area].map(x=>[x.id,x])),b=new Map(after[area].map(x=>[x.id,x]))
  put(area,'','order',[...a.keys()],[...b.keys()])
  for(const id of new Set([...a.keys(),...b.keys()])){
   if(!a.has(id)||!b.has(id))put(area,id,'*',a.get(id),b.get(id))
   else for(const k of new Set([...Object.keys(a.get(id)),...Object.keys(b.get(id))]))put(area,id,k,a.get(id)[k],b.get(id)[k])
  }
 }
 return rows
}

function restore(config,patch){
 const c=structuredClone(config)
 for(const row of patch){
  const {area,id,field,before,after}=row
  if(!id&&field==='order')continue
  const obj=area==='general'?c:c[area].find(x=>x.id===id)
  if(field==='*'){
    ok(equal(obj,after),'conflict',409)
    if(!before&&area==='trucks'){
      // Printed truck IDs are permanent. Undo creation by retiring a truck.
      obj.archived=true
    }else if(!before)c[area]=c[area].filter(v=>v.id!==id)
    else c[area].push(before)
  }else{
    ok(obj&&mutable(field)&&equal(obj[field],after),'conflict',409)
    if(before===undefined)delete obj[field]
    else obj[field]=before
  }
 }
 for(const row of patch.filter(r=>r.field==='order'&&!r.id)){
   ok(equal(config[row.area].map(v=>v.id),row.after),'conflict',409)
   const rows=c[row.area], prior=new Map(rows.map(x=>[x.id,x]))
   c[row.area]=row.before.map(id=>prior.get(id)).filter(Boolean).concat(rows.filter(x=>!row.before.includes(x.id)))
 }
 return validate(c)
}

export async function editLog(query,before=null){
 ok(before===null||Number.isSafeInteger(before)&&before>0)
 const rows=await query(`select e.rev,e.origin,e.edited,e.reverses,
      exists(select 1 from coco.edits other where other.reverses=e.rev) as undone,
      (select jsonb_agg(jsonb_build_object('area',x->>'area','id',x->>'id','field',x->>'field') ||
          case when x->>'field' in ('price','sold','name','title','eta','category','location','hours','pause','copy','draft','hidden','allergens','description')
          and length(x::text) <= 3000 then jsonb_build_object('before',x->'before','after',x->'after')
          else '{}'::jsonb end)
       from jsonb_array_elements(e.changes) x) as fields
      from coco.edits e where $1::bigint is null or e.rev<$1::bigint order by e.rev desc limit 40`,[before])
 return rows
}

export async function undoConfig(q,current,target){
 ok(Number.isInteger(target))
 const [row]=await q('select changes from coco.edits where rev=$1 and not exists (select 1 from coco.edits where reverses=$1)',[target])
 ok(row,'stale',409)
 return restore(current,row.changes)
}

export async function persistConfig(q,prior,next,actor,origin='manual',reverses=null){
 const affected=prior.config.trucks.filter(v=>!v.archived&&!next.trucks.some(t=>t.id===v.id&&!t.archived))
 // Renames can change labels and descriptions, never an issued truck ID.
 ok(prior.config.trucks.every(a=>next.trucks.some(b=>b.id===a.id)),'identity',409)
 if(affected.length){
  const current=await q("select distinct truck from coco.orders where state='reserved' or (state='paid' and stage<3)")
  ok(!current.some(r=>affected.some(v=>v.id===r.truck)),'active',409)
 }
 const patch=changes(prior.config,next)
 const [row]=await q('update coco.store set config=$1::text::jsonb,rev=rev+1 where rev=$2 returning rev',[JSON.stringify(next),prior.rev])
 ok(row,'refresh',409)
 if(patch.length)await q('insert into coco.edits(rev,actor,origin,reverses,changes) values($1,$2,$3,$4,$5::text::jsonb)',[row.rev,actor,origin,reverses,JSON.stringify(patch)])
 await q("insert into coco.audit(actor,action,subject) values($1,$2,$3)",[actor,origin==='kitchen'?'availability':origin==='undo'?'undo':'menu',String(row.rev)])
 return row.rev
}
