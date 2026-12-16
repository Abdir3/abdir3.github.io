// Public board only. Recreate heavy service without putting a single order in a database.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {mkdir} from 'node:fs/promises'

const origin='https://coco.invalid'
const trucks=['COCO Taco','Holy Gyros','Thai Food','Crêpe','Vogn 5','Vogn 6'].map((name,i)=>({id:'v'+i,name}))
const catalog={rev:1,config:{trucks,menu:[],pause:[],stops:[],currency:'NOK'}}
const row=(i,status=2)=>({truck:trucks[i%trucks.length].id,num:42+Math.floor(i/trucks.length),status})
const lineup=n=>Array.from({length:n},(_,i)=>row(i,i%5<3?2:i%2))
const out='.coco/board'
await mkdir(out,{recursive:true})
for(const [engine,opts] of [[webkit,{}],[chromium,{channel:'chrome'}]]){
 const browser=await engine.launch(opts)
 const errors=[]
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block'})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6000)
  let board=[row(0),row(1)]
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url())
   if(u.origin!==origin)return r.abort()
   if(u.pathname==='/api'){
     assert(!r.request().headers().authorization)
     const {action}=r.request().postDataJSON()
     assert.ok(['catalog','board'].includes(action),action)
     return r.fulfill({json:action==='catalog'?catalog:board})
   }
   const file=u.pathname.slice(1)||'index.html'
   if(file==='site.js')return r.fulfill({contentType:'application/javascript',body:"window.COCO_SITE={api:'/api'}"})
   if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return r.fulfill({path:'street-duo/'+file})
   return r.abort()
  })
  await page.goto(origin+'/#display')
  await page.waitForSelector('.pickup b')
  await page.evaluate(async()=>{await document.fonts.ready;window.rings=0;ding=()=>window.rings++})
  assert.deepEqual(await page.locator('.pickup b small').allInnerTexts(),['COCO Taco','Holy Gyros'])
  const draw=async(list,n)=>{
    board=list
    await page.evaluate(()=>display())
    assert.equal(await page.evaluate(()=>window.rings),n)
  }
  await draw([row(1)],0)
  await draw([row(2)],1) // same digits but a different truck became ready
  await draw([row(2),row(1)],2)
  await draw([row(1),row(2)],2)
  await page.selectOption('#wall-filter','v2')
  assert.equal(await page.locator('.pickup b small').innerText(),'Thai Food')
  await draw([row(2),row(3)],2)
  await page.reload()
  await page.waitForSelector('.pickup b')
  assert.equal(await page.inputValue('#wall-filter'),'v2')
  await page.selectOption('#wall-filter','both')
  board=lineup(140)
  await page.evaluate(()=>display())
  const screens=[[320,568],[390,844],[844,390],[768,1024],[1366,768],[1920,1080]]
  for(const [width,height] of screens){
   await page.setViewportSize({width,height})
   await page.evaluate(async()=>{await document.fonts.ready;wallState.start=Date.now();paintWall()})
   const before=await page.locator('.wall-lane').last().innerText()
   await page.screenshot({path:out+'/'+engine.name()+'-'+width+'.png'})
   const stats=await page.evaluate(()=>[...document.querySelectorAll('.wallbar,.pickup section,.wall-lane')].map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]))
   assert.ok(stats.every(([,x,y])=>x<=1&&y<=1),JSON.stringify({width,stats}))
   await page.evaluate(()=>{wallState.start=Date.now()-7200;paintWall()})
   assert.notEqual(await page.locator('.wall-lane').last().innerText(),before)
  }
  await page.setViewportSize({width:360,height:740})
  await page.evaluate(()=>{
   config.trucks[0].name='COCO Strawberry & chocolate crêpes · Karl Johan'
   paintWall()
  })
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.wall-lane')].every(e=>e.scrollHeight<=e.clientHeight+1)))
  await page.selectOption('[data-lang]','fa')
  await page.waitForSelector('html[dir=rtl] .pickup b')
  assert.equal(await page.locator('.pickup bdi').first().getAttribute('dir'),'ltr')
  await page.screenshot({path:out+'/'+engine.name()+'-fa.png'})
  await page.context().setOffline(true)
  await page.waitForSelector('.wall-offline')
  assert.ok(await page.locator('.pickup b').count())
  await page.context().setOffline(false)
  await page.waitForSelector('.wall-offline',{state:'hidden'})
  assert.deepEqual(errors,[])
  console.log('PASS',engine.name(),'pickup sound + truck filter + 140 tickets + 6 screens + RTL + reconnection')
 }finally{await browser.close()}
}
