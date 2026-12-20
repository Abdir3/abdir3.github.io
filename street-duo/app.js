'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], app=$('#app'),sheet=$('#sheet');
const site=window.COCO_SITE,endpoint=site.supabase
let apikey=site.publishable
const loopback=site.api==='/api'&&location.protocol==='http:'
const storageFor=k=>k==='session'&&loopback&&endpoint?sessionStorage:localStorage
const storageKey=k=>(site.sandbox&&k!=='session'?'coco.test.':'coco.')+k
const get=(k,f)=>{try{return JSON.parse(storageFor(k).getItem(storageKey(k)))??f}catch{return f}},put=(k,v)=>{try{storageFor(k).setItem(storageKey(k),JSON.stringify(v));return true}catch{return false}},uid=()=>crypto.randomUUID();
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
function savedBasket(){
 const items=get('cart',[])
 // A malformed or legacy basket must never crash a QR visit or silently drop
 // one of the lines from an order. Let the guest rebuild it before checkout.
 const indexes=a=>Array.isArray(a)&&a.every(n=>Number.isSafeInteger(n)&&n>=0)&&new Set(a).size===a.length
 return Array.isArray(items)&&items.every(i=>i&&typeof i.id==='string'&&typeof i.truck==='string'&&
   i.truck===items[0].truck&&Number.isSafeInteger(i.qty)&&i.qty>0&&i.qty<=999&&
   Number.isSafeInteger(i.unit)&&i.unit>0&&indexes(i.omit)&&indexes(i.extras)&&
   typeof (i.note??'')==='string'&&typeof i.version==='string')?items:[]
}
let lang=get('lang','nb'), device=get('device',uid()), cart=savedBasket(),receipt=get('receipt',null),session=get('session',null);
put('device',device);
const t=(n,e,f)=>({nb:n,en:e,fa:f})[lang]??n;
const locale=()=>t('nb-NO','en-GB','fa-IR'), money=(n,c=config.currency)=>Number(n).toLocaleString(locale(),{maximumFractionDigits:2})+' '+(c==='NOK'&&lang==='nb'?'kr':c);
const dayInOslo=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'})
const today=()=>dayInOslo.format(new Date())
const dateStr=x=>new Date(x).toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric',calendar:'gregory',timeZone:'Europe/Oslo'});
let service={selling:[]}, viewKey=0, pending=get('pending',null)
const isLocal=loopback&&!endpoint
// Only cache a public menu. A saved copy cannot authorize an order.
const cachePublic=d=>{
 if(d.role||!d.config)return
 const c=structuredClone(d.config)
 for(const v of c.trucks||[])delete v.image
 for(const item of c.menu)if(item.image){delete item.image;item.noPhoto=true}
 put('menuCache',{at:Date.now(),config:c,open:d.open,selling:d.selling,demo:d.demo,demoOrders:d.demoOrders,siteTest:!!d.siteTest})
}
function cachedNotice(){
 const note=app.querySelector('.offline-menu'),target=$('.dishcopy')||$('.orderwrap')
 if(!service.cached||!target){note?.remove();return}
 if(note)return
 const bar=document.createElement('p')
 bar.className='offline-menu'
 bar.setAttribute('role','status')
 bar.textContent=t('Lagret meny · vi sjekker pris og tilgjengelighet når nettet er tilbake.',
   'Saved menu · we’ll check prices and availability when you reconnect.',
   'منوی ذخیره‌شده · پس از اتصال دوباره، قیمت‌ها و موجودی را بررسی می‌کنیم.')
 target.prepend(bar)
}
function restorePublicMenu(){
 if(rev)return true
 const s=get('menuCache')
 if(!s?.config||!Array.isArray(s.config.menu)||!(s.at>Date.now()-24*3600e3))return false
 config=s.config
 service={selling:s.selling||[],open:s.open,demo:!!s.demo,demoOrders:!!(s.demo&&s.demoOrders),siteTest:!!s.siteTest}
 return true
}
function savedReview(){
 if(active!=='checkout'||!cart.length||get('pending',null))return
 restorePublicMenu()
 service.cached=true
 online=false
 return checkoutView()
}
function viewSavedMenu(){
 if(active!=='shop'||role||!isMenuPage())return false
 if(service.cached)return true
 if(!restorePublicMenu())return false
 service.cached=true
 online=false
 if($('#buildmeal')){refreshDish();cachedNotice()}
 else shop()
 if(sheet.open&&sheet.classList.contains('basketpanel'))cartView()
 return true
}
function isMenuPage(){
 return /^(market$|menu-|dish-)/.test(document.body.dataset.view)
}
function refreshPublic(){
 // Keep any notes, options, navigation or payment recovery UI in place.
 if($('#buildmeal')){refreshDish();cachedNotice()}
 else if(document.body.dataset.view!=='home'){shutScene();shop()}
 if(sheet.open&&sheet.classList.contains('basketpanel'))cartView()
}
if('serviceWorker' in navigator&&!loopback)navigator.serviceWorker.register('./sw.js').catch(()=>{})
const menu0=[['pollo','taco',129],['birria','taco',149],['verde','taco',119],['berry','crepe',99],['choco','crepe',109],['lemon','crepe',79]].map(([id,truck,price])=>({id,truck,price}));
const details={
 pollo:[['Pollo Asado','Pollo Asado','تاکو مرغ گریل'],['Grillet kylling, mango, koriander og lime.','Grilled chicken, mango, coriander and lime.','مرغ گریل، انبه، گشنیز و لیمو.'],['Spør oss','Ask us','از ما بپرسید']],
 birria:[['Birria','Birria','بیریا'],['Langtidskokt oksekjøtt, smeltet ost og kraft til å dyppe i.','Slow-cooked beef, melted cheese and a rich dipping broth.','گوشت آرام‌پز، پنیر آب‌شده و عصارهٔ گوشت.'],['Melk','Milk','شیر']],
 verde:[['Verde','Verde','ورده'],['Svarte bønner, grillet mais, avokado og tomatsalsa.','Black beans, charred corn, avocado and tomato salsa.','لوبیا سیاه، ذرت، آووکادو و سس گوجه.'],['Spør oss','Ask us','از ما بپرسید']],
 berry:[['Berry Bliss','Berry Bliss','کرپ توت‌فرنگی'],['Friske jordbær, bringebær, krem og et dryss melis.','Strawberries, raspberries, cream and powdered sugar.','توت‌فرنگی، تمشک، خامه و پودر قند.'],['Hvete, melk, egg','Wheat, milk, eggs','گندم، شیر، تخم مرغ']],
 choco:[['Choco Banana','Choco Banana','شکلات و موز'],['Sjokolade, hasselnøtter og skivet banan.','Chocolate, hazelnuts and sliced banana.','شکلات، فندق و موز.'],['Hvete, melk, egg, hasselnøtter','Wheat, milk, eggs, hazelnuts','گندم، شیر، تخم مرغ، فندق']],
 lemon:[['Citron','Citron','لیمو'],['Klassisk fransk crêpe med smør, sukker og fersk sitron.','A French classic with butter, sugar and fresh lemon.','کرپ فرانسوی با کره، شکر و لیموی تازه.'],['Hvete, melk, egg','Wheat, milk, eggs','گندم، شیر، تخم مرغ']]
};
let config={menu:menu0,stops:[],eta:15,currency:'NOK',pause:[],live:true},rev=0,role=null,online=false,truck='taco',tab='taco',desk={records:[],sales:[]},queue=[],active='',polling=false,refreshing,notifier,qty=1,mode='both',preview=false;
const nameOf=p=>p.title||t(...(details[p.id]?.[0]||['–'])), descOf=p=>p.description||t(...(details[p.id]?.[1]||[''])), allergens=p=>p.allergens||t(...(details[p.id]?.[2]||['Spør oss','Ask us','از ما بپرسید'])),itemBy=id=>config.menu.find(p=>p.id===id);
const defaultFleet=[{id:'taco',name:'COCO Taco',paint:'gold'},{id:'gyros',name:'Holy Gyros',paint:'aqua'},{id:'crepe',name:'Holy Crêpe',paint:'pink'},{id:'thai',name:'Thai Food',paint:'coral'}];
const paintColors={aqua:'#10cbca',pink:'#ff5496',gold:'#ffb321',lime:'#8cd553',lilac:'#ae8afa',coral:'#ff725a'};
const allTrucks=()=>Array.isArray(config.trucks)?config.trucks:defaultFleet;
const fleet=(publicOnly=false)=>allTrucks().filter(v=>!v.archived&&(!publicOnly||!v.draft));
const truckBy=id=>allTrucks().find(v=>v.id===id);
const listed=id=>fleet(true).some(v=>v.id===id);
function truckName(id){
 if(id==='both')return t('Alle vogner','All trucks','همهٔ ماشین‌ها');
 const v=truckBy(id);
 if(v?.name)return v.name;
 const n=v?.number;
 return t('Vogn','Truck','ماشین')+(n?' '+n.toLocaleString(locale()):'')
}
function menuName(id){
 const name=truckName(id);
 if(id==='taco'&&name==='Taco Truck')return t('Tacos','Tacos','تاکو');
 if(id==='crepe'&&name==='Crêpe Truck')return t('Crêpes','Crêpes','کرپ');
 return name
}
const truckOptions=(publicOnly=false,existing)=>[['both',truckName('both')],...fleet(publicOnly).map(v=>[v.id,truckName(v.id)]),...(existing&&truckBy(existing)?.archived?[[existing,truckName(existing)]]:[])];
const truckPaint=id=>Object.hasOwn(paintColors,truckBy(id)?.paint)?truckBy(id).paint:'aqua';
const truckPoster=id=>['crepe','taco'].includes(id)?'assets/'+id+'.webp':'assets/coco-loop.webp';
const chooseLanguage=hash=>{
 const staff=['manage','kitchen'].includes(hash);
 const fallback=staff?'fa':'nb',value=get(staff?'staffLang':'lang',fallback);
 lang=['fa','nb','en'].includes(value)?value:fallback;setLang()
};
const icons={bag:'M4 7h16l1 14H3L4 7ZM8 9V6a4 4 0 1 1 8 0v3',globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c6 5 6 15 0 20-6-5-6-15 0-20Z',down:'m6 9 6 6 6-6',prev:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',menu:'M3 6h18M3 12h18M3 18h18',fork:'M3 3v5a4 4 0 0 0 8 0V3M7 3v18M20 21V3c-4 1-5 6-5 11h5',calendar:'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 15h1m5 0h1',pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',close:'m5 5 14 14M19 5 5 19',plus:'M4 12h16M12 4v16',minus:'M4 12h16',check:'m4 12 5 5L20 6',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',mic:'M9 5a3 3 0 1 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',sound:'M11 4 5 9H2v6h3l6 5ZM15 8q4 4 0 8m3-11q7 7 0 14',mute:'M11 4 5 9H2v6h3l6 5Zm4 5 6 6m0-6-6 6',expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',undo:'M4 11h10a6 6 0 0 1 0 12M9 5l-6 6 6 6',settings:'M3 6h4m4 0h10M3 12h9m4 0h5M3 18h4m4 0h10M7 4v4h4V4zm5 6v4h4v-4zm-5 6v4h4v-4z',screen:'M2 4h20v13H2zM8 21h8m-4-4v4',pause:'M8 5v14m8-14v14',start:'m6 4 13 8-13 8Z',edit:'M4 16 17 3l4 4-13 13H4zM14 6l4 4',trash:'M4 6h16M9 3h6M6 6l1 15h10l1-15M10 10v7m4-7v7',user:'M4 21v-2a8 6 0 0 1 16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z'};
const ic=(id,size=21)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[id]}"/></svg>`;
const button=(cmd,label,cls='btn',attrs='')=>`<button type="button" class="${esc(cls)}" data-do="${esc(cmd)}" ${attrs}>${label}</button>`;
const iconBtn=(cmd,id,label,cls='circle')=>button(cmd,ic(id),cls,`aria-label="${esc(label)}" title="${esc(label)}"`);
const logo=()=>`<a href="#home" class="logo" aria-label="Coco" dir="ltr"><i></i>CO<span>CO</span></a>`;
const langSelect=()=>`<label class="language">${ic('globe',20)}<span>${t('NO','EN','FA')}</span>${ic('down',16)}<select aria-label="Language" data-lang>${['nb','en','fa'].map((l,i)=>`<option value="${l}" ${lang===l?'selected':''}>${['Norsk','English','فارسی'][i]}</option>`).join('')}</select></label>`;
const say=(m,delay=3700)=>{let el=$('#toast');el.textContent=m;el.className='show';clearTimeout(notifier);notifier=setTimeout(()=>el.className='',delay)};
function modal(content,cls=''){sheet.className=cls; sheet.innerHTML=iconBtn('close','close',t('Lukk','Close','بستن'),'circle x')+content;if(!sheet.open)sheet.showModal();sheet.scrollTop=0}
const close=()=>{sheet.close();sheet.innerHTML=''};
// Check for unsaved form edits on a user dismissal only. Successful saves,
// sign-out and a loss of staff access must always be able to close directly.
const canDismissSheet=()=>sheet.querySelector('form')?.canDismiss?.()!==false
sheet.addEventListener('cancel',e=>{if(!canDismissSheet())e.preventDefault()})
const errorMsg=()=>t('Kunne ikke lagre. Kontroller forbindelsen og prøv igjen.','Could not save. Check your connection and try again.','ذخیره انجام نشد. اتصال را بررسی و دوباره تلاش کنید.');
async function rpc(action,p={},signal){
 const staff=site.sandbox?!['client','track','noSMS'].includes(action):action==='catalog'?['manage','kitchen'].includes(active):['marketFeed','marketLead','marketReport','olderReports','requestResearch','cancelResearch','importPreview','importMarkets','marketSave','marketSearch','profileSave','letterDraft','letterReview','letterSend','letters','membership','desk','ledgerPage','shift','history','undoConfig','config','availability','save','queue','move','ticketChange','removedTickets','clearStation','restoreStation','dismissCash','staff','counter','confirmCash','refund','registerGooglePayTest'].includes(action)
 if(staff&&!isLocal){
   const generation=staffGeneration
   if(!syncStaffSession())throw Error('session')
   if(renewalDue()){
     refreshing??=renewStaffSession(generation).finally(()=>refreshing=null)
     await refreshing
     if(generation!==staffGeneration&&session)throw Error('session')
   }
 }
 const current=session,started=staffGeneration
 const res=await fetch(site.sandbox&&action==='client'?site.authApi:site.api,{method:'POST',headers:{'Content-Type':'application/json',...(staff&&session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({action,p}),signal:signal??AbortSignal.timeout(['marketSearch','letterDraft'].includes(action)?52000:action==='letterSend'?22000:15000)})
 // A gateway can return plain text instead of JSON even for a menu read.
 if(action==='catalog'&&!staff&&[502,503,504].includes(res.status))throw Object.assign(Error('network'),{status:res.status})
 const body=await res.json()
 if(staff&&(!syncStaffSession()||started!==staffGeneration))throw Error('session')
 // An older request cannot sign out a freshly renewed session. Never
 // replay an operator action on a late response.
 if(staff&&!res.ok&&current!==session)throw Error('session')
 if(!res.ok){
   if(!site.sandbox&&staff&&(res.status===401||res.status===403)){
    const hadSession=!!session;setSession(null)
    if(hadSession&&action==='catalog')return rpc('catalog',{})
    if(['manage','kitchen'].includes(active)){close();exitFocus();if(active==='kitchen')go('manage');else login()}
   }
   throw Error(body.message||'network')
 }
 return body
}
async function auth(path,data){
 if(!apikey)apikey=(await rpc('client')).publishable
 if(!apikey)throw Error('auth')
 let r=await fetch(endpoint+'/auth/v1/'+path,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});let body=await r.json();if(!r.ok)throw Object.assign(new Error(body.msg||'auth'),{status:r.status});return body
}
function clearStaffView(){
 if(typeof clearMarketTools==='function')clearMarketTools()
 role=null;desk={records:[],sales:[]};queue=[];recentPickup=[];cashWaiting=[];walk=null;lastMove=null;voiceDraft=null;voicePending=[]
 section='overview';menuTruck='both';rev=0;lastFetch=0;service={selling:[]}
 config={menu:menu0,stops:[],eta:15,currency:'NOK',pause:[],live:true}
}
// Management and Order Mode often share a browser. Each sign-in has an
// opaque generation, used only for coordination. Access decisions still
// come from the server, never from the contents of local storage.
let privateSession=false,staffGeneration=0
function setSession(s,renewing=false){
 const flowId=renewing&&session?.flowId||uid()
 if(!renewing)staffGeneration++
 session=s?{access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at,flowId}:null
 privateSession=!put('session',session)
 if(!session)clearStaffView()
}
const sessionFields=['access_token','refresh_token','expires_at','flowId']
function syncStaffSession(){
 if(privateSession)return true
 const shared=get('session',null)
 if(!shared&&!session)return true
 if(shared?.access_token&&sessionFields.every(field=>session?.[field]===shared[field]))return true
 const renewal=!!session?.flowId&&session.flowId===shared?.flowId&&!!shared.access_token
 session=shared?.access_token?shared:null
 if(renewal)return true
 // Different sign-in or explicit logout. Drop private content immediately,
 // then resolve membership again before any staff action is allowed.
 staffGeneration++
 const staff=['kitchen','manage'].includes(active)
 if(role||staff)clearStaffView()
 if(staff){
   close();exitFocus();app.replaceChildren()
   go('manage')
 }
 return false
}
window.addEventListener('storage',e=>{
 if((e.key===storageKey('session')||e.key===null)&&e.storageArea===storageFor('session'))syncStaffSession()
})
const renewalDue=()=>session&&session.expires_at*1000<Date.now()+45000
async function renewStaffSession(generation){
 const needed=()=>syncStaffSession()&&generation===staffGeneration&&renewalDue()
 const run=async()=>{
   if(!needed())return
   if(navigator.onLine===false)throw Error('network')
   const previous=session
   try{
     const next=await auth('token?grant_type=refresh_token',{refresh_token:previous.refresh_token})
     if(!next?.access_token||!next.refresh_token||!Number.isFinite(next.expires_at))throw Error('auth')
     if(syncStaffSession()&&session===previous)setSession(next,true)
   }catch(e){
     if(!syncStaffSession()||session!==previous)return
     if(e.status!==400&&e.status!==401)throw e
     setSession(null)
   }
 }
 // Web Locks and localStorage can reach another renderer in different
 // orders. Only the first tab may spend this refresh token. A waiting
 // tab joins that attempt, even when it still reads the old session.
 if(!navigator.locks?.request||loopback||privateSession)return run()
 const key='coco.staff.renew'
 const owner=await navigator.locks.request(key,{ifAvailable:true},async lock=>{
   if(!lock)return false
   await run()
   return true
 })
 if(owner)return
 await navigator.locks.request(key,()=>{})
 for(const ms of [16,32,64,128,256,512]){
   if(!needed())return
   await new Promise(resolve=>setTimeout(resolve,ms))
 }
 // A failed renewal leaves the previous session intact. Let the next
 // poll retry. Never replay an operator action or a stale credential.
 if(needed())throw Error('network')
}
let catalogUpdatedAt=0
// A guest can press Order before the first film frame has loaded. Share
// that one in-flight public read across the route change. Never pool staff,
// payment or receipt traffic and never reuse a completed response.
let publicRead=null
function readMenu(params){
 if(active!=='shop'||params.staff||params.role||site.sandbox)return rpc('catalog',params)
 const key=JSON.stringify(params),now=performance.now()
 if(publicRead?.key===key&&now-publicRead.at<1500)return publicRead.request
 const entry={key,at:now}
 // Share the recovery with a fast tap from the film into a QR menu.
 // Only retry a fast transport failure on the first public read. This
 // never replays a quote, order, payment, staff action or rate limit.
 const cold=()=>publicRead===entry&&active==='shop'&&!rev&&!role&&navigator.onLine&&performance.now()-now<1500
 entry.request=rpc('catalog',params).catch(async error=>{
   if(!cold()||!(error instanceof TypeError||[502,503,504].includes(error.status)))throw error
   await new Promise(resolve=>setTimeout(resolve,200+Math.random()*120))
   if(!cold())throw error
   return rpc('catalog',params,AbortSignal.timeout(4000))
 }).finally(()=>{if(publicRead===entry)publicRead=null})
 publicRead=entry
 return entry.request
}
async function catalog(){
 const staff=['manage','kitchen'].includes(active),run=viewKey
 const requestedRev=rev
 const d=await readMenu({rev,role,truck:service.truck,staff})
 if(site.testOnly&&!d.siteTest)throw Error('mode')
 if(site.sandbox&&(!d.sandbox||d.online&&!/^pk_test_/.test(d.pk||'')))throw Error('mode')
 if(d.siteTest&&(site.sandbox||d.pk||d.demo||d.demoOrders))throw Error('mode')
 if(run!==viewKey)return false
 // A preview copy must never open checkout for a different deployment.
 if(!loopback&&site.publicUrl&&d.online&&(d.salesSite!==site.publicUrl||siteBase()!==site.publicUrl)){
   d.selling=[];d.online=false;d.pk=null;d.cash=false;d.paymentMethods=[]
 }
 const scopeChanged=role!==(d.role||null)||(d.truck??null)!==(service.truck??null)
 const changed=!!service.cached||d.rev!==rev||scopeChanged||JSON.stringify(d.open)!==JSON.stringify(service.open)||JSON.stringify(d.selling)!==JSON.stringify(service.selling)||d.online!==service.online||d.demoOrders!==service.demoOrders||d.siteTest!==service.siteTest||d.sms!==service.sms||
   d.cash!==service.cash||JSON.stringify(d.paymentMethods)!==JSON.stringify(service.paymentMethods)||d.vippsTest!==service.vippsTest||
   d.googlePay!==service.googlePay||d.googlePayDomain!==service.googlePayDomain
 // A reply started before an operator saved a newer menu cannot roll the
 // menu back. Still process a change of permissions, even on a stale read.
 if(d.rev<rev&&!scopeChanged&&(!d.config||rev!==requestedRev))return false
 if(staff&&!d.role&&session){
   setSession(null)
   say(t('Ingen tilgang','Staff access required','دسترسی ندارید'))
 }else if(scopeChanged&&role)clearStaffView()
 if(d.config){config=d.config;rev=d.rev}
 // Opening hours, a disconnected kitchen and a pause can change availability
 // without changing the menu revision. Save the latest public status, too.
 if(!staff&&!d.role&&(changed||d.config))cachePublic({...d,config})
 catalogUpdatedAt=Date.now()
 if(active==='shop')lastFetch=catalogUpdatedAt
 if(staff&&d.publishable)apikey=d.publishable
 role=d.role||null;service=d;online=true;googleReady=!!(d.google&&endpoint&&apikey)
 if(!staff&&d.config&&$('#booking'))updateBookingTrucks()
 if(role==='kitchen')mode=d.truck
 const cta=$('.cinema .maincta span')
 if(cta)cta.textContent=orderLabel()
 return changed
}
Object.assign(icons,{
 info:'M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20M12 11v5m0-9v.5',
 arrow:'M3 12h18m-7-7 7 7-7 7',upRight:'M5 19 19 5M6 5h13v13',
 cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 bars:'M2 8h20M2 16h20', turn:'M4 9C-1 13 4 17 12 17c7 0 12-4 9-7-2-2-8-3-12-2m3-3L9 8l3 3'
});
const cocoMark=()=>`<a href="#home" aria-label="Coco" class="mark" dir="ltr">${cocoScript()}</a>`;
const cocoScript=()=>`<svg aria-hidden="true" viewBox="0 0 139 63" width="112" height="52" fill="currentColor">
<g transform="rotate(-6 65 30)">
<path d="M41 20c5-5 8-13 3-14C34 4 10 34 12 47c2 11 21-1 36-16l3 4C35 54 17 63 7 55-6 45 12 14 33 4 48-4 61 5 54 17c-4 8-12 11-15 9-3-2-1-5 2-6Z"/>
<path id="round-o" d="M65 22c-4-3-14 1-20 11-9 14-3 23 6 22 8-1 14-7 19-15 6 0 12-5 15-9l-2-3c-5 5-8 7-11 7 4-9-1-16-7-13Zm-5 8c-1 5 1 8 5 9-3 6-10 12-13 9-3-3 2-13 8-18Zm7 4c-3-2-1-9 1-8 2 0 1 5-1 8Z" fill-rule="evenodd"/>
<path d="M95 36c9-11 0-18-10-13-10 5-19 22-13 29 7 8 23-1 33-14l-2-4c-10 11-20 17-22 13-3-4 8-22 12-20 1 1-1 3-3 6-2 4 2 6 5 3Z"/>
<use href="#round-o" x="54"/></g></svg>`;
const findUs=()=>t('Finn oss','Find us','آدرس ما'),bookLabel=()=>t('Book en vogn','Book a truck','رزرو ماشین'),menuLabel=()=>t('Se menyen','View menu','مشاهده منو');
const reducedMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)');
const saveData=typeof navigator!=='undefined'&&navigator.connection?.saveData;
const pickupCode=o=>(o.demo||o.siteTest?'D':'#')+String(o.pickup??o.num).padStart(3,'0')
let stopped=!!(reducedMotion?.matches||saveData);
let shutScene=()=>{};
const isDishImage=s=>typeof s==='string'&&s.length<105000&&/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
const photo=p=>{
 if(isDishImage(p.image))return `<div class="dish newpic uploaded"><img src="${p.image}" alt="${esc(nameOf(p))}" decoding="async"></div>`;
 let i=menu0.findIndex(d=>d.id===p.id);return i>=0&&!p.noPhoto?`<div class="dish artplate food-${i}" style="background-position:${[4.5,50,95.5][i%3]}% ${i<3?8.5:91.5}%" role="img" aria-label="${esc(nameOf(p))}"></div>`:`<div class="dish newpic no-photo" aria-hidden="true">${ic('fork',32)}</div>`};
