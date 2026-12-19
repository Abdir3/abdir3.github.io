'use strict'
// Loaded only after staff authorization. Customer QR routes never request this module.
let spanChoice='day', salesTruck='both', lastStats=0, loadingShift=false
const weekdays=['mon','tue','wed','thu','fri','sat','sun']
const dayNames=()=>t(['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag'],['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],['دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه','یکشنبه'])
const shiftWords=()=>({edit:t('Rediger','Edit','ویرایش'),today:t('I dag','Today','امروز'),more:t('Mer','More','بیشتر'),sales:t('Salg','Sales','فروش'),history:t('Endringer','Edits','تغییرات'),text:t('Tekster på nettsiden','Website text','متن‌های سایت')})
Object.assign(icons,{
 overview:'M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z',
 van:'M2 6h13v12H8m-5 0H2V6m13 4h4l3 4v4h-2m-5 0h1M4 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0m12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 revenue:'M4 19v-6M11 19V5M18 19V9', qr:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h4m0 4h-2m-5-2v2',
 more:'M5 12h.5m6.5 0h.5m6.5 0h.5', grip:'M9 6h.2M15 6h.2M9 12h.2M15 12h.2M9 18h.2M15 18h.2',
 exit:'M10 4H4v16h6m1-8h10m-4-4 4 4-4 4', edittext:'M4 8V4h16v4m-8-4v16M8 20h8'
})
const shiftNav={overview:'overview',menu:'fork',markets:'pin',finance:'revenue',trucks:'van',bookings:'calendar',qr:'qr',settings:'settings'}
const shiftButton=(key,title)=>button('section:'+key,ic(shiftNav[key],21)+'<span>'+title+'</span>','shift-tab'+(section===key?' chosen':''),section===key?'aria-current="page"':'')
function controlRoom(){
 if(section==='markets'&&atlasMode==='map')return nordic.view()
 const titles=titleSet(), w=shiftWords()
 const day=new Intl.DateTimeFormat(locale(),{timeZone:'Europe/Oslo',calendar:'gregory',weekday:'long',day:'numeric',month:'long'}).format(new Date())
 const tabs=Object.keys(shiftNav).map(k=>shiftButton(k,titles[k])).join('')
 return `<div class="workspace shift">
  <header class="shift-bar">${cocoMark()}<span class="shift-date" data-day="${today()}">${esc(day)}</span>
   <div class="shift-person">${langSelect()}${button('logout',ic('exit',19),'shift-signout','aria-label="'+t('Logg ut','Sign out','خروج')+'"')}</div>
  </header>
  <nav class="desknav shift-nav" aria-label="${management()}">${tabs}${button('moreTools',ic('more')+'<span>'+w.more+'</span>','shift-tab more-tools'+(!Object.keys(shiftNav).slice(0,4).includes(section)?' chosen':''))}</nav>
  <div class="shift-content">
   <header class="shift-title">
    <h2>${titles[section]}</h2>
    <div>${button('voice',ic('mic',23),'shift-mic','aria-label="'+t('Snakk','Speak','دستور صوتی')+'"')+button('ordersNow',ic('screen',20)+'<span>'+orderMode()+'</span>','shift-mode')}</div>
   </header>
   <div id="panel">${panel()}</div>
  </div>
 </div>`
}
function shiftTools(edit=false){
 const titles=titleSet(),w=shiftWords()
 const list=edit?['trucks','menu','markets']:['trucks','bookings','qr','settings']
 const tool=(key,icon,name)=>button(key,ic(icon,19)+'<b>'+name+'</b>'+ic('next',16),'shift-tool')
 const sections=list.map(k=>button('section:'+k,`<i>${ic(shiftNav[k],21)}</i><b>${titles[k]}</b>`,
   'shift-shortcut',section===k?'aria-current="page"':'')).join('')
 const other=edit?tool('webCopy','edittext',w.text):tool('history','undo',w.history)+
   tool('voiceType','mic',t('Skriv kommando','Type command','نوشتن دستور'))
 modal(`<h3>${edit?w.edit:w.more}</h3>
   <div class="shift-shortcuts${edit?' editing':''}">${sections}</div>
   <div class="shift-tools">${tool('salesCheck','check',salesCheckLabel())}${other}</div>`,'sheetbody shift-drawer')
}
const salesCheckLabel=()=>t('Sjekk nettbestilling','Check online ordering','بررسی سفارش آنلاین')
function googlePayStatus(){
 if(service.googlePay)return t('Testdomene aktivt · Sjekk denne enheten','Test domain active · Check this device','دامنهٔ آزمایشی فعال است. این دستگاه را بررسی کنید')
 if(service.googlePayDomain==='missing')return t('Registrer testdomenet hos Stripe','Register the test domain with Stripe','دامنهٔ آزمایشی را در Stripe ثبت کنید')
 if(service.googlePayDomain==='method_off')return t('Domenet er aktivt. Slå på Google Pay under Betalingsmåter i Stripe Sandbox.','Domain active. Enable Google Pay under Payment methods in Stripe Sandbox.','دامنه فعال است. در بخش روش‌های پرداخت در محیط آزمایشی Stripe، گزینهٔ Google Pay را فعال کنید.')
 if(service.googlePayDomain==='unavailable')return t('Kan ikke sjekke Stripe nå. Prøv igjen.','Cannot check Stripe right now. Try again.','فعلاً بررسی Stripe ممکن نیست. دوباره تلاش کنید.')
 return t('Sjekk domenet i Stripe Sandbox.','Check the domain in Stripe Sandbox.','دامنه را در محیط آزمایشی Stripe بررسی کنید.')
}
// Run the sandbox widget against a current quote only. No basket, contact,
// PaymentIntent or confirmation token is needed to check device eligibility.
async function walletDevice(id){
 if(!['owner','manager'].includes(role)||!service.siteTest||!service.googlePay||site.sandbox)return
 modal(`<h3 dir="ltr">Google Pay · TEST</h3>
   <p role="status" id="wallet-device">${t('Sjekker denne enheten …','Checking this device…','در حال بررسی این دستگاه…')}</p>
   <div class="express-native" id="wallet-sample" dir="ltr" aria-hidden="true" inert></div>
   <p>${t('Kun forhåndsvisning. Ingen bestilling, betaling eller SMS.','Preview only. No order, payment or SMS.','فقط پیش‌نمایش است. سفارشی ثبت نمی‌شود، پرداختی انجام نمی‌شود و پیامکی ارسال نمی‌شود.')}</p>
   ${button('salesCheck:'+id,t('Tilbake','Back','بازگشت'),'btn dark full')}`,'sheetbody')
 const status=$('#wallet-device'),sample=$('#wallet-sample')
 let element,ended=false
 const current=()=>!ended&&sample.isConnected&&sheet.open&&active==='manage'
 const stop=()=>{
   if(ended)return
   ended=true
   clearTimeout(timer)
   observer.disconnect()
   try{element?.destroy()}catch{}
   sample.remove()
 }
 const fail=()=>{
   if(current()){
     status.dataset.state='error'
     status.textContent=t('Fikk ikke sjekket Stripe. Prøv igjen med en åpen vogn.','Couldn’t check Stripe. Retry with an open truck.','بررسی Stripe ممکن نشد. با یک ماشین باز دوباره امتحان کنید.')
   }
   stop()
 }
 const timer=setTimeout(fail,16000)
 const observer=new MutationObserver(()=>{if(!current())stop()})
 observer.observe(sheet,{childList:true,attributes:true,attributeFilter:['open']})
 try{
   const dish=[id,...(service.selling||[])].filter(readyToSell).map(k=>dishesFor(k).find(d=>!d.sold&&d.price>0)).find(Boolean)
   if(!dish)return fail()
   const cents=Math.round(dish.price*100)
   const q=await rpc('quote',{walletPreview:true,rev,truck:dish.truck,cents,items:[{id:dish.id,qty:1,extras:[],omit:[]}]})
   if(!current()||q.cents!==cents||q.googlePay?.amount!==cents)return fail()
   const {elements}=await testWalletElements(q.googlePay)
   if(!current())return stop()
   element=googlePayElement(elements)
   // The iframe is inert. Explicit rejection also covers keyboard and API events.
   element.on('click',event=>event.reject())
   element.on('loaderror',fail)
   watchGooglePay(element,available=>{
     if(!current())return stop()
     clearTimeout(timer)
     status.dataset.state=available?'available':'unsupported'
     sample.hidden=!available
     status.textContent=available?
       t('Google Pay vises i denne nettleseren.','Google Pay is available in this browser.','Google Pay در این مرورگر در دسترس است.'):
       t('Google Pay vises ikke her. Prøv Chrome med et kort i Google Wallet. Kortbetaling er fortsatt tilgjengelig.','Google Pay is unavailable here. Try Chrome with a card in Google Wallet. Card checkout is still available.','Google Pay در اینجا در دسترس نیست. با کارت ذخیره‌شده در Google Wallet در کروم امتحان کنید. پرداخت با کارت همچنان در دسترس است.')
   })
   element.mount(sample)
 }catch{fail()}
}
function googlePaySetup(id){
 if(role!=='owner'||!service.siteTest||service.googlePayDomain!=='missing')return
 modal(`<h3 dir="ltr">Google Pay · TEST</h3><p>${t(
   'Registrer abdir3.github.io i Stripe Sandbox? Dette gjelder bare testbestillinger. Ingen penger trekkes.',
   'Register abdir3.github.io in Stripe Sandbox? This only affects test orders. No money moves.',
   'دامنهٔ abdir3.github.io در محیط آزمایشی Stripe ثبت شود؟ این تغییر فقط برای سفارش‌های آزمایشی است و پولی برداشت نمی‌شود.')}</p>
   <p role="alert" class="err"></p>
   ${button('googlePayRegister:'+id,t('Registrer testdomene','Register test domain','ثبت دامنهٔ آزمایشی'),'btn dark full')}
   ${button('salesCheck:'+id,t('Tilbake','Back','بازگشت'),'btn full')}`,'sheetbody')
}
async function googlePayRegister(id,_,btn){
 if(role!=='owner'||!service.siteTest||service.googlePayDomain!=='missing'||btn.disabled)return
 btn.disabled=true
 try{
   const result=await rpc('registerGooglePayTest',{domain:'abdir3.github.io',siteTest:true})
   if(!btn.isConnected)return
   if(!['active','method_off'].includes(result.status))throw Error('domain')
   say(t('Testdomenet er registrert.','Test domain registered.','دامنهٔ آزمایشی ثبت شد.'))
   await checkOrdering(id)
 }catch{
   if(btn.isConnected){
     btn.disabled=false
     sheet.querySelector('.err').textContent=t('Sjekk domenet i Stripe Sandbox og prøv igjen.','Check the domain in Stripe Sandbox and retry.','دامنه را در محیط آزمایشی Stripe بررسی و دوباره امتحان کنید.')
   }
 }
}
let checkRun=0
async function checkOrdering(id){
 const key=++checkRun,screen=viewKey
 if(active!=='manage'||!['manager','owner'].includes(role))return
 modal(`<h3>${salesCheckLabel()}</h3><p id="checking-sales" role="status">${t('Sjekker …','Checking …','در حال بررسی…')}</p>`,'sheetbody')
 try{await catalog()}catch{
   if(key===checkRun&&$('#checking-sales'))$('#checking-sales').innerHTML=t('Frakoblet · prøv igjen','No connection · try again','ارتباط قطع است · دوباره تلاش کنید')+button('salesCheck',ic('undo')+t('Oppdater','Refresh','تازه‌سازی'),'btn full')
   return
 }
 if(screen!==viewKey||key!==checkRun||!$('#checking-sales')||!sheet.open||active!=='manage'||!['owner','manager'].includes(role))return
 const trucks=fleet(true),v=trucks.find(x=>x.id===id)||trucks[0]
 if(!v)return modal(`<h3>${salesCheckLabel()}</h3>${button('truckEdit:new',addTruckLabel(),'btn full')}`,'sheetbody')
 const menu=dishesFor(v.id),verified=menu.filter(p=>p.verified===true),available=verified.filter(p=>!p.sold)
 const connected=service.stations?.includes(v.id),accepting=service.selling?.includes(v.id)&&online
 const time=service.open?.includes(v.id)&&!config.pause.includes(v.id)
 const check=(key,ok,heading,detail,action)=>{
   const title=ok?t('Klar','Ready','آماده'):t('Mangler','Needs attention','نیاز به بررسی')
   const content=`<span class="check-symbol" aria-label="${title}" role="img">${ok?ic('check',19):'!'}</span>
     <span><b>${heading}</b><small dir="auto">${esc(detail)}</small></span>${action?ic('next',18):''}`
   const cls='opening-check '+(ok?'is-ready':'todo')
   return action?button(action,content,cls,'data-step="'+key+'"'):`<div data-step="${key}" class="${cls}">${content}</div>`
 }
 const change='truckEdit:'+v.id
 const count=available.length+' / '+menu.length
 const stripeOn=service.online&&(!service.paymentMethods||service.paymentMethods.includes('stripe'))
 const methods=[stripeOn?'Stripe Sandbox':'',service.googlePay?'Google Pay':'',hasVippsSimulation()?simulatedWalletLabel():hasVippsTest()?'Vipps Test':''].filter(Boolean)
 const orders=service.siteTest?[testLabel(),...methods].join(' · '):t('Nettbestilling er åpen','Taking online orders','سفارش آنلاین باز است')
 const closed=t('Nettbestilling er stengt','Online ordering is closed','سفارش آنلاین بسته است')
 modal(`<h3>${salesCheckLabel()}</h3>
  <div id="opening-list">
  ${select(truckLabel(),'checkTruck',trucks.map(x=>[x.id,x.name]),v.id)}
  <div class="opening-header ${accepting?'is-ready':''}" role="status">${accepting?orders:closed}</div>
  ${check('location',!!v.location,t('Hentested','Pickup location','محل تحویل'),v.location||t('Velg hvor maten hentes','Set the pickup location','محل دریافت غذا را تعیین کنید'),change)}
  ${check('hours',time,t('Åpningstid','Opening hours','ساعت کار'),time?t('Åpent nå','Open now','اکنون باز است'):config.pause.includes(v.id)?paused():t('Utenfor åpningstid','Outside opening hours','خارج از ساعت کار'),change)}
  ${check('menu',available.length>0,t('Meny','Menu','منو'),!menu.length?t('Legg til en rett','Add a dish','یک غذا اضافه کنید'):!verified.length?t('Kontroller pris, mva. og allergener','Review prices, VAT and allergens','قیمت، مالیات و مواد حساسیت‌زا را بررسی کنید'):!available.length?sold():count+' '+t('kan selges','available for sale','قابل فروش'),'checkMenu:'+v.id)}
  ${check('kitchen',connected,orderMode(),connected?t('Kjøkkenet er tilkoblet','Kitchen connected','آشپزخانه متصل است'):t('Åpne på kjøkkenskjermen','Open on the kitchen screen','روی نمایشگر آشپزخانه باز کنید'),'focus:'+v.id)}
  ${check('address',!!service.salesSite&&service.salesSite===site.publicUrl,t('Nettadresse','Shop address','نشانی فروشگاه'),service.salesSite===site.publicUrl&&service.salesSite?service.salesSite:t('Demo · velg nettadresse for betaling før du trykker skilt.','Demo · confirm the checkout address before printing signs.','نسخهٔ نمایشی · پیش از چاپ، نشانی پرداخت را تأیید کنید.'))}
 ${check('stripe',stripeOn,'Stripe',service.siteTest&&stripeOn?testNotice():stripeOn?t('Betaling er aktivert','Payments enabled','پرداخت فعال است'):t('Må aktiveres av eier','Owner setup needed','مالک باید پرداخت را فعال کند'))}
  ${service.siteTest&&(service.googlePay||service.googlePayDomain)?check('google-pay',service.googlePay,'Google Pay · TEST',googlePayStatus(),
    service.googlePay?'walletDevice:'+v.id:role==='owner'&&service.googlePayDomain==='missing'?'googlePaySetup:'+v.id:null):''}
  ${hasVippsSimulation()?check('vipps',false,simulatedWalletLabel(),t('Ingen Vipps-avtale er tilkoblet.','No Vipps agreement connected.','حساب تجاری Vipps متصل نیست.')):
    service.vippsTest||hasVippsTest()?check('vipps',hasVippsTest(),'Vipps · TEST',hasVippsTest()?walletTestNote():
    service.vippsTest==='configured'?t('Testoppsett klart, men slått av','Test credentials configured, switched off','آزمایشی تنظیم شده و خاموش است'):
    t('Valgfritt · mangler testoppsett','Optional · test setup needed','اختیاری · نیاز به تنظیم آزمایشی')):''}
  <div class="opening-foot"><small>${service.sms?t('SMS er konfigurert','SMS configured','پیامک تنظیم شده است'):t('SMS er av · kunden kan følge ordren på nett.','SMS is off · customers can track online.','پیامک خاموش است. مشتری می‌تواند سفارش را آنلاین پیگیری کند.')}</small>
   ${button('salesCheck:'+v.id,t('Oppdater','Refresh','تازه‌سازی'),'pill')}</div>
  </div>`,'sheetbody opening-sheet')
 $('#opening-list select').onchange=e=>checkOrdering(e.target.value)
}
Object.assign(ops,{
 salesCheck:checkOrdering,
 googlePaySetup,googlePayRegister,walletDevice,
 checkMenu:id=>openDesk('menu',id)
})
const asDay=x=>new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',calendar:'gregory',timeZone:'Europe/Oslo'}).format(new Date(x+'T12:00:00Z'))
const validDay=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))
const timeLeft=x=>Math.round((Date.parse(x)-Date.parse(today()))/86400000)
const deadlineColor=n=>n<0?'past':n<7?'urgent':n<30?'soon':'later'
function daysLabel(n){
 return n===0?shiftWords().today:n===1?t('I morgen','Tomorrow','فردا'):n<0?t('Frist ute','Closed','گذشته'):String(n)+' '+t('dager','days','روز')
}
function plannedEvents(){
 const now=today()
 return [...records('market'),...records('booking')].filter(({data:d})=>d.status==='confirmed'&&validDay(d.date)&&(d.end||d.date)>=now)
   .sort((a,b)=>a.data.date.localeCompare(b.data.date))
}
function todaysStop(v){
 return plannedEvents().find(({data:d})=>d.date<=today()&&(!d.truck||d.truck===v.id||d.truck==='both'))?.data
}
function shiftQueue(){
 const s=desk.stats
 return service.siteTest?s?.testQueue:service.demoOrders?s?.demoQueue:s
}
function stationSummary(id){
 const station=shiftQueue()?.stations?.find(r=>r.truck===id)
 if(!station)return ''
 const kiosk=[
  ['waiting',t('Nye','New','جدید')],['preparing',t('Lager','Cooking','در پخت')],
  ['ready',t('Klare','Ready','آماده')],['cash',t('Kasse','Till','صندوق')]
 ]
 const counts=kiosk.filter(([key])=>station[key]>0).map(([key,label])=>
   `<span class="shift-${key}"><bdi>${shiftNumber(station[key])}</bdi>${label}</span>`).join('')
 if(!counts)return ''
 const late=station.late?`<em>${ic('clock',14)} ${shiftNumber(station.late)} ${t('forsinket','late','با تأخیر')}</em>`:''
 const header=t('Åpne kø','Open queue','نمایش صف')
 return button('focus:'+id,`<span class="station-go"><b>${header}</b>${late}${ic('next',16)}</span><span class="station-counts">${counts}</span>`,'shift-station','aria-description="'+esc(truckName(id))+'"')
}
function refreshStations(){
 for(const row of $$('[data-station-summary]')){
   const next=stationSummary(row.dataset.stationSummary)
   if(row.dataset.view===next||row.matches(':active'))continue
   const focused=row.contains(document.activeElement)
   row.innerHTML=next;row.dataset.view=next
   if(focused)(row.querySelector('button')||row.parentElement.querySelector('.where-truck'))?.focus({preventScroll:true})
 }
}
function shiftFleet(){
 const rows=fleet(true),words=shiftWords()
 return `<section class="where"><div class="shift-row"><h3>${t('Vognene i dag','Trucks today','امروز کجا هستیم؟')}</h3>
  ${button('quickEdit',ic('edit',17)+words.edit,'edit-shift')}</div>
  <div class="where-list">${rows.map(v=>{
    const event=todaysStop(v),place=event?.location||v.location
    const dishes=dishesFor(v.id),pausedHere=config.pause.includes(v.id),available=dishes.some(d=>!d.sold)
    const enabled=available&&!pausedHere&&(!service.open||service.open.includes(v.id))
    const accepting=enabled&&service.selling?.includes(v.id)&&online
    const status=pausedHere?t('På pause','Paused','متوقف'):!dishes.length?t('Tom meny','No dishes','بدون غذا'):!available?sold():
      !enabled?t('Stengt','Closed','بسته'):accepting&&service.siteTest?t('Test','Test','آزمایشی'):
      accepting?t('Åpent','Open','باز'):service.demo?t('Demo','Demo','نمایشی'):t('Nett stengt','Online closed','سفارش بسته')
    const name=event?.title||event?.event
    const menuAction=!dishes.length
      ?activeDishes(v.id).length?button('truckMenu:'+v.id,ic('edit',16)+viewMenu(),'shift-fill'):button('addToMenu:'+v.id,ic('plus',17)+addDishLabel(),'shift-fill','aria-label="'+addDishLabel()+' · '+esc(v.name)+'"')
      :!available?button('truckMenu:'+v.id,ic('edit',16)+t('Endre lagerstatus','Update stock','تغییر موجودی'),'shift-fill'):''
    return `<div class="shift-spot">${button('truckEdit:'+v.id,`<span class="where-van" style="--paint:${currentPaint(v.id)}">${miniature(v.id)}</span>
     <span class="where-place"><bdi>${esc(v.name)}</bdi><small title="${esc(place)}">${esc([name,place].filter(Boolean).join(' · ')||t('Velg hentested','Set pickup point','محل تحویل را انتخاب کنید'))}</small></span>
     <span class="shift-state ${pausedHere?'paused':enabled&&(service.siteTest||!accepting)?'waiting':accepting?'live':''}">${status}</span>`,'where-truck')}
     ${menuAction}<div data-station-summary="${esc(v.id)}">${stationSummary(v.id)}</div></div>`
  }).join('')||button('truckEdit:new',addTruckLabel(),'pill')}</div>
 </section>`
}
function comingUp(){
 const now=today(),events=plannedEvents().filter(r=>r.data.date>now).slice(0,2)
 const deadlines=opportunities().filter(({data:d})=>validDay(d.deadline)&&acceptsMarket(d))
   .sort(({data:a},{data:b})=>a.deadline.localeCompare(b.deadline)||(a.deadlineTime||'24:00').localeCompare(b.deadlineTime||'24:00'))
 const due=deadlines.find(r=>r.data.verified)
 const review=deadlines[0]?.data.verified?null:deadlines[0]
 const first=due?.data,left=first?timeLeft(first.deadline):0
 const line=({kind,id,data:d})=>{
   const booking=kind==='booking'
   const label=booking?t('Booking','Booking','رزرو'):t('Marked','Market','بازار')
   return button((booking?'record:booking:':'plannedMarket:')+esc(id),ic('calendar',19)+
     `<span><small>${label} · ${asDay(d.date)}</small><bdi>${esc(d.title||d.event)}</bdi></span>`+ic('next',16),'upcoming')
 }
 return `<div class="coming">
 ${events.map(line).join('')||button('section:bookings',ic('calendar',19)+`<span><small>${titleSet().bookings}</small><b>${t('Ingen kommende arrangementer','No upcoming events','رویدادی در پیش نیست')}</b></span>`,'upcoming')}
 ${review?button('plannedMarket:'+esc(review.id),ic('clock',19)+`<span><small>${t('Sjekk fristen hos arrangøren','Check with organizer','بررسی مهلت با برگزارکننده')}</small><b>${esc(review.data.title)}</b><small>${callDate(review.data)} · ${marketWords().unknown}</small></span>`+ic('next',17),'upcoming shift-check'):''}
 ${first||!review?button(first?'plannedMarket:'+esc(due.id):'section:markets',ic('clock',19)+`<span><small>${t('Neste søknadsfrist','Next deadline','مهلت بعدی')}</small><b>${first?esc(first.title)+' · '+asDay(first.deadline)+(first.deadlineTime?' · <bdi>'+esc(first.deadlineTime)+'</bdi>':''):t('Ingen bekreftet frist','No confirmed deadline','مهلتی تأیید نشده')}</b></span>${first?'<em class="due '+deadlineColor(left)+'">'+daysLabel(left)+'</em>':''}`,'upcoming'):''}
 </div>`
}
// The API returns only paid, NOK order aggregates. Missing stats must never look
// like a zero-sale shift. All bucket offsets are determined in Oslo on the server.
let saleFocus=null
const shiftMoney=cents=>money(cents/100,'NOK')
const shiftNumber=n=>Number(n).toLocaleString(locale())
const sumSales=(rows,key)=>rows.reduce((v,x)=>v+Number(x[key]),0)
const salesCount=n=>shiftNumber(n)+' '+t(n===1?'ordre':'ordrer',n===1?'order':'orders','سفارش')
const salesValid=n=>Number.isSafeInteger(n)&&n>=0
const statsOK=s=>Array.isArray(s?.totals)&&s.totals.every(r=>['day','week','month'].includes(r.span)&&r.truck&&
 ['net','refunded','gross','orders'].every(k=>salesValid(r[k]))&&r.net+r.refunded===r.gross)
