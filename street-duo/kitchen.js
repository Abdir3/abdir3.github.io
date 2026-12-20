
let sound=get('sound',true),audioCtx,wakeLock,lastMove,loaded=false,editingMove=false,countdown,previousConfig,expectation,focused=false,queueStatus='ok',lastFetch=0;
const selected=o=>mode==='both'||mode===o.truck;
const speechOK=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
const prep=()=>t('Start tilberedning','Start preparing','شروع آماده‌سازی');
const mark=()=>t('Merk klar','Mark ready','آماده شد');
const collect=()=>t('Hentet','Collected','تحویل شد');
const readyLabels=()=>[prep(),mark(),collect()];
const tickTime=o=>{let s=Math.max(0,Math.floor((Date.now()-Date.parse(o.status===2&&o.ready?o.ready:o.created))/1000));return [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')};
function chooseMode(){
 modal(`<h3>${orderMode()}</h3><p>${t('Velg hvilke ordrer du vil se.','Choose your queue.','صف سفارش را انتخاب کنید.')}</p>${truckOptions().map(([id,n])=>button('focus:'+id,esc(n),'btn full '+(id==='both'?'dark':''))).join('')}`,'sheetbody')
}
async function wake(){try{if(!document.hidden&&'wakeLock'in navigator&&['kitchen','display'].includes(active)&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>wakeLock=null)}}catch{}}
function initAudio(){try{audioCtx??=new AudioContext();audioCtx.resume().catch(()=>{})}catch{}}
function ding(){if(!sound||!audioCtx)return;try{for(let i=0;i<2;i++){let osc=audioCtx.createOscillator(),vol=audioCtx.createGain();osc.frequency.value=[720,995][i];let at=audioCtx.currentTime+i*.14;vol.gain.setValueAtTime(.0001,at);vol.gain.exponentialRampToValueAtTime(.12,at+.015);vol.gain.exponentialRampToValueAtTime(.0001,at+.4);osc.connect(vol).connect(audioCtx.destination);osc.start(at);osc.stop(at+.43)}}catch{}}
function toggleFull(){try{if(document.fullscreenElement)document.exitFullscreen()?.catch(()=>{});else document.documentElement.requestFullscreen?.()?.catch(()=>{})}catch{}}
function exitFocus(){
 if(wakeLock)wakeLock.release().catch(()=>{});if(focused&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});focused=false;loaded=false;queueTag='';lastMove=null;queueSequence++;fingers.clear();clearTimeout(undoTimer)
}
const allStages=-1
function enterMode(m){if(m!==mode){lastMove=null;clearTimeout(undoTimer);kitchenPages=[0,0,0];laneInfo=[];queueSequence++}activeLane=allStages;mode=m;put('mode',mode);close();initAudio();focused=true;if(!document.fullscreenElement)toggleFull();if(active!=='kitchen')go('kitchen');else{drawKitchen();selectStage(allStages);return syncQueue()}}
let activeLane=allStages,lastSynced=0,queueSequence=0,queueDirty=false,barDirty=false,undoTimer;
const fingers=new Set(),frozen=()=>sheet.open||fingers.size>0;

