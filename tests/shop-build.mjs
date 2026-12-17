import {execFileSync} from 'node:child_process'
import {readFile,readdir,stat} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'
import jsQR from 'jsqr'

export const project='https://fixture.supabase.co',api=project+'/functions/v1/coco'
export const folder='.coco/verify-site/'

// Exercise the shipping build with a fake project and no provider access.
export async function buildShop(base){
  const sentinel='isolated-fixture-do-not-publish'
  execFileSync(process.execPath,['server/build.mjs','--verify'],{env:{
   ...process.env,PUBLIC_SITE_URL:base,PUBLIC_SUPABASE_URL:project,
   OWNER_EMAIL:sentinel,PUBLIC_SMS_SUPPORT:'',STRIPE_SECRET_KEY:sentinel,
   XAI_API_KEY:sentinel,TWILIO_SECRET:sentinel,PUBLIC_SUPABASE_PUBLISHABLE_KEY:sentinel
  },stdio:['ignore','ignore','inherit']})
  const src=await readFile(folder+'site.js','utf8')
  assert.ok(src.includes(base))
  assert.ok(!src.includes(sentinel)&&!src.includes('github.io'))
  const files=await readdir(folder,{recursive:true})
  assert.ok(files.some(f=>f.includes('rhythm-tall.mp4')))
  assert.ok(files.some(f=>f.includes('rhythm-wide.mp4')))
  for(const path of files){
   assert.doesNotMatch(path,/\.env|operator|[.]sql|\.url|\.pem|^server|^tests|^private|^node_modules/)
   assert.ok((await stat(folder+path)).size<25*1024*1024)
  }
  const headers=await readFile(folder+'_headers','utf8')
  assert.ok(headers.includes(new URL(base).pathname+'sw.js'))
  const csp=headers.match(/Content-Security-Policy: (.+)/)[1]
  assert.ok(csp.includes(project))
  return {'content-security-policy':csp,'referrer-policy':'no-referrer'}
}

export async function checkSign(page,base){
 await page.goto(base+'#manage')
 await page.waitForSelector('.workspace')
 await page.locator('[data-do="moreTools"]:visible').first().click()
 await page.locator('[data-do="section:qr"]:visible').first().click()
 await page.waitForSelector('#download-pdf[href]')
 await page.selectOption('[name=destination]','menu-taco')
 assert.equal(await page.locator('.qr-note').count(),0)
 const target=base+'#menu-taco'
 assert.equal(await page.getAttribute('#target','href'),target)
 const png=(await page.getAttribute('#download','href')).split(',')[1]
 const {data,width,height}=PNG.sync.read(Buffer.from(png,'base64'))
 assert.equal(jsQR(new Uint8ClampedArray(data),width,height)?.data,target)
 const ready=page.waitForEvent('download')
 await page.click('#download-pdf')
 const pdf=await ready
 assert.ok((await readFile(await pdf.path())).includes(Buffer.from(target)))
 await page.close()
}