const salesUnavailable=()=>t('Salgstall utilgjengelige','Sales unavailable','آمار فروش در دسترس نیست')
function shiftSummary(){
 const s=desk.stats,ready=statsOK(s),current=shiftQueue(),count=current?.active,requests=s?.requests
 const rows=ready?s.totals.filter(r=>r.span==='day'):[]
 const later=salesValid(current?.late)&&current.late>0
 const sales=ready?shiftMoney(sumSales(rows,'net')):'—'
 return `<div class="pulse">
   ${button('seeSales',`<span>${t('Salg i dag','Sales today','فروش امروز')}${ic('revenue',18)}</span>
    <strong class="${sales.length>12?'wide':''}"><bdi>${sales}</bdi></strong>
    <small>${ready?salesCount(sumSales(rows,'orders')):salesUnavailable()}${ic('down',14)}</small>`,'today-sales')}
   ${button('focus:both',`<span>${service.siteTest?t('Testkø','Test queue','صف آزمایشی'):service.demoOrders?t('Demokø','Demo queue','صف نمایشی'):t('I kø nå','Live orders','در صف')}<i></i></span>
    <strong>${salesValid(count)?shiftNumber(count):'—'}</strong>
    <small>${!salesValid(count)?t('Frakoblet','Unavailable','قطع ارتباط'):later?shiftNumber(current.late)+' '+t('forsinket','late','با تأخیر'):t('Se kø','View queue','مشاهده صف')}${ic('next',15)}</small>`,'live-queue'+(later?' is-late':''))}
 </div>${window.pickupSummary?.()||''}${salesValid(requests)&&requests>0?button('section:bookings',ic('calendar',19)+'<span>'+shiftNumber(requests)+' '+t(requests===1?'ny booking':'nye bookinger',requests===1?'new request':'new requests','درخواست جدید')+'</span>'+ic('next',17),'open-requests'):''}`
}
function bucketLabel(span,i,date){
 if(span==='day')return String(i).padStart(2,'0')+':00'
 const d=new Date(date+'T12:00:00Z')
 d.setUTCDate(span==='week'?d.getUTCDate()-((d.getUTCDay()+6)%7)+i:i+1)
 return new Intl.DateTimeFormat(locale(),{timeZone:'Europe/Oslo',calendar:'gregory',day:'numeric',month:'short',...(span==='week'?{weekday:'short'}:{})}).format(d)
}
function salesChart(s,selected,net,count){
 const note=txt=>'<p class="empty-trend">'+txt+'</p>'
 if(!count)return note(t('Ingen betalte ordrer i perioden.','No paid orders in this period.','در این بازه سفارش پرداخت‌شده‌ای وجود ندارد.'))
 const unavailable=()=>note(t('Salgsutvikling utilgjengelig.','Sales trend unavailable.','روند فروش در دسترس نیست.'))
 if(!Array.isArray(s.trend)||!validDay(s.chartDate)||!salesValid(s.chartHour)||s.chartHour>23)return unavailable()
 const date=new Date(s.chartDate+'T12:00:00Z')
 const length=spanChoice==='day'?s.chartHour+1:spanChoice==='week'?(date.getUTCDay()+6)%7+1:date.getUTCDate()
 const bins=Array.from({length},(_,i)=>({title:bucketLabel(spanChoice,i,s.chartDate),net:0,orders:0}))
 for(const row of s.trend.filter(r=>r.span===spanChoice&&selected(r))){
   if(!salesValid(row.bucket)||!bins[row.bucket]||!salesValid(row.net)||!salesValid(row.orders))return unavailable()
   bins[row.bucket].net+=row.net;bins[row.bucket].orders+=row.orders
 }
 if(sumSales(bins,'net')!==net||sumSales(bins,'orders')!==count)return unavailable()
 const peak=Math.max(...bins.map(b=>b.net)), high=bins.findIndex(b=>b.net===peak)
 const at=saleFocus!==null&&saleFocus<length?saleFocus:high
 const label=t('Salg etter refusjoner','Sales after refunds','فروش پس از بازپرداخت')
 const names=bins.map(b=>[b.title,shiftMoney(b.net),salesCount(b.orders)])
 const axis=i=>spanChoice==='day'?bins[i].title:spanChoice==='week'?dayNames()[i]:bins[i].title
 return `<div class="sales-chart">
  <div class="plot" dir="ltr" style="--bins:${length}">
   <div class="bars" aria-hidden="true">${bins.map((b,i)=>`<i class="${i===at?'current ':''}${b.net?'':'flat'}" style="--h:${peak?(b.net*100/peak).toFixed(2):0}%"></i>`).join('')}</div>
   <input type="range" min="0" max="${length-1}" step="1" value="${at}" ${length===1?'disabled':''} class="probe" aria-label="${label}" aria-valuetext="${esc(names[at].join(', '))}" data-values="${esc(JSON.stringify(names))}">
  </div>
  <div class="axis" dir="ltr" aria-hidden="true"><span>${esc(axis(0))}</span>${length>=6?'<span>'+esc(axis(Math.floor((length-1)/2)))+'</span>':''}${length>1?'<span>'+esc(axis(length-1))+'</span>':''}</div>
  <div class="chart-detail">
   ${length>1?button('salesStep:-1',ic('prev',17),'chart-step','aria-label="'+t('Forrige','Previous','قبلی')+'"'+(!at?' disabled':'')):''}
   <div class="breakdown" aria-live="polite" aria-atomic="true">${names[at].map(v=>'<bdi>'+esc(v)+'</bdi>').join('')}</div>
   ${length>1?button('salesStep:1',ic('next',17),'chart-step','aria-label="'+t('Neste','Next','بعدی')+'"'+(at===length-1?' disabled':'')):''}
  </div>
 </div>`
}
document.addEventListener('input',e=>{
 const input=e.target
 if(!input.matches('.sales-chart .probe'))return
 const at=Number(input.value),values=JSON.parse(input.dataset.values)[at],chart=input.closest('.sales-chart')
 saleFocus=at
 chart.querySelectorAll('.chart-step').forEach(b=>b.disabled=b.dataset.do.endsWith(':-1')?!at:at===Number(input.max))
 input.setAttribute('aria-valuetext',values.join(', '))
 chart.querySelectorAll('.breakdown bdi').forEach((b,i)=>b.textContent=values[i])
 chart.querySelectorAll('.bars i').forEach((b,i)=>b.classList.toggle('current',i===at))
})
function shiftSales(){
 const w=shiftWords(),s=desk.stats
 if(!statsOK(s))return `<section class="revenue missing-sales" role="status">
  ${ic('revenue',28)}<h3>${salesUnavailable()}</h3>
  ${button('retryStats',t('Prøv igjen','Try again','تلاش دوباره'),'btn sun')}</section>`
 const rows=s.totals.filter(r=>r.span===spanChoice)
 const trucks=new Map(fleet(true).map(v=>[v.id,v.name]))
 for(const r of rows)if(!trucks.has(r.truck))trucks.set(r.truck,truckBy(r.truck)?.name||r.truck)
 if(salesTruck!=='both'&&!trucks.has(salesTruck))salesTruck='both'
 const selected=r=>salesTruck==='both'||r.truck===salesTruck
 const active=rows.filter(selected),orders=sumSales(active,'orders'),net=sumSales(active,'net')
 const units=new Map()
 const haveItems=Array.isArray(s.items)&&s.items.every(x=>x.id&&x.title&&salesValid(x.units))
 if(haveItems)for(const x of s.items.filter(i=>i.span===spanChoice&&selected(i))){
   const record=units.get(x.id)||{title:x.title,count:0,id:x.id}
   record.count+=x.units;units.set(x.id,record)
 }
 const top=Array.from(units.values()).sort((a,b)=>b.count-a.count).slice(0,3)
 const period=[['day',w.today],['week',t('Denne uken','This week','این هفته')],['month',t('Denne måneden','This month','این ماه')]]
 const picker=(k,n)=>button('period:'+k,n,'period','aria-pressed="'+(k===spanChoice)+'"')
 const total=sumSales(rows,'net'),truckTitle=trucks.get(salesTruck)||allTrucksLabel()
 return `<section class="revenue">
 <div class="stat-head"><h3>${w.sales}</h3><small>${t('Norsk tid','Oslo time','به وقت اسلو')}</small></div>
 <div class="periods">${period.map(([k,n])=>picker(k,n)).join('')}</div>
 <div class="revenue-total">
  <small><bdi>${esc(truckTitle)}</bdi> · ${t('etter refusjoner','after refunds','پس از بازپرداخت')}</small>
  <strong><bdi>${shiftMoney(net)}</bdi></strong>
  <span>${salesCount(orders)} · ${t('Refundert','Refunds','بازپرداخت')} <bdi>${shiftMoney(sumSales(active,'refunded'))}</bdi></span>
 </div>
 ${salesChart(s,selected,net,orders)}
 <div class="stat-head"><h4>${t('Salg per vogn','Sales by truck','فروش هر ماشین')}</h4><small>${t('Ordrer · NOK','Orders · NOK','سفارش · کرون')}</small></div>
 <div class="totals truck-totals">${[['both',allTrucksLabel()],...trucks].map(([id,name])=>{
   const line=id==='both'?rows:rows.filter(r=>r.truck===id)
   const amount=sumSales(line,'net'),fill=total?100*amount/total:0
   const paint=id==='both'||!truckBy(id)?'#24231f':currentPaint(id)
   return button('tallyTruck:'+id,`<i style="--paint:${paint}"></i><bdi>${esc(name)}</bdi>
    <small>${shiftNumber(sumSales(line,'orders'))}</small><b><bdi>${shiftMoney(amount)}</bdi></b>
    <span class="track"><i style="--paint:${paint};width:${fill.toFixed(2)}%"></i></span>`,'sale-truck','aria-pressed="'+(salesTruck===id)+'"')
 }).join('')}</div>
 <div class="best-items"><h4>${t('Mest solgt','Top dishes','پرفروش‌ترین‌ها')}</h4>
 ${top.length?top.map((x,i)=>{
   const dish=config.menu.find(m=>m.id===x.id)
   return `<div><span>${shiftNumber(i+1)}</span>${dish?photo(dish):''}<bdi>${esc(x.title)}</bdi><b>× ${shiftNumber(x.count)}</b></div>`
 }).join(''):`<p>${!haveItems?t('Rettstall utilgjengelige.','Dish data unavailable.','آمار غذاها در دسترس نیست.'):t('Ingen solgte retter i perioden.','No dishes sold in this period.','در این بازه غذایی فروخته نشده است.')}</p>`}
 </div></section>`
}
function salesPanel(){
 return '<div class="shift-sales" tabindex="-1">'+shiftSales()+'</div>'
}
function researchUpdate(){
 const state=desk.stats?.research
 if(!state)return ''
 const w=reportWords(),last=state.latest
 const overdue=last&&Date.now()-Date.parse(last.received)>4*86400000
 const heading=overdue?w.stale:last?w.recent+' · '+reportTime(last.received):w.waiting
 const count=Number.isInteger(state.added)?w.week+' · '+w.added+' '+shiftNumber(state.added)+' · '+w.updated+' '+shiftNumber(state.updated):w.results+' '+shiftNumber(last?.accepted||0)
 const detail=last?[count,
   last.skipped?w.skip+' '+shiftNumber(last.skipped):''].filter(Boolean):[]
 if(state.pending)detail.push(researchQueueLabel()+' '+shiftNumber(state.pending))
 return button('shiftReports',`<span class="research-logo" dir="ltr">Grok</span>
  <span><b>${heading}</b>${detail.length?'<small>'+detail.join(' · ')+'</small>':''}</span>${ic('next',17)}`,
  'shift-reports'+(overdue||last?.skipped?' needs-review':''))
}
function overview(){
 return `<div class="shift-grid">
  <div class="shift-left"><div class="shift-now">${shiftSummary()}</div>${shiftFleet()}${comingUp()}<div class="shift-research">${researchUpdate()}</div>
   <div class="easy-edits">
   ${button('voiceType',ic('mic',18)+t('Skriv kommando','Type command','نوشتن دستور'),'textlink')}
   ${button('history',ic('undo',18)+shiftWords().history,'textlink')}
   </div>
  </div>
  ${salesPanel()}
 </div>`
}
function redrawSales(summary=false){
 const box=$('.shift-sales')
 if(!box)return
 const focus=document.activeElement,command=focus?.dataset.do
 const area=focus?.closest('.shift-sales,.shift-now')
 if(summary&&$('.shift-now')){
   $('.shift-now').innerHTML=shiftSummary()
   refreshStations()
 }
 const research=$('.shift-research')
 if(summary&&research){
   const next=researchUpdate()
   if(research.dataset.value!==next&&!research.contains(focus)){
     research.innerHTML=next
     research.dataset.value=next
   }
 }
 box.innerHTML=shiftSales()
 if(area&&command)area.querySelector('[data-do="'+CSS.escape(command)+'"]')?.focus({preventScroll:true})
 if(focus?.matches('.probe'))box.querySelector('.probe')?.focus({preventScroll:true})
}
async function refreshShift(){
 if(section==='markets'&&typeof refreshReports==='function')return refreshReports()
 if(active!=='manage'||!role||!['overview','finance'].includes(section)||(sheet.open&&!$('#pickup-log'))||loadingShift||Date.now()-lastStats<4800)return
 loadingShift=true;lastStats=Date.now()
 const before=desk,run=viewKey,page=section
 try{
   // An overnight service can cross midnight without a menu revision.
   // Refresh the date, bookings and deadlines together on the next idle read.
   if(page==='overview'&&!sheet.open&&!deskTransition&&$('.shift-date')?.dataset.day!==today())return await manage()
   const stats=await rpc('shift',{overview:page==='overview'}).catch(()=>null)
   if(run!==viewKey||desk!==before||section!==page||!role||(sheet.open&&!$('#pickup-log'))||$('.probe:active'))return
   if(page==='overview'&&stats&&!sheet.open&&!deskTransition&&
      (stats.research?.latest?.received||'')!==(desk.stats?.research?.latest?.received||'')){
     // A fresh report may change which deadline the operator should check.
     return await manage()
   }
   if(JSON.stringify(stats)!==JSON.stringify(desk.stats)){
     if(stats?.chartDate!==desk.stats?.chartDate)saleFocus=null
     desk.stats=stats;redrawSales(true);window.refreshPickupRows?.()
   }
 }finally{loadingShift=false}
}
Object.assign(ops,{
 plannedMarket:async id=>{
   if(!await openDesk('markets')||!marketRoom())return
   if(findMarket(id))return marketDetails(id)
   say(t('Markedet finnes ikke lenger.','This event is no longer listed.','این رویداد دیگر در فهرست نیست.'))
 },
 shiftReports:async()=>{
   await openDesk('markets')
   if(marketRoom()&&$('.atlas'))return showReports()
 },
 quickEdit:()=>shiftTools(true),moreTools:()=>shiftTools(false),
 seeSales:()=>{spanChoice='day';salesTruck='both';saleFocus=null;redrawSales();$('.shift-sales').focus({preventScroll:true});$('.shift-sales').scrollIntoView({block:'start'})},
 salesStep:step=>{
   const input=$('.probe')
   if(!input||input.disabled)return
   input.value=String(+input.value+Number(step))
   input.dispatchEvent(new Event('input',{bubbles:true}))
 },
 retryStats:()=>{lastStats=0;return refreshShift()},
 period:key=>{spanChoice=key;saleFocus=null;redrawSales()},
 tallyTruck:key=>{salesTruck=key;saleFocus=null;redrawSales()}
})

