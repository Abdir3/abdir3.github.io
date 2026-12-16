'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], app=$('#app'),sheet=$('#sheet');
const get=(k,f)=>{try{return JSON.parse(localStorage.getItem('sd.'+k))??f}catch{return f}},put=(k,v)=>localStorage.setItem('sd.'+k,JSON.stringify(v)),uid=()=>crypto.randomUUID();
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
let lang=get('lang','nb'), device=get('device',uid()), cart=get('cart',[]),receipt=get('receipt',null),session=get('session',null);
put('device',device);
const t=(n,e,f)=>({nb:n,en:e,fa:f})[lang]??n;
const locale=()=>t('nb-NO','en-GB','fa-IR'), money=(n,c=config.currency)=>Number(n).toLocaleString(locale(),{maximumFractionDigits:2})+' '+(c==='NOK'&&lang==='nb'?'kr':c);
const dateStr=x=>new Date(x).toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric'}),today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'});
const endpoint='https://lkqjzsjpmlqiunhvhgtj.supabase.co', apikey='sb_publishable_F-3IjGNWPfl4IA3WrikVyg_1BIaqFv4';
const menu0=[['pollo','taco',129],['birria','taco',149],['verde','taco',119],['berry','crepe',99],['choco','crepe',109],['lemon','crepe',79]].map(([id,truck,price])=>({id,truck,price}));
const details={
 pollo:[['Pollo Asado','Pollo Asado','تاکو مرغ گریل'],['Grillet kylling, mango, koriander og lime.','Grilled chicken, mango, coriander and lime.','مرغ گریل، انبه، گشنیز و لیمو.'],['Spør oss','Ask us','از ما بپرسید']],
 birria:[['Birria','Birria','بیریا'],['Langtidskokt oksekjøtt, smeltet ost og kraft til å dyppe i.','Slow-cooked beef, melted cheese and a rich dipping broth.','گوشت آرام‌پز، پنیر آب‌شده و عصارهٔ گوشت.'],['Melk','Milk','شیر']],
 verde:[['Verde','Verde','ورده'],['Svarte bønner, grillet mais, avokado og tomatsalsa.','Black beans, charred corn, avocado and tomato salsa.','لوبیا سیاه، ذرت، آووکادو و سس گوجه.'],['Spør oss','Ask us','از ما بپرسید']],
 berry:[['Berry Bliss','Berry Bliss','کرپ توت‌فرنگی'],['Friske jordbær, bringebær, krem og et dryss melis.','Strawberries, raspberries, cream and powdered sugar.','توت‌فرنگی، تمشک، خامه و پودر قند.'],['Hvete, melk, egg','Wheat, milk, eggs','گندم، شیر، تخم مرغ']],
 choco:[['Choco Banana','Choco Banana','شکلات و موز'],['Sjokolade, hasselnøtter og skivet banan.','Chocolate, hazelnuts and sliced banana.','شکلات، فندق و موز.'],['Hvete, melk, egg, hasselnøtter','Wheat, milk, eggs, hazelnuts','گندم، شیر، تخم مرغ، فندق']],
 lemon:[['Citron','Citron','لیمو'],['Klassisk fransk crêpe med smør, sukker og fersk sitron.','A French classic with butter, sugar and fresh lemon.','کرپ فرانسوی با کره، شکر و لیموی تازه.'],['Hvete, melk, egg','Wheat, milk, eggs','گندم، شیر، تخم مرغ']]
};
let config={menu:menu0,stops:[],eta:15,currency:'NOK',pause:[],live:false},rev=0,role=null,online=false,truck='taco',tab='taco',desk={records:[],sales:[]},queue=[],active='',polling=false,refreshing,notifier,qty=1,mode='both',preview=false;
const nameOf=p=>p.title||t(...(details[p.id]?.[0]||['–'])), descOf=p=>p.description||t(...(details[p.id]?.[1]||[''])), allergens=p=>p.allergens||t(...(details[p.id]?.[2]||['Spør oss','Ask us','از ما بپرسید'])),itemBy=id=>config.menu.find(p=>p.id===id);
const defaultFleet=[
 {id:'taco',name:'Taco Truck',paint:'aqua'},
 {id:'crepe',name:'Crêpe Truck',paint:'pink'},
 {id:'mac',name:'Mac & Cheese',paint:'gold'},
 ...['lime','lilac','coral'].map((paint,i)=>({id:'truck'+(4+i),number:4+i,name:'',paint,draft:true}))
];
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
const button=(cmd,label,cls='btn',attrs='')=>`<button type="button" class="${cls}" data-do="${cmd}" ${attrs}>${label}</button>`;
const iconBtn=(cmd,id,label,cls='circle')=>button(cmd,ic(id),cls,`aria-label="${esc(label)}" title="${esc(label)}"`);
const logo=()=>`<a href="#home" class="logo" aria-label="Coco" dir="ltr"><i></i>CO<span>CO</span></a>`;
const langSelect=()=>`<label class="language">${ic('globe',20)}<span>${t('NO','EN','FA')}</span>${ic('down',16)}<select aria-label="Language" data-lang>${['nb','en','fa'].map((l,i)=>`<option value="${l}" ${lang===l?'selected':''}>${['Norsk','English','فارسی'][i]}</option>`).join('')}</select></label>`;
const say=(m,delay=3700)=>{let el=$('#toast');el.textContent=m;el.className='show';clearTimeout(notifier);notifier=setTimeout(()=>el.className='',delay)};
function modal(content,cls=''){sheet.className=cls; sheet.innerHTML=iconBtn('close','close',t('Lukk','Close','بستن'),'circle x')+content;if(!sheet.open)sheet.showModal();sheet.scrollTop=0}
const close=()=>{sheet.close();sheet.innerHTML=''};
const errorMsg=()=>t('Kunne ikke lagre. Kontroller forbindelsen og prøv igjen.','Could not save. Check your connection and try again.','ذخیره انجام نشد. اتصال را بررسی و دوباره تلاش کنید.');

