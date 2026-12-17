// Static Pages build. Explicitly copy public files only.
import {cp,mkdir,writeFile,unlink} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.join(root,'.coco/site')
const {PUBLIC_SUPABASE_URL:supabase,PUBLIC_SUPABASE_PUBLISHABLE_KEY:publishable,PUBLIC_SMS_SUPPORT:smsSupport=''}=process.env
if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabase||'')||!/^sb_publishable_[\w-]+$/.test(publishable||''))throw Error('Supply the HTTPS Supabase project URL and a publishable client key only')
const assets=['anton.txt','dmsans.txt','vazirmatn.txt','yellowtail.txt','f2.woff2','f4.woff2','f5.woff2','brush.woff2','coco.svg','asado-nb.webp','food.webp','vans.webp','qr.js','leaflet.js','leaflet.css','leaflet-license.txt','collection.webp','crepe.webp','taco.webp','coco-loop.webp']
const files=['personvern.html','index.html','app.js','store.js','kitchen.js','management.js','qr-print.js','operations.js','shift.js','shift.css','voice.js','markets.js','markets.css','style.css','cinema.css','dish.css','sw.js','garage.js',...assets.map(f=>'assets/'+f)]
for(const cut of ['wide','tall'])files.push('assets/rhythm-'+cut+'.mp4','assets/rhythm-'+cut+'.webp')
await mkdir(out,{recursive:true})
for(const f of files)await cp(path.join(root,'street-duo',f),path.join(out,f))
// A previous build may have left retired exports behind in the staging folder.
for(const retired of ['serve','drive'])for(const cut of ['wide','square','tall'])for(const ext of ['mp4','webp']){
  await unlink(path.join(out,'assets',retired+'-'+cut+'.'+ext)).catch(err=>{if(err.code!=='ENOENT')throw err})
}
const site={supabase,publishable,api:supabase+'/functions/v1/coco',smsSupport}
await writeFile(path.join(out,'site.js'),'window.COCO_SITE=Object.freeze('+JSON.stringify(site)+')\n')
await writeFile(path.join(out,'_headers'),`/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), geolocation=(), microphone=(self)
  Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; script-src 'self' https://js.stripe.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.stripe.com; connect-src 'self' ${supabase} https://*.stripe.com; frame-src https://*.stripe.com https://*.stripe.network; frame-ancestors 'none'
/sw.js
  Cache-Control: no-cache
/site.js
  Cache-Control: no-cache
`)
console.log('Static frontend prepared in .coco/site')
