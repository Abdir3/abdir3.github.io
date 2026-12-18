import {createHmac,createHash,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'

// An isolated provider transport. No portal credentials, real test wallet,
// card, phone or network connections are used by this fixture.
export async function vippsFixture(){
 const f=await privateFixture({site:true})
 await f.f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
 const env={COCO_TEST_VIPPS_ENABLED:'true',COCO_TEST_VIPPS_MSN:'112233',COCO_TEST_VIPPS_CLIENT_ID:randomUUID(),
  COCO_TEST_VIPPS_CLIENT_SECRET:randomUUID(),COCO_TEST_VIPPS_SUBSCRIPTION_KEY:randomUUID(),COCO_TEST_VIPPS_WEBHOOK_SECRET:randomUUID()}
 const wallet=new Map(),keys=new Set(),calls=[]
 const counters={tokens:0,created:0,captured:0,cancelled:0}
 const faults={}
 const money=value=>({value,currency:'NOK'})
 const bearer=randomUUID()
 const transport=async(url,opts)=>{
   const {method,headers:h}=opts,path=new URL(url).pathname
   const data=opts.body&&JSON.parse(opts.body)
   calls.push({path,method,data})
   assert.equal(new URL(url).origin,'https://apitest.vipps.no')
   assert.equal(opts.redirect,'error')
   assert.equal(opts.credentials,'omit')
   assert.equal(h['Merchant-Serial-Number'],env.COCO_TEST_VIPPS_MSN)
   assert.equal(h['Ocp-Apim-Subscription-Key'],env.COCO_TEST_VIPPS_SUBSCRIPTION_KEY)
   if(path==='/accesstoken/get'){
     assert.equal(h.client_id,env.COCO_TEST_VIPPS_CLIENT_ID)
     assert.equal(h.client_secret,env.COCO_TEST_VIPPS_CLIENT_SECRET)
     counters.tokens++
     return Response.json({expires_in:'86398',access_token:bearer,token_type:'Bearer'})
   }
   assert.equal(h.Authorization,'Bearer '+bearer)
   assert.equal(h.client_secret,undefined)
   if(faults.unauthorized){faults.unauthorized=false;return Response.json({},{status:401})}
   if(faults.network)throw Error('offline')
   if(!path.startsWith('/epayment/v1/payments'))throw Error('unexpected endpoint')
   const key=h['Idempotency-Key']
   if(method==='POST')assert.match(key,/^[a-zA-Z0-9-]{1,50}$/)
   if(path==='/epayment/v1/payments'){
     assert.equal(data.paymentMethod.type,'WALLET')
     assert.equal(data.userFlow,'WEB_REDIRECT')
     assert.equal(data.returnUrl,'https://abdir3.github.io/street-duo/?vipps_return='+data.reference)
     assert.equal(data.customer,undefined)
     assert.equal(data.amount.currency,'NOK')
     assert.equal(method,'POST')
     if(!keys.has(key)){
       counters.created++
       keys.add(key)
       wallet.set(data.reference,{reference:data.reference,paymentMethod:data.paymentMethod,pspReference:randomUUID(),
        amount:data.amount,state:'CREATED',redirectUrl:'https://pay-mt.vipps.no/landing?token='+randomUUID(),
        aggregate:{authorizedAmount:money(0),capturedAmount:money(0),cancelledAmount:money(0),refundedAmount:money(0)}})
     }
     if(faults.createLost){faults.createLost=false;throw Error('after create')}
     return Response.json({reference:data.reference,redirectUrl:faults.redirect||wallet.get(data.reference).redirectUrl})
   }
   const [,ref,action]=path.match(/^\/epayment\/v1\/payments\/([a-z0-9-]+)(?:\/(capture|cancel))?$/)||[]
   const row=wallet.get(ref)
   if(!row)return Response.json({},{status:404})
   if(!action){
     assert.equal(method,'GET')
     return Response.json({...row,...faults.result})
   }
   if(keys.has(key))return Response.json(row)
   if(action==='capture'){
     if(faults.declineCapture)return Response.json({},{status:409})
     assert.equal(row.state,'AUTHORIZED')
     assert.deepEqual(data.modificationAmount,row.amount)
     counters.captured++
     row.aggregate.capturedAmount=money(data.modificationAmount.value)
   }else{
     counters.cancelled++
     if(row.state==='AUTHORIZED')row.aggregate.cancelledAmount=money(row.amount.value)
     else row.state='TERMINATED'
   }
   keys.add(key)
   if(faults.modifyLost){faults.modifyLost=false;throw Error('after modification')}
   return Response.json({reference:ref,amount:row.amount,aggregate:row.aggregate})
 }
 const build=overrides=>f.build({...env,...overrides},transport)
 const service=await build()
 const api=(action,p,auth=null,app=service)=>f.api(action,p,auth,app)
 const rpc=(action,p,auth=null,app=service)=>f.rpc(action,p,auth,app)
 const staff=(action,p={})=>rpc(action,p,'boss')
 const catalog=await rpc('catalog',{})
 const draft=()=>({token:randomUUID(),rev:catalog.rev,truck:'taco',payment:'vipps',siteTest:true,cents:40700,
   items:[{id:'pollo',qty:2,omit:[0],extras:[0]},{id:'verde',qty:1}],
   name:'MT Test',phone:f.contact,consent:true})
 const authorize=reference=>{
   const w=wallet.get(reference)
   w.state='AUTHORIZED'
   w.aggregate.authorizedAmount=money(w.amount.value)
   return w
 }
 async function hook(reference,name='AUTHORIZED',opts={}){
   const row=wallet.get(reference)
   const raw=JSON.stringify({msn:env.COCO_TEST_VIPPS_MSN,reference,pspReference:row?.pspReference||randomUUID(),name,
     success:true,timestamp:new Date().toISOString(),amount:row?.amount||money(0),...opts.patch})
   const hash=createHash('sha256').update(raw).digest('base64')
   const date=opts.date||new Date().toUTCString()
   const data='POST\n/functions/v1/coco/vipps\n'+date+';test.invalid;'+hash
   const sign=createHmac('sha256',opts.wrong?randomUUID():env.COCO_TEST_VIPPS_WEBHOOK_SECRET).update(data).digest('base64')
   return (opts.app||service).respond(new Request('https://edge.internal/coco/vipps'+(opts.suffix||''),{method:'POST',
    headers:{'content-type':'application/json','x-ms-date':date,'x-ms-content-sha256':hash,
      authorization:'HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature='+sign},
    body:opts.tamper?raw+' ':raw}))
 }
 return {f:f.f,base:f,env,api,rpc,staff,hook,build,service,authorize,catalog,draft,wallet,counters,faults,calls}
}