const undoText=()=>t('Angre','Undo','بازگردانی');
const queueLabel=()=>t('Kø','Queue','صف')
const prepListLabel=()=>t('Retter i kø','Prep list','فهرست آماده‌سازی')
const queueToolsLabel=()=>t('Administrer kø','Manage queue','مدیریت صف')
const editTicketLabel=()=>t('Endre','Edit','ویرایش')
const ticketModules=()=>Promise.all([staffModule('ticket-editor.js'),staffModule('ticket-editor.css')])
const canHandleQueue=()=>service.orderTools&&['owner','manager'].includes(role)
async function openTicketTools(k,v,b){
 const area=viewKey
 if(!service.orderTools||editingMove||!role||active!=='kitchen')return
 await ticketModules()
 if(area!==viewKey||active!=='kitchen'||!role||!b.isConnected)return
 return cocoTicketEditor(k,v,b)
}
const toolsText=()=>t('Flere valg','More options','گزینه‌های بیشتر');
const soundText=()=>sound?t('Slå av lyd','Mute','قطع صدا'):t('Slå på lyd','Enable sound','فعال کردن صدا');
icons.pickupSearch='M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15.5 15.5 21 21'
const findLabel=()=>t('Finn ordre','Find order','یافتن سفارش')
const pauseText=()=>isPaused()?t('Åpne for ordrer','Resume orders','پذیرش سفارش‌ها'):t('Sett på pause','Pause orders','توقف سفارش‌ها');
const affected=()=>mode==='both'?fleet(true).map(v=>v.id):[mode],isPaused=()=>affected().length>0&&affected().every(m=>config.pause.includes(m));
function kbar(){
 if(site.sandbox)return `<div class="kbar"><div class="flex"><bdi>COCO Taco · TEST</bdi>
  <span class="connection" id="connection" role="status"></span></div>
  <div class="ktools">${langSelect()}${iconBtn('sound',sound?'sound':'mute',soundText(),'kbutton audio-toggle')}${iconBtn('home','close',t('Lukk','Close','بستن'),'kbutton')}</div></div>`
 return `<div class="kbar"><div class="flex"><span class="kbrand" dir="ltr">${cocoScript()}${service.siteTest?'<small>TEST</small>':service.demoOrders?'<small>DEMO</small>':''}</span>
 ${role==='kitchen'?`<bdi class="kselect">${esc(truckName(mode))}</bdi>`:button('mode','<bdi>'+esc(truckName(mode))+'</bdi>'+ic('down',18),'kselect')}
 <span class="connection" id="connection" role="status"></span></div>
 <div class="ktools">
 ${service.demoOrders||service.siteTest?'':iconBtn('walkup','plus',counterTitle(),'kbutton bright')}
 ${iconBtn('findTicket','pickupSearch',findLabel(),'kbutton find-ticket')}
  ${iconBtn('sound',sound?'sound':'mute',soundText(),'kbutton audio-toggle')}
 ${iconBtn('pause',isPaused()?'start':'pause',pauseText(),'kbutton pause-toggle '+(isPaused()?'stopped':''))}
 ${iconBtn('voice','mic',t('Snakk','Speak','صحبت'),'kbutton bright')}
 ${service.orderTools?button('moreKitchen',ic('menu',18)+'<span>'+queueLabel()+'</span>','kbutton queue-tools','aria-haspopup="dialog" aria-label="'+queueToolsLabel()+'"'):iconBtn('moreKitchen','menu',toolsText(),'kbutton')}
 </div></div>`
}
function kitchenTools(){
 const entry=(cmd,icon,label,cls='')=>button(cmd,ic(icon,22)+label,'kentry '+cls);
 modal(`<h3>${service.orderTools?queueToolsLabel():orderMode()}</h3><p dir="auto">${esc(truckName(mode))}${service.orderTools?' · '+stageTotal():''}</p>
 <div class="kentries">
 ${entry('findTicket','pickupSearch',findLabel(),'find-in-menu')}
 ${service.orderTools?entry('prepList','fork',prepListLabel(),'prep-list'):''}
 ${service.orderTools&&cashWaiting.some(selected)?entry('allCash','clock',cashLabel()+' · '+cashWaiting.filter(selected).length):''}
 ${canHandleQueue()?entry('removedTickets','undo',t('Nylig fjernet','Recently removed','به‌تازگی حذف‌شده')):''}
 ${canHandleQueue()&&service.siteTest?entry('clearStation','trash',t('Tøm testkø','Clear test queue','پاک کردن صف آزمایشی'),'clear-test'):''}
 ${visibleMessages().length?entry('pickupLog','clock',pickupTitle()):''}
 ${entry('adjust','settings',t('Ventetid og utsolgt','Wait time & sold out','زمان انتظار و اتمام موجودی'))}
 ${entry('voiceType','edit',t('Skriv kommando','Type command','نوشتن دستور'))}
 ${entry('full','expand',document.fullscreenElement?t('Avslutt fullskjerm','Leave fullscreen','خروج از تمام صفحه'):t('Fullskjerm','Fullscreen','تمام صفحه'))}
 ${service.demoOrders||service.siteTest?'':entry('walkup','plus',counterTitle())}
 ${role==='kitchen'?entry('logout','close',t('Logg ut','Sign out','خروج از حساب')):entry('quit','close',t('Avslutt ordremodus','Exit Order Mode','خروج از حالت سفارش'))}
 </div>`,'sheetbody service-tools')
}
// The previous ticket remains on screen until the authoritative read arrives.
// Keep its position, but never offer a second tap the write guard will ignore.
function lockQueueControls(){
 const actions='.ticket-actions button,.lane-pages button,.cashWaiting button,.reverse-order,.find-ticket,[data-do="moreKitchen"],[data-do="jump:-1"]'
 for(const el of app.querySelectorAll(actions)){
   if(el.disabled)continue
   el.disabled=true
   el.dataset.saving=''
 }
}
function queueWriting(value){
 editingMove=value
 if(value)queueSequence++
 if(active!=='kitchen')return
 if(value)lockQueueControls()
 else{
   for(const el of app.querySelectorAll('[data-saving]')){
     el.disabled=false
     delete el.dataset.saving
   }
   // Give the cook the full undo window after a slow network round trip.
   if(lastMove&&!undoTimer)undoTimer=setTimeout(()=>{lastMove=null;renderUndo()},10000)
 }
 connection()
}
function connection(){
 refreshCashCheck()
 sheet.querySelector('.te-prep .te-panel')?.checkList?.()
 const el=$('#connection');if(!el)return;
 const offline=queueStatus==='offline';
 const text=offline?t('Frakoblet','Offline','آفلاین'):editingMove?t('Lagrer…','Saving…','در حال ذخیره…'):isPaused()?paused():t('Tilkoblet','Connected','متصل');
 if(el.textContent!==text)el.textContent=text;
 el.className='connection '+(offline||isPaused()?'bad':'');
 const notices=$('#service-notices');if(!notices)return;
 const flags=[];
 if(offline)flags.push(ic('clock',17)+t('Sist oppdatert','Last sync','آخرین به‌روزرسانی')+' '+(lastSynced?new Date(lastSynced).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—'));
 if(isPaused())flags.push(ic('pause',16)+t('Tar ikke imot nye ordrer','New orders paused','سفارش جدید پذیرفته نمی‌شود'));
 if(mode==='both'&&!isPaused()){
   const count=affected().filter(id=>config.pause.includes(id)).length
   if(count)flags.push(ic('pause',16)+t('På pause','Paused','متوقف')+' · '+count)
 }
 if(!sound)flags.push(ic('mute',17)+t('Lyd av','Sound off','صدا قطع است'));
 const markup=flags.map(s=>'<span>'+s+'</span>').join('');
 if(notices.dataset.content!==markup){notices.dataset.content=markup;notices.innerHTML=markup}
}
// Keep unpaid numbers below the lanes. Incoming cash requests should not
// move a cook's next button or affect the queue, timers, audio or voice.
let cashWaiting=[]
const cashLabel=()=>channelName('cash')
const cashTestNotice=()=>t('Testbestilling. Ikke ta imot penger.','Test order. Do not take money.','سفارش آزمایشی است. پول نگیرید.')
const cashStale=()=>t('Ikke lenger til betaling. Sjekk køen før du tar imot penger.','No longer awaiting payment. Check the queue before taking money.','دیگر در انتظار پرداخت نیست. پیش از دریافت پول، صف را بررسی کنید.')
const cashOfflineText=()=>t('Vent på tilkobling før du tar imot penger.','Wait for a connection before taking money.','پیش از دریافت پول منتظر اتصال بمانید.')
const cashBlocked=()=>!navigator.onLine||queueStatus==='offline'||!lastSynced||Date.now()-lastSynced>12000
function cashButton(o){
 const detail=`<bdi dir="ltr">${pickupCode(o)}</bdi><span>${mode==='both'?`<bdi>${esc(o.truckName)}</bdi>`:''}<bdi>${money(o.amount)}</bdi></span>`
 return button('cashTicket:'+o.id,detail,'cash-number','aria-haspopup="dialog"')
}
// Keep the short cash list simple. During rushes only mount one group of
// buttons. A number search must still cover every slip at this station.
const cashPageSize=24
function checkCashDirectory(){
 if(!sheet.open)return
 const list=sheet.querySelector('.cash-directory')
 if(!list)return
 const current=new Set(cashWaiting.filter(selected).map(o=>o.id))
 for(const el of list.querySelectorAll('.cash-number')){
   // Keep a withdrawn number in its old slot until the next search.
   if(!current.has(el.dataset.do.slice('cashTicket:'.length)))el.disabled=true
 }
}
function cashDirectory(rows){
 const label=t('Hentenummer','Pickup number','شمارهٔ سفارش')
 const previous=t('Forrige','Previous','قبلی'),next=t('Neste','Next','بعدی')
 modal(`<h3>${cashLabel()} · <bdi>${rows.length}</bdi></h3>
   <label class="cash-filter">${ic('pickupSearch',20)}
     <input id="cash-code" type="search" inputmode="numeric" enterkeyhint="done"
       autocomplete="off" maxlength="14" placeholder="${label}" aria-label="${label}">
   </label>
   <div class="cash-pages">
     <button type="button" aria-label="${previous}">${ic('prev',20)}</button>
     <bdi dir="ltr" role="status"></bdi>
     <button type="button" aria-label="${next}">${ic('next',20)}</button>
   </div>
   <div class="cash-directory"></div>`,'sheetbody cash-directory-sheet cash-index')
 const input=sheet.querySelector('#cash-code'),list=sheet.querySelector('.cash-directory')
 const pages=sheet.querySelector('.cash-pages'),range=pages.querySelector('bdi')
 const [back,forward]=pages.querySelectorAll('button')
 let start=0,results=rows
 function draw(){
   const end=Math.min(start+cashPageSize,results.length)
   back.disabled=!start
   forward.disabled=end>=results.length
   range.textContent=results.length?(start+1)+'–'+end+' / '+results.length:'0'
   list.innerHTML=results.length?results.slice(start,end).map(cashButton).join(''):
     '<p role="status">'+t('Ingen ubetalte med dette nummeret.','No unpaid order with this number.','سفارش پرداخت‌نشده‌ای با این شماره پیدا نشد.')+'</p>'
   checkCashDirectory()
   list.scrollTop=0
 }
 back.onclick=()=>{if(start){start-=cashPageSize;draw()}}
 forward.onclick=()=>{if(!forward.disabled){start+=cashPageSize;draw()}}
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}}
 input.oninput=()=>{
   // Re-read the latest slips only on a deliberate search or clear. Keep
   // page positions stable as the queue changes under the cashier's hand.
   const all=cashWaiting.filter(selected)
   sheet.querySelector('h3 bdi').textContent=all.length
   const value=numerals(input.value).replace(/^[d#]\s*/,'')
   results=!value?all:/^\d{1,10}$/.test(value)?all.filter(o=>o.pickup===+value):[]
   start=0
   draw()
 }
 draw()
}
function allCash(){
 if(active!=='kitchen'||!role)return
 const rows=cashWaiting.filter(selected)
 if(!rows.length)return say(cashStale())
 if(rows.length>cashPageSize)return cashDirectory(rows)
 // Freeze positions during selection. cashDialog resolves the ID against
 // the current queue before allowing staff to confirm an amount.
 modal(`<h3>${cashLabel()} · ${rows.length}</h3><p>${t('Velg nummeret kunden viser.','Select the customer’s number.','شمارهٔ مشتری را انتخاب کنید.')}</p>
   <div class="cash-directory">${rows.map(cashButton).join('')}</div>`,'sheetbody cash-directory-sheet')
}
function cashStrip(){
 const strip=$('.cashWaiting')
 if(!strip)return
 const orders=cashWaiting.filter(selected)
 if(!orders.length){strip.replaceChildren();return}
 let list=strip.querySelector('.cash-list')
 if(!list){
   strip.innerHTML=`<button type="button" class="cash-heading" data-do="allCash" aria-haspopup="dialog"><strong>${cashLabel()} <b></b></strong>
    <small>${t('Vis alle','View all','مشاهدهٔ همه')} ${ic('next',15)}</small></button><div class="cash-list"></div>`
   list=strip.querySelector('.cash-list')
 }
 strip.querySelector('.cash-heading b').textContent=orders.length
 const visible=orders.slice(0,cashPageSize)
 const ids=new Set(visible.map(o=>o.id))
 for(const el of [...list.children])if(!ids.has(el.dataset.do.split(':')[1]))el.remove()
 const mounted=new Set([...list.children].map(el=>el.dataset.do))
 for(const o of visible){
   if(mounted.has('cashTicket:'+o.id))continue
   list.insertAdjacentHTML('beforeend',cashButton(o))
 }
}
function cashDialog(id){
 if(active!=='kitchen'||!role||editingMove)return
 const o=cashWaiting.find(row=>row.id===id&&selected(row))
 if(!o)return say(cashStale())
 const label=o.siteTest?t('Simuler betaling','Simulate payment','شبیه‌سازی پرداخت'):t('Kontanter mottatt','Cash received','وجه نقد دریافت شد')
 modal(`<div class="cash-check" data-id="${esc(id)}" data-truck="${esc(o.truck)}" data-pickup="${o.pickup}" data-cents="${Math.round(o.amount*100)}">
   <strong>${cashLabel()} · ${o.siteTest?'TEST':t('Ikke betalt','Unpaid','پرداخت‌نشده')}</strong>
   <h3><bdi dir="ltr">${pickupCode(o)}</bdi> <bdi>${money(o.amount)}</bdi></h3>
   <div><bdi>${esc(o.truckName)}</bdi> · <bdi>${esc(o.name)}</bdi></div>
   <div class="ticketlines">${lines(o)}</div>
   <div class="cash-actions">
    <p>${o.siteTest?cashTestNotice():t('Sjekk nummeret og ta imot pengene før du bekrefter.','Check the number and collect the cash before confirming.','پیش از تأیید، شماره را بررسی و وجه نقد را دریافت کنید.')}</p>
    <div class="err" role="alert"></div>
    ${button('confirmCash',ic('check')+label,'btn dark full','disabled')}
    ${service.orderTools?button('dismissCash',ic('trash',17)+t('Fjern ubetalt ordre','Remove unpaid order','حذف سفارش پرداخت‌نشده'),'remove-slip','disabled'):''}
   </div>
 </div>`,'sheetbody cash-dialog')
 refreshCashCheck()
}
function refreshCashCheck(){
 const box=sheet.open&&sheet.querySelector('.cash-check')
 if(!box)return
 const shown=box.dataset
 const o=cashWaiting.find(row=>row.id===shown.id&&row.truck===shown.truck&&row.pickup===+shown.pickup&&
   Math.round(row.amount*100)===+shown.cents&&selected(row))
 const btn=box.querySelector('[data-do=confirmCash]')
 const error=box.dataset.error||(!o||Date.parse(o.expiresAt)<=Date.now()?cashStale():cashBlocked()?cashOfflineText():'')
 const alert=box.querySelector('.err')
 const message=error||box.dataset.warning||''
 if(alert.textContent!==message){
   alert.textContent=message
   box.querySelector('.cash-actions p').hidden=!!message&&!service.siteTest
 }
 btn.disabled=!!(editingMove||error)
 const dismiss=box.querySelector('[data-do=dismissCash]')
 if(dismiss)dismiss.disabled=btn.disabled
 if(!btn.disabled)return o
}
async function confirmCash(btn){
 const box=btn.closest('.cash-check')
 if(active!=='kitchen'||!role||!sheet.open||!box?.isConnected||editingMove)return
 const o=refreshCashCheck()
 if(!o)return
 queueWriting(true)
 btn.disabled=true;btn.setAttribute('aria-busy','true')
 try{
   await rpc('confirmCash',{id:o.id,truck:o.truck,pickup:o.pickup,cents:Math.round(o.amount*100)})
   if(active!=='kitchen')return
   cashWaiting=cashWaiting.filter(row=>row.id!==o.id)
   queueTag=''
   if(box.isConnected)close()
   patchTickets()
   say(pickupCode(o)+' · '+t('Betalt og lagt i køen','Paid and added to queue','پرداخت شد و به صف اضافه شد'))
 }catch(e){
   if(e.message==='unavailable')box.dataset.error=o.siteTest?cashStale():t('Bestillingen er ikke tilgjengelig. Ikke ta betalt. Gi tilbake eventuelle kontanter.','Order unavailable. Do not charge. Return any cash received.','سفارش در دسترس نیست. پول نگیرید. اگر پول گرفته‌اید، آن را برگردانید.')
   else if(e.message==='stale')box.dataset.error=cashStale()
   else box.dataset.warning=t('Sjekk køen før du prøver igjen. Ikke ta betalt to ganger.','Check the queue before retrying. Do not collect twice.','پیش از تلاش دوباره صف را بررسی کنید. دوباره پول نگیرید.')
 }finally{
   if(active==='kitchen'&&role)await syncQueue().catch(()=>{queueStatus='offline';connection()})
   queueWriting(false)
   btn.removeAttribute('aria-busy')
   refreshCashCheck()
 }
}
// Delivery belongs to the pickup message, never the payment confirmation.
// Only the provider's verified 'delivered' status earns the green check.
let recentPickup=[]
const pickupTitle=()=>t('Hente-SMS','Pickup texts','پیامک‌های تحویل')
function pickupBadge(state){
 if(!state)return ''
 let tone='pending',icon='clock',label
 if(state==='delivered'){
   tone='delivered';icon='check';label=t('SMS levert','SMS delivered','پیامک تحویل شد')
 }else if(state==='failed'||state==='undelivered'){
   tone='failed';icon='info';label=t('SMS ikke levert','SMS failed','پیامک نرسید')
 }else if(state==='skipped'){
   tone='skipped';icon='info';label=t('SMS ikke sendt','SMS not sent','پیامک ارسال نشد')
 }else if(state==='queued'||state==='sending'){
   label=t('Sender SMS','Sending SMS','در حال ارسال پیامک')
 }else if(state==='sent'){
   label=t('SMS sendt','SMS sent','پیامک ارسال شد')
 }else{
   tone='unconfirmed';icon='info';label=t('SMS ubekreftet','SMS unconfirmed','تحویل نامشخص')
 }
 return `<span class="pickup-badge ${tone}">${ic(icon,16)}${label}</span>`
}
function ticketMessage(o){
 if(o.pickupSms)return pickupBadge(o.pickupSms)
 return o.smsIssue?`<span class="sms-failed">${t('Sjekk hentenummeret · SMS ubekreftet','Check pickup number · SMS unconfirmed','شمارهٔ سفارش را صدا بزنید · تحویل پیامک نامشخص است')}</span>`:''
}
function visibleMessages(){
 if(!role||service.demoOrders)return []
 return active==='kitchen'?recentPickup.filter(selected):desk.stats?.pickupMessages||[]
}
function pickupSummary(m){
 const latest=visibleMessages()
 const row=m?(m.from>=2&&(queue.find(o=>o.num===m.num&&o.pickupSms)||latest.find(o=>o.num===m.num))):latest[0]
 if(!row?.pickupSms)return ''
 const id=`<bdi dir="ltr">${pickupCode(row)}</bdi>`
 const label=`<span class="pickup-ref">${id} <bdi>${esc(truckName(row.truck))}</bdi></span>`
 return button('pickupLog',(m?'':label)+pickupBadge(row.pickupSms)+ic('next',16),'pickup-summary','aria-haspopup="dialog"')
}
function pickupRows(){
 return visibleMessages().map(o=>{
   const time=new Date(o.ready).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Oslo'})
   return `<li><div><strong><bdi dir="ltr">${pickupCode(o)}</bdi> · <bdi>${esc(truckName(o.truck))}</bdi></strong>
   <small>${statusName(o.status)} · ${time}</small></div>${pickupBadge(o.pickupSms)}</li>`
 }).join('')
}
function refreshPickupRows(){
 const list=$('#pickup-log')
 if(!list)return
 const html=pickupRows()
 if(list.dataset.render!==html){list.dataset.render=html;list.innerHTML=html}
}
function openPickupLog(){
 if(!role||!visibleMessages().length)return
 modal(`<h3>${pickupTitle()}</h3>
 <p>${t('Siste 8 fra de siste 24 timene. Klokkeslettet viser når maten var klar.','Last 8 in 24 hours. Times show when food was ready.','۸ مورد اخیر در ۲۴ ساعت گذشته. زمان آماده شدن غذا نمایش داده می‌شود.')}</p>
 <ul id="pickup-log" aria-live="polite"></ul>
 <p class="delivery-help">${t('«Sendt» venter på leveringsrapport. «Levert» betyr at operatøren har meldt levering. Be kunden sjekke søppelpost hvis meldingen mangler.',
 'Sent means delivery is still unconfirmed. Delivered is a carrier report. Ask guests to check spam if a text is missing.',
 '«ارسال شد» یعنی هنوز تحویل تأیید نشده است. «تحویل شد» گزارش اپراتور است. اگر مشتری پیامک را ندیده، از او بخواهید هرزنامه‌ها را بررسی کند.')}</p>`,'sheetbody pickup-history')
 refreshPickupRows()
}
const ticketKey=o=>o.num+'-'+o.status;
const queueFor=s=>queue.filter(o=>o.status===s&&selected(o)).sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)||(a.pickup??a.num)-(b.pickup??b.num));
const prepLines=o=>!o.packed?.length?lines(o):o.items.map((i,n)=>{
 const done=o.packed.includes(n)
 return `<div class="prep-line ${done?'packed':''}">${done?ic('check',17):''}${lines({items:[i]})}</div>`
}).join('')
const ticketStamp=o=>JSON.stringify([o.revision,o.items,o.pickup,o.note,o.created,o.name,o.ready,o.refunded,o.channel,o.vippsSimulated,o.siteTest,truckName(o.truck),truckPaint(o.truck)]);
function ticketHTML(o){
 const s=o.status,code=pickupCode(o)
 const channel=o.demo?demoName():o.vippsSimulated?simulatedWalletLabel():channelName(o.channel)+(o.siteTest?' · TEST':'')
 const action=s===0?t('Start','Start','شروع'):readyLabels()[s]
 return `<article class="ticket" data-stamp="${esc(ticketStamp(o))}" data-revision="${o.revision||0}" data-ticket="${ticketKey(o)}">
 <div class="ticket-top">
   <span class="ticket-stage">${statusName(s)}</span>
   <bdi class="num${code.length>5?' extended':''}" dir="ltr">${code}</bdi>
   <span class="ticket-clock" dir="ltr">${ic('clock',15)}<span class="timer" data-time="${o.num}">${tickTime(o)}</span></span>
   <strong data-priority="${o.num}"></strong>
 </div>
 <div class="ticket-copy">
   <div class="priority">
    ${mode==='both'?`<span class="ticket-truck" style="--vehicle:${currentPaint(o.truck)}"><bdi>${esc(truckName(o.truck))}</bdi></span>`:''}
    ${o.name&&!o.demo?`<bdi>${esc(o.name)}</bdi>`:''}<span class="ticket-channel">${esc(channel)}</span>
   </div>
   <div class="ticketlines">${prepLines(o)}</div>
   ${o.note?`<p class="warn"><strong>!</strong><bdi>${esc(o.note)}</bdi></p>`:''}
   ${o.kitchenNote?`<div class="prep-note">${ic('edit',15)}<bdi>${esc(o.kitchenNote)}</bdi></div>`:''}
   <div class="ticket-message" role="status" data-sms="${esc(o.pickupSms||String(o.smsIssue))}">${ticketMessage(o)}</div>
 </div>
 <div class="ticket-actions">
  ${button('options:'+o.num,ic(service.orderTools?'edit':'menu',15)+'<span>'+(service.orderTools?editTicketLabel():t('Info','Info','جزئیات'))+'</span>','moreopt','aria-haspopup="dialog" aria-label="'+(service.orderTools?editTicketLabel():t('Valg','Options','گزینه‌ها'))+' '+code+'"')}
  ${button('move:'+o.num+':'+s,action+ic(s===2?'check':'arrow',19),'btn nextstage','aria-label="'+readyLabels()[s]+' '+code+'"')}
 </div></article>`
}
const emptyLane=s=>`<div class="vacant">${ic(s===0?'clock':s===1?'fork':'check',26)}<p>${s===0?t('Venter på ordrer','Waiting for orders','منتظر سفارش'):t('Ingen ordrer','No orders','سفارشی نیست')}</p></div>`;
// Keep a separate page for incoming, preparing and ready tickets. The full
// counts come from the same database snapshot as the visible tickets.
let kitchenPages=[0,0,0],laneInfo=[],laneFilter=null,loadingPages=null,queueTag=''
const laneCount=s=>laneFilter===mode&&laneInfo[s]?laneInfo[s].count:queueFor(s).length
const stageTotal=()=>laneCount(0)+laneCount(1)+laneCount(2)
function stageFilters(){
 const label=s=>s===allStages?t('Alle','All','همه'):statusName(s)
 return `<div class="kjump" role="group" aria-label="${orderMode()}">${[allStages,0,1,2].map(s=>button('jump:'+s,
   `<span>${label(s)}</span><b data-count="${s}">${s===allStages?stageTotal():laneCount(s)}</b>`,
   s===allStages?'every-stage':'lane'+s)).join('')}</div>`
}
// Keep the oldest work in every stage in sight. A quiet shift keeps the
// full list. Hysteresis prevents a changing total from flipping the layout.
function arrangeService(){
 const board=$('.lanes')
 if(!board)return
 const total=stageTotal(),busy=total>=(board.classList.contains('rush')?7:12)
 board.classList.toggle('rush',busy)
 const tab=$('.kjump .every-stage span')
 const label=busy?t('Oversikt','Overview','نمای کلی'):t('Alle','All','همه')
 if(tab.textContent!==label)tab.textContent=label
 if(!busy)return
 // Reserve one slot per occupied stage, then share spare slots in FIFO
 // order. CSS chooses three, six or nine slots according to screen width.
 const lists=[0,1,2].map(s=>board.querySelectorAll('.lane'+s+' [data-ticket]'))
 let rank=0
 for(let i=0;i<Math.max(...lists.map(l=>l.length));i++){
   for(const list of lists){
     const row=list[i]
     if(!row)continue
     const band=String(Math.min(4,1+Math.floor(rank++/3)))
     if(row.dataset.band!==band)row.dataset.band=band
   }
 }
}
const chooseQueueRange=()=>t('Velg plass i køen','Jump to queue position','انتخاب جایگاه در صف')
// A guest knows a pickup number, not its current page or stage. Keep exact
// searches out of polling. They can reveal a ticket, never advance it.
function findTicket(){
 if(active!=='kitchen'||!role||site.sandbox||editingMove||loadingPages)return
 const station=mode
 const label=t('Hentenummer','Pickup number','شمارهٔ سفارش')
 modal(`<h3>${findLabel()}</h3><p>${esc(truckName(station))}</p>
   <form id="find-ticket">
    <label for="find-code">${label}</label>
    <div class="find-line"><input type="text" id="find-code" dir="ltr" inputmode="numeric" enterkeyhint="search" autocomplete="off" maxlength="14" placeholder="${service.siteTest||service.demoOrders?'D':'#'}042" required>
    <button type="submit" class="btn dark">${ic('pickupSearch')}${t('Finn','Find','جستجو')}</button></div>
    <div class="find-note" role="status"></div><div class="find-results"></div>
   </form>`,'sheetbody ticket-search')
 const form=$('#find-ticket'),input=$('#find-code'),submit=form.querySelector('button')
 const note=form.querySelector('.find-note'),results=form.querySelector('.find-results')
 const here=()=>sheet.open&&form.isConnected&&active==='kitchen'&&station===mode&&role
 input.focus()
 input.oninput=()=>{note.textContent='';results.replaceChildren()}
 form.onsubmit=async event=>{
   event.preventDefault()
   if(!here()||submit.disabled)return
   input.oninput()
   const value=numerals(input.value).replace(/^[d#]\s*/,'')
   if(!/^\d{1,10}$/.test(value)||+value<1||+value>2147483647){
     note.textContent=t('Skriv inn hentenummeret.','Enter the pickup number.','شمارهٔ سفارش را وارد کنید.')
     input.select()
     return
   }
   input.readOnly=true;submit.disabled=true
   note.textContent=t('Søker …','Searching…','در حال جستجو…')
   try{
     const pickup=+value
     const {matches}=await rpc('queue',{station,demo:!!service.demoOrders,findPickup:pickup,pages:[0,0,0]})
     if(!here())return
     if(!Array.isArray(matches))throw Error('unavailable')
     const unpaid=cashWaiting.filter(row=>selected(row)&&row.pickup===pickup)
     const all=matches.concat(unpaid)
     const reveal=match=>{
       if(!here())return
       if(match.id)return cashDialog(match.id)
       return revealTicket(match,pickup)
     }
     if(all.length===1)return await reveal(all[0])
     if(!all.length){
       note.textContent=t('Ingen aktiv ordre med dette nummeret.','No active order with this number.','سفارش فعالی با این شماره پیدا نشد.')
       input.select()
       return
     }
     // Each truck starts its own numbering every day. Never guess a truck.
     note.textContent=t('Velg riktig vogn','Choose the truck','ماشین را انتخاب کنید')
     for(const match of all){
       const row=document.createElement('button')
       row.type='button';row.className='kentry'
       row.style.setProperty('--vehicle',currentPaint(match.truck))
       row.innerHTML=`<bdi>${esc(truckName(match.truck))}</bdi><span>${match.id?cashLabel():statusName(match.stage)}</span>${ic('next',16)}`
       row.onclick=()=>Promise.resolve(reveal(match)).catch(()=>say(errorMsg()))
       results.append(row)
     }
   }catch{
     if(here())note.textContent=t('Søk feilet. Prøv igjen.','Search failed. Try again.','جستجو انجام نشد. دوباره تلاش کنید.')
     else if(active==='kitchen')say(errorMsg())
   }finally{input.readOnly=false;submit.disabled=false}
 }
}
async function revealTicket(match,pickup){
 const {num,truck,stage,page}=match,board=$('.lanes')
 const pages=kitchenPages.slice()
 pages[stage]=page
 close()
 flushQueue()
 await loadPages(stage,pages)
 if(!board.isConnected||activeLane!==stage||sheet.open||loadingPages)return
 const row=queue.find(o=>o.num===num&&o.truck===truck&&o.status===stage&&(o.pickup??o.num)===pickup)
 const card=row&&board.querySelector('[data-ticket="'+ticketKey(row)+'"]')
 if(!card)return say(t('Køen ble endret. Søk igjen.','The queue changed. Search again.','صف تغییر کرد. دوباره جستجو کنید.'))
 highlightTicket(board,card)
 card.focus({preventScroll:true})
 card.scrollIntoView({block:card.clientHeight>board.clientHeight?'start':'center',behavior:'instant'})
}
function highlightTicket(board,card){
 const previous=board.querySelector('.located')
 if(previous!==card)previous?.classList.remove('located')
 card.classList.add('located')
 card.tabIndex=-1
}
function keepEditedTicket(card){
 if(!card?.isConnected||frozen()||!card.clientHeight)return
 const board=card.closest('.lanes')
 if(!board)return
 highlightTicket(board,card)
 // A keyboard or closing dialog may have scrolled the lane behind the
 // editor. Reveal only what is clipped, without moving the whole page.
 const box=board.getBoundingClientRect()
 const target=card.clientHeight<=box.height?card:card.querySelector('.nextstage')
 const row=target.getBoundingClientRect()
 if(row.bottom>box.bottom)board.scrollTop+=Math.ceil(row.bottom-box.bottom)
 else if(row.top<box.top)board.scrollTop-=Math.ceil(box.top-row.top)
}
function laneNav(s){
 const info=laneFilter===mode&&laneInfo[s]
 if(!info||info.count<=info.size)return ''
 const pages=Math.ceil(info.count/info.size),p=info.page
 const nav=(dest,text,label)=>button('pageTicket:'+s+':'+dest,text,'lane-turn',
   'aria-label="'+label+'"'+(dest<0||dest===p||dest>=pages?' disabled':''))
 const label=(p+1).toLocaleString(locale())+' / '+pages.toLocaleString(locale())
 return nav(0,'«',t('Først','First','اول'))+nav(p-1,'‹',t('Forrige side','Previous page','صفحهٔ قبلی'))+
   button('laneRanges:'+s,'<bdi dir="ltr">'+label+'</bdi>'+ic('down',17),'lane-range',
    'aria-haspopup="dialog" aria-label="'+chooseQueueRange()+' · '+label+'"')+
   nav(p+1,'›',t('Neste side','Next page','صفحهٔ بعدی'))+nav(pages-1,'»',t('Sist','Last','آخر'))
}
// Build the range picker only on request. Even a very large queue needs
// at most two taps without mounting hundreds of page controls on each poll.
function laneRanges(s,start){
 const info=laneInfo[s]
 if(!info||active!=='kitchen'||activeLane!==s)return
 const {size,count,page}=info,pages=Math.ceil(count/size)
 const group=Math.ceil(Math.sqrt(pages))
 const grouped=pages>48&&start===undefined
 const from=Math.min(start??0,Math.max(0,pages-1)),to=start===undefined?pages:Math.min(pages,from+group)
 let choices=''
 for(let i=from;i<to;i+=grouped?group:1){
   const end=Math.min(to,i+(grouped?group:1))
   const range=(i*size+1).toLocaleString(locale())+'–'+Math.min(count,end*size).toLocaleString(locale())
   choices+=button((grouped?'laneRanges:':'pickRange:')+s+':'+i,'<bdi dir="ltr">'+range+'</bdi>','range-choice',
     page>=i&&page<end?'aria-current="true"':'')
 }
 modal(`<h3>${statusName(s)} · ${count.toLocaleString(locale())}</h3>
  <p>${chooseQueueRange()}</p><div class="queue-ranges">${choices}</div>`,'sheetbody range-sheet')
}
// Page changes own the next queue read. Keep showing the last confirmed page
// until the server returns, and never let a background poll cancel the tap.
async function loadPages(stage,pages){
 const board=$('.lanes')
 if(!board||active!=='kitchen')return
 loadingPages=pages
 board.setAttribute('aria-busy','true')
 try{
   if(await syncQueue(pages)&&loadingPages===pages&&board.isConnected)selectStage(stage)
 }catch{
   if(loadingPages!==pages||!board.isConnected)return
   queueStatus='offline';connection()
   throw problem(errorMsg())
 }finally{
   if(loadingPages===pages){loadingPages=null;board.removeAttribute('aria-busy')}
 }
}
function turnLane(s,page){
 if(editingMove||activeLane!==s||!laneInfo[s]||page<0||page*laneInfo[s].size>=laneInfo[s].count)return
 const pages=kitchenPages.slice()
 pages[s]=page
 return loadPages(s,pages)
}
function column(s){
 const arr=queueFor(s);
 return `<section class="lane lane${s}" data-stage="${s}" aria-label="${statusName(s)}"><h3>${statusName(s)} <b data-count="${s}">${laneCount(s)}</b></h3>
 <div class="lane-pages">${laneNav(s)}</div><div class="stack">${arr.map(ticketHTML).join('')||emptyLane(s)}</div></section>`
}
function selectStage(n){
 activeLane=n;
 const board=$('.lanes')
 if(!board)return
 board.querySelector('.located')?.classList.remove('located')
 board.classList.toggle('all-stages',n===allStages)
 board.scrollTop=0
 for(const el of $$('.lane'))el.classList.toggle('selected',+el.dataset.stage===n);
 for(const el of $$('.kjump button'))el.setAttribute('aria-pressed',String(el.dataset.do==='jump:'+n))
}
function openStage(n){
 const board=$('.lanes')
 if(!board)return
 // Never present a previously browsed page as the head of the queue.
 if(n===allStages&&kitchenPages.some(Boolean))return loadPages(n,[0,0,0])
 if(loadingPages){queueSequence++;loadingPages=null;board.removeAttribute('aria-busy')}
 selectStage(n)
}
function refreshPickupSummary(){
 const box=$('#pickup-feedback')
 if(!box)return
 const html=pickupSummary(lastMove)
 if(box.dataset.render===html)return
 const focused=box.contains(document.activeElement)
 box.dataset.render=html;box.innerHTML=html
 if(focused)box.firstElementChild?.focus({preventScroll:true})
}
function renderUndo(){
 const box=$('#order-undo');if(!box)return;
 const m=lastMove;
 const station=m?.truck&&mode==='both'?`<bdi class="move-vehicle" style="--vehicle:${currentPaint(m.truck)}">${esc(truckName(m.truck))}</bdi>`:''
 box.innerHTML=`<div class="move-feedback">${m?`<span><bdi dir="ltr">${pickupCode(m)}</bdi>${station} · ${statusName(m.from)}</span>`:''}<div id="pickup-feedback"></div></div>${m?button('undo',ic('undo',18)+undoText(),'reverse-order'):''}`
 refreshPickupSummary()
 if(editingMove)lockQueueControls()
}
function rememberMove(num,from,status,undo=false,revision=0){
 clearTimeout(undoTimer);undoTimer=null
 const ticket=queue.find(o=>o.num===num)
 lastMove=undo?null:{num,revision,demo:num<0,siteTest:!!service.siteTest,truck:ticket?.truck,pickup:ticket?.pickup,from:status,status:from};
 renderUndo()
}
function drawKitchen(){
 if(active!=='kitchen')return;
 if(frozen()&&$('.lanes')){barDirty=true;return}
 barDirty=false;queueDirty=false;
 const shell=$('.lanes')?.dataset;
 if(!shell||shell.mode!==mode||shell.language!==lang){
  app.innerHTML=kbar()+`<div id="service-notices" role="status"></div>`+stageFilters()+`
  <div class="lanes" data-mode="${esc(mode)}" data-language="${lang}">${[0,1,2].map(column).join('')}</div>
  <section class="cashWaiting" aria-label="${cashLabel()}"></section>
  <div id="order-undo" role="status"></div>`;
  arrangeService();selectStage(activeLane);cashStrip();renderUndo()
 }else{
  $('.kbar').outerHTML=kbar();patchTickets()
 }
 connection();timers()
}
function timers(){
 if(active!=='kitchen')return;
 refreshCashCheck()
 const byId=new Map(queue.map(o=>[o.num,o])),first=new Map()
 if(!laneInfo[0]?.page)for(const o of queueFor(0))if(!first.has(o.truck))first.set(o.truck,o.num)
 const lead=new Set(first.values())
 $$('[data-time]').forEach(el=>{
   const o=byId.get(+el.dataset.time);if(!o)return
   const min=(Date.now()-Date.parse(o.created))/60000,goal=o.eta||config.eta
   const late=o.status<2&&min>=goal,soon=o.status<2&&min>=goal*.8
   el.className='timer '+(late?'late':soon?'soon':'')
   const over=Math.floor(min-goal)
   el.textContent=tickTime(o)
   const node=el.closest('.ticket')
   node.classList.toggle('urgent',late)
   const pickupAction=o.smsIssue?t('Rop opp','Call out','صدا بزنید'):t('Venter','Waiting','منتظر')
   const flag=node.querySelector('[data-priority]')
   flag.classList.toggle('lead',lead.has(o.num))
   flag.classList.toggle('callout',o.status===2&&!!o.smsIssue)
   const target=t('Mål','Goal','هدف')+' '+goal+' '+t('min','min','دقیقه')
   const delay=late&&over>=1?'+'+over+' '+t('min','min','دقیقه'):''
   flag.textContent=lead.has(o.num)?t('NESTE','NEXT','بعدی'):o.status===2?pickupAction:delay||target
 })
}
// Keep the current filter, scroll position and control nodes during polling.
function patchTickets(){
 if(active!=='kitchen')return;
 if(frozen()){queueDirty=true;return}
 queueDirty=false;
 cashStrip()
 $('.kjump [data-count="-1"]').textContent=stageTotal()
 for(const lane of $$('.lanes .lane')){
  const s=+lane.dataset.stage,list=queueFor(s),stack=lane.querySelector('.stack');
  for(const counter of $$('[data-count="'+s+'"]'))counter.textContent=laneCount(s);
  const bar=lane.querySelector('.lane-pages'),html=laneNav(s)
  if(bar.drawn!==html){bar.innerHTML=html;bar.drawn=html}
  const wanted=new Set(list.map(ticketKey)),mounted=new Map()
  for(const node of stack.querySelectorAll('[data-ticket]')){
    if(!wanted.has(node.dataset.ticket))node.remove()
    else mounted.set(node.dataset.ticket,node)
  }
  if(!list.length){if(!stack.querySelector('.vacant'))stack.innerHTML=emptyLane(s);continue}
  stack.querySelector('.vacant')?.remove();
  for(const [i,o] of list.entries()){
   const key=ticketKey(o),old=mounted.get(key);
   const stamp=ticketStamp(o);
   if(old&&old.dataset.stamp===stamp){
     // A delivery callback can arrive under a cook's finger. Keep the same button.
     const target=old.querySelector('.ticket-message'),state=o.pickupSms||String(o.smsIssue)
     if(target.dataset.sms!==state){target.dataset.sms=state;target.innerHTML=ticketMessage(o)}
     continue
   }
   const template=document.createElement('template');template.innerHTML=ticketHTML(o);
   const el=template.content.firstElementChild;el.dataset.stamp=stamp;
   if(old){
    // WebKit can scroll back to the focused article after a dialog closes.
    // Preserve the target and search outline as its contents change.
    old.dataset.stamp=stamp
    old.dataset.revision=el.dataset.revision
    old.replaceChildren(...el.children)
   }else{
    el.classList.add('incoming');stack.insertBefore(el,stack.children[i]||null)
   }
  }
 }
 arrangeService()
 refreshPickupSummary()
 if(editingMove)lockQueueControls()
 timers()
}
function flushQueue(){
 if(active!=='kitchen'||frozen())return;
 if(barDirty)drawKitchen();else if(queueDirty)patchTickets()
}
document.addEventListener('pointerdown',e=>{if(active==='kitchen')fingers.add(e.pointerId)},true);
const releaseTicket=e=>{
 if(!fingers.delete(e.pointerId))return;
 if(!fingers.size)setTimeout(flushQueue,90)
};
document.addEventListener('pointerup',releaseTicket,true);
document.addEventListener('pointercancel',releaseTicket,true);
window.addEventListener('blur',()=>{fingers.clear();flushQueue()});
sheet.addEventListener('close',flushQueue);
// A later staff action may supersede a queue read. Passive timers wait for
// the current read, and a response sent before disconnection cannot reopen
// the till or mark an old view as connected.
let readingQueue=0
async function syncQueue(pages=kitchenPages){
 const seq=++queueSequence,station=mode,view=viewKey
 if(!navigator.onLine){queueStatus='offline';connection();return false}
 const current=()=>active==='kitchen'&&view===viewKey&&seq===queueSequence&&mode===station&&role&&navigator.onLine
 const knownTag=loaded&&station===laneFilter&&pages===kitchenPages&&!editingMove&&!voiceBusy?queueTag:''
 let result
 readingQueue=seq
 try{
   result=await rpc('queue',{device,station,demo:!!service.demoOrders,withPickupSms:!service.demoOrders,withCash:!service.demoOrders&&!site.sandbox,pages,...(site.sandbox?{}:{queueTag:knownTag})})
 }catch(e){
   if(!current())return false
   throw e
 }finally{if(readingQueue===seq)readingQueue=0}
 if(!current())return false
 if(result.unchanged){
   // Restore the connection indicator and cash confirmation guard even
   // when the previous screen is still current.
   if(!knownTag||knownTag!==queueTag){queueTag='';return}
   lastSynced=Date.now();queueStatus='ok';connection()
   return true
 }
 queueTag=result.queueTag||''
 const data=Array.isArray(result)?result:result.tickets
 const waiting=result.cashWaiting||[]
 const cashChanged=waiting.length!==cashWaiting.length||waiting.some((o,i)=>o.id!==cashWaiting[i].id)
 cashWaiting=waiting
 if(cashChanged)checkCashDirectory()
 const history=result.pickupMessages||[]
 const historyChanged=JSON.stringify(history)!==JSON.stringify(recentPickup)
 recentPickup=history
 if(historyChanged)refreshPickupRows()
 const lanes=result.lanes||[]
 const known=new Set(queue.map(t=>t.num))
 const arrived=lanes.length?lanes[0].count>0&&(!laneInfo[0]?.count||
    lanes[0].newest>laneInfo[0].newest||lanes[0].count>laneInfo[0].count):
    data.some(n=>n.status===0&&selected(n)&&!known.has(n.num))
 const incoming=loaded&&laneFilter===station&&arrived
 const changed=laneFilter!==station||JSON.stringify(laneInfo)!==JSON.stringify(lanes)||JSON.stringify(queue)!==JSON.stringify(data)
 laneFilter=station;laneInfo=lanes
 if(lanes.length)kitchenPages=lanes.map(l=>l.page)
 queue=data;lastSynced=Date.now();queueStatus='ok';
 if(!loaded||!$('.lanes'))drawKitchen();else if(changed||historyChanged||cashChanged)patchTickets();
 connection();loaded=true;if(incoming)ding()
 return true
}
async function kitchen(){
 if(!role){
   history.replaceState({staffNext:'kitchen'},'','#manage')
   return route()
 }
 if(service.orderTools)ticketModules().catch(()=>{})
 mode=role==='kitchen'?service.truck:get('mode','both')
 if(!fleet().some(v=>v.id===mode))mode='both';
 loaded=false;lastSynced=0;activeLane=allStages;recentPickup=[];cashWaiting=[];laneInfo=[];loadingPages=null;kitchenPages=[0,0,0];await syncQueue();wake()
}
async function moveTicket(num,from,status,undo=false,revision=undo?lastMove?.revision:0){
 if(editingMove||voiceBusy&&lastMove?.num!==num)return;queueWriting(true);
 try{
  await rpc('move',{num,from,status,device,demo:num<0,...(revision?{revision}:{})});
  if(active!=='kitchen')return;
  rememberMove(num,from,status,undo,revision);
  if(sheet.open)close();
  await syncQueue()
 }catch(e){
  await syncQueue().catch(()=>{queueStatus='offline';connection()});
  throw problem(e.message==='stale'?stale():errorMsg())
 }finally{queueWriting(false)}
}
let changingService=false
const serviceTrucks=()=>fleet(true).filter(v=>mode==='both'||v.id===mode)
function setPause(){
 if(changingService)return
 const live=serviceTrucks()
 if(!live.length)return say(t('Ingen aktive vogner','No active trucks','ماشین فعالی نیست'))
 if(mode!=='both')return applyPause(live.map(v=>v.id),!isPaused())
 // A mixed shift must never reopen a previously paused truck by accident.
 const stopped=live.filter(v=>config.pause.includes(v.id))
 const current=new Set(stopped.map(v=>v.id))
 modal(`<h3>${t('Ordremottak','Taking orders','پذیرش سفارش')}</h3>
   <p>${t('Velg hvilke vogner som skal ta imot nye ordrer. Køen fortsetter som før.','Choose which trucks can take new orders. Existing tickets stay in the queue.','ماشین‌های پذیرندهٔ سفارش را انتخاب کنید. سفارش‌های فعلی در صف می‌مانند.')}</p>
   <form id="station-pause">
     <div class="service-presets">
       ${button('allOff',t('Pause alle','Pause all','توقف همه'),'')}
       ${button('allOn',t('Åpne alle','Resume all','فعال کردن همه'),'')}
     </div>
     ${live.map((v,i)=>`<label class="stock-row"><input type="checkbox" value="${i}" ${current.has(v.id)?'':'checked'}>
       <bdi>${esc(v.name)}</bdi><span></span></label>`).join('')}
     ${submitButton(txtSave())}
   </form>`,'sheetbody service-control')
 const form=$('#station-pause')
 const checks=[...form.querySelectorAll('input')]
 const update=()=>{
   for(const el of checks)el.parentNode.querySelector('span').textContent=el.checked?t('Aktiv','Enabled','فعال'):t('Pauset','Paused','متوقف')
   form.querySelector('button:not([type=button])').disabled=!checks.some((el,i)=>el.checked===current.has(live[i].id))
 }
 form.onchange=update
 for(const b of form.querySelectorAll('[data-do]'))b.onclick=e=>{
   e.stopPropagation()
   for(const el of checks)el.checked=b.dataset.do==='allOn'
   update()
 }
 update()
 formHandler('#station-pause',async()=>{
   const next=config.pause.filter(id=>!live.some(v=>v.id===id))
   checks.forEach((el,i)=>{if(!el.checked)next.push(live[i].id)})
   await saveServicePause(next)
 })
}
function applyPause(list,stop){
 const pause=config.pause.filter(s=>!list.includes(s))
 if(stop)pause.push(...list)
 return saveServicePause(pause)
}
async function saveServicePause(pause){
 if(changingService)return
 changingService=true
 const current=$('#station-pause')
 try{
   await changeCfg({...config,pause})
   if(active!=='kitchen')return
   if(current?.isConnected)close()
   drawKitchen()
   const n=serviceTrucks().filter(v=>pause.includes(v.id)).length
   say(n?t('Vogner på pause','Trucks paused','ماشین‌های متوقف')+' · '+n:t('Åpent','Open','باز است'))
 }finally{changingService=false}
}
function adjust(){
 const trucks=serviceTrucks()
 if(!trucks.length)return
 const wait=t('Ventetid (min)','Wait (min)','زمان انتظار (دقیقه)')
 const controls=trucks.map((v,k)=>{
   const items=config.menu.filter(p=>p.truck===v.id&&!p.hidden)
   return `<section class="station-stock" data-idx="${k}" ${k?'hidden':''}>
    <label class="service-wait">${wait}<input type="number" name="${k?'eta-'+k:'eta'}" inputmode="numeric" min="1" max="180" required value="${v.eta||config.eta}"></label>
    <div class="service-presets">${[5,10,15,20,30].map(n=>`<button type="button" value="${n}">${n}</button>`).join('')}</div>
    <div class="te-stock-line"><span>${items.length?sold():t('Ingen retter på menyen','No dishes on the menu','غذایی در منو نیست')}</span><output ${items.length?'':'hidden'}></output></div>
    ${!items.length&&role!=='kitchen'?button('setupMenu:'+v.id,ic('plus',18)+t('Gå til menyen','Open menu editor','ویرایش منو'),'btn dark full'):''}
    ${items.map(p=>`<label class="stock-row"><input type="checkbox" name="${esc(p.id)}" ${p.sold?'checked':''}><bdi>${esc(nameOf(p))}</bdi><span></span></label>`).join('')}
   </section>`
 }).join('')
 modal(`<h3>${t('Ventetid og utsolgt','Wait time & sold out','زمان انتظار و اتمام موجودی')}</h3>
   <form id="adjust">
   ${trucks.length>1?select(t('Matvogn','Food truck','ماشین غذا'),'where',trucks.map((v,i)=>[String(i),v.name]),'0'):`<bdi>${esc(trucks[0].name)}</bdi>`}
   ${controls}<div class="stock-apply">${submitButton(txtSave())}</div></form>
   <div class="station-links">${langSelect()}<a class="textlink" href="#display" target="_blank" rel="noopener">${t('Åpne henteskjerm','Open pickup screen','باز کردن نمایشگر')}</a></div>`,'sheetbody service-control')
 const form=$('#adjust'),panels=[...form.querySelectorAll('.station-stock')]
 const switcher=form.querySelector('select')
 const selectPanel=idx=>{panels.forEach((panel,k)=>{panel.hidden=k!==idx})}
 if(switcher)switcher.onchange=()=>selectPanel(+switcher.value)
 panels.forEach((panel,k)=>{
   const eta=panel.querySelector('input[type=number]')
   eta.oninvalid=()=>{if(switcher)switcher.value=String(k);selectPanel(k)}
   const presets=[...panel.querySelectorAll('.service-presets button')]
   for(const b of presets)b.onclick=()=>{eta.value=b.value;update()}
   const rows=[...panel.querySelectorAll('[type=checkbox]')]
   const update=()=>{
     for(const b of presets)b.setAttribute('aria-pressed',String(eta.value===b.value))
     panel.querySelector('output').textContent=rows.filter(el=>el.checked).length+' / '+rows.length
     for(const el of rows)el.parentNode.querySelector('span').textContent=el.checked?sold():t('Tilgjengelig','Available','موجود')
   }
   panel.oninput=update
   panel.onchange=update
   update()
 })
 formHandler('#adjust',async()=>{
   const delays=new Map(),stock=new Map()
   panels.forEach((panel,i)=>{
     const eta=+panel.querySelector('[type=number]').value
     if(eta!==(trucks[i].eta||config.eta))delays.set(trucks[i].id,eta)
     for(const el of panel.querySelectorAll('[type=checkbox]'))stock.set(el.name,el.checked)
   })
   await changeCfg({...config,trucks:allTrucks().map(v=>delays.has(v.id)?{...v,eta:delays.get(v.id)}:v),
     menu:config.menu.map(p=>stock.has(p.id)?{...p,sold:stock.get(p.id)}:p)})
   if(!form.isConnected)return
   close();drawKitchen();say(t('Lagret','Saved','ذخیره شد'))
 })
}
// Public pickup board. Keep the controls mounted while tickets change.
let wallState,displaySequence=0
function savedFilter(){
 try{return sessionStorage.getItem('coco.pickupFilter')||'both'}catch{return 'both'}
}
function wallAudio(){
 const enabled=!!(sound&&audioCtx?.state==='running')
 const name=enabled?t('Slå av lyd','Mute','قطع صدا'):t('Slå på lyd','Enable sound','فعال کردن صدا')
 return button('wallSound',ic(enabled?'sound':'mute'), 'kbutton',`aria-label="${name}" aria-pressed="${enabled}"`)
}
function mountWall(){
 app.innerHTML=`<div class="kbar wallbar">${cocoMark()}
   <div class="wall-picker"><select id="wall-filter" aria-label="${t('Vis vogn','Show truck','انتخاب ماشین')}"></select>${ic('down',16)}</div>
   ${langSelect()}<span id="wall-audio">${wallAudio()}</span>
   ${iconBtn('full','expand',t('Fullskjerm','Fullscreen','تمام صفحه'),'kbutton')}
   ${iconBtn('home','close',t('Tilbake','Back','بازگشت'),'kbutton')}
 </div>
 <p class="wall-offline" role="status" hidden>${t('Frakoblet · sjekk med vognen','Offline · check at the truck','ارتباط قطع است. از مسئول ماشین بپرسید.')}</p>
 <div class="pickup">${[1,2].map(s=>`<section>
   <div class="wall-heading"><h2>${s===1?t('I kø','In line','در صف'):statusName(s)}</h2><span class="wall-count" dir="ltr"></span></div>
   <div class="wall-lane"></div><span class="wall-page"></span>
 </section>`).join('')}</div>`
 const picker=$('#wall-filter')
 wallState={root:$('.pickup'),filter:savedFilter(),start:Date.now(),board:[],ready:null,pages:[0,0,0],lanes:[]}
 picker.onchange=()=>{
   wallState.filter=picker.value
   wallState.start=Date.now()
   wallState.ready=null
   wallState.pages=[0,0,0];wallState.lanes=[]
   if(wallState.filtered)wallState.board=[]
   try{sessionStorage.setItem('coco.pickupFilter',picker.value)}catch{}
   paintWall()
   if(wallState.filtered)display().catch(()=>wallStatus(true))
 }
}
function wallLane(section,rows,elapsed,s){
 const lane=section.querySelector('.wall-lane')
 const columns=Math.max(1,Math.floor(lane.clientWidth/188))
 const width=lane.clientWidth/columns
 const characters=rows.reduce((n,r)=>Math.max(n,pickupCode(r).length),4)
 const titleSize=Math.min(104,Math.floor(width*1.38/characters),Math.max(30,Math.floor(lane.clientHeight*.42)))
 const label=o=>truckName(o.truck)+(o.status===1?' · '+statusName(1):'')
 const names=[...new Set(rows.map(label))]
 const metricKey=JSON.stringify([width,titleSize,names,characters,document.fonts.status])
 if(lane.metricKey!==metricKey){
   lane.metricKey=metricKey
   lane.style.setProperty('--columns',columns)
   lane.style.setProperty('--digits',titleSize+'px')
   // A long truck name can take several lines. Measure with the actual fonts
   // before deciding how many rows will be visible from the back of the crowd.
   const probe=document.createElement('b')
   probe.style.cssText='position:absolute;visibility:hidden;width:'+Math.floor(width)+'px'
   probe.innerHTML='<bdi dir="ltr">#'+'8'.repeat(characters-1)+'</bdi><small dir="auto"></small>'
   lane.append(probe)
   let height=0
   for(const name of names){
     probe.lastChild.textContent=name
     height=Math.max(height,probe.getBoundingClientRect().height)
   }
   probe.remove()
   lane.rowHeight=Math.ceil(height+titleSize*.18+2)
 }
 const rowHeight=lane.rowHeight
 const count=Math.max(1,Math.floor(lane.clientHeight/rowHeight))*columns
 const info=wallState.lanes[s],total=info?.count??rows.length,size=info?.size||Math.max(1,total)
 const perBatch=Math.ceil(size/count),batches=Math.ceil(total/size)
 const pages=Math.max(1,(batches-1)*perBatch+Math.ceil((total%size||size)/count))
 const cursor=Math.floor(elapsed/7000)%pages,desired=Math.floor(cursor/perBatch)
 wallState.pages[s]=desired
 const offset=(info?.page||0)*perBatch
 const localPage=Math.max(0,Math.min(cursor-offset,Math.ceil(rows.length/count)-1))
 const page=offset+localPage
 const shown=rows.slice(localPage*count,(localPage+1)*count)
 const stamp=JSON.stringify([columns,titleSize,total,page,pages,shown.map(o=>[pickupCode(o),label(o)])])
 if(lane.dataset.stamp===stamp)return
 lane.dataset.stamp=stamp
 section.querySelector('.wall-count').textContent=total
 section.querySelector('.wall-page').textContent=pages>1?(lang==='fa'?'صفحه '+(page+1).toLocaleString(locale())+' از '+pages.toLocaleString(locale()):t('Side','Page','')+' '+(page+1)+' / '+pages):''
 lane.innerHTML=shown.length?shown.map(o=>`<b><bdi dir="ltr">${pickupCode(o)}</bdi><small dir="auto">${esc(label(o))}</small></b>`).join(''):
   `<span class="wall-empty">${t('Ingen bestillinger','No orders','سفارشی نیست')}</span>`
}
function paintWall(){
 const state=wallState
 if(active!=='display'||!state?.root.isConnected)return
 const picker=$('#wall-filter'),options=truckOptions(true)
 const choices=JSON.stringify(options)
 if(picker.dataset.choices!==choices){
   picker.dataset.choices=choices
   picker.replaceChildren(...options.map(([id,name])=>new Option(name,id)))
   if(!options.some(([id])=>id===state.filter))state.filter='both'
   picker.value=state.filter
 }
 const rows=state.board.filter(o=>state.filter==='both'||o.truck===state.filter)
 const ready=rows.filter(o=>o.status===2),keys=ready.map(o=>o.truck+':'+o.num)
 const counts=state.lanes[2]
 const total=counts?.count??keys.length
 // Rotating an overflowing board should never replay an arrival tone.
 if(state.ready&&(total>state.readyCount||((!counts||total<=counts.size)&&
    !state.rotating&&keys.some(key=>!state.ready.has(key)))))ding()
 state.ready=new Set(keys)
 state.readyCount=total
 state.rotating=!!counts&&total>counts.size
 state.root.dataset.ready=ready.map(o=>o.num).join(',')
 const elapsed=Math.max(0,Date.now()-state.start)
 wallLane(state.root.children[0],rows.filter(o=>o.status<2),elapsed,0)
 wallLane(state.root.children[1],ready,elapsed,2)
}
function wallStatus(offline){
 const banner=$('.wall-offline')
 if(banner)banner.hidden=!offline
 const audio=$('#wall-audio')
 if(audio&&audio.firstElementChild.getAttribute('aria-pressed')!==String(!!(sound&&audioCtx?.state==='running')))audio.innerHTML=wallAudio()
 paintWall()
}
async function display(){
 const run=viewKey,seq=++displaySequence
 const mounted=$('.pickup')&&wallState?.root?.isConnected
 const filter=mounted?wallState.filter:savedFilter()
 const station=filter!=='both'&&truckOptions(true).some(([id])=>id===filter)?filter:undefined
 const pages=mounted?wallState.pages:[0,0,0]
 const board=await rpc('board',{demo:!!service.demoOrders,pages,station})
 if(active!=='display'||viewKey!==run||seq!==displaySequence)return
 if(!$('.pickup'))mountWall()
 wallState.board=Array.isArray(board)?board:board.tickets
 wallState.filtered=!!board.lanes
 wallState.lanes=board.lanes||[]
 wallStatus(false)
 wake()
}
window.addEventListener('resize',paintWall)
window.addEventListener('offline',()=>{if(active==='display')wallStatus(true)})
// Command drafts are isolated from the saved menu until staff accept the review.
let voicePending=[],voiceDraft,voiceBusy=false;
const digits=s=>s.replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)&15)).replace(/(\d)[ ,٬](?=\d{3}(?:\s|$))/g,'$1');
const numerals=s=>digits(s).toLowerCase().trim();
const fold=s=>numerals(s).replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200f\u200e]/g,' ').replace(/[\u064b-\u065f]/g,'').replace(/ê/g,'e').replace(/\s+/g,' ').trim();
const keyOf=s=>fold(s).replace(/(?:^|\s)(and|og|و)(?=\s|$)/gu,'').replace(/[^\p{L}\d]/gu,'');
const spokenNumbers=new Map();
for(const words of ['zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen','null en to tre fire fem seks sju åtte ni ti elleve tolv tretten fjorten femten seksten sytten atten nitten','صفر یک دو سه چهار پنج شش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نوزده'])
 words.split(' ').forEach((w,i)=>spokenNumbers.set(w,i));
