import {requireOK as ok,uuid} from './catalog.mjs'

// This client deliberately has a single fixed host: the Norwegian merchant
// test environment. Neither request data nor environment variables can select
// a different origin. A Vipps test user approves in the separate MT app.
export const mtOrigin='https://apitest.vipps.no'
export const mtEvents=['created','authorized','captured','cancelled','terminated','aborted','expired','refunded']
  .map(name=>'epayments.payment.'+name+'.v1')
const landingHosts=new Set(['pay-mt.vipps.no','pay-mt.mobilepay.dk','pay-mt.mobilepay.fi'])
const amount=value=>({currency:'NOK',value})
const bytes=s=>new TextEncoder().encode(s)
const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data)))
const required=['CLIENT_ID','CLIENT_SECRET','SUBSCRIPTION_KEY']
const secret=s=>typeof s==='string'&&s.length>=8&&s.length<=2048&&/^[!-~]+$/.test(s)
export const mtConfigured=env=>/^\d{4,10}$/.test(env.COCO_TEST_VIPPS_MSN||'')&&
  required.every(k=>secret(env['COCO_TEST_VIPPS_'+k]))&&secret(env.COCO_TEST_VIPPS_WEBHOOK_SECRET)
export const walletReference=id=>'coco-test-'+id
export function mtLanding(value){
  let u
  try{u=new URL(value)}catch{ok(false,'vippsRedirect',502)}
  ok(typeof value==='string'&&value.length<=4096&&u.protocol==='https:'&&landingHosts.has(u.hostname)&&
    !u.port&&!u.username&&!u.password&&!/[\s\\]/.test(value),'vippsRedirect',502)
  return value
}
const refValid=s=>typeof s==='string'&&s.startsWith('coco-test-')&&uuid(s.slice(10))
const error=(http,reason='vippsUnavailable')=>Object.assign(new Error(reason),{status:503,providerStatus:http})

// Also used by the operator's setup tool. Provider responses containing
// credentials or payment URLs are never copied into errors or logs.
export function mtClient(env,transport=fetch,now=Date.now){
  const msn=env.COCO_TEST_VIPPS_MSN
  ok(/^\d{4,10}$/.test(msn||'')&&required.every(k=>secret(env['COCO_TEST_VIPPS_'+k])),'vippsOff',503)
  const common={'Ocp-Apim-Subscription-Key':env.COCO_TEST_VIPPS_SUBSCRIPTION_KEY,
    'Merchant-Serial-Number':msn,'Vipps-System-Name':'COCO','Vipps-System-Version':'1.0.0',
    'Vipps-System-Plugin-Name':'coco-street-food','Vipps-System-Plugin-Version':'1.0.0'}
  let cached,refresh
  async function send(path,input){
    ok(path.startsWith('/')&&!path.startsWith('//'))
    try{
      return await transport(mtOrigin+path,{...input,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)})
    }catch{throw error(0)}
  }
  async function json(res){
    if(!res.ok)throw error(res.status)
    try{return await res.json()}catch{throw error(res.status)}
  }
  async function renew(){
    const r=await send('/accesstoken/get',{method:'POST',headers:{...common,
      client_id:env.COCO_TEST_VIPPS_CLIENT_ID,client_secret:env.COCO_TEST_VIPPS_CLIENT_SECRET}})
    const {access_token:token,expires_in:ttl}=await json(r)
    ok(typeof token==='string'&&token.length>8&&/^[!-~]+$/.test(token)&&Number(ttl)>0,'vippsUnavailable',503)
    cached={token,until:now()+Math.max(0,Math.min(86400,Number(ttl))-90)*1000}
    return token
  }
  async function bearer(){
    if(cached&&now()<cached.until)return cached.token
    refresh??=renew().finally(()=>{refresh=null})
    return refresh
  }
  async function api(path,body,key,retry=true){
    const token=await bearer()
    const headers={...common,Authorization:'Bearer '+token}
    if(key){
      ok(/^[a-zA-Z0-9-]{1,50}$/.test(key))
      headers['Idempotency-Key']=key
    }
    if(body)headers['Content-Type']='application/json'
    const r=await send(path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})})
    if(r.status===401&&retry){
      if(cached?.token===token)cached=null
      return api(path,body,key,false)
    }
    return json(r)
  }
  const payments='/epayment/v1/payments'
  const hooks='/webhooks/v1/webhooks'
  function path(ref){ok(refValid(ref));return payments+'/'+ref}
  return {
    listHooks:()=>api(hooks),
    addHook:url=>api(hooks,{url,events:mtEvents}),
    create:(o,home)=>{
      ok(uuid(o.order_id)&&Number.isSafeInteger(o.amount)&&o.amount>0)
      const reference=walletReference(o.order_id)
      // The return reference is not the private recovery token or a phone
      // number. It only matches a pending cart on the originating device.
      return api(payments,{reference,amount:amount(o.amount),paymentMethod:{type:'WALLET'},
        userFlow:'WEB_REDIRECT',returnUrl:home+'?vipps_return='+reference,
        paymentDescription:'COCO Street Food · TEST'},'create-'+o.order_id)
    },
    get:ref=>api(path(ref)),
    capture:(ref,value)=>api(path(ref)+'/capture',{modificationAmount:amount(value)},'capture-'+ref.slice(10)),
    cancel:ref=>api(path(ref)+'/cancel',{},'cancel-'+ref.slice(10))
  }
}

export async function validateWalletEvent(req,raw,env,now){
  const date=req.headers.get('x-ms-date')||'',digest=req.headers.get('x-ms-content-sha256')
  const signature=/^HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature=([a-zA-Z0-9+/]{43}=)$/.exec(req.headers.get('authorization')||'')?.[1]
  ok(signature&&date.length<=80&&Math.abs(now-Date.parse(date))<=300000&&digest&&
    !new URL(req.url).search,'signature',401)
  const expected=b64(await crypto.subtle.digest('SHA-256',bytes(raw)))
  ok(digest===expected,'signature',401)
  // Supabase can remove /functions/v1 and change the Host on dispatch. Sign
  // the external endpoint registered by the operator, never proxy headers.
  const endpoint=new URL('/functions/v1/coco/vipps',env.SUPABASE_URL)
  const data='POST\n'+endpoint.pathname+'\n'+date+';'+endpoint.host+';'+digest
  const key=await crypto.subtle.importKey('raw',bytes(env.COCO_TEST_VIPPS_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  ok(await crypto.subtle.verify('HMAC',key,Uint8Array.from(atob(signature),c=>c.charCodeAt(0)),bytes(data)),'signature',401)
  let event
  try{event=JSON.parse(raw)}catch{ok(false,'invalidJSON')}
  ok(event&&String(event.msn)===env.COCO_TEST_VIPPS_MSN,'merchant',403)
  ok(typeof event.name==='string'&&event.name===event.name.toUpperCase()&&mtEvents.includes('epayments.payment.'+event.name.toLowerCase()+'.v1')&&
    typeof event.pspReference==='string'&&/^[A-Za-z0-9-]{1,100}$/.test(event.pspReference)&&
    typeof event.success==='boolean'&&typeof event.reference==='string','event')
  if(!refValid(event.reference))return null
  return event
}
