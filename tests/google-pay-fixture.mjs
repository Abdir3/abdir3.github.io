import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {initial} from '../supabase/functions/coco/catalog.mjs'
import {privateFixture} from './sandbox-fixture.mjs'

export const domainName='abdir3.github.io'
export const tokenId=()=>'ctoken_'+randomUUID().replaceAll('-','')
export async function googleFixture(state='active'){
 const s=await privateFixture({site:true})
 const {f}=s
 await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
 const record=()=>({enabled:true,domain_name:domainName,google_pay:{status:'active'},livemode:false})
 const control={domain:state==='missing'?null:record(),reads:0,creates:0,confirmations:[],tokens:[],change:{},failure:null}
 control.methods=[{is_default:true,livemode:false,active:true,google_pay:{available:true}}]
 f.stripe.paymentMethodConfigurations={async list(){
   if(control.failure==='configuration')throw Error('unavailable')
   return {data:control.methods}
 }}
 f.stripe.paymentMethodDomains={
   async list(input){
     assert.equal(input.domain_name,domainName)
     control.reads++
     if(control.failure==='list')throw Error('unavailable')
     return {data:control.domain?[control.domain]:[]}
   },
   async create(input,opts){
     assert.deepEqual(input,{domain_name:domainName,enabled:true})
     assert.equal(opts.idempotencyKey,'coco-sandbox-google-pay-'+domainName)
     control.creates++
     control.domain=record()
     return control.domain
   }
 }
 const original=f.stripe.paymentIntents.confirm
 f.stripe.confirmationTokens={async retrieve(id){
   control.tokens.push(id)
   const now=Math.floor(Date.now()/1000)
   return {id,object:'confirmation_token',livemode:false,created:now,expires_at:now+3600,
     payment_method_preview:{type:'card',card:{wallet:{type:'google_pay'}}},...control.change}
 }}
 f.stripe.paymentIntents.confirm=async(id,values,options)=>{
   if(!values.confirmation_token)return original(id,values,options)
   assert.deepEqual(Object.keys(values).sort(),['confirmation_token','error_on_requires_action'])
   assert.equal(values.error_on_requires_action,true)
   const pi=f.intents.get(id)
   assert.equal(pi.capture_method,'manual')
   assert.equal(pi.livemode,false)
   assert.ok(options.idempotencyKey.startsWith('test-google-'+pi.metadata.order_id+'-'))
   assert.ok(!options.idempotencyKey.includes(values.confirmation_token))
   control.confirmations.push(options.idempotencyKey)
   if(control.failure==='declined')throw Object.assign(Error('Declined'),{type:'StripeCardError'})
   if(control.failure==='network')throw Error('Response lost')
   return Object.assign(pi,{status:'requires_capture'})
 }
 const shop=await s.build()
 const api=(action,p={},user=null,server=shop)=>s.api(action,p,user,server)
 const rpc=(action,p={},user=null,server=shop)=>s.rpc(action,p,user,server)
 const draft={token:randomUUID(),rev:(await rpc('catalog')).rev,truck:'taco',siteTest:true,cents:28800,
   items:[{id:'pollo',qty:2,omit:[0],extras:[0]}],name:'Test',phone:s.contact,consent:false,webOnly:true}
 const pay={token:draft.token,siteTest:true,cents:draft.cents,currency:'nok',confirmation:tokenId()}
 return {...s,shop,control,draft,pay,rpc,api}
}
