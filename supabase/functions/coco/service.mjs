import {initial, validate, quote, demoQuote, openTruck, requireOK as ok, uuid} from './catalog.mjs'
import {rehearsals,ticket as demoTicket} from './demo.mjs'
import {messages} from './sms.mjs'
import {shopAddress} from './site.mjs'
import {payments} from './payments.mjs'
import {ticketTools,withPrep} from './ticket-tools.mjs'
import {cashDesk} from './cash.mjs'
import {testDomain} from './google-pay.mjs'
import {digest} from './test-settings.mjs'
import {walletOrders} from './vipps-orders.mjs'
import {reportEnabled,reportSummary,marketWeek,recentReports,openReport,pendingRequests,queueRequest,cancelRequest} from './reports.mjs'
import {markets,marketActions} from './markets.mjs'
import {readDesk,marketHead} from './desk.mjs'
import {ledgerPage,saveEntry} from './ledger.mjs'
import {shift,editLog,persistConfig,undoConfig} from './shift.mjs'
import {allocatePickup,receiptWithQueue,laneWindow,locatePickup} from './pickup.mjs'
import {parsePhoneNumberFromString} from 'libphonenumber-js/max'

export function mobileNumber(raw){
  ok(typeof raw==='string'&&raw.length<40&&/^[+0-9 ().-]+$/.test(raw),'phone')
  const n=parsePhoneNumberFromString(raw.trim(),{defaultCountry:'NO',extract:false})
  ok(n?.isValid()&&['MOBILE','FIXED_LINE_OR_MOBILE'].includes(n.getType()),'phone')
  return n.number
}

