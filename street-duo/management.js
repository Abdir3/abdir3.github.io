let section='overview',savedConfig,financeCur='NOK',financialTruck='both',filterPeriod='all',isListening=false,sr,voiceLang=get('voiceLang','fa-IR'),googleReady=false;
const titleSet=()=>({overview:t('Oversikt','Overview','مرور'),menu:t('Meny','Menu','منو'),trucks:t('Vogner','Trucks','ماشین‌ها'),markets:t('Markeder','Markets','بازارها'),bookings:t('Booking','Bookings','رزروها'),finance:t('Økonomi','Finance','مالی'),qr:t('QR-koder','QR codes','کد QR'),settings:t('Innstillinger','Settings','تنظیمات')});
const orderMode=()=>t('Ordremodus','Order Mode','حالت سفارش');
const txtSave=()=>t('Lagre','Save','ذخیره');
const records=type=>desk.records.filter(r=>r.kind===type&&!r.data.archived);
const problem=m=>Object.assign(Error(m),{friendly:m});
const stale=()=>t('Noe ble endret. Oppdater siden og prøv igjen.','Something changed. Refresh and try again.','اطلاعات تغییر کرد. صفحه را تازه کنید.');
const linksBar=()=>`<div class="wrap bar">${logo()}<div class="tools">${langSelect()}<a href="#home">${iconBtn('home','close',t('Tilbake','Close','بازگشت'))}</a></div></div>`;
function login(){
 app.innerHTML=linksBar()+`<div class="receipt login"><div class="eyebrow"><span class="checks"></span>COCO</div><h2>${management()}</h2>
 <p>${t('Tilgang for inviterte medarbeidere.','Access for invited staff.','ورود ویژه کارکنان دعوت‌شده.')}</p>
 ${googleReady?button('google',t('Logg inn med Google','Sign in with Google','ورود با گوگل'),'btn dark full'):`<p>${t('Google-innlogging er ikke aktivert ennå.','Google sign-in is not connected yet.','ورود با گوگل هنوز فعال نیست.')}</p>`}
 <p><a class="textlink" href="https://abdir3.github.io/street-duo/personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a></p></div>`
}
const siteBase=()=>location.origin+location.pathname.replace(/\/index\.html$/,'/').replace(/\/?$/,'/');
async function pkce(){
 const verifier=uid()+uid()
 sessionStorage.setItem('coco.pkce',JSON.stringify({verifier,at:Date.now()}))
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
let deskRun=0
async function manage(){
 if(!role){login();return}
 if(role==='kitchen')return go('kitchen')
 const run=++deskRun
 const page=section
 const [next,orders]=await Promise.all([rpc('desk',{overview:page==='overview'}),rpc('queue',{device}),staffModule('shift.js'),staffModule('shift.css')])
 if(active!=='manage'||!role||run!==deskRun||section!==page)return
 desk=next;queue=orders;renderDesk()
}
function renderDesk(){
 if(active!=='manage'||!role||typeof controlRoom!=='function')return
 app.innerHTML=controlRoom()
 if(section==='qr')makeQR()
 if(section==='settings')settingsForm()
}
const metrics=items=>`<div class="metrics">${items.map(([label,n])=>`<div><span>${label}</span><strong>${n}</strong></div>`).join('')}</div>`;
const empty=m=>`<div class="empty">${m}</div>`;
const statusMarket=()=>[['plan',t('Vurderes','Considering','در بررسی')],['apply',t('Søknad klar','Ready to apply','آماده درخواست')],['sent',t('Søkt','Applied','درخواست شد')],['confirmed',t('Bekreftet','Confirmed','تأیید شد')],['done',t('Fullført','Completed','انجام شد')],['declined',t('Avslått','Declined','رد شد')]];
const statusBooking=()=>[['new',t('Ny','New','جدید')],['quoted',t('Tilbud sendt','Quoted','پیشنهاد ارسال شد')],...statusMarket().slice(3)];
const cardsList=(type,items)=>items.length?items.map(r=>{let d=r.data;return `<div class="record"><div><b>${esc(d.title||d.event)} · ${esc(d.location)}</b><p>${dateStr(d.date)} · ${esc(truckName(d.truck))} · ${esc(d.hours||d.start||'')}</p><small>${esc((type==='booking'?statusBooking():statusMarket()).find(a=>a[0]===d.status)?.[1]||'')} ${d.deadline?' · '+t('Frist','Deadline','مهلت')+' '+dateStr(d.deadline):''}</small></div>${iconBtn('record:'+type+':'+r.id,'edit',t('Rediger','Edit','ویرایش'))}</div>`}).join(''):empty(t('Ingen registrert ennå.','No records yet.','هنوز چیزی ثبت نشده است.'));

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
 return `<div class="row paneltitle"><h3>${t('Vognparken','Fleet','ناوگان')} <small>${current.length.toLocaleString(locale())}</small></h3>${button('truckEdit:new',ic('plus')+addTruckLabel(),'btn sun')}</div>
 <div class="fleetgrid">${current.map(v=>{
 const id=v.id,name=esc(truckName(id)),n=activeDishes(id).length;
 return `<article class="truckcard"><div class="row">${truckIcon(truckPaint(id))}<span class="state ${v.draft?'draft':''}">${v.draft?draftLabel():t('Publisert','Published','منتشرشده')}</span></div>
 <h3 dir="auto">${name}</h3><div class="row truckactions">${button('truckMenu:'+id,ic('fork',16)+dishLabel()+' · '+n.toLocaleString(locale()),'pill')+iconBtn('truckEdit:'+id,'edit',t('Rediger','Edit','ویرایش')+' '+truckName(id))+iconBtn('truckRemove:'+id,'trash',removeTruckLabel()+' · '+truckName(id),'circle remove')}</div></article>`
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
 if(archived&&queue.some(o=>o.truck===id&&o.status<3))throw problem(t('Fullfør aktive ordrer først.','Finish active tickets first.','اول سفارش‌های فعال را تمام کنید.'));
 const trucks=allTrucks().map(v=>v.id===id?{...v,archived,draft:true}:v);
 await changeCfg({...config,trucks,pause:config.pause.filter(v=>v!==id)});
 if(mode===id){mode='both';put('mode',mode)}
 close()
}
function dishesPanel(){
 if(!fleet().some(v=>v.id===menuTruck))menuTruck='both';
 const list=config.menu.filter(p=>!p.hidden&&truckBy(p.truck)&&!truckBy(p.truck).archived&&(menuTruck==='both'||p.truck===menuTruck));
 const options=truckOptions();
 return `<div class="row paneltitle"><h3>${dishLabel()}</h3>${fleet().length?button('edit:new',ic('plus')+addDishLabel(),'btn sun'):button('truckEdit:new',addTruckLabel(),'btn sun')}</div>
 <div class="row dishfilter">${select(truckLabel(),'menuTruck',options,menuTruck)}${(listed(menuTruck)||menuTruck==='both'&&fleet(true).length)?button('previewMenu',viewMenu()+ic('upRight',17),'pill'):''}</div>
 ${list.map(p=>`<div class="record dishrow" data-dish="${esc(p.id)}" data-truck="${esc(p.truck)}">${shiftHandle(p)}<button type="button" class="dish-open" data-do="edit:${esc(p.id)}">${photo(p)}<span><b dir="auto">${esc(nameOf(p))}</b><small>${money(p.price)} · ${esc(p.category||truckName(p.truck))}</small></span></button><div class="flex">${button('sold:'+p.id,p.sold?sold():t('Tilgjengelig','Available','موجود'),'pill '+(p.sold?'pink':''))}${iconBtn('edit:'+p.id,'edit',t('Rediger','Edit','ویرایش')+' '+nameOf(p))}</div></div>`).join('')||empty(t('Ingen retter ennå.','No dishes yet.','هنوز غذایی اضافه نشده است.'))}`
}

function panel(){
 const markets=records('market').sort((a,b)=>a.data.date.localeCompare(b.data.date)),bookings=records('booking');
 switch(section){
 case 'overview':return overview()
 case 'menu':return dishesPanel();
 case 'trucks':return fleetPanel();
 case 'markets':return button('record:market',ic('plus')+t('Nytt marked','New market','بازار جدید'),'btn sun')+cardsList('market',markets);
 case 'bookings':return button('record:booking',ic('plus')+t('Ny booking','New booking','رزرو جدید'),'btn sun')+cardsList('booking',bookings);
 case 'finance':return finances()+dailyReport()+refundList();
 case 'qr':return qrPanel()
 case 'settings':return teamPanel()+`<form id="settings">${field(t('Ventetid (min)','Wait (min)','انتظار (دقیقه)'),'eta','number',config.eta,true,'min="1" max="180"')+select(t('Valuta','Currency','ارز'),'currency',[['NOK','NOK']],config.currency)}
 ${fleet().map(({id:s})=>`<label class="checkline"><input type="checkbox" name="${s}" ${config.pause.includes(s)?'checked':''}>${t('Pause','Pause','توقف')} · ${esc(truckName(s))}</label>`).join('')}
 ${submitButton(txtSave())}</form><br><h3>${t('Firma','Company','شرکت')}</h3><form id="company">${field(t('Navn','Name','نام'),'name','text',records('profile')[0]?.data.name||'Coco')+field(t('Kontakt','Contact','تماس'),'contact','text',records('profile')[0]?.data.contact||'',false)+notesField(records('profile')[0]?.data.notes)+submitButton(txtSave())}</form>`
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

 savedConfig=config;config=next
 if(active==='manage'){
   await catalog().catch(()=>{online=false})
   renderDesk()
 }
}
async function saveRecord(kind,id,data){
 let old=desk.records.find(r=>r.id===id),record={kind,id:id||uid(),data,changed:old?.changed};
 if(role){await rpc('save',record);desk=await rpc('desk')}

 else throw Error();
 if(active==='manage')renderDesk();return record
}
function settingsForm(){
 formHandler('#settings',async d=>{await changeCfg({...config,eta:+d.eta,currency:d.currency,pause:fleet().map(v=>v.id).filter(k=>d[k])});say(txtSave()+' ✓')});
 formHandler('#company',async d=>{await saveRecord('profile',records('profile')[0]?.id,d);say(txtSave()+' ✓')})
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
function editDish(id){
 const fresh=id==='new',p=fresh?{truck:menuTruck==='both'?fleet()[0]?.id:menuTruck,id:uid(),price:99}:itemBy(id);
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
 <div class="twocol">${select(truckLabel(),'truck',truckOptions().slice(1),p.truck)+field(t('Pris','Price','قیمت')+' ('+config.currency+')','price','number',p.price,true,'min="1" max="9999"')}</div>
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
 draw();form.elements.truck.onchange=draw;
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
  const n={...p,...d,price:+d.price,...parseOptions(d)};delete n.choices;delete n.removals;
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
function finances(){
 let list=ledger().sort((a,b)=>b.date.localeCompare(a.date)),sum=k=>list.filter(x=>x.kind===k).reduce((n,x)=>n+Math.round(x.amount*100),0),inc=sum('in'),out=sum('out');
 return `<div class="row flex">${button('entry',ic('plus')+t('Ny post','Add entry','ثبت مالی'),'btn sun')+button('csv','CSV','pill')}</div>
 <div class="flex">${select(t('Valuta','Currency','ارز'),'cur',[['NOK','NOK'],['SEK','SEK']],financeCur)+select(t('Vogn','Truck','ماشین'),'ft',truckOptions(),financialTruck)+select(t('Periode','Period','بازه'),'period',[['all',t('Alle','All time','همه')],['10',t('I dag','Today','امروز')],['7',t('Måned','Month','ماه')],['4',t('År','Year','سال')]],filterPeriod)}</div>`+metrics([[t('Inntekt','Income','درآمد'),money(inc/100,financeCur)],[t('Utgifter','Expenses','هزینه'),money(out/100,financeCur)],[t('Resultat','Net','سود'),money((inc-out)/100,financeCur)],[t('Margin','Margin','حاشیه سود'),inc?((inc-out)/inc*100).toFixed(1)+'%':'–']])+list.map(e=>`<div class="record"><div><b>${esc(e.label)}</b><p>${dateStr(e.date)} · ${truckName(e.truck)} · ${esc(e.market)}</p></div><b>${e.kind==='in'?'+':'−'} ${money(e.amount,financeCur)}</b></div>`).join('')
}
function entryForm(){
 let key=uid();modal(`<h3>${titleSet().finance}</h3><form id="entryform">
 ${select(t('Type','Type','نوع'),'kind',[['out',t('Utgift','Expense','هزینه')],['in',t('Inntekt','Income','درآمد')]])+field(t('Beløp','Amount','مبلغ'),'amount','number','',true,'min="0.01" step="0.01"')+select(t('Valuta','Currency','ارز'),'currency',[['NOK','NOK'],['SEK','SEK']],financeCur)+select(t('Vogn','Truck','ماشین'),'truck',truckOptions(),financialTruck)+field(t('Dato','Date','تاریخ'),'date','date',today())+field(t('Beskrivelse','Description','شرح'),'label')+field(t('Marked','Market','بازار'),'market','text','',false)+submitButton(txtSave())}</form>`,'sheetbody');
 formHandler('#entryform',async d=>{if(records('entry').some(r=>Object.keys(d).every(k=>r.data[k]===d[k])))throw problem(t('Posten finnes allerede','Duplicate entry','قبلا ثبت شده'));financeCur=d.currency;await saveRecord('entry',key,d);close()})
}
function qrPanel(){
 const trucks=fleet(true).map(v=>['menu-'+v.id,truckName(v.id)])
 const options=[...trucks,['market',chooseTruckLabel()],['home','COCO'],['booking',titleSet().bookings],['display',t('Henteskjerm','Pickup screen','تابلوی سفارش')]]
 return `<div class="qr"><div>${select(t('Velg vogn eller side','Choose a truck or page','انتخاب ماشین یا صفحه'),'destination',options,options[0][0])}
 <a class="textlink" id="target" dir="ltr" target="_blank" rel="noopener"></a>
 <div class="qr-actions"><a class="btn dark" id="download" download>PNG</a><a class="btn dark" id="download-pdf" download>PDF</a>
 ${button('printQR',t('Skriv ut','Print','چاپ'),'btn')}</div></div>
 <figure><strong id="qr-title" dir="auto"></strong><canvas id="qr" aria-label="QR"></canvas><figcaption>Skann for å bestille · Scan to order</figcaption></figure></div>`
}
// A4 vector code. Hex text keeps punctuation in truck names out of the PDF syntax.
function qrPdf(qr,url){
 const n=qr.getModuleCount(),unit=Math.floor(460/(n+8)),x=(595-n*unit)/2,y=(842-n*unit)/2
 const name=$('#qr-title').textContent
 const title=/^[\x20-\xff]+$/.test(name)?name:'COCO Street Food'
 const hex=[...title].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')
 let commands='1 0.85 0.16 rg 0 812 595 30 re f\n0 g\nBT /F 18 Tf 70 760 Td (COCO   /   STREET FOOD) Tj ET\n'
 commands+='BT /F '+Math.min(42,Math.floor(620/title.length))+' Tf 70 707 Td <'+hex+'> Tj ET\nBT /F 22 Tf 70 660 Td (Skann for \\345 bestille) Tj ET\n'
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))commands+=[x+j*unit,y+(n-i-1)*unit,unit,unit,'re f\n'].join(' ')
 commands+='BT /F 22 Tf 70 140 Td (Scan to order) Tj ET\nBT /F '+Math.min(11,Math.floor(780/url.length))+' Tf 70 110 Td ('+url+') Tj ET\n'
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>','<< /Length '+commands.length+' >>\nstream\n'+commands+'endstream']
 let pdf='%PDF-1.4\n',index='xref\n0 6\n0000000000 65535 f \n'
 objects.forEach((object,i)=>{index+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n'})
 return new Blob([pdf+index+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'],{type:'application/pdf'})
}
let qrBlob
function makeQR(){
 const s=$('[name=destination]');if(!s)return
 const draw=()=>{
   if(!s.isConnected||!window.qrcode||!/^[a-z0-9_-]+$/i.test(s.value))return
   const url='https://abdir3.github.io/street-duo/#'+s.value
   $('#target').href=url;$('#target').textContent=url
   $('#qr-title').textContent=s.selectedOptions[0].text
   const qr=qrcode(0,'M');qr.addData(url);qr.make()
   const n=qr.getModuleCount(),cv=$('#qr'),ctx=cv.getContext('2d')
   cv.width=cv.height=(n+8)*28;ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle='black'
   for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*28,(i+4)*28,28,28)
   const file='COCO-'+s.value
   $('#download').href=cv.toDataURL();$('#download').download=file+'.png'
   if(qrBlob)URL.revokeObjectURL(qrBlob)
   qrBlob=URL.createObjectURL(qrPdf(qr,url))
   $('#download-pdf').href=qrBlob;$('#download-pdf').download=file+'.pdf'
 }
 s.onchange=draw
 if(window.qrcode)return draw()
 const lib=document.createElement('script');lib.src='assets/qr.js';lib.onload=draw;lib.onerror=()=>say(errorMsg());document.head.append(lib)
}
function managementChange(e){
 if(active!=='manage')return;
 if(e.target.name==='menuTruck')menuTruck=e.target.value;else if(e.target.name==='cur')financeCur=e.target.value;else if(e.target.name==='period')filterPeriod=e.target.value;else if(e.target.name==='ft')financialTruck=e.target.value;else return;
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
 case 'section':if(sheet.open)close();section=v;if(v==='menu')menuTruck='both';scrollTo(0,0);return manage();
 case 'truckEdit':return editTruck(v);
 case 'truckRemove':return confirmTruckRemoval(v);
 case 'truckArchive':return archiveTruck(v,true);
 case 'truckRestore':return archiveTruck(v,false);
 case 'truckMenu':menuTruck=v;section='menu';return renderDesk();
 case 'previewMenu':return go('menu-'+(menuTruck==='both'?fleet(true)[0]?.id:menuTruck));
 case 'record':return recordEdit(v,x);
 case 'edit':return editDish(v);
 case 'sold':case 'archive':{let next=structuredClone(config);let p=next.menu.find(i=>i.id===v);if(k==='sold')p.sold=!p.sold;else {p.hidden=true;p.sold=true;delete p.image}await changeCfg(next);close();return}
 case 'csv':{let rows=[['Date','Truck','Type','Amount','Currency','Market','Label'],...ledger().map(e=>[e.date,e.truck,e.kind,e.amount,e.currency,e.market,e.label])];let csv=rows.map(a=>a.map(x=>'"'+String(x||'').replace(/^[=+@\-\t]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));a.download='Coco-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return}
 case 'entry':return entryForm();
 default:return kitchenAction(k,v,x,b)
 }
}