const sectionTitle=(s)=>`<h2>${s}</h2>`;
const sold=()=>t('Utsolgt','Sold out','تمام شده');

let expandedTruck='';
const featuredCount=3;
const dishesFor=id=>listed(id)?config.menu.filter(p=>p.truck===id&&!p.hidden):[];
const allTrucksLabel=()=>t('Alle vogner','All trucks','همهٔ ماشین‌ها');
const chooseTruckLabel=()=>t('Velg en vogn','Choose a truck','انتخاب ماشین');
const upcoming=()=>t('Meny kommer snart','Menu coming soon','منو به‌زودی آماده می‌شود');
const currentPaint=id=>paintColors[truckPaint(id)];
function miniature(id){
 const image=truckBy(id)?.image
 if(isDishImage(image))return `<img class="truck-mini own-truck" src="${image}" alt="">`
 const slot=['taco','gyros','crepe','thai'].indexOf(id)
 if(slot!==-1)return '<span class="truck-mini realvan van'+slot+'" aria-hidden="true"></span>'
 const i=Object.keys(paintColors).indexOf(truckPaint(id));
 return `<span class="truck-mini" aria-hidden="true" style="background-position:${i%3*50}% ${i<3?0:100}%"></span>`
}
function truckControl(origin,id){
 const list=fleet(true),at=list.findIndex(v=>v.id===id);
 if(list.length<2)return origin==='menu'?'':`<bdi class="single-model">${esc(truckName(id))}</bdi>`;
 const stepping=(delta,dir)=>{
  const v=list[(at+delta+list.length)%list.length];
  const label=delta>0?t('Neste vogn','Next truck','ماشین بعدی'):t('Forrige vogn','Previous truck','ماشین قبلی');
  return iconBtn('choose:'+origin+':'+v.id,dir,label+' · '+truckName(v.id),'truck-step '+dir)
 };
 const label=origin==='menu'?allTrucksLabel():truckName(id);
 return `<div class="truck-control" data-area="${origin}" role="group" aria-label="${chooseTruckLabel()}">
 ${stepping(-1,'prev')}
 ${button('browse:'+origin,(origin==='menu'?miniature(id):`<i style="background:${currentPaint(id)}"></i>`)+`<bdi>${esc(label)}</bdi>`+ic('down',18),'truck-trigger','aria-haspopup="dialog"')}
 ${stepping(1,'next')}</div>`
}
function truckPicker(origin){
 const list=fleet(true);
 modal(`<div class="picker-top"><h3 id="choose-title">${chooseTruckLabel()}</h3></div><div class="picker-grid">${list.map(v=>{
  const items=dishesFor(v.id),n=items.length,active=v.id===truck;
  const desc=config.pause.includes(v.id)?t('På pause','Paused','متوقف'):!n?upcoming():items.every(p=>p.sold)?sold():n.toLocaleString(locale())+' '+t(n===1?'rett':'retter',n===1?'dish':'dishes','غذا');
  return `<button class="truck-choice" type="button" data-do="choose:${origin}:${esc(v.id)}" aria-pressed="${active}" style="--paint:${currentPaint(v.id)}">
  ${active?`<span class="picked">${ic('check',16)}</span>`:''}
  ${miniature(v.id)}<bdi>${esc(truckName(v.id))}</bdi><small>${desc}</small></button>`
 }).join('')}</div>`,'fleet-picker');
 sheet.setAttribute('aria-labelledby','choose-title');
 sheet.addEventListener('close',()=>sheet.removeAttribute('aria-labelledby'),{once:true});
 sheet.querySelector('[aria-pressed=true]')?.focus()
}
const management=()=>t('Drift','Management','مدیریت');
function stops(){
 let places=config.stops.filter(s=>s.end>=today()&&(s.truck==='both'||listed(s.truck))).sort((a,b)=>a.date.localeCompare(b.date));
 return `<section id="locations"><div class="wrap stops"><div>${sectionTitle(t('Finn oss','Find us','ما کجاییم؟'))}<p>${t('Markeder og festivaler i Norge og Sverige.','Markets and festivals across Norway and Sweden.','بازارها و جشنواره‌های نروژ و سوئد.')}</p></div><div class="schedule">${places.length?places.map(s=>`<a rel="noopener" target="_blank" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.location)}">${ic('pin',32)}<div><b>${esc(s.title)} · ${esc(s.location)}</b><br>${dateStr(s.date)}${s.end!==s.date?' – '+dateStr(s.end):''} · ${esc(s.hours)}<br>${esc(truckName(s.truck))}</div></a>`).join(''):`<div>${ic('calendar',32)}${t('Neste stopp annonseres snart.','Next stop to be announced.','مقصد بعدی به‌زودی اعلام می‌شود.')}</div>`}</div></div></section>`
}
function footer(){
 return `<footer><div class="wrap footlinks">${cocoMark()}<a href="#manage">${ic('user',17)} ${management()}</a><a href="#display">${ic('screen',17)} ${t('Henteskjerm','Pickup screen','نمایش سفارش')}</a>${langSelect()}</div></footer>`
}
function showroom(){
 return `<section id="trucks" class="wrap showroom"><div class="invite">
 <div class="eyeline"><i></i>${t('Vognene','Our trucks','ماشین‌ها')}</div>
 <h2>${t('Coco på hjul.','Coco on wheels.','کوکو روی چرخ‌ها.')}</h2>

 <p>${t('Bryllup, bursdag eller firmafest? Vi kommer med én eller flere vogner og lager maten på stedet.','Wedding, birthday or office party? Book one or more trucks and we’ll cook on the spot.','عروسی، تولد یا جشن شرکت؟ یک یا چند ماشین را رزرو کنید تا همان‌جا برایتان غذا بپزیم.')}</p>
 <div class="calls">${button('booking',bookLabel()+ic('upRight',18),'peach')}<a class="under" id="truckmenu" href="#menu-${truck}">${menuLabel()}</a></div>
 </div><div class="exhibit">
 <div id="fleetart">${miniature(truck)}</div>
 ${button('dimension',ic('cube',17)+' 3D','dimbtn','aria-pressed="false"')}
 <div id="orbit" tabindex="0" role="group" aria-label="${t('Matvogn i 3D. Bruk piltastene for å rotere.','3D truck. Use arrow keys to rotate.','ماشین سه بعدی. با کلیدهای جهت‌دار بچرخانید.')}"><img loading="lazy" src="${truckPoster(truck)}" alt="${esc(truckName(truck))}"></div>
 <div class="model-choices">${truckControl('model',truck)}</div>
 </div></section>`
}
let viewer;
function mountTruck(){
 const host=$('#orbit');let gone=false,loading=false;
 const obs=new IntersectionObserver(async ([e])=>{
  if(gone)return;
  if(viewer){viewer.visible(e.isIntersecting);return}
  if(!e.isIntersecting||loading)return;
  loading=true;
  try{
   const m=await import('./garage.js?v=fleet1');
   if(gone)return;
   viewer=m.show(host,truckPaint(truck),!stopped);
  }catch(err){
   if(!gone){
    host.removeAttribute('tabindex');host.removeAttribute('aria-label');
   }
  }
 },{rootMargin:'280px'});obs.observe(host);
 return ()=>{gone=true;obs.disconnect();viewer?.dispose();viewer=null}
}
function updateModel(){
 const link=$('#truckmenu');if(!link)return;
 if($('#fleetart'))$('#fleetart').innerHTML=miniature(truck)
 const controls=$('.model-choices');
 controls.innerHTML=truckControl('model',truck);
 const pic=$('#orbit img');
 if(pic){pic.src=truckPoster(truck);pic.alt=truckName(truck)}
 link.href='#menu-'+truck;
 viewer?.paint(truckPaint(truck))
}
const stepper=(a,n,b)=>`<div class="flex stepper">${iconBtn(a,'minus',t('Færre','Less','کمتر'))}<strong>${n}</strong>${iconBtn(b,'plus',t('Flere','More','بیشتر'))}</div>`;
const paused=()=>t('Bestilling er midlertidig stengt','Orders temporarily paused','سفارش موقتاً متوقف است');
const statusName=s=>[t('Ny','New','جدید'),t('Tilberedes','Preparing','در حال آماده‌سازی'),t('Klar','Ready','آماده'),t('Hentet','Collected','تحویل شده'),t('Kansellert','Cancelled','لغو شد')][s];
const lines=(o,prices=false)=>o.items.map(i=>`<div class="row"><span><span class="line-dish"><bdi dir="ltr"><b>${i.qty}×</b></bdi> <bdi>${esc(nameOf(i))}</bdi></span>
 ${i.omit?.length?`<small class="omission">${t('Uten','No','بدون')} ${esc(i.omit.map(optionName).join(', '))}</small>`:''}
 ${i.extras?.map(x=>`<small>+ ${esc(optionName(x.name))}</small>`).join('')||''}
 ${i.note?`<small class="omission">${esc(i.note)}</small>`:''}</span>${prices?money(i.price*i.qty):''}</div>`).join('')