// Truck details use the same compact photo pipeline as menu items.
function shiftFields(v){
 const open=!config.pause.includes(v.id)
 return `<div class="truck-photo">
 <label class="pick-photo">${ic('camera',18)}${t('Velg bilde','Choose photo','انتخاب عکس')}
  <input type="file" id="truck-file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"></label>
  <button type="button" id="reset-truck-photo" ${v.image?'':'hidden'}>${ic('undo',17)}${t('Original','Original','تصویر اولیه')}</button>
  <small role="status" id="truck-photo-status"></small></div>
 <label class="open-switch">${t('Åpen for bestillinger','Open for orders','باز برای سفارش')}<input type="checkbox" name="open" role="switch" ${open?'checked':''}></label>
 <label class="checkline"><input type="checkbox" name="scheduled" ${v.hours?'checked':''}>${t('Bruk faste åpningstider','Use weekly hours','ساعات کاری هفتگی')}</label>
 <div class="shift-hours" ${v.hours?'':'hidden'}>
 <small>${t('Norsk tid · slutt før start betyr neste dag.','Oslo time · earlier closing times are next day.','به وقت اسلو · اگر پایان زودتر باشد، یعنی روز بعد.')}</small>
 ${weekdays.map((k,i)=>{
   const h=v.hours?.[k],d=dayNames()[i]
   return `<div class="hour-row"><label><input type="checkbox" name="on-${k}" ${h?'checked':''}>${d}</label>
    <input type="time" dir="ltr" name="from-${k}" aria-label="${d} ${t('fra','opens','شروع')}" value="${esc(h?.[0]||'11:00')}">
    <input type="time" dir="ltr" name="to-${k}" aria-label="${d} ${t('til','closes','پایان')}" value="${esc(h?.[1]||'20:00')}"></div>`
 }).join('')}
  <label class="checkline"><input type="checkbox" name="unscheduled" ${v.hours?.manual?'checked':''}>${t('La åpen-bryteren styre dager uten klokkeslett','Keep manual opening on days without hours','در روزهای بدون ساعت، کلید باز و بسته تعیین‌کننده باشد')}</label></div>`
}
function setupVehicle(v){
 let image=isDishImage(v.image)?v.image:'',busy=false
 const form=$('#truckform'),input=$('#truck-file'),clear=$('#reset-truck-photo'),submit=form.querySelector('button:not([type=button])')
 function preview(){
   $('#paint-preview').innerHTML=image?'<img alt="" src="'+image+'">':truckIcon(form.elements.paint.value||v.paint)
   clear.hidden=!image
   $('.shift-hours').hidden=!form.elements.scheduled.checked
 }
 clear.onclick=()=>{image='';preview()}
 input.onchange=async()=>{
   const file=input.files?.[0];if(!file||busy)return
   busy=input.disabled=clear.disabled=submit.disabled=true
   const status=$('#truck-photo-status')
   status.textContent=t('Klargjør …','Preparing…','در حال آماده‌سازی…')
   try{image=await preparePhoto(file);status.textContent='';preview()}
   catch{status.textContent=pictureError()}
   finally{busy=input.disabled=clear.disabled=submit.disabled=false;input.value=''}
 }
 form.onchange=preview;preview()
 return (next,d)=>{
   if(busy)throw problem(pictureError())
   if(image)next.image=image;else delete next.image
   delete next.hours
   if(d.scheduled){
     next.hours={}
     for(const k of weekdays)if(d['on-'+k]){
       const a=d['from-'+k],b=d['to-'+k]
       if(!a||!b||a===b)throw problem(t('Sjekk start og slutt.','Check start and end times.','ساعت شروع و پایان را بررسی کنید.'))
       next.hours[k]=[a,b]
     }
     if(d.unscheduled)next.hours.manual=true
     if(!Object.keys(next.hours).length)throw problem(t('Velg minst én dag.','Choose at least one day.','حداقل یک روز را انتخاب کنید.'))
   }
   return d.open?config.pause.filter(id=>id!==next.id):[...new Set([...config.pause,next.id])]
 }
}

