let section='overview',financeCur='NOK',financialTruck='both',filterPeriod='all',isListening=false,sr,voiceLang=get('voiceLang','fa-IR'),googleReady=false;
const titleSet=()=>({overview:t('Oversikt','Overview','مرور'),menu:t('Meny','Menu','منو'),trucks:t('Vogner','Trucks','ماشین‌ها'),markets:t('Markeder','Markets','بازارها'),bookings:t('Booking','Bookings','رزروها'),finance:t('Økonomi','Finance','مالی'),qr:t('QR-koder','QR codes','کد QR'),settings:t('Innstillinger','Settings','تنظیمات')});
const orderMode=()=>t('Ordremodus','Order Mode','حالت سفارش');
const txtSave=()=>t('Lagre','Save','ذخیره');
const records=type=>desk.records.filter(r=>r.kind===type&&!r.data.archived);
const problem=m=>Object.assign(Error(m),{friendly:m});
const stale=()=>t('Noe ble endret. Oppdater siden og prøv igjen.','Something changed. Refresh and try again.','اطلاعات تغییر کرد. صفحه را تازه کنید.');
const linksBar=()=>`<div class="wrap bar">${logo()}<div class="tools">${langSelect()}<a href="#home">${iconBtn('home','close',t('Tilbake','Close','بازگشت'))}</a></div></div>`;
function login(){
 staffModule('shift.css').catch(()=>{})
 app.innerHTML=`<div class="crew">
 <div class="shift-bar">${cocoMark()}<div class="shift-person">${langSelect()}${iconBtn('home','close',t('Tilbake','Close','بازگشت'),'shift-signout')}</div></div>
 <div class="receipt login">
 <div class="crew-scene" dir="ltr" aria-hidden="true">${cocoScript()}${miniature(fleet(true)[0]?.id||'taco')}</div>
 <div class="crew-login"><h2>${management()}</h2>
 <p>${t('Tilgang for inviterte medarbeidere.','Access for invited staff.','ورود ویژه کارکنان دعوت‌شده.')}</p>
 ${googleReady?button('google',t('Logg inn med Google','Sign in with Google','ورود با گوگل')+ic('next',20),'btn dark full'):`<p>${t('Google-innlogging er ikke aktivert ennå.','Google sign-in is not connected yet.','ورود با گوگل هنوز فعال نیست.')}</p>`}
 <a class="textlink" href="personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a></div></div></div>`
}
const siteBase=()=>site.sandbox?location.origin+location.pathname:location.origin+location.pathname.replace(/\/index\.html$/,'/').replace(/\/?$/,'/');
async function pkce(){
 const verifier=uid()+uid()
 sessionStorage.setItem('coco.pkce',JSON.stringify({verifier,at:Date.now(),kitchen:history.state?.staffNext==='kitchen'}))
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))
 return btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_')
}
async function signInCheck(){
 const url=new URL(location.href),code=url.searchParams.get('code')
 const denied=url.searchParams.has('error')||new URLSearchParams(url.hash.slice(1)).has('error')
 if(!code&&!denied)return
 history.replaceState(null,'',siteBase()+'#manage')
 chooseLanguage('manage')
 try{
   const state=sessionStorage.getItem('coco.pkce')
   sessionStorage.removeItem('coco.pkce')
   if(denied)return say(t('Innlogging avbrutt','Sign-in cancelled','ورود لغو شد'))
   const flow=JSON.parse(state)
   if(!flow?.verifier||!(Date.now()-flow.at<600000))throw Error('expired')
   const s=await auth('token?grant_type=pkce',{auth_code:code,code_verifier:flow.verifier})
   setSession(s)
   if(flow.kitchen===true)history.replaceState(null,'',siteBase()+'#kitchen')
 }catch{say(t('Lenken er utløpt eller feil nettleser.','Link expired or opened in another browser.','لینک منقضی شده یا مرورگر متفاوت است.'))}
}
async function staffModule(file){
  const src='./'+file
  if(!window.cocoModules)window.cocoModules=new Map()
  const modules=window.cocoModules
  if(modules.has(src))return modules.get(src)
  const load=new Promise((resolve,reject)=>{
    const css=file.endsWith('.css'),tag=document.createElement(css?'link':'script')
    if(css){tag.rel='stylesheet';tag.href=src}else tag.src=src
    tag.onload=resolve
    tag.onerror=()=>{modules.delete(src);tag.remove();reject(Error('module'))}
    document.head.append(tag)
  })
  modules.set(src,load);return load
}
const deskQuery=page=>({section:page,overview:page==='overview',marketIndex:page==='markets',finance:page==='finance',...(page==='finance'?{filter:bookFilter()}:{})})
let deskRun=0,deskTransition=null
async function manage(page=section,filter){
 if(!role){login();return}
 if(role==='kitchen')return go('kitchen')
 const run=++deskRun,view=viewKey,from=section
 const [next]=await Promise.all([rpc('desk',deskQuery(page)),staffModule('shift.js'),staffModule('shift.css'),staffModule('voice.js'),staffModule('markets.js'),staffModule('markets.css'),...(page==='markets'?[staffModule('places.js'),staffModule('nordic.js'),staffModule('nordic.css')]:[])])
 if(active!=='manage'||!role||run!==deskRun||section!==from||view!==viewKey)return
 section=page
 if(page==='menu'&&filter!==undefined)menuTruck=filter
 if(next.stats)lastStats=Date.now()
 desk=next;queue=[];renderDesk()
 return true
}
// Keep the visible section and its data paired until the next one loads.
// A late response must never undo a newer tab selection or overwrite an edit.
async function openDesk(page,filter='both'){
 if(active!=='manage'||!role||!Object.hasOwn(titleSet(),page))return
 if(sheet.open)close()
 if(deskTransition?.page===page&&deskTransition.filter===filter)return
 const transition={page,filter},panel=$('#panel')
 deskTransition=transition
 if(panel){panel.inert=true;panel.setAttribute('aria-busy','true')}
 try{
   if(await manage(page,filter)){scrollTo({top:0,behavior:'instant'});return true}
 }catch(e){
   if(deskTransition===transition&&active==='manage'&&role)throw problem(t(
     'Kunne ikke åpne «'+titleSet()[page]+'». Prøv igjen.',
     'Could not open '+titleSet()[page]+'. Try again.',
     '«'+titleSet()[page]+'» باز نشد. دوباره تلاش کنید.'))
 }finally{
   if(deskTransition===transition){
     deskTransition=null
     if(panel){panel.inert=false;panel.removeAttribute('aria-busy')}
   }
 }
}
function renderDesk(){
 if(active!=='manage'||!role||typeof controlRoom!=='function')return
 disposeAtlas()
 app.innerHTML=controlRoom()
 if(section==='markets'){townSearch.bind();showMap()}
 if(section==='qr')makeQR()
 if(section==='settings')settingsForm()
}
const metrics=items=>`<div class="metrics">${items.map(([label,n])=>`<div><span>${label}</span><strong>${n}</strong></div>`).join('')}</div>`;
const empty=m=>`<div class="empty">${m}</div>`;
const statusMarket=()=>[['plan',t('Vurderes','Considering','در بررسی')],['apply',t('Søknad klar','Ready to apply','آماده درخواست')],['sent',t('Søkt','Applied','درخواست شد')],['confirmed',t('Bekreftet','Confirmed','تأیید شد')],['done',t('Fullført','Completed','انجام شد')],['declined',t('Avslått','Declined','رد شد')]];
const statusBooking=()=>[['new',t('Ny','New','جدید')],['quoted',t('Tilbud sendt','Quoted','پیشنهاد ارسال شد')],...statusMarket().slice(3)];

