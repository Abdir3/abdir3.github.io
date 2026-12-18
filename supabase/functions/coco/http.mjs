import {receiveReport,readRequests} from './reports.mjs'
import {service} from './service.mjs'
import {requireOK as ok} from './catalog.mjs'
export async function handler(options){
  const {env,stripe,db}=options
  const users=new Map()
  const authKey=env.COCO_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY
  async function identity(bearer){
    if(options.identity)return options.identity(bearer)
    if(env.GOOGLE_ENABLED!=='true'||!env.SUPABASE_URL||!authKey)return
    if(users.get(bearer)?.until>Date.now())return users.get(bearer).email
    const r=await fetch(env.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:authKey,Authorization:'Bearer '+bearer},signal:AbortSignal.timeout(7000)})
    if(r.status===429||r.status>=500)throw Error('auth unavailable')
    if(!r.ok)return
    const u=await r.json()
    if(!u.email||!u.email_confirmed_at||!u.identities?.some(i=>i.provider==='google'&&i.identity_data?.email_verified===true&&i.identity_data.email===u.email))return
    if(users.size>100)users.clear()
    users.set(bearer,{email:u.email,until:Date.now()+15000})
    return u.email
  }
  // Only Stripe-dependent routes need a merchant check. A provider outage must
  // not take down the kitchen, order receipts, callback handling or staff login.
  const offline=service({...options,stripe:null,identity})
  await offline.init()
  let current=offline,checking,nextCheck=0
  const now=options.clock||Date.now
  const publicMode=/^pk_(live|test)_[a-zA-Z0-9]+$/.exec(env.STRIPE_PUBLISHABLE_KEY||'')?.[1]
  const privateMode=/^(?:sk|rk)_(live|test)_[a-zA-Z0-9]+$/.exec(env.STRIPE_SECRET_KEY||'')?.[1]
  // Only the in-process simulator and the isolated test entry point opt in to test keys.
  const production=options.allowTestTransport!==true
  const configured=!!(stripe&&publicMode&&publicMode===privateMode&&env.STRIPE_WEBHOOK_SECRET&&env.STRIPE_ACCOUNT&&(!production||publicMode==='live'))
  if(!configured&&(stripe||env.PAYMENTS_ENABLED==='true'))console.warn('COCO Stripe configuration incomplete')
  async function verifyMerchant(){
    // Use a bounded request even if the SDK is configured to retry network failures.
    let timer
    try{
      const a=await Promise.race([stripe.accounts.retrieve(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('timeout')),3500)
      })])
      ok(a.id===env.STRIPE_ACCOUNT,'merchant')
      const ready=publicMode==='test'||(a.charges_enabled===true&&a.payouts_enabled===true&&a.details_submitted===true)
      if(!ready)console.warn('COCO Stripe account needs review')
      // An existing, correctly signed settlement still needs processing when
      // new charges have been disabled.
      const settings=ready?env:{...env,PAYMENTS_ENABLED:'false',BROWSE_DRAFT_MENU:'false'}
      current=service({...options,env:settings,identity})
      nextCheck=now()+(ready?600000:60000)
    }catch{
      current=offline
      nextCheck=now()+30000
      console.warn('COCO Stripe merchant unavailable')
    }finally{clearTimeout(timer)}
  }
  async function merchant(){
    if(!configured||now()<nextCheck)return current
    checking??=verifyMerchant().finally(()=>{checking=null})
    await checking
    return current
  }
  const work=()=>current.work()
  const buckets=new Map()
  let nextMaintenance=0
  function schedule(urgent=false){
    if(!options.defer||(!urgent&&Date.now()<nextMaintenance))return
    nextMaintenance=Date.now()+15000
    options.defer(work().catch(()=>console.error('COCO worker failed')))
  }
  return {work,async respond(req,ip='local'){
    const base=new URL(req.url).pathname.split('/').pop()
    const origin=(env.SITE_ORIGIN||'').replace(/\/$/,'')
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,
      'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
    const reply=(x,status=200)=>new Response(JSON.stringify(x??null),{headers,status})
    try{
      if(req.method==='OPTIONS')return new Response(null,{headers})
      ok(req.method==='POST')
      const bearer=req.headers.get('authorization')?.replace(/^Bearer /,'')
      if(base==='work'){ok(env.WORK_TOKEN&&env.WORK_TOKEN===bearer,'denied',403);const app=await merchant();await app.work();await app.research();return reply(true)}
      if(base==='market-reports'||base==='market-requests'){
        ok(!options.testProfile||options.testProfile.site,'denied',403)
        if(base==='market-requests')return reply(await readRequests(req,db,env,now()))
        return reply(await receiveReport(req,db,env,now()))
      }
      const raw=await req.text()
      ok(raw.length<=6000000,'size',413)
      if(base==='vipps'){
        ok(current.wallet&&options.testProfile?.site===true,'denied',403)
        ok(raw.length<=65536,'size',413)
        await current.wallet.webhook(req,raw)
        schedule(true)
        return reply(true)
      }
      if(base==='stripe'){const app=await merchant();ok(app!==offline,'unavailable',503);await app.pay.webhook(raw,req.headers.get('stripe-signature'));schedule(true);return reply(true)}
      if(base==='twilio'){await current.sms.callback(raw,req.headers.get('x-twilio-signature'),new URL(req.url).searchParams.get('job'));return reply(true)}
      ok(!req.headers.get('origin')||req.headers.get('origin')===origin,'origin',403)
      ok(req.headers.get('content-type')?.startsWith('application/json'),'json',415)
      const {action,p}=JSON.parse(raw)
      const testCharge=action==='confirmTest'||action==='googlePayTest'
      if(['book','quote','checkout','cancel','resume','demoOrder'].includes(action)||testCharge){
        const k=ip+(testCharge?'confirmTest':action)
        if(buckets.size>4096)buckets.clear()
        let b=buckets.get(k)
        if(!b||b.until<Date.now()){b={until:Date.now()+60000,n:0};buckets.set(k,b)}
        ok(++b.n<=(action==='book'?6:action==='demoOrder'?30:options.testProfile?.site&&(action==='checkout'||testCharge)?12:80),'limit',429)
      }
      const needsMerchant=testCharge||['resume','cancel','refund','checkout','quote','registerGooglePayTest'].includes(action)||action==='catalog'&&env.PAYMENTS_ENABLED==='true'
      const direct=action==='checkout'&&['vipps','vipps-sim','cash'].includes(p?.payment)
      const app=needsMerchant&&!direct?await merchant():current
      if(app===offline&&(action==='refund'||testCharge))ok(false,'unavailable',503)
      const result=await app.command(action,p,bearer)
      if(action==='confirmCash'||action==='checkout'&&result?.vippsSimulated&&result.state==='paid')schedule(true)
      if(app.wallet&&['resume','checkout','cancel'].includes(action)&&result?.state==='paid')schedule(true)
      if(p?.demo!==true&&(action==='move'||action==='queue'||action==='counter'))schedule(action==='move'&&p.status===2)
      return reply(result)
    }catch(e){
      if(!e.status)console.error('COCO request failed',String(e.code||e.type||e.name).slice(0,48))
      return reply({message:e.status?e.message:'network'},e.status||503)
    }
  }}
}
