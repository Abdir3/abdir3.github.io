import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const file=pathToFileURL('.coco/COCO-review.html').href
for(const [engine,width,height] of [[chromium,1366,768],[webkit,375,740],[chromium,320,634],[webkit,768,1024]]){
const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
try{
 const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'})
 p.setDefaultTimeout(3600)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,64)))
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('nonlocal')})
 await p.goto(file)
 await p.waitForSelector('h1')
 await p.evaluate(()=>document.fonts.ready)
 for(const type of ['webkit','chromium']){
   await p.locator('[data-device="'+type+'"]').click()
   const sceneCount=await p.locator('#jump option').count()
   assert.ok(sceneCount>=15)
   for(let i=0;i<sceneCount;i++){
    await p.selectOption('#jump',String(i))
    if(width<680)await p.click('.smallswitch button:nth-child(2)')
    const pos=await p.evaluate(async()=>{
     const figures=[...document.querySelectorAll('figure img')]
     await Promise.all(figures.map(x=>x.decode()))
     const f=document.querySelector('footer').getBoundingClientRect()
     return [document.documentElement.scrollWidth-innerWidth,figures.filter(i=>i.naturalWidth>200).length,Math.ceil(f.bottom)]
    })
    assert.ok(pos[0]<=1,width+' scene '+i+' overflow '+pos[0])
    assert.equal(pos[1],2)
    if(width<680||width>=1024)assert.ok(pos[2]<=height+1,width+' clipped footer '+i+' '+pos[2])
    if(type==='chromium'&&[3,10].includes(i))await p.screenshot({path:'.coco/review-'+width+'-'+i+'.png'})
   }
 }
 await p.click('.next');assert.equal(await p.inputValue('#jump'),'0')
 await p.click('.next')
 if(width<680)await p.click('.next')
 assert.equal(await p.inputValue('#jump'),'1')
 assert.deepEqual(errors,[])
 console.log('PASS',width,height,'Offline screens and controls')
}finally{await b.close()}
}
