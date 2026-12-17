'use strict'
// Only this page talks to the isolated test function. The existing staff
// sign-in is shared, but the browser's shop, checkout and receipt state are not.
{
 const supabase='https://lkqjzsjpmlqiunhvhgtj.supabase.co'
 const authApi=supabase+'/functions/v1/coco'
 window.COCO_SITE=Object.freeze({publicUrl:'https://abdir3.github.io/street-duo/sandbox.html',
   api:authApi+'-sandbox',supabase,authApi,sandbox:true})
}
const sandboxActions=new Set(['menu-taco','dish-pollo','order','checkout','kitchen','display'])
function testOrderCopy(){
 return t('Kun testkort. To Pollo Asado uten løk, med ekstra guacamole. Det sendes to ekte SMS til testnummeret.',
   'Test card only. Two Pollo Asado tacos, no onion, extra guacamole. Two real texts will go to the approved number.',
   'فقط کارت آزمایشی. دو تاکوی پولو آسادو بدون پیاز با گواکاموله اضافه. دو پیامک واقعی به شماره تأییدشده ارسال می‌شود.')
}
const sandboxLogin=()=>t('Logg inn som eier i COCO, og åpne deretter denne siden igjen.',
 'Sign in as the owner in COCO and reopen this page.',
 'ابتدا با حساب مالک در کوکو وارد شوید و بعد این صفحه را دوباره باز کنید.')
function sandboxSetup(s){
 const missing=(s.missing||[]).filter(name=>/^COCO_TEST_[A-Z_]+$/.test(name))
 const webhook=site.api+'/stripe'
 const project=new URL(site.supabase).hostname.split('.')[0]
 const edit='https://supabase.com/dashboard/project/'+project+'/functions/secrets'
 return `<details id="test-setup">
   <summary>${missing.length?t('Fullfør oppsett','Finish setup','تکمیل تنظیمات'):t('Se oppsett','View setup','مشاهده تنظیمات')}${missing.length?' ('+missing.length+')':''}</summary>
   ${missing.length?`<p>${t('Mangler eller har feil format','Missing or incorrectly formatted','وارد نشده یا قالب آن نادرست است')}</p>
   <ul dir="ltr">${missing.map(name=>'<li><code>'+esc(name)+'</code></li>').join('')}</ul>`:''}
   <a href="${esc(edit)}" target="_blank" rel="noopener noreferrer">Supabase Secrets ${ic('upRight',16)}</a>
   <b>Stripe Sandbox · Webhook</b>
   <code dir="ltr" class="trial-url">${esc(webhook)}</code>
   <button type="button" id="copy-trial">${t('Kopier URL','Copy URL','کپی نشانی')}</button>
  </details>
  ${(s.stripe||s.sms)&&!s.order?`<button type="button" id="trial-check">${t('Sjekk tilkoblinger','Check connections','بررسی اتصال‌ها')}</button>
   <small>${t('Kun kontroll. Ingen betaling eller SMS.','Read only. No payments or texts.','فقط بررسی می‌شود. پرداخت یا پیامکی انجام نمی‌شود.')}</small>
   <div id="trial-result" role="status"></div>`:''}`
}
const trialMessageName=kind=>kind==='receipt'?t('Bekreftelse','Receipt','رسید'):t('Klar','Ready','آماده')
const trialDelivery=m=>({delivered:t('Levert','Delivered','تحویل شد'),sent:t('Sendt','Sent','ارسال شد'),
 failed:t('Feil','Failed','ناموفق'),undelivered:t('Ikke levert','Undelivered','تحویل نشد'),
 canceled:t('Avbrutt','Cancelled','لغو شد'),unknown:t('Ukjent','Unknown','نامشخص')})[m]||t('Venter','Pending','در انتظار')
