'use strict'
const channelName=c=>({stripe:'Stripe',terminal:'Terminal',vipps:'Vipps',cash:t('Kontant','Cash','نقدی')})[c]||c
const counterTitle=()=>t('Salg ved vognen','Counter order','سفارش حضوری')
// Names, prices and allergens stay in separate fields. Avoid a delimiter
// language for operators and preserve commas or punctuation in real labels.
function optionRow(kind,value){
 const extra=kind==='extra',name=extra?value?.name:value
 const remove=extra?t('Fjern tillegg','Remove extra','حذف افزودنی'):t('Fjern valg','Remove choice','حذف گزینه')
 return `<div class="recipe-row ${kind}" data-recipe="${kind}">
   <label>${extra?t('Tillegg','Extra','افزودنی'):t('Ingrediens','Ingredient','ماده اولیه')}
    <input data-key="name" value="${esc(name)}" dir="auto" type="text" maxlength="70" autocomplete="off" required></label>
   ${extra?`<label>${t('Pris (kr)','Price (kr)','قیمت (کرون)')}
    <input type="text" dir="ltr" inputmode="numeric" data-key="price" value="${esc(value?.price)}" maxlength="4" required autocomplete="off"></label>`:''}
   <button type="button" class="recipe-remove" aria-label="${remove}">${ic('trash',19)}</button>
   ${extra?`<label class="extra-allergens">${t('Allergener i tillegget','Extra allergens','مواد حساسیت‌زای افزودنی')}
   <input data-key="allergens" value="${esc(value?.allergens)}" maxlength="150" type="text" dir="auto" autocomplete="off"></label>`:''}
 </div>`
}
function editorOptions(p){
 const group=(kind,title,add,rows)=>`<fieldset class="recipe-group">
  <legend>${title}</legend>
  <div class="recipe-items">${(rows||[]).map(item=>optionRow(kind,item)).join('')}</div>
  <button type="button" data-add-option="${kind}">${ic('plus',19)} ${add}</button>
 </fieldset>`
 return group('omit',t('Kan fjernes','Removable ingredients','مواد قابل حذف'),t('Legg til ingrediens','Add ingredient','افزودن ماده اولیه'),p.omit)
 +group('extra',t('Ekstra tilbehør','Optional extras','افزودنی‌های اختیاری'),t('Legg til tilbehør','Add extra','افزودن گزینه'),p.extras)
 +`${select(t('Mva. inkludert i pris','VAT included in price','مالیات در قیمت'), 'vat',[['15','15 %'],['25','25 %'],['0','0 %']],String(p.vat??15))}
 <label class="option check-sales"><input type="checkbox" name="verified" ${p.verified?'checked':''}>${t('Pris, mva., innhold og allergener er kontrollert. Kan selges.','Price, VAT, contents and allergens verified. Allow sales.','قیمت، مالیات، مواد و حساسیت‌زاها تأیید شد. فروش مجاز است.')}</label>`
}
function bindOptions(form){
 const required=()=>{
   for(const field of form.querySelectorAll('[data-key=allergens]'))field.required=form.elements.verified.checked
 }
 form.elements.verified.addEventListener('change',required)
 required()
 for(const group of form.querySelectorAll('.recipe-group')){
   const add=group.querySelector('[data-add-option]'),items=group.querySelector('.recipe-items')
   add.onclick=()=>{
     items.insertAdjacentHTML('beforeend',optionRow(add.dataset.addOption))
     required()
     items.lastElementChild.querySelector('input').focus()
   }
   items.onclick=e=>{
     const button=e.target.closest('.recipe-remove')
     if(!button)return
     const row=button.closest('.recipe-row')
     const neighbor=row.nextElementSibling||row.previousElementSibling
     row.remove()
     ;(neighbor?.querySelector('.recipe-remove')||add).focus({preventScroll:true})
   }
 }
}
function parseOptions(d,form){
 const read=(row,key)=>row.querySelector('[data-key="'+key+'"]').value.trim()
 const seen=new Set(),omit=[],extras=[]
 for(const row of form.querySelectorAll('.recipe-row')){
   const name=read(row,'name'),key=row.dataset.recipe+':'+name.normalize('NFKC').toLowerCase()
   if(!name||seen.has(key)){
     row.querySelector('input').focus()
     throw problem(t('Gi hvert valg et eget navn.','Give each option a unique name.','برای هر گزینه نام متفاوتی وارد کنید.'))
   }
   seen.add(key)
   if(row.dataset.recipe==='omit'){omit.push(name);continue}
   const amount=digits(read(row,'price')),allergens=read(row,'allergens')
   if(!/^\d{1,4}$/.test(amount)||Number(amount)<1){
     row.querySelector('[data-key=price]').focus()
     throw problem(t('Skriv inn en pris fra 1 til 9999 kr.','Enter a price from 1 to 9999 kr.','قیمت باید بین ۱ تا ۹۹۹۹ کرون باشد.'))
   }
   if(d.verified&&!allergens)throw problem(t('Kontroller allergenene i tillegget.','Check the extra allergens.','مواد حساسیت‌زای افزودنی را بررسی کنید.'))
   extras.push({name,price:Number(amount),allergens})
 }
 return {extras,vat:Number(d.vat),verified:!!d.verified,omit}
}
function dailyReport(){
 const day=desk.daily?.map(row=>({...row,gross:row.gross/100,amount:(row.gross-row.refunded)/100,refunded:row.refunded/100}))||
   desk.sales.filter(s=>new Date(s.date).toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'})===today()).map(s=>({
     ...s,count:1,prepared:s.ready?1:0,seconds:s.ready?(Date.parse(s.ready)-Date.parse(s.date))/1000:0,fee:s.stripe_fee||0,pending:s.stripe_fee==null}))
 const sum=(rows,k='amount')=>rows.reduce((n,r)=>n+r[k],0)
 const late=Number.isInteger(desk.stats?.late)?desk.stats.late:'—'
 const done=sum(day,'prepared')
 const prep=done?Math.round(sum(day,'seconds')/done/60)+' min':'—'
 const fees=day.filter(s=>s.channel==='stripe')
 const feeText=fees.some(s=>s.pending)?t('Avventer','Pending','در انتظار'):money(sum(fees,'fee')/100,'NOK')
 const row=(name,rows)=>`<div class="tally"><b>${esc(name)}</b><span>${shiftNumber(sum(rows,'count'))}</span><b>${money(sum(rows),'NOK')}</b></div>`
 return `<h3>${t('I dag','Today','امروز')}</h3>${metrics([[t('Salg','Sales','فروش'),money(sum(day,'gross'),'NOK')],[t('Refundert','Refunds','بازپرداخت'),money(sum(day,'refunded'),'NOK')],[t('Etter refusjoner','After refunds','پس از بازپرداخت'),money(sum(day),'NOK')],[t('Forsinket','Overdue','دیرکرد'),late],[t('Snittid','Avg. prep','میانگین زمان'),prep]])}
 <div class="totals"><div>${fleet(true).map(v=>row(v.name,day.filter(s=>s.truck===v.id))).join('')}</div><div>${['stripe','terminal','vipps','cash'].map(c=>row(channelName(c),day.filter(s=>s.channel===c))).join('')}<div class="tally">Stripe · ${t('Gebyr','Fee','کارمزد')} <b>${feeText}</b></div></div></div>`
}
function connectionsPanel(){
 const stripe=service.online&&(!service.paymentMethods||service.paymentMethods.includes('stripe'))
 const off=t('Av','Off','خاموش'),on=t('På','On','روشن'),test=t('Test','Test','آزمایشی')
 const status=(name,label)=>`<div class="service-line"><bdi>${name}</bdi><span class="${label===off?'off':label===on?'on':'preview'}">${label}</span></div>`
 const vipps=hasVippsSimulation()?t('Simulert','Simulated','شبیه‌سازی'):hasVippsTest()?test:off
 return `<section class="control-group services"><h3>${t('Betaling og SMS','Payments and SMS','پرداخت و پیامک')}</h3>
  ${status('Stripe',stripe?service.siteTest?test:on:off)}${status('Vipps',vipps)}
  ${service.googlePay?status('Google Pay',test):''}${status(t('Kontant','Cash','نقدی'),service.cash?service.siteTest?test:on:off)}
  ${status('SMS',service.sms?on:off)}
  ${button('salesCheck',ic('check',19)+'<b>'+salesCheckLabel()+'</b>'+ic('next',16),'shift-tool')}
 </section>`
}
function teamPanel(){
 const manager=t('Leder · alle vogner og salg','Manager · all trucks and sales','مدیر · همه ماشین‌ها و فروش‌ها')
 const kitchen=id=>t('Kjøkken','Kitchen','آشپزخانه')+' · '+truckName(id)
 const options=[['',t('Velg tilgang','Choose access','انتخاب دسترسی')],...fleet(true).map(v=>['truck:'+v.id,kitchen(v.id)]),['manager',manager]]
 return `<section class="team control-group"><h3>${t('Ansatte','Team access','دسترسی تیم')}</h3>
 ${desk.staff.map((m,i)=>`<div class="row"><div><bdi>${esc(m.email)}</bdi><br><small>${esc(m.truck?kitchen(m.truck):manager)}</small></div>${iconBtn('revoke:'+i,'trash',t('Fjern','Revoke','لغو دسترسی'))}</div>`).join('')}
 ${field(t('Google-konto','Google account','حساب گوگل'),'staffMail','email','',true)}
 ${select(t('Tilgang','Access','سطح دسترسی'),'staffAccess',options,'')}
 ${button('invite',t('Gi tilgang','Grant access','اعطای دسترسی'),'btn dark')}</section>`
}
function reviewAccess(email,remove,access,label){
 const title=remove?t('Fjern tilgang','Revoke access','لغو دسترسی'):t('Gi tilgang','Grant access','اعطای دسترسی')
 modal(`<h3>${title}${lang==='fa'?'؟':'?'}</h3><form id="access-review">
   <p><bdi>${esc(email)}</bdi></p><p>${esc(label)}</p>${submitButton(title)}
   ${button('close',t('Avbryt','Cancel','لغو'),'btn full')}</form>`,'sheetbody')
 formHandler('#access-review',async(_,form)=>{
   await team(email,remove,access)
   if(form.isConnected)close()
 })
}
const refundText=()=>t('Refunder','Refund','بازپرداخت')
function refundList(){
 if(role!=='owner'||service.siteTest)return ''
 return desk.sales.filter(o=>o.channel==='stripe'&&o.amount>0).slice(0,100).map(o=>`<div class="record"><div><b>${pickupCode(o)} · ${esc(truckName(o.truck))}</b> · ${dateStr(o.date)} · ${money(o.amount)}</div>${button('refund:'+o.num,refundText(),'pill')}</div>`).join('')
}
async function team(email,remove,access){
 // Older servers treat every invite as an all-truck manager.
 if(!remove&&!desk.staffScopes)throw problem(t('Oppdater serveren før du gir tilgang.','Update the server before granting access.','قبل از دادن دسترسی، سرور را به‌روز کنید.'))
 const scope=remove?{}:access==='manager'?{role:'manager'}:{role:'kitchen',truck:access.slice(6)}
 try{await rpc('staff',{email,remove,...scope})}
 catch(e){
   if(e.message==='existing')throw problem(t('Kontoen har allerede tilgang. Fjern tilgangen før du velger en ny rolle.','This account already has access. Revoke it before choosing a new role.','این حساب دسترسی دارد. برای تغییر نقش، ابتدا دسترسی را لغو کنید.'))
   throw e
 }
 await manage()
}
let walk
function walkup(id){
 if(!role)return
 const matches=fleet(true).filter(v=>mode==='both'||v.id===mode)
 if(!id&&matches.length===1)id=matches[0].id
 if(!id)return modal(`<h3>${counterTitle()}</h3>${matches.map(v=>button('walkup:'+v.id,esc(v.name),'btn full')).join('')}`,'sheetbody')
 if(!walk||walk.id!==id)walk={id,token:uid(),items:[],channel:'terminal',rev}
 const list=dishesFor(id).filter(p=>p.verified&&!p.sold)
 const amount=walk.items.reduce((s,i)=>s+i.unit*i.qty,0)
 modal(`<h3>${counterTitle()}</h3><p>${esc(truckName(id))} · ${esc(truckBy(id)?.location)}</p>
 ${!truckBy(id)?.location||config.pause.includes(id)||!list.length?`<p>${t('Sjekk hentested, meny og pause i drift.','Check pickup point, verified menu and pause settings.','محل تحویل، منوی تأییدشده و وضعیت توقف را بررسی کنید.')}</p>`:
 `<div class="walkgrid">${list.map(p=>button('walkitem:'+p.id,esc(nameOf(p))+' · '+money(p.price),'pill')).join('')}</div>
 ${walk.items.map((i,k)=>`<div class="record"><span>${i.qty} × ${esc(i.title)}<br>${rowDescription(i)}</span>${iconBtn('walkremove:'+k,'minus',t('Fjern','Remove','حذف'))}</div>`).join('')}
 ${amount?`<form id="counterform">${field(t('Fornavn','First name','نام'),'name','text','',false,'maxlength="40"')+phoneChoice()}
 ${select(t('Betalt med','Already paid via','روش پرداخت انجام‌شده'),'method',[['terminal','Terminal'],['vipps','Vipps']],walk.channel)}
 <label class="option"><input type="checkbox" required>${t('Jeg har mottatt betalingen','Payment received at the counter','پرداخت حضوری را دریافت کردم')}</label>
 ${submitButton(t('Send til kjøkkenet','Send to kitchen','ارسال به آشپزخانه')+' · '+money(amount))}</form>
 ${button('walkclear',t('Tøm','Clear','پاک کردن'),'addmore')}`:''}`}`,'sheetbody')
 if(!$('#counterform'))return
 phoneToggle($('#counterform'))
 formHandler('#counterform',async(d,f)=>{
   const w=walk
   try{
     const ticket=await rpc('counter',{truck:w.id,token:w.token,channel:d.method,items:w.items,rev:w.rev,name:d.name,...phoneData(f),lang,cents:amount*100})
     walk=null;close();say(pickupCode(ticket)+' ✓');if(activeLane!==allStages)selectStage(0);await syncQueue()
   }catch(e){throw problem(paymentError(e))}
 })
}
const ops={
 walkup:id=>walkup(id),
 walkclear:()=>{walk=null;close()},
 walkremove:k=>{walk.items.splice(+k,1);walkup(walk.id)},
 walkitem:id=>{
  const p=itemBy(id)
  modal(`<h3>${esc(nameOf(p))}</h3><form id="lineform">${choices(p)}${field(t('Antall','Quantity','تعداد'),'qty','number',1,true,'min="1" max="20"')+submitButton(addText())}</form>`,'sheetbody')
  formHandler('#lineform',async(d,f)=>{walk.items.push(readChoices(f,p,+d.qty));walkup(walk.id)})
 },
 invite:()=>{
   const el=$('[name=staffMail]'),scope=$('[name=staffAccess]')
   scope.required=true
   if(el.reportValidity()&&scope.reportValidity())return reviewAccess(el.value,false,scope.value,scope.selectedOptions[0].textContent)
 },
 revoke:i=>{
   const member=desk.staff[i]
   return reviewAccess(member.email,true,null,member.truck?truckName(member.truck):t('Leder','Manager','مدیر'))
 },
 refund:v=>{
   const n=desk.sales.find(s=>s.num===+v),id=uid()
   modal(`<h3>${refundText()} ${pickupCode(n)}</h3><form id="refundform">${field('NOK','amount','number',n.amount,true,'min="0.01" step="0.01" max="'+n.amount+'"')+submitButton(refundText())}</form>`,'sheetbody')
   formHandler('#refundform',async d=>{const result=await rpc('refund',{num:n.num,cents:Math.round(+d.amount*100),id});close();say(result.state);await manage()})
 }
}