const copyLabels=()=>({order:orderLabelDefault(),intro:t('Tekst ved vognvalg','Truck selection intro','معرفی فهرست ماشین‌ها'),pickup:t('Henteinstruks','Pickup instructions','راهنمای تحویل')})
function webCopy(){
 const fields=copyLabels()
 modal(`<h3>${shiftWords().text}</h3>
 <form id="web-copy">${Object.keys(fields).map(k=>`<fieldset><legend>${fields[k]}</legend>${['nb','en','fa'].map((l,i)=>field(['Norsk','English','فارسی'][i],k+'-'+l,'text',config.copy?.[k]?.[l]||'',false,'dir="auto" maxlength="'+(k==='order'?24:160)+'"')).join('')}</fieldset>`).join('')}
 ${submitButton(txtSave())}</form>`,'sheetbody')
 formHandler('#web-copy',async d=>{
   const copy={}
   for(const k of Object.keys(fields))for(const l of ['nb','en','fa']){
     const s=d[k+'-'+l].trim()
     if(s)(copy[k]??={})[l]=s
   }
   await changeCfg({...config,copy});close()
 })
}

function editHistoryLabel(f){
 const title=f.area==='menu'?itemBy(f.id)?.title:f.area==='trucks'?truckBy(f.id)?.name:null
 const field=({title:t('Navn','Name','نام'),name:t('Navn','Name','نام'),hours:t('Åpningstider','Hours','ساعت کار'),category:t('Kategori','Category','دسته'),
   price:t('Pris','Price','قیمت'),image:t('Bilde','Photo','عکس'),pause:t('Åpent / stengt','Open / closed','باز یا بسته'),
   location:t('Hentested','Pickup point','محل تحویل'),sold:t('Utsolgt','Sold out','تمام شده'),copy:shiftWords().text,
   order:t('Rekkefølge','Order','ترتیب'),eta:t('Ventetid','Wait time','زمان انتظار'),stops:titleSet().markets,
   '*':f.area==='menu'?titleSet().menu:titleSet().trucks})[f.field]||f.field
 const name=[title,field].filter(Boolean).join(' · ')
 if(!('after' in f))return name
 const values=(a,b,show=x=>x)=>[a,b].map(x=>show(x)||'—').join(lang==='fa'?' ← ':' → ')
 let detail=''
 if(f.field==='hours')detail=weekdays.map((d,i)=>{
    const before=f.before?.[d]?.join('–'),after=f.after?.[d]?.join('–')
    return before===after?'':dayNames()[i]+' '+values(before,after)
 }).filter(Boolean).join(' · ')
 else if(f.field==='copy')detail=Object.keys(copyLabels()).flatMap(k=>['nb','en','fa'].map(l=>{
    const a=f.before?.[k]?.[l],b=f.after?.[k]?.[l]
    return a===b?'':copyLabels()[k]+' ('+l.toUpperCase()+') '+values(a,b)
 })).filter(Boolean).join(' · ')
 else if(f.field==='pause')detail=values(f.before,f.after,x=>x?.map(truckName).join(', '))
 else if(f.field==='sold')detail=values(f.before,f.after,x=>x?sold():t('Tilgjengelig','Available','موجود'))
 else if(f.field==='price')detail=values(f.before,f.after,x=>x==null?'':money(x))
 else if(['draft','hidden'].includes(f.field))detail=values(f.before,f.after,x=>x?t('Skjult','Hidden','پنهان'):t('Synlig','Visible','نمایان'))
 else detail=values(f.before,f.after)
 return [name,detail].filter(Boolean).join(' · ')
}
async function showEdits(before){
 const history=await rpc('history',before?{before:+before}:{})
 if(active!=='manage'||!role)return
 const source={voice:t('Tale','Voice','صدا'),manual:shiftWords().edit,undo:t('Angret','Reversed','برگردانده شد'),kitchen:orderMode(),schedule:titleSet().markets}
 modal(`<h3>${shiftWords().history}</h3><div class="edit-history">${history.map(h=>`<article><div><small>${source[h.origin]} · ${new Date(h.edited).toLocaleString(locale(),{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Oslo'})}</small>
  <b dir="auto">${esc([...new Set(h.fields.map(editHistoryLabel))].join(' · '))}</b></div>
  ${h.undone?ic('check'):button('revert:'+h.rev,ic('undo',16)+t('Angre','Undo','برگردان'),'pill')}</article>`).join('')||empty(t('Ingen endringer ennå','No edits yet','هنوز تغییری ثبت نشده'))}</div>
 ${history.length===40?button('history:'+history.at(-1).rev,t('Eldre endringer','Older edits','تغییرات قدیمی‌تر'),'btn full'):''}
 ${before?button('history',t('Siste endringer','Latest edits','تغییرات اخیر'),'textlink'):''}`,'sheetbody')
}
async function revertEdit(target,_,b){
 if(b.disabled)return
 b.disabled=true
 try{
   await rpc('undoConfig',{target:+target,rev})
   close();await catalog();await manage();say(t('Endringen er angret','Edit undone','تغییر برگردانده شد'))
 }catch(e){throw problem(['conflict','refresh','stale','active'].includes(e.message)?t('Nyere endringer eller en aktiv ordre må sjekkes først.','Check new edits or an active order first.','ابتدا تغییرات جدید یا سفارش فعال را بررسی کنید.'):errorMsg())}
 finally{b.disabled=false}
}
Object.assign(ops,{webCopy,history:showEdits,revert:revertEdit})

// Pointer capture makes the same grab handle work with touch, pen and mouse.
// A tap opens accessible move controls. The list is persisted only on release.
function shiftHandle(p){
 return button('arrange:'+p.id,ic('grip',21),'grab','aria-label="'+t('Flytt','Move','جابجایی')+' '+esc(nameOf(p))+'"')
}
let dragItem=null,skipTapUntil=0
async function placeDish(id,relative,after){
 if(!id||!relative||id===relative)return
 const menu=config.menu.slice(),a=menu.find(m=>m.id===id),b=menu.find(m=>m.id===relative)
 if(!a||a.truck!==b?.truck)return
 menu.splice(menu.indexOf(a),1)
 menu.splice(menu.indexOf(b)+Number(after),0,a)
 await changeCfg({...config,menu})
}
function arrangeDish(id){
 if(performance.now()<skipTapUntil)return
 const p=itemBy(id),rows=config.menu.filter(m=>m.truck===p.truck&&!m.hidden),i=rows.indexOf(p)
 modal(`<h3>${esc(nameOf(p))}</h3><div class="shift-tools">${[[-1,t('Flytt opp','Move up','بالا')],[1,t('Flytt ned','Move down','پایین')]].map(([dir,title])=>button('moveDish:'+id+':'+dir,title,'shift-tool',rows[i+dir]?'':'disabled')).join('')}</div>`,'sheetbody')
}
Object.assign(ops,{arrange:arrangeDish,moveDish:async(id,dir)=>{
 const p=itemBy(id),rows=config.menu.filter(m=>m.truck===p.truck&&!m.hidden),i=rows.indexOf(p)
 await placeDish(id,rows[i+Number(dir)]?.id,dir==='1');close()
}})
document.addEventListener('pointerdown',e=>{
 const handle=e.target.closest('.grab')
 if(active!=='manage'||!handle||dragItem||e.button!==0)return
 const row=handle.closest('[data-dish]')
 handle.setPointerCapture(e.pointerId)
 dragItem={pointer:e.pointerId,row,id:row.dataset.dish,start:e.clientY,rev}
})
document.addEventListener('pointermove',e=>{
 const drag=dragItem
 if(!drag||drag.pointer!==e.pointerId||Math.abs(e.clientY-drag.start)<5&&!drag.moved)return
 drag.moved=true;drag.row.classList.add('dragging')
 if(e.clientY<82)scrollBy(0,-12)
 if(e.clientY>innerHeight-96)scrollBy(0,12)
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-dish]')
 drag.target?.classList.remove('insert-above','insert-below')
 drag.target=null
 if(!target||target===drag.row||target.dataset.truck!==drag.row.dataset.truck)return
 const r=target.getBoundingClientRect()
 drag.after=e.clientY>r.top+r.height/2
 target.classList.add(drag.after?'insert-below':'insert-above')
 drag.target=target
})
async function releaseDish(e){
 const drag=dragItem
 if(!drag||e.pointerId!==drag.pointer)return
 dragItem=null
 drag.row.classList.remove('dragging')
 drag.target?.classList.remove('insert-above','insert-below')
 if(!drag.moved)return
 skipTapUntil=performance.now()+400
 if(e.type!=='pointerup'||!drag.target||rev!==drag.rev||!role||section!=='menu')return
 try{await placeDish(drag.id,drag.target.dataset.dish,drag.after)}
 catch{say(stale())}
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,releaseDish)