const newBookingLabel=()=>t('Ny booking','New booking','رزرو جدید')
function bookingPanel(){
 const items=records('booking'),pending=[],events=[],history=[],day=today()
 for(const row of items){
   const d=row.data
   if(d.status==='new')pending.push(row)
   else if(['done','declined'].includes(d.status)||(d.end||d.date)<day)history.push(row)
   else events.push(row)
 }
 const byDate=(a,b)=>(a.data.date||'').localeCompare(b.data.date||'')||(a.data.start||'').localeCompare(b.data.start||'')
 const line=({id,data:d})=>{
   const status=statusBooking().find(s=>s[0]===d.status)
   const guests=Number(d.guests)>0?shiftNumber(d.guests)+' '+t('gjester','guests','مهمان'):''
   const info=[d.truck&&truckName(d.truck),guests].filter(Boolean)
   const when=[d.date&&dateStr(d.date),d.start].filter(Boolean)
   return button('record:booking:'+id,`<span><span class="booking-meta"><bdi>${esc(when.join(' · '))}</bdi>
     ${status?`<small class="booking-${status[0]}">${status[1]}</small>`:''}</span>
     <strong dir="auto">${esc([d.event||d.title,d.location].filter(Boolean).join(' · '))}</strong>
     <span class="booking-info">${esc(info.join(' · '))}</span></span>${ic('next',18)}`,'booking-line')
 }
 const group=(list,title)=>list.length?`<section><h3>${title} <small>${shiftNumber(list.length)}</small></h3>
   ${list.sort(byDate).map(line).join('')}</section>`:''
 return `<div class="booking-inbox">
   <div class="booking-bar">${button('record:booking',ic('plus',18)+newBookingLabel(),'btn sun')}</div>
   ${group(pending,t('Nye forespørsler','New requests','درخواست‌های جدید'))}
   ${group(events,t('Kommende','Upcoming','پیش رو'))}
   ${!pending.length&&!events.length?`<div class="booking-empty">${ic('calendar',28)}<b>${t('Ingen kommende bookinger','No upcoming bookings','رزروی در پیش نیست')}</b>
     <span>${t('Nye forespørsler fra nettsiden vises her.','Requests from the website will appear here.','درخواست‌های تازهٔ سایت اینجا نمایش داده می‌شوند.')}</span></div>`:''}
   ${history.length?`<details><summary>${t('Tidligere og avsluttede','Past and closed','گذشته و بسته‌شده')} · ${shiftNumber(history.length)}</summary>
     ${history.sort(byDate).reverse().map(line).join('')}</details>`:''}
 </div>`
}
let menuTruck='both';
const draftLabel=()=>t('Utkast','Draft','پیش‌نویس');
const dishLabel=()=>t('Retter','Dishes','غذاها');
const viewMenu=()=>t('Forhåndsvis meny','Preview menu','پیش‌نمایش منو');
const addDishLabel=()=>t('Legg til rett','Add dish','افزودن غذا');
const addTruckLabel=()=>t('Legg til vogn','Add truck','افزودن ماشین');
const truckLabel=()=>t('Vogn','Truck','ماشین');
const removeTruckLabel=()=>t('Fjern vogn','Remove truck','حذف ماشین');
const activeDishes=id=>config.menu.filter(p=>!p.hidden&&p.truck===id);
const truckIcon=paint=>`<span class="truck-symbol" style="--paint:${paintColors[paint]||paintColors.aqua}" aria-hidden="true"><svg viewBox="0 0 76 50" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linejoin="round"><path fill="var(--paint)" d="M5 39V10Q5 5 11 5H46Q51 5 51 10V13H61L71 26V39Z"/><path fill="#fff7d7" d="M52 17H59L66 26H52ZM11 14H44V30H11Z"/><path fill="#ff4982" d="M9 10H46L48 19Q44 24 40 19Q36 24 32 19Q28 24 24 19Q20 24 16 19Q12 24 8 19Z"/><path d="M51 13V38"/><g fill="#fff"><circle cx="18" cy="39" r="7"/><circle cx="59" cy="39" r="7"/></g><path d="M16 39H20M57 39H61"/></svg></span>`;
function fleetPanel(){
 const current=fleet(),removed=allTrucks().filter(v=>v.archived);
 return `<div class="row paneltitle fleet-head"><h3>${t('Vognparken','Fleet','ناوگان')} <small>${current.length.toLocaleString(locale())}</small></h3>${button('truckEdit:new',ic('plus')+addTruckLabel(),'btn sun')}</div>
 <div class="fleetgrid">${current.map(v=>{
 const id=v.id,name=esc(truckName(id)),n=activeDishes(id).length;
 const state=v.draft?draftLabel():t('Publisert','Published','منتشرشده')
 return `<article class="fleet-entry">
  ${button('truckEdit:'+id,`<span class="where-van" style="--paint:${currentPaint(id)}">${miniature(id)}</span>
    <span><bdi>${name}</bdi><small class="fleet-state${v.draft?' draft':''}">${state}</small></span>${ic('edit',18)}`,
    'fleet-edit','aria-label="'+shiftWords().edit+' '+name+'"')}
  ${button('truckMenu:'+id,ic('fork',17)+'<span>'+dishLabel()+' · '+shiftNumber(n)+'</span>'+ic('next',16),'fleet-dishes',
    'aria-label="'+name+' · '+dishLabel()+' · '+shiftNumber(n)+'"')}
  </article>`
 }).join('')}</div>
 ${removed.length?`<details class="removed"><summary>${t('Fjernede vogner','Removed trucks','ماشین‌های حذف‌شده')} (${removed.length})</summary>${removed.map(v=>`<div class="record"><b dir="auto">${esc(truckName(v.id))}</b>${button('truckRestore:'+v.id,t('Gjenopprett','Restore','بازگردانی'),'pill')}</div>`).join('')}</details>`:''}`
}
function editTruck(id){
 const fresh=id==='new',v=fresh?{id:'v'+uid().replaceAll('-','').slice(0,16),name:'',paint:'aqua',draft:true}:truckBy(id);
 const colors=[t('Turkis','Aqua','فیروزه‌ای'),t('Rosa','Pink','صورتی'),t('Gul','Gold','طلایی'),t('Grønn','Green','سبز'),t('Lilla','Violet','بنفش'),t('Korall','Coral','مرجانی')];
 modal(`<h3>${fresh?addTruckLabel():t('Rediger vogn','Edit truck','ویرایش ماشین')}</h3><form id="truckform">
 <div id="paint-preview">${truckIcon(v.paint)}</div>${shiftFields(v)}
 ${field(t('Navn på vognen','Truck name','نام ماشین'),'name','text',v.name,true,'maxlength="46" dir="auto"')}
 ${field(t('Hentested','Pickup point','محل تحویل'),'location','text',v.location||'',false,'maxlength="140"')+field(t('Tilberedning (min)','Prep time (min)','زمان آماده‌سازی (دقیقه)'),'eta','number',v.eta||config.eta,true,'min="1" max="180"')}
 <fieldset class="paints"><legend>${t('Farge på 3D-vognen','3D truck color','رنگ ماشین سه‌بعدی')}</legend>${Object.keys(paintColors).map((paint,i)=>`<label title="${colors[i]}"><input type="radio" aria-label="${colors[i]}" name="paint" value="${paint}" ${v.paint===paint?'checked':''}><span style="background:${paintColors[paint]}"></span></label>`).join('')}</fieldset>
 <label class="checkline"><input type="checkbox" name="publish" ${v.draft?'':'checked'}>${t('Vis på nettsiden og i booking','Show on website and in bookings','نمایش در سایت و رزروها')}</label>
 ${submitButton(txtSave())}${fresh?'':button('truckRemove:'+id,removeTruckLabel(),'textlink danger')}</form>`,'sheetbody');
 const vehicleValues=setupVehicle(v)
 formHandler('#truckform',async d=>{
  const name=d.name.trim();
  if(!name||fleet().some(other=>other.id!==id&&truckName(other.id).toLowerCase()===name.toLowerCase()))throw problem(t('Velg et unikt navn.','Enter a unique truck name.','یک نام متفاوت وارد کنید.'));
  const next={...v,name,location:d.location.trim(),eta:+d.eta,paint:d.paint||'aqua',draft:!d.publish};
  const pause=vehicleValues(next,d)
  await changeCfg({...config,pause,trucks:fresh?[...allTrucks(),next]:allTrucks().map(x=>x.id===id?next:x)});
  close();say(txtSave()+' ✓')
 })
}
function confirmTruckRemoval(id){
 modal(`<h3>${removeTruckLabel()}${t('?','?','؟')}</h3><p><b dir="auto">${esc(truckName(id))}</b></p><p>${t('Vognen fjernes fra meny og booking. Retter og historikk beholdes. Du kan gjenopprette den senere.','The truck will leave the menu and booking form. Its dishes and history are kept so you can restore it.','ماشین از منو و رزروها حذف می‌شود. غذاها و سوابق آن برای بازگردانی حفظ می‌شوند.')}</p><div class="flex">${button('truckArchive:'+id,removeTruckLabel(),'btn pink')+button('close',t('Avbryt','Cancel','لغو'),'btn')}</div><div class="err" role="alert"></div>`,'sheetbody')
}
async function archiveTruck(id,archived){
 if(archived&&(desk.activeTrucks?.includes(id)||queue.some(o=>o.truck===id&&o.status<3)))throw problem(t('Fullfør aktive ordrer først.','Finish active tickets first.','اول سفارش‌های فعال را تمام کنید.'));
 const trucks=allTrucks().map(v=>v.id===id?{...v,archived,draft:true}:v);
 await changeCfg({...config,trucks,pause:config.pause.filter(v=>v!==id)});
 if(mode===id){mode='both';put('mode',mode)}
 close()
}
function dishesPanel(){
 if(!fleet().some(v=>v.id===menuTruck))menuTruck='both'
 const groups=fleet().filter(v=>menuTruck==='both'||v.id===menuTruck)
 const pendingLabel=t('Ikke godkjent for salg','Pending review','در انتظار تأیید فروش')
 const dish=(p,grouped)=>{
  const name=esc(nameOf(p)),stock=p.sold?sold():t('På lager','In stock','موجود')
  return `<div class="record dishrow" data-dish="${esc(p.id)}" data-truck="${esc(p.truck)}">
    ${shiftHandle(p)}
    <button type="button" class="dish-open" data-do="edit:${esc(p.id)}" aria-label="${shiftWords().edit} ${name}${!p.verified?' · '+pendingLabel:''}">
     ${photo(p)}<span><b dir="auto">${name}</b>
     <small><bdi>${money(p.price)}</bdi>${p.category?' · '+esc(p.category):''}</small>
     ${!p.verified&&!grouped?'<small class="dish-draft">'+pendingLabel+'</small>':''}</span>
    </button>
    <div class="flex">${button('sold:'+p.id,'<i></i>'+stock,'pill stock-button'+(p.sold?' is-out':''),`aria-pressed="${!p.sold}" aria-label="${name} · ${stock}"`)}
     ${iconBtn('edit:'+p.id,'edit',shiftWords().edit+' '+name)}</div>
   </div>`
 }
 return `<div class="menu-board">
 <div class="menu-controls">
   <div class="row paneltitle"><h3>${dishLabel()}</h3>${groups.length?button('edit:new',ic('plus',18)+addDishLabel(),'btn sun'):button('truckEdit:new',addTruckLabel(),'btn sun')}</div>
   <div class="row dishfilter">${select(truckLabel(),'menuTruck',truckOptions(),menuTruck)}${(listed(menuTruck)||menuTruck==='both'&&fleet(true).length)?button('previewMenu',viewMenu()+ic('upRight',16),'pill'):''}</div>
 </div>
 ${groups.map(v=>{
   const rows=activeDishes(v.id)
   const grouped=rows.length>1&&rows.every(p=>!p.verified)
   return `<section class="menu-section">
    <h4><i style="--paint:${currentPaint(v.id)}"></i><bdi>${esc(v.name)}</bdi><small>${shiftNumber(rows.length)}</small></h4>
    ${grouped?`<span class="menu-review">${ic('clock',16)}${t('Alle rettene må godkjennes før salg','All dishes need approval before sale','همهٔ غذاها پیش از فروش باید تأیید شوند')}</span>`:''}
    ${rows.map(p=>dish(p,grouped)).join('')||button('addToMenu:'+v.id,ic('plus',17)+addDishLabel(),'add-to-menu',
       'aria-label="'+addDishLabel()+' · '+esc(v.name)+'"')}
   </section>`
 }).join('')}</div>`
}

