
let sound=get('sound',true),audioCtx,wakeLock,lastMove,loaded=false,editingMove=false,countdown,previousConfig,expectation,focused=false,queueStatus='ok',lastFetch=0;
const selected=o=>mode==='both'||mode===o.truck;
const speechOK=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
const prep=()=>t('Start tilberedning','Start preparing','شروع آماده‌سازی');
const mark=()=>t('Merk klar','Mark ready','آماده شد');
const collect=()=>t('Hentet','Collected','تحویل شد');
const readyLabels=()=>[prep(),mark(),collect()];
const tickTime=o=>{let s=Math.max(0,Math.floor((Date.now()-Date.parse(o.created))/1000));return [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')};
function chooseMode(){
 modal(`<h3>${orderMode()}</h3><p>${t('Velg hvilke ordrer du vil se.','Choose your queue.','صف سفارش را انتخاب کنید.')}</p>${truckOptions().map(([id,n])=>button('focus:'+id,esc(n),'btn full '+(id==='both'?'dark':''))).join('')}`,'sheetbody')
}
async function wake(){try{if(!document.hidden&&'wakeLock'in navigator&&['kitchen','display'].includes(active)&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>wakeLock=null)}}catch{}}
function initAudio(){try{audioCtx??=new AudioContext();audioCtx.resume().catch(()=>{})}catch{}}
function ding(){if(!sound||!audioCtx)return;try{for(let i=0;i<2;i++){let osc=audioCtx.createOscillator(),vol=audioCtx.createGain();osc.frequency.value=[720,995][i];let at=audioCtx.currentTime+i*.14;vol.gain.setValueAtTime(.0001,at);vol.gain.exponentialRampToValueAtTime(.12,at+.015);vol.gain.exponentialRampToValueAtTime(.0001,at+.4);osc.connect(vol).connect(audioCtx.destination);osc.start(at);osc.stop(at+.43)}}catch{}}
function toggleFull(){try{if(document.fullscreenElement)document.exitFullscreen()?.catch(()=>{});else document.documentElement.requestFullscreen?.()?.catch(()=>{})}catch{}}
function exitFocus(){
 if(wakeLock)wakeLock.release().catch(()=>{});if(focused&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});focused=false;loaded=false;lastMove=null
}
function enterMode(m){mode=m;put('mode',mode);close();initAudio();focused=true;if(!document.fullscreenElement)toggleFull();if(active!=='kitchen')go('kitchen');else drawKitchen()}
function kbar(){return `<div class="kbar"><div class="flex"><span class="kbrand" dir="ltr">COCO</span>${button('mode',esc(truckName(mode))+ic('down'),'kselect')}<span class="connection" id="connection"></span></div>
 <div class="ktools">
 ${config.live?'':button('sample',ic('plus',18)+'<span>'+t('Testordre','Test ticket','تست')+'</span>','kbutton','aria-label="'+t('Testordre','Test ticket','تست')+'"')}
 ${iconBtn('voice','mic',t('Snakk','Speak','صحبت'),'kbutton bright')}
 ${iconBtn('undo','undo',t('Angre','Undo','بازگردانی'),'kbutton undo')}
 ${iconBtn('sound',sound?'sound':'mute',t('Lyd','Sound','صدا'),'kbutton')}
 ${iconBtn('pause',isPaused()?'start':'pause',isPaused()?t('Åpne','Resume','ادامه'):t('Sett på pause','Pause orders','توقف سفارش‌ها'),'kbutton '+(isPaused()?'stopped':''))}
 ${iconBtn('adjust','settings',titleSet().settings,'kbutton')}
 ${iconBtn('full','expand',t('Fullskjerm','Fullscreen','تمام صفحه'),'kbutton expand')}
 ${iconBtn('quit','close',t('Avslutt','Exit','خروج'),'kbutton')}</div></div>`}
