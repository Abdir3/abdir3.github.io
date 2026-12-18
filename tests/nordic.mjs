// Network-isolated checks. Simulate missing street tiles and exercise both
// renderers, including the low-power fallback on a phone in landscape.
import assert from 'node:assert/strict'
import {office} from './office-fixture.mjs'
for(const [engine,port,flat] of [['chromium',47931,true],['webkit',47932,false]]){
 await office(engine,port,async({p,url,tap,snap,op})=>{
   await p.emulateMedia({reducedMotion:'reduce'})
   const assets=[]
   p.on('request',r=>{if(r.url().includes('/assets/'))assets.push(new URL(r.url()).pathname)})
   await p.setViewportSize({width:375,height:812})
   await p.goto(url)
   await p.waitForSelector('.shift-grid')
   await p.selectOption('[data-lang]','en')
   await p.waitForSelector('html[lang=en] .shift-grid')
   assert.ok(!assets.some(a=>/maplibre|nord-/.test(a)))
   if(flat)await p.evaluate(()=>{
     const get=HTMLCanvasElement.prototype.getContext
     HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)}
   })
   const markets=(await op('desk')).leads.filter(x=>x.data.lat!=null)
   assert.equal(markets.length,3)
   await tap('section:markets')
   await p.waitForSelector('.sky-ready .atlas-pin.cluster',{timeout:15500})
   assert.equal(await p.locator('.sky-ticket').count(),3)
   assert.doesNotMatch(await p.innerText('.sky-timeline'),/2,027/)
   await snap('markets-intro')
   if(flat){
     assert.equal(await p.getAttribute('.sky','data-engine'),'flat')
     assert.equal(await p.locator('.sky-tilt:visible').count(),0)
     assert.ok(!assets.some(a=>/maplibre/.test(a)))
   }else if(await p.locator('.sky-tilt:visible').count()){
     await tap('mapTilt')
     await p.waitForFunction(()=>marketMap?.pitch()>=35)
     await p.waitForSelector('.atlas-pin.cluster:visible')
     await p.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('nord-elevation.png')))
     await snap('markets-tilt')
     await tap('mapTilt')
     await p.waitForFunction(()=>marketMap?.pitch()<1)
   }
   await p.locator('.atlas-pin.cluster i').click()
   await p.waitForFunction(()=>marketMap.getZoom()>6)
   await p.waitForFunction(()=>marketMap.getZoom()<=7.5&&marketMap.getZoom()>6,null,{timeout:7000})
   await tap('mapExtent')
   await p.waitForSelector('.atlas-pin.cluster')
   await tap('mapCountry:SE')
   await p.waitForSelector('.sky-empty')
   assert.match(await p.innerText('.sky-empty'),/Sweden/)
   await p.waitForSelector('.atlas-pin',{state:'detached'})
   assert.equal(await p.locator('.atlas-pin').count(),0)
   assert.equal(await p.getAttribute('.sky-scope[data-do="mapCountry:SE"]','aria-pressed'),'true')
   await p.waitForSelector('.sky-city.city-SE')
   await p.locator('.sky-city.city-SE').first().click()
   await p.waitForSelector('.area-selection')
   await p.waitForSelector('.sky-center')
   await tap('mapExtent')
   await tap('mapCountry:NO')
   await p.waitForSelector('.sky-ticket')
   assert.equal(await p.locator('.sky-ticket').count(),3)
   await tap('mapPlay')
   await p.waitForSelector('.is-playing .sky-focus')
   const first=await p.getAttribute('.sky-focus','data-market')
   await p.waitForFunction(id=>document.querySelector('.sky-focus')?.dataset.market!==id,first,{timeout:8500})
   await tap('mapPlay')
   assert.equal(await p.locator('.is-playing').count(),0)
   await tap('mapStep:prev')
   assert.equal(await p.getAttribute('.sky-focus','data-market'),first)
   await p.waitForFunction(()=>marketMap.getZoom()<=7.5)
   await snap('markets-offline')
   await tap('mapExit')
   await tap('mapExtent')
   await p.setViewportSize({width:740,height:360})
   await p.waitForTimeout(240)
   await p.locator('.sky-ticket').first().click()
   await p.waitForSelector('.sky-description')
   await snap('markets-landscape')
   await p.click('.sky-description')
   assert.equal(await p.locator('.directions-link').count(),1)
   await tap('close')
   await tap('mapExit')
   await p.fill('#town-search','Seljord')
   await tap('pickTown:0')
   await p.waitForSelector('.area-selection')
   await p.waitForSelector('.sky-ticket')
   await snap('markets-area-landscape')
   await tap('clearTown')
   await tap('atlasMode:list')
   await p.waitForSelector('.market-line')
   assert.equal(await p.locator('.sky').count(),0)
   assert.equal(await p.evaluate(()=>marketMap===null),true)
   // A mobile radio may stall forever without raising tileerror. The map
   // must keep the same selected venue, then recover when tiles are available.
   const roads='https://tile.openstreetmap.org/**'
   const png=Buffer.from(await p.evaluate(()=>{
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=256
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='#fa00f0'
     ctx.fillRect(0,0,256,256)
     return canvas.toDataURL().split(',')[1]
   }),'base64')
   const fixture={body:png,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}}
   await p.setViewportSize({width:360,height:740})
   await p.route(roads,route=>route.fulfill(fixture))
   await tap('atlasMode:map')
   await p.waitForSelector('.sky-ready .sky-ticket',{timeout:16000})
   // Use a different venue for the success case so Chromium cannot reuse
   // a decoded image from this document during the outage below.
   await p.locator('.sky-ticket').last().click()
   await p.waitForFunction(()=>marketMap.getZoom()>10)
   await p.waitForTimeout(4200)
   assert.ok(await p.evaluate(()=>marketMap.getZoom()>10),'Healthy street tiles should stay in focus')
   assert.equal(await p.locator('.sky-notice:visible').count(),0)
   // A successful network response and a high zoom alone are insufficient.
   // Sample the real composited viewport to detect a layer hiding the roads.
   const photo=await p.screenshot({scale:'css'})
   const fraction=await p.evaluate(async src=>{
     const img=new Image()
     img.src='data:image/png;base64,'+src
     await img.decode()
     const canvas=document.createElement('canvas')
     canvas.width=img.width;canvas.height=img.height
     const ctx=canvas.getContext('2d')
     ctx.drawImage(img,0,0)
     const pixels=ctx.getImageData(0,0,img.width,img.height).data
     let visible=0
     for(let i=0;i<pixels.length;i+=4){
       if(pixels[i]>130&&pixels[i+1]<95&&pixels[i+2]>120)visible++
     }
     return visible/(img.width*img.height)
   },photo.toString('base64'))
   assert.ok(fraction>.12,'Street fixture is obscured, visible fraction '+fraction)
   const renderer=await p.getAttribute('.sky','data-engine')
   await tap('atlasMode:list')
   await p.waitForSelector('.market-line')
   await p.unroute(roads)
   let release,hits=0
   const blocked=new Promise(resolve=>{release=resolve})
   await p.route(roads,async route=>{hits++;await blocked;await route.abort().catch(()=>{})})
   try{
     await tap('atlasMode:map')
     await p.waitForSelector('.sky-ready .sky-ticket',{timeout:16000})
     await p.locator('.sky-ticket').first().click()
     await p.waitForFunction(()=>marketMap.getZoom()>10)
     await p.waitForSelector('.sky-notice:visible')
     const chosen=await p.getAttribute('.sky-focus','data-market')
     await p.waitForFunction(()=>marketMap.getZoom()<=7.5&&marketMap.getZoom()>6,null,{timeout:8500})
     assert.ok(hits>0)
     assert.match(await p.innerText('.sky-notice'),/regional map/)
     assert.equal(await p.getAttribute('.sky-focus','data-market'),chosen)
     await snap('markets-stalled')
     if(await p.evaluate(()=>marketMap.gl)){
       // Simulate the renderer switching mid-visit on a low-power device.
       await tap('mapStep:next')
       await p.waitForFunction(()=>marketMap.getZoom()>10)
       const target=await p.getAttribute('.sky-focus','data-market')
       await p.evaluate(()=>document.querySelector('#venue-map canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true})))
       await p.waitForFunction(()=>marketMap&&!marketMap.gl&&marketMap.getZoom()>6&&marketMap.getZoom()<=7.5,null,{timeout:12500})
       assert.equal(await p.getAttribute('.sky-focus','data-market'),target)
       await snap('markets-renderer')
       console.log('PASS',engine,'regional fallback after losing terrain during a venue search')
     }
   }finally{release();await p.unroute(roads)}
   await tap('atlasMode:list')
   await p.waitForSelector('.market-line')
   if(renderer==='terrain'){
     await tap('atlasMode:map')
     await p.waitForSelector('.sky-ready[data-engine="flat"]')
     await tap('atlasMode:list')
   }
   console.log('PASS',engine,renderer,'healthy streets, stalled fallback and map recovery')
   assert.deepEqual((await op('desk')).leads.filter(x=>x.data.lat!=null),markets)
   console.log('PASS',engine,'Nordic map, country filters, cluster, tour, offline fallback, landscape, no market mutations')
 })
}
