import {requireOK as ok} from './catalog.mjs'

// This adapter is used only by the verified sandbox merchant. Neither a
// request header nor the guest's checkout payload chooses the domain.
export const testDomain='abdir3.github.io'
export function testWalletDomain(stripe,clock=Date.now){
  const domains=stripe?.paymentMethodDomains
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
  async function read(force=false){
    if(!force&&clock()<next)return state
    reading??=(async()=>{
      try{
        const {data}=await domains.list({domain_name:testDomain,limit:2},{timeout:2200,maxNetworkRetries:0})
        return remember(Array.isArray(data)&&data.length<=1?inspect(data[0]):'unavailable')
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