const affected=()=>mode==='both'?fleet().map(v=>v.id):[mode],isPaused=()=>affected().every(m=>config.pause.includes(m));
const connection=()=>{if(!$('#connection'))return;$('#connection').textContent=queueStatus==='offline'?t('Kobler til …','Reconnecting …','اتصال مجدد …'):isPaused()?paused():config.live?t('Tilkoblet','Connected','متصل'):t('Test','Test','آزمایشی');$('#connection').className='connection '+(queueStatus==='offline'||isPaused()?'bad':'')};
function column(s){
 let arr=queue.filter(o=>o.status===s&&selected(o));
 return `<section class="lane lane${s}"><h3>${statusName(s)} <b>${arr.length}</b></h3><div class="stack">${arr.map(o=>`<article class="ticket"><div class="row"><span class="num">#${o.num}</span><span class="timer" data-time="${o.num}" dir="ltr">${tickTime(o)}</span></div>
 <small>${esc(truckName(o.truck))} · ${money(o.amount,o.currency)}</small>
 <div class="ticketlines">${lines(o)}</div>
 ${o.note?`<p class="warn">! ${esc(o.note)}</p>`:''}
 <div class="ticketbuttons">${button('move:'+o.num+':'+s,readyLabels()[s],'btn nextstage')+button('options:'+o.num,'•••','moreopt','aria-label="'+t('Valg','Options','گزینه‌ها')+'"')}</div></article>`).join('')||`<div class="vacant">${s===0?t('Venter på ordrer','Waiting for orders','منتظر سفارش'):t('Ingen ordrer','No orders','سفارشی نیست')}</div>`}</div></section>`
}
function drawKitchen(){
 if(active!=='kitchen')return;
 let scrolls=$$('.stack').map(s=>s.scrollTop),x=$('.lanes')?.scrollLeft||0;
 app.innerHTML=kbar()+`<div class="kjump">${[0,1,2].map(s=>button("jump:"+s,statusName(s)+` <b>${queue.filter(o=>o.status===s&&selected(o)).length}</b>`,"lane"+s)).join("")}</div><div class="lanes">${[0,1,2].map(column).join('')}</div>`;
 $$('.stack').forEach((s,i)=>s.scrollTop=scrolls[i]||0);$('.lanes').scrollLeft=x;$('.undo').disabled=!lastMove;connection();timers()
}
function timers(){
 if(active!=='kitchen')return;
 $$('[data-time]').forEach(el=>{let o=queue.find(o=>o.num===+el.dataset.time);if(!o)return;el.textContent=tickTime(o);let minutes=(Date.now()-Date.parse(o.created))/60000;el.className='timer '+(minutes>=config.eta?'late':minutes>=config.eta*.65?'soon':'')})
}
async function syncQueue(){
 let data=await rpc('queue',{device});if(active!=='kitchen')return;
 if(loaded&&data.some(n=>n.status===0&&selected(n)&&!queue.find(o=>o.num===n.num)))ding();
 let changed=JSON.stringify(queue)!==JSON.stringify(data);
 queue=data;queueStatus='ok';if(!loaded||changed||!$('.lanes'))drawKitchen();else connection();loaded=true
}
async function kitchen(){
 if(!role&&config.live)return go('manage');
 if(!role){preview=true;config={...config,...get('trial',{}),live:false}}
 mode=get('mode','both');if(!fleet().some(v=>v.id===mode))mode='both';loaded=false;await syncQueue();wake()
}
async function moveTicket(num,from,status,undo=false){
 if(editingMove)return;editingMove=true;
 try{
 await rpc('move',{num,from,status,device});lastMove=undo?null:{num,from:status,status:status===4?0:from};close();await syncQueue();drawKitchen()
 }catch(e){await syncQueue();throw problem(e.message==='stale'?stale():errorMsg())}finally{editingMove=false}
}
async function sample(){
 if(config.live)return;
 const eligible=fleet().filter(v=>!config.pause.includes(v.id)&&activeDishes(v.id).some(i=>!i.sold));
 const truck=mode==='both'?eligible[queue.filter(a=>a.status<3).length%eligible.length]?.id:mode;
 if(config.pause.includes(truck))throw problem(paused());
 const choices=activeDishes(truck).filter(i=>!i.sold);
 if(!choices.length)throw problem(t('Legg til en tilgjengelig rett først.','Add an available dish first.','ابتدا یک غذای موجود اضافه کنید.'));
 let p=choices[Math.floor(Math.random()*choices.length)],q=1+Math.floor(Math.random()*3);
 await rpc('place',{demo:true,rev,truck,token:uid(),device,items:[{id:p.id,qty:q}],amount:p.price*q,note:truck==='taco'?t('Uten løk','No onion','بدون پیاز'):''});await syncQueue()
}
async function setPause(){
 const list=affected(),stop=!isPaused();let pause=config.pause.filter(s=>!list.includes(s));if(stop)pause.push(...list);
 await changeCfg({...config,pause});drawKitchen();
 say(stop?paused():t('Åpent','Open','باز است'))
}
function adjust(){
 modal(`<h3>${titleSet().settings}</h3>
 <form id="adjust">${field(t('Ventetid (min)','Wait (min)','زمان انتظار'),'eta','number',config.eta,true,'min="1" max="180"')}
 ${role==='kitchen'?'':config.menu.filter(p=>selected(p)&&!p.hidden&&!truckBy(p.truck)?.archived).map(p=>`<label class="checkline"><input type="checkbox" name="${p.id}" ${p.sold?'checked':''}>${esc(nameOf(p))} · ${sold()}</label>`).join('')}
 ${submitButton(txtSave())}</form><br>${langSelect()}<p><a class="textlink" href="#display" target="_blank" rel="noopener">${t('Åpne henteskjerm','Open pickup screen','باز کردن نمایشگر')}</a></p>`,'sheetbody');
 formHandler('#adjust',async d=>{await changeCfg({...config,eta:+d.eta,menu:config.menu.map(p=>selected(p)&&!p.hidden?{...p,sold:!!d[p.id]}:p)});close();drawKitchen()})
}
async function display(){
 let board=await rpc('board');if(active!=='display')return;
 const before=$('.pickup')?.dataset.ready,ready=board.filter(o=>o.status===2).map(o=>o.num).join(',');
 if(before!==undefined&&before!==ready&&ready)ding();
 app.innerHTML=`<div class="kbar">${logo()}<div class="flex">${config.live?'':t('Test','Test','آزمایشی')}${langSelect()}${iconBtn('full','expand',t('Fullskjerm','Fullscreen','تمام صفحه'),'kbutton')}${iconBtn('home','close',t('Tilbake','Back','بازگشت'),'kbutton')}</div></div>
 <div class="pickup" data-ready="${ready}">${[1,2].map(s=>`<section><h2>${statusName(s)}</h2><div>${board.filter(o=>s===1?o.status<2:o.status===2).map(o=>`<b>#${o.num}</b>`).join('')||'—'}</div></section>`).join('')}</div>`;wake()
}
const numerals=v=>v.toLowerCase().replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)&15)).replace(/(\d)[ ,٬](?=\d{3}\b)/g,'$1').trim();
let pending=[],dictation='';
const examples=()=>active==='kitchen'?t('«Ordre 104 er klar»','“Order 104 is ready”','«سفارش ۱۰۴ آماده است»'):t('«Ordremodus», «Birria utsolgt» eller «ventetid 15 minutter»','“Order mode”, “Birria sold out” or “wait time 15 minutes”','«حالت سفارش»، «بیریا تمام شد» یا «زمان انتظار ۱۵ دقیقه»');
function voiceDialog(){
 pending=[];dictation='';
 modal(`<h3>${t('Talestyring','Voice controls','فرمان صوتی')}</h3><p>${examples()}</p>
 ${select(t('Talespråk','Spoken language','زبان گفتار'),'speech',[['fa-IR','فارسی'],['nb-NO','Norsk'],['en-US','English']],voiceLang)}
 <textarea id="words" rows="3" aria-label="${t('Kommando','Command','دستور')}"></textarea>
 <div id="proposed"></div><div class="flex">${button('listen',ic('mic')+t('Snakk','Speak','صحبت'),'btn sun')+button('parse',t('Se forslag','Review','بررسی'),'btn')}</div><div class="err"></div>`,'sheetbody');
 $('[name=speech]').onchange=e=>{voiceLang=e.target.value;put('voiceLang',voiceLang);if(sr)sr.abort();listen()};$('#words').oninput=()=>{$('#proposed').innerHTML='';pending=[]};listen()
}
function listen(){
 const Speech=speechOK();if(!Speech){$('.err').textContent=t('Tale krever en nettleser med talegjenkjenning. Du kan skrive her.','Voice recognition is unavailable here. Type a command instead.','تشخیص صدا در دسترس نیست. دستور را بنویسید.');return}
 if(isListening){sr?.stop();return}
 const mic=new Speech();sr=mic;mic.lang=voiceLang;mic.interimResults=true;mic.continuous=false;
 mic.onstart=()=>{isListening=true;if($('[data-do=listen]'))$('[data-do=listen]').classList.add('pink')};
 mic.onresult=e=>{
 let text=Array.from(e.results).map(o=>o[0].transcript).join(' ');if(!$('#words'))return;
 $('#words').value=text;if(e.results[e.results.length-1].isFinal){
 if(/^(تایید|تأیید|confirm|bekreft)/i.test(text)&&pending.length)confirmVoice().catch(()=>say(errorMsg()));
 else if(/^(لغو|cancel|avbryt)/i.test(text))close();else parseVoice()
 }};
 mic.onerror=e=>{if($('.err')&&e.error!=='aborted')$('.err').textContent=t('Sjekk mikrofonen, eller skriv kommandoen.','Check microphone access or type the command.','میکروفن را بررسی کنید یا فرمان را بنویسید.')};
 mic.onend=()=>{isListening=false;$('[data-do=listen]')?.classList.remove('pink')};try{mic.start()}catch{mic.onerror({})}
}
sheet.addEventListener('close',()=>{sr?.abort();isListening=false});
function spokenTruck(line){
 const normalize=s=>numerals(s).replace(/[^\p{L}\d]/gu,'');
 const labels=fleet().map(v=>[v.id,normalize(truckName(v.id))]).sort((a,b)=>b[1].length-a[1].length);
 const found=labels.find(([,name])=>name&&normalize(line).includes(name));
 if(found)return found[0];
 const type=/taco|تاکو/.test(line)?'taco':/crepe|crêpe|کرپ/.test(line)?'crepe':/mac|مک/.test(line)?'mac':'both';
 return fleet().some(v=>v.id===type)?type:'both'
}
function parseVoice(){
 let s=numerals($('#words').value);pending=[];
 for(let line of s.split(/[,،;\n]| and | og | و /)){
 let n=Number(line.match(/\d+/)?.[0]);let o=queue.find(x=>x.num===n);
 let alias={pollo:/chicken|kylling|مرغ/,birria:/beef|okse|بیریا|گوشت/,verde:/vegan|vegetar|ورده/,berry:/berry|jordbær|توت/,choco:/choco|sjokolade|شکلات/,lemon:/lemon|sitron|لیمو/};
 let item=config.menu.find(p=>line.includes(nameOf(p).toLowerCase())||line.includes(p.id)||alias[p.id]?.test(line));
 let add=(label,fn)=>pending.push({label,fn});
 if(/order mode|ordremodus|حالت سفارش/.test(line))add(orderMode(),()=>enterMode(spokenTruck(line)));
 else if(/ventetid|wait|انتظار|دقیقه/.test(line)&&n>0&&n<=180)add(n+' min',()=>changeCfg({...config,eta:n}));
 else if(o&&/klar|ready|آماده|hentet|collected|تحویل|start|شروع/.test(line)){
 let to=/hentet|collected|تحویل/.test(line)?3:/start|شروع/.test(line)?1:2;
 if(o.status+1===to)add('#'+n+' · '+statusName(to),()=>moveTicket(n,o.status,to))
 }
 else if(item&&/sold out|utsolgt|تمام|ناموجود|available|tilgjengelig|موجود/.test(line)){
 let soldOut=/sold out|utsolgt|تمام|ناموجود/.test(line);add(nameOf(item)+' · '+(soldOut?sold():t('Tilgjengelig','Available','موجود')),()=>changeCfg({...config,menu:config.menu.map(i=>i.id===item.id?{...i,sold:soldOut}:i)}))
 }
 else if(item&&n>0&&n<10000)add(nameOf(item)+' · '+money(n),()=>changeCfg({...config,menu:config.menu.map(i=>i.id===item.id?{...i,price:n}:i)}));
 else if(n&&/expense|income|utgift|inntekt|درآمد|هزینه/.test(line)&&active==='manage'){
 let kind=/expense|utgift|هزینه/.test(line)?'out':'in',m=spokenTruck(line),id=uid();
 add((kind==='in'?'+':'−')+money(n)+' · '+truckName(m),()=>saveRecord('entry',id,{date:today(),kind,label:line,amount:n,currency:config.currency,truck:m}))
 }
 else if(/undo|angre|برگردان/.test(line)&&savedConfig)add(t('Angre endring','Undo edit','بازگردانی'),()=>changeCfg(savedConfig));
 else if(/pause|stopp|توقف/.test(line)&&!isPaused())add(paused(),setPause)
 }
 $('#proposed').innerHTML=pending.length?`<div class="notice">${pending.map(p=>esc(p.label)).join('<br>')}${button('confirmvoice',t('Bekreft valgte endringer','Confirm listed changes','تأیید موارد بالا'),'btn dark full')}</div>`:`<p>${t('Prøv en annen formulering.','Try another command.','لطفاً دوباره بیان کنید.')}</p>`
}
async function confirmVoice(){let tasks=pending;pending=[];for(let a of tasks)await a.fn();close();if(active==='kitchen')drawKitchen();say(t('Utført','Done','انجام شد'))}
async function kitchenAction(k,v,x,b){
 switch(k){
 case 'jump':return $('.lane')[+v]?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'start'});
 case 'mode':return chooseMode();
 case 'focus':return enterMode(v);
 case 'full':focused=true;initAudio();toggleFull();return;
 case 'quit':preview=demo();return go('manage');
 case 'pause':return setPause();
 case 'adjust':return adjust();
 case 'sample':b.disabled=true;initAudio();try{await sample()}finally{b.disabled=false}return;
 case 'sound':sound=!sound;put('sound',sound);initAudio();if(sound)ding();drawKitchen();return;
 case 'undo':if(lastMove)await moveTicket(lastMove.num,lastMove.from,lastMove.status,true);return;
 case 'move':return moveTicket(+v,+x,+x+1);
 case 'options':{const o=queue.find(z=>z.num===+v);return modal(`<h3>#${v}</h3>${o.status?button('back:'+v+':'+o.status,t('Tilbake','Back','بازگشت')+' · '+statusName(o.status-1),'btn full'):''}${button('cancel:'+v+':'+o.status,t('Kanseller ordre','Cancel order','لغو سفارش'),'btn pink full')}`,'sheetbody')}
 case 'back':return moveTicket(+v,+x,+x-1);
 case 'cancel':return moveTicket(+v,+x,4);
 case 'voice':return voiceDialog();
 case 'parse':return parseVoice();
 case 'confirmvoice':return confirmVoice();
 case 'listen':return listen()
 }
}
async function poll(){
 if(polling||document.hidden||editingMove)return;
 polling=true;
 try{
 if(active==='kitchen')await syncQueue();else if(active==='display')await display();else if(active==='order')await track();
 if(active==='shop'&&receipt&&Date.now()-lastFetch>12000){
 const o=await rpc('track',{token:receipt.token});if(!o||o.status>=3){receipt=null;put('receipt',null);$('.tracker')?.remove()}
 }
 if(Date.now()-lastFetch>12000&&!sheet.open&&active!=='manage'){lastFetch=Date.now();let changed=await catalog();if(changed&&active==='shop'&&!sheet.open)shop();if(changed&&active==='kitchen'){if(!role&&config.live)return go('manage');drawKitchen()}}
 online=true;queueStatus='ok';connection()
 }catch{online=false;queueStatus='offline';connection();if(active==='display'||active==='order')say(t('Frakoblet · prøver igjen','Offline · reconnecting','اتصال قطع شده است'))}finally{polling=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll();wake()}});
window.addEventListener('online',poll);
async function start(){
 chooseLanguage(location.search.includes('code=')?'manage':location.hash.slice(1));if(location.search.includes('code='))await signInCheck();
 if(location.hash==='#manage'){try{let r=await fetch(endpoint+'/auth/v1/settings',{headers:{apikey}});googleReady=(await r.json()).external?.google===true}catch{}}
 await route();if(active==='shop')poll();
 setInterval(poll,2300);setInterval(timers,1000)
}
start()