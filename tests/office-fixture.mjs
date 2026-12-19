import {privateService} from './private-service.mjs'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import assert from 'node:assert/strict'
export async function office(engineName,label,run,{reportKey=''}={}){
 const engine=engineName==='webkit'?webkit:chromium
 const model=engine===webkit?'iPhone 13':'Pixel 7'
 const out='.coco/office'
 const {local,url,stop}=await privateService('office-'+label,reportKey)
 let b
 try{
   await mkdir(out,{recursive:true})
   b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
   const ctx=await b.newContext({...devices[model],serviceWorkers:'block',locale:'nb-NO'})
   const p=await ctx.newPage()
   p.setDefaultTimeout(7000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   if(process.env.COCO_MAP_PREVIEW!=='1')await ctx.route('**/*',route=>(route.request().url().startsWith(local)||route.request().url().startsWith('blob:'+local))?route.continue():route.abort())
   const tap=async name=>{
    const loc=p.locator('[data-do="'+name+'"]:visible').first()
    if(name.startsWith('section:')&&!await loc.count())await p.click('[data-do=moreTools]')
    await loc.click()
   }
   const snap=async name=>{
      await p.evaluate(()=>document.fonts.ready)
      const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      assert.ok(overflow<=1,name+' overflow '+overflow)
      await p.screenshot({scale:'css',path:out+'/'+engineName+'-'+name+'.png'})
   }
   const op=async(action,payload={})=>{
     const res=await fetch(local+'api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+url.split('operator-')[1]},body:JSON.stringify({action,p:payload})})
     const data=await res.json()
     if(!res.ok)throw Error('Fixture '+action+' '+data.message)
     return data
   }
   await run({p,ctx,url,local,op,tap,snap,model,b})
   assert.deepEqual(errors,[])
 }finally{try{await b?.close()}finally{await stop()}}
}
