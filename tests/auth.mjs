import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright-core'
import {initial} from '../supabase/functions/coco/catalog.mjs'

// Exercise the deployed path entirely offline. Never follow a redirect to Google or Supabase.
const home='https://abdir3.github.io/street-duo/',supabase='https://project.invalid'
const site={supabase,api:supabase+'/functions/v1/coco',publishable:'sb_publishable_fixture'}
const session={access_token:'fixture-access',refresh_token:'fixture-refresh',expires_at:Date.now()/1000+3600,
 user:{user_metadata:{role:'owner'}}} // This claim must never authorize the dashboard.
const kitchen={...initial,trucks:initial.trucks.filter(v=>v.id==='taco'),menu:initial.menu.filter(v=>v.truck==='taco')}
const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type'}
const browser=await chromium.launch({channel:'chrome',headless:true})
async function check(outcome,direct=false){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 const page=await context.newPage()
 page.setDefaultTimeout(5000)
 const errors=[],exchanges=[],calls=[],changes=[]
 const invited=['owner','kitchen'].includes(outcome)
 const denied=outcome.startsWith('denied')
 page.on('pageerror',e=>errors.push(e.message))
 await context.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url()),auth=r.headers().authorization
  if(url.href.includes(session.access_token)||url.href.includes(session.refresh_token))errors.push('Session data in URL')
  if(url.href.startsWith(home)){
   const file=url.pathname.slice(new URL(home).pathname.length)||'index.html'
   if(auth)errors.push('Unexpected authorization on a static request')
   if(file==='site.js')return route.fulfill({contentType:'application/javascript',body:'window.COCO_SITE='+JSON.stringify(site)})
   if(/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[\w.-]+)$/.test(file))return route.fulfill({path:'street-duo/'+file})
  }
  if(url.origin===supabase){
   if(r.method()==='OPTIONS')return route.fulfill({headers,status:204})
   if(url.pathname==='/auth/v1/authorize')return route.fulfill({contentType:'text/html',body:'Offline OAuth provider'})
   if(url.pathname==='/auth/v1/logout')return route.fulfill({headers,status:204})
   if(url.pathname==='/auth/v1/token'){
    exchanges.push({grant:url.searchParams.get('grant_type'),key:r.headers().apikey,body:r.postDataJSON()})
    return route.fulfill({headers,json:session})
   }
   if(url.href===site.api){
    const {action,p}=r.postDataJSON()
    if(r.postData().includes(session.access_token)||r.postData().includes(session.refresh_token))errors.push('Session data in API body')
    calls.push({action,auth,station:p?.station})
    const role=invited&&auth==='Bearer '+session.access_token?outcome:null
    if(action==='catalog'){
     const scope=role==='kitchen'?{config:kitchen,truck:'taco'}:{config:initial}
     return route.fulfill({headers,json:{...scope,google:true,selling:[],online:false,rev:1,role}})
    }
    if(action==='board')return route.fulfill({headers,json:[]})
    if(role&&action==='membership')return route.fulfill({headers,json:{role,truck:role==='kitchen'?'taco':null}})
    if(role==='owner'&&action==='shift')return route.fulfill({headers,json:{totals:[],items:[],active:0,late:0}})
    if(role==='owner'&&action==='desk')return route.fulfill({headers,json:{records:[],sales:[],staff:[]}})
    if(role==='kitchen'&&action==='availability'){
     changes.push(p)
     return route.fulfill({headers,json:1+changes.length})
    }
    if(role&&action==='queue')return route.fulfill({headers,json:[]})
   }
  }
  errors.push('Unexpected request '+url.origin+url.pathname)
  return route.abort()
 })
 try{
  const entry=outcome==='owner'?'index.html':outcome==='kitchen'?'?source=staff':''
  await page.goto(home+entry+(direct?'#kitchen':'#manage'))
  await page.click('[data-do=google]')
  await page.waitForURL(supabase+'/auth/v1/authorize?*')
  const params=new URL(page.url()).searchParams
  assert.equal(params.get('provider'),'google')
  assert.equal(params.get('redirect_to'),home)
  assert.equal(params.get('code_challenge_method')?.toLowerCase(),'s256')
  const prefix=outcome==='denied-hash'?'#':'?'
  await page.goto(home+(denied?prefix+'error=access_denied&error_description=Cancelled':'?code=offline-code'))
  const onBoard=invited&&(direct||outcome==='kitchen')
  await page.waitForSelector(invited?(onBoard?'.lanes':'.workspace'):'[data-do=google]')
  assert.equal(page.url(),home+(onBoard?'#kitchen':'#manage'))
  assert.equal(exchanges.length,denied?0:1)
  if(!denied){
   const [{grant,key,body}]=exchanges
   assert.equal(grant,'pkce')
   assert.equal(key,site.publishable)
   assert.equal(body.auth_code,'offline-code')
   assert.match(body.code_verifier,/^[\w.~-]{43,128}$/)
   assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),params.get('code_challenge'))
   assert(calls.some(c=>c.action==='catalog'&&c.auth==='Bearer '+session.access_token))
  }
  if(outcome==='owner'){
   assert(calls.some(c=>c.action===(direct?'queue':'desk')))
   const before=calls.length
   await page.goto(home+'#display')
   await page.waitForSelector('.pickup')
   assert(calls.some(c=>c.action==='board'))
   assert(calls.every(c=>c.action!=='board'||!c.auth))
   await page.goto(home+'#market')
   await page.waitForSelector('.chooser')
   const publicCalls=calls.slice(before)
   assert(publicCalls.some(c=>c.action==='catalog'))
   assert(publicCalls.every(c=>!c.auth))
  }else if(outcome==='kitchen'){
   await page.reload()
   await page.waitForSelector('.lanes')
   assert.equal(await page.getAttribute('.lanes','data-mode'),'taco')
   assert(calls.some(c=>c.action==='queue'))
   assert(calls.every(c=>c.action!=='queue'||c.station==='taco'))
   assert(!calls.some(c=>c.action==='desk'))
   await page.click('[data-do=moreKitchen]')
   assert.equal(await page.locator('[data-do=mode],[data-do=quit],a[href="#manage"]').count(),0)
   await page.click('[data-do=adjust]')
   await page.fill('#adjust [name=eta]','24')
   await page.check('#adjust [name=pollo]')
   await page.click('#adjust button:not([type=button])')
   await page.waitForSelector('#adjust',{state:'detached'})
   await page.click('[data-do=pause]')
   await page.waitForSelector('[data-do=pause].stopped')
   assert.deepEqual(changes,[
    {rev:1,truck:'taco',eta:24,paused:false,sold:['pollo']},
    {rev:2,truck:'taco',eta:24,paused:true,sold:['pollo']}
   ])
   await page.click('[data-do=moreKitchen]')
   await page.click('[data-do=logout]')
   await page.waitForSelector('.lanes',{state:'detached'})
   await page.goto(home+'#manage')
   await page.waitForSelector('[data-do=google]')
   assert.equal(calls.at(-1).auth,undefined)
  }else{
   await page.reload()
   await page.waitForSelector('[data-do=google]')
   assert(calls.every(c=>c.action==='catalog'))
   assert.equal(calls.at(-1).auth,undefined)
   // A second callback must not reuse the completed or cancelled sign-in.
   await page.goto(home+'?code=unexpected')
   await page.waitForSelector('[data-do=google]')
   assert.equal(page.url(),home+'#manage')
   assert.equal(exchanges.length,denied?0:1)
  }
  assert.deepEqual(errors,[])
  console.log('PASS offline staff sign-in · '+outcome+(direct?' via kitchen':''))
 }finally{await context.close()}
}
try{
 for(const outcome of ['owner','uninvited','denied','denied-hash','kitchen'])await check(outcome)
 for(const outcome of ['owner','uninvited','kitchen'])await check(outcome,true)
}finally{await browser.close()}
