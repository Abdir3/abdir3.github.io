'use strict'
const copyFor=k=>config.copy?.[k]?.[lang]||''
const orderLabel=()=>copyFor('order')||orderLabelDefault()
const orderLabelDefault=()=>t('Bestill mat','Order food','سفارش غذا')
const basketLabel=()=>t('Handlekurv','Basket','سبد خرید')
const ourTrucks=()=>t('Våre vogner','Our trucks','ماشین‌های ما')
const menuWord=()=>t('Meny','Menu','منو')
const navLinks=()=>`<a href="#market">${menuWord()}</a><a href="#trucks">${ourTrucks()}</a><a href="#locations">${findUs()}</a><a href="#book">${bookLabel()} ${ic('upRight',16)}</a>`
const units=()=>cart.reduce((s,i)=>s+i.qty,0)
function nav(){
 return `<div class="topline">${cocoMark()}<nav>${navLinks()}</nav>
   <div class="toptools">${langSelect()}
   ${button('cart',ic('bag',21)+`<span>${units()}</span>`,'bagbtn','aria-label="'+basketLabel()+' · '+units()+'"')}
   ${iconBtn('nav','bars',menuWord(),'mobilemenu')}</div></div>`
}
function navigation(){
 modal(`<div class="linklist">${cocoMark()}${navLinks()}<a href="personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a><a href="#manage">${management()}</a></div>`,'sheetbody')
}
const footerLinks=()=>`<div class="footline"><a href="#home">COCO</a><a href="#book">${bookLabel()}</a><a href="personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a><a href="#manage">${management()}</a></div>`
function resumeLink(){
 return pending?`<a href="#checkout" class="progresslink">${ic('clock')}${pending.demo?orderCopy():t('Fortsett betaling','Continue payment','ادامه پرداخت')}</a>`:
 receipt?.token?`<a href="#order" class="progresslink">${ic('bag')} ${receipt.num?pickupCode(receipt):''} ${t('Følg ordren','Track order','پیگیری سفارش')}</a>`:''
}
function home(){
 app.innerHTML=`<section class="cinema">
   <div class="signature">
    <h1 aria-label="Coco Street Food" dir="ltr"><span class="mark">${cocoScript()}</span><span class="strap">Street food</span></h1>
    <a class="maincta" href="#market"><span>${esc(orderLabel())}</span>${ic('arrow',25)}</a>
    ${resumeLink()}
   </div>
   <div class="filmstage" tabindex="0" role="button" aria-keyshortcuts="Space">
    <img alt="" fetchpriority="high">
    <video playsinline webkit-playsinline loop preload="none" disablepictureinpicture aria-hidden="true"></video>
    <span aria-hidden="true" hidden>${ic('start',20)}</span>
   </div>
   <button type="button" id="sound" aria-label="${t('Lyd','Sound','صدا')}" aria-pressed="false" aria-keyshortcuts="M">
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
     <path d="M11.4 4 5.8 8.7H2.5v6.6h3.3l5.6 4.7Z" />
     <path class="mute" d="m16.2 9.3 5.4 5.4m0-5.4-5.4 5.4"/>
     <path class="wave" d="M15.6 8.6a5 5 0 0 1 0 6.8m3.1-10a9.4 9.4 0 0 1 0 13.2"/>
    </svg>
   </button>
 </section>`
 const stage=$('.filmstage'),movie=stage.querySelector('video'),cover=stage.querySelector('img'),hint=stage.querySelector('span')
 const tall=matchMedia('(orientation: portrait)'),speaker=$('#sound')
 const events=new AbortController(),watch=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal})
 let source='',position=0,paused=!!(reducedMotion.matches||saveData),fade,loopGuard=0
 // Keep the visitor's choice separate from a temporary browser autoplay block.
 let wantsSound=get('filmSound',true)===true,audible=wantsSound&&!paused,attempt=0
 const offerSound=()=>wantsSound&&!audible&&!paused&&!movie.error
 function state(){
   stage.setAttribute('aria-label',movie.error?t('Prøv på nytt','Retry video','تلاش دوباره'):offerSound()?t('Spill med lyd','Play with sound','پخش با صدا'):paused?t('Spill av filmen','Play video','پخش ویدیو'):t('Sett filmen på pause','Pause video','مکث ویدیو'))
   hint.hidden=!paused
   const on=audible&&!movie.error
   speaker.setAttribute('aria-pressed',String(on))
   speaker.title=(on?t('Slå av lyd','Mute','قطع صدا'):t('Slå på lyd','Enable sound','پخش صدا'))+' (M)'
 }
 function play(){
   const current=++attempt
   if(events.signal.aborted||paused||document.hidden||sheet.open||!source){movie.pause();return}
   if(!movie.getAttribute('src')){
     movie.muted=!audible
     movie.src=source
   }
   movie.play().catch(e=>{
     if(current!==attempt||e.name==='AbortError'||events.signal.aborted||document.hidden||sheet.open)return
     if(e.name==='NotAllowedError'&&audible){
       cancelAnimationFrame(fade);audible=false;movie.muted=true
       try{movie.volume=1}catch{}
       state();play();return
     }
     paused=true;state()
   })
 }
 function select(){
   const url=tall.matches?'assets/rhythm-tall.mp4':'assets/rhythm-wide.mp4'
   if(url===source&&!movie.error)return
   cover.src=url.replace(/\.mp4$/,'.webp')
   if(movie.readyState)position=movie.currentTime
   stage.classList.remove('rolling')
   movie.pause();movie.removeAttribute('src');movie.load()
   source=url
   play()
 }
 function toggle(){
   if(paused||movie.error){
     paused=false;audible=wantsSound;movie.muted=!audible
     if(movie.error)select()
     else play()
   }else{paused=true;play()}
   state()
 }
 // The audio is inside the same MP4. A mute change never reloads or seeks it.
 function toggleSound(){
   wantsSound=!audible||!!movie.error
   put('filmSound',wantsSound)
   audible=wantsSound
   cancelAnimationFrame(fade)
   const from=movie.muted?0:movie.volume,to=audible?1:0,start=performance.now()
   try{movie.volume=from}catch{}
   if(audible){
     movie.muted=false
     if(paused||movie.error)toggle()
     else if(movie.paused)play()
   }
   function ramp(){
     const p=Math.min(1,(performance.now()-start)/82)
     try{movie.volume=from+(to-from)*p*p*(3-2*p)}catch{}
     if(p<1){fade=requestAnimationFrame(ramp);return}
     movie.muted=!audible
     if(!audible){try{movie.volume=1}catch{}}
   }
   ramp();state()
 }
 function ensureLoop(){
   if(!movie.paused||movie.readyState<1||movie.currentTime>.1||paused||document.hidden||sheet.open||movie.error)return
   const now=performance.now()
   if(loopGuard&&now-loopGuard<700)return
   loopGuard=now;play()
 }
 // Only a tap on the film can unlock its soundtrack. Ordering stays silent.
 watch(stage,'click',()=>offerSound()?toggleSound():toggle())
 watch(speaker,'click',toggleSound)
 watch(document,'keydown',e=>{
   if(sheet.open||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,select,textarea,[contenteditable]'))return
   if(e.key.toLowerCase()==='m')toggleSound()
   else if(e.key==='Enter'&&e.target===stage&&offerSound())toggleSound()
   else if((e.key===' '&&!e.target.closest?.('a,button'))||(e.key==='Enter'&&e.target===stage))toggle()
   else return
   e.preventDefault()
 })
 watch(movie,'loadedmetadata',()=>{
   if(position>0&&position<movie.duration)movie.currentTime=position
   position=0
 })
 watch(movie,'playing',()=>{stage.classList.add('rolling');state()})
 watch(movie,'pause',ensureLoop)
 watch(movie,'seeked',ensureLoop)
 watch(movie,'error',()=>{
   if(!movie.error)return
   stage.classList.remove('rolling');paused=true;state()
 })
 watch(document,'visibilitychange',play)
 watch(window,'pagehide',()=>movie.pause())
 watch(window,'pageshow',e=>{if(e.persisted)play()})
 watch(tall,'change',select)
 watch(reducedMotion,'change',()=>{paused=!!(reducedMotion.matches||saveData);state();play()})
 const overlay=new MutationObserver(play)
 overlay.observe(sheet,{attributes:true,attributeFilter:['open']})
 state();select()
 shutScene=()=>{
   cancelAnimationFrame(fade)
   events.abort();overlay.disconnect()
   movie.pause();movie.removeAttribute('src');movie.load()
 }
}

