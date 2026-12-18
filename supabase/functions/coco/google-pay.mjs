import {requireOK as ok} from './catalog.mjs'

// This adapter is used only by the verified sandbox merchant. Neither a
// request header nor the guest's checkout payload chooses the domain.
export const testDomain='abdir3.github.io'
export function testWalletDomain(stripe,clock=Date.now){
  const domains=stripe?.paymentMethodDomains
  const configurations=stripe?.paymentMethodConfigurations
  if(!domains)return null
  let state='unknown',next=0,reading,registering
  const inspect=d=>{
    if(!d)return 'missing'
    if(d.livemode!==false||d.domain_name!==testDomain)return 'unavailable'
    if(d.enabled!==true)return 'disabled'
    return d.google_pay?.status==='active'?'active':'inactive'
  }
  const remember=value=>{
    state=value
    next=clock()+(state==='active'?600000:30000)
    return state
  }
  // Stripe can report an active domain even when the merchant has Google
  // Pay switched off. Read both independently. Never change wallet settings.
  async function method(options){
    try{
      const {data}=await configurations.list({limit:100},options)
      const defaults=data.filter(c=>c.is_default===true&&c.active===true&&
        c.livemode===false&&!c.application&&!c.parent)
      if(defaults.length!==1)return 'unavailable'
      const enabled=defaults[0].google_pay?.available
      return enabled===true?'active':enabled===false?'method_off':'unavailable'
    }catch{return 'unavailable'}
  }
  async function read(force=false){
    if(!force&&clock()<next)return state
    reading??=(async()=>{
      try{
        const options={timeout:2500,maxNetworkRetries:0}
        const [{data},wallet]=await Promise.all([domains.list({domain_name:testDomain,limit:2},{...options}),method(options)])
        const status=Array.isArray(data)&&data.length<=1?inspect(data[0]):'unavailable'
        return remember(status==='active'?wallet:status)
      }catch{return remember('unavailable')}
    })().finally(()=>reading=null)
    return reading
  }
  async function register(){
    registering??=(async()=>{
      const before=await read(true)
      if(before!=='missing')return before
      const domain=await domains.create({domain_name:testDomain,enabled:true},
        {idempotencyKey:'coco-sandbox-google-pay-'+testDomain,timeout:5000,maxNetworkRetries:0})
      ok(domain?.domain_name===testDomain&&domain.livemode===false,'mode',409)
      // Read back the provider's status. A successful create response alone
      // is insufficient, and we never re-enable a disabled registration.
      return read(true)
    })().finally(()=>registering=null)
    return registering
  }
  return {read,register,state:()=>state}
}