function panel(){
 switch(section){
 case 'overview':return overview()
 case 'menu':return dishesPanel();
 case 'trucks':return fleetPanel();
 case 'markets':return atlas()
 case 'bookings':return bookingPanel()
 case 'finance':return salesPanel()+'<div class="accounts"><h3>'+t('Regnskap','Ledger','حساب‌ها')+'</h3><div id="finance-ledger">'+finances()+'</div>'+dailyReport()+refundList()+'</div>';
 case 'qr':return qrPanel()
 case 'settings':return settingsPanel()
 }
}
async function changeCfg(next){
 if(!role)throw Error('denied')
 try{
   if(role==='kitchen'){
     const truck=service.truck
     rev=await rpc('availability',{rev,truck,paused:next.pause.includes(truck),
       eta:next.trucks.find(v=>v.id===truck)?.eta??null,
       sold:next.menu.filter(m=>m.truck===truck&&m.sold).map(m=>m.id)})
   }else rev=await rpc('config',{rev,config:next,source:voiceBusy?'voice':'manual'})
 }catch(e){if(e.message==='refresh')throw problem(stale());throw e}

 config=next
 if(active==='manage'){
   await catalog().catch(()=>{online=false})
   renderDesk()
 }
}
async function saveRecord(kind,id,data){
 let old=desk.records.find(r=>r.id===id),record={kind,id:id||uid(),data,changed:old?.changed};
 if(role){
   const run=deskRun,page=section
   await rpc('save',record)
   const next=await rpc('desk',deskQuery(page))
   if(active!=='manage'||run!==deskRun||page!==section||!role)return record
   desk=next
 }

 else throw Error();
 if(active==='manage')renderDesk();return record
}
function settingsPanel(){
 const list=fleet(true)
 const row=v=>`<label class="pause-row">
  <span class="where-van" style="--paint:${currentPaint(v.id)}">${miniature(v.id)}</span>
  <bdi>${esc(truckName(v.id))}</bdi><input type="checkbox" name="paused" value="${esc(v.id)}"
   aria-label="${t('Pause bestillinger','Pause orders','توقف سفارش‌ها')} · ${esc(truckName(v.id))}" ${config.pause.includes(v.id)?'checked':''}></label>`
 const link=(cmd,icon,text)=>button(cmd,ic(icon,19)+'<b>'+text+'</b>'+ic('next',16),'shift-tool')
 return `<div class="control-groups">
  <form id="settings" class="control-group">
   <h3>${t('Bestillinger','Orders','سفارش‌ها')} <small>NOK</small></h3>
   ${field(t('Standard ventetid (min)','Default wait (min)','زمان انتظار پیش‌فرض (دقیقه)'),'eta','number',config.eta,true,'min="1" max="180" inputmode="numeric"')}
   ${list.length?`<details class="pause-list">
    <summary>${ic('pause',18)}<span>${t('Pause bestillinger','Pause orders','توقف سفارش‌ها')}</span><b data-paused></b>${ic('down',16)}</summary>
    ${list.map(row).join('')}</details>`:''}
   ${submitButton(txtSave())}
  </form>
  ${connectionsPanel()}
  ${role==='owner'?teamPanel():''}
  <section class="control-group"><h3>${t('Bedrift og nettside','Business and website','کسب‌وکار و وب‌سایت')}</h3>
   ${link('profile','user',marketWords().profile)}${link('webCopy','edittext',shiftWords().text)}
  </section>
 </div>`
}
function settingsForm(){
 const form=$('#settings'),badge=form.querySelector('[data-paused]')
 const showPaused=()=>{
   if(!badge)return
   const paused=form.querySelectorAll('[name=paused]:checked').length
   badge.textContent=shiftNumber(paused)
   badge.classList.toggle('on',paused>0)
 }
 showPaused()
 form.addEventListener('change',showPaused)
 formHandler('#settings',async(d,f)=>{
   // Keep the settings of trucks that are still being drafted.
   const shown=new Set(fleet(true).map(v=>v.id))
   const pause=config.pause.filter(id=>!shown.has(id)).concat(new FormData(f).getAll('paused'))
   await changeCfg({...config,eta:+d.eta,pause})
   say(txtSave()+' ✓')
 })
}
icons.camera='M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z';

