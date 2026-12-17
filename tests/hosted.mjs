// Read-only against the public service. Demo selections stay in an isolated browser basket.
import {chromium,devices,webkit} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {shopAddress} from '../supabase/functions/coco/site.mjs'

const sales=process.argv.includes('--shop')
const url=sales?shopAddress({PUBLIC_SITE_URL:process.env.PUBLIC_SITE_URL,SITE_ORIGIN:new URL(process.env.PUBLIC_SITE_URL).origin}):'https://abdir3.github.io/street-duo/'
assert.ok(url,'Check PUBLIC_SITE_URL')
const project=sales?process.env.PUBLIC_SUPABASE_URL:'https://lkqjzsjpmlqiunhvhgtj.supabase.co'
assert.match(project,/^https:\/\/[a-z0-9]+\.supabase\.co$/)
const api=project+'/functions/v1/coco'
const preview=process.argv.includes('--preview')
const stamp=Date.now()
const dir='.coco/hosted/'
await mkdir(dir,{recursive:true})
const allowedActions=['catalog','client','board']
const catalog=await fetch(api,{method:'POST',headers:{Origin:new URL(url).origin,'Content-Type':'application/json'},body:JSON.stringify({action:'catalog',p:{}})})
assert.equal(catalog.status,200)
assert.equal(catalog.headers.get('access-control-allow-origin'),new URL(url).origin)
const data=await catalog.json()
assert.equal(!!data.role,false)
if(sales)assert.equal(data.salesSite,url)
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
    if(u.href===api){
      if(req.method()==='OPTIONS'||req.method()==='POST'&&allowedActions.includes(req.postDataJSON()?.action))return route.continue()
      errors.push('Unexpected action')
    }
    if(req.method()==='GET'&&u.href.startsWith(url)){
      const file=u.pathname.slice(new URL(url).pathname.length)||'index.html'
      if(file.endsWith('.mp4'))media.push(file)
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
  await p.waitForFunction(()=>!!document.querySelector('.filmstage video')?.src.endsWith('rhythm-tall.mp4'))
  await snap('home')
  assert.ok(media.every(f=>f==='assets/rhythm-tall.mp4'))
  await p.click('.maincta');await p.waitForSelector('.markettruck')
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
