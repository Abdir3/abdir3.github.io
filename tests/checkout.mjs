import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {initial} from '../supabase/functions/coco/catalog.mjs'
// Browser contract check. All service responses are intercepted locally. No card details.
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:47820/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname))
const withWallet=process.argv.includes('--google-pay')
// A deliberately invalid key and synthetic secret exercise the normal sales
// branch. Both Stripe.js and every order API call are served by this test.
const salesWallet=`window.Stripe=()=> {
 const events={},state=window.walletState={events,submits:0,attempts:0,opened:0,failures:0}
 const ui={
   async submit(){state.submits++;return {}},
   create(type,options){
     if(type==='payment')return {mount(){},on(e,f){if(e==='ready')f()},destroy(){}}
     if(type!=='expressCheckout'||options?.paymentMethods?.googlePay!=='always')throw Error('Wrong element')
     return {
       on:(e,f)=>events[e]=f,
       mount(host){
         const button=document.createElement('button')
         button.type='button'
         button.id='isolated-wallet'
         button.textContent='Local test wallet'
         button.onclick=()=>events.click({expressPaymentType:'google_pay',resolve(){state.opened++},reject(){}})
         host.append(button)
         events.availablepaymentmethodschange({paymentMethods:{googlePay:{available:true}}})
         events.ready({elementType:'expressCheckout'})
       },destroy(){}
     }
   }
 }
 state.confirm=()=>events.confirm({expressPaymentType:'google_pay',paymentFailed(){state.failures++}})
 return {
   elements(params){if(params.clientSecret!=='isolated')throw Error('Unexpected secret');return ui},
   async confirmPayment({elements,confirmParams,redirect}){
     if(elements!==ui||redirect!=='if_required'||confirmParams.return_url!==location.origin+'/?payment=return#checkout')throw Error('Unexpected confirmation')
     if(++state.attempts===1)return {error:{message:'fixture decline'}}
     await fetch('/api',{method:'POST',body:JSON.stringify({action:'fixture'})})
     return {}
   }
 }
}`
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const buyer=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 buyer.setDefaultTimeout(5500)
 const failures=[]
 buyer.on('pageerror',e=>failures.push(e.message))
 const config=structuredClone(initial)
 config.trucks[0].location='Gate A'
 config.menu[0].verified=true
 config.menu[0].allergens='Fixture'
 let token='',n=0,paid=false,stage=0,confirmed=0
 await buyer.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url())
  if(url.hostname==='js.stripe.com'){
    return route.fulfill({contentType:'application/javascript',body:withWallet?salesWallet:`window.Stripe=()=>({
     elements:()=>({create:()=>({mount(){},on(e,f){if(e==='ready')f()},destroy(){}})}),
     async confirmPayment(){await fetch('/api',{method:'POST',body:JSON.stringify({action:'fixture'})});return {}}
    })`})
  }
  if(url.origin!==base.origin)return route.abort()
  if(url.pathname!=='/api')return route.continue()
  const {action,p}=JSON.parse(r.postData())
  let json
  if(action==='catalog')json={selling:['taco'],config,online:true,pk:withWallet?'pk_live_fixture':'isolated',rev:1,sms:true}
  if(action==='quote')json={cents:28800,vatCents:3757,netCents:25043}
  if(action==='checkout'){
    n++;assert.equal(p.cents,28800)
    assert.equal(p.items[0].qty,2)
    assert.equal(p.phone,'+4790000000')
    assert.equal(p.consent,true)
    token=p.token;json={state:'pending',secret:'isolated'}
  }
  if(action==='fixture'){confirmed++;paid=true;json=true}
  if(action==='resume'){assert.equal(p.token,token);json=paid?{state:'paid'}:{state:'pending',secret:'isolated'}}
  if(action==='track'){
    assert.equal(p.token,token)
    json={num:42,items:[{id:'pollo',title:'Pollo Asado',qty:2,price:144,extras:[{name:'Guacamole'}],omit:['Løk']}],truck:'taco',truckName:'COCO Taco',location:'Gate A',status:stage,eta:15,amount:288,created:new Date().toISOString()}
  }
  assert.notEqual(json,undefined)
  return route.fulfill({json})
 })
 await buyer.goto(new URL('#home',base).href)
 await buyer.click('.maincta')
 await buyer.click('a[href="#menu-taco"]')
 const tap=async key=>buyer.locator('[data-do="'+key+'"]:visible').first().click()
 await tap('dish:pollo')
 await buyer.locator('input[name=omit]').first().check()
 await buyer.check('input[name=extras]')
 await tap('quantity:1')
 await buyer.click('#buildmeal .paybtn')
 await buyer.waitForURL('**/#checkout')
 await buyer.waitForSelector('.reviewpage .cartline')
 await buyer.fill('#guest input[name=name]','Nora')
 await buyer.fill('#guest input[name=phone]','123')
 // Repricing a visible order must retain entered contact fields without
 // persisting contact details to local storage. Fixture has one fixed quote.
 await buyer.evaluate(()=>checkoutView())
 assert.equal(await buyer.inputValue('#guest input[name=name]'),'Nora')
 assert.equal(await buyer.inputValue('#guest input[name=phone]'),'123')
 assert.doesNotMatch(await buyer.evaluate(()=>JSON.stringify(localStorage)),/Nora/)
 assert.equal(await buyer.getAttribute('#guest .paybtn','value'),'updates')
 await buyer.click('#guest .paybtn')
 await buyer.getByText(/Sjekk mobilnummeret/).waitFor()
 assert.equal(n,0)
 await buyer.fill('#guest input[name=phone]','90 00 00 00')
 await buyer.click('#guest .paybtn')
 await buyer.check('#guest input[value=stripe]');await buyer.click('#confirm-method')
 await buyer.waitForSelector('#stripeform .paybtn:enabled')
 await buyer.reload()
 if(withWallet){
   await buyer.waitForSelector('.express-slot:not([inert]) #isolated-wallet')
   await buyer.click('#isolated-wallet')
   await buyer.evaluate(()=>document.getElementById('stripeform').requestSubmit())
   assert.ok(await buyer.locator('#stripeform .paybtn').evaluate(el=>el.inert))
   assert.equal(confirmed,0)
   await buyer.evaluate(()=>walletState.events.cancel())
   assert.ok(!await buyer.locator('#stripeform .paybtn').evaluate(el=>el.inert))
   await buyer.click('#isolated-wallet')
   await buyer.evaluate(()=>walletState.confirm())
   await buyer.waitForSelector('#stripeform .err:not(:empty)')
   assert.equal(await buyer.evaluate(()=>walletState.failures),1)
   assert.equal(confirmed,0)
   await buyer.click('#isolated-wallet')
   await buyer.evaluate(()=>Promise.all([walletState.confirm(),walletState.confirm()]))
   assert.deepEqual(await buyer.evaluate(()=>[walletState.opened,walletState.submits,walletState.attempts]),[3,2,2])
 }else await buyer.click('#stripeform .paybtn')
 await buyer.waitForSelector('.orderpaper')
 assert.equal(n,1)
 assert.equal(confirmed,1)
 assert.match(await buyer.innerText('.tickethead'),/#042/)
 assert.equal(await buyer.locator('.sms-tip').count(),0,'No consent in the receipt response')
 assert.equal(await buyer.innerText('.bagbtn span'),'0')
 stage=1;await buyer.reload()
 await buyer.waitForSelector('.orderpaper')
 assert.match(await buyer.innerText('.tickethead'),/Tilberedes/i)
 stage=2
 await buyer.waitForSelector('.orderpaper.done')
 assert.match(await buyer.innerText('.tickethead'),/klar/i)
 assert.deepEqual(failures,[])
 console.log('PASS isolated',withWallet?'Google Pay sales branch, cancel, decline, double approval':'card checkout UI', '· resume without new intent, order 42 tracking and ready')
}finally{await browser.close()}
