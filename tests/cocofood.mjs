// Real upload files with local provider substitutes. WebKit on Windows
// bypasses browser routing for media, so its video host is a loopback server.
import {readFile,readdir,stat} from 'node:fs/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chromium,webkit,devices} from 'playwright-core'
import {PNG} from 'pngjs'
import jsQR from 'jsqr'
import {privateFixture} from './sandbox-fixture.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'
import {storefront,mediaOrigin,project} from '../server/cocofood.mjs'

const folder='.coco/cocofood/',root=folder+'site/'
const source=await readFile(root+'site.js','utf8')
const config=JSON.parse(source.match(/^window\.COCO_SITE=Object\.freeze\((.*)\)\s*$/)[1])
const settings=JSON.parse(await readFile('wrangler.cocofood.jsonc','utf8'))
assert.equal(config.publicUrl,'https://cocofood.no/')
assert.equal(config.testOnly,true)
assert.equal(config.api,project+'/functions/v1/coco')
assert.equal(settings.assets.directory,'./'+root.slice(0,-1))
assert.deepEqual(settings.routes,[{pattern:'cocofood.no',custom_domain:true}])
assert.equal(settings.workers_dev,false)
assert.equal(settings.preview_urls,false)
assert.equal(settings.main,undefined)
assert.deepEqual(Object.keys(config).sort(),['api','films','publicUrl','smsSupport','supabase','testOnly'])
const publicFiles=new Set()
for(const file of await readdir(root,{recursive:true})){
  if(file==='assets')continue
  const name=file.replaceAll('\\','/')
  assert.match(name,/^(?:_headers|(?:assets\/)?[\w.-]+\.(?:js|html|css|webp|woff2|svg|json|png|txt))$/)
  assert.doesNotMatch(name,/sandbox|private|operator|secret|\.env/)
  assert.ok((await stat(root+name)).size<25*1024*1024)
  publicFiles.add(name)
}
const rules=await readFile(root+'_headers','utf8')
const policy=rules.match(/Content-Security-Policy: (.+)/)[1]
assert.ok(policy.includes("media-src 'self' "+mediaOrigin)&&policy.includes(project))
assert.match(rules,/X-Robots-Tag: noindex/)
assert.match(await readFile(root+'sw.js','utf8'),/coco-public-food-[a-f0-9]{16}/)
const notice=await readFile(root+'personvern.html','utf8')
assert.doesNotMatch(notice,/github/i)
assert.equal(notice.match(/Cloudflare/g).length,4)
const movies=new Map()
for(const cut of ['tall','wide']){
  const original=await readFile('street-duo/assets/rhythm-'+cut+'.mp4')
  const hash=createHash('sha256').update(original).digest('hex').slice(0,16)
  const key='rhythm-'+cut+'-'+hash+'.mp4'
  assert.equal(config.films[cut],mediaOrigin+'/'+key)
  assert.ok(original.equals(await readFile(folder+'media/'+key)))
  movies.set(config.films[cut],original)
}
assert.equal((await readdir(folder+'media')).length,2)
console.log('PASS public files only, approved films, privacy notice, restricted origin and release-specific offline cache')