function messageReadout(){
 return `<div class="trial-messages"><p>${t('SMS-status kommer fra Twilio. Telefonen kan ha filtrert meldingen selv om levering er meldt.',
    'Twilio reports delivery. A message can still be filtered before it reaches the inbox.',
    'وضعیت تحویل را تویلیو گزارش می‌کند. ممکن است پیامک در گوشی فیلتر شده باشد.')}</p>
   <button type="button" id="check-sms">${t('Sjekk SMS hos Twilio','Check SMS with Twilio','بررسی پیامک در تویلیو')}</button>
   <small>${t('Ingen nye SMS sendes.','No texts will be sent.','پیامک جدیدی ارسال نمی‌شود.')}</small>
   <div id="delivery-details" role="status"></div></div>`
}
function messageDetail(m){
 const title=trialMessageName(m.kind)
 if(!m.available)return `<p><b>${title}</b> · ${t('Kan ikke hente SMS-loggen','Message log unavailable','گزارش پیامک در دسترس نیست')} ${esc(m.http||'')}</p>`
 const checks=[
   [t('Riktig mottaker','Intended recipient','گیرندهٔ درست'),m.recipient],
   ['Coco Food · NO',m.sender],
   [t('SMS-tjeneste','Messaging service','سرویس پیامک'),m.service],
   [t('Meldingstekst','Message content','متن پیام'),m.content]
 ]
 const when=m.sent?new Date(m.sent).toLocaleTimeString(locale(),{timeZone:'Europe/Oslo',hour:'2-digit',minute:'2-digit',second:'2-digit'}):''
 const row=(name,ok)=>`<div class="trial-row"><b>${name}</b><span class="${ok?'ok':''}">${ok?t('Stemmer','Match','درست'):ok===false?t('Avvik','Mismatch','متفاوت'):t('Ukjent','Unknown','نامشخص')}</span></div>`
 return `<section class="trial-state">
    <h2>${title} · ${trialDelivery(m.status)}</h2>
    <small>${esc(when)} Oslo · ${t('Forsøk','Attempts','تلاش‌ها')} ${esc(m.attempts)} · ${t('SMS-deler','Segments','بخش‌ها')} ${esc(m.segments??'–')}</small>
    ${checks.map(([label,ok])=>row(label,ok)).join('')}
    <small>${m.error?t('Feilkode','Error code','کد خطا')+' '+esc(m.error):t('Ingen feilkode','No error code','بدون کد خطا')}</small>
   </section>`
}
function bindSandboxChecks(box,s){
 const sms=box.querySelector('#check-sms')
 if(sms)sms.onclick=async()=>{
   const target=box.querySelector('#delivery-details')
   sms.disabled=true
   target.innerHTML=ic('clock',20)
   try{
     const entries=await rpc('sandboxMessages')
     if(!entries.length)throw Error('unavailable')
     target.innerHTML=entries.map(messageDetail).join('')
     if(target.isConnected)target.scrollIntoView({block:'nearest'})
   }catch{target.textContent=t('Kan ikke hente SMS-loggen.','Message log unavailable.','گزارش پیامک در دسترس نیست.')}
   finally{sms.disabled=false}
 }
 const copy=box.querySelector('#copy-trial')
 if(copy)copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(site.api+'/stripe');copy.textContent=t('Kopiert','Copied','کپی شد')}
   catch{const r=document.createRange();r.selectNodeContents(box.querySelector('.trial-url'));getSelection().removeAllRanges();getSelection().addRange(r)}
 }
 const check=box.querySelector('#trial-check')
 if(!check)return
 check.onclick=async()=>{
   const out=box.querySelector('#trial-result')
   check.disabled=true
   out.innerHTML=ic('clock',20)
   let result={}
   try{result=await rpc('sandboxCheck')}catch{}finally{check.disabled=false}
   const row=(label,value)=>`<div class="trial-row"><b>${label}</b><span class="${value?'ok':''}">${value?t('Bekreftet','Matched','مطابقت دارد'):value===false?t('Sjekk oppsett','Check setup','تنظیمات را بررسی کنید'):t('Ukjent','Unknown','نامشخص')}</span></div>`
   out.innerHTML=`<div class="trial-state">${s.stripe?row(t('Stripe-konto','Stripe account','حساب استرایپ'),result.account)+row('Webhook',result.webhook):''}
    ${s.sms?row('Coco Food · NO',result.sender):''}</div>
    <small>${t('Signaturer og levering kontrolleres når testen kjøres.','Signatures and delivery are checked during the test.','امضاها و تحویل پیامک هنگام آزمایش بررسی می‌شوند.')}</small>`
 }
}
async function sandboxConsole(error=false){
 const run=viewKey
 exitFocus()
 active='sandbox'
 document.body.className='storefront'
 document.body.dataset.view='sandbox'
 const current=get('session',null)
 session=current
 app.innerHTML=`<section class="trial">
   <div class="trial-head">${cocoMark()}${langSelect()}</div>
   <h1>${t('Testbestilling','Test order','سفارش آزمایشی')}</h1>
   <div id="trial-stage" role="status">${ic('clock',24)}</div>
   <div class="trial-links">
    <a href="./#manage" target="_blank" rel="noopener">${management()} ${ic('upRight',16)}</a>
    <a href="#home">${ic('clock',18)} ${t('Oppdater','Refresh','تازه‌سازی')}</a>
   </div>
  </section>`
 const box=$('#trial-stage')
 let s
 if(session&&!error)try{s=await rpc('sandboxStatus')}catch(e){error=e.message!=='denied'&&e.message!=='session'}
 if(run!==viewKey||!box.isConnected)return
 if(!s?.sandbox){
    box.innerHTML=`<p>${error?t('Kan ikke hente teststatus. Prøv igjen.','Test status unavailable. Try again.','وضعیت آزمایش در دسترس نیست. دوباره تلاش کنید.'):sandboxLogin()}</p>`
    return
 }
 const status=(name,ok)=>`<div class="trial-row"><b>${name}</b><span class="${ok?'ok':''}">${ok?t('Lagret','Saved','ذخیره شد'):t('Mangler','Missing','وارد نشده')}</span></div>`
 const state=s.order
 const stage=state?.pickup_num?pickupCode({num:state.pickup_num})+' · '+statusName(state.stage):
   state?.state==='rejected'?t('Kansellert','Cancelled','لغو شد'):t('Avventer betaling','Awaiting payment','در انتظار پرداخت')
 const openOrder=state?.pickup_num&&get('receipt',null)?.token?'order':get('pending',null)?'checkout':!state&&s.authorized?'menu-taco':''
 box.innerHTML=`<div class="trial-state">
   ${status(t('Stripe-nøkler','Stripe keys','کلیدهای استرایپ'),s.stripe)}
   ${status(t('Twilio-nøkler','Twilio keys','کلیدهای تویلیو'),s.sms)}
   <div class="trial-row"><b>${t('Testvindu','Test window','زمان آزمایش')}</b><span>${s.authorized?t('Åpent','Open','باز'):t('Stengt','Closed','بسته')}</span></div>
   ${state?`<div class="trial-row"><b>${t('Bestilling','Order','سفارش')}</b><span>${esc(stage)}</span></div>`:''}
   ${s.jobs.map(j=>`<div class="trial-row"><b>Twilio · ${trialMessageName(j.kind)}</b><span class="${j.state==='delivered'?'ok':''}">${trialDelivery(j.state)}</span></div>`).join('')}
  </div>
  <p>${s.authorized&&!state?testOrderCopy():state?t('Én testordre er registrert.','One test order is on record.','یک سفارش آزمایشی ثبت شده است.'):t('Ingen betaling eller SMS før testen er åpnet.','No payment or SMS until the test window opens.','تا شروع آزمایش، پرداخت و پیامک غیرفعال است.')}</p>
  ${s.jobs.length?messageReadout():''}
  ${!state&&!s.authorized?sandboxSetup(s):''}
  ${s.authorized&&!state?'<p class="trial-hint">'+t('Åpne ordremodus først og la den stå åpen mens du bestiller.','Open Order Mode first and keep it open while ordering.','ابتدا حالت سفارش را باز کنید و هنگام سفارش آن را باز نگه دارید.')+'</p>':''}
  ${s.authorized||state?`<a class="paybtn wide" target="_blank" rel="noopener" href="#kitchen">${orderMode()} ${ic('upRight',18)}</a>`:''}
  ${openOrder?`<a class="paybtn wide" href="#${openOrder}">${openOrder==='menu-taco'?'COCO Taco':orderCopy()} ${ic('arrow',19)}</a>`:''}
  ${s.authorized||state?`<a class="trial-board" target="_blank" rel="noopener" href="#display">${t('Henteskjerm','Pickup display','نمایشگر تحویل')} ${ic('upRight',16)}</a>`:''}`
 bindSandboxChecks(box,s)
}
