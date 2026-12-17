// Check the public notices via the real booking page without sending a request.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {webkit,chromium} from 'playwright-core'
import {initial} from '../supabase/functions/coco/catalog.mjs'
await mkdir('.coco/notices',{recursive:true})
const base='https://coco.invalid/street-duo/'
for(const [engine,options] of [[webkit,{}],[chromium,{channel:'chrome'}]]){
 const browser=await engine.launch(options)
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:652},serviceWorkers:'block',reducedMotion:'reduce'})
  const errors=[]
  await ctx.route('**/*',r=>{
   const request=r.request(),url=request.url()
   if(url===base+'api'&&request.method()==='POST'&&request.postDataJSON().action==='catalog')
    return r.fulfill({json:{config:initial,online:false,rev:1,demo:true}})
   if(!url.startsWith(base)||request.method()!=='GET'){errors.push(request.method());return r.abort()}
   const file=new URL(url).pathname.slice('/street-duo/'.length)||'index.html'
   if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:"window.COCO_SITE={api:'"+base+"api'}"})
   if(!/^(?:assets\/)?[\w-]+\.[\w]+$/.test(file))return r.abort()
   return r.fulfill({path:'street-duo/'+file})
  })
  for(const [lang,anchor,phrase] of [['nb','bestilling','ekte forespørsel'],['en','en','real enquiry'],['fa','fa','واقعی']]){
   const page=await ctx.newPage()
   page.setDefaultTimeout(5200)
   page.on('pageerror',e=>errors.push(e.name))
   await page.addInitScript(lang=>localStorage.setItem('coco.lang',JSON.stringify(lang)),lang)
   await page.goto(base+'#booking')
   await page.waitForSelector('#booking')
   const note=page.locator('#booking .privacy-note')
   assert.ok((await page.innerText('.booking-notice')).includes(phrase))
   assert.equal(await note.getAttribute('href'),'personvern.html#'+anchor)
   assert.ok(await page.evaluate(()=>{const d=document.querySelector('#sheet');return d.scrollWidth<=d.clientWidth+1}))
   await page.fill('#booking input[name=event]','COCO')
   const next=page.waitForEvent('popup')
   await note.click()
   const info=await next
   await info.waitForLoadState('domcontentloaded')
   await info.waitForSelector('#'+anchor)
   await info.evaluate(()=>document.fonts.ready)
   assert.ok((await info.innerText('article')).includes('Twilio'))
   assert.ok(await info.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' notice overflow')
   assert.equal(await info.evaluate(()=>!!window.opener),false)
   assert.ok((await info.locator('#'+anchor).boundingBox()).y<650)
   await info.screenshot({path:'.coco/notices/'+engine.name()+'-'+lang+'.png'})
   await info.close()
   assert.equal(await page.inputValue('#booking input[name=event]'),'COCO')
   await page.close()
  }
  assert.deepEqual(errors,[])
  console.log('PASS',engine.name(),'booking notice, private links, trilingual 320px, form retained')
 }finally{await browser.close()}
}
