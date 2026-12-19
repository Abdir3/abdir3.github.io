import http from 'node:http'
import {once} from 'node:events'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {PGlite} from '@electric-sql/pglite'
import {handler} from '../supabase/functions/coco/http.mjs'
import {randomBytes} from 'node:crypto'
import {migrateLocal} from './migrate.mjs'
import {googleLocal} from './google-local.mjs'
import {siteTestDatabase} from '../supabase/functions/coco/site-test.mjs'
import {initial} from '../supabase/functions/coco/catalog.mjs'

const google=process.argv.includes('--google')
const cashPractice=process.argv.includes('--cash')
if(cashPractice&&google)throw Error('Cash practice runs locally without Google')
// The Google profile uses the exact local Site URL already configured in Auth.
const base=path.resolve('street-duo')
const requested=google?3000:cashPractice?47839:Number(process.env.PORT||47820)
// Only disposable test services can request a random loopback port. Keep
// it bound while migrations run so overlapping suites cannot claim it.
const dynamic=requested===0&&process.env.COCO_EPHEMERAL==='1'
const pending=(_req,res)=>res.writeHead(503).end()
const server=http.createServer()
if(dynamic){
  server.on('request',pending)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
}
const port=dynamic?server.address().port:requested
const host=(google?'localhost:':'127.0.0.1:')+port
const origin='http://'+host,dir=google?'.coco/google-local':cashPractice?'.coco/cash-local':process.env.COCO_DIR||'.coco'
const profile=google?await googleLocal(origin):null
await mkdir(dir,{recursive:true})
const db=new PGlite(cashPractice||process.env.COCO_EPHEMERAL==='1'?'memory://':path.resolve(dir,'postgres'))
await db.waitReady
await migrateLocal(db)
const wrap=c=>async(s,p=[])=>(await c.query(s,p)).rows
let identity
if(!google){
  // The offline operator shortcut is never generated or accepted in Google mode.
  const local=randomBytes(32).toString('hex')
  await writeFile(path.join(dir,'operator.url.txt'),origin+'/#operator-'+local,{mode:0o600})
  await writeFile(path.join(dir,'COCO Management.url'),'[InternetShortcut]\r\nURL='+origin+'/#operator-'+local+'\r\n',{mode:0o600})
  identity=async token=>token===local?'operator@localhost.invalid':null
}
const source={query:wrap(db),tx:f=>db.transaction(q=>f(wrap(q)))}
// The local D-number rehearsal has its own port and disposable database.
// It never reads merchant, SMS, Google or discovery credentials.
if(cashPractice)await source.query('insert into coco.store(config) values ($1::text::jsonb)',[JSON.stringify(initial)])
const {respond,work}=await handler({env:cashPractice?{SITE_ORIGIN:origin,OWNER_EMAIL:'operator@localhost.invalid'}:profile?.env??{SITE_ORIGIN:origin,OWNER_EMAIL:'operator@localhost.invalid',BROWSE_DRAFT_MENU:'true',
  COCO_MARKET_REPORT_KEY:process.env.COCO_LOCAL_REPORT_KEY,DEMO_ORDERS_ENABLED:process.env.COCO_DEMO_ORDERS==='true'?'true':'false'},
  readPlaces:async country=>JSON.parse(await readFile(path.join(base,'assets','places-'+country.toLowerCase()+'.json'),'utf8')),
  db:cashPractice?siteTestDatabase(source):source,identity,
  testProfile:cashPractice?{isolated:true,site:true,open:()=>true,finance:source.query,home:origin+'/'}:undefined})
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg','.mp4':'video/mp4'}
server.off('request',pending)
server.on('request',async(req,res)=>{
  try{
    if(req.headers.host!==host){res.writeHead(403).end();return}
    const u=new URL(req.url,origin)
    if(u.pathname==='/compare'&&req.method==='GET'){
      const html=await readFile('../COCO-artwork.html')
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}).end(html)
      return
    }
    if(u.pathname==='/api'||u.pathname==='/api/market-reports'||u.pathname==='/api/market-requests'){
      let size=0;const chunks=[]
      for await(const c of req){size+=c.length;if(size>6200000){res.writeHead(413).end();return}chunks.push(c)}
      const r=await respond(new Request(u,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(chunks):undefined}))
      res.writeHead(r.status,Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));return
    }
    const name=u.pathname==='/'?'index.html':u.pathname.slice(1)
    if(!/^(assets\/(real\/)?)?[\w-]+\.\w+$/.test(name))throw Error()
    const type=/^assets\/(?:places-(?:no|se)|nord-data)\.json$/.test(name)?'application/json; charset=utf-8':
      ['assets/places-notice.txt','assets/nord-sources.txt','assets/maplibre-license.txt'].includes(name)?'text/plain; charset=utf-8':types[path.extname(name)]
    if(!type)throw Error()
    let data=await readFile(path.join(base,name))
    const headers={'Content-Type':type,'Cache-Control':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
    if(name==='site.js'){
      headers['Cache-Control']='no-store'
      data=Buffer.from('window.COCO_SITE=Object.freeze('+JSON.stringify(profile?.site??{api:'/api',supabase:'',publishable:''})+')\n')
    }
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range)
    if(range){
      const start=+range[1],end=Math.min(data.length-1,range[2]?+range[2]:Infinity)
      if(start>end){res.writeHead(416).end();return}
      res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':end-start+1}).end(data.subarray(start,end+1))
    }else res.writeHead(200,{...headers,'Content-Length':data.length,'Accept-Ranges':'bytes'}).end(data)
  }catch{res.writeHead(404).end()}
})
const timer=setInterval(()=>work().catch(()=>console.error('Background worker needs attention')),5000)
const ready=()=>console.log('COCO · '+origin+' · local PostgreSQL')
if(dynamic)ready()
else server.listen(port,'127.0.0.1',ready)
async function close(){clearInterval(timer);server.close();await db.close();process.exit()}
process.on('SIGTERM',close);process.on('SIGINT',close)
