import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright-core'
import {PNG} from 'pngjs'
import jsQR from 'jsqr'
const out='.coco/qr', dir='.coco/verify-qr-'+Date.now(),port=48764
const local='http://127.0.0.1:'+port+'/'
const child=spawn(process.execPath,['server/local.mjs'],{env:{...process.env,PORT:String(port),COCO_DIR:dir,COCO_EPHEMERAL:'1'},stdio:['ignore','pipe','inherit']})
const browser=await chromium.launch({channel:'chrome',headless:true})
const decode=buf=>{const {width,height,data}=PNG.sync.read(buf);return jsQR(new Uint8ClampedArray(data),width,height)?.data}
try{
 await mkdir(out,{recursive:true})
 await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',()=>reject(Error('Local fixture unavailable')))})
 const verifyPDF=(buf,target)=>{
   const render=spawnSync('pdftoppm',['-png','-r','110','-singlefile','-'],{input:buf,maxBuffer:10e6})
   if(render.error?.code!=='ENOENT'){assert.equal(render.status,0);assert.equal(decode(render.stdout),target)}
   const meta=spawnSync('pdfinfo',['-'],{input:buf,encoding:'utf8'})
   if(meta.error?.code!=='ENOENT'){
    assert.equal(meta.status,0)
    assert.match(meta.stdout,/Pages:\s+1\s/)
    assert.match(meta.stdout,/Page size:\s+59\d[.\d]* x 84\d[.\d]* pts/)
   }
 }
 const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true})
 page.setDefaultTimeout(6000)
 await page.route('**/*',route=>route.request().url().startsWith(local)?route.continue():route.abort())
 await page.goto((await readFile(dir+'/operator.url.txt','utf8')).trim())
 const tap=async k=>{
   const item=page.locator('[data-do="'+k+'"]:visible').first()
   if(k.startsWith('section:')&&!await item.count())await page.click('[data-do="moreTools"]')
   await item.click({timeout:5500})
 }
 await page.waitForSelector('.workspace')
 await page.selectOption('[data-lang]','en')
 await page.getByText('Overview',{exact:true}).first().waitFor()
 await tap('section:qr')
 await page.waitForSelector('#download-pdf[href]')
 const ids=await page.locator('[name=destination] option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(v=>v.startsWith('menu-')||v==='market'))
 assert.deepEqual(new Set(ids),new Set(['menu-taco','menu-gyros','menu-crepe','menu-thai','market']))
 for(const dest of ids){
  await page.selectOption('[name=destination]',dest)
  const target='https://abdir3.github.io/street-duo/#'+dest
  assert.equal(await page.getAttribute('#target','href'),target)
  for(const control of ['#download','#download-pdf']){
   const result=page.waitForEvent('download')
   await page.click(control)
   const d=await result,file=out+'/'+d.suggestedFilename()
   await d.saveAs(file)
   const data=await readFile(file)
   if(file.endsWith('.png'))assert.equal(decode(data),target)
   else{
    assert.ok(data.toString().includes(target))
    verifyPDF(data,target)
   }
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  const printed=await page.pdf({format:'A4',printBackground:false})
  verifyPDF(printed,target)
  if(dest==='menu-taco')await page.screenshot({path:'.coco/sign-screen.png',fullPage:true})
  console.log('PASS QR and A4 print',dest)
 }
 await tap('section:trucks');await tap('truckEdit:taco')
 await page.fill('#truckform [name=name]','Updated Taco')
 await page.click('#truckform button:not([type=button])')
 await page.waitForSelector('#truckform',{state:'hidden'})
 await tap('section:qr')
 await page.waitForSelector('#download-pdf[href]')
 assert.equal(await page.getAttribute('#target','href'),'https://abdir3.github.io/street-duo/#menu-taco')
 assert.match(await page.innerText('#qr-title'),/Updated Taco/)
 console.log('PASS same URL after rename')
 const safari=await webkit.launch({headless:true})
 try{
  const p=await safari.newPage({viewport:{width:320,height:650}})
  p.setDefaultTimeout(6500)
  await p.route('**/*',route=>[local,'blob:'+local].some(a=>route.request().url().startsWith(a))?route.continue():route.abort())
  await p.goto((await readFile(dir+'/operator.url.txt','utf8')).trim())
  await p.waitForSelector('.workspace')
  await p.click('[data-do="moreTools"]')
  await p.click('[data-do="section:qr"]:visible')
  await p.waitForSelector('#download-pdf[href]')
  for(const dest of ids){
   await p.selectOption('[name=destination]',dest)
   const target='https://abdir3.github.io/street-duo/#'+dest
   const download=p.waitForEvent('download')
   await p.click('#download-pdf')
   const result=await download
   assert.equal(result.suggestedFilename(),'COCO-'+dest+'.pdf')
   verifyPDF(await readFile(await result.path()),target)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   await p.locator('#qr').evaluate(cv=>cv.scrollIntoView({block:'center',behavior:'instant'}))
   if(dest==='menu-taco')await p.screenshot({path:'.coco/sign-screen-rtl.png'})
   assert.equal(decode(await p.locator('#qr').screenshot()),target)
  }
  console.log('PASS WebKit 320px RTL posters and PDF targets')
 }finally{await safari.close()}
}finally{await browser.close();child.kill()}
