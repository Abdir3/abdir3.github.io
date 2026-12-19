import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:47820/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname))
const errors=[]
const out='.coco/screens'
await mkdir(out,{recursive:true})
const chrome=await chromium.launch({channel:'chrome',headless:true})
try{
 for(const [label,width,height] of [['desktop',1440,900],['mobile',390,844],['small',360,700]]){
   const page=await chrome.newPage({viewport:{width,height},deviceScaleFactor:1})
   page.on('pageerror',e=>errors.push([label,e.message]))
   page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,100))})
   await page.goto(base.href)
   const shot=async n=>{await page.waitForTimeout(800);await page.screenshot({path:out+'/'+label+n+'.png'})}
   await shot('')
   if(label!=='mobile')continue
   for(const view of ['market','menu-taco','trucks','manage','locations','display']){
     await page.goto(new URL('#'+view,base).href)
     await shot(view)
   }
   await page.close()
 }
 assert.deepEqual(errors,[])
}finally{await chrome.close()}
