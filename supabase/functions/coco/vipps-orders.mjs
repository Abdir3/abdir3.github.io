import {requireOK as ok} from './catalog.mjs'
import {validateWalletEvent,mtLanding,walletReference} from './vipps-mt.mjs'
import {confirmPaid} from './pickup.mjs'
import {orderStillAvailable} from './payments.mjs'

const ended=new Set(['ABORTED','TERMINATED','EXPIRED'])
function validate(o,result){
 const amount=a=>a?.currency==='NOK'&&Number.isSafeInteger(a.value)&&a.value>=0&&a.value<=o.amount
 ok(result?.reference===o.intent&&result.paymentMethod?.type==='WALLET'&&amount(result.amount)&&
   result.amount.value===o.amount&&(ended.has(result.state)||['CREATED','AUTHORIZED'].includes(result.state)),'mismatch',409)
 const a=result.aggregate
 ok(['authorizedAmount','capturedAmount','cancelledAmount','refundedAmount'].every(k=>amount(a?.[k])),'mismatch',409)
 const authorized=a.authorizedAmount.value,captured=a.capturedAmount.value,cancelled=a.cancelledAmount.value,refunded=a.refundedAmount.value
 ok(captured+cancelled<=authorized&&refunded<=captured&&(result.state==='AUTHORIZED'||
   authorized===0&&captured===0&&cancelled===0&&refunded===0),'mismatch',409)
 return {authorized,captured,cancelled,refunded}
}

