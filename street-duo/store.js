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
 modal(`<div class="linklist">${cocoMark()}${navLinks()}<a href="personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a><a href="#manage">${management()}</a><a href="#kitchen">${ic('screen',20)} ${orderMode()}</a></div>`,'sheetbody')
}
const footerLinks=()=>`<div class="footline"><a href="#home">COCO</a><a href="#book">${bookLabel()}</a><a href="personvern.html">${t('Personvern','Privacy','حریم خصوصی')}</a><a href="#manage">${management()}</a></div>`
function resumeLink(){
 return pending?`<a href="#checkout" class="progresslink">${ic('clock')}${pending.demo?orderCopy():pending.payment==='cash'?t('Vis kontantordre','Show cash order','نمایش سفارش نقدی'):t('Fortsett betaling','Continue payment','ادامه پرداخت')}</a>`:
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
   const cut=tall.matches?'tall':'wide',base='assets/rhythm-'+cut
   const url=site.films?.[cut]||base+'.mp4'
   if(url===source&&!movie.error)return
   // The poster stays on the storefront even if the film host is unreachable.
   cover.src=base+'.webp'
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

const readyToSell=id=>!service.cached&&online&&navigator.onLine&&service.selling?.includes(id)&&!config.pause.includes(id)&&dishesFor(id).some(p=>(p.verified||service.siteTest)&&!p.sold)
const previewMenu=id=>(!service.open||service.open.includes(id))&&(service.demo||loopback&&!service.online)&&!config.pause.includes(id)&&dishesFor(id).some(p=>!p.sold)
const canBrowse=id=>readyToSell(id)||previewMenu(id)||!!(service.cached&&service.selling?.includes(id)&&!config.pause.includes(id)&&dishesFor(id).some(p=>!p.sold))
function condition(id){
 const v=truckBy(id),items=dishesFor(id)
 if(config.pause.includes(id))return t('På pause','Paused','توقف موقت')
 if(service.open&&!service.open.includes(id))return t('Stengt nå','Closed now','اکنون بسته است')
 if(!items.length)return t('Stengt · meny kommer','Closed · menu coming soon','بسته · منو به‌زودی')
 if(items.every(p=>p.sold))return sold()
 if(service.cached&&canBrowse(id))return t('Lagret meny','Saved menu','منوی ذخیره‌شده')
 if(service.demoOrders&&previewMenu(id)||service.siteTest&&readyToSell(id))return t('Se meny','View menu','مشاهدهٔ منو')
 if(!readyToSell(id))return t('Stengt','Closed','بسته')
 return t('Åpent','Open','باز')+' · '+(v.eta||config.eta)+' '+t('min','min','دقیقه')
}
function market(){
 const order=fleet(true).sort((a,b)=>Number(readyToSell(b.id))-Number(readyToSell(a.id))||Number(canBrowse(b.id))-Number(canBrowse(a.id)))
 return `<div class="orderwrap chooser"><h1>${chooseTruckLabel()}</h1>
 ${copyFor('intro')?'<p class="menu-intro">'+esc(copyFor('intro'))+'</p>':''}
 <div class="trucksgrid">${order.map(v=>`<a class="markettruck ${v.id}${canBrowse(v.id)?' browsable':''}" href="#menu-${v.id}" style="--paint:${currentPaint(v.id)}">
 <h2 dir="auto">${esc(v.name)}</h2>
 <div class="scenephoto">${miniature(v.id)}</div>
 <div class="choicecopy"><div><strong>${condition(v.id)}</strong>
 ${v.location?`<small>${ic('pin',15)} ${esc(v.location)}</small>`:''}</div>${ic('arrow',20)}</div></a>`).join('')}</div></div>`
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
 return `<div class="orderwrap food-menu">
  <a class="backlink" href="#market">${ic('prev',16)} ${allTrucksLabel()}</a>
  <div class="truckcover ${id}" style="--paint:${currentPaint(id)}">
   <div><h1><bdi>${esc(v.name)}</bdi></h1><div class="subrow"><span>${readyToSell(id)&&!service.siteTest?ic('clock',17)+' '+condition(id):service.cached?condition(id):menuWord()} · ${list.length} ${list.length===1?t('rett','dish','غذا'):t('retter','dishes','غذا')}</span>
   ${v.location?'<span>'+ic('pin',18)+esc(v.location)+'</span>':''}</div></div>
   ${miniature(id)}
  </div>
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
const blocked=i=>{
 const p=itemBy(i.id)
 return !p||p.sold||p.hidden||!listed(i.truck)||p.truck!==i.truck||lineKey(p)!==i.version||
   i.omit.some(n=>!p.omit?.[n])||i.extras.some(n=>!p.extras?.[n])||calcUnit(p,i)!==i.unit
}
const maxQty=()=>service.demoOrders||service.siteTest?99:999
const maxLines=()=>service.demoOrders||service.siteTest?50:500
const orderItems=rows=>rows.map(({id,qty,note,omit,extras})=>({id,qty,note,omit,extras}))
function basketProblem(rows){
 if(rows.length>maxLines())return t('Maks '+maxLines()+' varelinjer per bestilling. Endre antall eller fjern en rett.','Up to '+maxLines()+' separate items per order. Adjust quantities or remove a dish.','در هر سفارش تا '+maxLines()+' ردیف مجاز است. تعداد را تغییر دهید یا یک غذا را حذف کنید.')
 if(rows.some(i=>i.qty>maxQty()))return t('Velg maks '+maxQty()+' per rett.','Choose up to '+maxQty()+' per dish.','حداکثر تعداد هر غذا '+maxQty()+' است.')
 const cents=rows.reduce((sum,i)=>sum+i.qty*i.unit*100,0)
 if(cents>99999999||(service.demoOrders||service.siteTest)&&JSON.stringify({truck:rows[0]?.truck,cents,items:orderItems(rows)}).length>24000)
   return t('Bestillingen er for stor. Reduser antallet eller fjern en rett.','Order too large. Reduce quantities or remove a dish.','سفارش خیلی بزرگ است. تعداد را کم کنید یا یک غذا را حذف کنید.')
 return ''
}
let removedLine=null,guestDraft=null
function rememberGuest(){
 // Keep contact details only in the current page's memory during edits.
 const id=cart[0]?.truck
 if(!/^#(?:checkout|menu-|dish-)/.test(location.hash)||pending)removedLine=null
 if(removedLine?.contact&&location.hash!=='#checkout')delete removedLine.contact
 if(!id||pending||!/^#(?:checkout|dish-|menu-)/.test(location.hash)){
   guestDraft=null
   return
 }
 const f=$('#guest')
 if(f?.dataset.truck===id)guestDraft={id,name:f.elements.name.value,phone:f.elements.phone.value,country:f.querySelector('.dial-button')?.dataset.country,
   payment:f.elements.payment?.value??(guestDraft?.id===id?guestDraft.payment:null)}
 if(guestDraft?.id!==id)guestDraft=null
}
const storageMessage=()=>t('Kunne ikke lagre kurven. Tillat lagring og prøv igjen.','Could not save the basket. Allow storage and try again.','ذخیرهٔ سبد ممکن نشد. اجازهٔ ذخیره‌سازی بدهید و دوباره تلاش کنید.')
function basketWarning(message){
 let box=sheet.open?sheet.querySelector('.basket-warning'):$('.dishalert')||$('.reviewpage .basket-warning')
 if(sheet.open&&!box){
   box=document.createElement('p')
   box.className='basket-warning'
   box.setAttribute('role','alert')
   sheet.querySelector('h3')?.after(box)
 }
 if(box?.isConnected)box.textContent=message
 else say(message)
}
function commitBasket(rows,removed=null){
 // Only publish a new basket after storage succeeds. Never mutate the
 // selection already being validated by the server.
 const next=rows.slice()
 if(next.length)next[0]={...next[0],attempt:uid()}
 if(!put('cart',next)){basketWarning(storageMessage());return false}
 if(next[0]?.truck!==cart[0]?.truck)guestDraft=null
 cart=next
 removedLine=removed
 updateBasket(false)
 return true
}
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
  <label class="dishnote">${comments()}${service.demoOrders||service.siteTest?`<small>${t('Ikke skriv personopplysninger.','Leave out personal information.','اطلاعات شخصی ننویسید.')}</small>`:''}<textarea rows="2" maxlength="220" name="note" placeholder="${t('Valgfritt','Optional','اختیاری')}">${esc(i?.note)}</textarea></label>
 </div>`
}
function readChoices(form,p,n){
 const data=new FormData(form),i={id:p.id,truck:p.truck,qty:n,title:nameOf(p),version:lineKey(p),note:data.get('note')?.trim(),omit:data.getAll('omit').map(Number),extras:data.getAll('extras').map(Number)}
 return {...i,unit:calcUnit(p,i)}
}
let replacing
function customize(id,index=-1){
 if(!canEditBasket())return
 if(index<0&&cart.length>=maxLines()&&itemBy(id)?.truck===cart[0].truck){
   go('checkout')
   return say(t('Endre antallet i kurven. Maks '+maxLines()+' varelinjer.','Adjust quantities in your basket. Limit of '+maxLines()+' lines.','تعداد را در سبد تغییر دهید. حداکثر '+maxLines()+' ردیف مجاز است.'))
 }
 const p=itemBy(id)
 if(!p||p.sold||p.hidden||!listed(p.truck))return say(sold())
 // Keep the menu position on its own history entry, with no personal data in links.
 const fromReview=active==='checkout'
 const fromDish={y:scrollY,id,basket:index>=0,category:$('.category[aria-pressed=true]')?.dataset.name}
 history.replaceState({...history.state,fromDish},'')
 history.pushState({dish:id,index,fromReview,attempt:cart[0]?.attempt},'','#dish-'+id)
 route()
}
// A completed checkout is no longer an interactive step. Replacing it
// avoids trapping the Back button between an empty review and the ticket.
function replaceGuestView(target){
 history.replaceState(null,'','#'+target)
 return route()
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
function previousOptions(i,p){
 // Option indices can change when staff edit the menu. Only carry across
 // choices with an exact match, never a different extra at the same index.
 let saved
 try{saved=JSON.parse(i.version)}catch{return null}
 if(!Array.isArray(saved)||(saved[1]??null)!==(p.title??null)||saved[2]!==p.truck)return null
 const carry=(keys,old,now=[])=>keys.flatMap(j=>{
   if(!Array.isArray(old)||old[j]===undefined)return []
   const matches=now.flatMap((x,k)=>JSON.stringify(x)===JSON.stringify(old[j])?[k]:[])
   return matches.length===1?matches:[]
 })
 return {qty:Math.min(maxQty(),i.qty),note:i.note,omit:carry(i.omit,saved[3],p.omit),extras:carry(i.extras,saved[4],p.extras)}
}
function portionChoice(n){
 return `<fieldset class="portion-choice">
   <legend>${t('Hvilke vil du endre?','Which would you like to edit?','کدام را تغییر می‌دهید؟')}</legend>
   <label><input type="radio" name="portions" value="all" checked><span>${t('Alle sammen','All together','همه با هم')}</span></label>
   <label><input type="radio" name="portions" value="one"><span>${t('Bare én av '+n,'Just 1 of '+n,'فقط یکی از '+n)}</span></label>
 </fieldset>`
}
// Splitting changes the instructions on one portion, never the number ordered.
// Leave identical copies together so a no-op save cannot fill up the basket.
function editPortion(rows,index,item,one){
 const original=rows[index]
 if(!one){rows[index]=item;return}
 if(original.note===item.note&&String(original.omit)===String(item.omit)&&String(original.extras)===String(item.extras))return
 rows.splice(index,1,{...original,qty:original.qty-1},{...item,qty:1})
}
function dishPage(id){
 const p=itemBy(id),state=history.state
 const editing=state?.dish===id&&Number.isInteger(state.index)&&state.index>=0
 if(editing&&(state.attempt!==cart[0]?.attempt||cart[state.index]?.id!==id||pending)){
   // Forward after Save, or refresh after an edit on another device tab.
   // An obsolete edit must never become an "add another" action.
   const target=cart.length||pending?'checkout':p&&listed(p.truck)?'menu-'+p.truck:'market'
   return replaceGuestView(target)
 }
 if(!p||p.sold||p.hidden||!listed(p.truck)||!canBrowse(p.truck)){
  const target=p&&listed(p.truck)?'menu-'+p.truck:'market'
  app.innerHTML=`<section class="orderwrap"><h1>${p?.sold?sold():t('Ikke tilgjengelig','Unavailable','در دسترس نیست')}</h1>
   <a class="maincta" href="#${target}">${menuLabel()} ${ic('arrow')}</a></section>`
  return
 }
 truck=p.truck
 const index=editing?state.index:-1
 const i=cart[index],repriced=i&&blocked(i),original=repriced?previousOptions(i,p):i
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
    ${repriced?`<p class="dish-change" role="status">${t('Menyen er oppdatert. Sjekk pris, allergener og tilvalg før du lagrer.','Menu updated. Check the price, allergens and options before saving.','منو تغییر کرده است. قیمت، مواد حساسیت‌زا و انتخاب‌ها را پیش از ذخیره بررسی کنید.')}</p>`:''}
    ${i?.qty>1&&!repriced&&cart.length<maxLines()?portionChoice(i.qty):''}
    ${choices(p,original,true)}
   </div>
   <div class="dishbar">
    <div class="dishalert" role="status"></div>
    <div class="dishbuttons">
     ${stepper('quantity:-1',qty,'quantity:1')}
     <b class="portion-fixed" hidden>${i?t('1 av '+i.qty,'1 of '+i.qty,'۱ از '+i.qty):''}</b>
     <button type="submit" class="paybtn">${i?txtSave():addText()} <span aria-live="polite"></span></button>
    </div>
   </div>
  </div>
 </form>`
 const f=$('#buildmeal'),save=f.querySelector('.paybtn'),version=lineKey(p)
 const [minus,plus]=f.querySelectorAll('.stepper button')
 const one=()=>f.elements.portions?.value==='one'
 let saving=false
 $('#dishname').focus({preventScroll:true})
 f.onchange=()=>{
  const current=itemBy(id)
  const moved=!!i&&cart[index]!==i
  const stale=moved||!current||current.sold||current.hidden||!listed(p.truck)||!canBrowse(p.truck)||lineKey(current)!==version
  save.disabled=saving||stale
  const split=one(),count=split?1:qty
  f.querySelector('.stepper').hidden=split
  f.querySelector('.portion-fixed').hidden=!split
  minus.disabled=split||qty===1;plus.disabled=split||qty>=maxQty()
  save.querySelector('span').textContent=money(readChoices(f,p,count).unit*count)
  f.querySelector('.dishalert').innerHTML=stale?`${moved?t('Kurven er endret','Basket changed','سبد تغییر کرد'):current?.sold?sold():t('Menyen er endret','The menu changed','منو تغییر کرد')} <a href="#menu-${p.truck}">${menuLabel()}</a>`:''
 }
 f.onchange()
 f.onsubmit=e=>{
  e.preventDefault()
  f.onchange()
  if(save.disabled||!canEditBasket())return
  const item=readChoices(f,p,one()?1:qty)
  if(cart.length&&item.truck!==cart[0].truck){
    replacing=item
    return modal(`<h3>${t('Bytte vogn?','Change trucks?','تغییر ماشین؟')}</h3><p>${t('Du kan bestille fra én vogn om gangen.','Order from one truck at a time.','در هر سفارش فقط از یک ماشین خرید کنید.')}</p>${button('switchbag',t('Tøm kurven og legg til','Replace basket','جایگزین کردن سبد'),'btn dark full')}${button('cart',basketLabel(),'btn full')}`,'sheetbody')
  }
  const next=cart.slice()
  if(i)editPortion(next,index,item,one());else next.push(item)
  const issue=basketProblem(next)
  if(issue)return basketWarning(issue)
  if(!commitBasket(next))return
  saving=true
  save.disabled=true
  reviewOrder()
 }
}
function rowDescription(i){
 const p=itemBy(i.id)
 if(p?.sold)return t('Utsolgt. Fjern retten for å fortsette.','Sold out. Remove this dish to continue.','تمام شده است. برای ادامه این غذا را حذف کنید.')
 if(!p||p.hidden||p.truck!==i.truck||!listed(i.truck))return t('Ikke tilgjengelig. Fjern retten for å fortsette.','Unavailable. Remove this dish to continue.','موجود نیست. برای ادامه این غذا را حذف کنید.')
 if(blocked(i))return t('Menyen er endret. Trykk på «Endre» for å sjekke retten.','Menu updated. Tap Edit to review this dish.','منو تغییر کرده است. برای بررسی غذا «ویرایش» را بزنید.')
 return [...i.omit.map(j=>exclude()+' '+optionName(p.omit[j])),...i.extras.map(j=>'+ '+optionName(p.extras[j].name)),i.note].filter(Boolean).map(esc).join(' · ')
}
function removalNotice(){
 if(!removedLine)return ''
 const {item}=removedLine
 return `<div class="removed-line" role="status">
   <span><bdi>${item.qty} × ${esc(item.title)}</bdi> · ${t('fjernet','removed','حذف شد')}</span>
   ${button('restoreLine',ic('undo',17)+t('Angre','Undo','بازگردانی'),'restore-line')}</div>`
}
function emptyBasket(){
 const id=removedLine?.item.truck
 const back=id&&listed(id)?'menu-'+id:'market'
 return `${removalNotice()}<p class="basket-empty">${t('Kurven er tom','Your basket is empty','سبد خرید شما خالی است')}</p>
 <a class="maincta" href="#${back}">${menuLabel()} ${ic('arrow')}</a>`
}
function cartRows(review=false){
 const rows=cart.map((i,k)=>{
  const dish=itemBy(i.id),unavailable=blocked(i)
  const editable=dish&&!dish.sold&&!dish.hidden&&dish.truck===i.truck&&canBrowse(i.truck)
  const title=dish&&!unavailable?nameOf(dish):i.title
  const name=esc(title),desc=rowDescription(i)
  const remove=t('Fjern','Remove','حذف')+' '+title
  const decrease=t('Færre','Less','کمتر')+' '+title
  const increase=t('Flere','More','بیشتر')+' '+title
  const label=t('Endre','Edit','ویرایش')
  return `<div class="cartline" data-line="${k}">
   <div class="row">${review&&dish?photo(dish):''}<b>${name}</b><strong class="line-total">${money(i.unit*i.qty)}</strong></div>
   ${desc?`<small class="${unavailable?'warn':''}">${desc}</small>`:''}
   <div class="row">
    ${editable?button('editline:'+k,ic('edit',16)+label,'modify','aria-label="'+label+' '+name+'"'):''}
    ${iconBtn('removeitem:'+k,'trash',remove)}
    <div class="flex stepper">${iconBtn('less:'+k,'minus',i.qty===1?remove:decrease)}
     <strong>${i.qty}</strong>
     ${button('more:'+k,ic('plus'),'circle',`aria-label="${esc(increase)}" ${unavailable||i.qty>=maxQty()?'disabled':''}`)}
    </div>
   </div></div>`
 })
 if(removedLine)rows.splice(removedLine.index,0,removalNotice())
 const limit=maxLines()
 const more=cart.length>=limit
   ?`<p class="basket-limit" role="status">${t('Kurven har nå '+limit+' varelinjer. Endre antall, eller fjern en rett for å legge til en annen.','Your basket has '+limit+' lines. Change quantities or remove a dish to add another.','سبد شما '+limit+' ردیف دارد. تعداد را تغییر دهید یا برای افزودن غذایی دیگر یک ردیف را حذف کنید.')}</p>`
   :`<a class="addmore" href="#menu-${encodeURIComponent(cart[0].truck)}">${ic('plus',18)} ${t('Legg til mer','Add more','افزودن غذای بیشتر')}</a>`
 return rows.join('')+more
}
function patchCounts(root){
 const lines=root.querySelectorAll('.cartline')
 if(lines.length!==cart.length)return false
 for(const [k,el] of lines.entries()){
   const i=cart[k]
   el.querySelector('.line-total').textContent=money(i.qty*i.unit)
   el.querySelector('.stepper strong').textContent=i.qty
   const [minus,plus]=el.querySelectorAll('.stepper button')
   plus.disabled=blocked(i)||i.qty>=maxQty()
   const label=(i.qty===1?t('Fjern','Remove','حذف'):t('Færre','Less','کمتر'))+' '+i.title
   minus.setAttribute('aria-label',label);minus.title=label
 }
 root.querySelector('.sumline b:last-child').textContent=money(total())
 root.querySelector('.removed-line')?.remove()
 root.querySelector('.basket-warning').textContent=''
 return true
}
const canCheckout=id=>readyToSell(id)&&cart.every(i=>i.truck===id&&!blocked(i)&&(itemBy(i.id)?.verified||service.siteTest))
function cartView(){
 if(!canEditBasket())return
 const id=cart[0]?.truck
 const issue=basketProblem(cart),locked=!!issue||cart.some(blocked),waiting=service.cached||!navigator.onLine
 const pay=id&&canCheckout(id)
 const next=service.demoOrders?addText():pay?t('Til betaling','Checkout','پرداخت'):t('Se oppsummering','View summary','مشاهده خلاصه')
 modal(`<h3>${basketLabel()}</h3><p class="basket-warning" role="alert">${issue}</p>${!id?emptyBasket():
 `<h4>${esc(truckName(id))}</h4>${cartRows()}
 <div class="row sumline" aria-live="polite"><b>${t('Totalt','Total','جمع')}</b><b>${money(total())}</b></div>
 ${waiting?'<p class="offline-menu" role="status">'+t('Kurven er lagret. Vi sjekker menyen når du får nett.','Basket saved. We’ll check the menu when you reconnect.','سبد ذخیره شد. پس از اتصال، منو را بررسی می‌کنیم.')+'</p>':''}
 ${button('pay',next+ic('arrow'),'paybtn wide',locked||waiting?'disabled':'')}`}`,'sheetbody basketpanel')
}

let stripeClient,stripeUI,stripeField,submitting=false
// A menu redraw must never write an old basket over an order completed in a
// different tab. The attempt is shared until a deliberate basket edit.
function syncGuest(){
 const saved=savedBasket(),next=get('pending',null),latest=get('receipt',null)
 const changed=Array.isArray(saved)&&JSON.stringify(saved)!==JSON.stringify(cart)
 const previous=pending?.token,different=next?.token!==previous
 if(changed){cart=saved;removedLine=null;if(sheet.open&&(sheet.querySelector('[data-do^="switchtruck:"]')||sheet.querySelector('[data-do="switchbag"]')))close()}
 pending=next
 if(active!=='order')receipt=latest
 else showOtherTickets()
 if(active==='checkout'&&(changed||different)){
   if(previous&&!next&&latest?.token===previous)return replaceGuestView('order')
   if(changed&&!previous&&!next&&!cart.length){
     const id=history.state?.reviewTruck
     if(id&&listed(id))return replaceGuestView('menu-'+id)
   }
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
 if(JSON.stringify(savedBasket())!==JSON.stringify(cart)){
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
// Calling codes from libphonenumber-js/max, also used by the server to
// validate mobile lines. No lookup request or third-party phone widget.
const dialCodes={
 AC:247,AD:376,AE:971,AF:93,AG:1,AI:1,AL:355,AM:374,AO:244,AR:54,AS:1,AT:43,AU:61,AW:297,AX:358,AZ:994,BA:387,
 BB:1,BD:880,BE:32,BF:226,BG:359,BH:973,BI:257,BJ:229,BL:590,BM:1,BN:673,BO:591,BQ:599,BR:55,BS:1,BT:975,BW:267,
 BY:375,BZ:501,CA:1,CC:61,CD:243,CF:236,CG:242,CH:41,CI:225,CK:682,CL:56,CM:237,CN:86,CO:57,CR:506,CU:53,CV:238,
 CW:599,CX:61,CY:357,CZ:420,DE:49,DJ:253,DK:45,DM:1,DO:1,DZ:213,EC:593,EE:372,EG:20,EH:212,ER:291,ES:34,ET:251,
 FI:358,FJ:679,FK:500,FM:691,FO:298,FR:33,GA:241,GB:44,GD:1,GE:995,GF:594,GG:44,GH:233,GI:350,GL:299,GM:220,
 GN:224,GP:590,GQ:240,GR:30,GT:502,GU:1,GW:245,GY:592,HK:852,HN:504,HR:385,HT:509,HU:36,ID:62,IE:353,IL:972,
 IM:44,IN:91,IO:246,IQ:964,IR:98,IS:354,IT:39,JE:44,JM:1,JO:962,JP:81,KE:254,KG:996,KH:855,KI:686,KM:269,KN:1,
 KP:850,KR:82,KW:965,KY:1,KZ:7,LA:856,LB:961,LC:1,LI:423,LK:94,LR:231,LS:266,LT:370,LU:352,LV:371,LY:218,MA:212,
 MC:377,MD:373,ME:382,MF:590,MG:261,MH:692,MK:389,ML:223,MM:95,MN:976,MO:853,MP:1,MQ:596,MR:222,MS:1,MT:356,
 MU:230,MV:960,MW:265,MX:52,MY:60,MZ:258,NA:264,NC:687,NE:227,NF:672,NG:234,NI:505,NL:31,NO:47,NP:977,NR:674,
 NU:683,NZ:64,OM:968,PA:507,PE:51,PF:689,PG:675,PH:63,PK:92,PL:48,PM:508,PR:1,PS:970,PT:351,PW:680,PY:595,
 QA:974,RE:262,RO:40,RS:381,RU:7,RW:250,SA:966,SB:677,SC:248,SD:249,SE:46,SG:65,SH:290,SI:386,SJ:47,SK:421,
 SL:232,SM:378,SN:221,SO:252,SR:597,SS:211,ST:239,SV:503,SX:1,SY:963,SZ:268,TA:290,TC:1,TD:235,TG:228,TH:66,
 TJ:992,TK:690,TL:670,TM:993,TN:216,TO:676,TR:90,TT:1,TV:688,TW:886,TZ:255,UA:380,UG:256,US:1,UY:598,UZ:998,
 VA:39,VC:1,VE:58,VG:1,VI:1,VN:84,VU:678,WF:681,WS:685,XK:383,YE:967,YT:262,ZA:27,ZM:260,ZW:263
}
const asciiPhone=s=>s.replace(/[۰-۹٠-٩０-９]/g,d=>String(d.charCodeAt(0)&15))
const compactPhone=s=>asciiPhone(s).replace(/[-\s().\u200e\u200f\u061c]/g,'').replace(/^00/,'+')
const regionNames=new Map()
const countryName=(code,language=lang)=>{
 try{
   if(!regionNames.has(language))regionNames.set(language,new Intl.DisplayNames([language],{type:'region'}))
   return regionNames.get(language).of(code)||code
 }catch{return code}
}
const dialTitle=()=>t('Landskode','Country code','کد کشور')
function dialSet(f,code){
 const b=f.querySelector('.dial-button')
 if(!b||!Object.hasOwn(dialCodes,code))return
 b.dataset.country=code
 b.innerHTML='<bdi dir="ltr">'+code+' +'+dialCodes[code]+'</bdi>'+ic('down',15)
 b.setAttribute('aria-label',dialTitle()+', '+countryName(code)+' +'+dialCodes[code])
}
// Switching from the country search keyboard to the telephone keypad
// can resize just the visual viewport after the browser has focused
// the field. Only repair clipping on focus or resize, never during scroll.
let contactFrame=0
function fitContactField(){
 const input=document.activeElement
 if(!input?.matches('#guest input[name=phone],#guest input[name=name]'))return
 cancelAnimationFrame(contactFrame)
 contactFrame=requestAnimationFrame(()=>{
   contactFrame=0
   if(document.activeElement!==input||sheet.open||!input.isConnected)return
   const viewport=window.visualViewport,top=viewport?.offsetTop||0,height=viewport?.height||innerHeight
   const r=input.getBoundingClientRect()
   if(!r.height||height<=r.height||r.top>=top+10&&r.bottom<=top+height-10)return
   window.scrollBy({top:Math.round(r.top-top+(r.height-height)/2),behavior:'instant'})
 })
}
;(window.visualViewport||window).addEventListener('resize',fitContactField)
function dialPicker(f){
 const current=f.querySelector('.dial-button').dataset.country
 const title=t('Søk etter land eller kode','Search country or code','جستجوی کشور یا کد')
 modal(`<h2>${dialTitle()}</h2><input type="search" dir="auto" autocomplete="off" aria-label="${title}" placeholder="${title}">
 <div class="dial-list"></div>`,'sheetbody dial-picker')
 const list=sheet.querySelector('.dial-list'),search=sheet.querySelector('input')
 // Keep the search and the first results above the on-screen keyboard.
 // The layout viewport can remain full height when the keyboard appears.
 const viewport=window.visualViewport
 const fit=()=>{
   if(!list.isConnected)return
   const height=viewport?.height||innerHeight
   sheet.style.setProperty('--dial-view',Math.floor(height)+'px')
   sheet.style.setProperty('--dial-top',Math.floor(viewport?.offsetTop||0)+'px')
   sheet.classList.toggle('dial-short',height<430)
 }
 const reset=()=>{
   viewport?.removeEventListener('resize',fit)
   viewport?.removeEventListener('scroll',fit)
   sheet.style.removeProperty('--dial-view')
   sheet.style.removeProperty('--dial-top')
 }
 sheet.addEventListener('close',reset,{once:true})
 viewport?.addEventListener('resize',fit)
 viewport?.addEventListener('scroll',fit)
 fit()
 const fold=s=>asciiPhone(s).toLocaleLowerCase().normalize('NFD').replace(/\p{M}|\s|\+/gu,'').replace(/ø/g,'o').replace(/ي/g,'ی').replace(/ك/g,'ک')
 const first=['NO','SE','DK','FI','GB','DE','PL','US']
 const rank=c=>first.includes(c)?first.indexOf(c):first.length
 const collator=new Intl.Collator(locale())
 const names=Object.keys(dialCodes).map(iso=>{
   const name=countryName(iso)
   return {iso,name,dial:String(dialCodes[iso]),terms:[name,countryName(iso,'en'),countryName(iso,'nb'),iso].map(fold)}
 }).sort((a,b)=>rank(a.iso)-rank(b.iso)||collator.compare(a.name,b.name))
 const render=()=>{
   const q=fold(search.value).replace(/^00/,'')
   list.innerHTML=names.filter(({dial,terms})=>!q||dial.startsWith(q)||terms.some(s=>s.includes(q))).map(({iso,name,dial})=>
     `<button type="button" data-country="${iso}" aria-pressed="${current===iso}"><span>${esc(name)}</span><bdi dir="ltr">+${dial}</bdi></button>`
   ).join('')||'<p role="status">'+t('Ingen treff','No matches','موردی یافت نشد')+'</p>'
   list.scrollTop=0
 }
 list.onclick=e=>{
   const code=e.target.closest('button')?.dataset.country
   if(!code||!f.isConnected)return
   dialSet(f,code)
   clearGuestError(f,f.elements.phone)
   close()
   f.elements.phone.focus({preventScroll:true})
   f.elements.phone.scrollIntoView({block:'center',behavior:'instant'})
   fitContactField()
 }
 search.oninput=render
 search.onkeydown=e=>{if(e.key==='Enter'&&list.children.length===1)list.querySelector('button')?.click()}
 render()
 if(matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true})
}
function configurePhone(f,initial){
 const input=f.elements.phone,b=f.querySelector('.dial-button')
 dialSet(f,initial||'NO')
 // Accept autofill, + or 00 pasted numbers and the domestic notation.
 // Don't split a number as the user is still typing an international prefix.
 const split=()=>{
   const raw=compactPhone(input.value)
   if(!/^\+[1-9]\d{5,15}$/.test(raw))return
   const candidates=Object.keys(dialCodes).filter(c=>raw.startsWith('+'+dialCodes[c]))
   const code=[b.dataset.country,'NO','SE','DK','FI','GB','US','RU','AU',...candidates].find(c=>candidates.includes(c))
   if(code){
     dialSet(f,code)
     input.value=raw.slice(String(dialCodes[code]).length+1)
   }
 }
 input.oninput=e=>{if(!e.inputType||e.inputType==='insertFromPaste'||e.inputType==='insertReplacementText'||e.data?.length>1)split()}
 input.onchange=split
 input.onblur=split
 b.onclick=()=>dialPicker(f)
}
function phoneData(f,submitter){
 const guest=f.id==='guest'
 if(!guest&&!f.elements.sms?.checked)return {}
 let phone=compactPhone(f.elements.phone.value)
 if(guest){
   const cc=dialCodes[f.querySelector('.dial-button').dataset.country]
   if(cc===47&&/^47[49]\d{7}$/.test(phone))phone='+'+phone
   if(!phone.startsWith('+'))phone='+'+cc+phone
 }else if(/^\d{8}$/.test(phone))phone='+47'+phone
 if(!/^\+[1-9]\d{6,15}$/.test(phone)||phone.startsWith('+47')&&!/^\+47[49]\d{7}$/.test(phone))throw problem(t('Sjekk mobilnummeret og landskoden.','Check your mobile number and country code.','شماره همراه و کد کشور را بررسی کنید.'))
 if(!guest)return {phone,consent:true}
 const consent=service.sms&&submitter?.value==='updates'
 return {phone,consent:!!consent,...(!consent&&!site.sandbox?{webOnly:true}:{})}
}
const walletTestNote=()=>t(
 'Bruk testappen til Vipps. Ingen penger trekkes, og det lages ikke mat.',
 'Use the separate Vipps test app. No money moves and no food will be made.',
 'از برنامهٔ آزمایشی Vipps استفاده کنید. پولی برداشت و غذایی آماده نمی‌شود.')
const hasVippsTest=()=>service.siteTest&&service.paymentMethods?.includes('vipps')
const hasVippsSimulation=()=>service.siteTest&&service.paymentMethods?.includes('vipps-sim')&&!hasVippsTest()
const simulatedWalletLabel=()=>t('Vipps · simulert','Vipps · simulated','Vipps · شبیه‌سازی')
const cashPaymentName=()=>t('Kontant','Cash','نقدی')
// The method screen is local. Neither opening it nor changing the radio
// selection starts an order. The history entry never holds contact details.
let paymentDraft=null
// The D queue records real staff actions, but never promises a meal.
const numberOnly=o=>!!(site.sandbox||o.siteTest||o.demo)
const noPickup=()=>t('Ingen mat utleveres','No food pickup','غذا تحویل داده نمی‌شود')
const paymentName=method=>method==='cash'?cashPaymentName():method==='vipps'?'Vipps':t('Kort','Card','کارت')
function availableMethods(){
 const card=service.paymentMethods?.includes('stripe')??!!service.pk
 return [(hasVippsTest()||hasVippsSimulation())&&'vipps',service.cash&&!site.sandbox&&'cash',card&&'stripe'].filter(Boolean)
}
function paymentIcon(method){
 // Official Norwegian paymark, unmodified. https://brand.vippsmobilepay.com/document/139
 const art={vipps:'vipps-orange',cash:'kroner',stripe:'bank-card'}[method]
 return `<img class="method-icon ${method}" src="assets/${art}.svg" width="68" height="48" alt="" draggable="false">`
}
function methodScreen(f,v,amount,preferred){
 $('.basket-return')?.remove()
 const choices=availableMethods()
 const selected=choices.includes(preferred)?preferred:choices.length===1?choices[0]:null
 const option=(value,hint)=>{
   const on=choices.includes(value)
   return `<label class="method-choice${on?'':' unavailable'}">
     ${paymentIcon(value)}
     <span class="method-copy"><b dir="auto">${paymentName(value)}</b><small>${on?hint:t('Ikke tilgjengelig','Unavailable','در دسترس نیست')}</small></span>
     <input type="radio" name="payment" value="${value}" ${selected===value?'checked':''} ${on?'required':'disabled data-unavailable'}>
   </label>`
 }
 const qty=cart.reduce((sum,i)=>sum+i.qty,0)
 const caption=qty===1?t('rett','item','غذا'):t('retter','items','غذا')
 const back=$('.reviewback'),page=$('.reviewpage'),heading=page.querySelector('h1')
 back.href='#checkout'
 back.querySelector('span').textContent=t('Tilbake','Back','بازگشت')
 back.onclick=e=>{
   e.preventDefault()
   if(submitting||pending)return
   if(history.state?.cocoPay)history.back()
   else replaceGuestView('checkout')
 }
 heading.textContent=checkoutTitle()
 page.classList.add('choosing-method')
 page.querySelector('.cartsummary').hidden=true
 f.querySelector('.guest-contact').hidden=true
 f.querySelectorAll('.guest-contact [type=submit]').forEach(b=>b.disabled=true)
 f.querySelector('.err').textContent=''
 const panel=f.querySelector('.payment-step')
 panel.innerHTML=`<div class="pay-summary">
   <div class="pay-art" aria-hidden="true">${miniature(v.id)}</div>
   <div><bdi>${esc(v.name)}</bdi><small>${qty} ${caption}</small></div>
   <strong dir="auto">${money(amount)}</strong></div>
   <fieldset class="checkout-methods"><legend>${t('Velg betalingsmåte','Choose payment method','روش پرداخت را انتخاب کنید')}</legend>
     ${option('vipps',hasVippsSimulation()?t('Bekreft her','Confirm here','تأیید در همین صفحه'):t('På mobilen','On your phone','با موبایل'))}
     ${option('cash',t('Ved kassen','At the counter','پای صندوق'))}
     ${option('stripe',service.googlePay?t('Kort eller Google Pay','Card or Google Pay','کارت یا Google Pay'):t('Bankkort eller kredittkort','Debit or credit card','کارت بانکی یا اعتباری'))}
   </fieldset>
   ${service.siteTest?noChargeLine():''}
   <button type="submit" class="paybtn wide method-submit" id="confirm-method" disabled><span></span>${ic('arrow')}</button>`
 panel.hidden=false
 const submit=panel.querySelector('#confirm-method')
 const update=()=>{
   const method=f.elements.payment.value
   submit.disabled=!choices.includes(method)
   submit.querySelector('span').textContent=!method?t('Velg betalingsmåte','Select a method','انتخاب روش پرداخت'):
     method==='cash'?t('Få nummer ved kassen','Get counter number','دریافت شماره صندوق'):
     method==='vipps'&&hasVippsSimulation()?t('Bekreft med Vipps','Confirm with Vipps','تأیید با Vipps'):
     method==='vipps'?t('Fortsett med Vipps','Continue with Vipps','ادامه با Vipps'):
     service.siteTest&&!service.googlePay?t('Bekreft bestilling','Confirm order','تأیید سفارش'):
     t('Fortsett med kort','Continue to card','ادامه با کارت')
 }
 panel.onchange=update
 update()
 heading.focus({preventScroll:true})
 scrollTo({top:0,behavior:'instant'})
}
const noChargeLine=()=>`<div class="collection-terms"><span>${t('Belastes nå','Charge now','پرداخت کنونی')} <bdi>${money(0)}</bdi></span><span>${noPickup()}</span></div>`
function resetMethodView(){
 const page=$('.choosing-method')
 if(!page)return
 page.classList.remove('choosing-method')
 page.querySelector('.cartsummary').hidden=false
 const back=$('.reviewback')
 back.onclick=null
 back.href='#home'
 back.querySelector('span').textContent=t('Hjem','Home','خانه')
}
let nextWalletRead=0,walletReading=false
function safeWalletUrl(v){
 try{
  const url=new URL(v)
  return url.protocol==='https:'&&['pay-mt.vipps.no','pay-mt.mobilepay.dk','pay-mt.mobilepay.fi'].includes(url.hostname)&&
    !(url.port||url.username||url.password)&&!/[\s\\]/.test(v)
 }catch{return false}
}
function showWallet(box,r){
 if(!safeWalletUrl(r.redirectUrl)||!/^coco-test-[a-f0-9-]{36}$/.test(r.reference)||
   pending.reference&&pending.reference!==r.reference)return pendingUI()
 if(!pending.reference&&!setPending({...pending,payment:'vipps',reference:r.reference}))return pendingUI()
 if(box.querySelector('.wallet-launch')?.getAttribute('href')===r.redirectUrl)return
 nextWalletRead=Date.now()+5000
 box.innerHTML=`<section class="test-payment wallet-step">
   <div class="wallet-heading"><bdi dir="ltr">Vipps</bdi><strong>${money(pending.cents/100)}</strong></div>
   ${noChargeLine()}
   <a class="paybtn wide wallet-launch" href="${esc(r.redirectUrl)}" rel="noreferrer">${t('Åpne Vipps','Open Vipps','باز کردن Vipps')}${ic('arrow')}</a>
   <p class="wallet-status" role="status">${t('Venter på godkjenning. Kom tilbake hit etterpå.','Waiting for approval. Return here when done.','در انتظار تأیید. سپس به اینجا برگردید.')}</p>
   ${button('resume',t('Sjekk status','Check status','بررسی وضعیت'),'btn full')}
   ${button('abandon',t('Avbryt og endre bestillingen','Cancel and edit order','لغو و ویرایش سفارش'),'addmore')}
 </section>`
 const token=pending.token
 const link=box.querySelector('.wallet-launch')
 link.addEventListener('click',event=>{
   if(get('pending',null)?.token!==token||pending?.token!==token||submitting||!navigator.onLine){
     event.preventDefault()
     if(!navigator.onLine)say(t('Du er frakoblet','You are offline','اتصال به اینترنت قطع است'))
     else queueGuestSync()
   }
 })
 link.scrollIntoView({block:'nearest'})
}
async function pollWallet(){
 if(walletReading||submitting||Date.now()<nextWalletRead||!navigator.onLine)return
 const token=pending?.token
 walletReading=true
 try{
   const r=await rpc('resume',{token})
   if(active==='checkout'&&pending?.token===token&&!submitting&&
      (r.state!=='pending'||r.cancelling||!$('.wallet-launch')))await renderPayment(r,token)
   nextWalletRead=Date.now()+2000
 }catch{
   nextWalletRead=Date.now()+5000
   const status=$('.wallet-status')
   if(status)status.textContent=t('Venter på svar fra Vipps. Vi sjekker igjen.','Waiting for Vipps. We’ll check again.','در انتظار پاسخ Vipps. دوباره بررسی می‌کنیم.')
 }finally{walletReading=false}
}
function pendingRecovery(){
 // A missing network answer is not proof a payment failed. Keep the private
 // checkout attempt until the server confirms its state, including on return.
 online=false
 if(pending?.payment==='cash'&&pending.pickup){
   app.innerHTML=`<section id="unverified-payment" class="checkoutbox reviewpage"><div id="paymentbody"></div></section>`
   return cashView($('#paymentbody'),'offline')
 }
 app.innerHTML=`<section class="receipt" id="unverified-payment">
  ${logo()}<h2>${t('Sjekker betalingen','Checking payment','در حال بررسی پرداخت')}</h2>
  <p role="status">${t('Vi mangler forbindelse. Vi sjekker igjen når du er på nett. Ikke betal på nytt.',
   'We lost the connection. We’ll check again when you’re online. Don’t pay again.',
   'اتصال قطع شده است. پس از اتصال دوباره وضعیت را بررسی می‌کنیم. دوباره پرداخت نکنید.')}</p>
  ${button('retry',t('Sjekk status','Check status','بررسی وضعیت'),'btn dark full')}</section>`
}
function walletReturn(){
 const ref=new URL(location.href).searchParams.get('vipps_return')
 if(!ref)return
 const known=pending?.payment==='vipps'&&pending.reference===ref
 const completed=[receipt,...recentTickets(receipt)].find(o=>o?.payment==='vipps'&&o.reference===ref)
 if(completed&&!known){receipt=completed;saveTicket(completed)}
 history.replaceState(null,'',location.pathname+(known?'#checkout':completed?'#order':'#vipps-return'))
}
function walletDifferentDevice(){
 app.innerHTML=nav()+`<section class="receipt"><h1>Vipps</h1><p role="status">${t(
  'Åpne nettleseren der du startet bestillingen, eller bruk lenken i SMS-en. Sjekk status før du prøver å betale igjen.',
  'Return to the browser where you started the order or use the link in the text message. Check its status before trying to pay again.',
  'به مرورگری برگردید که سفارش را از آن شروع کردید یا از پیوند پیامک استفاده کنید. قبل از پرداخت دوباره وضعیت را بررسی کنید.')}</p>
  <a href="#market" class="btn dark">${menuWord()}</a></section>`
}
function guestActions(){
 return `<button type="submit" class="paybtn wide" value="${service.sms?'updates':'web'}"><span class="guest-label">${t('Fortsett til betaling','Continue to payment','ادامه برای پرداخت')}</span>${ic('arrow')}</button>
 ${service.sms&&!site.sandbox?`<button type="submit" class="web-only" value="web">${t('Fortsett uten SMS','Continue without texts','ادامه بدون پیامک')}</button>`:''}`
}
function lockGuest(f,locked){
 for(const b of f.querySelectorAll('button[type=submit],input[name=payment]')){
   b.disabled=locked||b.hasAttribute('data-unavailable')||!!b.closest('[hidden]')||b.id==='confirm-method'&&!f.elements.payment?.value
 }
}
function phoneToggle(f){
 if(f.elements.sms)f.elements.sms.onchange=()=>{$('#phonechoice').hidden=!f.elements.sms.checked;f.elements.phone.required=f.elements.sms.checked}
}
function paymentError(e){
 if(e.message==='vippsOff')return t('Vipps er utilgjengelig. Velg en annen betalingsmåte.','Vipps is unavailable. Choose a different payment method.','Vipps در دسترس نیست. روش دیگری را انتخاب کنید.')
 if(e.friendly)return e.friendly
 if(e.message==='sms_unavailable'||e.message==='sms_limit')return t('SMS er utilgjengelig. Fortsett uten SMS for å følge bestillingen her.','Texts are unavailable. Continue without texts to track your order here.','پیامک در دسترس نیست. برای پیگیری آنلاین، بدون پیامک ادامه دهید.')
 if(e.message==='limit')return t('For mange forsøk. Vent litt og prøv igjen.','Too many attempts. Wait a little and try again.','دفعات تلاش زیاد است. کمی صبر کنید و دوباره امتحان کنید.')
 if(e.message==='mode')return t('Kassen er endret. Last siden på nytt.','Checkout has changed. Reload this page.','صفحه پرداخت تغییر کرده است. صفحه را دوباره بارگیری کنید.')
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
 if(!put('pending',p))return false
 pending=p
 return true
}
let stripeLoading
function stripeSDK(){
 if(window.Stripe)return Promise.resolve()
 if(stripeLoading)return stripeLoading
 stripeLoading=new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   const timer=setTimeout(failed,10000)
   function failed(){
     clearTimeout(timer)
     script.onload=script.onerror=null
     script.remove()
     stripeLoading=null
     reject(Error('Stripe unavailable'))
   }
   script.src='https://js.stripe.com/v3/'
   script.onload=()=>{if(!window.Stripe)return failed();clearTimeout(timer);resolve()}
   script.onerror=failed
   document.head.append(script)
 })
 return stripeLoading
}
const testLabel=()=>t('Testbestilling','Test order','سفارش آزمایشی')
const testNotice=()=>t('Test via Stripe. Ingen penger trekkes, og det lages ikke mat.','Stripe test. No money moves and no food will be made.','پرداخت آزمایشی با Stripe. پولی برداشت و غذایی آماده نمی‌شود.')
const demoName=()=>t('Demoordre','Demo order','سفارش نمایشی')
const demoNotice=()=>t('Ingen betaling. Bestillingen vises på demokjøkkenet. Det lages ikke mat.','No payment. Your order goes to the demo kitchen. No food will be made.','پرداختی انجام نمی‌شود. سفارش به آشپزخانهٔ نمایشی می‌رود و غذایی تهیه نمی‌شود.')
const reviewTotal=()=>t('Totalt','Total','جمع')
const confirmLabel=()=>t('Bekreft bestilling','Confirm order','تأیید سفارش')
const canDemo=id=>service.demoOrders===true&&service.demo&&!service.online&&online&&navigator.onLine&&!service.cached&&previewMenu(id)&&cart.length&&cart.every(i=>i.truck===id&&!blocked(i))
let reviewRequest=0
// Payment can outlive the page or the menu that priced it. Only describe
// the customer's saved selection. Changing an extra later cannot relabel it.
function submittedLines(d){
 try{
   const rows=JSON.parse(d.bag)
   if(!Array.isArray(rows)||!rows.length||rows.some(i=>i.truck!==d.truck)||
     rows.reduce((sum,i)=>sum+i.unit*i.qty*100,0)!==d.cents)return ''
   const lines=rows.map(i=>{
     const [,,truck,omit,extras]=JSON.parse(i.version)
     if(truck!==i.truck)throw Error('changed')
     const choices=[...i.omit.map(k=>exclude()+' '+optionName(omit[k])),
       ...i.extras.map(k=>'+ '+optionName(extras[k].name)),i.note].filter(Boolean)
     return `<div class="submitted-line"><div class="row"><b>${esc(i.qty)} × <bdi>${esc(i.title)}</bdi></b>
       <strong>${money(i.unit*i.qty)}</strong></div>
       ${choices.length?'<small>'+choices.map(esc).join(' · ')+'</small>':''}</div>`
   }).join('')
   // Long group orders stay readable without pushing payment off screen.
   const fold=d.payment!=='cash'&&(rows.length>1||rows.some(i=>(i.title?.length||0)+(i.note?.length||0)>65||i.omit.length+i.extras.length>3))
   return fold?`<details class="ticket-details submitted-items"><summary>${orderCopy()} ${ic('down',17)}</summary>${lines}</details>`:
     `<div class="submitted-items">${lines}</div>`
 }catch{return ''}
}
function lockReview(){
 const lines=$('.review-items')
 if(!pending||!lines)return
 // Basket shortcuts outside the item list must lock with the submitted
 // selection. Edits become available again after an explicit cancellation.
 $('.reviewtruck .addmore')?.remove()
 stopContactShortcut()
 lines.outerHTML=submittedLines(pending)
 $('.cartsummary')?.removeAttribute('inert')
 if(!pending.demo)$('.reviewpage h1').textContent=checkoutTitle()
}
// Keep nearby pickups together when the guest orders from another truck.
// Only the small pickup references are kept, never contact or order details.
const recentTickets=saved=>{
 const entries=[saved,...(Array.isArray(saved?.others)?saved.others:[])]
 const seen=new Set()
 const cutoff=Date.now()-4*3600e3
 return entries.filter(r=>{
   if(!r?.point||!Number.isInteger(r.num)||!(/^[\da-f-]{36}$/i.test(r.token))||
     !(Date.parse(r.point.paid)>cutoff)||seen.has(r.token))return false
   seen.add(r.token)
   return true
 }).map(({token,num,demo,siteTest,point,payment,reference})=>({token,num,demo:!!demo,...(siteTest?{siteTest:true,...(payment==='vipps'?{payment,reference}:payment==='cash'?{payment}:{})}:{}),point:{truck:point.truck,location:point.location,paid:point.paid,
   ...(Number.isFinite(point.removedAt)?{removedAt:point.removedAt}:{})}}))
}
function saveTicket(ticket){
 const next={...ticket}
 delete next.others
 if(!site.sandbox){
   const others=recentTickets(get('receipt',null)).filter(r=>r.token!==ticket.token).slice(0,7)
   if(others.length)next.others=others
 }
 return put('receipt',next)
}
// Another tab owns the newest purchase. A corrected handover or a
// removal in this tab must update only its own pickup reference.
function refreshOtherTicket(saved,ticket,restored){
 if(site.sandbox||!saved?.token)return
 const [entry]=recentTickets(ticket)
 if(!entry)return
 const others=recentTickets(saved).filter(r=>r.token!==saved.token).slice(0,7)
 const i=others.findIndex(r=>r.token===entry.token)
 if(i<0){
   if(!restored||others.length===7)return
   others.push(entry)
 }else{
   if(JSON.stringify(others[i])===JSON.stringify(entry))return
   others[i]=entry
 }
 put('receipt',{...saved,others})
}
function forgetTicket(token){
 const saved=get('receipt',null)
 if(!saved)return
 const rest=recentTickets(saved).filter(o=>o.token!==token)
 if(saved.token===token){
   const [next,...others]=rest
   if(next&&others.length)next.others=others
   put('receipt',next||null)
 }else if(Array.isArray(saved.others)&&saved.others.some(o=>o?.token===token)){
   saved.others=rest.filter(o=>o.token!==saved.token)
   put('receipt',saved)
 }
}
let ticketChoices=[]
function showOtherTickets(){
 const box=$('.other-tickets')
 if(!box||site.sandbox)return
 const entries=recentTickets(get('receipt',null)).filter(o=>o.token!==receipt?.token)
 if(box.childElementCount&&entries.length===ticketChoices.length&&entries.every((o,i)=>o.token===ticketChoices[i]?.token))return
 ticketChoices=entries
 box.innerHTML=entries.length?`<b>${t('Andre bestillinger','Other orders','سفارش‌های دیگر')}</b>`+entries.map((o,k)=>
  button('watch:'+k,`<strong dir="ltr">${pickupCode(o)}</strong> <bdi>${esc(o.point.truck)}</bdi>${ic('arrow',18)}`,'other-ticket')
 ).join(''):''
}
function watchTicket(index){
 const id=ticketChoices[index]?.token
 const target=recentTickets(get('receipt',null)).find(o=>o.token===id)
 if(active!=='order')return
 if(!target)return showOtherTickets()
 receipt=target
 saveTicket(target)
 return route()
}
// Keep the recovery token until we can save the confirmed ticket. A
// second tab may have already started a different basket.
function saveConfirmed(d,ticket){
 if(get('pending',null)?.token!==d.token)return
 receipt=ticket
 const saved=savedBasket()
 const same=JSON.stringify(saved)===d.bag
 if(same&&!put('cart',[]))return
 cart=same?[]:saved
 updateBasket(false)
 if(saveTicket(ticket))setPending(null)
}
// The same basket can run from one line to a festival group order. Keep the
// original menu link and only offer a shortcut when the contact form is below
// the viewport. It scrolls within review and cannot submit or select payment.
let contactObserver
function stopContactShortcut(){
 contactObserver?.disconnect()
 contactObserver=null
 $('.jump-contact')?.remove()
}
function reviewContactShortcut(f,amount){
 const page=f.closest('.reviewpage')
 if(!page||cart.length<2||!window.IntersectionObserver||page.classList.contains('choosing-method'))return
 const link=document.createElement('button')
 link.type='button'
 link.className='jump-contact'
 link.hidden=true
 link.innerHTML=`<span>${t('Til kontaktinfo','Contact details','اطلاعات تماس')}${ic('down',18)}</span><bdi>${money(amount)}</bdi>`
 // Put the shortcut before the long list in the keyboard reading order.
 page.querySelector('h1').after(link)
 link.onclick=()=>{
   link.hidden=true
   f.scrollIntoView({block:'start',behavior:'instant'})
   const target=!f.elements.name.value.trim()?f.elements.name:!f.elements.phone.value.trim()?f.elements.phone:f.querySelector('[type=submit]')
   target?.focus({preventScroll:true})
 }
 contactObserver=new IntersectionObserver(([entry])=>{
   link.hidden=!entry.rootBounds||entry.boundingClientRect.top<=entry.rootBounds.bottom||!f.isConnected
 },{rootMargin:'0px 0px 85px'})
 contactObserver.observe(f)
}
function guestFieldError(f,field,message){
 clearGuestError(f)
 const err=f.querySelector('.err')
 const target=f.elements[field]
 err.id='contact-error'
 const row=target.closest('label,.international-number')
 if(row)row.after(err)
 target.setAttribute('aria-invalid','true')
 target.setAttribute('aria-describedby',err.id)
 err.textContent=message
 target.focus({preventScroll:true})
 target.scrollIntoView({block:'center',behavior:'instant'})
}
function clearGuestError(f,changed){
 const err=f.querySelector('.err')
 // Editing a different field cannot resolve this validation error.
 if(changed&&err.id==='contact-error'&&changed.getAttribute('aria-describedby')!==err.id)return
 err.textContent=''
 if(!err.id)return
 for(const input of f.querySelectorAll('[aria-describedby="contact-error"]')){
   input.removeAttribute('aria-invalid')
   input.removeAttribute('aria-describedby')
 }
 err.removeAttribute('id')
 f.append(err)
}
async function checkoutView(update=''){
 stopContactShortcut()
 const request=++reviewRequest
 rememberGuest()
 pending=get('pending',null)
 // Revalidate on history navigation. A refresh, a new menu revision or
 // another tab editing the bag always sends the visitor back to review.
 if(location.hash==='#checkout-pay'&&(!paymentDraft||pending||!guestDraft||guestDraft.id!==cart[0]?.truck||
    paymentDraft.bag!==JSON.stringify(cart)||paymentDraft.rev!==rev||!canCheckout(cart[0]?.truck))){
   paymentDraft=null
   history.replaceState({reviewTruck:cart[0]?.truck},'','#checkout')
 }
 if(!pending&&!cart.length&&!removedLine)return replaceGuestView(history.state?.reviewTruck?'menu-'+history.state.reviewTruck:receipt?.token?'order':'market')
 const id=pending?.truck||cart[0]?.truck||removedLine.item.truck,v=truckBy(id)
 const issue=basketProblem(cart)
 const eligible=!issue&&canCheckout(id),demo=pending?pending.demo:!eligible&&previewMenu(id)
 const label=v?.name||pending?.label||id
 const offline=!online||service.cached||!navigator.onLine
 const link=!pending?`#menu-${encodeURIComponent(id)}`:'#home'
 const top=`<header class="reviewhead">
   <a class="reviewback" href="${link}">${ic('prev',20)} <span>${pending?t('Hjem','Home','خانه'):menuWord()}</span></a>
   ${cocoMark()}${langSelect()}</header>`
 if(!pending&&!cart.length){
   app.innerHTML=top+`<section class="checkoutbox reviewpage"><h1>${orderCopy()}</h1>
      <div class="cartsummary empty-review">${emptyBasket()}<p class="basket-warning" role="alert"></p></div></section>`
   return
 }
 const review=$('.reviewpage'),canPatch=update&&!pending&&review?.querySelector('.review-items')
 if(canPatch){
   $('.basket-return')?.remove()
   if(update!=='count'||!patchCounts(review)){
     review.querySelector('.review-items').innerHTML=cartRows(true)
     review.querySelector('.sumline b:last-child').textContent=money(total())
   }
   review.querySelector('.basket-warning').textContent=issue
   review.querySelector('.taxline')?.remove()
 }else app.innerHTML=top+`<section class="checkoutbox reviewpage">
 <h1 tabindex="-1">${pending&&!pending.demo?checkoutTitle():orderCopy()}</h1>
 <div class="cartsummary"><div class="reviewtruck">${ic('pin',22)}<div><bdi>${esc(label)}</bdi>
 ${demo||service.siteTest?'':`<small>${esc(pending?.location||v?.location||t('Henting ved vognen','Pickup at the truck','تحویل از ماشین'))}</small>`}</div>
 </div>
 ${pending?submittedLines(pending):`<div class="review-items">${cartRows(true)}</div>`}
 <p class="basket-warning" role="alert">${issue}</p>
 <div class="row sumline" aria-live="polite"><b>${reviewTotal()}</b><b>${money(pending?pending.cents/100:total())}</b></div></div>
 <div id="paymentbody"></div></section>`
 const box=$('#paymentbody')
 if(pending)return pending.demo?checkDemoOrder():settle()
 const head=$('.reviewtruck'),more=$('.review-items .addmore')
 if(more||cart.length>=maxLines())head.querySelector('.addmore')?.remove()
 if(more)head.append(more)
 if(issue){box.replaceChildren();return}
 if(!eligible){
  const changed=cart.some(blocked)
  if(canDemo(id)){
   if(canPatch&&box.querySelector('.reviewfooter strong')){
     box.querySelector('.reviewfooter strong').textContent=money(total())
     return
   }
   box.innerHTML=`${noChargeLine()}
     <div class="reviewfooter">${button('confirmDemo',`<span>${confirmLabel()}</span><strong>${money(total())}</strong> ${ic('arrow',20)}`,'paybtn wide')}</div>`
   return
  }
  const notice=offline?t('Frakoblet · kurven er lagret','Offline · your basket is saved','آفلاین · سبد خرید ذخیره شد'):
   changed?t('Sjekk de merkede rettene før du fortsetter.','Review the marked items before continuing.','پیش از ادامه، موارد مشخص‌شده را بررسی کنید.'):
   demo?t('Bestilling er stengt.','Ordering is closed.','سفارش بسته است.'):unavailableText()
  box.innerHTML=`<p role="status" class="closednote${offline?' offline-menu':''}">${notice}</p>${offline?button('retry',t('Prøv igjen','Retry','تلاش دوباره'),'btn dark'):''}`
  return
 }
 const selection={rev,items:orderItems(cart),truck:id,cents:Math.round(total()*100)}
 const bag=JSON.stringify(cart)
 const previousForm=box.querySelector('#guest')
 if(previousForm){
   previousForm.onsubmit=e=>e.preventDefault()
   lockGuest(previousForm,true)
   previousForm.setAttribute('aria-busy','true')
   previousForm.querySelector('.err').textContent=''
 }else box.innerHTML=`<p role="status">${t('Sjekker pris og meny …','Checking price and availability…','در حال بررسی قیمت و منو…')}</p>`
 const currentReview=()=>box.isConnected&&active==='checkout'&&request===reviewRequest&&!pending
 // Price only the last value in a burst of taps. A slow reply from a
 // previous quantity cannot re-enable payment or replace typed details.
 if(update)await new Promise(resolve=>setTimeout(resolve,180))
 if(!currentReview())return
 let quote
 try{
   quote=await rpc('quote',selection)
   if(quote.cents!==selection.cents)throw Error('changed')
 }catch(e){
   if(!currentReview())return
   rememberGuest()
   catalogUpdatedAt=0
   box.innerHTML=`<p role="alert" class="closednote">${esc(paymentError(e))}</p>${button('retry',t('Prøv igjen','Retry','تلاش دوباره'),'btn dark')} <a class="textlink" href="#menu-${id}">${menuWord()}</a>`
   return
 }
 if(!currentReview())return
 if(bag!==JSON.stringify(cart)||bag!==JSON.stringify(savedBasket()))return syncGuest()
 $('.cartsummary .sumline b:last-child').textContent=money(quote.cents/100)
 if(Number.isInteger(quote.vatCents))$('.cartsummary').insertAdjacentHTML('beforeend',`<small class="taxline">${t('Herav mva.','Includes VAT','شامل مالیات')} ${money(quote.vatCents/100)}</small>`)
 if(!previousForm)box.innerHTML=`<form id="guest" data-truck="${esc(id)}"><div class="guest-contact">${site.sandbox?'<p class="test-instruction">'+testOrderCopy()+'</p>':''}${field(t('Fornavn','First name','نام'),'name','text','',true,'maxlength="40" autocomplete="given-name" enterkeyhint="next"')}
 <label for="guest-mobile">${t('Mobilnummer','Mobile number','شماره همراه')}</label>
 <div class="international-number" dir="ltr">
   <button type="button" class="dial-button" aria-haspopup="dialog"></button>
   <input id="guest-mobile" type="tel" name="phone" required autocomplete="tel" dir="ltr" inputmode="tel" maxlength="38">
 </div>
 ${privacyNotice()}
 ${guestActions()}</div>
 <div class="payment-step" hidden></div>
 <div role="alert" class="err"></div>
 </form>`
 const f=$('#guest')
 f.oninput=e=>clearGuestError(f,e.target)
 f.onfocusin=fitContactField
 clearGuestError(f)
 if(!previousForm)configurePhone(f,guestDraft?.id===id?guestDraft.country:null)
 f.removeAttribute('aria-busy')
 lockGuest(f,false)
 if(!previousForm&&guestDraft?.id===id){
   f.elements.name.value=guestDraft.name
   f.elements.phone.value=guestDraft.phone
 }
 if(location.hash==='#checkout-pay'&&paymentDraft)methodScreen(f,v,quote.cents/100,guestDraft?.payment)
 else reviewContactShortcut(f,quote.cents/100)
 f.onsubmit=async e=>{
  e.preventDefault()
  if(submitting||!currentReview())return
  if(!navigator.onLine||service.cached)return savedReview()
  if(get('pending',null)||JSON.stringify(savedBasket())!==bag||bag!==JSON.stringify(cart)){
    cart=savedBasket();return route()
  }
  let waitingForSetup=false
  try{
    const name=f.elements.name.value.trim()
    if(!/\p{L}/u.test(name))return guestFieldError(f,'name',paymentError(Error('name')))
    const choosing=!f.querySelector('.payment-step').hidden
    let contact
    try{contact=phoneData(f,choosing?{value:paymentDraft?.updates?'updates':'web'}:e.submitter)}
    catch(e){
      if(choosing)throw Error('phone')
      return guestFieldError(f,'phone',paymentError(e))
    }
    if(!site.sandbox&&!choosing){
      const preferred=guestDraft?.payment
      rememberGuest()
      paymentDraft={bag,rev,updates:contact.consent}
      stopContactShortcut()
      history.pushState({reviewTruck:id,cocoPay:true},'','#checkout-pay')
      methodScreen(f,v,quote.cents/100,preferred)
      return
    }
    if(choosing&&(e.submitter?.id!=='confirm-method'||paymentDraft?.bag!==bag||
       location.hash!=='#checkout-pay'||paymentDraft.rev!==rev||!availableMethods().includes(f.elements.payment.value)))return
    const data={token:cart[0].attempt||uid(),...selection,...contact,name,lang,...(service.siteTest?{siteTest:true}:{})}
    if(choosing)data.payment=f.elements.payment.value==='vipps'&&hasVippsSimulation()?'vipps-sim':f.elements.payment.value
    if(!setPending({token:data.token,truck:id,label:v.name,location:v.location,cents:data.cents,bag:JSON.stringify(cart),payment:data.payment||'stripe',...(service.siteTest?{siteTest:true}:{})})){
      pending=null;throw problem(t('Tillat lagring for å sikre kvitteringen.','Allow storage to keep your receipt.','ذخیره‌سازی را برای نگهداری رسید فعال کنید.'))
    }
    removedLine=null
    submitting=true;lockGuest(f,true)
    $('.cartsummary')?.setAttribute('inert','')
    waitingForSetup=true
    const r=await rpc('checkout',data)
    waitingForSetup=false
    if(active!=='checkout'||pending?.token!==data.token)return
    guestDraft=null;paymentDraft=null
    resetMethodView()
    // This is the explicit confirmation tap, never a resume or page load.
    // A supported wallet still needs its own native confirmation sheet.
    if(data.payment==='stripe'&&data.siteTest&&r.testCard===true&&!service.googlePay&&
       !r.googlePay&&r.state==='pending'&&get('pending',null)?.token===data.token){
      pendingUI()
      try{await renderPayment(await rpc('confirmTest',{token:data.token,siteTest:true}),data.token)}
      catch{if(active==='checkout'&&pending?.token===data.token)pendingUI()}
    }else await renderPayment(r,data.token)
  }catch(e){
    if(['changed','closed','name','phone','consent','vat','unavailable','invalid','selection','used','sms_unavailable','sms_limit','limit','mode','size','vippsOff'].includes(e.message))setPending(null)
    if(!box.isConnected)return
    if(pending){resetMethodView();pendingUI(waitingForSetup)}
    else{
      $('.cartsummary')?.removeAttribute('inert')
      if(['changed','closed','unavailable','vat','vippsOff'].includes(e.message)||
         !f.querySelector('.payment-step').hidden&&['sms_limit','sms_unavailable','phone','name'].includes(e.message)){
        paymentDraft=null
        catalogUpdatedAt=0
        say(paymentError(e))
        return route(true)
      }
      if(e.message==='mode')catalogUpdatedAt=0
      f.querySelector('.err').textContent=paymentError(e)
      f.querySelector('.err').scrollIntoView({block:'nearest'})
    }
  }finally{lockGuest(f,false);submitting=false}
 }
}
function demoDone(d,o){
 if(!o?.demo||!Number.isSafeInteger(o.pickup)||o.pickup<=0)throw Error('network')
 if(get('pending',null)?.token!==d.token)return syncGuest()
 const next={token:d.token,num:o.pickup,demo:true,point:{truck:o.truckName,location:o.location,paid:o.created}}
 saveConfirmed(d,next)
 if(active==='checkout')return replaceGuestView('order')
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
    box.innerHTML=`<p role="status">${t('Vi finner ikke bestillingen ennå. Du kan prøve igjen uten å få to ordrer.','We haven’t found this order yet. You can retry without creating a duplicate.','سفارش هنوز پیدا نشده است. می‌توانید بدون ثبت سفارش تکراری دوباره تلاش کنید.')}</p>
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
   if(!id||!canEditBasket()||!canDemo(id)||basketProblem(cart))return route()
   const bag=JSON.stringify(cart)
   if(bag!==JSON.stringify(savedBasket()))return syncGuest()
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
 lockReview()
 try{
   removedLine=null
   const items=orderItems(JSON.parse(d.bag))
   const o=await rpc('demoOrder',{token:d.token,truck:d.truck,cents:d.cents,rev:d.rev,items})
   return demoDone(d,o)
 }catch(e){
   if(d.token!==pending?.token)return
   if(['changed','closed','invalid','unavailable','size','limit','expired'].includes(e.message)){
     setPending(null)
     catalogUpdatedAt=0
     if(active==='checkout'){
       await route()
        say(['size','limit'].includes(e.message)?t('Kjøkkenet har fullt opp. Prøv igjen senere.','The kitchen is full. Try again later.','ظرفیت آشپزخانه تکمیل است. بعداً دوباره امتحان کنید.'):paymentError(e))
     }
   }else demoRecheck(d.token)
 }finally{submitting=false}
}
const expressSlot=()=>`<div class="express-slot" aria-busy="true" inert>
 <div class="express-native" dir="ltr"></div>
 <div class="express-wait" role="status">${t('Sjekker betalingsvalg …','Checking payment options…','در حال بررسی روش‌های پرداخت…')}</div>
 <div class="express-or">${t('eller','or','یا')}</div></div>`
let stopExpress
function clearExpress(){
 const cleanup=stopExpress
 stopExpress=null
 cleanup?.()
}
// The staff device check uses the very same options, but never attaches
// payment handlers. Stripe checks the browser and domain for each mount.
async function testWalletElements(wallet){
 if(!window.isSecureContext||!/^pk_test_[a-zA-Z0-9]+$/.test(wallet?.pk)||wallet.currency!=='nok'||
    !Number.isSafeInteger(wallet.amount)||wallet.amount<=0)throw Error('wallet')
 await stripeSDK()
 const client=Stripe(wallet.pk,{locale:lang==='nb'?'nb':'en'})
 const elements=client.elements({mode:'payment',amount:wallet.amount,currency:'nok',captureMethod:'manual',
   paymentMethodTypes:['card'],appearance:{variables:{borderRadius:'16px'}}})
 return {client,elements}
}
function googlePayElement(elements){
 return elements.create('expressCheckout',{
   buttonHeight:54,buttonTheme:{googlePay:'black'},buttonType:{googlePay:'pay'},
   paymentMethods:{googlePay:'always',applePay:'never',link:'never',amazonPay:'never',paypal:'never',klarna:'never'}
 })
}
function watchGooglePay(element,notify){
 // Current Stripe.js reports eligibility separately, sometimes before ready.
 // Keep the ready response for older cached Stripe.js versions.
 let reported=false
 element.on('availablepaymentmethodschange',event=>{
   reported=true
   notify(event?.paymentMethods?.googlePay?.available===true)
 })
 element.on('ready',event=>{
   if(!reported&&event?.availablePaymentMethods!==undefined)notify(event.availablePaymentMethods?.googlePay===true)
 })
}
// Stripe supplies and localizes the actual button. A missing SDK, unsupported
// browser or unavailable wallet must leave the ordinary card route usable.
async function mountGooglePay(box,token,{wallet,client,elements}){
 const slot=box.querySelector('.express-slot')
 if(!slot)return
 const test=!!wallet
 const primary=box.querySelector('.paybtn'),edit=box.querySelector('[data-do=abandon]')
 const err=box.querySelector('.err')
 const current=()=>slot.isConnected&&active==='checkout'&&pending?.token===token&&get('pending',null)?.token===token
 const unavailable=()=>t('Google Pay ble ikke fullført. Prøv igjen eller bruk kort.','Google Pay didn’t complete. Try again or use the card.','پرداخت Google Pay انجام نشد. دوباره تلاش کنید یا از کارت استفاده کنید.')
 let element,closed=false,open=false,confirming=false,ready=false,delay,unavailableTimer
 const closeSheet=()=>{
   open=false
   if(current()){
     primary.inert=false
     if(edit)edit.inert=false
   }
 }
 function cleanup(){
   if(closed)return
   closed=true
   clearTimeout(timer);clearTimeout(delay);clearTimeout(unavailableTimer)
   closeSheet()
   try{element?.destroy()}catch{}
   slot.remove()
 }
 const timer=setTimeout(cleanup,11500)
 stopExpress=cleanup
 try{
   if(test){
     const offering=await testWalletElements(wallet)
     if(closed||!current())return cleanup()
     client=offering.client
     elements=offering.elements
   }
   element=googlePayElement(elements)
   element.on('loaderror',()=>{if(!confirming)cleanup()})
   watchGooglePay(element,available=>{
     if(closed||confirming||open)return
     if(!current())return cleanup()
     clearTimeout(unavailableTimer)
     if(!available){
       clearTimeout(delay)
       slot.inert=true
       ready=false
       unavailableTimer=setTimeout(cleanup,500)
       return
     }
     if(ready)return
     clearTimeout(timer)
     ready=true
     slot.setAttribute('aria-busy','false')
     // Do not let a second tap on Continue open the native wallet.
     delay=setTimeout(()=>{if(current())slot.inert=false},450)
   })
   element.on('click',event=>{
     if(closed||!ready||slot.inert||open||submitting||!current()||!navigator.onLine||event.expressPaymentType!=='google_pay'){
       event.reject()
       if(!navigator.onLine)err.textContent=t('Du er frakoblet','You are offline','اتصال به اینترنت قطع است')
       if(!current())queueGuestSync()
       return
     }
     err.textContent=''
     open=true
     primary.inert=true
     if(edit)edit.inert=true
     event.resolve()
   })
   element.on('cancel',()=>{if(!confirming)closeSheet()})
   element.on('confirm',async event=>{
     if(confirming)return
     const fail=()=>{
       try{event.paymentFailed({reason:'fail',message:unavailable()})}catch{}
       if(current())err.textContent=unavailable()
     }
     if(closed||!open||submitting||!current()||!navigator.onLine||event.expressPaymentType!=='google_pay'){
       fail();closeSheet();if(!current())queueGuestSync();return
     }
     submitting=confirming=true
     let sent=false
     try{
       const result=await elements.submit()
       if(result.error||!current())return fail()
       if(test){
         // Only the opaque token ID goes to COCO. Never save the wallet
         // payload, billing details or the Stripe token on this device.
         const {error,confirmationToken}=await client.createConfirmationToken({elements})
         if(error||!confirmationToken?.id||confirmationToken.livemode!==false||!current())return fail()
         sent=true
         const reply=await rpc('googlePayTest',{token,siteTest:true,cents:wallet.amount,
           currency:wallet.currency,confirmation:confirmationToken.id})
         if(!current())return queueGuestSync()
         if(reply.testCard)return fail()
         if(reply.state==='rejected')fail()
         await renderPayment(reply,token)
       }else{
         sent=true
         const {error}=await client.confirmPayment({elements,redirect:'if_required',
           confirmParams:{return_url:siteBase()+'?payment=return#checkout'}})
         if(error)return fail()
         if(current())await settle()
       }
     }catch(e){
       if(!sent||['walletToken','denied','mode','mismatch','limit'].includes(e.message))return fail()
       // A lost response may follow a successful authorization. Do not
       // show a second payment choice until we have reconciled the attempt.
       if(current())pendingUI()
     }finally{
       confirming=submitting=false
       closeSheet()
     }
   })
   element.mount(slot.querySelector('.express-native'))
 }catch{cleanup()}
}
function showTestCard(box,token,wallet){
 const amount=money(pending.cents/100)
 const express=!site.sandbox&&service.googlePay&&wallet?.amount===pending.cents&&wallet.currency==='nok'&&
   /^pk_test_[A-Za-z0-9]+$/.test(wallet.pk)&&window.isSecureContext
 box.innerHTML=`<section class="test-payment payment-choices">
   ${express?expressSlot():''}
   ${noChargeLine()}
   <div role="alert" class="err"></div>
   <button class="paybtn wide test-card-option" type="button" id="test-pay" disabled>
     <span>${t('Bekreft med kort','Confirm by card','تأیید با کارت')}</span>
     <bdi>${amount}</bdi>${ic('arrow',20)}</button>
   ${button('abandon',t('Endre bestillingen','Edit order','ویرایش سفارش'),'addmore')}
 </section>`
 const btn=box.querySelector('#test-pay')
 if(express){
   shutScene=clearExpress
   mountGooglePay(box,token,{wallet})
 }
 // Keep a second tap on the previous step from authorizing an order.
 setTimeout(()=>{if(btn.isConnected)btn.disabled=false},450)
 btn.scrollIntoView({block:'nearest'})
 btn.onclick=async()=>{
   if(submitting||btn.inert||pending?.token!==token||!btn.isConnected)return
   if(get('pending',null)?.token!==token){queueGuestSync();return}
   if(!navigator.onLine){
     box.querySelector('.err').textContent=t('Frakoblet. Prøv igjen når du er på nett.','Offline. Reconnect and try again.','آفلاین هستید. پس از اتصال دوباره تلاش کنید.')
     return
   }
   submitting=true
   btn.disabled=true
   pendingUI()
   try{await renderPayment(await rpc('confirmTest',{token,siteTest:true}),token)}
   catch{
     // Never automatically submit the payment a second time. The status
     // screen polls the same token, including after a lost response.
     if(active==='checkout'&&pending?.token===token)pendingUI()
   }finally{submitting=false}
 }
}
// A gray number identifies an unpaid order. Only the server's paid transition
// saves a receipt, clears the basket and starts showing the kitchen queue.
function cashOffline(){
 const status=$('#cash-status')
 if(!status)return
 status.textContent=t('Frakoblet. Be personalet sjekke nummeret. Ikke betal to ganger.','Offline. Ask staff to check your number. Don’t pay twice.','اتصال قطع است. از کارکنان بخواهید شماره را بررسی کنند. دوباره پرداخت نکنید.')
 status.classList.add('offline-menu')
 const cancel=$('#cash-waiting [data-do=abandon]')
 if(cancel)cancel.disabled=true
}
function cashView(box,mode='waiting'){
 const o=pending
 if(!box||!Number.isSafeInteger(o.pickup)||o.pickup<1)return
 const status=mode==='checking'?t('Sjekker nummeret …','Checking this number…','در حال بررسی شماره…'):
   t('Du kommer i kø når kassen bekrefter betalingen.','You join the queue when staff confirm payment.','پس از تأیید پرداخت در صندوق، وارد صف می‌شوید.')
 const card=box.querySelector('#cash-waiting')
 if(!card){
   const heading=box.parentElement.querySelector('h1')
   if(heading)heading.hidden=true
   box.parentElement.prepend(box)
   const summary=box.parentElement.querySelector('.cartsummary')
   if(summary&&!summary.closest('details')){
     const details=document.createElement('details')
     details.className='ticket-details cash-details'
     details.innerHTML=`<summary>${orderCopy()} ${ic('down',17)}</summary>`
     summary.replaceWith(details)
     details.append(summary)
   }
   const time=new Date(o.expiresAt).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Oslo'})
   box.innerHTML=`<section id="cash-waiting" aria-labelledby="cash-title">
     <div class="cash-slip">
       <h1 id="cash-title" tabindex="-1">${t('Vis nummeret ved kassen','Show this number at the till','این شماره را به صندوق‌دار نشان دهید')}</h1>
       <strong dir="ltr" id="cash-number">${pickupCode(o)}</strong>
       <bdi>${esc(o.label)}</bdi>
       ${o.location&&o.location!==o.label?`<small>${ic('pin',16)}<bdi>${esc(o.location)}</bdi></small>`:''}
       <div class="cash-total"><span>${o.siteTest?cashPaymentName():t('Betal kontant','Pay cash','پرداخت نقدی')}</span><bdi>${money(o.cents/100,'NOK')}</bdi></div>
       <small>${ic('clock',16)} ${t('Gyldig til','Valid until','معتبر تا ساعت')} <bdi>${esc(time)}</bdi></small>
     </div>
     ${o.siteTest?noChargeLine():''}
     <p role="status" id="cash-status"></p>
     ${button('abandon',t('Avbryt og endre bestillingen','Cancel and edit order','لغو و ویرایش سفارش'),'addmore')}
   </section>`
   $('#cash-title').focus({preventScroll:true})
   scrollTo({top:0,behavior:'instant'})
 }
 if(mode==='offline'||!navigator.onLine)return cashOffline()
 const hint=box.querySelector('#cash-status')
 if(hint.textContent!==status)hint.textContent=status
 hint.classList.remove('offline-menu')
 box.querySelector('[data-do=abandon]').disabled=mode==='checking'
}
async function pollCash(){
 const token=pending?.token,box=$('#paymentbody')
 if(!token||!box||!navigator.onLine||submitting)return
 try{
   const r=await rpc('track',{token})
   if(box.isConnected&&!submitting)await renderPayment(r.num?{...r,state:'paid'}:r,token)
 }catch(e){
   if(!box.isConnected||submitting||token!==pending?.token)return
   if(e.message==='missing'&&!pending.pickup)return settle()
   cashOffline()
 }
}
// Keep a cancellation or missing-order notice inside the affected basket.
// A floating message can cover the next payment action on a fast retry.
async function backToReview(message){
 paymentDraft=null
 const rendering=route(),run=viewKey
 await rendering
 if(run===viewKey&&active==='checkout'&&!pending)
   $('.reviewpage .reviewtruck')?.insertAdjacentHTML('afterend',`<p class="basket-return dish-change" role="status">${esc(message)}</p>`)
}
// A checkout request might never have reached COCO, or its reply might
// have been lost after the server had already created a payment. Reopen
// only that token. Never replay checkout or a payment confirmation.
function pendingMessage(node,offline=false){
 if(!node)return
 node.classList.toggle('offline-menu',offline)
 const label=offline?
   t('Vi mangler forbindelse. Vi sjekker igjen når du er på nett. Ikke betal på nytt.',
     'Connection lost. We’ll check again when you’re online. Don’t pay again.',
     'ارتباط قطع شد. پس از اتصال دوباره بررسی می‌کنیم. دوباره پرداخت نکنید.'):checkText()
 if(node.textContent!==label)node.textContent=label
 // An offline cancellation cannot be acknowledged. Keep the buttons
 // disabled until the connection returns or a status check completes.
 for(const b of node.closest('.pending-check').querySelectorAll('button'))b.disabled=node.checking||!navigator.onLine
}
async function pollPayment(){
 const wait=$('#awaiting-payment')
 if(wait){
   if(!navigator.onLine)return pendingMessage(wait,true)
   // Give the original request a moment to finish. An interval firing
   // beside a submit, redirect or reload should not immediately read again.
   if(wait.checking||Date.now()<wait.readAfter)return
   if(wait.recoverSetup)return settle()
 }
 if(pending.payment==='vipps')return pollWallet()
 if(pending.payment==='cash')return pollCash()
 if(!wait)return
 const token=pending.token
 try{
   const result=await rpc('track',{token})
   if(!wait.isConnected||pending?.token!==token||submitting)return
   if(result.num||result.state==='rejected')await renderPayment({state:result.num?'paid':'rejected'},token)
   else pendingMessage(wait)
 }catch(e){
   if(!wait.isConnected||pending?.token!==token)return
   pendingMessage(wait,true)
   throw e
 }
}
function pendingUI(recoverSetup=false,checking=false){
 clearExpress()
 lockReview()
 const box=$('#paymentbody')
 if(!box)return
 if(pending?.payment==='cash'&&pending.pickup)return cashView(box,'checking')
 box.innerHTML=`<div class="pending-check">
  <div>${ic('clock',21)}<p role="status" id="awaiting-payment"></p></div>
  ${button('resume',t('Sjekk status','Check status','بررسی وضعیت'),'paybtn wide')}
  ${button('abandon',t('Avbryt betaling','Cancel payment','لغو پرداخت'),'addmore')}
 </div>`
 const wait=$('#awaiting-payment')
 wait.readAfter=Date.now()+1000
 wait.recoverSetup=recoverSetup===true
 wait.checking=checking===true
 pendingMessage(wait,!navigator.onLine)
 if(wait.checking)wait.setAttribute('aria-busy','true')
}
async function settle(){
 if(!pending||pending.demo||active!=='checkout'||$('#awaiting-payment')?.checking)return
 const previous=$('#awaiting-payment')?.backoff||0
 stripeField?.destroy();stripeField=null
 pendingUI(false,true)
 const token=pending.token,wait=$('#awaiting-payment')
 try{
   const response=await rpc('resume',{token})
   if(wait&&!wait.isConnected)return
   await renderPayment(response,token)
 }catch(e){
   if(token!==pending?.token||active!=='checkout'||wait&&!wait.isConnected)return
   if(pending.payment==='cash'&&pending.pickup)return cashOffline()
   if(e.message==='invalid'&&setPending(null)){
     return backToReview(t('Vi fant ingen bestilling. Sjekk kurven og prøv igjen.','No order found. Check your basket and try again.','سفارشی پیدا نشد. سبد را بررسی و دوباره تلاش کنید.'))
   }
   pendingUI(true)
   const next=$('#awaiting-payment')
   if(next){
     next.backoff=Math.min(30000,previous?previous*2:5000)
     next.readAfter=Date.now()+next.backoff
     pendingMessage(next,true)
   }
 }
}
async function renderPayment(r,token){
 if(!pending||active!=='checkout'||token!==pending.token)return
 if(get('pending',null)?.token!==token){queueGuestSync();return}
 const box=$('#paymentbody')
 if(r.state==='paid'){
   clearExpress()
   const point=r.channel==='cash'&&r.created?{num:r.pickup,point:{truck:r.truckName,location:r.location,paid:r.created}}:{}
   saveConfirmed(pending,{token,...point,...(pending.siteTest?{siteTest:true,payment:pending.payment,reference:pending.reference}:{})})
   return replaceGuestView('order')
 }
 if(r.state==='rejected'){
   clearExpress()
   const saved=savedBasket()
   if(saved.length&&JSON.stringify(saved)===pending.bag&&!commitBasket(saved))return pendingUI()
   const cash=pending.payment==='cash'
   setPending(null)
   return backToReview(cash?t('Kontantordren er avbrutt eller utløpt. Kurven er lagret.','Cash order cancelled or expired. Your basket is saved.','سفارش نقدی لغو شده یا منقضی شده است. سبد شما ذخیره شد.'):t('Betalingen ble avbrutt. Kurven er lagret.','Payment cancelled. Your basket is saved.','پرداخت لغو شد. سبد شما ذخیره شد.'))
 }
 lockReview()
 if(pending.payment==='cash'){
   if(r.state!=='cash'||!Number.isSafeInteger(r.pickup)||r.pickup<=0||r.truck!==pending.truck||
     !!r.siteTest!==!!pending.siteTest||Math.round(r.amount*100)!==pending.cents||!Number.isFinite(Date.parse(r.expiresAt)))return pendingUI()
   if(pending.pickup!==r.pickup||pending.expiresAt!==r.expiresAt){
     const next={...pending,pickup:r.pickup,label:r.truckName,location:r.location,expiresAt:r.expiresAt}
     if(!setPending(next)){
       if(get('pending',null)?.token!==token)return queueGuestSync()
       pending=next
     }
     box.querySelector('#cash-waiting')?.remove()
   }
   return cashView(box)
 }
 if(r.vipps&&pending.siteTest&&pending.payment==='vipps'&&service.siteTest)return showWallet(box,r)
 if(r.testCard===true&&pending.siteTest&&pending.payment!=='vipps'&&service.siteTest)return showTestCard(box,token,r.googlePay)
 if(pending.siteTest||service.siteTest){pendingUI();return}
 if(!r.secret||!service.pk){pendingUI();return}
 await stripeSDK()
 if(!box.isConnected||pending?.token!==token)return
 const express=!site.sandbox&&/^pk_live_/.test(service.pk)&&window.isSecureContext
 box.innerHTML=`<form id="stripeform">${site.sandbox?'<p class="test-instruction">'+testOrderCopy()+'</p>':''}${express?expressSlot():''}<div id="card"></div><div role="alert" class="err"></div>
   <button disabled class="paybtn wide">${t('Betal','Pay','پرداخت')} ${money(pending.cents/100)}</button>
   ${button('abandon',t('Avbryt betaling','Cancel payment','لغو پرداخت'),'addmore')}</form>`
 stripeClient=Stripe(service.pk,{locale:lang==='nb'?'nb':'en'})
 stripeUI=stripeClient.elements({clientSecret:r.secret,appearance:{variables:{colorPrimary:'#161511',borderRadius:'12px'}}})
 stripeField=stripeUI.create('payment',{wallets:{applePay:'auto',googlePay:'auto'}})
 stripeField.mount('#card')
 const f=$('#stripeform'),btn=f.querySelector('.paybtn')
 stripeField.on('ready',()=>btn.disabled=false)
 stripeField.on('loaderror',pendingUI)
 shutScene=()=>{clearExpress();stripeField?.destroy();stripeField=null}
 if(express)mountGooglePay(box,token,{client:stripeClient,elements:stripeUI})
 f.onsubmit=async e=>{
   e.preventDefault()
   if(submitting||btn.inert||pending?.token!==token)return
   if(get('pending',null)?.token!==token){queueGuestSync();return}
   submitting=true;btn.disabled=true
   try{
     const {error}=await stripeClient.confirmPayment({elements:stripeUI,redirect:'if_required',confirmParams:{return_url:siteBase()+'?payment=return#checkout'}})
     if(error){f.querySelector('.err').textContent=error.message;return}
     await settle()
   }catch{pendingUI()}finally{submitting=false;btn.disabled=false}
 }
}
// Only the active receipt gets a line. Never save other customers' pickup
// numbers to the device. Arrival order comes from the same read as our stage.
function customerLine(){
 return `<section class="customer-line" hidden aria-label="${t('Køen ved vognen','Truck queue','صف این ماشین')}">
   <div class="line-head"><div role="status" aria-atomic="true"></div><b class="line-position"></b></div>
   <button type="button" class="line-toggle" hidden aria-expanded="false" aria-controls="line-tickets"></button>
   <div class="line-pages" hidden></div>
   <div id="line-tickets"></div>
 </section>`
}
// Keep the receipt's exact rank independent of the 48-ticket browsing window.
// Never retain another customer's pickup number in browser storage.
function validWindow(info,list,mine,stage){
 if(!info)return list.some(([n,s])=>n===mine&&s===stage)
 const {index,start,total,size,waiting}=info
 if(![index,start,total,size,waiting].every(Number.isSafeInteger)||size<1||size>120||
   total<=size||start<0||start>=total||start%size!==0||index<0||index>=total||
   waiting<0||waiting>total||(index>=waiting)!==(stage===2)||
   list.length!==Math.min(size,total-start))return false
 return list.every(([n,s],i)=>(n===mine)===(i+start===index)&&(n!==mine||s===stage)&&(s===2)===(i+start>=waiting))
}
function queuePager(box,o,open){
 const pager=box.querySelector('.line-pages'),info=o.queueWindow
 pager.hidden=!open||!info
 if(!info){box.linePage=-1;return}
 if(!open)return
 const page=info.start/info.size,pages=Math.ceil(info.total/info.size)
 const home=Math.floor(info.index/info.size)
 const fmt=n=>n.toLocaleString(locale())
 const first=t('Først','First','اول'),last=t('Sist','Last','آخر')
 const own=t('Min ordre','My order','سفارش من')
 const current=t('Side','Page','صفحه')+' '+fmt(page+1)+' / '+fmt(pages)
 const control=(value,label,disabled,aria=label)=>`<button type="button" data-page="${value}" aria-label="${aria}"${disabled?' disabled':''}>${label}</button>`
 const prev=t('Forrige side','Previous page','صفحهٔ قبلی'),next=t('Neste side','Next page','صفحهٔ بعدی')
 const html=control(page-1,'‹',page===0,prev)+'<strong dir="auto">'+current+'</strong>'+control(page+1,'›',page===pages-1,next)+
   control(0,first,page===0)+control(-1,own,page===home&&box.linePage===-1)+control(pages-1,last,page===pages-1)
 if(pager.drawn!==html){
   const key=pager.contains(document.activeElement)?document.activeElement.getAttribute('aria-label'):null
   pager.drawn=html
   pager.innerHTML=html
   if(key)[...pager.querySelectorAll('button')].find(b=>!b.disabled&&b.getAttribute('aria-label')===key)?.focus({preventScroll:true})
 }
 pager.onclick=e=>{
   const target=e.target.closest('button[data-page]')
   if(!target||target.disabled||pager.getAttribute('aria-busy')==='true')return
   const dest=+target.dataset.page
   pager.setAttribute('aria-busy','true')
   loadLinePage(box,dest).finally(()=>{
     pager.removeAttribute('aria-busy')
     if(box.isConnected)box.scrollIntoView({block:'start',behavior:'instant'})
   })
 }
}
async function loadLinePage(box,page){
 box.linePage=page
 const inFlight=ticketRequest
 if(inFlight)await inFlight.promise
 if(box.isConnected&&box.linePage===page)await track()
}
function showLine(o,expanded){
 const box=$('.customer-line')
 if(!box)return
 const list=o.queue,mine=o.pickup??o.num
 const valid=Array.isArray(list)&&list.every(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&r[0]>0&&[0,1,2].includes(r[1]))
 if(!navigator.onLine||o.kitchenStale||!valid||!validWindow(o.queueWindow,list,mine,o.status)||new Set(list.map(r=>r[0])).size!==list.length){
   box.hidden=true
   return
 }
 const toggle=box.querySelector('.line-toggle')
 const info=o.queueWindow
 box.dataset.volume=info?.total??list.length
 const compact=matchMedia('(max-width:760px),(max-height:760px) and (pointer:coarse)').matches
 const long=(info?.total??list.length)>6,expandable=long||compact&&list.length>1
 const open=expandable&&(expanded??(toggle.getAttribute('aria-expanded')==='true'))
 const stamp=JSON.stringify([mine,o.status,numberOnly(o),lang,open,compact,list,info])
 queuePager(box,o,open)
 box.hidden=false
 if(box.lineStamp===stamp)return
 box.lineStamp=stamp
 const waiting=list.filter(r=>r[1]<2),ready=list.filter(r=>r[1]===2)
 const ahead=info?.index??waiting.findIndex(r=>r[0]===mine),done=o.status===2
 const waitingSize=info?.waiting??waiting.length
 const readySize=info?info.total-info.waiting:ready.length
 const digits=n=>n.toLocaleString(locale())
 const count=digits(ahead),position=digits(ahead+1),total=digits(waitingSize)
 const readyTitle=t('Klar til henting','Ready for pickup','آمادهٔ تحویل')
 const main=done?(numberOnly(o)?t('Markert som klar','Marked ready','آماده اعلام شد'):readyTitle):
   ahead===0?t('Ingen foran deg','No orders ahead','سفارش شما اول صف است'):
   t(count+' foran deg',count+(ahead===1?' order ahead':' orders ahead'),count+' سفارش جلوتر از شماست')
 const rank=done?'':t('Nr. '+position+' av '+total,position+' of '+total,position+' از '+total)
 const heading=box.querySelector('[role=status]')
 if(heading.textContent!==main)heading.textContent=main
 box.querySelector('.line-position').textContent=rank
 toggle.hidden=!expandable
 toggle.setAttribute('aria-expanded',String(open))
 toggle.innerHTML=(open?t('Vis mindre','Show less','نمایش کمتر'):t('Vis hele køen','Show full queue','نمایش کل صف'))+ic('down',17)
 toggle.onclick=()=>{
   const bringBack=open&&box.getBoundingClientRect().top<0
   if(open&&info&&box.linePage>=0)loadLinePage(box,-1)
   showLine(o,!open)
   if(bringBack)box.scrollIntoView({block:'start',behavior:'instant'})
 }
 const render=(group,isReady)=>{
   if(!open&&done===isReady&&info&&!group.some(([n])=>n===mine))group=[[mine,o.status]]
   if(!group.length)return ''
   const title=isReady?(numberOnly(o)?statusName(2):readyTitle):t('I kø','In line','در صف')
   const secondary=done!==isReady
   const short=long&&!open
   if(short&&secondary)return ''
   const at=group.findIndex(r=>r[0]===mine)
   const start=short?Math.max(0,Math.min(at-1,group.length-3)):0
   const shown=short?group.slice(start,start+3):group
   const part=info?Math.max(0,info.start-(isReady?waitingSize:0)):0
   return (secondary||info&&open?'<h3>'+title+' · '+digits(isReady?readySize:waitingSize)+'</h3>':'')+
     `<ol class="line-grid" aria-label="${title}" start="${part+start+1}">`+shown.map(([n,s])=>{
       const own=n===mine
       const status=s?statusName(s):t('Venter','Waiting','منتظر')
       const label=own?t('Din ordre','Yours','سفارش شما'):status
       const code=pickupCode({num:n,siteTest:o.siteTest,demo:o.demo})
       return `<li data-stage="${s}"${own?' aria-current="true"':''}>
         <bdi dir="ltr">${code}</bdi><span>${own?ic('user',13):s===2?ic('check',13):''}${label}</span>
       </li>`
     }).join('')+'</ol>'
 }
 const current=render(waiting,false),finished=render(ready,true)
 box.querySelector('#line-tickets').innerHTML=(done?finished+current:current+finished)+
   (!done&&waitingSize>1?`<p>${t('Retter kan bli klare i ulik rekkefølge.','Dishes may be ready out of order.','ممکن است غذاها به ترتیب سفارش آماده نشوند.')}</p>`:'')
}
// Only confirmed tickets have a pickup snapshot. It cannot be used to issue
// food, authorize another payment or infer a live preparation stage.
let recentCollection=0
// Staff can restore a removed ticket. Keep the pickup reference during
// this period, even when the guest leaves for Home. Only the server
// decides whether restoration is still possible.
const removalElapsed=()=>Date.now()-(receipt?.point?.removedAt||0)
const reviewRemoval=()=>removalElapsed()<15*60000
const pickupSnapshot=(o,firstRemoval)=>({truck:o.truckName,location:o.location||'',paid:o.created,
 ...(o.removed?{removedAt:Number.isFinite(firstRemoval)?firstRemoval:Date.now()}:{})})
function receiptInterval(){
 const state=Number($('.orderpaper')?.dataset.key?.split('.')[1])
 // The kitchen can undo a handover for 10 seconds. Keep listening during
 // that window, even if the current screen already says "collected".
 if(state===4&&reviewRemoval())return removalElapsed()<90000?3000:8000
 if(state>=3&&Date.now()-recentCollection>15000)return 30000
 const volume=Number($('.customer-line')?.dataset.volume)
 return state!==2&&volume>300?5000:1500
}
function pickupTiming(o){
 if(o.demo||o.siteTest||o.status>=2)return ''
 if(o.kitchenStale)return t('Ingen kontakt med kjøkkenet. Vis nummeret ved vognen. Du har allerede betalt.','Kitchen offline. Show this number at the truck. You’ve already paid.','ارتباط با آشپزخانه قطع است. این شماره را به مسئول ماشین نشان دهید. هزینه را قبلاً پرداخت کرده‌اید.')
 if(!Number.isFinite(o.eta)||o.eta<=0)return ''
 const at=Date.parse(o.created)+o.eta*60000
 if(!Number.isFinite(at))return ''
 if(Date.now()>=at)return t('Det tar litt lengre tid. Følg med her.','It’s taking a little longer. We’ll update this page.','آماده شدن سفارش کمی بیشتر طول می‌کشد. وضعیت را اینجا ببینید.')
 return t('Forventet klar','Estimated pickup','زمان تخمینی تحویل')+' · '+new Date(at).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Oslo'})
}
const passTitle=o=>numberOnly(o)?t('Vis ordrenummer','Show order number','نمایش شماره سفارش'):
 t('Vis hentenummer','Show pickup number','نمایش شماره تحویل')
function dismissPass(){
 if(sheet.open&&sheet.classList.contains('pickup-pass'))close()
}
function presentPickup(o){
 if(active!=='order'||o.status!==2||!$('.orderpaper.done')||$('#pickup-gap')||!navigator.onLine)return
 const message=numberOnly(o)?noPickup():
  t('Vis dette nummeret ved henting','Show this number at pickup','این شماره را هنگام تحویل نشان دهید')
 modal(`<div class="pass-face"><p>${message}</p>
   <strong dir="ltr">${pickupCode(o)}</strong>
   <h2 dir="auto">${esc(o.truckName)}</h2>
   ${o.location&&o.location!==o.truckName?'<bdi>'+esc(o.location)+'</bdi>':''}
   </div>${button('close',t('Tilbake til bestillingen','Back to order','بازگشت به سفارش'),'pass-back')}`,'pickup-pass')
}
function showSavedPickup(){
 dismissPass()
 if(active!=='order'||!receipt?.token||$('#expired-ticket')||$('#pickup-gap'))return
 const saved=recentTickets(get('receipt',null)).find(r=>r.token===receipt.token)
 const message=t('Ingen kontakt med kjøkkenet. Vi prøver igjen.','Can’t reach the kitchen. Reconnecting.','ارتباط با آشپزخانه قطع است. دوباره تلاش می‌کنیم.')
 const card=$('.orderpaper')
 if(card){
   const line=card.querySelector('.customer-line')
   if(line)line.hidden=true
   card.insertAdjacentHTML('afterbegin',`<p class="offline-menu" id="pickup-gap" role="status">${message} ${t('Viser siste kjente status.','Showing last known status.','آخرین وضعیت دریافت‌شده نمایش داده می‌شود.')}</p>`)
   const optOut=card.querySelector('[data-do=noSMS]')
   if(optOut)optOut.disabled=true
   return
 }
 app.innerHTML=nav()+`<section class="orderpaper" id="pickup-gap" data-key="cached">
  ${saved?`<div class="tickethead"><h2>${t('Lagret hentenummer','Saved pickup number','شماره تحویل ذخیره‌شده')}</h2>
   <strong dir="ltr">${pickupCode(saved)}</strong><b>${esc(saved.point.truck)}</b>${saved.point.truck===saved.point.location?'':`<p>${ic('pin',18)} ${esc(saved.point.location)}</p>`}</div>`:''}
  <p class="pickup-help" role="status">${message} ${receipt.siteTest||receipt.demo||saved?.siteTest||saved?.demo?'':t('Sjekk henteskjermen eller spør ved vognen. Ikke betal på nytt.','Check the pickup screen or ask at the truck. Please don’t pay again.','نمایشگر تحویل را ببینید یا از مسئول ماشین بپرسید. دوباره پرداخت نکنید.')}</p>
  <div class="other-tickets"></div>
  ${button('refreshTicket',t('Sjekk status','Check status','بررسی وضعیت'),'paybtn wide')}
 </section>`
 showOtherTickets()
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
 if(!receipt)return replaceGuestView(pending?'checkout':'market')
 const token=receipt.token,screen=viewKey
 let o
 const isDemo=!!receipt.demo
 const queuePage=$('.customer-line')?.linePage??-1
 try{o=await rpc('track',{token,demo:isDemo,withQueue:true,queuePage})}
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
     forgetTicket(token)
     receipt=get('receipt',null)
   }
   if(!ended&&$('#checking-ticket'))return
   const message=isDemo&&ended?t('Bestillingen er utløpt.','This order has expired.','این سفارش منقضی شده است.'):o.state==='missing'?t('Vi finner ikke bestillingen. Sjekk lenken i SMS-en.','Order not found. Check your text message link.','سفارش پیدا نشد. پیوند پیامک را بررسی کنید.'):
     ended?t('Betalingen ble avbrutt.','Payment cancelled.','پرداخت لغو شد.'):checkText()
   app.innerHTML=nav()+`<section class="receipt" id="${ended?'expired-ticket':'checking-ticket'}"><p role="status">${message}</p>
     <div class="other-tickets"></div><a class="btn dark" href="#market">${menuWord()}</a></section>`
   showOtherTickets()
   return
 }
 const linked=location.hash==='#receipt-'+token
 if(linked)history.replaceState(null,'',location.pathname+'#order')
 if(o.status!==2)dismissPass()
 const eta=pickupTiming(o)
 const key=[o.num,o.status,o.refunded,o.removed,lang,o.smsOptIn,o.smsIssue,o.kitchenStale].join('.')
 if($('.orderpaper')?.dataset.key===key){
   $('#pickup-gap')?.remove()
   const time=$('.pickup-eta')
   if(time&&time.textContent!==eta)time.textContent=eta
   showLine(o)
   showOtherTickets()
   const optOut=$('.orderpaper [data-do=noSMS]')
   if(optOut)optOut.disabled=false
   return
 }
 const firstRemoval=receipt?.point?.removedAt
 const walletReceipt=o.siteTest&&o.channel==='vipps'?[pending,receipt,...recentTickets(get('receipt',null))].find(r=>r?.token===token&&r.payment==='vipps'):null
 receipt={token,num:o.pickup??o.num,demo:!!o.demo,...(o.siteTest?{siteTest:true}:{}),
   ...(o.siteTest&&o.channel==='vipps'?{payment:'vipps',reference:walletReceipt?.reference}:o.siteTest&&o.channel==='cash'?{payment:'cash'}:{})}
 if(o.status<3||o.removed)receipt.point=pickupSnapshot(o,firstRemoval)
 // A receipt already being watched in a different tab must not overwrite
 // a newer purchase every time the older ticket changes status.
 const saved=get('receipt',null)
 if(pending?.token===token)saveConfirmed(pending,receipt)
 else if(!saved||saved.token===token||linked)saveTicket(receipt)
 else if(o.status===3&&!o.removed)forgetTicket(token)
 else refreshOtherTicket(saved,receipt,$('.orderpaper')?.dataset.status==='3')
 const ready=o.status===2
 const wasReady=!!$('.orderpaper.done')
 const justReady=ready&&!wasReady&&!!$('.orderpaper .customer-line')
 const expanded=!justReady&&$('.line-toggle')?.getAttribute('aria-expanded')==='true'
 if(o.status===3)recentCollection=Date.now()
 const detailsOpen=!justReady&&$('.ticket-details')?.open
 const pickupNote=o.status>=3||o.siteTest||o.demo?'':o.pickupText?o.pickupText[lang]:copyFor('pickup')
 app.innerHTML=nav()+`<section class="orderpaper ${ready?'done':''}" data-key="${key}" data-status="${o.status}">
 <div class="tickethead" role="status"><h2>${o.removed?t('Tatt ut av køen','Removed from queue','از صف خارج شد'):o.demo||o.siteTest?(o.status===0?t('Bestilling bekreftet!','Order confirmed!','سفارش تأیید شد!'):statusName(o.status)):ready?t('Maten er klar!','Ready for pickup!','غذا آماده است!'):o.status===0?t('Takk for bestillingen!','Thank you for ordering!','از سفارش شما متشکریم!'):statusName(o.status)}</h2><strong dir="ltr">${pickupCode(o)}</strong>
 <b>${esc(o.truckName)}</b>${o.location&&o.truckName!==o.location?`<p>${ic('pin',18)} ${esc(o.location)}</p>`:''}
 ${eta?`<p class="pickup-eta${o.kitchenStale?' outdated':''}">${esc(eta)}</p>`:''}
 ${ready?`<button id="show-pickup" type="button" aria-haspopup="dialog">${ic('expand',17)} ${passTitle(o)}</button>`:''}</div>
 ${o.removed?`<p class="pickup-note" role="status">${t('Vis nummeret til betjeningen før du bestiller på nytt.','Show your number to the staff before ordering again.','پیش از سفارش دوباره، شماره را به کارکنان نشان دهید.')}</p>`:''}
 ${pickupNote?'<p class="pickup-note">'+esc(pickupNote)+'</p>':''}
  <div class="ordersteps">${o.status>=3?'':[0,1,2].map(s=>`<span class="${s<=o.status?'reached':''}"${s===o.status?' aria-current="step"':''}>${ic(s<=o.status?'check':'clock',16)}${s?statusName(s):t('Mottatt','Received','دریافت شد')}</span>`).join('')}</div>
 ${o.status<3&&!site.sandbox?customerLine():''}
 <div class="other-tickets"></div>
 ${!o.demo&&o.smsOptIn&&o.smsIssue&&o.status<3?`<p class="sms-tip sms-issue" role="status">${ic('info',16)}<span>${t('Vi kunne ikke bekrefte SMS-levering. Følg bestillingen her.','We couldn’t confirm text delivery. Track your order here.','دریافت پیامک تأیید نشد. سفارش را از همین صفحه پیگیری کنید.')}</span></p>`:''}
  ${!o.demo&&o.smsOptIn&&!o.smsIssue&&o.status<3?`<p class="sms-tip">${ic('info',16)}<span>${t('Mangler du SMS? Sjekk søppelpost.','Missing a text? Check spam.','پیامک را نگرفتید؟ پوشهٔ هرزنامه را بررسی کنید.')}</span></p>`:''}
 <div class="orderview">
 <details class="ticket-details" ${detailsOpen?'open':''}>
   <summary>${orderCopy()} <bdi>${money(o.amount)}</bdi>${ic('down',17)}</summary>
   ${lines(o,true)}<div class="row sumline"><b>${o.demo||o.siteTest?reviewTotal():t('Betalt','Paid','پرداخت شده')}</b><b>${money(o.amount)}</b></div>
 ${Number.isInteger(o.vatCents)?`<small>${t('Herav mva.','Includes VAT','شامل مالیات')} ${money(o.vatCents/100)}</small>`:''}
 ${o.refunded?`<p>${t('Refundert','Refunded','بازپرداخت')} ${money(o.refunded)}</p>`:''}
 ${o.smsOptIn&&o.status<2?button('noSMS',t('Avmeld SMS','Cancel SMS','لغو پیامک'),'addmore'):''}
 </details>
 <div class="ticket-links">${o.removed?
   button('refreshTicket',ic('clock',17)+t('Sjekk status','Check status','بررسی وضعیت'),'addmore check-removed')
   :site.sandbox?'':'<a class="addmore new-order" href="#market">'+ic('plus',18)+t('Ny bestilling','New order','سفارش جدید')+'</a>'}
 ${button('finish',t('Til forsiden','Back to home','صفحه اصلی'),'paybtn wide')}</div></div></section>`
 const handover=$('#show-pickup')
 if(handover)handover.onclick=()=>presentPickup(o)
 const line=$('.customer-line')
 if(line)line.linePage=expanded?queuePage:-1
 showLine(o,expanded)
 showOtherTickets()
 if(justReady)scrollTo({top:0,behavior:'instant'})
 if(ready&&!wasReady)navigator.vibrate?.([120,90,120])
}
function repaintBasket(kind){
 if(active==='checkout'&&!sheet.open)return checkoutView(kind)
 const el=$('.basketpanel')
 if(!el||!sheet.open)return
 if(kind==='count'&&!basketProblem(cart)&&!el.querySelector('.basket-warning')?.textContent&&patchCounts(el))return
 const y=el.scrollTop
 cartView()
 sheet.scrollTop=y
}
function changeCount(k,n){
 if(!canEditBasket()||!cart[k]||submitting)return
 const next=cart.slice(),item=next[k],qty=item.qty+n
 if(qty>maxQty()&&n>0)return
 if(qty<=0)next.splice(k,1)
 else next[k]={...item,qty}
 const issue=basketProblem(next)
 if(n>0&&issue)return basketWarning(issue)
 // Undo may restore the contact form on this page, but never persist it.
 const removed=qty<=0?{index:Number(k),item}:null
 if(removed&&!next.length&&active==='checkout'&&!sheet.open){
   rememberGuest()
   if(guestDraft?.id===item.truck)removed.contact=guestDraft
 }
 if(!commitBasket(next,removed))return
 return repaintBasket(qty<=0?'lines':'count')
}
function restoreLine(){
 if(!removedLine||!canEditBasket()||submitting)return
 const {item,index,contact}=removedLine
 if(cart.length&&item.truck!==cart[0].truck)return
 const next=cart.slice()
 next.splice(index,0,item)
 if(!commitBasket(next))return
 if(contact?.id===item.truck&&active==='checkout'&&!sheet.open)guestDraft=contact
 return repaintBasket('lines')
}
// A second tap can hit a different action that just appeared under the
// customer's thumb (Review → Confirm, or Confirm → Home). Intercept that
// click before default form submission. Keep rapid taps on a stable control.
let orderTap,lastPress
document.addEventListener('pointerdown',e=>{lastPress={type:e.pointerType,at:e.timeStamp,received:performance.now()}},true)
document.addEventListener('pointercancel',()=>{orderTap=null;lastPress=null},true)
document.addEventListener('wheel',()=>{orderTap=null},{passive:true})
document.addEventListener('visibilitychange',()=>{orderTap=null;lastPress=null})
document.addEventListener('click',e=>{
 if(!e.isTrusted||!e.detail||!['shop','checkout','order','kitchen'].includes(active))return
 const previous=orderTap,press=lastPress
 lastPress=null
 const kitchen=active==='kitchen'
 // WebKit sometimes reports the synthesized touch click as a mouse.
 const touch=press?.type==='touch'||e.pointerType==='touch'
 // A collected ticket disappears. A touchscreen or mouse can dispatch
 // the second click to a completely different ticket in the same spot.
 const repeat=touch?previous?.touch:e.detail>1||kitchen&&previous?.kitchen&&e.timeStamp-previous.at<330
 // Rendering can delay both the first synthesized click and handling of the
 // second one. Compare physical presses as well as click and dispatch times.
 const rapidPress=press&&previous?.press!=null&&Math.abs(press.at-previous.press)<540
 // The user can already have pressed the replacement while its first
 // frame is painting. A late synthesized click must not turn that press
 // into confirmation or an action on another person's kitchen ticket.
 const earlyOnNext=press&&previous?.frame!=null&&
   (Math.abs(press.at-previous.frame)<540||Math.abs(press.received-previous.frame)<540)
 const now=performance.now()
 const replaced=previous&&(!previous.button.deref()?.isConnected||previous.button.deref()?.matches('.jump-contact[hidden]'))
 if(replaced&&previous.kitchen===kitchen&&repeat&&
    (rapidPress||earlyOnNext||previous.frame==null||now-previous.frame<540||e.timeStamp-previous.at<540||now-previous.handled<540)&&
    Math.hypot(e.clientX-previous.x,e.clientY-previous.y)<46){
   e.preventDefault()
   e.stopImmediatePropagation()
   return
 }
 orderTap=null
 const button=e.target.closest('button,a')
 if(!button||!button.matches('.nextstage,#find-ticket button,.jump-contact,.web-only,.paybtn:not([data-do="finish"]),.addmore,.new-order,[data-do="pay"],[data-do^="removeitem:"],[data-do^="less:"],[data-do^="editline:"],[data-do^="dish:"],[data-do="restoreLine"]'))return
 // A wall timer can expire ahead of an already queued second tap. Retain
 // just the timestamps and a weak reference, never a detached contact form.
 const tap=orderTap={button:new WeakRef(button),touch,kitchen,x:e.clientX,y:e.clientY,press:press?.at,at:e.timeStamp,handled:now}
 // On a busy device a press can predate dispatch by an entire second.
 // Give the guest a chance to see the new action on the next frame.
 requestAnimationFrame(time=>{tap.frame=Math.max(time,performance.now())})
},true)
const storeActions={
 keeptruck:()=>{close();if(cart.length)go('menu-'+cart[0].truck)},
 switchtruck:id=>{if(!canEditBasket())return;if(!canBrowse(id)||pending)return go(pending?'checkout':'market');if(commitBasket([]))close()},
 category:(v,x,b)=>{
   for(const h of $$('.category'))h.setAttribute('aria-pressed',String(h===b))
   for(const item of $$('.buyline'))item.hidden=!!b.dataset.name&&item.dataset.category!==b.dataset.name
 },
 restoreLine,removeitem:k=>cart[k]&&changeCount(k,-cart[k].qty),
 dimension:(v,x,b)=>{
   const host=$('#orbit'),on=host.hidden
   $('#fleetart').hidden=on;host.hidden=!on
   b.setAttribute('aria-pressed',String(on))
   if(on&&!viewer)shutScene=mountTruck()
   else viewer?.visible(on)
 },
 nav:navigation,cart:cartView,dish:id=>customize(id),editline:k=>cart[k]&&customize(cart[k].id,+k),
 dishback:()=>leaveDish(document.body.dataset.view.slice(5)),
 quantity:n=>{qty=Math.max(1,Math.min(maxQty(),qty+Number(n)));$('#buildmeal .stepper strong').textContent=qty;refreshDish()},
 switchbag:()=>{
  if(!canEditBasket())return
  if(!replacing||blocked(replacing)||!canBrowse(replacing.truck)){close();refreshDish();return}
  if(commitBasket([replacing])){replacing=null;reviewOrder()}
 },
 less:v=>changeCount(v,-1),more:v=>changeCount(v,1),pay:()=>{close();go('checkout')},
 confirmDemo:confirmDemoOrder,checkDemo:checkDemoOrder,
 resume:()=>{if(!submitting&&navigator.onLine)return settle()},abandon:async()=>{
   if(!pending||submitting||!navigator.onLine||$('#awaiting-payment')?.checking)return
   const token=pending.token
   submitting=true;pendingUI()
   try{await renderPayment(await rpc('cancel',{token}),token)}
   catch(e){
     if(pending?.token!==token||active!=='checkout')return
     if(e.message==='invalid'&&!pending.pickup)return settle()
     if(pending.payment==='cash'&&pending.pickup)return cashOffline()
     const wait=$('#awaiting-payment')
     if(wait)pendingMessage(wait,true)
     else say(paymentError(e))
   }
   finally{submitting=false}
 },
 watch:watchTicket,
 refreshTicket:async(v,x,b)=>{b.disabled=true;try{await track()}finally{b.disabled=false}},
 finish:()=>{
   const stage=$('.orderpaper')?.dataset.status
   if(stage==='3'||stage==='4'&&!reviewRemoval()){
     forgetTicket(receipt?.token)
     receipt=get('receipt',null)
   }else receipt=get('receipt',receipt)
   go('home')
 },
 noSMS:async(v,x,b)=>{
   const token=receipt.token
   b.disabled=true
   try{
     await rpc('noSMS',{token})
     if(receipt?.token===token&&active==='order'){b.remove();await track()}
   }finally{if(b.isConnected)b.disabled=false}
 }
}
