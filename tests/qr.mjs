import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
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
    const r=spawnSync('pdftoppm',['-png','-r','110','-singlefile',file],{maxBuffer:10e6})
    if(r.error?.code!=='ENOENT'){assert.equal(r.status,0);assert.equal(decode(r.stdout),target)}
   }
  }
  console.log('PASS QR',dest)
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
}finally{await browser.close();child.kill()}
