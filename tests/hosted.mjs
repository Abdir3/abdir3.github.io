// Read-only against the public service. Demo selections stay in an isolated browser basket.
import {chromium,devices,webkit} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {shopAddress} from '../supabase/functions/coco/site.mjs'
import {storefront,mediaOrigin,project as foodProject} from '../server/cocofood.mjs'

const branded=process.argv.includes('--cocofood')
const sales=branded||process.argv.includes('--shop')
const url=branded?storefront:sales?shopAddress({PUBLIC_SITE_URL:process.env.PUBLIC_SITE_URL,SITE_ORIGIN:new URL(process.env.PUBLIC_SITE_URL).origin}):'https://abdir3.github.io/street-duo/'
assert.ok(url,'Check PUBLIC_SITE_URL')
const project=sales&&!branded?process.env.PUBLIC_SUPABASE_URL:foodProject
assert.match(project,/^https:\/\/[a-z0-9]+\.supabase\.co$/)
const api=project+'/functions/v1/coco'
const preview=process.argv.includes('--preview')
const trial=branded||process.argv.includes('--site-test')
let expectedFilm=url+'assets/rhythm-tall.mp4'
if(branded){
 assert.ok(!preview)
 const body=await readFile('.coco/cocofood/site/site.js','utf8')
 const settings=JSON.parse(body.match(/^window\.COCO_SITE=Object\.freeze\((.*)\)\s*$/)[1])
 assert.ok(settings.testOnly&&settings.publicUrl===url&&settings.api===api)
 for(const film of Object.values(settings.films)){
   assert.equal(new URL(film).origin,mediaOrigin)
   const res=await fetch(film,{redirect:'error',headers:{Range:'bytes=0-31'},signal:AbortSignal.timeout(12000)})
   assert.equal(res.status,206)
   assert.match(res.headers.get('content-type')||'',/^video\/mp4\b/)
   assert.equal(Buffer.from(await res.arrayBuffer()).toString('ascii',4,8),'ftyp')
 }
 expectedFilm=settings.films.tall
}
const stamp=Date.now()
const dir='.coco/hosted/'
await mkdir(dir,{recursive:true})
const allowedActions=['catalog','client','board']
if(trial)allowedActions.push('quote')
const catalog=await fetch(api,{method:'POST',headers:{Origin:new URL(url).origin,'Content-Type':'application/json'},body:JSON.stringify({action:'catalog',p:{}})})
assert.equal(catalog.status,200)
assert.equal(catalog.headers.get('access-control-allow-origin'),new URL(url).origin)
const data=await catalog.json()
assert.equal(!!data.role,false)
if(sales)assert.equal(data.salesSite,url)
if(trial){
 assert.ok(data.siteTest&&data.online&&data.sms&&!data.demo&&!data.demoOrders&&!data.pk)
 assert.equal(data.salesSite,url)
 assert.ok(data.selling.includes('taco')&&data.selling.includes('crepe'))
}
if(process.argv.includes('--demo')){
 assert.ok(data.demo&&!data.online&&!data.sms)
 assert.deepEqual(data.selling,[])
}
console.log('Hosted catalog',data.config.trucks.length,'trucks',data.config.menu.length,'items. Demo:',data.demo)
for(const [engine,name,opts] of [[chromium,'Pixel 7',{channel:'chrome'}],[webkit,'iPhone 13',{}]]){
 const b=await engine.launch({headless:true,...opts})
 try{
  const ctx=await b.newContext({...devices[name],serviceWorkers:'block',locale:'nb-NO'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(14000)
  const errors=[],media=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(branded&&u.href===expectedFilm&&req.method()==='GET'){
      media.push(u.href)
      return route.continue()
    }
    if(u.href===api){
      if(req.method()==='OPTIONS'||req.method()==='POST'&&allowedActions.includes(req.postDataJSON()?.action))return route.continue()
      errors.push('Unexpected action')
    }
    if(req.method()==='GET'&&u.href.startsWith(url)){
      const file=u.pathname.slice(new URL(url).pathname.length)||'index.html'
      if(file.endsWith('.mp4'))media.push(u.href)
      if(!preview)return route.continue()
      if(/^(?:[a-z-]+\.(?:html|js|css)|assets\/[\w.-]+)$/.test(file))return route.fulfill({path:fileURLToPath(new URL('../street-duo/'+file,import.meta.url))})
    }
    return route.abort()
  })
  const visit=hash=>p.goto(url+'?verify='+stamp+hash+'#'+hash,{waitUntil:'domcontentloaded'})
  const snap=async tag=>{
    await p.waitForTimeout(350)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag+' overflow')
    await p.screenshot({path:dir+(preview?'stage':'live')+'-'+name.split(' ')[0]+'-'+tag+'.png'})
  }
  for(const t of data.config.trucks){
    await visit('menu-'+t.id)
    await p.waitForSelector('.truckcover,.closed-truck')
    assert.ok((await p.textContent('#app')).includes(t.name),t.id+' landed on a different truck')
    if(t.id==='taco')await snap('menu')
  }
  await visit('market')
  await p.waitForSelector('.markettruck')
  assert.equal(await p.locator('.markettruck').count(),data.config.trucks.length)
  await snap('market')
  assert.equal(media.length,0,'QR must not request film')
  await visit('manage')
  await p.waitForSelector('.login')
  await p.waitForSelector('.crew-scene .truck-mini')
  await snap('staff-signin')
  assert.equal(await p.locator('[data-do=google]').count(),1)
  assert.equal(await p.getAttribute('html','dir'),'rtl')
  await visit('home')
  await p.waitForSelector('#sound')
  await p.waitForFunction(expected=>document.querySelector('.filmstage video')?.src===expected,expectedFilm)
  await snap('home')
  assert.ok(media.every(f=>f===expectedFilm))
  await p.click('.maincta');await p.waitForSelector('.markettruck')
  if(trial){
   for(const truck of data.selling){
     await visit('menu-'+truck)
     await p.waitForSelector('.buyline:enabled')
     const count=await p.locator('.buyline:enabled').count()
     for(let i=0;i<count;i++){
       await p.locator('.buyline:enabled').nth(i).click()
       await p.waitForSelector('#buildmeal')
       await p.click('#buildmeal .paybtn')
       await p.waitForSelector('#guest .paybtn:enabled')
       assert.equal(await p.locator('[data-do=confirmDemo],#card,#stripeform').count(),0)
       assert.equal(await p.inputValue('#guest [name=phone]'),'')
       assert.match(await p.innerText('#guest .dial-button'),/\+47/)
       assert.ok(await p.locator('#guest [name=phone]').evaluate(el=>el.required))
       assert.equal(await p.locator('#guest [name=sms]').count(),0)
       assert.ok(await p.locator('#guest .web-only').isVisible())
       assert.equal(await p.getAttribute('#guest .paybtn','value'),'updates')
       assert.doesNotMatch(await p.innerText('#app'),/Testkort|testbestilling|Demoordre|Stripe|2 SMS|4242/i)
       if(i===0)await snap('review-'+truck)
       // This number never leaves the browser. The network guard above
       // blocks checkout and every other write, including on regression.
       await p.fill('#guest [name=name]','Layout')
       await p.fill('#guest [name=phone]','90000000')
       await p.click('#guest .web-only')
       await p.waitForSelector('#confirm-method:visible')
       assert.equal(new URL(p.url()).hash,'#checkout-pay')
       assert.doesNotMatch(await p.innerText('#app'),/test|demo|stripe|4242|2 SMS/i)
       if(branded||process.argv.includes('--cash')){
         assert.ok(data.cash&&data.paymentMethods.includes('cash'))
         await p.check('#guest input[value=cash]')
         assert.match(await p.innerText('#confirm-method'),/kassen/)
         if(i===0)await snap('cash-'+truck)
       }
       await p.check('#guest input[value=stripe]')
       assert.ok(await p.isEnabled('#confirm-method'))
       if(data.paymentMethods.includes('vipps-sim')){
         await p.check('#guest input[value=vipps]')
         assert.match(await p.innerText('#confirm-method'),/Bekreft med Vipps/)
         if(i===0)await snap('vipps-'+truck)
       }
       await p.click('.reviewback')
       await p.waitForSelector('#guest-mobile:visible')
       assert.equal(await p.inputValue('#guest-mobile'),'90000000')
       // A same-page QR transition keeps the in-memory basket. Removing via
       // the UI keeps both copies consistent and also exercises that action.
       await p.click('[data-do="removeitem:0"]')
       await p.waitForSelector('.restore-line')
       await visit('menu-'+truck)
       await p.waitForSelector('.buyline:enabled')
     }
     console.log('PASS',name,truck,count,'live quotes, required mobile and real SMS opt-in. No checkout submitted.')
   }
  }
  if(process.argv.includes('--demo')){
   const choice=p.locator('.markettruck').filter({hasText:/Demomeny/}).first()
   await choice.click()
   await p.locator('.buyline:enabled').first().click()
   await p.click('#buildmeal .paybtn')
   await p.waitForSelector('.reviewpage .cartline')
   assert.ok(p.url().endsWith('#checkout'))
   if(data.demoOrders){
     await p.waitForSelector('[data-do=confirmDemo]:enabled')
     assert.match(await p.innerText('.demoinfo'),/Ingen betaling/i)
   }else assert.match(await p.innerText('.closednote'),/Ingen bestilling er sendt/i)
   assert.equal(await p.locator('#guest, #stripeform, .checkoutbox input').count(),0)
   await snap('summary')
   await p.click('.reviewpage .addmore')
   await p.waitForSelector('.bagbar')
   assert.ok(p.url().includes('#menu-'))
   await snap('saved')
  }
  if(!sales){
   await p.goto(url+'sandbox.html?verify='+stamp,{waitUntil:'domcontentloaded'})
   await p.waitForSelector('#trial-stage p')
   assert.equal(await p.locator('#stripeform,.trial-state,#trial-check,.trial .paybtn').count(),0)
   await snap('sandbox-locked')
  }
  assert.deepEqual(errors,[])
  console.log('PASS',name,preview?'staged frontend + hosted COCO':sales?'configured shop + hosted COCO':'GitHub Pages + hosted COCO','direct menus, shared QR, login, film, order CTA')
 }finally{await b.close()}
}
