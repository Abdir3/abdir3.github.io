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
 const titles=titleSet(), w=shiftWords()
 const day=new Intl.DateTimeFormat(locale(),{timeZone:'Europe/Oslo',weekday:'long',day:'numeric',month:'long'}).format(new Date())
 const tabs=Object.keys(shiftNav).map(k=>shiftButton(k,titles[k])).join('')
 return `<div class="workspace shift">
  <header class="shift-bar">${cocoMark()}<span class="shift-date">${esc(day)}</span>
   <div class="shift-person">${langSelect()}${button('logout',ic('exit',19),'shift-signout','aria-label="'+t('Logg ut','Sign out','خروج')+'"')}</div>
  </header>
  <nav class="desknav shift-nav" aria-label="${management()}">${tabs}${button('moreTools',ic('more')+'<span>'+w.more+'</span>','shift-tab more-tools'+(!Object.keys(shiftNav).slice(0,4).includes(section)?' chosen':''))}</nav>
  <div class="shift-content">
   <header class="shift-title">
    <h2>${titles[section]}</h2>
    <div>${button('voice',ic('mic',23),'shift-mic','aria-label="'+t('Snakk','Speak','دستور صوتی')+'"')+button('mode',ic('screen',20)+orderMode(),'shift-mode')}</div>
   </header>
   <div id="panel">${panel()}</div>
  </div>
 </div>`
}
function shiftTools(edit=false){
 const titles=titleSet(),w=shiftWords()
 const list=edit?['trucks','menu','markets']:['trucks','bookings','qr','settings']
 const tool=(key,icon,name)=>button(key,ic(icon)+'<b>'+name+'</b>'+ic('next',16),'shift-tool')
 modal(`<h3>${edit?w.edit:w.more}</h3><div class="shift-tools">${list.map(k=>tool('section:'+k,shiftNav[k],titles[k])).join('')}
 ${tool('salesCheck','check',salesCheckLabel())}${tool('webCopy','edittext',w.text)}${tool('history','undo',w.history)}${tool('voiceType','mic',t('Skriv kommando','Type command','نوشتن دستور'))}</div>`,'sheetbody')
}
const salesCheckLabel=()=>t('Sjekk nettbestilling','Check online ordering','بررسی سفارش آنلاین')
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
 const orders=t('Nettbestilling er åpen','Taking online orders','سفارش آنلاین باز است')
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
 ${check('stripe',service.online,'Stripe',service.online?t('Betaling er aktivert','Payments enabled','پرداخت فعال است'):t('Må aktiveres av eier','Owner setup needed','مالک باید پرداخت را فعال کند'))}
  <div class="opening-foot"><small>${service.sms?t('SMS er konfigurert','SMS configured','پیامک تنظیم شده است'):t('SMS er av · kunden kan følge ordren på nett.','SMS is off · customers can track online.','پیامک خاموش است. مشتری می‌تواند سفارش را آنلاین پیگیری کند.')}</small>
   ${button('salesCheck:'+v.id,t('Oppdater','Refresh','تازه‌سازی'),'pill')}</div>
  </div>`,'sheetbody opening-sheet')
 $('#opening-list select').onchange=e=>checkOrdering(e.target.value)
}
Object.assign(ops,{
 salesCheck:checkOrdering,
 checkMenu:id=>{close();menuTruck=id;section='menu';scrollTo(0,0);return manage()}
})
const asDay=x=>new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',calendar:'gregory',timeZone:'Europe/Oslo'}).format(new Date(x+'T12:00:00Z'))
const validDay=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))
const timeLeft=x=>Math.round((Date.parse(x)-Date.parse(today()))/86400000)
const deadlineColor=n=>n<0?'past':n<7?'urgent':n<30?'soon':'later'
function daysLabel(n){
 return n===0?shiftWords().today:n===1?t('I morgen','Tomorrow','فردا'):n<0?t('Frist ute','Closed','گذشته'):String(n)+' '+t('dager','days','روز')
}
function plannedMarkets(){
 return [...records('market'),...records('booking')].map(r=>r.data).filter(d=>d.status==='confirmed'&&validDay(d.date)&&(d.end||d.date)>=today()).sort((a,b)=>a.date.localeCompare(b.date))
}
function todaysStop(v){
 return plannedMarkets().find(d=>d.date<=today()&&(!d.truck||d.truck===v.id||d.truck==='both'))
}
function shiftFleet(){
 const rows=fleet(true),words=shiftWords()
 return `<section class="where"><div class="shift-row"><h3>${t('Vognene i dag','Trucks today','امروز کجا هستیم؟')}</h3>
  ${button('quickEdit',ic('edit',17)+words.edit,'edit-shift')}</div>
  <div class="where-list">${rows.map(v=>{
    const event=todaysStop(v),place=event?.location||v.location
    const enabled=!!dishesFor(v.id).some(d=>!d.sold)&&!config.pause.includes(v.id)&&(!service.open||service.open.includes(v.id))
    const accepting=enabled&&service.selling?.includes(v.id)&&online
    const status=!enabled?t('Stengt','Closed','بسته'):accepting?t('Åpent','Open','باز'):service.demo?t('Demo','Demo','نمایشی'):t('Nett stengt','Online closed','سفارش بسته')
    const name=event?.title||event?.event
    return button('truckEdit:'+v.id,`<span class="where-van" style="--paint:${currentPaint(v.id)}">${miniature(v.id)}</span>
     <span class="where-place"><bdi>${esc(v.name)}</bdi><small title="${esc(place)}">${esc([name,place].filter(Boolean).join(' · ')||t('Velg hentested','Set pickup point','محل تحویل را انتخاب کنید'))}</small></span>
     <span class="shift-state ${accepting?'live':enabled?'waiting':''}">${status}</span>`,'where-truck')
  }).join('')||button('truckEdit:new',addTruckLabel(),'pill')}</div>
 </section>`
}
function comingUp(){
 const events=plannedMarkets().filter(d=>d.date>today()).slice(0,2)
 const deadlines=opportunities().map(r=>r.data).filter(d=>validDay(d.deadline)&&d.verified===true&&d.deadline>=today()&&['plan','apply'].includes(d.status)).sort((a,b)=>a.deadline.localeCompare(b.deadline))
 const first=deadlines[0],left=first?timeLeft(first.deadline):0
 return `<div class="coming">
 ${button('section:markets',ic('calendar',19)+`<span><small>${t('Neste marked','Next market','بازار بعدی')}</small><b>${events.length?events.map(d=>esc(d.title||d.event)+' · '+asDay(d.date)).join('<br>'):t('Ingen bookinger ennå','No upcoming bookings','هنوز رزروی ندارید')}</b></span>`,'upcoming')}
 ${button('section:markets',ic('clock',19)+`<span><small>${t('Neste søknadsfrist','Next deadline','مهلت بعدی')}</small><b>${first?esc(first.title)+' · '+asDay(first.deadline):t('Ingen bekreftet frist','No confirmed deadline','مهلتی تأیید نشده')}</b></span>${first?'<em class="due '+deadlineColor(left)+'">'+daysLabel(left)+'</em>':''}`,'upcoming')}
 </div>`
}
function shiftSales(){
 const w=shiftWords(),stats=desk.stats||{totals:[],items:[],active:queue.length,late:0}
 const rows=stats.totals.filter(r=>r.span===spanChoice)
 if(salesTruck!=='both'&&!fleet(true).some(v=>v.id===salesTruck))salesTruck='both'
 const selected=r=>salesTruck==='both'||r.truck===salesTruck
 const sum=(a,k)=>a.reduce((n,r)=>n+Number(r[k]),0)
 const active=rows.filter(selected),orders=sum(active,'orders')
 const units=new Map()
 for(const x of stats.items.filter(i=>i.span===spanChoice&&selected(i))){
   const record=units.get(x.id)||{title:x.title,count:0}
   record.count+=+x.units;units.set(x.id,record)
 }
 const top=Array.from(units.values()).sort((a,b)=>b.count-a.count).slice(0,3)
 const period=[['day',w.today],['week',t('Denne uken','This week','این هفته')],['month',t('Denne måneden','This month','این ماه')]]
 const amount=n=>money(n/100,'NOK')
 const count=Number(stats.active)||0
 const picker=(k,n)=>button('period:'+k,n,'period','aria-pressed="'+(k===spanChoice)+'"')
 return `<section class="revenue">
 <div class="periods">${period.map(([k,n])=>picker(k,n)).join('')}</div>
 <div class="revenue-total">
  <small>${t('Salg etter refusjoner','Sales after refunds','فروش پس از بازپرداخت')}</small>
  <strong dir="auto">${amount(sum(active,'net'))}</strong>
  <span>${orders.toLocaleString(locale())} ${t(orders===1?'ordre':'ordrer',orders===1?'order':'orders','سفارش')} · ${t('Refundert','Refunds','بازپرداخت')} ${amount(sum(active,'refunded'))}</span>
 </div>
 <div class="totals truck-totals">${[['both',allTrucksLabel()],...fleet(true).map(v=>[v.id,v.name])].map(([id,name])=>{
   const line=id==='both'?rows:rows.filter(r=>r.truck===id)
   return button('tallyTruck:'+id,`<i style="--paint:${id==='both'?'#272620':currentPaint(id)}"></i><bdi>${esc(name)}</bdi><small>${sum(line,'orders')}</small><b>${amount(sum(line,'net'))}</b>`,'sale-truck','aria-pressed="'+(salesTruck===id)+'"')
 }).join('')}</div>
 <div class="best-items"><h4>${t('Mest solgt','Top items','پرفروش‌ترین‌ها')}</h4>
 ${top.length?top.map((x,i)=>`<div><span>${i+1}</span><bdi>${esc(x.title)}</bdi><b>${x.count.toLocaleString(locale())}</b></div>`).join(''):`<p>${t('Her vises de tre mest solgte rettene.','Your three top sellers will appear here.','سه غذای پرفروش اینجا نمایش داده می‌شوند.')}</p>`}
 </div></section>
 <div class="shift-now">
 ${button('mode',`<i></i><strong>${count}</strong><span>${t('I kø nå','Live orders','سفارش فعال')}</span>${stats.late?'<b>'+stats.late+' '+t('forsinket','late','با تأخیر')+'</b>':''}${ic('next',17)}`,'live-queue')}
 ${stats.requests?button('section:bookings',ic('calendar',18)+'<b>'+stats.requests+'</b>'+t(stats.requests===1?'ny booking':'nye bookinger',stats.requests===1?'new request':'new requests','درخواست جدید'),'open-requests'):''}
 </div>`
}

function overview(){
 return `<div class="shift-grid">
  <div class="shift-left">${shiftFleet()}${comingUp()}
   <div class="easy-edits">
   ${button('voiceType',ic('mic',18)+t('Skriv kommando','Type command','نوشتن دستور'),'textlink')}
   ${button('history',ic('undo',18)+shiftWords().history,'textlink')}
   </div>
  </div>
  <div class="shift-sales">${shiftSales()}</div>
 </div>`
}
function redrawSales(){
 const box=$('.shift-sales')
 if(!box)return
 const focus=document.activeElement?.dataset.do
 box.innerHTML=shiftSales()
 if(focus)box.querySelector('[data-do="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
}
async function refreshShift(){
 if(active!=='manage'||!role||section!=='overview'||sheet.open||loadingShift||Date.now()-lastStats<4800)return
 loadingShift=true;lastStats=Date.now()
 const before=desk,run=viewKey
 try{
   const stats=await rpc('shift')
   if(run!==viewKey||desk!==before||section!=='overview'||!role||sheet.open)return
   if(JSON.stringify(stats)!==JSON.stringify(desk.stats)){desk.stats=stats;redrawSales()}
 }finally{loadingShift=false}
}
Object.assign(ops,{
 quickEdit:()=>shiftTools(true),moreTools:()=>shiftTools(false),
 period:key=>{spanChoice=key;redrawSales()},tallyTruck:key=>{salesTruck=key;redrawSales()}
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