const pictureError=()=>t('Velg et lesbart JPG-, PNG- eller WebP-bilde på maks 16 MB.','Choose a readable JPG, PNG or WebP up to 16 MB.','عکس سالم با فرمت JPG، PNG یا WebP و حداکثر حجم ۱۶ مگابایت انتخاب کنید.');
async function preparePhoto(file){
 if(!file?.size||file.size>16*1024*1024)throw problem(pictureError())
 const magic=new Uint8Array(await file.slice(0,20).arrayBuffer())
 const ascii=String.fromCharCode(...magic)
 const format=ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP'?'webp':
   magic[0]===255&&magic[1]===216&&magic[2]===255?'jpeg':
   magic[0]===137&&ascii.slice(1,4)==='PNG'?'png':
   ascii.slice(4,8)==='ftyp'&&/^(heic|heix|hevc|hevx|mif1|msf1)/.test(ascii.slice(8))?'heic':''
 if(!format)throw problem(pictureError())
 const blob=file.slice(0,file.size,'image/'+format)
 const image=new Image(),url=URL.createObjectURL(blob)
 const read=src=>new Promise((resolve,reject)=>{
    image.onload=resolve;image.onerror=()=>reject(problem(pictureError()));image.src=src
 })
 try{
  try{await read(url)}
  catch{
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(problem(pictureError()))
      reader.readAsDataURL(blob)
    })
    await read(data)
  }
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h||w*h>60000000)throw problem(pictureError());
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  for(const size of [920,760,600,440,320]){
   const factor=Math.min(1,size/Math.max(w,h));
   canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
   ctx.fillStyle='#fff4d1';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
   let data=canvas.toDataURL('image/webp',size>=760 ? .82 : .73);
   if(!data.startsWith('data:image/webp;'))data=canvas.toDataURL('image/jpeg',.78);
   if(isDishImage(data))return data
  }
  throw problem(pictureError())
 }finally{URL.revokeObjectURL(url)}
}
function editDish(id,truck=menuTruck){
 const fresh=id==='new',p=fresh?{truck:truck==='both'?fleet()[0]?.id:truck,id:uid(),price:99}:itemBy(id);
 if(!p?.truck)return;
 const stock=menu0.some(d=>d.id===p.id);
 let image=isDishImage(p.image)?p.image:'',hiddenPhoto=!!p.noPhoto,busy=false;
 const label=t('Bilde av retten','Dish photo','عکس غذا');
 modal(`<h3>${fresh?addDishLabel():t('Rediger rett','Edit dish','ویرایش غذا')}</h3><form id="dishform">
 <div class="photoedit"><div id="dish-preview"></div><div class="photo-options"><b>${label}</b>
 <label class="pick-photo">${ic('camera',18)}<span id="pick-label"></span><input type="file" id="dish-file" aria-label="${label}" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"></label>
 <button type="button" id="clear-image">${ic('trash',16)}${t('Fjern bilde','Remove photo','حذف عکس')}</button>
 <small id="pic-status" role="status"></small></div></div>
 ${field(t('Navn','Name','نام'),'title','text',fresh?'':nameOf(p),true,'maxlength="70" dir="auto"')}
 <div class="twocol">${select(truckLabel(),'truck',truckOptions().slice(1),p.truck)+field(t('Pris','Price','قیمت')+' ('+config.currency+')','price','number',p.price,true,'min="1" max="9999" inputmode="numeric"')}</div>
 ${field(t('Kategori','Category','دسته‌بندی'),'category','text',p.category||'',false,'maxlength="36" list="menu-categories" dir="auto"')}<datalist id="menu-categories">${[...new Set(config.menu.map(m=>m.category).filter(Boolean))].map(s=>'<option value="'+esc(s)+'"></option>').join('')}</datalist>
 ${field(t('Beskrivelse','Description','توضیحات'),'description','text',descOf(p),true,'maxlength="200" dir="auto"')+field(t('Allergener','Allergens','مواد حساسیت‌زا'),'allergens','text',fresh?'':allergens(p),true,'maxlength="150" dir="auto"')}
 ${editorOptions(p)}${submitButton(txtSave())}${fresh?'':button('archive:'+id,t('Fjern fra menyen','Remove from menu','حذف از منو'),'textlink danger')}</form>`,'sheetbody');
 const form=$('#dishform'),input=$('#dish-file'),clear=$('#clear-image'),status=$('#pic-status'),box=$('#dish-preview'),pick=$('#pick-label'),save=form.querySelector('button:not([type=button])');
 const draw=()=>{
  const hasPicture=!!image||stock&&!hiddenPhoto;
  box.innerHTML=hasPicture?photo({...p,image,noPhoto:hiddenPhoto,truck:form.elements.truck.value}):ic('camera',33);
  pick.textContent=hasPicture?t('Bytt bilde','Change photo','تغییر عکس'):t('Legg til bilde','Add photo','افزودن عکس');
  clear.hidden=!hasPicture&&!stock;
  clear.innerHTML=hasPicture?ic('trash',16)+t('Fjern bilde','Remove photo','حذف عکس'):ic('undo',16)+t('Bruk originalen','Restore original','بازگردانی عکس اصلی')
 };
 draw();bindOptions(form);form.elements.truck.onchange=draw;
 clear.onclick=()=>{hiddenPhoto=!!image||!hiddenPhoto;image='';input.value='';status.textContent='';draw()};
 input.onchange=async()=>{
  const file=input.files?.[0];if(!file||busy)return;
  busy=input.disabled=clear.disabled=save.disabled=true;
  status.textContent=t('Klargjør bilde …','Preparing photo…','در حال آماده‌سازی عکس…');
  try{image=await preparePhoto(file);hiddenPhoto=false;status.textContent='';draw()}
  catch{status.textContent=pictureError()}
  finally{busy=input.disabled=clear.disabled=save.disabled=false;input.value=''}
 };
 formHandler('#dishform',async d=>{
  if(busy)return;
  const n={...p,...d,price:+d.price,...parseOptions(d,form)};
  if(image)n.image=image;else delete n.image;
  if(stock&&hiddenPhoto&&!image)n.noPhoto=true;else delete n.noPhoto;

  const old=menuTruck;
  if(menuTruck!=='both')menuTruck=n.truck;
  try{await changeCfg({...config,menu:fresh?[...config.menu,n]:config.menu.map(i=>i.id===id?n:i)})}
  catch(e){menuTruck=old;throw e}
  close();say(txtSave()+' ✓')
 })
}
function recordEdit(type,id){
 if(type==='market'&&typeof marketEditor==='function')return marketEditor(id)
 const d=desk.records.find(r=>r.id===id)?.data||{},market=type==='market';
 modal(`<h3>${market?titleSet().markets:titleSet().bookings}</h3><form id="rec">
 ${field(market?t('Marked','Market','بازار'):t('Arrangement','Event','مراسم'),market?'title':'event','text',d.title||d.event)+field(t('Sted','Location','مکان'),'location','text',d.location)}
 <div class="twocol">${field(t('Fra','From','از'),'date','date',d.date||today())+field(t('Til','Until','تا'),'end','date',d.end||d.date||today())}</div>
 ${select(t('Vogn','Truck','ماشین'),'truck',truckOptions(false,d.truck),d.truck)+select(t('Status','Status','وضعیت'),'status',market?statusMarket():statusBooking(),d.status)}
 ${market?field(t('Åpningstider','Hours','ساعات کار'),'hours','text',d.hours||'11:00 – 20:00')+field(t('Søknadsfrist','Application deadline','مهلت درخواست'),'deadline','date',d.deadline,false)+field(t('Avgift','Fee','هزینه'),'fee','number',d.fee,false,'min="0"')+field(t('Arrangør / søknad','Organiser / link','برگزارکننده و پیوند'),'contact','text',d.contact,false)+`<label class="checkline"><input type="checkbox" name="publish" ${d.publish?'checked':''}>${t('Vis offentlig når bekreftet','Publish when confirmed','انتشار پس از تأیید')}</label>`:
 field(t('Kunde','Customer','مشتری'),'name','text',d.name)+field(t('E-post','Email','ایمیل'),'email','email',d.email,false)+field(t('Telefon','Phone','تلفن'),'phone','tel',d.phone,false)+field(t('Gjester','Guests','مهمان'),'guests','number',d.guests,true,'min="1"')+field(t('Start','Start','شروع'),'start','time',d.start,false)+field(t('Timer','Hours','ساعت'),'duration','number',d.duration,false,'min="1"')+field(t('Tilbud','Quote','پیشنهاد قیمت'),'quote','number',d.quote,false,'min="0"')}
 ${notesField(d.notes)+submitButton(txtSave())}</form>`,'sheetbody');
 $('#rec').elements.date.onchange=e=>{if($('#rec').elements.end.value<e.target.value)$('#rec').elements.end.value=e.target.value};
 let key=id||uid();formHandler('#rec',async n=>{
 if(n.end<n.date)throw problem(t('Sjekk datoene','Check the dates','تاریخ‌ها را بررسی کنید'));
 if(n.status==='confirmed'&&[...records('market'),...records('booking')].some(r=>r.id!==key&&r.data.status==='confirmed'&&(n.truck==='both'||r.data.truck==='both'||n.truck===r.data.truck)&&n.date<=(r.data.end||r.data.date)&&n.end>=r.data.date))throw problem(t('Vogna er allerede booket.','Truck is already booked.','ماشین از قبل رزرو شده است.'));
 await saveRecord(type,key,n);
 if(market){let stops=records('market').filter(r=>r.data.publish&&r.data.status==='confirmed').map(({data:{title,location,date,end,hours,truck}})=>({title,location,date,end,hours,truck}));await changeCfg({...config,stops})}close()})
}

