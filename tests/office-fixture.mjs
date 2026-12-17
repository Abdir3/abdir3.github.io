import {spawn} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium,webkit,devices} from 'playwright-core'
import assert from 'node:assert/strict'
export async function office(engineName,port,run,{reportKey=''}={}){
 const engine=engineName==='webkit'?webkit:chromium
 const model=engine===webkit?'iPhone 13':'Pixel 7'
 const dir='.coco/office-'+port+'-'+Date.now(),out='.coco/office'
 const child=spawn(process.execPath,['server/local.mjs'],{env:{...process.env,COCO_DIR:dir,COCO_LOCAL_REPORT_KEY:reportKey,COCO_EPHEMERAL:'1',PORT:String(port)},stdio:['ignore','pipe','inherit']})
 const local='http://127.0.0.1:'+port+'/'
 let b
 try{
   await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',()=>reject(Error('Local fixture unavailable')))})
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
   const url=(await readFile(dir+'/operator.url.txt','utf8')).trim()
   const op=async(action,payload={})=>{
     const res=await fetch(local+'api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+url.split('operator-')[1]},body:JSON.stringify({action,p:payload})})
     const data=await res.json()
     if(!res.ok)throw Error('Fixture '+action+' '+data.message)
     return data
   }
   await run({p,ctx,url,local,op,tap,snap,model,b})
   assert.deepEqual(errors,[])
 }finally{await b?.close();child.kill()}
}