export const stamp=d=>d?new Date(d).toISOString():null
export function ticket(o){
  const {selection,receiptHome,kitchen,...details}=o.snapshot
  return {num:o.num,pickup:o.pickup_num,truck:o.truck,status:kitchen?.removed?4:o.stage,...(kitchen?.removed?{removed:true}:{}),...details,amount:o.amount/100,smsIssue:!!o.sms_issue,
    created:stamp(o.paid),ready:stamp(o.ready),currency:'NOK',name:o.guest,channel:o.channel,refunded:o.refunded/100}
}
export function service({db,env,stripe,send,identity,marketTransport,readPlaces,clock=()=>Date.now(),testProfile}){
  const one=async (sql,params=[])=>(await db.query(sql,params))[0]
  const get=async token=>{ok(uuid(token));return one('select * from coco.orders where token=$1',[token])}
  const owner=(env.OWNER_EMAIL||'').trim().toLowerCase()
  // Only the isolated test function supplies a profile. It never accepts
  // live keys, and the public sales-host check remains unchanged.
  if(testProfile)ok(testProfile.isolated===true&&(!stripe||/^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY)&&/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY)),'mode')
  const address=testProfile?.home||shopAddress(env)
  const siteTest=testProfile?.site===true
  const finance=siteTest?testProfile.finance:db.query
  const price=siteTest?(config,p)=>{
    ok(Array.isArray(p.items)&&p.items.length<=50&&p.items.every(i=>i?.qty<=99)&&
      JSON.stringify(p.items).length<=24000,'size',413)
    return {...demoQuote(config,p),siteTest:true}
  }:quote
  const stripeOnline=!!(address&&stripe&&env.STRIPE_WEBHOOK_SECRET&&/^pk_(test|live)_[a-zA-Z0-9]+$/.test(env.STRIPE_PUBLISHABLE_KEY||'')&&env.STRIPE_ACCOUNT&&env.PAYMENTS_ENABLED==='true')
  const walletEnabled=!!(siteTest&&address&&testProfile.wallet&&testProfile.walletEnabled)
  const simulateVipps=!!(siteTest&&address&&testProfile.simulateVipps&&!testProfile.wallet&&testProfile.open())
  const domain=siteTest&&stripeOnline?testProfile.domain:null
  const googlePay=()=>domain?.state()==='active'
  const demo=!testProfile&&env.BROWSE_DRAFT_MENU==='true'&&env.PAYMENTS_ENABLED!=='true'
  const demoOrders=demo&&env.DEMO_ORDERS_ENABLED==='true'
  // The D storefront rehearses a handoff. A sales host must opt in explicitly.
  const cashEnabled=siteTest?testProfile.open()&&env.COCO_TEST_CASH!=='off':
    !!(address&&!testProfile&&!demo&&env.COCO_CASH_ENABLED==='true')
  const online=stripeOnline||walletEnabled||cashEnabled||simulateVipps
  async function access(bearer){
    if(!bearer)return {}
    const actor=(await identity(bearer))?.toLowerCase()
    ok(actor,'session',401)
    if(actor===owner)return {actor,role:'owner'}
    // Check membership on every command, even when the verified identity is cached.
    const member=await one(`select truck from coco.staff where email=$1 and (truck is null or exists (
      select 1 from coco.store s, jsonb_array_elements(s.config->'trucks') t
      where t->>'id'=truck and not coalesce((t->>'archived')::boolean,false)
      and not coalesce((t->>'draft')::boolean,false)))`,[actor])
    if(!member)return {actor,role:null}
    return member.truck===null?{actor,role:'manager'}:{actor,role:'kitchen',truck:member.truck}
  }
  const store=async(q=db.query,lock=false)=>{
    const [row]=await q('select * from coco.store where id'+(lock?' for update':''))
    return row
  }
  const practice=rehearsals(db,store)
  const tools=ticketTools(db,siteTest)
  // Only authenticated staff see these summaries. Match the internal order id,
  // never the daily, per-truck number printed on the customer's receipt.
  async function pickupMessages(truck=null){
    const rows=await db.query(`select o.num,o.pickup_num as pickup,o.truck,o.stage as status,o.ready,
        case when o.stage=3 and (b.state is null or b.state='queued') then 'skipped'
             else b.state end as pickup_sms
      from coco.orders o left join coco.outbox b on b.num=o.num and b.kind='ready'
      where o.state='paid' and o.stage in (2,3) and o.ready is not null and o.paid>=now()-interval '24 hours'
        and ($1::text is null or o.truck=$1)
        and (b.state is not null or (o.stage=3 and o.contact is not null and o.consent is not null))
      order by o.ready desc,o.num desc limit 8`,[truck])
    return rows.map(({pickup_sms,...row})=>({...row,pickupSms:pickup_sms,...(siteTest?{siteTest:true}:{})}))
  }
  async function dashboard(includeReports=true){
    const stats=await shift(finance)
    if(includeReports&&reportEnabled(env))stats.research=await reportSummary(db.query)
    if(siteTest){
      const [current]=await db.query(`select count(*)::int as active,count(*) filter(where stage<2 and
        paid+coalesce((snapshot->>'eta')::int,15)*interval '1 minute'<now())::int as late
        from coco.orders where state='paid' and stage<3`)
      const old=await practice.counts()
      stats.testQueue={active:current.active+old.active,late:current.late+old.late}
    }
    if(demoOrders)stats.demoQueue=await practice.counts()
    else stats.pickupMessages=await pickupMessages()
    return stats
  }
  async function connected(q,id){
    // A simulated order can wait for the tester to open Order Mode on the
    // same handset. Real food still requires the kitchen heartbeat.
    if(siteTest)return true
    return !!(await q("select truck from coco.presence where truck=$1 and seen>now()-interval '75 seconds'",[id]))[0]
  }
  const sms=messages({db,env,send,home:address,formatTest:testProfile?.formatMessage})
  const cash=cashDesk({db,store,price,siteTest,enabled:cashEnabled,clock,ticket})
  const research=markets({db,env,store,request:marketTransport})
  const pay=payments({db,env,stripe,online:stripeOnline,get,store,connected,clock,windowOpen:testProfile?.open,siteTest,price,googlePay})
  const wallet=siteTest&&testProfile.wallet?walletOrders({db,env,api:testProfile.wallet,home:address,enabled:walletEnabled,price,store,get,clock}):null
  async function init(){
    if(siteTest)return
    // Bind serialized JSON as text so Postgres.js does not stringify it again.
    await db.query('insert into coco.store(config) values ($1::text::jsonb) on conflict do nothing',[JSON.stringify(testProfile?.menu||initial)])
  }
  // jsonb can reorder fields. Compare the choices in kitchen order and
  // normalize omitted optional fields, ignoring all client-supplied prices.
  const selectionKey=items=>Array.isArray(items)?JSON.stringify(items.map(i=>
    [i?.id,i?.qty,i?.note??'',i?.omit??[],i?.extras??[]])):null
  async function submit(p,channel,actor){
    const counter=!!actor
    const simulated=!counter&&channel==='vipps'&&p.payment==='vipps-sim'
    const webWallet=!counter&&channel==='vipps'&&!simulated
    if(simulated)ok(simulateVipps&&p.siteTest===true,'vippsOff',409)
    const atTruck=!counter&&channel==='cash'
    if(atTruck)ok(cashEnabled,'closed',409)
    if(webWallet)ok(walletEnabled,'vippsOff',409)
    ok(uuid(p.token)&&(atTruck||['terminal','vipps','stripe'].includes(channel)))
    ok(typeof (p.name??'')==='string'&&(p.name||'').length<=40)
    const name=(p.name||'').trim()
    if(!counter)ok(name.length&&/\p{L}/u.test(name)&&!/[\u0000-\u001f]/.test(name),'name')
    const mobile=counter&&!p.phone?null:mobileNumber(p.phone)
    const webOnly=!counter&&!testProfile&&p.webOnly===true&&p.consent===false
    if(siteTest){
      ok(!counter&&p.siteTest===true&&typeof p.consent==='boolean','mode',409)
      if(p.consent)ok(sms.enabled&&await testProfile.recipient(mobile),'sms_unavailable',400)
    }else{
      ok(p.siteTest!==true,'mode',409)
      if(mobile&&sms.enabled)ok(p.consent===true||webOnly,'consent')
    }
    // Testers who choose web-only tracking still exercise validation. Do
    // not retain their number or send it to the payment provider.
    const phone=webOnly||(siteTest&&!p.consent)?null:mobile
    const row=await db.tx(async q=>{
      const {config,rev}=await store(q,true)
      const [prior]=await q('select * from coco.orders where token=$1',[p.token])
      if(prior){
        const previous=selectionKey(prior.snapshot.selection?.items)
        ok(previous&&previous===selectionKey(p.items)&&prior.channel===channel&&prior.truck===p.truck&&
          !!prior.snapshot.vippsSimulated===simulated&&
          prior.amount===p.cents&&prior.guest===name&&prior.contact===phone,'changed',409)
        return prior
      }
      if(testProfile){
        ok(!counter&&(webWallet||testProfile.open()),'closed',409)
        if(!siteTest)ok(!(await q('select 1 from coco.orders limit 1')).length,'used',409)
      }
      ok(rev===p.rev,'changed',409)
      if(!counter)ok((atTruck||webWallet||simulated||stripeOnline)&&await connected(q,p.truck),'closed',409)
      const snapshot=price(config,p)
      if(simulated)snapshot.vippsSimulated=true
      if(siteTest&&testProfile.custom)snapshot.receiptHome=address
      // Keep original selections for the check at authorization. Never consume the client's unit prices.
      snapshot.selection={items:p.items.map(({id,qty,note,omit,extras})=>({id,qty,note,omit,extras})),truck:p.truck,cents:snapshot.cents}
      const pickup=counter||atTruck?await allocatePickup(q,p.truck,siteTest):null
      const [o]=await q(`insert into coco.orders(token,truck,channel,amount,state,num,paid,updated,snapshot,guest,contact,consent,locale,pickup_day,pickup_num)
        values ($1,$2,$3,$4,$5,case when $6 then nextval('coco.pickup') end,
        case when $6 then now() end,now(),$7::text::jsonb,$8,$9,case when $11 then now() end,$10,$12,$13) returning *`,
        [p.token,p.truck,channel,snapshot.cents,counter?'paid':'pending',counter,JSON.stringify(snapshot),name,phone,['nb','en','fa'].includes(p.lang)?p.lang:'nb',
         !!(phone&&sms.enabled&&p.consent===true),pickup?.day??null,pickup?.number??null])
      if(simulated){
        // Only the isolated D ledger permits this transition. Reserve its
        // local reference and enqueue the receipt in the same transaction.
        const number=await allocatePickup(q,o.truck,true)
        const [paid]=await q(`update coco.orders set state='paid',paid=now(),num=nextval('coco.pickup'),pickup_day=$2,pickup_num=$3,
          intent='coco-test-'||order_id::text where token=$1 and state='pending' and channel='vipps'
          and snapshot @> '{"siteTest":true,"vippsSimulated":true}'::jsonb returning *`,[o.token,number.day,number.number])
        ok(paid,'mode',409)
        if(paid.contact&&paid.consent)await q("insert into coco.outbox(num,kind,due) values($1,'receipt',now()) on conflict do nothing",[paid.num])
        return paid
      }
      if(counter)await q("insert into coco.audit(actor,action,subject) values($1,'counter',$2)",[actor,String(o.num)])
      return o
    })
    if(simulated)return {state:row.state,vippsSimulated:true}
    return counter?ticket(row):atTruck?cash.status(row):webWallet?wallet.begin(row):pay.begin(row)
  }
  async function move(p,actor,truck){
    ok(Number.isInteger(p.num)&&p.num>0&&Number.isInteger(p.from)&&p.from>=0&&p.from<=3&&Number.isSafeInteger(p.revision??0)&&Number.isInteger(p.status)&&Math.abs(p.status-p.from)===1&&p.status>=0&&p.status<=3)
    return db.tx(async q=>{
      const [o]=await q(`update coco.orders set stage=$3, updated=now(),
        ready=case when $3=2 and $2=1 then now() when $3<2 then null else ready end
        where num=$1 and stage=$2 and state='paid' and ($4::text is null or truck=$4)
        and coalesce((snapshot->'kitchen'->>'revision')::int,0)=$5 and snapshot->'kitchen'->>'removed' is distinct from 'true'
        and ($3>$2 or updated>=now()-interval '10 seconds') returning *`,[p.num,p.from,p.status,truck,p.revision??0])
      ok(o,'stale',409)
      await q(siteTest?"insert into coco_site_test.audit(actor,action,subject) values ($1,$2,$3)":
        "insert into coco.audit(actor,action,subject) values ($1,$2,$3)",[actor,'stage '+p.status,String(p.num)])
      if(p.status===2&&o.contact&&o.consent&&p.from===1)
        await q("insert into coco.outbox(num,kind,due) values ($1,'ready',now()) on conflict do nothing",[o.num])
      if(p.status!==2)await q("delete from coco.outbox where num=$1 and kind='ready' and state='queued' and attempts=0",[o.num])
      return true
    })
  }
  const publishable=env.GOOGLE_ENABLED==='true'&&/^sb_publishable_[\w-]{20,}$/.test(env.COCO_PUBLISHABLE_KEY||'')?env.COCO_PUBLISHABLE_KEY:undefined
  async function command(action,p={},bearer){
    ok(p&&typeof p==='object'&&!Array.isArray(p))
    if(domain&&['catalog','checkout','resume','googlePayTest'].includes(action)&&!['vipps','vipps-sim'].includes(p.payment))await domain.read()
    if(action==='client')return {publishable}
    if(action==='demoOrder'){ok(demoOrders,'closed',409);return practice.create(p)}
    if(p.demo===true){
      ok(demoOrders||siteTest,'closed',409)
      if(action==='track')return practice.track(p,siteTest)
      if(action==='board'&&!Array.isArray(p.pages))return practice.board()
      if(action==='board')return laneWindow(db.query,{demo:true,board:true,pages:p.pages,truck:p.station})
      ok(['queue','move','ticketChange','removedTickets'].includes(action))
    }
    if(action==='board'){
      if(Array.isArray(p.pages))return laneWindow(db.query,{siteTest,board:true,pages:p.pages,truck:p.station})
      const rows=await db.query("select pickup_num as num,stage as status,truck from coco.orders where state='paid' and stage<3 order by paid,num")
      return siteTest?[...await practice.board(),...rows.map(o=>({...o,siteTest:true}))]:rows
    }
    if(action==='quote'){
      const {config,rev}=await store()
      ok(rev===p.rev,'changed',409)
      ok(online&&await connected(db.query,p.truck),'closed',409)
      const {cents,vatCents,netCents}=price(config,p)
      // Device readiness can be checked against a real quote without
      // creating an order, intent, customer record or messaging job.
      if(p.walletPreview===true&&domain&&await domain.read()==='active'){
        return {cents,vatCents,netCents,googlePay:pay.preview(cents)}
      }
      return {cents,vatCents,netCents}
    }
    if(action==='track'){
      ok(uuid(p.token))
      const o=p.withQueue===true?await receiptWithQueue(db.query,p.token,{siteTest,page:p.queuePage}):await get(p.token)
      ok(o,'missing',404)
      if(o.state==='paid')return {...ticket(o),smsOptIn:!!(o.contact&&o.consent),
        ...(o.kitchen_stale?{kitchenStale:true}:{}),
        ...(o.public_queue?{queue:o.public_queue}:{}),...(o.queue_window?{queueWindow:o.queue_window}:{})}
      return o.channel==='cash'?cash.status(o):{state:o.state}
    }
    if(action==='noSMS'){
      ok(uuid(p.token));await db.query('update coco.orders set contact=null where token=$1',[p.token]);return true
    }
    if(action==='checkout'){
      if(p.payment==='vipps-sim')return submit(p,'vipps')
      ok(p.payment===undefined||['stripe','vipps','cash'].includes(p.payment),'method')
      return submit(p,p.payment||'stripe')
    }
    if(action==='confirmTest'){
      ok(siteTest&&p.siteTest===true,'denied',403)
      return pay.confirmTest(await get(p.token))
    }
    if(action==='googlePayTest'){
      ok(googlePay()&&p.siteTest===true,'denied',403)
      return pay.confirmGooglePay(await get(p.token),p)
    }
    if(action==='cancel'||action==='resume'){
      const row=await get(p.token)
      ok(row)
      if(row.channel==='cash')return action==='cancel'?cash.cancel(p.token):cash.status(row)
      if(row.channel==='vipps'&&siteTest){
        if(row.snapshot.vippsSimulated)return {state:row.state,vippsSimulated:true}
        ok(wallet,'vippsOff',503)
        return wallet[action](row)
      }
      ok(stripe,'unavailable',503)
      return pay[action](row)
    }
    if(action==='book'){
      ok(uuid(p.id)&&typeof p.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)&&/^\d{4}-\d\d-\d\d$/.test(p.date))
      const data={status:'new'}
      for(const f of ['name','email','event','truck','location','date','start','phone','notes','guests','duration']){
        ok(typeof (p[f]??'')==='string'&&(p[f]||'').length<=500)
        data[f]=p[f]||''
      }
      ok(data.name&&data.location&&data.event&&Number(data.guests)>0)
      await db.query("insert into coco.records(id,kind,data) values($1,'booking',$2::text::jsonb) on conflict do nothing",[p.id,JSON.stringify(data)])
      return true
    }
    const {role,actor,truck=null}=await access(bearer)
    if(action==='catalog'){
      const {rev,config}=await store()
      const present=await db.query("select truck from coco.presence where seen>now()-interval '75 seconds'")
      const candidates=siteTest?config.trucks.map(v=>v.id):present.map(p=>p.truck)
      const selling=online?candidates.filter(id=>{
        const vehicle=openTruck(config,id)
        return vehicle&&(siteTest||vehicle.location)&&config.menu.some(m=>m.truck===id&&(siteTest||m.verified)&&!m.sold&&!m.hidden)&&(!truck||truck===id)
      }):[]
      if(role==='kitchen'){
        config.trucks=config.trucks.filter(t=>t.id===truck)
        config.menu=config.menu.filter(m=>m.truck===truck&&!m.hidden)
        config.pause=config.pause.filter(id=>id===truck)
        config.stops=config.stops.filter(s=>s.truck===truck)
      }else if(!role){
        config.trucks=config.trucks.filter(t=>!t.draft&&!t.archived)
        config.menu=config.menu.filter(m=>!m.hidden&&(m.verified===true||demo||siteTest)&&config.trucks.some(t=>t.id===m.truck))
      }
      // Send images only when the menu has changed, even during busy service.
      const open=config.trucks.filter(t=>openTruck(config,t.id)).map(t=>t.id)
      return {role,truck,rev,selling,open,online,demoOrders,
        ...(role&&(!testProfile||siteTest)?{orderTools:true}:{}),
        stations:role==='owner'||role==='manager'?present.map(p=>p.truck):undefined,
        salesSite:address,cash:cashEnabled,
        ...(siteTest||cashEnabled?{paymentMethods:[...(stripeOnline?['stripe']:[]),...(walletEnabled?['vipps']:simulateVipps?['vipps-sim']:[]),...(cashEnabled?['cash']:[])]}:{}),
        ...(siteTest?{siteTest:true,googlePay:googlePay(),
          ...(domain&&role==='owner'?{googlePayDomain:domain.state()}:{}),
          ...(role==='owner'?{vippsTest:walletEnabled?'enabled':simulateVipps?'simulated':wallet?'configured':'missing'}:{})}:{}),
        publishable:p.staff===true?publishable:undefined,demo,sms:sms.enabled,google:env.GOOGLE_ENABLED==='true',pk:stripeOnline&&!siteTest?env.STRIPE_PUBLISHABLE_KEY:null,
        config:p.rev===rev&&p.role===(role||null)&&(p.truck??null)===truck?undefined:{...config,live:true}}
    }
    ok(role,'denied',403)
    if(action==='registerGooglePayTest'){
      ok(role==='owner'&&domain&&p.siteTest===true&&p.domain===testDomain&&
        address==='https://'+testDomain+'/street-duo/'&&testProfile.open(),'denied',403)
      return {status:await domain.register()}
    }
    if(action==='membership')return {role,truck}
    if(siteTest)ok(!['refund','counter'].includes(action),'closed',409)
    if(role==='kitchen')ok(['queue','move','counter','confirmCash','dismissCash','ticketChange','availability'].includes(action),'denied',403)
    if(['ticketChange','removedTickets','clearStation','dismissCash'].includes(action)){
      ok(!testProfile||siteTest,'denied',403)
      if(action==='dismissCash')return cash.dismiss(p,actor,truck)
      const staff={role,actor,truck}
      if(action==='removedTickets')return tools.removed(p,staff)
      if(action==='clearStation')return tools.clear(p,staff)
      return tools.change(p,staff)
    }
    if(action==='marketReport')return openReport(db,p.id)
    if(action==='requestResearch')return queueRequest(db,env,p,readPlaces)
    if(action==='cancelResearch')return cancelRequest(db,p.id)
    if(action==='olderReports'){ok(uuid(p.before));return recentReports(db,p.before)}
    if(action==='marketFeed'){
      const head=await marketHead(db.query)
      const requests=await pendingRequests(db.query)
      if(!p.force&&(p.version===undefined||p.version===head.version)&&(head?.id||null)===(p.since||null)&&requests.map(r=>r.id).join(',')===(p.pending||''))return {unchanged:true}
      const reports=await recentReports(db)
      const records=await db.query("select * from coco.records where kind='market' order by changed desc")
      return {records,leads:await research.leads(records,{index:p.marketIndex===true}),reports,requests,connected:reportEnabled(env),marketVersion:head.version,marketWeek:await marketWeek(db.query)}
    }
    if(marketActions.has(action))return research.command(action,p,actor,role)
    switch(action){
      case 'queue':{
        const scope=truck||(p.station&&p.station!=='both'?p.station:null)
        if(p.findPickup!==undefined){
          ok(Number.isInteger(p.findPickup)&&p.findPickup>=1&&p.findPickup<=2147483647)
          ok(!truck||!p.station||p.station===truck||p.station==='both','denied',403)
          return {matches:await locatePickup(db.query,{truck:scope,siteTest,demo:p.demo===true,pickup:p.findPickup})}
        }
        if(p.demo===true&&!Array.isArray(p.pages))return practice.queue(truck)
        if(p.station&&!p.demo){
          ok(!truck||p.station===truck||p.station==='both','denied',403)
          // A kitchen refresh needs only the published truck IDs. Keep the
          // menu and photos in Postgres. Skip recently seen rows before
          // taking locks, retaining the conflict guard for concurrent iPads.
          await db.query(`insert into coco.presence(truck)
            select v.id from coco.store s
            cross join lateral jsonb_to_recordset(s.config->'trucks') as v(id text, archived boolean, draft boolean)
            where s.id and v.archived is not true and v.draft is not true
              and ($1::text is null or v.id=$1)
              and not exists (select 1 from coco.presence p where p.truck=v.id and p.seen>=now()-interval '12 seconds')
            order by v.id
            on conflict(truck) do update set seen=now() where coco.presence.seen<now()-interval '12 seconds'`,[scope])
        }
        const batch=Array.isArray(p.pages)?await laneWindow(db.query,{truck:scope,siteTest,demo:p.demo===true,pages:p.pages}):null
        const orders=batch?batch.rows:await db.query(`select o.*,b.state as message_state
          from coco.orders o left join coco.outbox b on b.num=o.num
            and b.kind=case when o.stage=2 then 'ready' else 'receipt' end
          where o.state='paid' and o.stage<3 and ($1::text is null or o.truck=$1) order by o.paid,o.num`,[truck])
        const tickets=orders.map(o=>{
          if(o.rehearsal)return withPrep(demoTicket({...o,number:o.pickup_num,created:o.paid}),o)
          const row=ticket({...o,sms_issue:['failed','undelivered','unknown'].includes(o.message_state)})
          if(o.stage===2&&o.message_state)row.pickupSms=o.message_state
          return withPrep(row,o)
        })
        const waiting=p.withCash===true?{cashWaiting:cashEnabled&&!p.demo?await cash.waiting(scope):[]}:{}
        if(batch){
          const result={tickets,lanes:batch.lanes,pickupMessages:p.withPickupSms&&!p.demo?await pickupMessages(scope):[],...waiting}
          // Membership, presence and the data are always checked. Compare
          // everything the cook can see, including unpaid requests and SMS.
          if(typeof p.queueTag!=='string'||!(tickets.length||result.pickupMessages.length||result.cashWaiting?.length))return result
          const queueTag=await digest(JSON.stringify([scope,siteTest,p.demo===true,result]))
          return p.queueTag===queueTag?{unchanged:true}:{...result,queueTag}
        }
        if(siteTest)tickets.unshift(...await practice.queue(truck))
        // Older clients and voice commands still expect the original array.
        if(p.withPickupSms!==true&&p.withCash!==true)return tickets
        return {tickets,pickupMessages:p.withPickupSms?await pickupMessages(scope):[],...waiting}
      }
      case 'confirmCash':return cash.confirm(p,actor,truck)
      case 'counter':
        ok(!demoOrders,'closed',409)
        ok(!truck||p.truck===truck,'denied',403)
        ok(['terminal','vipps'].includes(p.channel));return submit(p,p.channel,actor)
      case 'move':return p.demo===true?practice.move(p,truck):move(p,actor,truck)
      case 'availability':{
        ok(role==='kitchen'&&p.truck===truck,'denied',403)
        ok(typeof p.paused==='boolean'&&(p.eta===null||Number.isInteger(p.eta)&&p.eta>=1&&p.eta<=180)&&Array.isArray(p.sold))
        return db.tx(async q=>{
          const {rev,config}=await store(q,true)
          ok(rev===p.rev,'refresh',409)
          const vehicle=config.trucks.find(t=>t.id===truck&&!t.draft&&!t.archived)
          ok(vehicle,'denied',403)
          const items=config.menu.filter(m=>m.truck===truck&&!m.hidden)
          ok(p.sold.length<=items.length&&p.sold.every(id=>items.some(m=>m.id===id)),'denied',403)
          const before=structuredClone(config)
          if(p.eta===null)delete vehicle.eta
          else vehicle.eta=p.eta
          config.pause=config.pause.filter(id=>id!==truck)
          if(p.paused)config.pause.push(truck)
          for(const item of items)item.sold=p.sold.includes(item.id)
          return persistConfig(q,{rev,config:before},config,actor,'kitchen')
        })
      }
      case 'history':return editLog(db.query,p.before)
      case 'shift':return dashboard(p.overview!==false)
      case 'config':
      case 'undoConfig':{
        return db.tx(async q=>{
          const prior=await store(q,true)
          ok(prior.rev===p.rev,'refresh',409)
          if(action==='undoConfig'){
            const restored=await undoConfig(q,prior.config,p.target)
            return persistConfig(q,prior,restored,actor,'undo',p.target)
          }
          const {menu,trucks,stops,currency,eta,pause,copy}=p.config
          const data=validate({menu,trucks,stops,currency,eta,pause,...(copy?{copy}:{})})
          return persistConfig(q,prior,data,actor,p.source==='voice'?'voice':'manual')
        })
      }
      case 'save':{
        if(p.kind==='market')return research.command('marketSave',p,actor,role)
        if(p.kind==='profile')return research.command('profileSave',p,actor,role)
        ok(['booking','entry'].includes(p.kind)&&uuid(p.id))
        if(p.kind==='entry')return saveEntry(db,p)
        const result=await one(`insert into coco.records(id,kind,data) values($1,$2,$3::text::jsonb)
          on conflict(id) do update set data=excluded.data,changed=now() where coco.records.kind=$2 and
          date_trunc('milliseconds',coco.records.changed)=$4::timestamptz returning id`,[p.id,p.kind,JSON.stringify(p.data),p.changed||null])
        ok(result,'stale',409);return true
      }
      case 'ledgerPage':return ledgerPage(finance,p)
      case 'desk':return readDesk(p,{role,db,env,finance,research,dashboard,practice:siteTest||demoOrders?practice:null})
      case 'staff':{
        ok(role==='owner','denied',403)
        const email=String(p.email).trim().toLowerCase()
        ok(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<255&&email!==owner)
        return db.tx(async q=>{
          if(p.remove===true)await q('delete from coco.staff where email=$1',[email])
          else{
            ok(p.role==='manager'||p.role==='kitchen')
            if(p.role==='kitchen'){
              const {config}=await store(q,true)
              ok(config.trucks.some(t=>t.id===p.truck&&!t.draft&&!t.archived))
            }else ok(p.truck==null)
            const added=await q('insert into coco.staff(email,truck) values ($1,$2) on conflict do nothing returning email',[email,p.truck??null])
            ok(added.length,'existing',409)
          }
          await q('insert into coco.audit(actor,action,subject) values($1,$2,$3)',[actor,p.remove===true?'remove':'invite '+p.role+(p.truck?' '+p.truck:''),email])
          return true
        })
      }
      case 'refund':ok(role==='owner','denied',403);return pay.refund(p,actor)
      default:ok(false,'unknown')
    }
  }
  let running=false,repeat=false,lastSweep=0
  async function work(){
    if(running){repeat=true;return}
    running=true
    try{
      do{
        repeat=false
        await sms.drain()
      }while(repeat)
      if(clock()-lastSweep>30000){
        if(!testProfile||siteTest)await cash.sweep()
        await pay.recover()
        if(wallet)await wallet.recover()
        if(siteTest)await db.query(`update coco.orders set guest='',contact=null,consent=null,
          stage=case when state='paid' and stage<3 then 3 else stage end
          where submitted<now()-interval '24 hours' and (guest<>'' or contact is not null or (state='paid' and stage<3))`)
        else await db.query("update coco.orders set guest='',contact=null,consent=null where (guest<>'' or contact is not null) and submitted<now()-interval '24 hours' and (stage>=3 or state='rejected')")
        if(!testProfile||siteTest)await db.query(`update coco.orders set snapshot=snapshot #- '{kitchen,note}'
          where stage>=3 and submitted<now()-interval '24 hours' and snapshot->'kitchen'->>'note' is not null`)
        lastSweep=clock()
      }
    }finally{
      running=false
      if(repeat)await work()
    }
  }
  return {init,command,work,pay,wallet,sms,research:()=>research.discover(true)}
}