// The provider's AUTHORIZED state also covers cancelled, captured and
// refunded authorizations. Only a full capture confirmed by merchant GET
// after a local reservation releases a ticket. The browser cannot do that.
export function walletOrders({db,env,api,home,enabled,price,store,get,clock}){
 const valid=o=>{
   ok(o?.channel==='vipps'&&o.snapshot.siteTest===true&&(!o.intent||o.intent===walletReference(o.order_id)),'mismatch',409)
 }
 const expired=o=>clock()-new Date(o.submitted).getTime()>15*60000
 const state=async o=>({state:(await get(o.token)).state})
 async function reject(o){
   await db.query("update coco.orders set state='rejected',needs_release=false,updated=now() where token=$1 and channel='vipps' and state<>'paid'",[o.token])
   return state(o)
 }
 function redirect(o,url){
   return {state:'pending',vipps:true,reference:o.intent,redirectUrl:mtLanding(url)}
 }
 async function create(o){
   ok(enabled&&!expired(o)&&o.state==='pending'&&!o.needs_release,'closed',409)
   const [linked]=await db.query(`update coco.orders set intent=$2,updated=now() where token=$1 and channel='vipps'
      and state='pending' and not needs_release and (intent is null or intent=$2) returning *`,[o.token,walletReference(o.order_id)])
   if(!linked)return state(o)
   const result=await api.create(linked,home)
   ok(result.reference===linked.intent,'mismatch',409)
   const current=await get(o.token)
   if(current.state!=='pending'||current.needs_release)return {state:current.state}
   return redirect(linked,result.redirectUrl)
 }
 async function begin(o){
   valid(o)
   return !o.intent&&o.state==='pending'?create(o):resume(o)
 }
 // Serialize the approval-versus-cancel decision under the same menu lock
 // as Stripe. Never hold database locks while waiting for the provider.
 async function reserve(o){
   return db.tx(async q=>{
     const {config}=await store(q,true)
     const [row]=await q('select * from coco.orders where token=$1 for update',[o.token])
     valid(row)
     if(row.state!=='pending'||row.needs_release)return row
     const allowed=enabled&&!expired(row)&&orderStillAvailable(price,config,row)
     const [updated]=await q('update coco.orders set state=$2,needs_release=$3,updated=now() where token=$1 returning *',
       [row.token,allowed?'reserved':'pending',!allowed])
     return updated
   })
 }
 async function cancel(o){
   valid(o)
   // Do not race an in-flight capture, even after the customer has gone back.
   const [linked]=await db.query(`update coco.orders set needs_release=(intent is not null),
       state=case when intent is null then 'rejected' else 'pending' end,updated=now()
       where token=$1 and state='pending' and channel='vipps' returning *`,[o.token])
   if(!linked||!linked.intent)return state(o)
   return resume(linked)
 }
 async function release(o){
   // Stop on ambiguous responses. The customer must see a confirmed
   // cancellation before the cart can be used for a second payment.
   try{await api.cancel(o.intent)}
   catch(e){if(![400,409].includes(e.providerStatus))throw e}
   const result=await api.get(o.intent)
   const totals=validate(o,result)
   if(ended.has(result.state)||totals.cancelled===o.amount)return reject(o)
   ok(!totals.captured,'mismatch',409)
   return {state:'pending',cancelling:true}
 }
 async function settle(o,result,afterCapture=false){
   const totals=validate(o,result)
   if(ended.has(result.state)||totals.cancelled===o.amount)return reject(o)
   if(result.state==='CREATED'){
     if(o.needs_release)return release(o)
     if(!enabled||expired(o))return cancel(o)
     return result.redirectUrl?redirect(o,result.redirectUrl):create(o)
   }
   ok(totals.authorized===o.amount&&!totals.cancelled,'mismatch',409)
   if(totals.refunded){
     // A test refund from the merchant portal cannot change the live ledger.
     await db.query(`update coco.orders set refunded=greatest(refunded,$2::int),
       stage=case when $2::int=amount then 3 else stage end,
       contact=case when $2::int=amount then null else contact end,updated=now()
       where token=$1 and channel='vipps' and state='paid'`,[o.token,totals.refunded])
     if(totals.refunded===o.amount)return reject(o)
     ok(o.state==='paid','mismatch',409)
     return {state:'paid'}
   }
   if(totals.captured){
     ok(totals.captured===o.amount,'mismatch',409)
     const current=await get(o.token)
     ok(['reserved','paid'].includes(current.state)&&!current.needs_release,'reservation',409)
     await confirmPaid(db,o.order_id,'vipps')
     return state(o)
   }
   if(afterCapture)return state(o)
   const row=await reserve(o)
   if(row.state==='paid'||row.state==='rejected')return state(row)
   if(row.needs_release)return release(row)
   ok(row.state==='reserved','reservation',409)
   try{await api.capture(row.intent,row.amount)}
   catch(e){if(![400,409].includes(e.providerStatus))throw e}
   return settle(row,await api.get(row.intent),true)
 }
 async function resume(o,fromWebhook=false){
   valid(o)
   if(o.state==='rejected'||o.state==='paid'&&!fromWebhook)return {state:o.state}
   if(!o.intent)return !enabled||expired(o)?cancel(o):create(o)
   let result
   try{result=await api.get(o.intent)}
   catch(e){
     if(e.providerStatus!==404)throw e
     // The link is persisted before issuing the idempotent create call.
     // Repeating it recovers a connection loss on either side of that call.
     if(o.needs_release||expired(o)||!enabled){
       if(o.state!=='pending')throw e
       if(clock()-new Date(o.submitted).getTime()<15000)throw e
       return reject(o)
     }
     if(o.state!=='pending'||fromWebhook)throw e
     return create(o)
   }
   return settle(o,result)
 }
 async function webhook(req,raw){
   const e=await validateWalletEvent(req,raw,env,clock())
   if(!e)return
   const key=['vipps',e.reference,e.name,e.pspReference,String(e.success)].join(':')
   if((await db.query('select id from coco.events where id=$1',[key])).length)return
   const [o]=await db.query("select * from coco.orders where intent=$1 and channel='vipps'",[e.reference])
   if(!o||o.snapshot.vippsSimulated)return
   valid(o)
   ok(e.amount?.currency==='NOK'&&Number.isSafeInteger(e.amount.value)&&e.amount.value>=0&&e.amount.value<=o.amount,'mismatch',409)
   // A successful stop or refund may reach us while GET still reports the
   // previous state. Never capture as a side effect of that notification,
   // and let the provider retry until the change is visible.
   if(e.success&&(ended.has(e.name)||e.name==='CANCELLED'||e.name==='REFUNDED')){
     const result=await api.get(o.intent)
     const totals=validate(o,result)
     const observed=e.name==='REFUNDED'?totals.refunded>0&&totals.refunded>=e.amount.value:
       ended.has(result.state)||totals.cancelled===o.amount
     ok(observed,'pending',503)
     await settle(o,result)
   }else if(e.name!=='CREATED'){
     const result=await resume(o,true)
     // A callback may arrive just before the read API catches up. Do not
     // mark that event as processed until the provider can confirm it.
     if(e.success&&e.name==='CAPTURED')ok(result.state==='paid'||result.state==='rejected','pending',503)
     if(e.success&&e.name==='AUTHORIZED')ok(result.state!=='pending','pending',503)
   }
   await db.query('insert into coco.events(id) values($1) on conflict do nothing',[key])
 }
 async function recover(){
   const rows=await db.query(`with jobs as (
      select token from coco.orders where channel='vipps' and state in ('pending','reserved')
       and updated<now()-interval '30 seconds' order by updated limit 6 for update skip locked)
     update coco.orders o set updated=clock_timestamp() from jobs where jobs.token=o.token returning o.*`)
   await Promise.allSettled(rows.map(row=>resume(row)))
 }
 return {begin,resume,cancel,webhook,recover}
}
