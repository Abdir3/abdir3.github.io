import {service} from './service.mjs'
import {requireOK as ok} from './catalog.mjs'
export async function handler(options){
  const {env,stripe,db}=options
  if(stripe){
    const account=await stripe.accounts.retrieve()
    ok(env.STRIPE_PUBLISHABLE_KEY&&env.STRIPE_SECRET_KEY&&env.STRIPE_WEBHOOK_SECRET,'keys')
    ok(account.id===env.STRIPE_ACCOUNT&&(!env.STRIPE_PUBLISHABLE_KEY.startsWith('pk_live_')||account.charges_enabled),'merchant')
    ok(env.STRIPE_PUBLISHABLE_KEY.startsWith('pk_live_')===env.STRIPE_SECRET_KEY.includes('_live_'),'keys')
  }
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
  const app=service({...options,identity})
  await app.init()
  const buckets=new Map()
  let nextMaintenance=0
  function schedule(urgent=false){
    if(!options.defer||(!urgent&&Date.now()<nextMaintenance))return
    nextMaintenance=Date.now()+15000
    options.defer(app.work().catch(()=>console.error('COCO worker failed')))
  }
  return {work:app.work,async respond(req,ip='local'){
    const base=new URL(req.url).pathname.split('/').pop()
    const origin=(env.SITE_ORIGIN||'').replace(/\/$/,'')
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,
      'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
    const reply=(x,status=200)=>new Response(JSON.stringify(x??null),{headers,status})
    try{
      if(req.method==='OPTIONS')return new Response(null,{headers})
      ok(req.method==='POST')
      const bearer=req.headers.get('authorization')?.replace(/^Bearer /,'')
      if(base==='work'){ok(env.WORK_TOKEN&&env.WORK_TOKEN===bearer,'denied',403);await app.work();await app.research();return reply(true)}
      const raw=await req.text()
      ok(raw.length<=6000000,'size',413)
      if(base==='stripe'){await app.pay.webhook(raw,req.headers.get('stripe-signature'));schedule(true);return reply(true)}
      if(base==='twilio'){await app.sms.callback(raw,req.headers.get('x-twilio-signature'),new URL(req.url).searchParams.get('job'));return reply(true)}
      ok(!req.headers.get('origin')||req.headers.get('origin')===origin,'origin',403)
      ok(req.headers.get('content-type')?.startsWith('application/json'),'json',415)
      const {action,p}=JSON.parse(raw)
      if(['book','quote','checkout','cancel','resume'].includes(action)){
        const k=ip+action
        if(buckets.size>4096)buckets.clear()
        let b=buckets.get(k)
        if(!b||b.until<Date.now()){b={until:Date.now()+60000,n:0};buckets.set(k,b)}
        ok(++b.n<=(action==='book'?6:80),'limit',429)
      }
      const result=await app.command(action,p,bearer)
      if(action==='move'||action==='queue'||action==='counter')schedule(action==='move'&&p.status===2)
      return reply(result)
    }catch(e){
      if(!e.status)console.error('COCO request failed',String(e.code||e.type||e.name).slice(0,48))
      return reply({message:e.status?e.message:'network'},e.status||503)
    }
  }}
}