for(const words of ['twenty thirty forty fifty sixty seventy eighty ninety','tjue tretti førti femti seksti sytti åtti nitti','بیست سی چهل پنجاه شصت هفتاد هشتاد نود'])
 words.split(' ').forEach((w,i)=>spokenNumbers.set(w,20+i*10));
'صد دویست سیصد چهارصد پانصد ششصد هفتصد هشتصد نهصد'.split(' ').forEach((w,i)=>spokenNumbers.set(w,100+i*100));
'tjue tretti førti femti seksti sytti åtti nitti'.split(' ').forEach((w,i)=>'en to tre fire fem seks sju åtte ni'.split(' ').forEach((u,j)=>spokenNumbers.set(w+u,21+i*10+j)));
function numberWords(text){
 const a=digits(text).replace(/(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-/gi,'$1 ').split(/\s+/),out=[];
 const nb=/\b(legg|til|meny|ventetid|vogn|endre|sett|hundre|rett|utsolgt|fjern|maskin|og|ordremodus|pris|forrige|åpne)\b/i.test(text);
 const read=i=>{
  const w=fold(a[i]||'');
  if(w==='hundre'||w==='hundred')return 100;
  if(!nb&&['en','to','fire'].includes(w))return;
  if(w==='en'&&!/^(hundre|kroner|kr)$/i.test(a[i+1]||''))return;
  return spokenNumbers.get(w)
 };
 for(let i=0;i<a.length;i++){
  let n=read(i);
  if(n===undefined){out.push(a[i]);continue}
  if(n<10&&/^(hundred|hundre)$/i.test(a[i+1]||'')){n*=100;i++}
  while(i+1<a.length){
   const j=i+(/^(و|og|and)$/i.test(a[i+1])?2:1),m=read(j);
   if(m===undefined||!((n>=100&&n%100===0&&m<100)||(n%100>=20&&n%10===0&&m<10)))break;
   n+=m;i=j
  }
  out.push(String(n))
 }
 return out.join(' ')
}
const trimWords=s=>s.trim().replace(/^[«“"']|[»”"'.!?؟]+$/gu,'').replace(/^(?:please|can you|kan du|لطفا|لطفاً)\s+/iu,'').trim();
const truckText=s=>trimWords(s).replace(/^(?:(?:for|the|på|برای|روی)\s+)*(?:(?:food\s*truck|truck|matvogn(?:en)?|vogn(?:en)?|ماشین|کامیون|فود\s*تراک)(?:\s+(?:number|nummer|شماره))?\s+)?/iu,'').replace(/\s+(food truck|truck|vogn|vogna|را|رو)$/iu,'').trim();
const dishText=s=>trimWords(s).replace(/^(?:the |retten |غذای |غذا |آیتم |dish |menu item |rett )/iu,'').replace(/\s+(را|رو)$/u,'').trim();
function findTruck(raw,vehicles,archived=false){
 const key=keyOf(truckText(raw));if(!key)return;
 const aliases={thai:['thai','thai food','تایلندی','تای'],gyros:['gyros','gyro','ژیروس','گیروس'],taco:['taco','tacos','تاکو'],crepe:['crepe','crepes','کرپ'],mac:['mac','mac cheese','mac and cheese','مک','مک اند چیز','مک و پنیر']};
 const hits=vehicles.filter((v,i)=>{
  if(!!v.archived!==archived)return false;
  if(/^\d+$/.test(key))return (v.number??i+1)===+key;
  if(keyOf(truckText(v.name))===key)return true;
  return v.name===defaultFleet.find(d=>d.id===v.id)?.name&&aliases[v.id]?.some(s=>keyOf(s)===key)
 });
 return hits.length===1?hits[0]:undefined
}
const spokenTruck=line=>findTruck(fold(line).replace(/^(?:order mode|ordremodus|حالت سفارش)\s*/,''),allTrucks())?.id||'both';
const displayTruck=v=>v.name||truckName(v.id);
function dishMatches(raw,plan,hidden=false){
 const key=keyOf(dishText(raw));if(!key)return [];
 const aliases={pollo:['chicken','chicken taco','chicken tacos','kylling','kyllingtaco','kyllingtacos','مرغ'],birria:['beef','okse','گوشت'],verde:['vegan','vegetar'],berry:['berry','jordbær','توت'],choco:['choco','sjokolade','شکلات'],lemon:['lemon','sitron']};
 const candidates=plan.next.menu.filter(p=>!!p.hidden===hidden&&plan.vehicles.some(v=>!v.archived&&p.truck===v.id));
 const matches=(p,k)=>{
  const names=details[p.id]?.[0]||[];
  const original=!p.title||names.some(name=>keyOf(name)===keyOf(p.title));
  const labels=original?[p.title||p.id,...names,...(aliases[p.id]||[])]:[p.title];
  return labels.some(x=>keyOf(x)===k)
 };
 let hits=candidates.filter(p=>matches(p,key));
 if(!hits.length){
  const parts=dishText(raw).match(/^(.+?) (?:at|on|from|på|fra|hos|در|از|برای) (.+)$/iu);
  const v=parts&&findTruck(parts[2],plan.vehicles);
  if(v)hits=candidates.filter(p=>p.truck===v.id&&matches(p,keyOf(parts[1])))
 }
 return hits
}
function findDish(raw,plan,hidden=false){
 const hits=dishMatches(raw,plan,hidden);
 if(hits.length>1&&active==='manage'&&!hidden&&typeof voiceFork==='function'){
  const choices=plan.vehicles.filter(v=>hits.filter(p=>p.truck===v.id).length===1);
  if(choices.length===hits.length)voiceFork(plan,choices,v=>{
   const row=plan.rows[plan.index],at=fold(row).indexOf(fold(raw));
   if(at<0)throw problem(voiceErrors().dish);
   const cut=at+raw.length;
   return row.slice(0,cut)+' on '+v+row.slice(cut)
  })
 }
 return hits.length===1?hits[0]:undefined
}
const voiceErrors=()=>({
 ticket:t('Sjekk ordrenummer, vogn og neste steg.','Check the ticket number, truck and next step.','شماره سفارش، ماشین و مرحله بعد را بررسی کنید.'),
 truck:t('Bruk et entydig vognnavn eller nummer.','Use a unique truck name or number.','نام یا شمارهٔ دقیق ماشین را بگویید.'),
 dish:t('Oppgi navn og vogn, f.eks. «Birria på Taco».','Give the dish and truck, like “Birria on Taco”.','نام غذا و ماشین را بگویید، مثلاً «بیریا در تاکو».'),
 active:t('Fullfør aktive ordrer først.','Finish active orders first.','اول سفارش‌های فعال را تمام کنید.'),
 name:t('Velg et annet navn.','Choose a different name.','نام دیگری انتخاب کنید.'),
 price:t('Oppgi pris fra 1 til 9999.','Enter a price from 1 to 9999.','قیمت بین ۱ و ۹۹۹۹ وارد کنید.'),
 unchanged:t('Dette er allerede lagret.','This is already saved.','قبلاً ذخیره شده است.'),
 unknown:t('Sjekk formuleringen.','Check this command.','این دستور را بررسی کنید.'),
 single:t('Bruk denne kommandoen alene.','Use this command on its own.','این دستور را به تنهایی وارد کنید.')
});
function voiceParts(text){
 // Treat a quoted public sentence as one value. Keep its commas, numbers and punctuation.
 if(active==='manage'&&typeof voicePublicText==='function'&&voicePublicText(text))return [text.trim()];
 const plain=digits(text).replace(/[\u200c\u200f\u200e]/g,' ').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/mac and cheese/gi,'Mac & Cheese').replace(/\bkl\.(?=\s*\d)/gi,'kl ');
 const list=[];
 for(let line of plain.split(/[\n;؛،,]+|[.!?؟]+(?:\s+|$)|\s+(?:and then|og så|و بعدش|و بعد|سپس|then|deretter)\s+/iu)){
  line=numberWords(trimWords(line.replace(/^(?:یه |یک )(?=ماشین|غذا|فود)/u,'').replace(/ به اسم /gu,' به نام ').replace(/ (بکن|بده لطفا|کن لطفا)$/u,' کن').replace(/ (یه |یک )?(غذا|غذای|ماشین) (?:به نام )?/gu,' $2 ')));
  const chunks=line.split(/\s+(?:and|og|و)\s+(?=(?:order|ticket|ordre|bestilling|سفارش|start|klar|ready|collected|hentet|تحویل|آماده|شروع|add|create|remove|delete|rename|move|change|mark|set|hide|show|publish|pause|resume|restore|open|legg|opprett|lag|fjern|endre|flytt|skjul|publiser|åpne|sett|ventetid|order mode|ordremodus|wait time)\s|(?:ماشین|غذای|غذا|منوی|قیمت|زمان|حالت|توقف|حذف|اضافه|نام|انتشار|ویرایش|بازگردانی)\s|#?\d+\s+(?:start|klar|ready|hentet|collected|picked up|آماده|شروع|تحویل)|[^,;]+?(?:sold out|available|utsolgt|tilgjengelig|تمام شد|ناموجود|موجود شد)\s*$)/iu);
  list.push(...chunks.filter(Boolean))
 }
 return list
}

function proposeCommand(raw,plan){
 const line=trimWords(raw),s=fold(line),err=voiceErrors();
 const fail=why=>{throw problem(err[why]||err.unknown)};
 const vehicle=(v,removed=false)=>findTruck(v,plan.vehicles,removed)||fail('truck');
 const food=(v,removed=false)=>findDish(v,plan,removed)||fail('dish');
 const target=v=>!v||/^(?:all(?: trucks)?|both|alle(?: vogner)?|begge|همه(?: ماشین ها)?)$/iu.test(v)?'both':vehicle(v).id;
 const labelFor=id=>id==='both'?truckName('both'):displayTruck(plan.vehicles.find(v=>v.id===id));
 const change=(label,section,destructive=false)=>{
  plan.changed=true;if(section)plan.section=section;voicePending.push({label,destructive})
 };
 const task=(label,fn)=>{if(plan.count!==1)fail('single');voicePending.push({label,fn})};
 const unique=name=>{if(!name||!keyOf(truckText(name))||name.length>46||/^\d+$/.test(name)||plan.vehicles.some(v=>!v.archived&&keyOf(truckText(v.name))===keyOf(truckText(name))))fail('name')};
 const amount=n=>{if(!Number.isInteger(+n)||+n<1||+n>9999)fail('price');return +n};
 const alterFleet=(label,danger=false)=>{plan.next.trucks=plan.vehicles;change(label,'trucks',danger)};
 const editFood=(p,label,danger=false)=>{plan.menuTruck=p.truck;const truckLabel=labelFor(p.truck);change(label.endsWith(' · '+truckLabel)?label:label+' · '+truckLabel,'menu',danger)};
 const swap=match=>match&&[match[0],match[2],match[1]];
 let m;
 if(active==='manage'&&role!=='kitchen'&&typeof proposeOffice==='function'&&proposeOffice(raw,plan,{change,vehicle,editFood,fail}))return;
 if((m=s.match(/^(?:open |start |åpne |برو به )?(?:order mode|ordremodus|حالت سفارش)(?: (.+))?$/u))){
  const id=target(m[1]);return task(orderMode()+(id==='both'?'':' · '+labelFor(id)),()=>enterMode(id))
 }
 if((m=s.match(/^(?:(?:change|set|endre|sett) )?(?:the )?(?:wait(?:ing)?(?: time)?|ventetid(?:en)?|زمان انتظار)(?: to| til| را به| رو به)? (\d+)(?: minutes?| min(?:utter)?| دقیقه)?(?: کن| بذار| تنظیم کن)?$/u))){
  const n=+m[1];if(n<1||n>180)fail();
  const vehicle=active==='kitchen'&&mode!=='both'?plan.vehicles.find(v=>v.id===mode):null;
  if(role==='kitchen'&&(!vehicle||vehicle.id!==service.truck))fail('truck');
  const before=vehicle?.eta??plan.next.eta;
  if(vehicle){vehicle.eta=n;plan.next.trucks=plan.vehicles}else plan.next.eta=n;
  return change(t('Ventetid','Wait time','زمان انتظار')+' · '+labelFor(vehicle?.id||'both')+' · '+before+' → '+n+' min')
 }
 if((m=s.match(/^(?:(?:order|ticket|ordre|bestilling|سفارش)(?: number| nummer| شماره)?\s*)?#?(\d+) (?:is |er |را |رو )?(start|startet|preparing|شروع|ready|klar|آماده|hentet|collected|picked up|تحویل)(?: شد| شده| است| کن| بده)?$/u))||
    (m=swap(s.match(/^(start|prepare|شروع|ready|klar|آماده|hentet|collected|picked up|تحویل) (?:order |ticket |ordre |سفارش )?#?(\d+)$/u)))){
  // An identical number from a different truck may be on a hidden page.
  if(active==='kitchen'&&mode==='both'&&laneInfo.some(l=>l.count>l.size))fail('ticket')
  const rows=queue.filter(o=>(o.pickup??o.num)===+m[1]&&o.status<3&&(active!=='kitchen'||selected(o)));
  const to=/klar|ready|آماده/.test(m[2])?2:/hentet|collected|picked up|تحویل/.test(m[2])?3:1;
  const o=rows[0];
  if(rows.length!==1||o.status+1!==to||voicePending.some(p=>p.ticket?.num===o.num))fail('ticket');
  voicePending.push({label:pickupCode(o)+(lang==='fa'?' ← ':' → ')+statusName(to)+' · '+truckName(o.truck),ticket:{num:o.num,from:o.status,status:to,truck:o.truck,created:o.created,revision:o.revision||0}});
  return
 }
 if(active==='kitchen'&&lastMove&&/^(?:undo|angre|برگردان|بازگردانی)$/u.test(s)){
  const last=lastMove;
  return task(undoText()+' · '+pickupCode(last),()=>{if(last!==lastMove)throw problem(stale());return moveTicket(last.num,last.from,last.status,true)})
 }
 if((m=s.match(/^(pause|stop|stopp|close|steng|sett på pause|توقف|resume|open|reopen|åpne|gjenoppta|ادامه|باز کن)(?: (?:orders|bestillinger|سفارش ها))?(?: (.+))?$/u))||
    (m=swap(s.match(/^(?:mark |set |merk |sett )?(?:the )?(.+?) (?:as |is |som |er )?(closed|open|stengt|åpen)$/u)))||
    (m=swap(s.match(/^(.+?) (?:را |رو )?(متوقف کن|ببند|باز کن|فعال کن|ادامه بده)$/u)))){
  const stop=/pause|stop|close|steng|توقف|متوقف|ببند/.test(m[1]);
  if(!m[2]&&active==='manage')voiceFork(plan,plan.vehicles.filter(v=>!v.draft),v=>(stop?'Pause ':'Resume ')+v,true);
  const id=m[2]?target(m[2]):active==='kitchen'?mode:'both';
  if(role==='kitchen'&&id!==service.truck)fail('truck');
  const ids=id==='both'?plan.vehicles.filter(v=>!v.archived&&!v.draft).map(v=>v.id):[id];
  const affected=ids.filter(v=>plan.next.pause.includes(v)!==stop);
  if(!affected.length)fail('unchanged');
  plan.next.pause=plan.next.pause.filter(v=>!affected.includes(v));
  if(stop)plan.next.pause.push(...affected);
  for(const v of affected)change((stop?t('Stopp ordrer','Pause orders','توقف سفارش‌ها'):t('Gjenoppta i åpningstiden','Resume during opening hours','پذیرش سفارش در ساعات کار'))+' · '+labelFor(v));
  return
 }
 if((m=s.match(/^(?:mark |merk |marker |sett )?(.+?) (?:is |er |as |som |را |رو )?(sold out|out of stock|utsolgt|تمام شد|تمام شده|ناموجود|available|back in stock|tilgjengelig|موجود شد|موجود)(?: کن)?$/u))){
  const p=food(m[1]),next=/sold out|out of stock|utsolgt|تمام|ناموجود/.test(m[2]);
  if(!!p.sold===next)fail('unchanged');
  p.sold=next;
  return editFood(p,nameOf(p)+' · '+(p.sold?sold():t('Tilgjengelig','Available','موجود')))
 }
 if(active!=='manage'||role==='kitchen')fail();
 if(/^(?:undo|undo edit|angre|angre endring|برگردان|لغو تغییر|بازگردانی)$/u.test(s)){
  return task(t('Velg en lagret endring du vil angre','Choose a saved edit to undo','تغییر مورد نظر را برای بازگردانی انتخاب کنید'),()=>showEdits())
 }
 if(/^(?:add (?:a )?(?:new )?(?:food )?truck|legg til (?:en )?(?:ny )?(?:mat)?vogn|ماشین (?:جدید )?اضافه کن|افزودن ماشین)$/u.test(s))
  return task(addTruckLabel(),()=>editTruck('new'));
 if(/^(?:add (?:a )?(?:new )?(?:dish|menu(?: item)?)|legg til (?:en )?(?:ny )?rett|غذا اضافه کن|افزودن غذا)$/u.test(s))
  return task(addDishLabel(),()=>editDish('new'));
 if(/^(?:new booking|add booking|ny booking|رزرو جدید)$/u.test(s))return task(titleSet().bookings,()=>recordEdit('booking'));
 if(/^(?:new market|add market|nytt marked|بازار جدید)$/u.test(s))return task(titleSet().markets,()=>ops.editMarket('new'));
 if((m=line.match(/^(?:add|create|legg til|opprett|اضافه کن|افزودن) (?:a |en )?(?:new |ny )?(?:food ?truck|truck|matvogn|vogn|ماشین|فود تراک) (?:named |called |with the name |med navn |som heter |به نام )?(.+)$/iu))||
    (m=line.match(/^(?:یک |یه )?(?:ماشین|فود تراک) (?:جدید )?(?:به نام )?(.+?) (?:را |رو )?(?:اضافه|ایجاد) کن$/u))){
  const name=trimWords(m[1]);unique(name);
  const v={id:'v'+uid().replaceAll('-','').slice(0,16),name,paint:Object.keys(paintColors)[plan.vehicles.length%6],draft:true};
  plan.vehicles.push(v);plan.menuTruck=v.id;return alterFleet(addTruckLabel()+' · '+name+' ('+draftLabel()+')')
 }
 if((m=line.match(/^(?:rename (?:the )?(?:food )?truck|change (?:the )?name of truck|endre navn på (?:mat)?vogn|gi nytt navn til vogn|døp om vogn|نام ماشین|اسم ماشین|تغییر نام ماشین) (.+?) (?:to|til|را به|رو به|به) (.+?)(?: تغییر بده| تغییر ده| تغییر کن| بذار| بگذار| کن)?$/iu))||
    (m=line.match(/^ماشین (.+?) (?:را |رو )?(.+?) (?:بنام|نامگذاری کن)$/u))){
  const v=vehicle(m[1]),name=trimWords(m[2]),old=displayTruck(v);unique(name);v.name=name;
  return alterFleet(old+' → '+name)
 }
 if((m=line.match(/^(?:set (?:the )?color of |paint |farge på |endre farge på |رنگ )(?:truck|vogn|ماشین) (.+?) (?:to |til |را |رو |به |را به )?(\S+)(?: کن| تغییر بده)?$/iu))){
  const v=vehicle(m[1]),key=fold(m[2]),colors={aqua:'turquoise teal aqua turkis فیروزه',pink:'pink rosa صورتی',gold:'yellow gold gul gull طلایی زرد',lime:'lime green grønn سبز',lilac:'lilac purple violet lilla بنفش',coral:'coral korall مرجانی'};
  const color=Object.keys(colors).find(k=>colors[k].split(' ').includes(key));if(!color)fail();
  v.paint=color;return alterFleet(displayTruck(v)+' · '+key)
 }
 if((m=line.match(/^(remove|delete|archive|restore|publish|unpublish|hide|show|fjern|slett|arkiver|gjenopprett|publiser|avpubliser|skjul|vis|حذف|بازیابی|انتشار|پنهان کردن) (?:the )?(?:food ?truck|truck|matvogn|vogn(?:en)?|ماشین|فود تراک) (.+)$/iu))||
    (m=swap(line.match(/^(?:ماشین|فود تراک) (.+?) (?:را |رو )?(حذف|منتشر|بازیابی|پنهان|مخفی) کن$/u)))){
  const op=fold(m[1]),restore=/^(restore|gjenopprett|بازیابی)$/.test(op),v=vehicle(m[2],restore);
  const name=displayTruck(v),remove=/^(remove|delete|archive|fjern|slett|arkiver|حذف)$/.test(op);
  if(remove||restore){
   if(remove&&queue.some(o=>o.status<3&&o.truck===v.id))fail('active');
   if(restore&&v.name)unique(v.name);
   v.archived=remove;v.draft=true;plan.next.pause=plan.next.pause.filter(id=>id!==v.id);
   return alterFleet((remove?removeTruckLabel():t('Gjenopprett som utkast','Restore as draft','بازگردانی پیش‌نویس'))+' · '+name,remove)
  }
  const hide=/^(unpublish|hide|avpubliser|skjul|پنهان|پنهان کردن|مخفی)$/.test(op);
  if(!hide&&!v.name)fail('name');
  v.draft=hide;return alterFleet((hide?t('Skjul','Hide','پنهان کردن'):t('Publiser','Publish','انتشار'))+' · '+name,hide)
 }
 // A single menu request can list several named and priced dishes.
 if((m=line.match(/^(?:add|create) (?:a |the )?(?:new )?menu (?:for|to) (.+?) (?:with|including) (.+)$/iu))||
    (m=line.match(/^(?:legg til|opprett|lag) (?:en )?(?:ny )?meny (?:til|for|på) (.+?) med (.+)$/iu))||
    (m=line.match(/^(?:برای )?منوی (.+?) با (.+?) (?:اضافه کن|بساز|ایجاد کن)$/u))){
  const v=vehicle(m[1]);
  for(const entry of m[2].split(/\s+(?:and|og|و)\s+/iu)){
   const item=entry.match(/^(.+?) (?:(?:for|til|با قیمت|به قیمت|قیمت) )?(\d+)(?:\s*(?:kroner|kr|nok|کرون|کرونی))?$/iu);
   if(!item)fail('price');
   appendDish(v,item[1],item[2])
  }
  return
 }
 function appendDish(v,label,n){
  const name=dishText(label);
  if(!name||!keyOf(name)||name.length>70||plan.next.menu.some(p=>!p.hidden&&p.truck===v.id&&keyOf(nameOf(p))===keyOf(name)))fail('name');
  const p={id:uid(),title:name,price:amount(n),truck:v.id};
  plan.next.menu.push(p);
  editFood(p,addDishLabel()+' · '+name+' · '+money(p.price)+' · '+displayTruck(v))
 }

 if((m=line.match(/^(?:add|create|legg til|opprett|افزودن|اضافه کن) (?:a |en )?(?:new |ny )?(?:(?:menu item|menu|dish|rett|menyrett|غذای|غذا) )?(.+)$/iu))||
    (m=line.match(/^(?:یک |یه )?(?:غذای |غذا |آیتم )?(.+?) (?:را |رو )?(?:به منو )?اضافه کن$/u))){
  let value=m[1].replace(/^(?:called|named|som heter|به نام) /iu,'').replace(/ (?:رو|را) (?=به |برای |در )/gu,' ');
  const end=value.match(/(?:^|\s)(?:(?:for|at|price|til|pris|به قیمت|با قیمت|قیمت)\s+)?(\d+)(?:\s*(?:kroner|kr|nok|کرون))?$/iu);
  const price=end&&!/(?:truck|vogn|ماشین) \d+$/iu.test(value)?end:value.match(/\s+(?:for|at|price|til|pris|به قیمت|با قیمت|قیمت)\s+(\d+)(?:\s*(?:kroner|kr|nok|کرون))?(?=\s|$)/iu);
  if(!price)fail('price');
  value=(value.slice(0,price.index)+' '+value.slice(price.index+price[0].length)).replace(/\s+/g,' ').trim();
  const pair=value.match(/^(.+?) (?:to|on|for|at|på|til|hos|به|برای|در) (?:the menu of |the menu for |the |menyen til |menyen på |منوی? )?(.+)$/iu);
  const v=pair?vehicle(pair[2]):plan.vehicles.find(v=>v.id===(plan.menuTruck||(section==='menu'?menuTruck:null))&&!v.archived);
  if(!v)fail('truck');
  return appendDish(v,pair?pair[1]:value,price[1])
 }
 if((m=line.match(/^(?:rename (?:dish |menu item )?|endre navn på (?:rett )?|نام غذای |اسم غذای )(.+?) (?:to|til|را به|رو به|به) (.+?)(?: تغییر بده| کن)?$/iu))){
  const p=food(m[1]),name=trimWords(m[2]),old=nameOf(p);
  if(!name||name.length>70||plan.next.menu.some(d=>d.truck===p.truck&&!d.hidden&&keyOf(nameOf(d))===keyOf(name)))fail('name');
  p.title=name;return editFood(p,old+' → '+name)
 }
 if((m=line.match(/^(?:move|flytt) (?:dish |rett )?(.+?) (?:to|til) (.+)$/iu))||
    (m=line.match(/^(?:غذای )?(.+?) (?:را |رو )?به (.+?) (?:منتقل کن|انتقال بده|ببر)$/u))){
  const p=food(m[1]),v=vehicle(m[2]);
  if(plan.next.menu.some(d=>d.truck===v.id&&!d.hidden&&keyOf(nameOf(d))===keyOf(nameOf(p))))fail('name');
  p.truck=v.id;return editFood(p,nameOf(p)+' → '+displayTruck(v))
 }
 if((m=line.match(/^(remove|delete|restore|fjern|slett|gjenopprett|حذف|بازیابی) (?:the )?(?:menu item|dish|rett(?:en)?|غذای|غذا) (.+)$/iu))||
    (m=swap(line.match(/^(?:غذای |غذا )?(.+?) (?:را |رو )?(?:از منو )?(حذف|بازیابی) کن$/u)))){
  const remove=!/^(restore|gjenopprett|بازیابی)$/iu.test(m[1]),p=food(m[2],!remove);
  p.hidden=remove;p.sold=remove;
  return editFood(p,(remove?t('Fjern rett','Remove dish','حذف غذا'):t('Gjenopprett rett','Restore dish','بازگردانی غذا'))+' · '+nameOf(p)+' · '+labelFor(p.truck),remove)
 }
 if((m=line.match(/^(?:set |change |endre |sett )?(allergens?|allergener|description|beskrivelse|توضیحات|مواد حساسیت زا|حساسیت) (?:of |for |på |til |غذای )?(.+?) (?:to|til|er|is|را به|به|را|رو) (.+?)(?: تغییر بده| ثبت کن| کن)?$/iu))){
  const p=food(m[2]),key=/^allerg|حساسیت/iu.test(m[1])?'allergens':'description';
  const value=trimWords(m[3]);if(!value||value.length>(key==='allergens'?150:200))fail();
  p[key]=value;return editFood(p,nameOf(p)+' · '+m[1]+' → '+value)
 }
 if((m=line.match(/^(?:edit dish|edit|photo for|photo of|change photo for|rediger rett|rediger|bilde av|bytt bilde på|ویرایش غذا|ویرایش|عکس غذای|عکس) (.+)$/iu))){
  const p=food(m[1]);return task(t('Rediger','Edit','ویرایش')+' · '+nameOf(p),()=>editDish(p.id))
 }
 if((m=line.match(/^(expense|income|utgift|inntekt|درآمد|هزینه) (\d+)(?: (.+))?$/iu))&&role!=='manager'){
  const kind=/expense|utgift|هزینه/iu.test(m[1])?'out':'in',v=m[3]?target(m[3]):'both',id=uid(),n=+m[2];
  if(!n)fail();
  return task((kind==='in'?'+':'−')+money(n)+' · '+labelFor(v),()=>saveRecord('entry',id,{date:today(),kind,label:line,amount:n,currency:config.currency,truck:v}))
 }
 if((m=line.match(/^(?:(?:change|set|increase|raise|lower|reduce|endre|sett|øk|hev|senk) )?(?:the )?(?:price (?:of |for )?|pris(?:en)? (?:på |for )?|قیمت (?:غذای )?)?(.+?) (?:price |pris )?(?:to |til |را به |را |رو |به )?(\d+)(?:\s*(?:kroner|kr|nok|کرون))?(?: تغییر بده| کن| بگذار| بذار)?$/iu))){
  const p=food(m[1]),n=amount(m[2]),old=p.price;
  if(old===n)fail('unchanged');
  p.price=n;
  return editFood(p,nameOf(p)+' · '+money(old)+' → '+money(n))
 }
 fail()
}
function chooseVoice(i,j){
 const plan=voiceDraft,choice=plan?.choices[i]?.[j];
 if(!plan||voiceBusy||!choice||plan.input!==$('#words').value||plan.rev!==rev||plan.base!==config)throw problem(stale());
 stopSpeech();
 const rows=plan.rows.slice();rows[i]=choice.line;
 $('#words').value=rows.join('\n');parseVoice()
}
function discardCommand(i){
 if(voiceBusy||!voiceDraft)return;
 stopSpeech();
 const rows=voiceDraft.rows.slice();
 rows.splice(i,1);
 $('#words').value=rows.join('\n');parseVoice()
}
function parseVoice(){
 if(voiceBusy)return;
 const input=$('#words').value;
 const rows=voiceParts(input);
 voicePending=[];
 const plan=voiceDraft={base:config,rev,area:active,role,input,rows,mode,count:rows.length,next:structuredClone(config),vehicles:structuredClone(allTrucks()),errors:[],choices:{}};
 const cards=rows.map((line,i)=>{
  const start=voicePending.length;
  let error='';
  try{plan.index=i;proposeCommand(line,plan)}
  catch(e){voicePending.length=start;error=e.friendly||voiceErrors().unknown;plan.errors.push(line+' — '+error)}
  const jobs=voicePending.slice(start);
  const picks=plan.choices[i]?.map((v,j)=>button('chooseVoice:'+i+':'+j,esc(v.label),'voice-pick')).join('')||'';
  const heading=error?esc(error):jobs.map(job=>`<bdi>${esc(job.label)}</bdi>`).join('');
  const remove=t('Ta bort kommando','Remove command','حذف دستور')+' '+(i+1);
  return `<li class="${error?'unknown-command':jobs.some(job=>job.destructive)?'danger':''}"><div><strong>${heading}</strong><small dir="auto">${esc(line)}</small>${picks?'<div class="voice-fork">'+picks+'</div>':''}</div>${iconBtn('discardCommand:'+i,'close',remove,'discard-command')}</li>`
 });
 if(voicePending.some(job=>job.ticket)&&voicePending.some(job=>!job.ticket))plan.errors.push(t('Bekreft ordrer og andre endringer hver for seg.','Review tickets separately from other changes.','سفارش‌ها و تغییرات دیگر را جداگانه تأیید کنید.'));
 const ready=voicePending.length&&!plan.errors.length;
 const word=({'fa-IR':'تأیید','nb-NO':'bekreft','en-US':'confirm'})[voiceLang]||'تأیید';
 const confirmLabel=voicePending.length>1?t('Bekreft alle','Confirm all','تأیید همه')+' ('+voicePending.length.toLocaleString(locale())+')':t('Bekreft endringer','Confirm changes','تأیید تغییرات');
 const hint=t('Trykk på mikrofonen og si','Tap the mic and say','میکروفن را بزنید و بگویید');
 $('#proposed').innerHTML=`${cards.length?`<ol class="changes">${cards.join('')}</ol>`:''}
 ${plan.errors.length&&!cards.some(c=>c.includes('class="unknown-command"'))?`<div class="notice">${esc(plan.errors.at(-1))}</div>`:''}
 ${ready?`<div class="voice-accept">${button('confirmvoice',ic('check')+confirmLabel,'btn dark full')}${speechOK()?`<small class="say-confirm">${hint} «<bdi>${word}</bdi>»</small>`:''}</div>`:!rows.length?`<p>${t('Skriv eller si en kommando.','Type or speak a command.','دستور را بنویسید یا بگویید.')}</p>`:''}`;
 if(!ready)voicePending=[];
 showMicLabel()
}
async function commitVoiceTickets(plan,jobs){
 if(editingMove)throw problem(stale());
 queueWriting(true);
 let done=0;
 try{
  const fresh=await rpc('queue',{device,demo:!!service.demoOrders});
  if(voiceDraft!==plan||active!==plan.area||plan.role!==role||mode!==plan.mode||config!==plan.base||rev!==plan.rev)throw problem(stale());
  if(!jobs.every(({ticket:m})=>fresh.filter(o=>o.num===m.num&&o.truck===m.truck&&o.status===m.from&&o.created===m.created&&(o.revision||0)===m.revision).length===1))throw problem(voiceErrors().ticket);
  for(const {ticket:m} of jobs){
   const {num,from,status,revision}=m;
   await rpc('move',{num,from,status,device,demo:num<0,...(revision?{revision}:{})});done++;
   if(active==='kitchen')rememberMove(num,from,status,false,revision)
  }
 }catch(e){
  if(voiceDraft===plan){
   voicePending=[];voiceDraft=null;
   $('#words').value=plan.rows.slice(done).join('\n');
   $('#proposed').innerHTML='';
   const count=done+' / '+jobs.length;
   const warn=t('Oppdatert','Updated','به‌روزرسانی شد')+' '+count+' · '+(e.friendly||stale());
   throw problem(warn)
  }
  throw e
 }finally{
  try{
   if(active==='kitchen')await syncQueue().catch(()=>{queueStatus='offline';connection()});
   else if(active==='manage')try{queue=await rpc('queue',{device,demo:!!service.demoOrders});renderDesk()}catch{}
  }finally{queueWriting(false)}
 }
}
async function confirmVoice(){
 const plan=voiceDraft;
 if(voiceBusy||!voicePending.length||!plan||plan.errors.length)return;
 if(active!==plan.area||role!==plan.role||config!==plan.base||plan.rev!==rev||plan.input!==$('#words').value||plan.mode!==mode)throw problem(stale());
 stopSpeech();
 const jobs=voicePending;
 const lock=[...(sheet.querySelectorAll?.('button,input,select,textarea')||[])];
 const block=e=>e.preventDefault();
 for(const b of lock)b.disabled=true;
 sheet.addEventListener('cancel',block);
 voiceBusy=true;
 try{
  if(jobs[0].ticket)await commitVoiceTickets(plan,jobs);
  if(plan.changed){
   const removed=plan.vehicles.filter(v=>v.archived&&!truckBy(v.id)?.archived);
   if(removed.length){
    const current=await rpc('queue',{device,demo:!!service.demoOrders});
    if(current.some(o=>o.status<3&&removed.some(v=>v.id===o.truck)))throw problem(voiceErrors().active);
    if(voiceDraft!==plan||config!==plan.base||active!==plan.area||plan.role!==role||plan.rev!==rev)throw problem(stale())
   }
   const prior=[section,menuTruck];
   if(plan.section)section=plan.section;
   if(plan.menuTruck)menuTruck=plan.menuTruck;
   try{await changeCfg(plan.next)}catch(e){[section,menuTruck]=prior;throw e}
   if(removed.some(v=>v.id===mode)){mode='both';put('mode',mode)}
  }
  voicePending=[];voiceDraft=null;
  close();
  for(const job of jobs)if(job.fn)await job.fn();
  if(active==='kitchen'&&plan.changed)drawKitchen();
  if(!sheet.open&&!(active==='kitchen'&&jobs[0].ticket))say(t('Utført','Done','انجام شد'))
 }finally{voiceBusy=false;sheet.removeEventListener?.('cancel',block);for(const b of lock)b.disabled=false}
}
function speechExamples(){
 const sets=active==='kitchen'?{
  'fa-IR':['سفارش ۱۰۴ آماده است','سفارش ۱۰۴ تحویل شد','زمان انتظار ۱۵ دقیقه','بیریا تمام شد','توقف تاکو','ادامه تاکو'],
  'nb-NO':['Ordre 104 er klar','Ordre 104 hentet','Ventetid 15 minutter','Birria utsolgt','Stopp Taco','Gjenoppta Taco'],
  'en-US':['Order 104 is ready','Order 104 collected','Wait time 15 minutes','Birria sold out','Pause Taco','Resume Taco']
 }:{
  'fa-IR':['قیمت بیریا را به ۱۵۹ تغییر بده','شنبه از ۱۲ تا ۲۰','بیریا در همه ماشین ها ناموجود کن','متن دکمه سفارش را به سفارش آنلاین تغییر بده','زمان انتظار ۱۵ دقیقه','توقف تاکو','حالت سفارش تاکو','افزودن ماشین پیتزا','بازگردانی'],
  'nb-NO':['Sett prisen på Birria til 159 kr','Lørdag fra 12 til 20','Merk Birria utsolgt på alle vogner','Endre bestillingsknappen til Velg mat','Ventetid 15 minutter','Stopp Taco','Ordremodus Taco','Legg til vogn Pizza','Angre'],
  'en-US':['Set Birria on Taco to 159 kr','Saturday hours 12 to 20','Mark Birria sold out on all trucks','Change the order button to Pick your food','Wait time 15 minutes','Pause Taco','Order mode Taco','Add truck Pizza','Undo']
 };
 return sets[voiceLang]||sets['fa-IR']
}
const micLabel=()=>voiceDraft?.rows?.length?t('Si mer','Say more','ادامه گفتار'):t('Snakk','Speak','صحبت');
function showMicLabel(){
 const b=sheet.querySelector?.('[data-do=listen]');
 if(b&&!sr){b.setAttribute('aria-pressed','false');b.innerHTML=ic('mic',24)+micLabel()}
}
function stopSpeech(){
 const mic=sr;sr=null;isListening=false;
 if(mic)try{mic.abort()}catch{}
 showMicLabel()
}
function clearProposal(){
 voicePending=[];voiceDraft=null;$('#proposed').innerHTML='';$('.voicepanel .err').textContent='';showMicLabel()
}
function voiceSamples(){
 const rows=speechExamples();
 $('#words').placeholder=rows[0];
 $('#speechlist').innerHTML=rows.map((s,i)=>button('sampleVoice:'+i,'<bdi>'+esc(s)+'</bdi>','voice-example')).join('')
}
// A quick tap toggles recognition. A sustained press ends it on release.
function pushToTalk(b){
 let gesture=null,swallow=false;
 b.addEventListener('pointerdown',e=>{
  if(voiceBusy||e.button!==0||!e.isPrimary||sr||!speechOK())return;
  gesture={pointer:e.pointerId,start:performance.now()};
  swallow=false;
  b.setPointerCapture?.(e.pointerId);
  listen();
  gesture.session=sr
 });
 b.addEventListener('pointerup',e=>{
  if(gesture?.pointer!==e.pointerId)return;
  const press=gesture;gesture=null;swallow=true;
  if(press.session&&sr===press.session&&performance.now()-press.start>380){
   try{sr.stop()}catch{stopSpeech()}
  }
 });
 b.addEventListener('pointercancel',()=>{if(gesture?.session===sr)stopSpeech();gesture=null;swallow=false});
 b.addEventListener('click',e=>{
  if(swallow&&e.detail){e.preventDefault();e.stopPropagation()}
  swallow=false
 })
}
function voiceDialog(startMic=true){
 voicePending=[];voiceDraft=null;
 voiceLang=get('voiceLang',({fa:'fa-IR',nb:'nb-NO',en:'en-US'})[lang]);
 modal(`<h3>${t('Talestyring','Voice controls','فرمان صوتی')}</h3>
 ${select(t('Talespråk','Spoken language','زبان گفتار'),'speech',[['fa-IR','فارسی'],['nb-NO','Norsk'],['en-US','English']],voiceLang)}
 <textarea id="words" rows="2" aria-label="${t('Kommando','Command','دستور')}" dir="auto"></textarea>
 <div class="flex">${button('listen',ic('mic',24)+micLabel(),'btn sun','aria-pressed="false" title="'+t('Trykk eller hold inne for å snakke','Tap or hold to speak','برای صحبت بزنید یا نگه دارید')+'"')+button('parse',t('Se forslag','Review','بررسی'),'btn')}</div>
 <div class="heard" dir="auto" role="status"></div><div class="err" role="alert"></div><div id="proposed" aria-live="polite"></div>
 <details><summary>${t('Prøv en kommando','Try a command','نمونه دستورها')}</summary><div id="speechlist"></div></details>`,'sheetbody voicepanel');
 voiceSamples();
 const mic=$('[data-do=listen]');
 if(speechOK())pushToTalk(mic);else mic.hidden=true;
 $('[name=speech]').onchange=e=>{stopSpeech();voiceLang=e.target.value;put('voiceLang',voiceLang);clearProposal();voiceSamples()};
 $('#words').oninput=()=>{stopSpeech();clearProposal()};
 if(startMic)listen();else $('#words').focus()
}
function listen(){
 if(voiceBusy)return;
 if(sr){try{sr.stop()}catch{stopSpeech()}return}
 const Speech=speechOK(),err=$('.voicepanel .err'),words=$('#words'),btn=$('[data-do=listen]');
 err.textContent='';
 if(!Speech){err.textContent=t('Tale krever en nettleser med talegjenkjenning. Du kan skrive her.','Voice recognition is unavailable here. Type a command instead.','تشخیص صدا در دسترس نیست. دستور را بنویسید.');return}
 const mic=new Speech();sr=mic;mic.lang=voiceLang;mic.interimResults=true;mic.continuous=false;
 const current=()=>sr===mic&&sheet.open&&$('#words')===words;
 const original=words.value,prior=voiceDraft,heard=$('.voicepanel .heard');
 heard.textContent='';
 const canConfirm=voicePending.length>0&&voiceDraft?.input===original&&voiceDraft===prior;
 mic.onstart=()=>{if(!current())return;isListening=true;btn.setAttribute('aria-pressed','true');btn.innerHTML=ic('mic')+t('Lytter …','Listening …','در حال شنیدن…')};
 mic.onresult=e=>{
  if(!current()||!e.results.length||voiceBusy||voiceDraft!==prior)return;
  const text=Array.from(e.results).map(o=>o[0].transcript).join(' ').trim();
  if(!e.results[e.results.length-1].isFinal){heard.textContent=text;return}
  const command=fold(trimWords(text));
  stopSpeech();heard.textContent="";
  if(/^(تایید|تأیید|confirm|bekreft)$/u.test(command)&&canConfirm&&words.value===original)confirmVoice().catch(e=>{if(sheet.open)err.textContent=e.friendly||errorMsg();else say(e.friendly||errorMsg())});
  else if(/^(لغو|cancel|avbryt)$/u.test(command)){voicePending=[];voiceDraft=null;close()}
  else if(/^(حذف آخرین دستور|پاک کن آخری|remove last|undo last command|fjern siste)$/u.test(command)&&prior?.rows.length)discardCommand(prior.rows.length-1);
  else {
   if(!text)return;
   if(prior?.choices&&Object.keys(prior.choices).length===1){
    const [row,options]=Object.entries(prior.choices)[0];
    const answer=voiceAll(command)?'both':findTruck(command,prior.vehicles)?.id;
    const match=options.findIndex(option=>option.id===answer);
    if(match!==-1)return chooseVoice(+row,match)
   }
   words.value=original.trim()?original.trimEnd()+'\n'+text:text;
   parseVoice()
  }
 };
 mic.onerror=e=>{if(current()&&e.error!=='aborted')err.textContent=t('Sjekk mikrofonen, eller skriv kommandoen.','Check microphone access or type the command.','میکروفن را بررسی کنید یا فرمان را بنویسید.')};
 mic.onend=()=>{if(sr===mic){heard.textContent='';stopSpeech()}};
 try{mic.start()}catch{mic.onerror({});stopSpeech()}
}
sheet.addEventListener('close',()=>{if(!sheet.open){stopSpeech();voicePending=[];voiceDraft=null}});
async function kitchenAction(k,v,x,b){
 switch(k){
 case 'allCash':return allCash();
 case 'findTicket':return findTicket()
 case 'cashTicket':return cashDialog(v);
 case 'confirmCash':return confirmCash(b);
 case 'jump':return openStage(+v);
 case 'laneRanges':return laneRanges(+v,x===undefined?undefined:+x)
 case 'pickRange':close();return turnLane(+v,+x)
 case 'pageTicket':return turnLane(+v,+x);
 case 'moreKitchen':return kitchenTools();
 case 'pickupLog':return openPickupLog();
 case 'ordersNow':{
   if(active!=='manage'||!role)return
   const saved=role==='kitchen'?service.truck:get('mode','both')
   return enterMode(fleet().some(v=>v.id===saved)?saved:'both')
 }
 case 'mode':return chooseMode();
 case 'focus':return enterMode(v);
 case 'full':if(sheet.open)close();focused=true;if(active==='kitchen')initAudio();toggleFull();return;
 case 'wallSound':
   sound=!(sound&&audioCtx?.state==='running');put('sound',sound)
   if(sound){initAudio();if(audioCtx){await audioCtx.resume().catch(()=>{});ding()}}
   wallStatus(!online);return;
 case 'quit':return go('manage');
 case 'pause':return setPause();
 case 'adjust':return adjust();
 case 'setupMenu':
   if(!role||role==='kitchen'||!serviceTrucks().some(truck=>truck.id===v))return
   menuTruck=v;section='menu';return go('manage')

 case 'sound':sound=!sound;put('sound',sound);initAudio();if(sound)ding();drawKitchen();return;
 case 'undo':if(lastMove)await moveTicket(lastMove.num,lastMove.from,lastMove.status,true);return;
 case 'move':return moveTicket(+v,+x,+x+1,false,Number(b.closest('.ticket')?.dataset.revision)||0)
 case 'prepList':case 'clearStation':case 'removedTickets':case 'dismissCash':return openTicketTools(k,v,b)
 case 'options':{
   if(service.orderTools)return openTicketTools(k,v,b)
   const o=queue.find(z=>z.num===+v)
   if(!o)throw problem(stale())
   const paid=t('Betalt','Paid','پرداخت شده')
   const payment=o.channel==='cash'?o.siteTest?cashTestNotice():paid:
     !o.siteTest?paid:o.vippsSimulated?simulatedWalletLabel():o.channel==='vipps'?walletTestNote():testNotice()
   return modal(`<h3>${pickupCode(o)} · ${esc(o.truckName||truckName(o.truck))}</h3>
   ${o.demo||o.name?`<bdi>${o.demo?demoName():esc(o.name)}</bdi> · `:''}${esc(statusName(o.status))}
   <div class="ticketlines">${lines(o)}</div>
   ${o.note?`<p class="warn"><strong>!</strong><bdi>${esc(o.note)}</bdi></p>`:''}
   <p>${o.demo?demoNotice():`${o.vippsSimulated?'':esc(channelName(o.channel))+' · '}${money(o.amount)} · ${payment}`}</p>
   ${o.channel==='cash'||o.demo||o.siteTest?'':`
   <p>${t('Refusjon håndteres av eier i salgsoversikten.','The owner can refund this order in Sales.','مالک می‌تواند وجه را از بخش فروش برگرداند.')}</p>`}`,'sheetbody')
 }
 case 'voice':return voiceDialog();
 case 'voiceType':return voiceDialog(false);
 case 'chooseVoice':return chooseVoice(+v,+x);
 case 'discardCommand':return discardCommand(+v);
 case 'sampleVoice':stopSpeech();$('#words').value=($('#words').value.trim()?$('#words').value.trim()+'\n':'')+speechExamples()[+v];$('#speechlist').parentNode.open=false;parseVoice();sheet.scrollTop=0;return;
 case 'parse':stopSpeech();return parseVoice();
 case 'confirmvoice':return confirmVoice();
 case 'listen':return listen()
 }
}
let lastReceiptCheck=0
async function poll(){
 if(polling||document.hidden||editingMove||voiceBusy)return
 if(active==='kitchen'&&(loadingPages||readingQueue&&readingQueue===queueSequence))return
 const view=viewKey
 polling=true
 try{
 if(active==='kitchen'){
   if(!await syncQueue())return
 }else if(active==='display')await display();else if(active==='order')await track()
 if(view!==viewKey)return
 if(active==='display'&&Date.now()-lastFetch>20000){
   lastFetch=Date.now()
   if(await catalog())paintWall()
 }
 if(active==='manage'&&role&&!deskTransition&&typeof refreshShift==='function')await refreshShift()
 if(active==='manage'&&role&&Date.now()-lastFetch>12000){
   lastFetch=Date.now()
   const access=await rpc('membership')
   if(active==='manage'&&access.role===role&&section==='overview'&&!deskTransition&&!sheet.open){
     const changed=await catalog()
     if(changed&&role&&active==='manage'&&section==='overview'&&!deskTransition&&!sheet.open)await manage()
   }
   if(active==='manage'&&access.role!==role){clearStaffView();return await route()}
 }
 if(active==='checkout'&&pending&&$('#unverified-payment')){
   if(navigator.onLine&&Date.now()-lastFetch>5000){lastFetch=Date.now();return await route(true)}
   return
 }
 if(active==='checkout'&&pending&&!pending.demo&&!submitting)await pollPayment()
 if(active==='shop'&&receipt&&Date.now()-lastReceiptCheck>12000){
   lastReceiptCheck=Date.now()
   const token=receipt.token
   const o=await rpc('track',{token,demo:!!receipt.demo}).catch(e=>{if(!['invalid','missing'].includes(e.message))throw e})
   if(active==='shop'&&token===receipt?.token){
     // Removal can be reversed. A guest may be browsing the menu when
     // the kitchen pauses and then restores their ticket.
     if(o?.removed&&!receipt.point?.removedAt){
       receipt.point=pickupSnapshot(o)
       if(get('receipt',null)?.token===token)saveTicket(receipt)
     }else if(o&&o.status<3&&receipt.point?.removedAt){
       delete receipt.point.removedAt
       if(get('receipt',null)?.token===token)saveTicket(receipt)
     }
   }
   if(active==='shop'&&token===receipt?.token&&(!o||o.status===3||o.removed&&!reviewRemoval()||o.state==='rejected')){
     forgetTicket(token)
     receipt=get('receipt',null)
     const link=$('.progresslink[href="#order"]')
     if(link)link.outerHTML=resumeLink()
   }
 }
 // Idle cinema visitors need only the button caption. Opening an order
 // still refreshes a menu older than 12 s and always checks the final price.
 const menuAge=active!=='shop'?12000:document.body.dataset.view==='home'&&online?60000:3500
 if(Date.now()-lastFetch>menuAge&&(!sheet.open||service.cached)&&['shop','kitchen'].includes(active)&&!fingers.size){
   lastFetch=Date.now()
   const changed=await catalog()
   if(changed&&active==='shop')refreshPublic()
   if(changed&&active==='kitchen'){if(!role)return go('manage');drawKitchen()}
 }
 if(view===viewKey){online=navigator.onLine&&!service.cached&&!$('#pickup-gap');connection()}
 }catch{
   if(view!==viewKey)return
   online=false
   if(active==='kitchen'){queueStatus='offline';connection()}
   if(active==='shop'&&rev)viewSavedMenu()
   if(active==='display')wallStatus(true)
   if(active==='order')showSavedPickup()
 }finally{polling=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll();wake()}});
window.addEventListener('offline',()=>{
 if(active==='kitchen'){queueSequence++;queueStatus='offline';connection()}
 if(active==='checkout'&&pending?.payment==='cash')cashOffline()
 if(active==='checkout'&&pending)pendingMessage($('#awaiting-payment'),true)
 if(active==='checkout'&&!pending&&!submitting&&cart.length)savedReview()
 if(active==='shop'&&rev)viewSavedMenu()
 if(active==='order')showSavedPickup()
})
window.addEventListener('online',()=>{
 lastFetch=0
 if(active==='checkout'&&pending){
   const check=$('#awaiting-payment')
   if(check?.classList.contains('offline-menu')){
     check.readAfter=0
     pendingMessage(check)
   }
 }
 if(active==='checkout'&&!submitting&&((!pending&&$('.offline-menu'))||pending?.demo||$('#unverified-payment')))return route(true)
 poll()
});
async function start(){
 chooseLanguage(location.hash.slice(1));if(!site.sandbox)await signInCheck();
 if(!site.sandbox)walletReturn()
 if(location.search.includes('payment=return'))history.replaceState(null,'',location.pathname+'#checkout')
 await route();lastFetch=Date.now();
 // Keep foreground kitchen and payment updates quick without refetching hidden tabs.
 let nextSync=0
 setInterval(()=>{
   if(document.hidden||Date.now()<nextSync)return
   nextSync=Date.now()+(!online?4000:['kitchen','checkout','display'].includes(active)?1000:active==='order'?receiptInterval():2400)
   poll()
 },500)
 setInterval(timers,1000)
}
start()
