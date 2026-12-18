import {quote,requireOK as ok,uuid} from './catalog.mjs'
import {confirmPaid} from './pickup.mjs'
import {digest} from './test-settings.mjs'
const key=s=>({idempotencyKey:s})
const equal=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([x],[y])=>x.localeCompare(y))):v)===JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([x],[y])=>x.localeCompare(y))):v)
export function orderStillAvailable(price,config,row){
  try{
    const fresh=price(config,row.snapshot.selection)
    return fresh.cents===row.amount&&equal(fresh.items,row.snapshot.items)&&
      fresh.location===row.snapshot.location&&fresh.truckName===row.snapshot.truckName
  }catch(e){if(!e.status)throw e;return false}
}
export function payments({db,env,stripe,online,get,store,connected,clock,windowOpen=()=>true,siteTest=false,price=quote,googlePay=()=>false}){
  const expired=o=>clock()-new Date(o.submitted).getTime()>15*60000
  const api=stripe?.paymentIntents
  // The public test checkout never gets a PaymentIntent client secret. Stripe
  // collects the wallet approval, and only the server can apply it to this order.
  const canUseGooglePay=pi=>siteTest&&googlePay()&&online&&pi.livemode===false&&
    pi.metadata?.coco_flow==='site_test'&&pi.capture_method==='manual'&&
    /^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY)&&['requires_payment_method','requires_confirmation'].includes(pi.status)
  const preview=amount=>siteTest&&googlePay()&&online&&/^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY)
    ?{pk:env.STRIPE_PUBLISHABLE_KEY,amount,currency:'nok'}:undefined
  const paymentStep=pi=>siteTest?{state:'pending',testCard:true,...(canUseGooglePay(pi)?
    {googlePay:preview(pi.amount)}:{})}:
    {state:'pending',secret:pi.client_secret}
  const valid=(o,pi)=>{
    ok(o&&o.channel==='stripe'&&o.intent===pi.id&&pi.metadata?.order_id===o.order_id&&pi.metadata.truck_id===o.truck&&pi.amount===o.amount&&pi.currency==='nok'&&pi.livemode===env.STRIPE_PUBLISHABLE_KEY.startsWith('pk_live_'),'mismatch',409)
  }
  async function begin(o){
    if(o.intent||o.state!=='pending')return resume(o)
    ok(online&&windowOpen()&&!expired(o),'closed',409)
    const pi=await api.create({amount:o.amount,currency:'nok',capture_method:'manual',payment_method_types:['card'],
      metadata:{order_id:o.order_id,truck_id:o.truck,...(siteTest?{coco_flow:'site_test'}:{})}},key('coco-'+o.order_id))
    const [linked]=await db.query("update coco.orders set intent=$2 where token=$1 and state='pending' and (intent is null or intent=$2) returning *",[o.token,pi.id])
    if(!linked)return resume(await get(o.token))
    valid(linked,pi)
    return paymentStep(pi)
  }
  async function confirmGooglePay(o,p){
    ok(siteTest&&googlePay()&&o&&p.cents===o.amount&&p.currency==='nok','mismatch',409)
    ok(typeof p.confirmation==='string'&&/^ctoken_[a-zA-Z0-9]{10,128}$/.test(p.confirmation),'walletToken')
    return confirmSite(o,p.confirmation)
  }
  async function confirmSite(o,confirmation){
    ok(siteTest&&online&&windowOpen()&&/^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY)&&
      /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY),'denied',403)
    ok(o?.intent&&o.channel==='stripe')
    if(o.state!=='pending'||expired(o))return resume(o)
    let pi=await api.retrieve(o.intent)
    valid(o,pi)
    ok(pi.livemode===false&&pi.metadata.coco_flow==='site_test','mode',403)
    if(['requires_payment_method','requires_confirmation'].includes(pi.status)){
      if(confirmation){
        ok(canUseGooglePay(pi),'mode',403)
        const ct=await stripe.confirmationTokens.retrieve(confirmation)
        const preview=ct.payment_method_preview,now=clock()
        ok(ct.id===confirmation&&ct.object==='confirmation_token'&&ct.livemode===false&&
           !ct.payment_intent&&!ct.setup_intent&&!ct.setup_future_usage&&!ct.return_url&&
           ct.expires_at*1000>now&&ct.created*1000>=now-300000&&ct.created*1000<=now+60000&&
           preview?.type==='card'&&preview.card?.wallet?.type==='google_pay','walletToken',409)
        // Reusing a token must only retry its original confirmation. Distinct
        // attempts still share a single manually captured Stripe intent.
        try{
          pi=await api.confirm(o.intent,{confirmation_token:confirmation,error_on_requires_action:true},
            key('test-google-'+o.order_id+'-'+await digest(confirmation)))
        }catch(e){
          if(e.type!=='StripeCardError')throw e
          return resume(await get(o.token))
        }
      }else pi=await api.confirm(o.intent,{payment_method:'pm_card_visa'},key('test-card-'+o.order_id))
      valid(o,pi)
    }
    // A signed success event is still the only way to release a ticket.
    await reconcile(pi)
    return {state:(await get(o.token)).state}
  }
  async function reconcile(pi){
    const [o]=await db.query('select * from coco.orders where intent=$1',[pi.id])
    valid(o,pi)
    const token=o.token
    if(o.state==='paid')return
    if(pi.status==='requires_capture'){
      const reserve=await db.tx(async q=>{
        const {config}=await store(q,true)
        const [row]=await q('select * from coco.orders where token=$1 for update',[token])
        if(row.state!=='pending')return row.state
        let allowed=online&&windowOpen()&&!expired(row)&&await connected(q,row.truck)
        if(allowed)allowed=orderStillAvailable(price,config,row)
        const state=allowed?'reserved':'rejected'
        await q('update coco.orders set state=$2,needs_release=$3,updated=now() where token=$1',[token,state,!allowed])
        return state
      })
      if(reserve==='rejected'){
        await api.cancel(pi.id,{},key('release-'+o.order_id))
        await db.query('update coco.orders set needs_release=false where token=$1',[token])
        return
      }
      if(reserve!=='reserved')return
      pi=await api.capture(pi.id,{},key('capture-'+o.order_id))
      valid(o,pi)
    }
    // Capture responses and browser redirects cannot release food. Only the
    // verified success event below may issue a paid Stripe ticket.
    if(pi.status==='canceled'){
      await db.query("update coco.orders set state='rejected',needs_release=false where token=$1 and state!='paid'",[token])
    }
  }
  async function recordFee(intent){
    const [row]=await db.query("select * from coco.orders where intent=$1 and state='paid' and stripe_fee is null",[intent])
    if(!row)return
    const pi=await api.retrieve(intent,{expand:['latest_charge.balance_transaction']})
    valid(row,pi)
    const fee=pi.latest_charge?.balance_transaction
    if(fee?.currency==='nok'&&Number.isInteger(fee.fee))
      await db.query('update coco.orders set stripe_fee=$1 where intent=$2',[fee.fee,intent])
  }
  async function resume(o){
    ok(o&&o.channel==='stripe')
    if(['paid','rejected'].includes(o.state))return {state:o.state}
    if(!o.intent)return expired(o)?cancel(o):begin(o)
    const pi=await api.retrieve(o.intent)
    valid(o,pi)
    if(['requires_payment_method','requires_confirmation','requires_action'].includes(pi.status)){
      if(expired(o)||!online||!windowOpen())return cancel(o)
      return paymentStep(pi)
    }
    await reconcile(pi)
    return {state:(await get(o.token)).state}
  }
  async function cancel(o){
    ok(o&&o.channel==='stripe')
    if(o.state!=='pending')return {state:o.state}
    if(o.intent){
      const pi=await api.retrieve(o.intent)
      valid(o,pi)
      if(!['requires_payment_method','requires_confirmation','requires_action','canceled'].includes(pi.status)){
        await reconcile(pi);return {state:(await get(o.token)).state}
      }
      if(pi.status!=='canceled')await api.cancel(o.intent,{},key('release-'+o.order_id))
    }
    await db.query("update coco.orders set state='rejected' where token=$1 and state='pending'",[o.token])
    return {state:(await get(o.token)).state}
  }
  async function updateRefund(r){
    await db.tx(async q=>{
      const [o]=await q('select * from coco.orders where intent=$1 for update',[r.payment_intent])
      if(!o)return
      ok(r.currency==='nok'&&Number.isInteger(r.amount))
      await q(`insert into coco.refunds(id,num,amount,sid,state,actor) values ($1,$2,$3,$4,$5,'Stripe')
        on conflict(id) do update set sid=$4,state=$5 where coco.refunds.num=$2 and coco.refunds.amount=$3`,
        [uuid(r.metadata?.request)?r.metadata.request:((await q('select id from coco.refunds where sid=$1',[r.id]))[0]?.id||crypto.randomUUID()),o.num,r.amount,r.id,r.status])
      await q(`update coco.orders set refunded=r.total,stage=case when amount=r.total and stage<3 then 4 else stage end
        from (select coalesce(sum(amount),0)::integer total from coco.refunds where num=$1 and state='succeeded') r where num=$1`,[o.num])
    })
  }
  async function refund(p,actor){
    ok(stripe&&uuid(p.id)&&Number.isInteger(p.cents)&&p.cents>0)
    const order=await db.tx(async q=>{
      const [o]=await q("select * from coco.orders where num=$1 and channel='stripe' and state='paid' for update",[p.num])
      ok(o)
      const [prior]=await q('select * from coco.refunds where id=$1',[p.id])
      if(prior){ok(prior.num===p.num&&prior.amount===p.cents);return o}
      const [row]=await q("select coalesce(sum(amount),0)::int as used from coco.refunds where num=$1 and state not in ('failed','canceled')",[p.num])
      ok(row.used+p.cents<=o.amount,'refund',409)
      await q('insert into coco.refunds(id,num,actor,amount) values($1,$2,$3,$4)',[p.id,p.num,actor,p.cents])
      return o
    })
    const r=await stripe.refunds.create({payment_intent:order.intent,amount:p.cents,metadata:{request:p.id}},key('refund-'+p.id))
    await updateRefund(r)
    return {state:r.status}
  }
  async function webhook(raw,sig){
    let event
    try{event=await stripe.webhooks.constructEventAsync(raw,sig,env.STRIPE_WEBHOOK_SECRET)}
    catch{ok(false,'signature',400)}
    ok(!event.account||event.account===env.STRIPE_ACCOUNT,'account',403)
    if(siteTest)ok(event.livemode===false&&event.data?.object?.livemode===false,'mode',403)
    if((await db.query('select id from coco.events where id=$1',[event.id])).length)return
    const x=event.data.object
    if(event.type.startsWith('payment_intent.')&&uuid(x.metadata?.order_id)){
      const [o]=await db.query('select * from coco.orders where order_id=$1',[x.metadata.order_id])
      if(o){
        valid(o,x)
        if(event.type==='payment_intent.succeeded'){
          ok(x.status==='succeeded'&&x.amount_received===o.amount,'mismatch',409)
          ok(o.state==='reserved'||o.state==='paid','reservation',409)
          await confirmPaid(db,o.order_id)
        }else if(o.state!=='paid')await reconcile(await api.retrieve(x.id))
      }
    }
    if(event.type.startsWith('refund.'))await updateRefund(await stripe.refunds.retrieve(x.id))
    if(event.type==='charge.updated'&&x.payment_intent)await recordFee(x.payment_intent)
    // Fee reporting is independent of the paid transition. The worker catches up.
    await db.query('insert into coco.events(id) values($1) on conflict do nothing',[event.id])
  }
  async function recover(){
    if(!stripe)return
    const releases=await db.query("select intent from coco.orders where needs_release=true and channel='stripe' limit 10")
    for(const r of releases)try{await reconcile(await api.retrieve(r.intent))}catch{console.warn('COCO: authorization release pending')}
    const orders=await db.query(`select * from coco.orders where channel='stripe' and state in ('pending','reserved') and
      (state='reserved' or submitted<now()-interval '15 minutes') order by submitted limit 10`)
    for(const o of orders)try{
      const result=await resume(o)
      if(result.state==='reserved'&&clock()-new Date(o.updated).getTime()>60000)
        console.warn('COCO: waiting for signed payment success')
    }catch{console.warn('COCO: Stripe reconciliation pending')}
    const fees=await db.query("select intent from coco.orders where state='paid' and stripe_fee is null and channel='stripe' and paid between now()-interval '1 day' and now()-interval '1 minute' order by paid desc limit 5")
    for(const o of fees)try{await recordFee(o.intent)}catch{console.warn('COCO: fee unavailable')}
  }
  return {begin,resume,cancel,webhook,recover,refund,confirmTest:o=>confirmSite(o),confirmGooglePay,preview}
}