const field=(label,k,type='text',val='',req=true,more='')=>`<label>${label}<input type="${type}" name="${k}" value="${esc(val)}" ${req?'required':''} ${more}></label>`;
const select=(label,k,items,v)=>`<label>${label}<select name="${k}">${items.map(([id,n])=>`<option value="${esc(id)}" ${v===id?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`;
const submitButton=s=>`<div class="err" role="alert"></div><button class="btn dark full">${s}</button>`;
const notesField=(value='')=>`<label>${t('Merknad','Notes','یادداشت')}<textarea name="notes" maxlength="500" rows="3">${esc(value)}</textarea></label>`;
const privacyNotice=()=>`<a class="privacy-note" rel="noopener" target="_blank" href="personvern.html#${lang==='nb'?'bestilling':lang}">${t('Slik bruker vi opplysningene dine','How we use your details','نحوه استفاده از اطلاعات شما')} ${ic('upRight',15)}</a>`
// A direct booking link can open before its first menu response. Refresh the
// chooser without resetting any customer input or substituting a different truck.
function updateBookingTrucks(){
 const choice=$('#booking [name="truck"]')
 if(!choice)return
 const current=choice.value,options=truckOptions(true)
 const found=options.some(([id])=>id===current)
 if(!found)options.unshift(['',t('Velg matvogn','Choose a truck','ماشین را انتخاب کنید')])
 choice.replaceChildren(...options.map(([id,name])=>new Option(name,id)))
 choice.value=found?current:''
 choice.required=true
}
function booking(){
 modal(`<h3>${t('Book en vogn','Book a truck','رزرو ماشین')}</h3>
 <form id="booking">${select(t('Matvogn','Truck','ماشین'),'truck',truckOptions(true),truck)}
 ${field(t('Arrangement','Event type','نوع مراسم'),'event') }
 <div class="twocol">${field(t('Dato','Date','تاریخ'),'date','date','',true,'min="'+today()+'"')+field(t('Start','Start','شروع'),'start','time')}</div>
 <div class="twocol">${field(t('Timer','Hours','ساعت'),'duration','number',3,true,'min="1" max="72"')+field(t('Gjester','Guests','مهمان'),'guests','number',40,true,'min="1" max="100000"')}</div>
 ${field(t('Sted','Location','آدرس'),'location')+field(t('Navn','Name','نام'),'name')+field(t('E-post','Email','ایمیل'),'email','email')+field(t('Telefon','Phone','تلفن'),'phone','tel','',false)+notesField()}
 <small class="booking-notice">${t('Dette er en ekte forespørsel. Vognen er først booket når du får en bekreftelse.','This sends a real enquiry. Your truck is reserved once we confirm it.','این درخواست واقعی است. رزرو پس از تأیید ما قطعی می‌شود.')}</small>
 ${privacyNotice()}
 ${submitButton(t('Send forespørsel','Send request','ارسال درخواست'))}</form>`,'sheetbody')
 const id=uid()
 formHandler('#booking',async d=>{
   await rpc('book',{...d,id})
   modal(`<h3>${t('Forespørsel sendt','Request sent','درخواست ارسال شد')}</h3><p>${esc(truckName(d.truck))} · ${esc(d.event)}</p><p>${esc(d.location)} · ${dateStr(d.date)} · ${esc(d.start)}</p><p>${t('Avventer bekreftelse.','Awaiting confirmation.','منتظر تأیید.')}</p>${button('close','OK','btn dark')}`,'sheetbody')
 })
}
function formHandler(selector,cb){
 const form=$(selector);form.onsubmit=async e=>{e.preventDefault();let btn=form.querySelector('button:not([type=button])');if(btn.disabled)return;btn.disabled=true;try{await cb(Object.fromEntries(new FormData(form)),form)}catch(e){form.querySelector('.err').textContent=e.friendly||errorMsg()}finally{btn.disabled=false}}
}
const go=s=>{if(location.hash==='#'+s)route();else location.hash=s};
function setLang(){document.documentElement.lang=lang;document.documentElement.dir=lang==='fa'?'rtl':'ltr'}
function replaceLang(l){put(['manage','kitchen'].includes(active)?'staffLang':'lang',l);close();route(true)}
async function route(stay=false){
 const run=++viewKey
 window.stopContactShortcut?.()
 rememberGuest()
 if(typeof disposeAtlas==='function')disposeAtlas()
 close();shutScene();shutScene=()=>{}
 let hash=location.hash.slice(1)||'home'
 if(hash==='checkout-pay')hash='checkout'
 else paymentDraft=null
 if(hash.startsWith('operator-')&&isLocal&&/^operator-[a-f0-9]{64}$/.test(hash)){
   setSession({access_token:hash.slice(9)});hash='manage';history.replaceState(null,'','#manage')
 }
 if(hash.startsWith('receipt-')&&/^[0-9a-f-]{36}$/.test(hash.slice(8))){
   if(receipt?.token!==hash.slice(8))receipt={token:hash.slice(8)}
   hash='order'
 }
 if(hash==='menu'||hash==='trucks-menu')hash='market'
 if(['booking','book'].includes(hash)){history.replaceState(null,'','#home');hash='home';stay='book'}
 if(listed(hash))hash='menu-'+hash
 chooseLanguage(hash)
 if(site.sandbox&&(!sandboxActions.has(hash)||!session&&hash!=='order'))return sandboxConsole()
 if(!['kitchen','display'].includes(hash))exitFocus()
 const staff=['manage','kitchen','display'].includes(hash)
 active=staff||['order','checkout'].includes(hash)?hash:'shop'
 if(role&&!['manage','kitchen'].includes(active))clearStaffView()
 document.body.className=staff?hash:'storefront'
 document.body.dataset.view=hash
 if(!stay)scrollTo({top:0,behavior:'instant'})
 if(!staff&&hash==='vipps-return')return walletDifferentDevice()
 if(!staff&&hash==='home'){
   shop();if(stay==='book')booking()
   catalog().catch(()=>{if(run===viewKey)online=false})
   return
 }
 // A fresh in-memory menu keeps the customer path free of loading screens.
 // Cold QR visits and checkout still go to the server.
 const freshMenu=online&&navigator.onLine&&Date.now()-catalogUpdatedAt<12000
 if(active==='checkout'&&(pending?.demo||!pending&&cart.length&&rev&&freshMenu&&!service.cached))return checkoutView()
 if(active==='checkout'&&!navigator.onLine){
   if(pending&&!pending.demo)return pendingRecovery()
   if(cart.length&&!pending)return savedReview()
 }
 if(active==='shop'&&service.cached&&isMenuPage()){shop();return}
 if(active==='shop'&&rev&&(
    hash.startsWith('dish-')||hash.startsWith('menu-')&&history.state?.fromDish||
    freshMenu&&(hash==='market'||hash.startsWith('menu-'))
 ))return shop()
 if(active==='manage')staffModule('shift.css').catch(()=>{})
 app.innerHTML=`<div class="loading" role="status">${active==='manage'?cocoMark():logo()}<p>${t('Laster …','Loading …','در حال بارگذاری…')}</p></div>`
 try{
  if(active!=='order'&&(active!=='display'||!rev)){
   // Avoid an empty loading screen on a weak festival connection. The live
   // response always wins and checkout still requires a new server quote.
   const preview=active==='shop'&&isMenuPage()&&!rev?viewSavedMenu:
     active==='checkout'&&cart.length&&!pending?savedReview:null
   const fallback=preview?setTimeout(()=>{if(run===viewKey)preview()},navigator.onLine?700:0):null
   try{await catalog()}catch(e){
    if(run===viewKey&&active==='shop'&&viewSavedMenu())return
    if(run===viewKey&&active==='checkout'&&pending&&!pending.demo)return pendingRecovery()
    if(run===viewKey&&active==='checkout'&&cart.length&&!pending)return savedReview()
    throw e
   }finally{clearTimeout(fallback)}
  }
  if(run!==viewKey)return
  if(hash==='order'){
    const fallback=receipt?.point?setTimeout(()=>{if(run===viewKey)showSavedPickup()},navigator.onLine?1500:0):null
    try{return await track()}finally{clearTimeout(fallback)}
  }
  if(hash==='checkout')return await checkoutView()
  if(hash==='manage')return await manage()
  if(hash==='kitchen')return await kitchen()
  if(hash==='display')return await display()
  if($('#quickbag')||$('#buildmeal'))return refreshPublic()
  shop()
 }catch(e){
  if(run!==viewKey)return
  online=false
  if(site.sandbox)return sandboxConsole(e.message!=='session'&&e.message!=='denied')
  app.innerHTML=`<div class="receipt">${logo()}<p>${t('Kunne ikke hente informasjon.','Could not load this page.','دریافت اطلاعات ممکن نشد.')}</p>${button('retry',t('Prøv igjen','Retry','دوباره تلاش کنید'),'btn dark')}<a class="textlink" href="#home">${t('Hjem','Home','خانه')}</a></div>`
 }
}
async function action(cmd,b){const [k,v,x]=cmd.split(':')
 switch(k){
  case 'close':if(canDismissSheet())close();return
  case 'retry':return route()
  case 'booking':return booking()
  case 'browse':return truckPicker(v)
  case 'choose':close();truck=x;return updateModel()
  default:if(storeActions[k])return storeActions[k](v,x,b)
    if(ops[k])return ops[k](v,x,b)
    return managementAction(k,v,x,b)
 }
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');if(a){if($('#small'))$('#small').hidden=true;if(a.hash==='#book'&&active==='shop'){e.preventDefault();booking();return}if(a.hash===location.hash){e.preventDefault();route()}return}
 let b=e.target.closest('[data-do]');if(!b)return;
 action(b.dataset.do,b).catch(e=>{let m=e.friendly||errorMsg();if(sheet.open){let err=sheet.querySelector('.err');if(!err){err=document.createElement('p');err.className='err';sheet.append(err)}err.textContent=m}else say(m)})
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('#small'))$('#small').hidden=true;
 const control=e.target.closest?.('.truck-control');
 if(control&&['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();
  control.querySelector((e.key==='ArrowRight')!==(lang==='fa')?'.next':'.prev')?.click()
 }
});
document.addEventListener('change',e=>{if(e.target.matches('[data-lang]'))replaceLang(e.target.value)});
sheet.addEventListener('click',e=>{if(e.target===sheet){let r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){if(canDismissSheet())close()}}});
window.addEventListener('hashchange',()=>route());
