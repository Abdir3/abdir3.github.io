import {requireOK as ok} from './catalog.mjs'

// A saved entry must be representable by the same exact cent rule as the
// summary and CSV. Reject invalid dates before they can appear on a shift.
export function checkEntry(d){
  ok(d&&typeof d==='object'&&['in','out'].includes(d.kind)&&['NOK','SEK'].includes(d.currency),'entry')
  ok(typeof d.truck==='string'&&/^[a-z0-9_-]{1,80}$/i.test(d.truck),'entry')
  ok(typeof d.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(d.date)&&Number.isFinite(Date.parse(d.date))&&
    new Date(d.date).toISOString().slice(0,10)===d.date,'entry')
  ok(['string','number'].includes(typeof d.amount)&&/^\d{1,10}(?:\.\d{1,2})?$/.test(String(d.amount))&&Number(d.amount)>0,'entry')
  ok(typeof d.label==='string'&&d.label.trim()&&d.label.length<=240&&typeof (d.market??'')==='string'&&(d.market||'').length<=240,'entry')
}

// Serialize entries for the same business day, across all staff devices.
// The same ID and amount can be safely retried after losing a response.
// A matching row with a different ID requires the operator to distinguish
// the second expense. No need to download every manual entry to a phone.
export async function saveEntry(db,{id,data,changed}){
  checkEntry(data)
  const {date,kind,currency,truck,label,amount}=data
  const market=data.market??''
  return db.tx(async q=>{
    await q('select pg_advisory_xact_lock(617714160,hashtext($1))',[date])
    if(data.archived!==true){
      const matches=await q(`select id from coco.records
        where kind='entry' and coalesce(data->>'archived','false')<>'true'
          and data->>'date'=$1 and data->>'kind'=$2 and data->>'currency'=$3 and data->>'truck'=$4
          and data->>'label'=$5 and coalesce(data->>'market','')=$6
          and case when data->>'amount' ~ '^[0-9]{1,10}([.][0-9]{1,2})?$'
            then (data->>'amount')::numeric end=$7::numeric`,
        [date,kind,currency,truck,label,market,String(amount)])
      if(matches.some(r=>r.id===id.toLowerCase()))return true
      ok(!matches.length,'duplicateEntry',409)
    }
    const saved=await q(`insert into coco.records(id,kind,data) values($1,'entry',$2::text::jsonb)
      on conflict(id) do update set data=excluded.data,changed=now() where coco.records.kind='entry' and
      date_trunc('milliseconds',coco.records.changed)=$3::timestamptz returning id`,
      [id,JSON.stringify({...data,amount:Number(amount).toFixed(2),market}),changed||null])
    ok(saved.length,'stale',409)
    return true
  })
}

// Cash entries are already in major units. Provider amounts, including
// fees and refunds, are integer øre. Keep all sums in øre until display.
export async function ledgerPage(query,filter={}){
  ok(filter&&typeof filter==='object'&&!Array.isArray(filter))
  const {currency='NOK',truck='both',period='all',page=0,asOf=null}=filter
  ok(['NOK','SEK'].includes(currency)&&typeof truck==='string'&&/^[a-z0-9_-]{1,80}$/i.test(truck))
  ok(['all','4','7','10'].includes(period)&&Number.isInteger(page)&&page>=0&&page<=1000000)
  ok(asOf===null||typeof asOf==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(asOf)&&Number.isFinite(Date.parse(asOf)))
  const size=filter.export===true?1000:24
  const [result]=await query(`with scope as (
    select least(coalesce($1::timestamptz,now()),now()) as cutoff,
      $2::text as currency,$3::text as truck,$4::int as digits
  ), sales as (
    select to_char(o.paid at time zone 'Europe/Oslo','YYYY-MM-DD') as date,o.truck,o.channel,
      o.num,v.part,v.kind,v.cents,null::text as label,null::text as market,o.paid as stamp,null::uuid as key
    from scope s join coco.orders o on o.state='paid' and o.paid<=s.cutoff
    cross join lateral (values
      (0,'in',o.amount),(1,'out',o.refunded),(2,'out',o.stripe_fee)
    ) as v(part,kind,cents)
    where s.currency='NOK' and (s.truck='both' or s.truck=o.truck) and v.cents>0
  ), manual as (
    select r.data->>'date',r.data->>'truck',null::text,null::int,3,r.data->>'kind',
      round((r.data->>'amount')::numeric*100)::bigint,r.data->>'label',r.data->>'market',r.changed,r.id
    from scope s join coco.records r on r.kind='entry' and r.changed<=s.cutoff
    where coalesce(r.data->>'archived','false')<>'true' and r.data->>'currency'=s.currency
      and (s.truck='both' or r.data->>'truck'=s.truck) and r.data->>'kind' in ('in','out')
      and r.data->>'amount' ~ '^[0-9]{1,10}([.][0-9]{1,2})?$'
  ), entries as (
    select e.* from (select * from sales union all select * from manual) e,scope s
    where s.digits=0 or left(e.date,s.digits)=left(to_char(s.cutoff at time zone 'Europe/Oslo','YYYY-MM-DD'),s.digits)
  ), page as (
    select * from entries order by date desc,stamp desc,num desc nulls last,key,part
    limit $5::int offset $6::int
  )
  select (select to_char(cutoff at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') from scope) as "asOf",
    coalesce(sum(cents) filter(where kind='in'),0)::float8 as income,
    coalesce(sum(cents) filter(where kind='out'),0)::float8 as expense,
    count(*)::int as total,
    coalesce((select jsonb_agg(to_jsonb(p)-'key'-'stamp' order by date desc,stamp desc,num desc nulls last,key,part) from page p),'[]'::jsonb) as rows
  from entries`,[asOf,currency,truck,period==='all'?0:Number(period),size,page*size])
  ok(Number.isSafeInteger(result.income)&&Number.isSafeInteger(result.expense),'amount',409)
  return {...result,currency,truck,period,size,page}
}

// A day's totals and average preparation time cost one result per truck
// and payment channel. No ticket contents or customer details are sent.
export async function salesToday(query){
  return query(`select truck,channel,count(*)::int as count,sum(amount)::float8 as gross,
     sum(refunded)::float8 as refunded,coalesce(sum(stripe_fee),0)::float8 as fee,
     bool_or(stripe_fee is null and channel='stripe') as pending,
     count(ready)::int as prepared,
     coalesce(sum(extract(epoch from ready-paid)),0)::float8 as seconds
    from coco.orders where state='paid' and paid<=now()
     and paid>=date_trunc('day',now() at time zone 'Europe/Oslo') at time zone 'Europe/Oslo'
    group by truck,channel`)
}
