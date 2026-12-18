// Layout data lives only in the isolated browser. No checkout or staff edits.
import assert from 'node:assert/strict'
import {office} from './office-fixture.mjs'

const sizes=[[320,568],[360,640],[393,852],[568,320],[740,360],[820,1180],[900,700],[1024,768],[1366,768]]
async function check(p,engine,view,lang){
 for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   const failures=await p.evaluate(async()=>{
     await document.fonts.ready
     const issues=[]
     const selectors='html,.topline,.orderwrap,.trucksgrid,.markettruck,.markettruck h2,.choicecopy,.truckcover,.categories,.category,.foodgrid,.buyline,.itemdetails'
     for(const el of document.querySelectorAll(selectors)){
       const box=el.getBoundingClientRect()
       if(box.width&&(el.scrollWidth>el.clientWidth+1||box.x< -1||box.right>innerWidth+1)){
         issues.push([el.className||el.tagName,el.clientWidth,el.scrollWidth])
       }
     }
     const boxes=Array.from(document.querySelectorAll('.markettruck'),el=>el.getBoundingClientRect())
     if(boxes.length>1&&boxes[0].top!==boxes[1].top)issues.push('trucks stacked')
     if(boxes.length===4&&innerWidth>=700&&boxes[0].top!==boxes[3].top)issues.push('wide trucks stacked')
     for(const dish of document.querySelectorAll('.buyline:not([hidden])')){
       const art=dish.querySelector('.dish').getBoundingClientRect()
       const label=dish.querySelector('.itemdetails').getBoundingClientRect()
       if(art.width<70||art.height<85||(document.dir==='rtl'?art.left<label.right:art.right>label.left)){
         issues.push('dish photo and text are not side by side')
       }
     }
     return issues.slice(0,4)
   })
   assert.deepEqual(failures,[],[engine,lang,view,width,height,JSON.stringify(failures)].join(' '))
 }
}
for(const engine of ['chromium','webkit'])await office(engine,48661,async({p,local,snap})=>{
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.goto(local+'#market')
 await p.waitForSelector('.markettruck')
 for(const lang of ['nb','en','fa']){
   await p.evaluate(l=>replaceLang(l),lang)
   await p.waitForSelector('html[lang="'+lang+'"] .markettruck')
   await check(p,engine,'market',lang)
   await p.evaluate(()=>{
     config.trucks=[...allTrucks(),{id:'mac',name:'Mac & Cheese',paint:'lime'},
       {id:'specials',name:'S'.repeat(35),location:'F'.repeat(42),paint:'lilac'}]
     shop()
   })
   assert.equal(await p.locator('.markettruck').count(),6)
   await check(p,engine,'six',lang)
   if(lang==='nb')await snap('six-trucks')
   await p.locator('.markettruck.taco').click()
   await p.waitForSelector('.buyline:enabled')
   await check(p,engine,'menu',lang)
   await p.evaluate(()=>{
     const dishes=dishesFor('taco')
     dishes[1].sold=true
     dishes[0].category='K'.repeat(45)
     dishes[1].category='Tacos'
     shop()
   })
   assert.ok(await p.locator('.buyline:disabled').count()>=1)
   await check(p,engine,'categories',lang)
   await p.locator('.category').last().click()
   assert.equal(await p.locator('.buyline:visible').count(),1)
   await p.locator('.backlink').click()
   await p.waitForSelector('.markettruck')
   // Discard the in-memory additions before trying the original four again.
   await p.reload()
   await p.waitForSelector('.markettruck')
   assert.equal(await p.locator('.markettruck').count(),4)
 }
 console.log('PASS',engine,'market, six trucks, dish rows, sold out and categories ·',sizes.length,'viewports × 3 languages')
})
