let section='overview',savedConfig,localDesk=get('localDesk',{records:[],sales:[]}),financeCur='NOK',financialTruck='both',filterPeriod='all',isListening=false,sr,voiceLang=get('voiceLang','fa-IR'),googleReady=false;
const titleSet=()=>({overview:t('Oversikt','Overview','مرور'),menu:t('Meny','Menu','منو'),markets:t('Markeder','Markets','بازارها'),bookings:t('Booking','Bookings','رزروها'),finance:t('Økonomi','Finance','مالی'),qr:t('QR-koder','QR codes','کد QR'),settings:t('Innstillinger','Settings','تنظیمات')});
const orderMode=()=>t('Ordremodus','Order Mode','حالت سفارش');
const txtSave=()=>t('Lagre','Save','ذخیره');
const trialTxt=()=>t('Prøvemodus','Demo workspace','محیط آزمایشی');
const demo=()=>!role&&!config.live;
const records=type=>desk.records.filter(r=>r.kind===type&&!r.data.archived);
const problem=m=>Object.assign(Error(m),{friendly:m});
const stale=()=>t('Noe ble endret. Oppdater siden og prøv igjen.','Something changed. Refresh and try again.','اطلاعات تغییر کرد. صفحه را تازه کنید.');
const linksBar=()=>`<div class="wrap bar">${logo()}<div class="tools">${langSelect()}<a href="#home">${iconBtn('home','close',t('Tilbake','Close','بازگشت'))}</a></div></div>`;
function login(){
 app.innerHTML=linksBar()+`<div class="receipt login"><div class="eyebrow"><span class="checks"></span>Street Duo</div><h2>${management()}</h2>
 <p>${t('Privat tilgang for teamet. Bruk e-postadressen til Supabase-kontoen din.','Private team access. Use your Supabase account email.','دسترسی خصوصی تیم. از ایمیل حساب سوپابیس خود استفاده کنید.')}</p>
 <form id="signin">${field(t('E-post','Email','ایمیل'),'email','email')+submitButton(t('Send innloggingslenke','Send sign-in link','ارسال لینک ورود'))}</form>
 ${googleReady?button('google','Google','btn full'):''}
 ${demo()?`<div class="trialbox"><b>${trialTxt()}</b><p>${t('Prøv meny og drift i denne nettleseren. Kun egne testordrer vises.','Try the controls in this browser. Only your own test orders appear.','در این مرورگر مدیریت را امتحان کنید. فقط سفارش‌های آزمایشی خودتان نمایش داده می‌شوند.')}</p><div class="flex">${button('demo',t('Prøv drift','Try management','آزمایش مدیریت'),'btn sun')+button('quick',orderMode(),'btn')}</div></div>`:''}</div>`;
 formHandler('#signin',async ({email},form)=>{
 try{let challenge=await pkce();await auth('otp?redirect_to='+encodeURIComponent(siteBase()),{email,create_user:true,code_challenge:challenge,code_challenge_method:'s256'});
 form.innerHTML=`<p class="notice">${t('Åpne lenken i e-posten i denne nettleseren. Kun godkjente teammedlemmer får tilgang.','Open the email link in this browser. Only approved staff can enter.','لینک ایمیل را در همین مرورگر باز کنید. ورود فقط برای افراد مجاز است.')}</p>`}catch{throw problem(t('Kunne ikke sende lenken. Kontroller adressen, eller prøv senere.','Link unavailable. Check your email address or try later.','لینک ارسال نشد. ایمیل را بررسی یا بعداً تلاش کنید.'))}
 })
}
const siteBase=()=>location.origin+location.pathname;
async function pkce(){let verifier=uid()+uid();put('verifier',verifier);return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_')}
async function signInCheck(){
 let url=new URL(location.href),code=url.searchParams.get('code');if(!code)return;
 history.replaceState(null,'',location.pathname+'#manage');
 try{let s=await auth('token?grant_type=pkce',{auth_code:code,code_verifier:get('verifier','')});setSession(s);put('verifier',null);preview=false;await catalog();if(!role){setSession(null);say(t('Ingen tilgang','Staff access required','دسترسی ندارید'))}}catch{say(t('Lenken er utløpt eller feil nettleser.','Link expired or opened in another browser.','لینک منقضی شده یا مرورگر متفاوت است.'))}
}
async function manage(){
 if(!role&&(!preview||config.live)){login();return}
 if(role==='kitchen')return go('kitchen');
 desk=role?await rpc('desk'):localDesk;
 queue=await rpc('queue',{device});if(active!=='manage')return;
 if(role==='manager'&&section==='finance')section='overview';renderDesk()
}
function renderDesk(){
 const titles=titleSet();
 app.innerHTML=`<div class="workspace"><div class="deskbar">${logo()}<div class="flex">${demo()?`<b class="badge">${trialTxt()}</b>`:''}${langSelect()}${button('logout',t('Avslutt','Exit','خروج'),'pill')}</div></div>
 <div class="deskhead"><h2>${titles[section]}</h2><div class="flex">${button('voice',ic('mic',24)+t('Snakk','Speak','صحبت کنید'),'btn sun')+button('mode',ic('screen')+orderMode(),'btn dark')}</div></div>
 <div class="desknav">${Object.entries(titles).filter(([v])=>v!=='finance'||role!=='manager').map(([k,n])=>button('section:'+k,n,'pill '+(section===k?'active':''))).join('')}</div>
 <div id="panel">${panel()}</div></div>`;
 if(section==='qr')makeQR();if(section==='settings')settingsForm()
}
const metrics=items=>`<div class="metrics">${items.map(([label,n])=>`<div><span>${label}</span><strong>${n}</strong></div>`).join('')}</div>`;
const empty=m=>`<div class="empty">${m}</div>`;
const statusMarket=()=>[['plan',t('Vurderes','Considering','در بررسی')],['apply',t('Søknad klar','Ready to apply','آماده درخواست')],['sent',t('Søkt','Applied','درخواست شد')],['confirmed',t('Bekreftet','Confirmed','تأیید شد')],['done',t('Fullført','Completed','انجام شد')],['declined',t('Avslått','Declined','رد شد')]];
const statusBooking=()=>[['new',t('Ny','New','جدید')],['quoted',t('Tilbud sendt','Quoted','پیشنهاد ارسال شد')],...statusMarket().slice(3)];
const cardsList=(type,items)=>items.length?items.map(r=>{let d=r.data;return `<div class="record"><div><b>${esc(d.title||d.event)} · ${esc(d.location)}</b><p>${dateStr(d.date)} · ${truckName(d.truck)} · ${esc(d.hours||d.start||'')}</p><small>${esc((type==='booking'?statusBooking():statusMarket()).find(a=>a[0]===d.status)?.[1]||'')} ${d.deadline?' · '+t('Frist','Deadline','مهلت')+' '+dateStr(d.deadline):''}</small></div>${iconBtn('record:'+type+':'+r.id,'edit',t('Rediger','Edit','ویرایش'))}</div>`}).join(''):empty(t('Ingen registrert ennå.','No records yet.','هنوز چیزی ثبت نشده است.'));
function panel(){
 const markets=records('market').sort((a,b)=>a.data.date.localeCompare(b.data.date)),bookings=records('booking');
 switch(section){
 case 'overview':return `<div class="voicehero"><div><h3>${t('Hva vil du gjøre?','What would you like to do?','چه کاری انجام بدهم؟')}</h3><p>${t('Si «ordremodus» eller «sett ventetid til 15 minutter».','Say “Order Mode” or “set wait time to 15 minutes”.','بگویید «حالت سفارش» یا «زمان انتظار ۱۵ دقیقه».')}</p></div>${iconBtn('voice','mic',t('Snakk','Speak','صحبت'),'bigmic circle')}</div>`+metrics([[t('Aktive ordrer','Active orders','سفارش‌های فعال'),queue.filter(o=>o.status<3).length],[t('Ventetid','Wait time','زمان انتظار'),config.eta+' min'],[titleSet().bookings,bookings.filter(o=>o.data.status==='new').length],[titleSet().markets,markets.filter(r=>r.data.end>=today()).length]])+`<div class="row"><h3>${t('Kommende markeder','Upcoming markets','بازارهای آینده')}</h3>${iconBtn('record:market','plus',titleSet().markets)}</div>`+cardsList('market',markets.filter(r=>r.data.end>=today()).slice(0,5));
 case 'menu':return `<div class="row"><h3>${t('Retter','Dishes','غذاها')}</h3>${button('edit:new',ic('plus')+t('Legg til','Add dish','افزودن'),'btn sun')}</div>`+config.menu.filter(p=>!p.hidden).map(p=>`<div class="record"><div class="flex">${photo(p)}<div><b>${esc(nameOf(p))}</b><p>${money(p.price)} · ${truckName(p.truck)}</p></div></div><div class="flex">${button('sold:'+p.id,p.sold?sold():t('Tilgjengelig','Available','موجود'),'pill '+(p.sold?'pink':''))}${iconBtn('edit:'+p.id,'edit',nameOf(p))}</div></div>`).join('');
 case 'markets':return button('record:market',ic('plus')+t('Nytt marked','New market','بازار جدید'),'btn sun')+cardsList('market',markets);
 case 'bookings':return button('record:booking',ic('plus')+t('Ny booking','New booking','رزرو جدید'),'btn sun')+cardsList('booking',bookings);
 case 'finance':return finances();
 case 'qr':return `<div class="qr"><div>${select(t('Lenke','Destination','مقصد'),'destination',[['home','Street Duo'],['taco','Taco Truck'],['crepe','Crêpe Truck'],['menu-taco','Taco · '+titleSet().menu],['menu-crepe','Crêpe · '+titleSet().menu],['booking',titleSet().bookings],['display',t('Henteskjerm','Pickup screen','تابلوی سفارش')]],'menu-taco')}<a class="textlink" id="target"></a><a class="btn dark full" id="download" download="StreetDuo.png">${t('Last ned QR-kode','Download QR','دانلود QR')}</a></div><canvas id="qr"></canvas></div>`;
 case 'settings':return `<div class="notice">${tests()}</div><form id="settings">${field(t('Ventetid (min)','Wait (min)','انتظار (دقیقه)'),'eta','number',config.eta,true,'min="1" max="180"')+select(t('Valuta','Currency','ارز'),'currency',[['NOK','NOK'],['SEK','SEK']],config.currency)}
 ${['taco','crepe'].map(s=>`<label class="checkline"><input type="checkbox" name="${s}" ${config.pause.includes(s)?'checked':''}>${t('Pause','Pause','توقف')} · ${truckName(s)}</label>`).join('')}
 ${submitButton(txtSave())}</form><br><h3>${t('Firma','Company','شرکت')}</h3><form id="company">${field(t('Navn','Name','نام'),'name','text',records('profile')[0]?.data.name||'Street Duo')+field(t('Kontakt','Contact','تماس'),'contact','text',records('profile')[0]?.data.contact||'',false)+notesField(records('profile')[0]?.data.notes)+submitButton(txtSave())}</form>`
 }
}
async function changeCfg(next){
 if(role){try{rev=await rpc('config',{rev,config:next})}catch(e){if(e.message==='refresh')throw problem(stale());throw e}}
 else if(demo()&&preview){put('trial',next)}else throw problem(t('Logg inn','Sign in','وارد شوید'));
 savedConfig=config;config=next;if(active==='manage')renderDesk()
}
async function saveRecord(kind,id,data){
 let old=desk.records.find(r=>r.id===id),record={kind,id:id||uid(),data,changed:old?.changed};
 if(role){await rpc('save',record);desk=await rpc('desk')}
 else if(preview&&demo()){localDesk.records=[record,...localDesk.records.filter(r=>r.id!==record.id)];put('localDesk',localDesk);desk=localDesk}
 else throw Error();
 if(active==='manage')renderDesk();return record
}
function settingsForm(){
 formHandler('#settings',async d=>{await changeCfg({...config,eta:+d.eta,currency:d.currency,pause:['taco','crepe'].filter(k=>d[k])});say(txtSave()+' ✓')});
 formHandler('#company',async d=>{await saveRecord('profile',records('profile')[0]?.id,d);say(txtSave()+' ✓')})
}
function editDish(id){
 let p=itemBy(id)||{truck:'taco',id:uid(),price:99};
 modal(`<h3>${titleSet().menu}</h3><form id="dishform">
 ${select(t('Vogn','Truck','ماشین'),'truck',truckOptions().slice(1),p.truck)+field(t('Navn','Name','نام'),'title','text',nameOf(p)==='–'?'':nameOf(p),true,'maxlength="70"')+field(t('Pris','Price','قیمت'),'price','number',p.price,true,'min="1" max="9999"')+field(t('Beskrivelse','Description','توضیحات'),'description','text',descOf(p),true,'maxlength="200"')+field(t('Allergener','Allergens','حساسیت'),'allergens','text',allergens(p),true,'maxlength="150"')}
 ${submitButton(txtSave())}${id==='new'?'':button('archive:'+id,t('Fjern fra menyen','Remove from menu','حذف از منو'),'textlink')}</form>`,'sheetbody');
 formHandler('#dishform',async d=>{
 let n={...p,...d,price:+d.price};for(let [key,val] of [['title',nameOf(p)],['allergens',allergens(p)],['description',descOf(p)]])if(d[key]===val&&!p[key])delete n[key];
 await changeCfg({...config,menu:id==='new'?[...config.menu,n]:config.menu.map(i=>i.id===id?n:i)});close()})
}
function recordEdit(type,id){
 const d=desk.records.find(r=>r.id===id)?.data||{},market=type==='market';
 modal(`<h3>${market?titleSet().markets:titleSet().bookings}</h3><form id="rec">
 ${field(market?t('Marked','Market','بازار'):t('Arrangement','Event','مراسم'),market?'title':'event','text',d.title||d.event)+field(t('Sted','Location','مکان'),'location','text',d.location)}
 <div class="twocol">${field(t('Fra','From','از'),'date','date',d.date||today())+field(t('Til','Until','تا'),'end','date',d.end||d.date||today())}</div>
 ${select(t('Vogn','Truck','ماشین'),'truck',truckOptions(),d.truck)+select(t('Status','Status','وضعیت'),'status',market?statusMarket():statusBooking(),d.status)}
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

function ledger(){return [...records('entry').map(r=>r.data),...desk.sales.map(s=>({...s,kind:'in',label:'#'+s.num,date:s.date.slice(0,10)}))].filter(e=>e.currency===financeCur&&(financialTruck==='both'||e.truck===financialTruck)&&(filterPeriod==='all'||e.date.startsWith(today().slice(0,+filterPeriod))))}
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
function makeQR(){
 const s=$('[name=destination]');if(!s)return;
 const draw=()=>{let url=siteBase()+'#'+s.value;$('#target').href=url;$('#target').textContent=url;
 if(!window.qrcode)return;let qr=qrcode(0,'M');qr.addData(url);qr.make();let n=qr.getModuleCount(),cv=$('#qr'),ctx=cv.getContext('2d');cv.width=cv.height=(n+8)*22;ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle='black';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*22,(i+4)*22,22,22);$('#download').href=cv.toDataURL()};
 s.onchange=draw;draw();if(!window.qrcode){let lib=document.createElement('script');lib.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';lib.onload=()=>{if($('#qr'))draw()};lib.onerror=()=>say(errorMsg());document.head.append(lib)}
}
function managementChange(e){
 if(active!=='manage')return;
 if(e.target.name==='cur')financeCur=e.target.value;else if(e.target.name==='period')filterPeriod=e.target.value;else if(e.target.name==='ft')financialTruck=e.target.value;else return;
 renderDesk()
}
document.addEventListener('change',managementChange);
async function managementAction(k,v,x,b){
 switch(k){
 case 'home':return go('home');
 case 'demo':preview=true;return route();
 case 'quick':preview=true;return chooseMode();
 case 'logout':preview=false;setSession(null);section='overview';return go('home');
 case 'google':location.href=endpoint+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(siteBase())+'&code_challenge_method=s256&code_challenge='+await pkce();return;
 case 'section':section=v;return manage();
 case 'record':return recordEdit(v,x);
 case 'edit':return editDish(v);
 case 'sold':case 'archive':{let next=structuredClone(config);let p=next.menu.find(i=>i.id===v);if(k==='sold')p.sold=!p.sold;else {p.hidden=true;p.sold=true}await changeCfg(next);close();return}
 case 'csv':{let rows=[['Date','Truck','Type','Amount','Currency','Market','Label'],...ledger().map(e=>[e.date,e.truck,e.kind,e.amount,e.currency,e.market,e.label])];let csv=rows.map(a=>a.map(x=>'"'+String(x||'').replace(/^[=+@\-\\t]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));a.download='StreetDuo-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return}
 case 'entry':return entryForm();
 default:return kitchenAction(k,v,x,b)
 }
}