const readyToSell=id=>!service.cached&&online&&navigator.onLine&&service.selling?.includes(id)&&!config.pause.includes(id)&&dishesFor(id).some(p=>p.verified&&!p.sold)
const previewMenu=id=>(!service.open||service.open.includes(id))&&(service.demo||loopback&&!service.online)&&!config.pause.includes(id)&&dishesFor(id).some(p=>!p.sold)
const canBrowse=id=>readyToSell(id)||previewMenu(id)||!!(service.cached&&service.selling?.includes(id)&&!config.pause.includes(id)&&dishesFor(id).some(p=>!p.sold))
function condition(id){
 const v=truckBy(id),items=dishesFor(id)
 if(config.pause.includes(id))return t('På pause','Paused','توقف موقت')
 if(service.open&&!service.open.includes(id))return t('Stengt nå','Closed now','اکنون بسته است')
 if(!items.length)return t('Stengt · meny kommer','Closed · menu coming soon','بسته · منو به‌زودی')
 if(items.every(p=>p.sold))return sold()
 if(service.cached&&canBrowse(id))return t('Lagret meny','Saved menu','منوی ذخیره‌شده')
 if(service.demoOrders&&previewMenu(id))return demoLabel()
 if(!readyToSell(id))return previewMenu(id)?t('Demomeny · bestilling stengt','Demo menu · ordering closed','منوی نمایشی · سفارش بسته است'):t('Stengt','Closed','بسته')
 return t('Åpent','Open','باز')+' · '+(v.eta||config.eta)+' '+t('min','min','دقیقه')
}
function market(){
 const order=fleet(true).sort((a,b)=>Number(readyToSell(b.id))-Number(readyToSell(a.id)))
 return `<div class="orderwrap chooser"><h1>${chooseTruckLabel()}</h1>
 ${copyFor('intro')?'<p class="menu-intro">'+esc(copyFor('intro'))+'</p>':''}
 <div class="trucksgrid">${order.map(v=>`<a class="markettruck ${v.id}" href="#menu-${v.id}" style="--paint:${currentPaint(v.id)}">
 <div class="scenephoto">${miniature(v.id)}</div>
 <div class="choicecopy"><div><h2>${esc(v.name)}</h2><small class="${readyToSell(v.id)?'available':''}">${condition(v.id)}</small>
 ${v.location?`<small>${ic('pin',15)} ${esc(v.location)}</small>`:''}</div>${ic('next',24)}</div></a>`).join('')}</div></div>`
}
function categoriesFor(list){
 const categories=[...new Set(list.map(d=>d.category).filter(Boolean))]
 if(!categories.length)return ''
 return `<div class="categories">${['',...categories].map((c,i)=>button('category:'+i,esc(c||t('Alle','All','همه')),'category','data-name="'+esc(c)+'" aria-pressed="'+(i===0)+'"')).join('')}</div>`
}
function itemsView(id){
 const list=dishesFor(id),v=truckBy(id)
 if(!listed(id))return `<div class="orderwrap"><h2>${t('Vognen er ikke tilgjengelig','Truck unavailable','این ماشین در دسترس نیست')}</h2><a class="maincta" href="#market">${chooseTruckLabel()}</a></div>`
 truck=id
 if(!canBrowse(id))return `<div class="orderwrap closed-truck"><p>${esc(v.name)}</p><h1>${condition(id)}</h1>
   ${v.location?`<p>${ic('pin',16)} ${esc(v.location)}</p>`:''}<a class="maincta" href="#market">${allTrucksLabel()} ${ic('arrow')}</a></div>`
 return `<div class="orderwrap">
  <a class="backlink" href="#market">${ic('prev',16)} ${allTrucksLabel()}</a>
  <div class="truckcover" style="--paint:${currentPaint(id)}">
   <div><h1>${esc(v.name)}</h1><div class="subrow"><span>${ic('clock',18)} ${condition(id)}</span>
   ${v.location?'<span>'+ic('pin',18)+esc(v.location)+'</span>':''}</div></div>
   ${miniature(id)}
  </div>
  <div class="listhead"><h2>${menuWord()}</h2><b>${list.length} ${t('retter','dishes','غذا')}</b></div>
  ${categoriesFor(list)}
  <div class="foodgrid">${list.map(d=>`<button class="buyline" type="button" data-category="${esc(d.category||'')}" data-do="dish:${d.id}" ${d.sold?'disabled':''}>
    ${photo(d)}<span class="itemdetails"><b>${esc(nameOf(d))}</b><span>${esc(descOf(d))}</span><strong>${d.sold?sold():money(d.price)}</strong></span>
    <span class="plus">${ic(d.sold?'close':'plus',20)}</span></button>`).join('')||`<p>${upcoming()}</p>`}</div></div>`
}
function shop(){
 const hash=document.body.dataset.view
 if(hash==='home')return home()
 if(hash.startsWith('dish-')){dishPage(hash.slice(5));cachedNotice();return}
 // Preserve this history entry for Back → Forward → Back. A menu refresh
 // from polling must not reposition the customer or reopen a closed basket.
 const from=!$('#quickbag')&&history.state?.fromDish
 const category=$('.category[aria-pressed=true]')?.dataset.name??from?.category
 if(!listed(truck))truck=fleet(true)[0]?.id
 const content=hash==='market'?market():hash.startsWith('menu-')?itemsView(hash.slice(5)):
 hash==='trucks'?`<div class="fleetview">${truck?showroom():''}${market()}</div>`:hash==='locations'?stops():market()
 app.innerHTML=nav()+content+footerLinks()+`<div id="quickbag"></div>`+resumeLink()
 cachedNotice()
 if(category){
   const chip=$$('.category').find(b=>b.dataset.name===category)
   if(chip){storeActions.category(null,null,chip);chip.parentElement.scrollLeft=chip.offsetLeft-chip.parentElement.offsetLeft}
 }
 if(!sheet.open&&!pending&&hash.startsWith('menu-')&&cart.length&&cart[0].truck!==hash.slice(5)&&listed(hash.slice(5))&&canBrowse(hash.slice(5))){
   const id=hash.slice(5)
   modal(`<h3>${t('Bytte vogn?','Switch trucks?','تغییر ماشین؟')}</h3>
    <p>${t('Kurven fra','Your basket from','سبد خرید')} <bdi>${esc(truckName(cart[0].truck))}</bdi> ${t('tømmes hvis du bytter.','will be cleared if you switch.','با تغییر ماشین خالی می‌شود.')}</p>
    ${button('switchtruck:'+id,t('Tøm og bytt til','Clear and switch to','تغییر به')+' '+esc(truckName(id)),'btn dark full')}
    ${button('keeptruck',t('Behold kurven','Keep my basket','حفظ سبد خرید'),'addmore')}`,'sheetbody')
 }
 if($('#orbit'))$('#orbit').hidden=true
 updateBasket(false)
 if(from){
  scrollTo({top:from.y||0,behavior:'instant'})
  if(from.basket)cartView()
  else $$('.buyline').find(b=>b.dataset.do==='dish:'+from.id)?.focus({preventScroll:true})
 }
}
const calcUnit=(p,i)=>p.price+(i.extras||[]).reduce((sum,j)=>sum+(p.extras?.[j]?.price||0),0)
const total=()=>cart.reduce((n,i)=>n+i.unit*i.qty,0)
const lineKey=p=>JSON.stringify([p.price,p.title,p.truck,p.omit||[],p.extras||[],p.allergens,p.description,p.vat])
const blocked=i=>{const p=itemBy(i.id);return !p||p.sold||p.hidden||!listed(i.truck)||p.truck!==i.truck||lineKey(p)!==i.version}
function updateBasket(save=true){
 if(save){
  if(cart.length&&!cart[0].attempt)cart[0].attempt=uid()
  put('cart',cart)
 }
 const b=$('.bagbtn')
 if(b){b.querySelector('span').textContent=units();b.setAttribute('aria-label',basketLabel()+' · '+units())}
 const q=$('#quickbag')
 if(!q)return
 if(!cart.length){q.replaceChildren();return}
 const id=cart[0].truck
 const origin=document.body.dataset.view==='menu-'+id?'':`<bdi>${esc(truckName(id))}</bdi>`
 q.innerHTML=button('cart',`<b>${units()}</b><span>${t('Se kurv','View basket','سبد خرید')}${origin}</span><strong>${money(total())}</strong>`,'bagbar')
}
const exclude=()=>t('Uten','No','بدون')
const optionName=s=>({Løk:t('løk','onion','پیاز'),Koriander:t('koriander','coriander','گشنیز'),Krem:t('Krem','Cream','خامه'),Guacamole:t('Guacamole','Guacamole','گواکاموله'),Melk:t('Melk','Milk','شیر')})[s]||s
const addText=()=>t('Se bestilling','Review order','بررسی سفارش')
const comments=()=>t('Beskjed til kjøkkenet','Note for the kitchen','پیام برای آشپزخانه')
const alerg=()=>t('Allergener','Allergens','مواد حساسیت‌زا')
function choices(p,i,full=false){
 const group=(heading,rows)=>!rows?.length?'':full
  ?`<fieldset><legend>${heading}</legend>${rows.join('')}</fieldset>`
  :`<h4>${heading}</h4>${rows.join('')}`
 const omitted=p.omit?.map((n,j)=>`<label class="option"><input type="checkbox" name="omit" value="${j}" ${i?.omit?.includes(j)?'checked':''}>${exclude()} ${esc(optionName(n))}</label>`)
 const extras=p.extras?.map((x,j)=>`<label class="option"><input type="checkbox" name="extras" value="${j}" ${i?.extras?.includes(j)?'checked':''}>
  <span>${esc(optionName(x.name))}<small>${alerg()} · ${esc(optionName(x.allergens)||t('Spør oss','Ask us','از ما بپرسید'))}</small></span>
  <b>+ ${money(x.price)}</b></label>`)
 return `<div class="options">
  ${group(t('Tilpass','Customize','سفارشی‌سازی'),omitted)}
  ${group(t('Ekstra','Extras','افزودنی‌ها'),extras)}
  <label class="dishnote">${comments()}${service.demoOrders?`<small>${t('Ikke skriv personopplysninger.','Leave out personal information.','اطلاعات شخصی ننویسید.')}</small>`:''}<textarea rows="2" maxlength="220" name="note" placeholder="${t('Valgfritt','Optional','اختیاری')}">${esc(i?.note)}</textarea></label>
 </div>`
}
function readChoices(form,p,n){
 const data=new FormData(form),i={id:p.id,truck:p.truck,qty:n,title:nameOf(p),version:lineKey(p),note:data.get('note')?.trim(),omit:data.getAll('omit').map(Number),extras:data.getAll('extras').map(Number)}
 return {...i,unit:calcUnit(p,i)}
}
let replacing
function customize(id,index=-1){
 const p=itemBy(id)
 if(!p||p.sold||p.hidden||!listed(p.truck))return say(sold())
 // Keep the menu position on its own history entry, with no personal data in links.
 const fromReview=active==='checkout'
 const fromDish={y:scrollY,id,basket:index>=0,category:$('.category[aria-pressed=true]')?.dataset.name}
 history.replaceState({...history.state,fromDish},'')
 history.pushState({dish:id,index,fromReview,attempt:cart[0]?.attempt},'','#dish-'+id)
 route()
}
function reviewOrder(){
 close()
 if(history.state?.fromReview)return history.back()
 // Replace the editor so Back can never re-submit the last dish.
 history.replaceState({reviewTruck:cart[0].truck},'','#checkout')
 route()
}
function leaveDish(id,basket=false){
 if(!basket&&history.state?.dish===id)return history.back()
 const target=itemBy(id)?.truck||truck
 history.replaceState({fromDish:{id,basket}},'',listed(target)?'#menu-'+target:'#market')
 route()
}
function refreshDish(){
 // A catalog refresh may change a price mid-edit. Keep the draft visible and
 // check the current item against the options the customer actually saw.
 $('#buildmeal')?.onchange()
}
function dishPage(id){
 const p=itemBy(id)
 if(!p||p.sold||p.hidden||!listed(p.truck)||!canBrowse(p.truck)){
  const target=p&&listed(p.truck)?'menu-'+p.truck:'market'
  app.innerHTML=`<section class="orderwrap"><h1>${p?.sold?sold():t('Ikke tilgjengelig','Unavailable','در دسترس نیست')}</h1>
   <a class="maincta" href="#${target}">${menuLabel()} ${ic('arrow')}</a></section>`
  return
 }
 truck=p.truck
 const state=history.state
 const index=state?.dish===id&&state.attempt===cart[0]?.attempt&&cart[state.index]?.id===id?state.index:-1
 const i=cart[index],original=i&&!blocked(i)?i:null
 qty=original?.qty||1
 const backName=i?basketLabel():truckName(p.truck)
 const backLabel=t('Tilbake til','Back to','بازگشت به')+' '+backName
 app.innerHTML=`<form id="buildmeal" aria-labelledby="dishname">
  <div class="dishhero">
   ${button('dishback',ic('prev',21)+'<bdi>'+esc(backName)+'</bdi>','dishback','aria-label="'+esc(backLabel)+'"')}
   ${photo(p)}
  </div>
  <div class="dishdetails">
   <div class="dishcopy">
    <div class="dishtitle"><h1 id="dishname" tabindex="-1">${esc(nameOf(p))}</h1><strong>${money(p.price)}</strong></div>
    <p>${esc(descOf(p))}</p>
    <div class="dishallergy"><b>${alerg()}</b> · ${esc(allergens(p))}</div>
    ${choices(p,original,true)}
   </div>
   <div class="dishbar">
    <div class="dishalert" role="status"></div>
    <div class="dishbuttons">
     ${stepper('quantity:-1',qty,'quantity:1')}
     <button type="submit" class="paybtn">${i?txtSave():addText()} <span aria-live="polite"></span></button>
    </div>
   </div>
  </div>
 </form>`
 const f=$('#buildmeal'),save=f.querySelector('.paybtn'),version=lineKey(p)
 const [minus,plus]=f.querySelectorAll('.stepper button')
 let saving=false
 $('#dishname').focus({preventScroll:true})
 f.onchange=()=>{
  const current=itemBy(id)
  const moved=!!i&&cart[index]!==i
  const stale=moved||!current||current.sold||current.hidden||!listed(p.truck)||!canBrowse(p.truck)||lineKey(current)!==version
  save.disabled=saving||stale
  minus.disabled=qty===1;plus.disabled=qty>=(service.demoOrders?99:999)
  save.querySelector('span').textContent=money(readChoices(f,p,qty).unit*qty)
  f.querySelector('.dishalert').innerHTML=stale?`${moved?t('Kurven er endret','Basket changed','سبد تغییر کرد'):current?.sold?sold():t('Menyen er endret','The menu changed','منو تغییر کرد')} <a href="#menu-${p.truck}">${menuLabel()}</a>`:''
 }
 f.onchange()
 f.onsubmit=e=>{
  e.preventDefault()
  f.onchange()
  if(save.disabled||!canEditBasket())return
  const item=readChoices(f,p,qty)
  if(cart.length&&item.truck!==cart[0].truck){
    replacing=item
    return modal(`<h3>${t('Bytte vogn?','Change trucks?','تغییر ماشین؟')}</h3><p>${t('Du kan bestille fra én vogn om gangen.','Order from one truck at a time.','در هر سفارش فقط از یک ماشین خرید کنید.')}</p>${button('switchbag',t('Tøm kurven og legg til','Replace basket','جایگزین کردن سبد'),'btn dark full')}${button('cart',basketLabel(),'btn full')}`,'sheetbody')
  }
  saving=true
  save.disabled=true
  if(i)cart[index]=item;else cart.push(item)
  cart[0].attempt=uid()
  updateBasket()
  reviewOrder()
 }
}
function rowDescription(i){
 const p=itemBy(i.id)
 if(blocked(i))return t('Retten er endret eller utsolgt. Velg på nytt.','Changed or sold out. Choose again.','غذا تغییر کرده یا تمام شده است. دوباره انتخاب کنید.')
 return [...i.omit.map(j=>exclude()+' '+optionName(p.omit[j])),...i.extras.map(j=>'+ '+optionName(p.extras[j].name)),i.note].filter(Boolean).map(esc).join(' · ')
}
function cartRows(editable,review=false){
 return cart.map((i,k)=>`<div class="cartline"><div class="row">${review&&itemBy(i.id)?photo(itemBy(i.id)):''}<b>${editable?'':i.qty+' × '}${esc(!blocked(i)?nameOf(itemBy(i.id)):i.title)}</b><strong>${money(i.unit*i.qty)}</strong></div>
 <small class="${blocked(i)?'warn':''}">${rowDescription(i)}</small>
 ${editable?`<div class="row">${button('editline:'+k,ic('edit',16)+t('Endre','Edit','ویرایش'),'modify')}${iconBtn('removeitem:'+k,'trash',t('Fjern','Remove','حذف')+' '+i.title)}${stepper('less:'+k,i.qty,'more:'+k)}</div>`:''}</div>`).join('')
}
const canCheckout=id=>readyToSell(id)&&cart.every(i=>i.truck===id&&!blocked(i)&&itemBy(i.id)?.verified)
const demoLabel=()=>t('Demomeny','Demo menu','منوی نمایشی')
function cartView(){
 if(!canEditBasket())return
 const id=cart[0]?.truck
 const locked=cart.some(blocked),waiting=service.cached||!navigator.onLine
 const pay=id&&canCheckout(id),demo=id&&!pay&&previewMenu(id)
 const next=service.demoOrders?addText():pay?t('Til betaling','Checkout','پرداخت'):t('Se oppsummering','View summary','مشاهده خلاصه')
 modal(`<h3>${basketLabel()}</h3>${!id?`<p>${t('Kurven er tom','Your basket is empty','سبد خرید شما خالی است')}</p><a class="maincta" href="#market">${menuLabel()} ${ic('arrow')}</a>`:
 `<h4>${esc(truckName(id))}${demo?' · '+demoLabel():''}</h4>${cartRows(true)}
 <a class="addmore" href="#menu-${id}">${ic('plus',18)} ${t('Legg til mer','Add more','افزودن غذای بیشتر')}</a>
 <div class="row sumline"><b>${t('Totalt','Total','جمع')}</b><b>${money(total())}</b></div>
 ${waiting?'<p class="offline-menu" role="status">'+t('Kurven er lagret. Vi sjekker menyen når du får nett.','Basket saved. We’ll check the menu when you reconnect.','سبد ذخیره شد. پس از اتصال، منو را بررسی می‌کنیم.')+'</p>':''}
 ${button('pay',next+ic('arrow'),'paybtn wide',locked||waiting?'disabled':'')}`}`,'sheetbody basketpanel')
}

