// Hosted, read-only wallet smoke check. Real COCO prices and Stripe.js.
// The checkout POST is intercepted locally. No wallet click or confirmation.
import {chromium,webkit,devices} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const base='https://abdir3.github.io/street-duo/'
const api='https://lkqjzsjpmlqiunhvhgtj.supabase.co/functions/v1/coco'
const preview=process.argv.includes('--preview')
const read=async(action,p={})=>{
  assert.ok(['quote','catalog'].includes(action))
  const response=await fetch(api,{method:'POST',headers:{Origin:new URL(base).origin,'Content-Type':'application/json'},
    body:JSON.stringify({action,p}),signal:AbortSignal.timeout(20000)})
  assert.equal(response.status,200,'Check hosted '+action)
  return response.json()
}
const catalog=await read('catalog')
assert.ok(catalog.siteTest&&catalog.googlePay&&catalog.online&&!catalog.pk&&catalog.paymentMethods.includes('stripe'),
  'Check COCO’s Google Pay test domain and sandbox connection first')
await mkdir('.coco/office',{recursive:true})
let ready=0
for(const [engine,phone] of [[chromium,'Pixel 7'],[webkit,'iPhone 13']]){
  const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
  try{
    const ctx=await b.newContext({...devices[phone],serviceWorkers:'block',locale:'nb-NO'})
    const p=await ctx.newPage()
    const blocked=[],errors=[]
    const trace=process.argv.includes('--trace')
    const report=(...parts)=>{if(trace)console.log(phone,...parts)}
    p.on('requestfailed',r=>report('failed',new URL(r.url()).hostname,r.resourceType()))
    p.on('response',r=>{if(r.status()>=400)report('HTTP',r.status(),new URL(r.url()).hostname)})
    p.on('framenavigated',f=>{if(f.parentFrame())report('frame',new URL(f.url()).hostname)})
    let shown=false,quoted=0,sdk=false
    p.setDefaultTimeout(22000)
    p.on('pageerror',e=>errors.push(e.name))
    await ctx.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url())
      if(u.href===api){
        if(r.method()==='OPTIONS')return route.continue()
        if(r.method()==='POST'){
          const {action,p:args}=r.postDataJSON()
          if(['quote','catalog','client'].includes(action))return route.continue()
          if(action==='checkout'&&args.siteTest&&args.webOnly&&!args.consent&&!quoted){
            const {rev,items,truck,cents}=args
            const q=await read('quote',{rev,items,truck,cents,walletPreview:true})
            assert.ok(q.googlePay?.amount===cents&&q.cents===cents&&q.googlePay.currency==='nok')
            assert.ok(/^pk_test_[a-zA-Z0-9]+$/.test(q.googlePay.pk)&&!q.secret)
            quoted++
            return route.fulfill({json:{state:'pending',testCard:true,googlePay:q.googlePay},
              headers:{'Access-Control-Allow-Origin':new URL(base).origin}})
          }
        }
        blocked.push('unexpected COCO action')
        return route.abort()
      }
      if(u.href.startsWith(base)&&r.method()==='GET'){
        const file=u.pathname.slice(new URL(base).pathname.length)||'index.html'
        if(preview&&/^[a-z-]+\.(?:html|js|css)$/.test(file))return route.fulfill({
          path:'street-duo/'+file
        })
        return route.continue()
      }
      if(u.protocol==='https:'&&/(^|\.)(stripe\.com|stripe\.network|stripeassets\.com|stripecdn\.com|hcaptcha\.com|google\.com|gstatic\.com|googleapis\.com)$/.test(u.hostname)){
        if(/\/(payment_intents|payment_methods|confirmation_tokens|tokens|setup_intents|customers)(\/|$)/.test(u.pathname)&&r.method()==='POST'){
          blocked.push('payment write');return route.abort()
        }
        if(u.hostname==='js.stripe.com')sdk=true
        return route.continue()
      }
      report('blocked',u.hostname)
      return route.abort()
    })
    await p.goto(base+'#menu-taco')
    await p.locator('[data-do="dish:pollo"]:visible').first().click()
    await p.check('#buildmeal [name=omit][value="0"]')
    await p.check('#buildmeal [name=extras][value="0"]')
    await p.click('[data-do="quantity:1"]')
    await p.click('#buildmeal .paybtn')
    await p.fill('#guest [name=name]','Local check')
    await p.fill('#guest [name=phone]','90000000')
    await p.click('#guest .web-only')
    await p.check('#guest input[value=stripe]');await p.click('#confirm-method')
    await p.waitForSelector('#test-pay:enabled')
    await p.waitForFunction(()=>!document.querySelector('.express-slot')||
      document.querySelector('.express-slot:not([inert]) .express-native iframe'))
    shown=await p.isVisible('.express-slot:not([inert]) .express-native iframe')
    if(shown){
      await p.waitForFunction(()=>document.querySelector('.express-native iframe')?.getBoundingClientRect().height>=40)
      ready++
    }
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(quoted,1)
    assert.equal(sdk,true)
    assert.deepEqual(blocked,[])
    assert.deepEqual(errors,[])
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await p.screenshot({path:'.coco/office/'+engine.name()+'-google-pay-hosted.png',scale:'css',animations:'disabled'})
    console.log('PASS',phone,shown?'Stripe Google Pay button ready':'card fallback available','real quote, no submitted checkout')
  }finally{await b.close()}
}
if(!ready&&process.argv.includes('--allow-fallback')){
  console.log('SKIP native Google Pay button. Check availability in Management on a wallet-enabled device.')
}else assert.ok(ready>0,'Google Pay unavailable on both browser profiles')
