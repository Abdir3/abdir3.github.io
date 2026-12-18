// One person can keep both Order Mode and management open through a shift.
// Only the local test provider receives any credentials in this exercise.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {initial} from '../supabase/functions/coco/catalog.mjs'

const home='https://abdir3.github.io/street-duo/',supabase='https://session-test.invalid'
const site={supabase,api:supabase+'/functions/v1/coco',publishable:'sb_publishable_session_fixture'}
const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type'}
const stale={access_token:'first',refresh_token:'first-r',expires_at:Date.now()/1000-120,flowId:'shift-A'}
const fresh={access_token:'second',refresh_token:'second-r',expires_at:Date.now()/1000+3600}
const another={access_token:'fixture-user-b',refresh_token:'another-r',expires_at:fresh.expires_at,flowId:'shift-B'}
const set=(p,s)=>p.evaluate(v=>localStorage.setItem('coco.session',JSON.stringify(v)),s)
const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('coco.session')))
const delay=ms=>new Promise(r=>setTimeout(r,ms))
for(const engine of [chromium,webkit]){
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome'}:{})})
 const context=await b.newContext({viewport:{width:360,height:740},serviceWorkers:'block'})
 context.setDefaultTimeout(8000)
 // A waiting tab can acquire the Web Lock before its renderer has received
 // the other tab's storage update. Reproduce that delay for the first
 // renewal only, leaving the writing tab's own reads synchronous.
 await context.addInitScript(()=>{
   const read=Storage.prototype.getItem,write=Storage.prototype.setItem
   let old,until,local=false
   Storage.prototype.setItem=function(k,v){
     if(k==='coco.session')local=true
     return write.call(this,k,v)
   }
   Storage.prototype.getItem=function(k){
     const value=read.call(this,k)
     if(k!=='coco.session'||local)return value
     if(value?.includes('first-r'))old=value
     if(old&&value?.includes('second-r')){
       until??=performance.now()+160
       if(performance.now()<until)return old
     }
     return value
   }
 })
 const errors=[],calls=[]
 let count=0,refresh='rotate',late
 context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
 await context.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url()),auth=r.headers().authorization
   if(url.href===home+'state')return route.fulfill({body:'session store',contentType:'text/html'})
   if(url.href.startsWith(home)){
     if(auth)errors.push('staff token on static asset')
     const file=url.pathname.slice(new URL(home).pathname.length)||'index.html'
     if(file==='site.js')return route.fulfill({contentType:'application/javascript',body:'window.COCO_SITE='+JSON.stringify(site)})
     if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return route.fulfill({path:'street-duo/'+file})
   }
   if(url.origin===supabase){
     if(r.method()==='OPTIONS')return route.fulfill({headers,status:204})
     if(url.pathname==='/auth/v1/token'){
       const n=++count
       if(r.postDataJSON().refresh_token!=='first-r')errors.push('unexpected refresh secret')
       if(refresh==='wait')await new Promise(res=>late=res)
       else await delay(220)
       if(refresh==='outage')return route.fulfill({headers,status:503,json:{msg:'temporarily offline'}})
       if(refresh==='invalid'||n>1&&refresh==='rotate')return route.fulfill({headers,status:400,json:{msg:'already used'}})
       return route.fulfill({headers,json:fresh})
     }
     if(url.href===site.api){
       const {action}=r.postDataJSON()
       calls.push([action,auth])
       const owner=auth==='Bearer second'||auth==='Bearer later'
       if(action==='catalog')return route.fulfill({headers,json:{config:initial,google:true,online:false,selling:[],rev:1,role:owner?'owner':null}})
       if(owner&&action==='membership')return route.fulfill({headers,json:{role:'owner',truck:null}})
       if(owner&&action==='desk')return route.fulfill({headers,json:{records:[],sales:[],staff:[]}})
       if(owner&&action==='shift')return route.fulfill({headers,json:{totals:[],items:[],active:0,late:0}})
       if(owner&&action==='queue')return route.fulfill({headers,json:[]})
       if(owner&&action==='history'){
         await new Promise(res=>late=res)
         if(auth==='Bearer second')return route.fulfill({headers,status:401,json:{message:'session'}})
       }
       return route.fulfill({headers,status:403,json:{message:'denied'}})
     }
   }
   errors.push(url.origin+url.pathname)
   return route.abort()
 })
 async function held(){
    for(let i=0;i<150&&!late;i++)await delay(35)
    assert.ok(late,'request held')
    const release=late
    late=null
    return release
 }
 try{
   const [store,desk,kitchen]=await Promise.all([context.newPage(),context.newPage(),context.newPage()])
   await store.goto(home+'state')
   await set(store,stale)
   refresh='wait'
   await Promise.all([desk.goto(home+'#manage'),kitchen.goto(home+'#kitchen')])
   const finish=await held()
   await Promise.all([desk,kitchen].map(p=>p.waitForFunction(()=>Boolean(refreshing))))
   refresh='rotate'
   finish()
   await Promise.all([desk.waitForSelector('.workspace'),kitchen.waitForSelector('.lanes')])
   assert.equal(count,1,'only one refresh request across the two tabs')
   assert.equal((await read(store)).flowId,stale.flowId)
   assert.equal((await read(store)).access_token,fresh.access_token)
   // Changes to session lifetime also need to propagate if the provider
   // reissues a session without replacing its access or refresh fields.
   const extended={...fresh,expires_at:fresh.expires_at+600,flowId:stale.flowId}
   await set(store,extended)
   assert.equal(await desk.evaluate(()=>{syncStaffSession();return session.expires_at}),extended.expires_at)
   assert.equal(await kitchen.evaluate(()=>{syncStaffSession();return session.expires_at}),extended.expires_at)
   // A late response for the previous token must not sign out a refreshed tab.
   const result=desk.evaluate(()=>rpc('history').then(()=>null,e=>e.message))
   const release=await held()
   await set(store,{...fresh,access_token:'later',refresh_token:'later-r',flowId:stale.flowId})
   release()
   await result
   assert.equal((await read(store)).access_token,'later')
   assert.equal(calls.filter(([a])=>a==='history').length,1)
   assert.ok(await desk.locator('.workspace').isVisible())
   await set(store,null)
   await Promise.all([desk.waitForSelector('[data-do=google]'),kitchen.waitForSelector('[data-do=google]')])
   await kitchen.close()
   // If another user signs in while a renewal is in progress, discard the
   // late result without running any command as the new account.
   await desk.goto(home+'state')
   await set(store,stale)
   refresh='wait'
   await desk.goto(home+'#manage')
   const done=await held()
   await set(store,another)
   done()
   await desk.waitForSelector('[data-do=google]')
   assert.equal(await desk.locator('.workspace,.lanes').count(),0)
   assert.ok(!calls.some(([a,b])=>a!=='catalog'&&b==='Bearer fixture-user-b'))
   await desk.goto(home+'state')
   await set(store,stale)
   refresh='wait'
   await desk.goto(home+'#manage')
   const logOut=await held()
   await set(store,null)
   logOut()
   await desk.waitForSelector('[data-do=google]')
   assert.equal(await read(store),null,'logout wins over pending renewal')
   await desk.goto(home+'state')
   await set(store,stale)
   refresh='outage'
   await desk.goto(home+'#manage')
   await desk.waitForSelector('[data-do=retry]')
   assert.equal((await read(store)).refresh_token,stale.refresh_token)
   refresh='invalid'
   await desk.click('[data-do=retry]')
   await desk.waitForSelector('[data-do=google]')
   assert.equal(await read(store),null,'expired session cleared')
   assert.deepEqual(errors,[])
   console.log('PASS',engine.name(),'two-tab staff refresh, late 401, logout and account changes, outage and revocation')
 }finally{await b.close()}
}