let stripeClient,stripeUI,stripeField,submitting=false
// A menu redraw must never write an old basket over an order completed in a
// different tab. The attempt is shared until a deliberate basket edit.
function syncGuest(){
 const saved=get('cart',cart),next=get('pending',null),latest=get('receipt',null)
 const changed=Array.isArray(saved)&&JSON.stringify(saved)!==JSON.stringify(cart)
 const previous=pending?.token,different=next?.token!==previous
 if(changed)cart=saved
 pending=next
 if(active!=='order')receipt=latest
 if(active==='checkout'&&(changed||different)){
   if(previous&&!next&&latest?.token===previous)return go('order')
   return route(true)
 }
 if(active!=='shop')return
 if(changed||different){
   updateBasket(false)
   const form=$('#buildmeal')
   if(form)form.onchange?.()
   if($('.basketpanel')&&sheet.open){
     if(next)close()
     else cartView()
   }
 }
 const container=$('.signature')||($('#quickbag')?app:null)
 if(container){
   $('.progresslink')?.remove()
   container.insertAdjacentHTML('beforeend',resumeLink())
 }
}
let guestEvent
function queueGuestSync(){
 clearTimeout(guestEvent)
 guestEvent=setTimeout(()=>{if(!submitting)syncGuest();else queueGuestSync()},70)
}
window.addEventListener('storage',e=>{
 if(['cart','pending','receipt'].some(k=>storageKey(k)===e.key))queueGuestSync()
})
window.addEventListener('pageshow',e=>{if(e.persisted)queueGuestSync()})
function canEditBasket(){
 if(get('pending',null)){
   pending=get('pending',null)
   close();go('checkout')
   return false
 }
 if(JSON.stringify(get('cart',cart))!==JSON.stringify(cart)){
   syncGuest()
   say(t('Kurven ble endret i en annen fane. Sjekk den igjen.','The basket changed in another tab. Check it again.','سبد در برگهٔ دیگری عوض شد. دوباره بررسی کنید.'))
   return false
 }
 return true
}
const checkoutTitle=()=>t('Betaling','Payment','پرداخت')
const checkText=()=>t('Vi sjekker betalingen. Ikke betal på nytt.','Checking payment. Please do not pay again.','پرداخت در حال بررسی است. دوباره پرداخت نکنید.')
const unavailableText=()=>t('Nettbestilling er stengt. Bestill ved vognen.','Online ordering is closed. Order at the truck.','سفارش آنلاین بسته است. حضوری سفارش دهید.')
const orderCopy=()=>t('Bestillingen din','Your order','سفارش شما')
const phoneChoice=()=>service.sms&&site.smsSupport?`<label class="option"><input type="checkbox" name="sms">${t('Send SMS når maten er klar','Text me when ready','هنگام آماده شدن پیامک بفرست')}</label>
 <div id="phonechoice" hidden>${field(t('Norsk mobilnummer','Norwegian mobile number','شماره موبایل نروژ'),'phone','tel','',false,'autocomplete="tel" inputmode="tel" placeholder="+47"')}<small>${t('Én SMS fra Coco Food. Avmelding','One text from Coco Food. Opt out','یک پیامک از Coco Food. لغو')} · ${esc(site.smsSupport)}</small></div>`:''
