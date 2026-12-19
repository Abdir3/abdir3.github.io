// Static storefront build. Public addresses only. Never publish a parent
// directory, which can contain database files and local operator sessions.
import {shopAddress} from '../supabase/functions/coco/site.mjs'
import {storefront,mediaOrigin,project,films,stampStorefront} from './cocofood.mjs'
import {cp,mkdir,writeFile,readdir,lstat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const cocofood=process.argv.includes('--cocofood')
const target=cocofood?'.coco/cocofood/site':process.argv.includes('--verify')?'.coco/verify-site':'.coco/site'
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.join(root,target)
const {PUBLIC_SUPABASE_URL:supabase,PUBLIC_SITE_URL:address,PUBLIC_SMS_SUPPORT:smsSupport=''}=cocofood
  ?{PUBLIC_SUPABASE_URL:project,PUBLIC_SITE_URL:storefront}:process.env
if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabase||''))throw Error('Supply the HTTPS Supabase project URL')
let publicUrl
try{publicUrl=shopAddress({PUBLIC_SITE_URL:address,SITE_ORIGIN:new URL(address).origin})}catch{}
if(!publicUrl)throw Error('PUBLIC_SITE_URL must be the approved HTTPS storefront. Pages demo URLs and development addresses are excluded.')
const rootPath=new URL(publicUrl).pathname
if(smsSupport&&(!/^[\p{L}\p{N} +.@()\-]{2,90}$/u.test(smsSupport)||/(?:sk|rk|whsec|xai|sb.secret)[-_]/i.test(smsSupport)))throw Error('Expected a public support phone number or email')
const assets=['anton.txt','dmsans.txt','vazirmatn.txt','yellowtail.txt','f2.woff2','f4.woff2','f5.woff2','brush.woff2','crew-latin.woff2','crew-fa.woff2','coco.svg','asado-nb.webp','food.webp','vans.webp','qr.js','leaflet.js','leaflet.css','leaflet-license.txt','places-no.json','places-se.json','places-notice.txt','nord-terrain.webp','nord-arctic.webp','nord-data.json','nord-elevation.png','nord-sources.txt','maplibre.js','maplibre-worker.js','maplibre.css','maplibre-license.txt','collection.webp','crepe.webp','taco.webp','coco-loop.webp']
const files=['personvern.html','index.html','app.js','store.js','kitchen.js','ticket-editor.js','ticket-editor.css','management.js','qr-print.js','operations.js','shift.js','shift.css','voice.js','markets.js','places.js','markets.css','nordic.js','nordic.css','cartography.js','style.css','cinema.css','dish.css','sw.js','garage.js',...assets.map(f=>'assets/'+f)]
files.push('assets/vipps-orange.svg','assets/kroner.svg','assets/bank-card.svg')
for(const cut of ['wide','tall']){
  files.push('assets/rhythm-'+cut+'.webp')
  if(!cocofood)files.push('assets/rhythm-'+cut+'.mp4')
}
if(cocofood){
  const parent=path.dirname(out)
  await mkdir(parent,{recursive:true})
  if((await lstat(parent)).isSymbolicLink())throw Error('Deployment directory cannot be a link')
}
await mkdir(out,{recursive:true})
if((await lstat(out)).isSymbolicLink())throw Error('Build output cannot be a link')
// Refuse stale output instead of copying, overwriting or deleting unknown files.
const allowed=new Set([...files,'site.js','_headers'])
async function checkContents(dir=''){
 for(const e of await readdir(path.join(out,dir),{withFileTypes:true})){
  const key=dir+e.name
  if(e.isDirectory()&&key==='assets')await checkContents(key+'/')
  else if(!e.isFile()||!allowed.has(key))throw Error('Use an empty '+target+' output directory. Unexpected contents found.')
 }
}
await checkContents()
for(const f of files)await cp(path.join(root,'street-duo',f),path.join(out,f))
const site={publicUrl,supabase,api:supabase+'/functions/v1/coco',smsSupport}
if(cocofood)Object.assign(site,{testOnly:true,films:await films(root,out)})
await writeFile(path.join(out,'site.js'),'window.COCO_SITE=Object.freeze('+JSON.stringify(site)+')\n')
await writeFile(path.join(out,'_headers'),`/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), geolocation=(), microphone=(self)
  Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; script-src 'self' https://js.stripe.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.stripe.com; connect-src 'self' https://tile.openstreetmap.org ${supabase} https://*.stripe.com; frame-src https://*.stripe.com https://*.stripe.network; frame-ancestors 'none'${cocofood?"; media-src 'self' "+mediaOrigin+"\n  X-Robots-Tag: noindex, nofollow":''}
${rootPath}sw.js
  Cache-Control: no-cache
${rootPath}site.js
  Cache-Control: no-cache
`)
if(cocofood)await stampStorefront(out,allowed)
console.log('Static frontend prepared in '+target)