for(const [engine,name] of [[chromium,'Pixel 7'],[webkit,'iPhone 13']]){
  const fixture=await privateFixture({site:true})
  const {f,build}=fixture
  const shop=await build({COCO_TEST_SITE_URL:storefront,COCO_TEST_VIPPS_SIMULATION:'on'})
  const browser=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
  const errors=[],requests=[]
  let failFilm=false
  const media=createServer((req,res)=>{
    const href=mediaOrigin+req.url,data=movies.get(href)
    if(!data){res.writeHead(404);return res.end()}
    requests.push(href)
    if(failFilm){res.writeHead(503);return res.end()}
    const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    const start=Number(range?.[1]||0),end=Math.min(Number(range?.[2]||data.length-1),data.length-1)
    const headers={'Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Type':'video/mp4'}
    if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+data.length
    res.writeHead(range?206:200,headers)
    res.end(data.subarray(start,end+1))
  })
  media.listen(0,'127.0.0.1')
  await once(media,'listening')
  const local='http://127.0.0.1:'+media.address().port
  const nativeMedia=value=>engine===webkit?value.replaceAll(mediaOrigin,local):value
  try{
    await f.db.query('update coco.store set config=$1::text::jsonb',[JSON.stringify(initial)])
    const tab=async(staff=false)=>{
      const ctx=await browser.newContext({...devices[name],serviceWorkers:'block',locale:'nb-NO'})
      ctx.setDefaultTimeout(11000)
      if(staff)await ctx.addInitScript(origin=>{
        if(location.origin===origin)localStorage.setItem('coco.session',JSON.stringify({access_token:'boss',expires_at:Date.now()/1000+3600}))
      },new URL(storefront).origin)
      await ctx.route('**/*',async r=>{
        const req=r.request(),href=req.url(),url=new URL(href)
        if(href===config.api){
          const res=await shop.respond(new Request(href,{method:req.method(),headers:{...req.headers(),origin:new URL(storefront).origin},body:req.postData()||undefined}))
          return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})
        }
        if(movies.has(href)||url.origin===local){
          const headers=req.headers().range?{range:req.headers().range}:{}
          const response=await fetch(local+url.pathname,{headers})
          return r.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())})
        }
        const file=url.pathname.slice(1)||'index.html'
        if(href.startsWith(storefront)&&publicFiles.has(file)&&file!=='_headers'&&req.method()==='GET'){
          if(file==='site.js')return r.fulfill({contentType:'text/javascript',body:nativeMedia(source)})
          return r.fulfill({path:root+file,headers:{'content-security-policy':nativeMedia(policy),'referrer-policy':'no-referrer'}})
        }
        errors.push(url.origin+url.pathname)
        return r.abort()
      })
      const p=await ctx.newPage()
      p.on('pageerror',e=>errors.push(e.message))
      return p
    }
    const p=await tab()
    await p.goto(storefront+'#menu-taco')
    await p.click('[data-do="dish:pollo"]:visible')
    await p.check('#buildmeal [name=omit][value="0"]')
    await p.check('#buildmeal [name=extras][value="0"]')
    await p.click('[data-do="quantity:1"]:visible')
    await p.click('#buildmeal .paybtn')
    await p.waitForSelector('#guest .paybtn:enabled')
    assert.equal(p.url(),storefront+'#checkout')
    assert.ok(await p.locator('#guest [name=phone]').evaluate(e=>e.required))
    assert.equal(await p.locator('#guest input[name=payment]').count(),0)
    await p.fill('#guest [name=name]','Local')
    await p.fill('#guest [name=phone]',fixture.contact)
    await p.click('#guest .paybtn')
    await p.waitForSelector('.payment-step:visible')
    assert.equal(p.url(),storefront+'#checkout-pay')
    assert.deepEqual(await p.locator('.method-choice input').evaluateAll(list=>list.map(m=>[m.value,m.disabled])),[['vipps',false],['cash',false],['stripe',false]])
    const marks=p.locator('.method-choice img.method-icon')
    assert.deepEqual(await marks.evaluateAll(imgs=>imgs.map(i=>i.getAttribute('src'))),
      ['assets/vipps-orange.svg','assets/kroner.svg','assets/bank-card.svg'])
    await marks.evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
    assert.ok(await marks.evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0&&i.alt===''&&i.clientWidth>=54)))
    await p.screenshot({path:folder+'methods-'+engine.name()+'.png',scale:'css',animations:'disabled'})
    assert.doesNotMatch(await p.innerText('#app'),/test|stripe|4242|2 SMS|demo/i)
    await p.check('#guest input[value=cash]')
    assert.equal(f.intents.size,0)
    await p.check('#guest input[value=stripe]')
    await p.screenshot({path:folder+'payment-'+engine.name()+'.png',scale:'css'})
    await p.click('#confirm-method')
    await p.waitForSelector('#awaiting-payment')
    assert.equal(f.latest().amount,28800)
    assert.equal((await fixture.signed('succeeded')).status,200)
    await shop.work()
    await p.waitForSelector('.tickethead strong')
    assert.equal(await p.innerText('.tickethead strong'),'D001')
    assert.equal(f.messages.length,1)
    const href=f.messages[0].Body.split(/\s+/).at(-1)
    assert.ok(href.startsWith(storefront+'#receipt-'))
    const receipt=await tab()
    await receipt.goto(href)
    await receipt.waitForSelector('.tickethead strong')
    assert.equal(await receipt.innerText('.tickethead strong'),'D001')
    await receipt.close()
    const w=await tab()
    await w.goto(storefront+'#menu-taco')
    await w.click('[data-do="dish:pollo"]:visible')
    await w.click('#buildmeal .paybtn')
    await w.fill('#guest [name=name]','Lena')
    await w.fill('#guest [name=phone]',fixture.contact)
    await w.click('#guest .web-only')
    await w.check('#guest input[value=vipps]')
    assert.match(await w.innerText('#confirm-method'),/Bekreft med Vipps/)
    await w.screenshot({path:folder+'vipps-'+engine.name()+'.png',scale:'css',animations:'disabled'})
    await w.click('#confirm-method')
    await w.waitForSelector('.tickethead strong')
    assert.equal(await w.innerText('.tickethead strong'),'D002')
    assert.match(await w.innerText('.line-head'),/1 foran deg/)
    assert.doesNotMatch(await w.innerText('#app'),/test|stripe|4242|2 SMS|demo/i)
    assert.equal(f.intents.size,1)
    assert.equal(f.messages.length,1)
    await w.reload()
    await w.waitForSelector('.tickethead strong')
    assert.equal(await w.innerText('.tickethead strong'),'D002')
    await w.close()
    const office=await tab(true)
    await office.goto(storefront+'#manage')
    await office.click('[data-do="moreTools"]:visible')
    await office.click('[data-do="section:qr"]:visible')
    await office.waitForSelector('#download[href]')
    await office.selectOption('[name=destination]','menu-taco')
    assert.ok(await office.isVisible('.qr-note'))
    const png=PNG.sync.read(Buffer.from((await office.getAttribute('#download','href')).split(',')[1],'base64'))
    assert.equal(jsQR(new Uint8ClampedArray(png.data),png.width,png.height)?.data,storefront+'#menu-taco')
    await office.close()
    assert.equal(requests.length,0)
    console.log('PASS',name,'truck QR, checkout, simulated Stripe, custom receipt and demo QR download, no video')
    await p.goto(storefront+'#home')
    await p.waitForFunction(movie=>document.querySelector('video')?.src===movie,nativeMedia(config.films.tall))
    await p.waitForFunction(()=>document.querySelector('.filmstage img')?.naturalWidth>0)
    await p.waitForFunction(()=>{const v=document.querySelector('video');return v.currentTime>0||v.error})
    const result=await p.locator('video').evaluate(v=>({position:v.currentTime,error:v.error?.code}))
    assert.ok(result.position>0,JSON.stringify({name,result,requests,errors}))
    assert.ok(requests.length&&requests.every(url=>url===config.films.tall))
    failFilm=true
    await p.setViewportSize({width:880,height:390})
    await p.waitForFunction(movie=>document.querySelector('video')?.src===movie,nativeMedia(config.films.wide))
    await p.waitForFunction(()=>!!document.querySelector('video')?.error)
    assert.ok(requests.includes(config.films.wide))
    await p.waitForFunction(()=>document.querySelector('.filmstage img')?.src.endsWith('rhythm-wide.webp')&&document.querySelector('.filmstage img').naturalWidth>0)
    await p.click('.maincta')
    await p.waitForSelector('.markettruck')
    assert.deepEqual(errors,[])
    console.log('PASS',name,'portrait film, landscape local poster and ordering during a media outage')
  }finally{media.close();await browser.close();await f.close()}
}
