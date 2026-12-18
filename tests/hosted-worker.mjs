import {chromium,webkit,devices} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {storefront} from '../server/cocofood.mjs'

// Read-only check of the public test menu after deployment. Require the
// current build and inspect that same cache for all offline shell files.
const branded=process.argv.includes('--cocofood')
const base=branded?storefront:'https://abdir3.github.io/street-duo/'
const script=await readFile(new URL(branded?'../.coco/cocofood/site/sw.js':'../street-duo/sw.js',import.meta.url),'utf8')
const expected=script.match(/const cacheName='(coco-public-[^']+)'/)?.[1]
assert.ok(expected,'Missing public build identifier')
for(const [engine,phone,opts] of [[chromium,'Pixel 7',{channel:'chrome'}],[webkit,'iPhone 13',{}]]){
 const b=await engine.launch({headless:true,...opts})
 try{
  const ctx=await b.newContext({...devices[phone],locale:'nb-NO'})
  const p=await ctx.newPage(),bad=[]
  p.setDefaultTimeout(18000)
  p.on('request',r=>{
    if(r.method()==='POST'&&!['catalog','client'].includes(r.postDataJSON()?.action))bad.push('unexpected action')
    if(r.url().includes('stripe.com')||r.url().includes('.mp4'))bad.push('unexpected media')
  })
  await p.goto(base+'#menu-taco')
  await p.waitForSelector('.buyline')
  await p.waitForFunction(()=>!!navigator.serviceWorker?.controller)
  const keys=await p.evaluate(async()=>caches.keys())
  assert.ok(keys.includes(expected),phone+' service worker mismatch')
  const hasAll=await p.evaluate(async name=>{
   const cache=await caches.open(name)
   return (await Promise.all(['./','./app.js','./store.js','./cinema.css','./site.js',
     './assets/vipps-orange.svg','./assets/kroner.svg','./assets/bank-card.svg'].map(p=>cache.match(p)))).every(r=>r?.ok)
  },expected)
  assert.ok(hasAll,phone+' offline files missing')
  await ctx.setOffline(true)
  if(engine===chromium)await p.reload({waitUntil:'domcontentloaded'})
  await p.waitForSelector('.buyline')
  await p.waitForFunction(()=>document.body.innerText.includes('Lagret meny'))
  const offline=await p.locator('.buyline').count()
  assert.equal(offline,3)
  await ctx.setOffline(false)
  // “Se meny” belongs to the truck picker. The menu shows its dish count.
  await p.waitForFunction(()=>navigator.onLine&&online&&!service.cached&&
    document.querySelector('.truckcover .subrow')?.innerText.includes('Meny · 3 retter')&&
    !document.body.innerText.includes('Lagret meny')&&document.querySelector('.buyline:enabled'))
  assert.doesNotMatch(await p.innerText('#app'),/Testbestilling|Demoordre|Stripe|4242/i)
  assert.deepEqual(bad,[])
  console.log('PASS',phone,'live worker active, offline menu, reconnect, no film, payment or unexpected actions',engine===chromium?'with offline reload':'in active tab')
 }finally{await b.close()}
}
