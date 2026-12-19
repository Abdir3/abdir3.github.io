import {requireOK as ok, uuid} from './catalog.mjs'
import {digest} from './test-settings.mjs'

// The original order, selections, allergens, prices, payment and pickup number
// are immutable. Only the authenticated queue receives this separate subdocument.
export function withPrep(ticket,row){
  const prep=row.snapshot.kitchen
  if(!prep)return ticket
  return {...ticket,revision:prep.revision,kitchenNote:prep.note||'',packed:prep.packed||[]}
}

const changeKinds=['prep','back','remove','restore']
const reasons=['duplicate','left','mistake','other']
const archived="stage=3 and updated>now()-interval '15 minutes' and snapshot->'kitchen'->>'removed'='true'"
const visibleDemo="created>now()-interval '24 hours'"
const live="state='paid' and refunded<amount"
const supervisor=role=>role==='owner'||role==='manager'
const version=o=>o.snapshot.kitchen?.revision??0

export function ticketTools(db,siteTest){
  const audit=siteTest?'coco_site_test.audit':'coco.audit'
  async function log(q,actor,action,subject){
    await q(`insert into ${audit}(actor,action,subject) values($1,$2,$3)`,[actor,'ticket '+action,String(subject)])
  }
  async function change(p,{actor,role,truck}){
    const {num,from,operation,revision}=p
    const demo=p.demo===true,restore=operation==='restore',remove=operation==='remove'
    ok(Number.isSafeInteger(num)&&num!==0&&(num<0)===demo&&typeof p.truck==='string')
    ok(changeKinds.includes(operation)&&Number.isInteger(from)&&
      (restore?from===3:from>=0&&from<3)&&Number.isSafeInteger(revision)&&revision>=0)
    ok(!truck||truck===p.truck,'denied',403)
    if(restore||remove)ok(supervisor(role),'denied',403)
    if(remove)ok(p.confirm===true&&reasons.includes(p.reason))
    if(operation==='back')ok(from>0)
    const table=demo?'coco_demo.tickets':'coco.orders',id=demo?'number':'num'
    return db.tx(async q=>{
      // Lock the exact ticket shown, even when another station uses the same
      // daily display number. A concurrent edit, refund or stage change wins.
      const [row]=await q(`select snapshot from ${table} where ${id}=$1 and truck=$2 and stage=$3
        and ${demo?visibleDemo:live} ${restore?'and '+archived:''} for update`,[Math.abs(num),p.truck,from])
      ok(row&&version(row)===revision,'stale',409)
      const kitchen={...row.snapshot.kitchen,revision:revision+1}
      let stage=from
      if(operation==='prep'){
        ok(typeof p.note==='string'&&p.note.length<=180&&!/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(p.note))
        ok(Array.isArray(p.packed)&&p.packed.length<=row.snapshot.items.length&&
          p.packed.every(n=>Number.isInteger(n)&&n>=0&&n<row.snapshot.items.length)&&new Set(p.packed).size===p.packed.length)
        if(p.note.trim())kitchen.note=p.note.trim()
        else delete kitchen.note
        kitchen.packed=p.packed
      }else if(operation==='back'){
        stage=from-1
      }else if(remove){
        kitchen.removed=true
        kitchen.reason=p.reason
        kitchen.was=from
        stage=3
      }else{
        // A restored Ready ticket requires an explicit Ready tap again.
        // Existing delivery IDs stay in the outbox, preventing repeat sends.
        ok(kitchen.removed===true&&[0,1,2].includes(kitchen.was),'stale',409)
        stage=Math.min(1,kitchen.was)
        delete kitchen.removed
        delete kitchen.was
        delete kitchen.reason
        delete kitchen.batch
      }
      // Saving prep notes must not extend the 10s ordinary Undo window.
      await q(`update ${table} set snapshot=jsonb_set(snapshot,'{kitchen}',$2::text::jsonb),
        stage=$3,ready=case when stage=$3 then ready else null end,
        updated=case when stage=$3 then updated else now() end where ${id}=$1`,
        [Math.abs(num),JSON.stringify(kitchen),stage])
      if(!demo&&from===2&&stage!==2)await q("delete from coco.outbox where num=$1 and kind='ready' and state='queued' and attempts=0",[num])
      await log(q,actor,operation+(remove?' '+p.reason:''),num)
      return {revision:kitchen.revision,status:stage}
    })
  }

  async function removed(p,{role}){
    ok(supervisor(role),'denied',403)
    const scope=p.station&&p.station!=='both'?p.station:null
    ok(scope===null||typeof scope==='string')
    const page=Number.isSafeInteger(p.page)&&p.page>0&&p.page<=40000?p.page:0
    const actual=`select num,pickup_num as pickup,truck,updated,snapshot->'kitchen' as prep from coco.orders
      where ${archived} and ${live}`
    const rehearsal=`select -number as num,number as pickup,truck,updated,snapshot->'kitchen' as prep from coco_demo.tickets
      where ${archived} and ${visibleDemo}`
    const rows=await db.query(`select num,pickup,truck,prep->>'reason' as reason,
      (prep->>'revision')::int as revision,least((prep->>'was')::int,1) as target,
      prep->>'batch' as batch,
      case when prep->>'batch' is not null then count(*) over(partition by truck,prep->>'batch')::int end as batch_count,
      updated+interval '15 minutes' as until from (${p.demo===true?rehearsal:siteTest?actual+' union all '+rehearsal:actual}) recent
      where ($1::text is null or truck=$1) order by updated desc,num desc limit 25 offset $2`,[scope,page*24])
    return {rows:rows.slice(0,24),more:rows.length>24}
  }

  // Clearing a station is deliberately restricted to isolated D tickets.
  // The review binds one truck and an exact set. An order arriving after the
  // lock can never be consumed by the UPDATE, and any earlier change aborts.
  async function clear(p,{role,actor}){
    ok(siteTest&&supervisor(role)&&!p.demo,'denied',403)
    ok(typeof p.truck==='string'&&p.truck&&p.truck!=='both'&&p.truck.length<=100)
    const execute=p.confirm===true
    return db.tx(async q=>{
      const list=await q(`select num,pickup_num as pickup,stage,coalesce((snapshot->'kitchen'->>'revision')::int,0) as revision
        from coco.orders where truck=$1 and ${live} and stage<3 and snapshot @> '{"siteTest":true}'::jsonb
        order by num ${execute?'for update':''}`,[p.truck])
      const fingerprint=await digest(JSON.stringify([p.truck,list]))
      if(!execute)return {fingerprint,count:list.length,stages:[0,1,2].map(s=>list.filter(o=>o.stage===s).length),
        sample:list.slice(0,12).map(o=>o.pickup)}
      ok(list.length&&p.count===list.length&&p.fingerprint===fingerprint,'stale',409)
      const ids=JSON.stringify(list.map(o=>o.num))
      await q(`update coco.orders set stage=3,ready=null,updated=now(),
        snapshot=jsonb_set(snapshot,'{kitchen}',coalesce(snapshot->'kitchen','{}'::jsonb)||
          jsonb_build_object('removed',true,'reason','cleanup','was',stage,'batch',$3::text,
          'revision',coalesce((snapshot->'kitchen'->>'revision')::int,0)+1))
        where truck=$1 and num in (select jsonb_array_elements_text($2::text::jsonb)::int)`,[p.truck,ids,crypto.randomUUID()])
      await q(`delete from coco.outbox where kind='ready' and state='queued' and attempts=0
        and num in (select jsonb_array_elements_text($1::text::jsonb)::int)`,[ids])
      await log(q,actor,'cleanup',p.truck+' '+list.length+' '+fingerprint)
      return {count:list.length}
    })
  }
  // Restoring a cleared group is conditional on that exact remaining count.
  // Clearing a different shift always creates a different server-side batch.
  async function restoreStation(p,{role,actor}){
    ok(siteTest&&supervisor(role)&&!p.demo,'denied',403)
    ok(uuid(p.batch)&&p.confirm===true&&Number.isSafeInteger(p.count)&&p.count>0&&
      typeof p.truck==='string'&&p.truck&&p.truck!=='both'&&p.truck.length<=100)
    return db.tx(async q=>{
      const rows=await q(`select num from coco.orders where truck=$1 and ${live} and ${archived}
        and snapshot @> '{"siteTest":true}'::jsonb and snapshot->'kitchen'->>'batch'=$2
        and snapshot->'kitchen'->>'reason'='cleanup' order by num for update`,[p.truck,p.batch])
      ok(rows.length===p.count,'stale',409)
      // Do not recreate a Ready event, change the pickup number, submit a
      // payment or trigger a text. A cook must re-check anything previously ready.
      await q(`update coco.orders set updated=now(),ready=null,
        stage=least((snapshot->'kitchen'->>'was')::int,1),
        snapshot=jsonb_set(snapshot,'{kitchen}',
          ((snapshot->'kitchen')-'removed'-'reason'-'was'-'batch')||
          jsonb_build_object('revision',(snapshot->'kitchen'->>'revision')::int+1))
        where truck=$1 and num in (select jsonb_array_elements_text($2::text::jsonb)::int)`,
        [p.truck,JSON.stringify(rows.map(o=>o.num))])
      await log(q,actor,'restore group',p.truck+' '+p.count+' '+p.batch)
      return {count:p.count}
    })
  }
  return {change,removed,clear,restoreStation}
}
