// Public, read-only release check. Never sends an order, a token or a login.
import assert from 'node:assert/strict'
import {Resolver,resolve4} from 'node:dns/promises'
import {isIP} from 'node:net'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {storefront,mediaOrigin} from '../server/cocofood.mjs'

const domain=new URL(storefront).hostname
const assigned=['tia.ns.cloudflare.com','zeus.ns.cloudflare.com']
const original=['ns.datacenter.no','ns2.datacenter.no']
const staged=process.argv.includes('--staged')
assert.ok(process.argv.slice(2).every(a=>a==='--staged'),'Only --staged is supported')

async function mail(server){
  const r=new Resolver({timeout:4000,tries:2})
  const recursive=isIP(server)
  r.setServers([recursive?server:(await resolve4(server))[0]])
  if(recursive){
    const active=(await r.resolveNs(domain)).sort()
    assert.deepEqual(active,assigned,server+' still lists '+active.join(', '))
  }
  const mx=(await r.resolveMx(domain)).map(v=>v.priority+' '+v.exchange).sort()
  assert.deepEqual(mx,['10 se-mx01.webhuset.no','20 se-mx02.webhuset.no'])
  for(const [name,prefix,expected] of [
    [domain,'v=spf1','v=spf1 include:spf.webhuset.no -all'],
    ['_dmarc.'+domain,'v=dmarc1','v=DMARC1; p=quarantine']
  ]){
    const txt=(await r.resolveTxt(name)).map(parts=>parts.join(''))
    assert.deepEqual(txt.filter(s=>s.toLowerCase().startsWith(prefix)),[expected])
  }
  for(const label of ['autoconfig','autodiscover']){
    assert.deepEqual(await r.resolveCname(label+'.'+domain),['mailconfig.webhuset.no'])
  }
  console.log('Webhuset mail matches on',server)
}

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const local=name=>readFile(new URL('../.coco/cocofood/'+name,import.meta.url))
const get=(url,headers)=>fetch(url,{redirect:'manual',headers,signal:AbortSignal.timeout(15000)})
async function checkWeb(){
  // HTTP never transmits the hash. Check the server does not set one itself.
  for(const host of ['http://'+domain,'http://www.'+domain,'https://www.'+domain]){
    const path='/personvern.html?from=qr&lang=nb'
    const r=await get(host+path)
    assert.ok([301,302,307,308].includes(r.status),'Missing redirect from '+host)
    assert.equal(r.headers.get('location'),new URL(path,storefront).href)
    await r.body?.cancel()
  }
  for(const name of ['index.html','site.js','sw.js','app.js','store.js']){
    const path=name==='index.html'?'':name
    const r=await get(storefront+path)
    assert.equal(r.status,200,name)
    if(!path){
      assert.equal(r.headers.get('x-frame-options'),'DENY')
      assert.match(r.headers.get('x-robots-tag')||'',/noindex/i)
      assert.ok(r.headers.get('content-security-policy')?.includes("media-src 'self' "+mediaOrigin))
    }
    assert.equal(digest(Buffer.from(await r.arrayBuffer())),digest(await local('site/'+name)),'Different build served for '+name)
  }
  const text=String(await local('site/site.js'))
  const settings=JSON.parse(text.match(/^window\.COCO_SITE=Object\.freeze\((.*)\)\s*$/)[1])
  assert.equal(settings.publicUrl,storefront)
  assert.equal(settings.testOnly,true)
  for(const cut of ['tall','wide']){
    const film=new URL(settings.films[cut])
    assert.equal(film.origin,mediaOrigin)
    assert.match(film.pathname,new RegExp('^/rhythm-'+cut+'-[0-9a-f]{16}\\.mp4$'))
    const bytes=await local('media'+film.pathname)
    assert.equal(film.pathname,'/rhythm-'+cut+'-'+digest(bytes).slice(0,16)+'.mp4')
    for(const start of [0,bytes.length-32]){
      const r=await get(film,{Range:'bytes='+start+'-'+(start+31)})
      assert.equal(r.status,206,cut+' seeking')
      assert.match(r.headers.get('content-type')||'',/^video\/mp4\b/i)
      assert.equal(r.headers.get('content-range'),'bytes '+start+'-'+(start+31)+'/'+bytes.length)
      assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes.subarray(start,start+32))
    }
  }
  console.log('HTTPS redirects, deployed build, headers and both film ranges verified')
}

try {
  await Promise.all(assigned.concat(staged?original:['1.1.1.1','8.8.8.8']).map(mail))
  if(staged)console.log('Staged mail check only. Public delegation, website and film checks still required.')
  else await checkWeb()
} catch(error){
  console.error(error.message,error.cause?.code||error.code||'')
  process.exitCode=1
}