function phoneData(f){
 if(f.id!=='guest'&&!f.elements.sms?.checked)return {}
 let phone=f.elements.phone.value.replace(/[-\s().]/g,'').replace(/^00/,'+')
 if(/^\d{8}$/.test(phone))phone='+47'+phone
 if(!/^\+[1-9]\d{6,14}$/.test(phone)||phone.startsWith('+47')&&!/^\+47[49]\d{7}$/.test(phone))throw problem(t('Sjekk mobilnummeret og landskoden.','Check your mobile number and country code.','شماره همراه و کد کشور را بررسی کنید.'))
 return {phone,consent:!!f.elements.sms?.checked}
}
function phoneToggle(f){
 if(f.elements.sms)f.elements.sms.onchange=()=>{$('#phonechoice').hidden=!f.elements.sms.checked;f.elements.phone.required=f.elements.sms.checked}
}
function paymentError(e){
 if(e.friendly)return e.friendly
 if(site.sandbox&&e.message==='selection')return testOrderCopy()
 if(site.sandbox&&e.message==='used')return t('Testordren er allerede registrert.','The single test order is already on record.','سفارش آزمایشی قبلاً ثبت شده است.')
 if(e.message==='phone')return t('Sjekk mobilnummeret og landskoden.','Check the mobile number and country code.','شماره همراه و کد کشور را بررسی کنید.')
 if(e.message==='name')return t('Skriv inn navnet ditt.','Enter your name.','نام خود را وارد کنید.')
 if(['changed','unavailable','closed','phone'].includes(e.message))return t('Sjekk menyen og tilgjengeligheten på nytt.','Review the latest menu and availability.','منو و موجودی را دوباره بررسی کنید.')
 return errorMsg()
}
const setPending=p=>{
 const saved=get('pending',null)
 if(saved&&saved.token!==(p||pending)?.token){queueGuestSync();return false}
 pending=p
 return put('pending',p)
}
function stripeSDK(){
 if(window.Stripe)return Promise.resolve()
 return new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='https://js.stripe.com/v3/';script.onload=resolve;script.onerror=reject;document.head.append(script)
 })
}
const demoName=()=>t('Demoordre','Demo order','سفارش نمایشی')
const demoNotice=()=>t('Ingen betaling. Bestillingen vises på demokjøkkenet. Det lages ikke mat.','No payment. Your order goes to the demo kitchen. No food will be made.','پرداختی انجام نمی‌شود. سفارش به آشپزخانهٔ نمایشی می‌رود و غذایی تهیه نمی‌شود.')
const reviewTotal=()=>t('Totalt','Total','جمع')
const confirmLabel=()=>t('Bekreft demoordre','Confirm demo order','تأیید سفارش نمایشی')
const canDemo=id=>service.demoOrders===true&&service.demo&&!service.online&&online&&navigator.onLine&&!service.cached&&previewMenu(id)&&cart.length&&cart.every(i=>i.truck===id&&!blocked(i))
async function checkoutView(){
 const guest=$('#guest')?.elements
 // Keep typed contact details in memory only while this review is repriced.
 const contact=guest?{name:guest.name.value,phone:guest.phone.value}:null
 pending=get('pending',null)
 if(!pending&&!cart.length)return go(receipt?.token?'order':history.state?.reviewTruck?'menu-'+history.state.reviewTruck:'market')
 const id=pending?.truck||cart[0].truck,v=truckBy(id)
 const eligible=canCheckout(id),demo=pending?pending.demo:!eligible&&previewMenu(id)
 const label=v?.name||pending?.label||id
 const offline=!online||service.cached||!navigator.onLine
 const link=!pending?`#menu-${encodeURIComponent(id)}`:'#home'
 const top=`<header class="reviewhead">
   <a class="reviewback" href="${link}">${ic('prev',20)} <span>${pending?t('Hjem','Home','خانه'):menuWord()}</span></a>
   ${cocoMark()}${langSelect()}</header>`
 app.innerHTML=top+`<section class="checkoutbox reviewpage">
 <h1 tabindex="-1">${pending&&!pending.demo?checkoutTitle():orderCopy()}</h1>
 <div class="cartsummary"><div class="reviewtruck">${ic('pin',22)}<div><bdi>${esc(label)}</bdi>
 ${demo?'':`<small>${esc(pending?.location||v?.location||t('Henting ved vognen','Pickup at the truck','تحویل از ماشین'))}</small>`}</div>
 ${demo?`<span class="demo-stamp">${demoName()}</span>`:''}</div>
 ${pending?'':cartRows(true,true)+`<a class="addmore" href="${link}">${ic('plus',17)}${t('Legg til mer','Add more','افزودن غذای بیشتر')}</a>`}
 <div class="row sumline"><b>${reviewTotal()}</b><b>${money(pending?pending.cents/100:total())}</b></div></div>
 <div id="paymentbody"></div></section>`
 const box=$('#paymentbody')
 if(pending)return pending.demo?checkDemoOrder():settle()
 if(!eligible){
  const changed=cart.some(blocked)
  if(canDemo(id)){
   box.innerHTML=`<div class="demoinfo">${ic('info',19)}<p>${demoNotice()}</p></div>
     <div class="reviewfooter">${button('confirmDemo',`<span>${confirmLabel()}</span><strong>${money(total())}</strong> ${ic('arrow',20)}`,'paybtn wide')}</div>`
   return
  }
  const notice=offline?t('Frakoblet · kurven er lagret','Offline · your basket is saved','آفلاین · سبد خرید ذخیره شد'):
   changed?t('Sjekk de merkede rettene før du fortsetter.','Review the marked items before continuing.','پیش از ادامه، موارد مشخص‌شده را بررسی کنید.'):
   demo?t('Dette er en demomeny. Ingen bestilling er sendt, og du betaler ingenting.','This is a demo menu. No order was placed and you haven’t been charged.','این منو نمایشی است. سفارشی ثبت نشده و مبلغی از شما کسر نشده است.'):unavailableText()
  box.innerHTML=`<p role="status" class="closednote${offline?' offline-menu':''}">${notice}</p>${offline?button('retry',t('Prøv igjen','Retry','تلاش دوباره'),'btn dark'):''}`
  return
 }
 const selection={rev,items:cart,truck:id,cents:Math.round(total()*100)}
 const bag=JSON.stringify(cart)
 box.innerHTML=`<p role="status">${t('Sjekker pris og meny …','Checking price and availability…','در حال بررسی قیمت و منو…')}</p>`
 let quote
 try{quote=await rpc('quote',selection)}
 catch(e){
   if(box.isConnected)box.innerHTML=`<p role="alert" class="closednote">${esc(paymentError(e))}</p>${button('retry',t('Prøv igjen','Retry','تلاش دوباره'),'btn dark')} <a class="textlink" href="#menu-${id}">${menuWord()}</a>`
   return
 }
 if(!box.isConnected)return
 if(quote.cents!==selection.cents||bag!==JSON.stringify(cart))return route()
 $('.cartsummary .sumline b:last-child').textContent=money(quote.cents/100)
 $('.cartsummary').insertAdjacentHTML('beforeend',`<small class="taxline">${t('Herav mva.','Includes VAT','شامل مالیات')} ${money(quote.vatCents/100)}</small>`)
 box.innerHTML=`<form id="guest">${site.sandbox?'<p class="test-instruction">'+testOrderCopy()+'</p>':''}${field(t('Fornavn','First name','نام'),'name','text','',true,'maxlength="40" autocomplete="given-name"')}
 ${field(t('Mobilnummer','Mobile number','شماره همراه'),'phone','tel','+47 ',true,'autocomplete="tel" dir="ltr" inputmode="tel" maxlength="32" placeholder="+47 123 45 678"')}
 ${service.sms?`<label class="option"><input type="checkbox" name="sms" required>${t('Send meg to SMS fra Coco Food om bestillingen, ved betaling og når maten er klar.','Send me two Coco Food order texts, after payment and when ready.','دو پیامک از کوکو فود پس از پرداخت و هنگام آماده شدن غذا برایم بفرستید.')}</label>`:''}
 ${privacyNotice()}
 <div role="alert" class="err"></div>
 <button class="paybtn wide">${t('Fortsett til betaling','Continue to payment','ادامه برای پرداخت')} ${ic('arrow')}</button>
 </form>`
 const f=$('#guest')
 if(contact){
   f.elements.name.value=contact.name
   f.elements.phone.value=contact.phone
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  if(submitting||pending)return
  if(get('pending',null)||JSON.stringify(get('cart',[]))!==bag||bag!==JSON.stringify(cart)){
    cart=get('cart',[]);return route()
  }
  const btn=f.querySelector('.paybtn')
  try{
    const name=f.elements.name.value.trim()
    if(!/\p{L}/u.test(name))throw Error('name')
    const data={token:cart[0].attempt||uid(),...selection,...phoneData(f),name,lang}
    if(!setPending({token:data.token,truck:id,label:v.name,location:v.location,cents:data.cents,bag:JSON.stringify(cart)})){
      pending=null;throw problem(t('Tillat lagring for å sikre kvitteringen.','Allow storage to keep your receipt.','ذخیره‌سازی را برای نگهداری رسید فعال کنید.'))
    }
    submitting=true;btn.disabled=true
    const r=await rpc('checkout',data)
    if(active==='checkout'&&pending?.token===data.token)await renderPayment(r,data.token)
  }catch(e){
    if(['changed','closed','name','phone','consent','vat','unavailable','invalid','selection','used'].includes(e.message))setPending(null)
    if(pending)pendingUI()
    else f.querySelector('.err').textContent=paymentError(e)
  }finally{btn.disabled=false;submitting=false}
 }
}
function demoDone(d,o){
 if(!o?.demo||!Number.isSafeInteger(o.pickup)||o.pickup<=0)throw Error('network')
 if(get('pending',null)?.token!==d.token)return syncGuest()
 const next={token:d.token,num:o.pickup,demo:true,point:{truck:o.truckName,location:o.location,paid:o.created}}
 if(!put('receipt',next))throw Error('storage')
 receipt=next
 if(JSON.stringify(get('cart',[]))===d.bag){
   cart=[]
   updateBasket()
 }
 setPending(null)
 if(active==='checkout'){
   history.replaceState(null,'','#order')
   return route()
 }
 if(active==='shop')syncGuest()
}
function demoRecheck(token){
 if(active!=='checkout'||pending?.token!==token)return
 const box=$('#paymentbody')
 if(box)box.innerHTML=`<p class="closednote" role="status">${t('Vi har ikke fått svar fra kjøkkenet. Sjekk status før du prøver igjen.','The kitchen hasn’t responded. Check the order status before trying again.','هنوز از آشپزخانه پاسخی نرسیده است. پیش از تلاش دوباره وضعیت را بررسی کنید.')}</p>
  ${button('checkDemo',t('Sjekk status','Check status','بررسی وضعیت'),'paybtn wide')}`
}
async function checkDemoOrder(){
 if(!pending?.demo||active!=='checkout'||submitting)return
 const d=pending,box=$('#paymentbody')
 box.innerHTML=`<p role="status">${t('Sjekker bestillingen …','Checking your order…','در حال بررسی سفارش…')}</p>`
 try{
  const order=await rpc('track',{token:d.token,demo:true})
  if(box.isConnected)return demoDone(d,order)
 }catch(e){
  if(!box.isConnected||pending?.token!==d.token)return
  if(e.message==='missing'){
    // The original request might still be in flight. An explicit retry
    // reuses exactly the same selection, revision and idempotency token.
    box.innerHTML=`<p role="status">${t('Vi finner ikke demoordren ennå. Du kan prøve igjen uten å få to ordrer.','We haven’t found this demo order yet. You can retry without creating a duplicate.','سفارش نمایشی هنوز پیدا نشده است. می‌توانید بدون ثبت سفارش تکراری دوباره تلاش کنید.')}</p>
    ${button('confirmDemo',t('Prøv igjen','Try again','تلاش دوباره'),'paybtn wide')}`
  }else if(e.message==='closed'){
    setPending(null);return route()
  }else demoRecheck(d.token)
 }
}
async function confirmDemoOrder(){
 if(submitting||active!=='checkout')return
 let d=get('pending',null)
 if(d&&!d.demo)return route()
 if(!d){
   const id=cart[0]?.truck
   if(!id||!canEditBasket()||!canDemo(id))return route()
   const bag=JSON.stringify(cart)
   if(bag!==JSON.stringify(get('cart',[])))return syncGuest()
   d={token:cart[0].attempt||uid(),truck:id,label:truckName(id),cents:Math.round(total()*100),bag,demo:true,rev}
   if(!setPending(d)){
     pending=null
     say(t('Tillat lagring for å sikre kvitteringen.','Allow storage to keep your receipt.','ذخیره‌سازی را برای نگهداری رسید فعال کنید.'))
     return
   }
 }else if(d.token!==pending?.token||pending?.bag!==d.bag)return syncGuest()
 submitting=true
 const box=$('#paymentbody')
 box.innerHTML=`<p class="closednote" role="status">${t('Sender til demokjøkkenet …','Sending to the demo kitchen…','ارسال به آشپزخانهٔ نمایشی…')}</p>`
 $('.cartsummary')?.setAttribute('inert','')
 try{
   const items=JSON.parse(d.bag).map(({id,qty,note,omit,extras})=>({id,qty,note,omit,extras}))
   const o=await rpc('demoOrder',{token:d.token,truck:d.truck,cents:d.cents,rev:d.rev,items})
   return demoDone(d,o)
 }catch(e){
   if(d.token!==pending?.token)return
   if(['changed','closed','invalid','unavailable','size','limit','expired'].includes(e.message)){
     setPending(null)
     if(active==='checkout'){
       await route()
       say(['size','limit'].includes(e.message)?t('Demokjøkkenet er fullt. Prøv igjen senere.','The demo kitchen is at capacity. Try again later.','ظرفیت آشپزخانهٔ نمایشی تکمیل است. بعداً دوباره امتحان کنید.'):paymentError(e))
     }
   }else demoRecheck(d.token)
 }finally{submitting=false}
}
function pendingUI(){
 const box=$('#paymentbody')
 if(box)box.innerHTML=`<p role="status" id="awaiting-payment">${checkText()}</p>${button('resume',t('Sjekk status','Check status','بررسی وضعیت'),'paybtn wide')}${button('abandon',t('Avbryt betaling','Cancel payment','لغو پرداخت'),'addmore')}`
}
async function settle(){
 if(!pending||pending.demo||active!=='checkout')return
 stripeField?.destroy();stripeField=null
 pendingUI()
 const token=pending.token
 try{await renderPayment(await rpc('resume',{token}),token)}
 catch(e){if(token!==pending?.token||active!=='checkout')return;if(e.message==='invalid'){setPending(null);return route()}pendingUI()}
}
async function renderPayment(r,token){
 if(!pending||active!=='checkout'||token!==pending.token)return
 if(get('pending',null)?.token!==token){queueGuestSync();return}
 const box=$('#paymentbody')
 if(r.state==='paid'){
   receipt={token:pending.token};put('receipt',receipt)
   if(JSON.stringify(cart)===pending.bag){cart=[];updateBasket()}
   setPending(null)
   return go('order')
 }
 if(r.state==='rejected'){
   if(cart[0]){cart[0].attempt=uid();updateBasket()}
   setPending(null);say(t('Betalingen ble avbrutt. Kurven er lagret.','Payment cancelled. Your basket is saved.','پرداخت لغو شد. سبد شما ذخیره شد.'));return route()
 }
 if(!r.secret||!service.pk){pendingUI();return}
 await stripeSDK()
 if(!box.isConnected||pending?.token!==token)return
 box.innerHTML=`<form id="stripeform">${site.sandbox?'<p class="test-instruction">'+testOrderCopy()+'</p>':''}<div id="card"></div><div role="alert" class="err"></div>
   <button disabled class="paybtn wide">${t('Betal','Pay','پرداخت')} ${money(pending.cents/100)}</button>
   ${button('abandon',t('Avbryt betaling','Cancel payment','لغو پرداخت'),'addmore')}</form>`
 stripeClient=Stripe(service.pk,{locale:lang==='nb'?'nb':'en'})
 stripeUI=stripeClient.elements({clientSecret:r.secret,appearance:{variables:{colorPrimary:'#161511',borderRadius:'12px'}}})
 stripeField=stripeUI.create('payment',{wallets:{applePay:'auto',googlePay:'auto'}})
 stripeField.mount('#card')
 const f=$('#stripeform'),btn=f.querySelector('.paybtn')
 stripeField.on('ready',()=>btn.disabled=false)
 stripeField.on('loaderror',pendingUI)
 shutScene=()=>stripeField?.destroy()
 f.onsubmit=async e=>{
   e.preventDefault()
   if(submitting||pending?.token!==token)return
   if(get('pending',null)?.token!==token){queueGuestSync();return}
   submitting=true;btn.disabled=true
   try{
     const {error}=await stripeClient.confirmPayment({elements:stripeUI,redirect:'if_required',confirmParams:{return_url:siteBase()+'?payment=return#checkout'}})
     if(error){f.querySelector('.err').textContent=error.message;return}
     await settle()
   }catch{pendingUI()}finally{submitting=false;btn.disabled=false}
 }
}
// Only confirmed tickets have a pickup snapshot. It cannot be used to issue
// food, authorize another payment or infer a live preparation stage.
function showSavedPickup(){
 if(active!=='order'||!receipt?.token||$('#expired-ticket')||$('#pickup-gap'))return
 const saved=get('receipt',null)
 const recent=saved?.token===receipt.token&&Number.isInteger(saved.num)&&saved.point&&
   Date.parse(saved.point.paid)>Date.now()-4*3600e3
 const message=t('Ingen kontakt med kjøkkenet. Vi prøver igjen.','Can’t reach the kitchen. Reconnecting.','ارتباط با آشپزخانه قطع است. دوباره تلاش می‌کنیم.')
 const card=$('.orderpaper')
 if(card){
   card.insertAdjacentHTML('afterbegin',`<p class="offline-menu" id="pickup-gap" role="status">${message} ${t('Viser siste kjente status.','Showing last known status.','آخرین وضعیت دریافت‌شده نمایش داده می‌شود.')}</p>`)
   const optOut=card.querySelector('[data-do=noSMS]')
   if(optOut)optOut.disabled=true
   return
 }
 app.innerHTML=nav()+`<section class="orderpaper" id="pickup-gap" data-key="cached">
  ${recent?`<div class="tickethead"><h2>${t('Lagret hentenummer','Saved pickup number','شماره تحویل ذخیره‌شده')}</h2>
   <strong dir="ltr">${pickupCode(saved)}</strong><b>${esc(saved.point.truck)}</b>${saved.point.truck===saved.point.location?'':`<p>${ic('pin',18)} ${esc(saved.point.location)}</p>`}</div>`:''}
  <p class="pickup-help" role="status">${message} ${receipt.demo?demoNotice():t('Sjekk henteskjermen eller spør ved vognen. Ikke betal på nytt.','Check the pickup screen or ask at the truck. Please don’t pay again.','نمایشگر تحویل را ببینید یا از مسئول ماشین بپرسید. دوباره پرداخت نکنید.')}</p>
  ${button('refreshTicket',t('Sjekk status','Check status','بررسی وضعیت'),'paybtn wide')}
 </section>`
}
// A tap, a foreground event and the regular poll can coincide. Share one
// request within this view so an older response cannot undo a newer stage.
let ticketRequest
function track(){
 if(ticketRequest?.view===viewKey&&ticketRequest?.token===receipt?.token)return ticketRequest.promise
 const job={view:viewKey,token:receipt?.token}
 ticketRequest=job
 job.promise=readTicket().finally(()=>{if(ticketRequest===job)ticketRequest=null})
 return job.promise
}
async function readTicket(){
 if($('#expired-ticket'))return
 if(!receipt)return go('market')
 const token=receipt.token,screen=viewKey
 let o
 const isDemo=!!receipt.demo
 try{o=await rpc('track',{token,demo:isDemo})}
 catch(e){
   if(!['missing','invalid'].includes(e.message)){
     if(screen===viewKey&&active==='order'&&receipt?.token===token){online=false;showSavedPickup()}
     return
   }
   o={state:'missing'}
 }
 if(screen!==viewKey||active!=='order'||receipt?.token!==token)return
 if(!o.num){
   const ended=['missing','rejected'].includes(o.state)
   if(ended){
     if(get('receipt',null)?.token===token)put('receipt',null)
     receipt=get('receipt',null)
   }
   if(!ended&&$('#checking-ticket'))return
   const message=isDemo&&ended?t('Demoordren er utløpt.','This demo order has expired.','این سفارش نمایشی منقضی شده است.'):o.state==='missing'?t('Vi finner ikke bestillingen. Sjekk lenken i SMS-en.','Order not found. Check your text message link.','سفارش پیدا نشد. پیوند پیامک را بررسی کنید.'):
     ended?t('Betalingen ble avbrutt.','Payment cancelled.','پرداخت لغو شد.'):checkText()
   app.innerHTML=nav()+`<section class="receipt" id="${ended?'expired-ticket':'checking-ticket'}"><p role="status">${message}</p>
     <a class="btn dark" href="#market">${menuWord()}</a></section>`
   return
 }
 if(pending?.token===token){
   if(JSON.stringify(cart)===pending.bag){cart=[];updateBasket()}
   setPending(null)
 }
 const linked=location.hash==='#receipt-'+token
 if(linked)history.replaceState(null,'',location.pathname+'#order')
 const key=[o.num,o.status,o.refunded,lang,o.smsOptIn].join('.')
 if($('.orderpaper')?.dataset.key===key){
   $('#pickup-gap')?.remove()
   const optOut=$('.orderpaper [data-do=noSMS]')
   if(optOut)optOut.disabled=false
   return
 }
 receipt={token,num:o.pickup??o.num,demo:!!o.demo}
 if(o.status<3)receipt.point={truck:o.truckName,location:o.location,paid:o.created}
 // A receipt already being watched in a different tab must not overwrite
 // a newer purchase every time the older ticket changes status.
 const saved=get('receipt',null)
 if(!saved||saved.token===token||linked)put('receipt',receipt)
 const ready=o.status===2
 const pickupNote=o.demo?demoNotice():o.pickupText?o.pickupText[lang]:copyFor('pickup')
 app.innerHTML=nav()+`<section class="orderpaper ${ready?'done':''}" data-key="${key}">
 <div class="tickethead" role="status">${site.sandbox?'<span class="demo-stamp">STRIPE TEST</span>':''}${o.demo?'<span class="demo-stamp">'+demoName()+'</span>':''}<h2>${o.demo?(o.status===0?t('Bestilling bekreftet!','Order confirmed!','سفارش تأیید شد!'):statusName(o.status)):ready?t('Maten er klar!','Ready for pickup!','غذا آماده است!'):o.status===0?t('Takk for bestillingen!','Thank you for ordering!','از سفارش شما متشکریم!'):statusName(o.status)}</h2><strong dir="ltr">${pickupCode(o)}</strong>
 <b>${esc(o.truckName)}</b>${o.location&&o.truckName!==o.location?`<p>${ic('pin',18)} ${esc(o.location)}</p>`:''}
 ${!o.demo&&o.status<2?`<p>${t('Forventet klar','Estimated pickup','زمان تخمینی تحویل')} · ${new Date(Date.parse(o.created)+o.eta*60000).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Oslo'})}</p>`:''}</div>
 ${pickupNote?'<p class="pickup-note">'+esc(pickupNote)+'</p>':''}
  <div class="ordersteps">${o.status===4?'':[0,1,2].map(s=>`<span class="${s<=o.status?'reached':''}">${ic(s<=o.status?'check':'clock',16)}${s?statusName(s):t('Mottatt','Received','دریافت شد')}</span>`).join('')}</div>
 ${!o.demo&&o.smsOptIn&&o.status<4?`<p class="sms-tip">${ic('info',16)}<span>${t('Savner du SMS fra Coco Food? Sjekk søppelpost eller blokkerte meldinger.','Missing a text from Coco Food? Check spam or blocked messages.','پیامک کوکو فود را نگرفتید؟ پوشهٔ هرزنامه یا پیام‌های مسدودشده را بررسی کنید.')}</span></p>`:''}
 <div class="orderview">${lines(o,true)}<div class="row sumline"><b>${o.demo?reviewTotal():t('Betalt','Paid','پرداخت شده')}</b><b>${money(o.amount)}</b></div>
 ${Number.isInteger(o.vatCents)?`<small>${t('Herav mva.','Includes VAT','شامل مالیات')} ${money(o.vatCents/100)}</small>`:''}
 ${o.refunded?`<p>${t('Refundert','Refunded','بازپرداخت')} ${money(o.refunded)}</p>`:''}
 ${o.smsOptIn&&o.status<2?button('noSMS',t('Avmeld SMS','Cancel SMS','لغو پیامک'),'addmore'):''}
 ${button('finish',t('Til forsiden','Back to home','صفحه اصلی'),'paybtn wide')}</div></section>`
 if(ready)navigator.vibrate?.([120,90,120])
}
function changeCount(v,n){
 if(!canEditBasket()||!cart[v])return
 const id=cart[v].truck
 cart[v].qty=Math.min(service.demoOrders?99:999,cart[v].qty+n)
 cart=cart.filter(i=>i.qty)
 if(cart[0])cart[0].attempt=uid()
 updateBasket()
 if(active==='checkout'&&!sheet.open){
   if(!cart.length){
     history.replaceState(null,'','#menu-'+id)
     return route()
   }
   return checkoutView()
 }
 cartView()
}
const storeActions={
 keeptruck:()=>{close();go('menu-'+cart[0].truck)},
 switchtruck:id=>{if(!canEditBasket())return;if(!canBrowse(id)||pending)return go(pending?'checkout':'market');cart=[];close();updateBasket()},
 category:(v,x,b)=>{
   for(const h of $$('.category'))h.setAttribute('aria-pressed',String(h===b))
   for(const item of $$('.buyline'))item.hidden=!!b.dataset.name&&item.dataset.category!==b.dataset.name
 },
 removeitem:k=>changeCount(k,-cart[k].qty),
 dimension:(v,x,b)=>{
   const host=$('#orbit'),on=host.hidden
   $('#fleetart').hidden=on;host.hidden=!on
   b.setAttribute('aria-pressed',String(on))
   if(on&&!viewer)shutScene=mountTruck()
   else viewer?.visible(on)
 },
 nav:navigation,cart:cartView,dish:id=>customize(id),editline:k=>customize(cart[k].id,+k),
 dishback:()=>leaveDish(document.body.dataset.view.slice(5)),
 quantity:n=>{qty=Math.max(1,Math.min(service.demoOrders?99:999,qty+Number(n)));$('#buildmeal .stepper strong').textContent=qty;refreshDish()},
 switchbag:()=>{
  if(!canEditBasket())return
  if(blocked(replacing)){close();refreshDish();return}
  cart=[replacing];updateBasket();reviewOrder()
 },
 less:v=>changeCount(v,-1),more:v=>changeCount(v,1),pay:()=>{close();go('checkout')},
 confirmDemo:confirmDemoOrder,checkDemo:checkDemoOrder,
 resume:settle,abandon:async()=>{if(!pending||submitting)return;const token=pending.token;await renderPayment(await rpc('cancel',{token}),token)},
 refreshTicket:async(v,x,b)=>{b.disabled=true;try{await track()}finally{b.disabled=false}},
 finish:()=>{if($('.orderpaper')?.dataset.key.split('.')[1]>=3){
   if(get('receipt',null)?.token===receipt?.token)put('receipt',null)
   receipt=null
 }else receipt=get('receipt',receipt)
 go('home')},
 noSMS:async(v,x,b)=>{await rpc('noSMS',{token:receipt.token});b.remove()}
}