// A trial menu can include dishes that do not exist in the shared catalog.
// Keep tickets for those local edits on this device, separate from live orders.
const trialTickets=()=>get('trialTickets',[]).filter(o=>Date.now()-Date.parse(o.created)<24*3600000);
async function rpc(action,p={}){
 if(!config.live&&!role){
  if(action==='place'&&p.demo&&preview&&get('trial',null)){
   const tickets=trialTickets(),existing=tickets.find(o=>o.token===p.token);
   if(existing)return existing;
   const items=p.items.map(i=>{
    const dish=itemBy(i.id);
    if(!dish||dish.hidden||dish.sold||dish.truck!==p.truck||config.pause.includes(p.truck))throw Error('unavailable');
    return {...i,title:dish.title,price:dish.price}
   });
   const num=Math.max(9000,...tickets.map(o=>o.num))+1;
   const ticket={...p,items,num,local:true,status:0,created:new Date().toISOString(),currency:config.currency};
   put('trialTickets',[ticket,...tickets]);return ticket
  }
  if(['queue','board','track','move'].includes(action)){
   const tickets=trialTickets();
   if(action==='track'){
    const ticket=tickets.find(o=>o.token===p.token);if(ticket)return ticket
   }
   if(action==='move'&&queue.some(o=>o.num===p.num&&o.local)){
    const ticket=tickets.find(o=>o.num===p.num);
    if(!ticket||ticket.status!==p.from)throw Error('stale');
    ticket.status=p.status;put('trialTickets',tickets);return true
   }
   if((action==='queue'||action==='board')&&tickets.length){
    const shared=await requestDuo(action,p);
    return [...shared,...tickets.filter(o=>o.status<3)]
   }
  }
 }
 return requestDuo(action,p)
}
async function requestDuo(action,p={}){
 if(session&&session.expires_at*1000<Date.now()+45000){
  refreshing??=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(setSession).catch(e=>{if(e.status===400)setSession(null);else throw e}).finally(()=>refreshing=null);
  await refreshing
 }
 const res=await fetch(endpoint+'/rest/v1/rpc/duo',{method:'POST',headers:{apikey,'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({action,p}),signal:AbortSignal.timeout(12000)});
 if(!res.ok){let e=await res.json().catch(()=>({}));if(res.status===401)setSession(null);throw Error(e.message||'network')}
 return res.json()
}
async function auth(path,data){
 let r=await fetch(endpoint+'/auth/v1/'+path,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify(data)});let body=await r.json();if(!r.ok)throw Object.assign(new Error(body.msg||'auth'),{status:r.status});return body
}
function setSession(s){session=s;put('session',s);if(!s){role=null;desk={records:[],sales:[]};queue=[]}}
async function catalog(){
 const d=await rpc('catalog');let changed=d.rev!==rev||role!==d.role;rev=d.rev;config=d.config;role=d.role;online=true;
 if(!role&&!config.live&&preview){let local=get('trial',{});config={...config,...local,live:false}}
  if(active==='shop'&&location.hash.startsWith('#menu-')&&listed(location.hash.slice(6))&&changed)truck=tab=location.hash.slice(6);
 return changed
}
Object.assign(icons,{
 arrow:'M3 12h18m-7-7 7 7-7 7',upRight:'M5 19 19 5M6 5h13v13',
 cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 bars:'M2 8h20M2 16h20', turn:'M4 9C-1 13 4 17 12 17c7 0 12-4 9-7-2-2-8-3-12-2m3-3L9 8l3 3'
});
const cocoMark=()=>`<a href="#home" aria-label="Coco" class="mark" dir="ltr"><svg aria-hidden="true" viewBox="0 0 139 63" width="112" height="52" fill="currentColor">
<g transform="rotate(-6 65 30)">
<path d="M41 20c5-5 8-13 3-14C34 4 10 34 12 47c2 11 21-1 36-16l3 4C35 54 17 63 7 55-6 45 12 14 33 4 48-4 61 5 54 17c-4 8-12 11-15 9-3-2-1-5 2-6Z"/>
<path id="round-o" d="M65 22c-4-3-14 1-20 11-9 14-3 23 6 22 8-1 14-7 19-15 6 0 12-5 15-9l-2-3c-5 5-8 7-11 7 4-9-1-16-7-13Zm-5 8c-1 5 1 8 5 9-3 6-10 12-13 9-3-3 2-13 8-18Zm7 4c-3-2-1-9 1-8 2 0 1 5-1 8Z" fill-rule="evenodd"/>
<path d="M95 36c9-11 0-18-10-13-10 5-19 22-13 29 7 8 23-1 33-14l-2-4c-10 11-20 17-22 13-3-4 8-22 12-20 1 1-1 3-3 6-2 4 2 6 5 3Z"/>
<use href="#round-o" x="54"/></g></svg></a>`;
const findUs=()=>t('Finn oss','Find us','آدرس ما'),bookLabel=()=>t('Book en vogn','Book a truck','رزرو ماشین'),menuLabel=()=>t('Se menyen','View menu','مشاهده منو');
function header(){
 const links=`<a href="#menu">${t('Meny','Menu','منو')}</a><a href="#trucks">${t('Vognene','Our trucks','ماشین‌ها')}</a><a href="#locations">${findUs()}</a><a href="#book">${t('Booking','Booking','رزرو')} ${ic('upRight',14)}</a>`;
 const bag=cart.length?t('Handlekurv','Your order','سبد من'):t('Bestill mat','Order food','سفارش غذا');
 return `<header class="mast"><div class="wrap bar">${cocoMark()}<nav>${links}</nav><div class="tools">${langSelect()}${button('cart',ic('bag',18)+`<span>${bag}</span>`+(cart.length?`<b>${cart.reduce((n,i)=>n+i.qty,0)}</b>`:''),'cartlink','aria-label="'+bag+'"')}${iconBtn('nav','bars',t('Navigasjon','Navigation','ناوبری'),'plain mobile')}</div></div><nav hidden id="small">${links}<a href="#manage">${management()}</a></nav></header>`
}
const tallScreen=typeof matchMedia==='function'&&matchMedia('(max-aspect-ratio: 4/5)');
const classicScreen=typeof matchMedia==='function'&&matchMedia('(min-aspect-ratio: 11/10) and (max-aspect-ratio: 17/10)');
const reducedMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)');
const saveData=typeof navigator!=='undefined'&&navigator.connection?.saveData;
let stopped=!!(reducedMotion?.matches||saveData);
const cut=()=>tallScreen?.matches
 ? {poster:'assets/portrait.webp',src:'assets/coco-portrait.mp4'}
 : classicScreen?.matches ? {poster:'assets/coco-classic.webp',src:'assets/coco-air.mp4'}
 : {poster:'assets/coco-loop.webp',src:'assets/coco-loop.mp4'};
function hero(){
 const {poster,src}=cut();
 return `<section id="home" class="opening">
 <div class="reel" aria-hidden="true">
 <video class="take" poster="${poster}" muted loop playsinline disablepictureinpicture disableremoteplayback ${stopped?'preload="none"':'autoplay preload="auto" src="'+src+'"'}></video>
 </div>
 <div class="wrap frame">
 <div class="pitch">
 <h1>${t('Tacos &','Tacos &','تاکو و')}<br><em>${t('crêpes.','crêpes.','کرپ.')}</em></h1>
 <div class="calls"><a class="peach" href="#menu">${menuLabel()}${ic('arrow',20)}</a><a class="under" href="#book">${bookLabel()} ${ic('upRight',17)}</a></div>
 </div>
 </div></section>`
}
let shutScene=()=>{};
function mountFilm(){
 const root=$('.opening'),v=$('.take');
 let visible=true,disposed=false,stallTimer,recovery,localURL;
 v.muted=true;
 // On a stalled range request, retry once with a complete file at the same timestamp.
 function release(){
  clearTimeout(stallTimer);
  recovery?.abort();recovery=null;
  if(localURL)URL.revokeObjectURL(localURL);
  localURL=null
 }
 function waiting(){
  clearTimeout(stallTimer);
  if(disposed||recovery||!v.currentTime||v.seeking)return;
  const src=cut().src;
  stallTimer=setTimeout(async()=>{
   if(disposed||recovery||v.paused||v.readyState>=3)return;
   const request=recovery=new AbortController();
   try{
    const r=await fetch(src,{signal:request.signal});
    if(!r.ok||r.status===206)return;
    const movie=await r.blob();
    if(disposed||request.signal.aborted||v.readyState>=3||src!==cut().src)return;
    const at=v.currentTime;
    localURL=URL.createObjectURL(movie);
    v.src=localURL;v.currentTime=at;sync()
   }catch{/* The native player continues buffering. */}
  },1500)
 }
 v.addEventListener('waiting',waiting);
 function sync(){
  if(disposed)return;
  if(stopped||!visible||document.hidden||sheet.open){v.pause();return}
  if(!v.hasAttribute('src'))v.src=cut().src;
  if(v.paused)v.play().catch(()=>{/* Keep the poster if autoplay is blocked. */})
 }
 function resizeFilm(){
  const {poster,src}=cut(),at=v.currentTime;
  if(v.getAttribute('poster')===poster)return;
  release();v.poster=poster;
  if(v.hasAttribute('src')){
   v.src=src;
   if(at)v.currentTime=at;
  }
  sync()
 }
 function motion(paused){
  stopped=paused;viewer?.motion(!stopped);sync()
 }
 const preference=e=>motion(e.matches||!!saveData);
 const key=e=>{
  if(e.target===document.body&&visible&&!sheet.open&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&e.key==='k')motion(!stopped)
 };
 const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()});
 observer.observe(root);
 const modalWatch=new MutationObserver(sync);modalWatch.observe(sheet,{attributes:true,attributeFilter:['open']});
 const scrolled=()=>document.body.classList.toggle('scrolled',scrollY>32);
 for(const media of [tallScreen,classicScreen])media?.addEventListener?.('change',resizeFilm);
 reducedMotion?.addEventListener?.('change',preference);
 document.addEventListener('visibilitychange',sync);
 document.addEventListener('keydown',key);
 addEventListener('scroll',scrolled,{passive:true});scrolled();sync();
 return ()=>{
  disposed=true;observer.disconnect();modalWatch.disconnect();v.pause();
  v.removeEventListener('waiting',waiting);release();
  for(const media of [tallScreen,classicScreen])media?.removeEventListener?.('change',resizeFilm);
  reducedMotion?.removeEventListener?.('change',preference);
  document.removeEventListener('visibilitychange',sync);
  document.removeEventListener('keydown',key);
  removeEventListener('scroll',scrolled)
 }
}
const isDishImage=s=>typeof s==='string'&&s.length<105000&&/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
const photo=p=>{
 if(isDishImage(p.image))return `<div class="dish newpic uploaded"><img src="${p.image}" alt="${esc(nameOf(p))}" decoding="async"></div>`;
 let i=menu0.findIndex(d=>d.id===p.id);return i>=0&&!p.noPhoto?`<div class="dish" style="background-position:${i%3*50}% ${i<3?0:100}%" role="img" aria-label="${esc(nameOf(p))}"></div>`:`<div class="dish newpic no-photo" aria-hidden="true">${ic('fork',32)}</div>`};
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
function dishCard(p){
 return `<button class="food" data-do="dish:${esc(p.id)}">${photo(p)}<div class="foodinfo"><h3 dir="auto">${esc(nameOf(p))}</h3><p dir="auto">${esc(descOf(p))}</p><strong>${p.sold?sold():money(p.price)}</strong><span class="circle">${ic(p.sold?'minus':'plus')}</span></div></button>`
}
function menuHTML(){
 const list=fleet(true),items=dishesFor(tab),many=items.length>featuredCount,showAll=many&&expandedTruck===tab;
 const position=list.findIndex(v=>v.id===tab)+1;
 const number=n=>n.toLocaleString(locale(),{minimumIntegerDigits:2});
 const title=position?menuName(tab):t('Meny','Menu','منو');
 const more=showAll?t('Vis færre','Show less','نمایش کمتر'):t('Se hele menyen','View full menu','نمایش کل منو')+' ('+items.length.toLocaleString(locale())+')';
 return `<section class="wrap menu" id="menu" aria-labelledby="menu-heading"><div class="sectionrow">
 <div class="menu-heading"><div class="eyeline"><i></i>${t('Meny','Menu','منو')}${list.length>1?`<span></span><bdi dir="ltr">${number(position)} / ${number(list.length)}</bdi>`:''}</div>
 <h2 id="menu-heading" dir="auto" aria-live="polite" class="${title.length>20?'long-title':''}">${esc(title)}</h2></div>
 ${truckControl('menu',tab)}</div>
 <div class="cards" id="menu-dishes">${(showAll?items:items.slice(0,featuredCount)).map(dishCard).join('')||`<p class="soon">${upcoming()}</p>`}</div>
 ${many?button('moreDishes',more+ic('down',18),'more-dishes','aria-controls="menu-dishes" aria-expanded="'+showAll+'"'):''}
 <small class="caption">${preview&&!role?'<a class="preview-back" href="#manage">'+ic('prev',16)+management()+'</a>':''}${config.live?t('Si fra om allergier før du bestiller.','Tell us about allergies before ordering.','پیش از سفارش دربارهٔ حساسیت‌ها بپرسید.'):t('Prøvemeny · Eksempelpriser og illustrasjonsbilder. Ingen ekte kjøp.','Test menu · Sample prices and illustrative photos. No real purchases.','منوی آزمایشی با قیمت و تصویر نمونه. خرید واقعی انجام نمی‌شود.')}</small></section>`
}
function toggleDishes(){
 const expand=expandedTruck!==tab;
 expandedTruck=expand?tab:'';
 $('#menu').outerHTML=menuHTML();
 if(expand){
  const first=$$('#menu-dishes .food')[featuredCount];
  first?.focus({preventScroll:true});
  first?.scrollIntoView({block:'nearest',behavior:stopped?'instant':'smooth'})
 }else{
  $('#menu').scrollIntoView({block:'start',behavior:stopped?'instant':'smooth'});
  $('#menu .more-dishes')?.focus({preventScroll:true})
 }
}
const management=()=>t('Drift','Management','مدیریت');
function stops(){
 let places=config.stops.filter(s=>s.end>=today()&&(s.truck==='both'||listed(s.truck))).sort((a,b)=>a.date.localeCompare(b.date));
 return `<section id="locations"><div class="wrap stops"><div>${sectionTitle(t('Finn oss','Find us','ما کجاییم؟'))}<p>${t('Markeder og festivaler i Norge og Sverige.','Markets and festivals across Norway and Sweden.','بازارها و جشنواره‌های نروژ و سوئد.')}</p></div><div class="schedule">${places.length?places.map(s=>`<a rel="noopener" target="_blank" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.location)}">${ic('pin',32)}<div><b>${esc(s.title)} · ${esc(s.location)}</b><br>${dateStr(s.date)}${s.end!==s.date?' – '+dateStr(s.end):''} · ${esc(s.hours)}<br>${esc(truckName(s.truck))}</div></a>`).join(''):`<div>${ic('calendar',32)}${t('Neste stopp annonseres snart.','Next stop to be announced.','مقصد بعدی به‌زودی اعلام می‌شود.')}</div>`}</div></div></section>`
}
function footer(){
 return `<footer><div class="wrap footlinks">${cocoMark()}<a href="#manage">${ic('user',17)} ${management()}</a><a href="#display">${ic('screen',17)} ${t('Henteskjerm','Pickup screen','نمایش سفارش')}</a><a href="personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a>${langSelect()}</div></footer>`
}
function showroom(){
 return `<section id="trucks" class="wrap showroom"><div class="invite">
 <div class="eyeline"><i></i>${t('Vognene','Our trucks','ماشین‌ها')}</div>
 <h2>${t('Coco på hjul.','Coco on wheels.','کوکو روی چرخ‌ها.')}</h2>

 <p>${t('Bryllup, bursdag eller firmafest? Vi kommer med én eller flere vogner og lager maten på stedet.','Wedding, birthday or office party? Book one or more trucks and we’ll cook on the spot.','عروسی، تولد یا جشن شرکت؟ یک یا چند ماشین را رزرو کنید تا همان‌جا برایتان غذا بپزیم.')}</p>
 <div class="calls">${button('booking',bookLabel()+ic('upRight',18),'peach')}<a class="under" id="truckmenu" href="#menu-${truck}">${menuLabel()}</a></div>
 </div><div class="exhibit">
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
 const controls=$('.model-choices');
 controls.innerHTML=truckControl('model',truck);
 const pic=$('#orbit img');
 if(pic){pic.src=truckPoster(truck);pic.alt=truckName(truck)}
 link.href='#menu-'+truck;
 viewer?.paint(truckPaint(truck))
}
function changeTruck(id,origin='menu',from){
 if(!listed(id))return;
 const focus=from?.classList.contains('truck-step')?(from.classList.contains('prev')?'.prev':'.next'):'.truck-trigger';
 if(sheet.open)close();
 if(truck!==id||tab!==id){
  const anchor=origin==='model'?$('#trucks'):$('#menu');
  const before=anchor.getBoundingClientRect().top;
  truck=tab=id;expandedTruck='';
  $('#menu').outerHTML=menuHTML();updateModel();
  const after=$(origin==='model'?'#trucks':'#menu').getBoundingClientRect().top;
  if(Math.abs(after-before)>1)window.scrollBy({top:after-before,behavior:'instant'});
  if(!stopped)$('#menu').classList.add('new-menu');
  history.replaceState(null,'',origin==='menu'?'#menu-'+id:'#trucks')
 }
 $('[data-area="'+origin+'"] '+focus)?.focus({preventScroll:true})
}
function shop(){
 if(!listed(truck))truck=tab=fleet(true)[0]?.id||'';
 if(!listed(tab))tab=truck;
 const fleetKey=JSON.stringify(fleet(true));
 if($('.opening')&&app.dataset.language===lang&&app.dataset.fleet===fleetKey){
  $('#menu').outerHTML=menuHTML();$('#locations').outerHTML=stops();
  if($('#truckmenu')?.getAttribute('href')!=='#menu-'+truck)updateModel();
  return
 }
 shutScene();app.dataset.language=lang;app.dataset.fleet=fleetKey;
 app.innerHTML=header()+hero()+'<div class="afterglow">'+menuHTML()+(truck?showroom():'')+stops()+footer()+'</div>'+(receipt?`<a class="btn dark tracker" href="#order">${ic('bag')} #${receipt.num} · ${t('Følg ordre','Track order','پیگیری')}</a>`:'');
 const filmOff=mountFilm(),truckOff=truck?mountTruck():()=>{};
 shutScene=()=>{filmOff();truckOff();shutScene=()=>{}};
}
const tests=()=>t('Testmodus · Ingen betaling eller mat blir bestilt.','Test mode · No charge or food order.','حالت آزمایشی · سفارش واقعی یا پرداختی انجام نمی‌شود.');
const demoNote=()=>config.live?'':`<p class="notice">${tests()}</p>`;
const total=()=>cart.reduce((n,i)=>n+((itemBy(i.id)?.price||0)+(i.extra?15:0))*i.qty,0);
const extraName=s=>s==='taco'?t('Ekstra guacamole','Extra guacamole','گواکاموله اضافه'):t('Ekstra krem','Extra cream','خامه اضافه');
const stepper=(a,n,b)=>`<div class="flex stepper">${iconBtn(a,'minus',t('Færre','Less','کمتر'))}<strong>${n}</strong>${iconBtn(b,'plus',t('Flere','More','بیشتر'))}</div>`;
function dish(id,reset=true){
 const p=itemBy(id);if(!p||p.hidden||!listed(p.truck))return;
 if(reset)qty=1;
 modal(`${photo(p)}<div class="sheetbody"><h3>${esc(nameOf(p))}</h3><p>${esc(descOf(p))}</p>
 <p><strong>${t('Allergener','Allergens','حساسیت‌ها')}</strong> · ${esc(allergens(p))}</p>
 <label class="checkline" ${['taco','crepe'].includes(p.truck)?'':'hidden'}><input type="checkbox" id="extra">${extraName(p.truck)} + ${money(15)}</label>
 <div class="row">${stepper('q:-1',qty,'q:1')}<b id="sum">${money(p.price*qty)}</b></div>
 ${p.sold||config.pause.includes(p.truck)?`<p class="notice">${p.sold?sold():paused()}</p>`:button('add:'+id,ic('bag')+t('Legg i kurven','Add to bag','افزودن به سبد'),'btn dark full')}</div>`,'detail');
 $('#extra').onchange=()=>$('#sum').textContent=money((p.price+($('#extra').checked?15:0))*qty)
}
const paused=()=>t('Bestilling er midlertidig stengt','Orders temporarily paused','سفارش موقتاً متوقف است');
function cartView(){
 if(!cart.length){close();go('menu-'+tab);return}
 const truck=cart[0].truck,can=listed(truck)&&cart.every(i=>itemBy(i.id)?.truck===truck&&!itemBy(i.id).hidden&&!itemBy(i.id).sold)&&!config.pause.includes(truck);
 modal(`<h3>${t('Din bestilling','Your order','سفارش شما')}</h3><p>${esc(truckName(truck))} · ${config.eta} min</p>
 ${cart.map((i,n)=>`<div class="row line"><div><b>${esc(nameOf(itemBy(i.id)||i))}</b>${i.extra?'<br>'+extraName(truck):''}<br>${money(((itemBy(i.id)?.price||0)+(i.extra?15:0))*i.qty)}</div>${stepper('less:'+n,i.qty,'more:'+n)}</div>`).join('')}
 <div class="row line"><b>${t('Totalt','Total','مجموع')}</b><b>${money(total())}</b></div>
 <label>${t('Merknad til kjøkkenet','Kitchen note','یادداشت آشپزخانه')}<textarea id="note" rows="2" maxlength="240" placeholder="${t('F.eks. uten løk','e.g. no onion','مثلاً بدون پیاز')}">${esc(get('note',''))}</textarea></label>
 ${demoNote()}${!can?`<p>${t('Sjekk utsolgte varer og åpningstid.','Review availability and opening hours.','موجودی و ساعت کار را بررسی کنید.')}</p>`:''}
 ${button('place',config.live?t('Bestill og betal ved henting','Order and pay at pickup','سفارش و پرداخت هنگام دریافت'):t('Send testordre','Send test order','ارسال سفارش آزمایشی'),'btn dark full',can?'':'disabled') }
 ${button('continue',t('Legg til mer','Add more','افزودن موارد بیشتر'),'textlink')}`,'sheetbody');
 $('#note').oninput=e=>put('note',e.target.value)
}
function saveCart(){put('cart',cart);if($('header'))$('header').outerHTML=header()}
function addCart(id,extra,replace=false){const p=itemBy(id);
 if(replace)cart=[];
 if(cart.length&&cart[0].truck!==p.truck){modal(`<h3>${t('Bytte vogn?','Switch trucks?','تغییر ماشین؟')}</h3><p>${t('Hver vogn har egen kø. Tøm kurven for å bytte.','Each truck has its own queue. Clear the bag to switch.','هر ماشین صف جداگانه دارد. برای تغییر، سبد را خالی کنید.')}</p>${button('replace:'+id+':'+Number(extra),t('Tøm og bytt','Clear and switch','تغییر و حذف سبد'),'btn dark full')}${button('cart',t('Tilbake til kurven','Return to bag','برگشت به سبد'),'textlink')}`,'sheetbody');return}
 const match=cart.find(i=>i.id===id&&i.extra===extra);
 if(match)match.qty=Math.min(20,match.qty+qty);else cart.push({id,extra,qty,truck:p.truck});
 saveCart();cartView()
}
async function place(el){
 if(!cart.length||el.disabled)return;if(!rev){try{await catalog()}catch{cartView();$('#note').insertAdjacentHTML('afterend','<small>'+errorMsg()+'</small>');return}}
 el.disabled=true;
 const p={truck:cart[0].truck,items:cart,note:$('#note').value,amount:total(),rev,device,demo:!config.live};
 const key=JSON.stringify(p);let old=get('pending',{});let token=old.key===key?old.token:uid();put('pending',{key,token});
 try{const o=await rpc('place',{...p,token});receipt={token,num:o.num};put('receipt',receipt);put('pending',null);cart=[];put('note','');saveCart();close();go('order')}
 catch(e){el.disabled=false;if(['refresh','unavailable','price','paused'].includes(e.message)){await catalog();cartView();$('.sheetbody h3').insertAdjacentHTML('afterend',`<p class="notice">${t('Menyen er endret. Sjekk bestillingen.','Menu changed. Please review.','منو تغییر کرده، دوباره بررسی کنید.')}</p>`)}else $('#note').insertAdjacentHTML('afterend','<small>'+errorMsg()+'</small>')}
}
const statusName=s=>[t('Ny','New','جدید'),t('Tilberedes','Preparing','در حال آماده‌سازی'),t('Klar','Ready','آماده'),t('Hentet','Collected','تحویل شده'),t('Kansellert','Cancelled','لغو شد')][s];
const lines=(o,prices=false)=>o.items.map(i=>`<div class="row"><span><b>${i.qty}×</b> ${esc(nameOf(i))}${i.extra?`<small> + ${extraName(o.truck)}</small>`:''}</span>${prices?money((i.price+(i.extra?15:0))*i.qty,o.currency):''}</div>`).join('');
function orderHTML(o){return `<div class="receipt"><div class="eyebrow">${esc(truckName(o.truck))}</div><h2>#${o.num}</h2><h3 class="s${o.status}">${statusName(o.status)}</h3><p>${o.status===2?t('Maten din kan hentes nå!','Your food is ready to collect!','سفارش شما آماده تحویل است!'):o.status<2?t('Forventet ventetid','Estimated wait','زمان تقریبی')+' · '+config.eta+' min':''}</p><div class="ticketlines">${lines(o,true)}</div><b>${money(o.amount,o.currency)}</b> · ${o.demo?t('Testordre','Test order','سفارش آزمایشی'):t('Betaling i vogna','Pay at truck','پرداخت حضوری')}<p>${esc(o.note)}</p><div class="flex"><a class="btn dark" href="#home">${t('Til forsiden','Back home','صفحه اصلی')}</a>${o.demo?`<a class="btn" href="#kitchen">${t('Prøv ordremodus','Try Order Mode','تست حالت سفارش')}</a>`:''}</div></div>`}
async function track(){
 if(!receipt)return go('home');
 let o=await rpc('track',{token:receipt.token});
 if(active!=='order')return;
 if(!o){put('receipt',null);receipt=null;return go('home')}
 if(o.status>2){put('receipt',null)}
 app.innerHTML=header()+orderHTML(o)
}
const field=(label,k,type='text',val='',req=true,more='')=>`<label>${label}<input type="${type}" name="${k}" value="${esc(val)}" ${req?'required':''} ${more}></label>`;
const select=(label,k,items,v)=>`<label>${label}<select name="${k}">${items.map(([id,n])=>`<option value="${esc(id)}" ${v===id?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`;
const submitButton=s=>`<div class="err" role="alert"></div><button class="btn dark full">${s}</button>`;
const notesField=(value='')=>`<label>${t('Merknad','Notes','یادداشت')}<textarea name="notes" maxlength="500" rows="3">${esc(value)}</textarea></label>`;
function booking(){
 modal(`<h3>${t('Book en vogn','Book a truck','رزرو ماشین')}</h3>
 ${!config.live?`<p class="notice">${t('Prøveskjema. Bruk eksempeldata. Ingenting sendes.','Test form. Use sample details. Nothing will be sent.','فرم آزمایشی است. اطلاعات شخصی وارد نکنید. پیامی ارسال نمی‌شود.')}</p>`:''}
 <form id="booking">${select(t('Matvogn','Truck','ماشین'),'truck',truckOptions(true),truck)}
 ${field(t('Arrangement','Event type','نوع مراسم'),'event') }
 <div class="twocol">${field(t('Dato','Date','تاریخ'),'date','date','',true,'min="'+today()+'"')+field(t('Start','Start','شروع'),'start','time')}</div>
 <div class="twocol">${field(t('Timer','Hours','ساعت'),'duration','number',3,true,'min="1" max="72"')+field(t('Gjester','Guests','مهمان'),'guests','number',40,true,'min="1" max="100000"')}</div>
 ${field(t('Sted','Location','آدرس'),'location')+field(t('Navn','Name','نام'),'name')+field(t('E-post','Email','ایمیل'),'email','email')+field(t('Telefon','Phone','تلفن'),'phone','tel','',false)+notesField()}
 ${submitButton(config.live?t('Send forespørsel','Send request','ارسال درخواست'):t('Se prøveforespørsel','Review test booking','پیش‌نمایش درخواست'))}</form>`,'sheetbody');
 let id=uid();
 formHandler('#booking',async d=>{if(config.live)await rpc('book',{...d,id});modal(`<h3>${config.live?t('Forespørsel sendt','Request sent','درخواست ارسال شد'):t('Kun forhåndsvisning','Preview only','فقط پیش‌نمایش')}</h3><p>${esc(truckName(d.truck))} · ${esc(d.event)}</p><p>${esc(d.location)} · ${dateStr(d.date)} · ${d.start}</p><p>${config.live?t('Avventer bekreftelse.','Awaiting confirmation.','منتظر تأیید.'):t('Ikke sendt.','Not submitted.','ارسال نشده است.')}</p>${button('close','OK','btn dark')}`,'sheetbody')})
}
function formHandler(selector,cb){
 const form=$(selector);form.onsubmit=async e=>{e.preventDefault();let btn=form.querySelector('button:not([type=button])');if(btn.disabled)return;btn.disabled=true;try{await cb(Object.fromEntries(new FormData(form)),form)}catch(e){form.querySelector('.err').textContent=e.friendly||errorMsg()}finally{btn.disabled=false}}
}
const go=s=>{if(location.hash==='#'+s)route();else location.hash=s};
function setLang(){document.documentElement.lang=lang;document.documentElement.dir=lang==='fa'?'rtl':'ltr'}
function replaceLang(l){put(['manage','kitchen'].includes(active)?'staffLang':'lang',l);close();route(true)}
function publicRoute(hash,stay){

 if(!get('receipt',null))receipt=null;
 if(listed(hash))truck=tab=hash;
 if(hash.startsWith('menu-')&&listed(hash.slice(5)))truck=tab=hash.slice(5);
 if(!stay&&hash==='home')expandedTruck='';
 active='shop';let initial=!$('.opening');shop();
 if(!stay){
  const id=hash.startsWith('menu')?'menu':hash;
  const target=['menu','trucks','locations'].includes(id)?id:'home';
  if(!['booking','book'].includes(hash))document.getElementById(target)?.scrollIntoView({behavior:initial||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 if(['booking','book'].includes(hash))booking()
}
async function route(stay=false){
 close();const hash=location.hash.slice(1)||'home';active=hash;chooseLanguage(hash);
 if(!['kitchen','display'].includes(hash))exitFocus();
 const privateView=['manage','kitchen','display','order'].includes(hash);
 if(privateView){shutScene();if(!stay)window.scrollTo({top:0,behavior:'instant'})}
 document.body.className=privateView?hash:'shop'+(scrollY>32?' scrolled':'');
 if(!['manage','kitchen','display','order'].includes(hash)){publicRoute(hash,stay);return}
 app.innerHTML=`<div class="loading">${logo()}<p>${t('Laster …','Loading …','در حال بارگذاری…')}</p></div>`;
 try{await catalog();if(active!==hash)return;
 if(hash==='order')await track();
 if(hash==='manage')await manage();
 if(hash==='kitchen')await kitchen();
 if(hash==='display')await display()
 }catch(e){if(active===hash)app.innerHTML=`<div class="receipt">${logo()}<p>${errorMsg()}</p>${button('retry',t('Prøv igjen','Retry','دوباره تلاش کنید'),'btn dark')}<a class="textlink" href="#home">${t('Hjem','Home','خانه')}</a></div>`}
}
async function action(cmd,b){let [k,v,x]=cmd.split(':');
 switch(k){
 case 'retry':return route();
 case 'browse':return truckPicker(v);
 case 'choose':return changeTruck(x,v,b);
 case 'moreDishes':return toggleDishes();
 case 'taco':case 'crepe':return changeTruck(k);
 case 'nav':$('#small').hidden=!$('#small').hidden;return;
 case 'dish':return dish(v);
 case 'close':return close();
 case 'q':qty=Math.max(1,Math.min(20,qty+Number(v)));$('.stepper strong').textContent=qty;$('#extra').onchange();return;
 case 'add':return addCart(v,$('#extra').checked);
 case 'replace':return addCart(v,!!Number(x),true);
 case 'cart':return cartView();
 case 'less':case 'more':cart[v].qty=Math.min(20,cart[v].qty+(k==='less'?-1:1));cart=cart.filter(i=>i.qty);saveCart();return cartView();
 case 'continue':close();return go('menu-'+cart[0].truck);
 case 'place':return place(b);
 case 'booking':return booking();
 default:return await managementAction(k,v,x,b)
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
sheet.addEventListener('click',e=>{if(e.target===sheet){let r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
window.addEventListener('hashchange',()=>route());