function ledger(){return [...records('entry').map(r=>r.data),...desk.sales.flatMap(s=>{
 const date=new Date(s.date).toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'})
 const gross={...s,kind:'in',amount:s.gross,label:'#'+s.num+' · '+channelName(s.channel),date}
 const result=[gross]
 if(s.refunded)result.push({...gross,amount:s.refunded,kind:'out',label:refundText()+' #'+s.num})
 if(s.stripe_fee>0)result.push({...gross,amount:s.stripe_fee/100,kind:'out',label:'Stripe · '+t('Gebyr','Fee','کارمزد')+' #'+s.num})
 return result
})].filter(e=>e.currency===financeCur&&(financialTruck==='both'||e.truck===financialTruck)&&(filterPeriod==='all'||e.date.startsWith(today().slice(0,+filterPeriod))))}
function ledgerRows(page){
 return page.rows.map(r=>{
   const label=r.part===0?'#'+r.num+' · '+channelName(r.channel):
     r.part===1?refundText()+' #'+r.num:
     r.part===2?'Stripe · '+t('Gebyr','Fee','کارمزد')+' #'+r.num:r.label
   return {...r,label,currency:page.currency,amount:r.cents/100}
 })
}
const bookFilter=()=>({truck:financialTruck,period:filterPeriod,currency:financeCur})
function ledgerControls(book){
 if(!book||book.total<=book.size)return ''
 const {page,size,total}=book
 const nav=(delta,label,disabled)=>button('ledgerPage:'+(page+delta),ic(delta===1?'next':'prev'),'pill','aria-label="'+esc(label)+'"'+(disabled?' disabled':''))
 return `<div class="ledger-pages">${nav(-1,t('Forrige side','Previous page','صفحه قبل'),page===0)}
    <span dir="ltr" aria-live="polite">${shiftNumber(page*size+1)}–${shiftNumber(Math.min((page+1)*size,total))} / ${shiftNumber(total)}</span>
    ${nav(1,t('Neste side','Next page','صفحه بعد'),(page+1)*size>=total)}</div>`
}
function finances(){
 const book=desk.ledger
 const list=book?ledgerRows(book):ledger().sort((a,b)=>b.date.localeCompare(a.date))
 const sum=k=>list.filter(x=>x.kind===k).reduce((n,x)=>n+Math.round(x.amount*100),0)
 const inc=book?.income??sum('in'),out=book?.expense??sum('out')
 const row=e=>`<div class="record ledger-entry"><div><b dir="auto">${esc(e.label)}</b><p>${dateStr(e.date)} · ${esc(truckName(e.truck))}${e.market?' · '+esc(e.market):''}</p></div>
   <bdi>${e.kind==='in'?'+':'−'} ${money(e.amount,financeCur)}</bdi></div>`
 const none=t('Ingen poster i dette utvalget','No entries match these filters','موردی با این فیلترها یافت نشد')
 return `<div class="row flex">${button('entry',ic('plus')+t('Ny post','Add entry','ثبت مالی'),'btn sun')+button('csv','CSV','pill',list.length?'':'disabled')}</div>
 <div class="ledger-filters">
  ${select(t('Valuta','Currency','ارز'),'cur',[['NOK','NOK'],['SEK','SEK']],financeCur)}
  ${select(t('Vogn','Truck','ماشین'),'ft',truckOptions(),financialTruck)}
  ${select(t('Periode','Period','بازه'),'period',[['all',t('Alle','All time','همه')],['10',t('I dag','Today','امروز')],['7',t('Måned','Month','ماه')],['4',t('År','Year','سال')]],filterPeriod)}
 </div>`+metrics([[t('Inntekt','Income','درآمد'),money(inc/100,financeCur)],[t('Utgifter','Expenses','هزینه'),money(out/100,financeCur)],
     [t('Resultat','Net','سود'),money((inc-out)/100,financeCur)],[t('Margin','Margin','حاشیه سود'),inc?((inc-out)/inc*100).toFixed(1)+'%':'–']])+
    `<section class="ledger-items" tabindex="-1">${ledgerControls(book)}${list.length?list.map(row).join(''):empty(none)}${ledgerControls(book)}</section>`
}
let ledgerRun=0
async function changeLedger(page=0,filter=''){
 const box=$('#finance-ledger'),scope=desk,run=++ledgerRun
 if(!box||!scope.ledger)return renderDesk()
 const valid=()=>run===ledgerRun&&desk===scope&&box.isConnected&&section==='finance'
 box.setAttribute('aria-busy','true')
 try{
   const result=await rpc('ledgerPage',{...bookFilter(),page,...(filter?{}:{asOf:scope.ledger.asOf})})
   if(!valid())return
   scope.ledger=result
   box.innerHTML=finances()
   if(filter)box.querySelector('[name="'+filter+'"]')?.focus({preventScroll:true})
   else{
     const items=box.querySelector('.ledger-items')
     items.focus({preventScroll:true});items.scrollIntoView({block:'start',behavior:'instant'})
   }
 }catch{
   if(valid()){
     const {currency,truck,period}=scope.ledger
     financeCur=currency;financialTruck=truck;filterPeriod=period
     box.innerHTML=finances()
     say(t('Kunne ikke bytte utvalg. Prøv igjen.','Could not change the selection. Try again.','تغییر فیلترها ممکن نشد. دوباره تلاش کنید.'))
   }
 }finally{if(valid())box.removeAttribute('aria-busy')}
}
function spreadsheetCell(value){
 const str=String(value??'')
 const unsafe=/^[\s\uFEFF]*[=+@\-\t\r\n]/.test(str)
 return '"'+(unsafe?"'":'')+str.replaceAll('"','""')+'"'
}
async function exportLedger(b){
 const scope=desk,book=desk.ledger
 if(!b?.isConnected||b.disabled)return
 const activeExport=()=>b.isConnected&&scope===desk&&book===desk.ledger&&active==='manage'&&section==='finance'&&role
 const parts=['\ufeffDate;Truck;Type;Amount;Currency;Market;Label\r\n']
 const write=rows=>{for(const e of rows)parts.push([e.date,e.truck,e.kind,e.amount,e.currency,e.market,e.label].map(spreadsheetCell).join(';')+'\r\n')}
 b.disabled=true
 try{
   if(book){
     let count=0
     for(let page=0;count<book.total;page++){
       b.textContent=shiftNumber(count)+' / '+shiftNumber(book.total)
       const data=await rpc('ledgerPage',{currency:book.currency,truck:book.truck,period:book.period,asOf:book.asOf,page,export:true})
       if(!activeExport())return
       if(!data.rows.length||data.total!==book.total||data.income!==book.income||data.expense!==book.expense)
         throw problem(t('Tallene er endret. Oppdater og eksporter på nytt.','Figures changed. Refresh and export again.','مبالغ تغییر کرد. صفحه را تازه و دوباره صادر کنید.'))
       write(ledgerRows(data));count+=data.rows.length
     }
   }else write(ledger())
   if(!activeExport())return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8;'}))
   a.download='Coco-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }finally{if(b.isConnected){b.textContent='CSV';b.disabled=false}}
}
function entryForm(){
 let key=uid();modal(`<h3>${titleSet().finance}</h3><form id="entryform">
 ${select(t('Type','Type','نوع'),'kind',[['out',t('Utgift','Expense','هزینه')],['in',t('Inntekt','Income','درآمد')]])+field(t('Beløp','Amount','مبلغ'),'amount','number','',true,'min="0.01" max="9999999999.99" step="0.01"')+select(t('Valuta','Currency','ارز'),'currency',[['NOK','NOK'],['SEK','SEK']],financeCur)+select(t('Vogn','Truck','ماشین'),'truck',truckOptions(),financialTruck)+field(t('Dato','Date','تاریخ'),'date','date',today())+field(t('Beskrivelse','Description','شرح'),'label','text','',true,'maxlength="240"')+field(t('Marked','Market','بازار'),'market','text','',false,'maxlength="240"')+submitButton(txtSave())}</form>`,'sheetbody');
 formHandler('#entryform',async d=>{
   d.amount=Number(d.amount).toFixed(2)
   d.label=d.label.trim()
   d.market=d.market.trim()
   if(!d.label)throw problem(t('Skriv en beskrivelse','Enter a description','شرح را بنویسید'))
   const previous=financeCur
   financeCur=d.currency
   try{await saveRecord('entry',key,d)}
   catch(e){
     financeCur=previous
     if(e.message==='duplicateEntry')throw problem(t('Posten finnes allerede. Endre beskrivelsen hvis dette er en annen post.','This entry already exists. For a separate entry, change the description.','این مورد قبلاً ثبت شده است. اگر این یک مورد دیگر است، شرح را تغییر دهید.'))
     if(e.message==='stale')throw problem(stale())
     throw e
   }
   close()
 })
}
function qrPanel(){
 const trucks=fleet(true).map(v=>['menu-'+v.id,truckName(v.id)])
 const options=[...trucks,['market',chooseTruckLabel()],['home','COCO'],['booking',titleSet().bookings],['display',t('Henteskjerm','Pickup screen','تابلوی سفارش')]]
 return `<div class="qr"><div>${select(t('Velg vogn eller side','Choose a truck or page','انتخاب ماشین یا صفحه'),'destination',options,options[0][0])}
 <a class="textlink" id="target" dir="ltr" target="_blank" rel="noopener"></a>
 ${!service.siteTest&&service.salesSite&&service.salesSite===site.publicUrl?'':'<p class="qr-note">'+t('Demo · kontroller nettadressen før du trykker permanente skilt.','Demo · confirm the sales address before printing permanent signs.','نسخهٔ نمایشی · پیش از چاپ دائمی، نشانی فروشگاه را بررسی کنید.')+'</p>'}
 <div class="qr-actions"><a class="btn dark" id="download" download>PNG</a><a class="btn dark" id="download-pdf" download>PDF</a>
 ${button('printQR',t('Skriv ut','Print','چاپ'),'btn','disabled')}</div></div>
 <figure><strong id="qr-title" dir="auto"></strong><canvas id="qr" aria-label="QR"></canvas></figure></div>`
}
async function makeQR(){
 const s=$('[name=destination]');if(!s)return
 try{
  await Promise.all([staffModule('assets/qr.js'),staffModule('qr-print.js'),
   ...['64px Anton','800 15px "DM Sans"','700 64px Vazirmatn'].map(v=>document.fonts.load(v).catch(()=>{}))])
  if(!s.isConnected)return
  s.onchange=()=>drawTruckSign(s)
  s.onchange()
 }catch{
  if(s.isConnected)say(errorMsg())
 }
}
function managementChange(e){
 if(active!=='manage')return;
 if(e.target.name==='menuTruck')menuTruck=e.target.value;else if(e.target.name==='cur')financeCur=e.target.value;else if(e.target.name==='period')filterPeriod=e.target.value;else if(e.target.name==='ft')financialTruck=e.target.value;else return;
 if(section==='finance'&&desk.ledger)return changeLedger(0,e.target.name)
 renderDesk()
}
document.addEventListener('change',managementChange);
async function managementAction(k,v,x,b){
 switch(k){
 case 'home':return go('home');
 case 'printQR':if($('#qr'))window.print();return
 case 'logout':{
   const token=session?.access_token
   setSession(null);close();exitFocus();go('home')
   if(token&&!isLocal)fetch(endpoint+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+token},keepalive:true}).catch(()=>{})
   return
 }
 case 'google':location.href=endpoint+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(loopback?location.origin:siteBase())+'&code_challenge_method=s256&code_challenge='+await pkce();return;
 case 'section':return openDesk(v);
 case 'truckEdit':return editTruck(v);
 case 'truckRemove':return confirmTruckRemoval(v);
 case 'truckArchive':return archiveTruck(v,true);
 case 'truckRestore':return archiveTruck(v,false);
 case 'truckMenu':menuTruck=v;section='menu';scrollTo({top:0,behavior:'instant'});return renderDesk();
 case 'addToMenu':return editDish('new',v);
 case 'previewMenu':return go('menu-'+(menuTruck==='both'?fleet(true)[0]?.id:menuTruck));
 case 'record':
   // Overview contains a redacted calendar summary. Load the booking,
   // including the edit version, before opening its form.
   if(v==='booking'&&x){
     if(section!=='bookings'&&!await openDesk('bookings'))return
     if(!records('booking').some(r=>r.id===x))return say(stale())
   }
   return recordEdit(v,x)
 case 'edit':return editDish(v);
 case 'sold':case 'archive':{let next=structuredClone(config);let p=next.menu.find(i=>i.id===v);if(k==='sold')p.sold=!p.sold;else {p.hidden=true;p.sold=true;delete p.image}await changeCfg(next);close();return}
 case 'ledgerPage':return changeLedger(Number(v))
 case 'csv':return exportLedger(b)
 case 'entry':return entryForm();
 default:return kitchenAction(k,v,x,b)
 }
}
