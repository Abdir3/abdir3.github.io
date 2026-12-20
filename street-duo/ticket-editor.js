// Loaded only in Order Mode. Every mutation sends the immutable internal ID,
// the stage and the revision that were on the ticket when the cook opened it.
function cocoTicketEditor(key,value,buttonEl){
 const editedCard=key==='options'?buttonEl.closest('.ticket'):null
 const rootName='sheetbody ticket-editor'
 const back=t('Tilbake','Back','برگشت')
 const kitchenNote=t('Beskjed til kjøkkenet','Kitchen note','یادداشت برای آشپزخانه')
 const off=t('Fjern fra køen','Remove from queue','حذف از صف')
 const recently=t('Nylig fjernet','Recently removed','به‌تازگی حذف‌شده')
 const noRefund=t('Betalingen endres ikke. En eventuell refusjon må gjøres separat.','Payment stays on record. Issue any refund separately.','پرداخت ثبت می‌ماند. بازپرداخت باید جداگانه انجام شود.')
 const admin=canHandleQueue()
 const reasons=[
   ['duplicate',t('Dobbeltbestilling','Duplicate','سفارش تکراری')],
   ['left',t('Kunden har gått','Customer left','مشتری رفته است')],
   ['mistake',t('Feilregistrert','Entered in error','ثبت اشتباه')],
   ['other',t('Annet','Other','سایر')]
 ]
 const archivedInfo=t('Kan gjenopprettes i 15 minutter.','You can restore it for 15 minutes.','تا ۱۵ دقیقه می‌توانید سفارش را برگردانید.')
 const restore=t('Gjenopprett','Restore','بازگردانی')
 const reasonsName=k=>reasons.find(r=>r[0]===k)?.[1]||t('Tømt testkø','Test queue cleared','صف آزمایشی پاک شد')
 const readyInfo=t('Kunden kan ha fått SMS om henting. Vi sender ikke samme melding to ganger.','The customer may have received a ready text. We won’t send the same text twice.','ممکن است پیامک آماده شدن ارسال شده باشد. آن را دوباره نمی‌فرستیم.')
 const dialog=(content,cls='')=>{
   modal(`<div class="te-panel">${content}<div role="alert" class="err"></div></div>`,rootName+' '+cls)
   return sheet.querySelector('.te-panel')
 }
 const action=(id,label,icon,cls='')=>`<button type="button" data-te="${id}" class="te-btn ${cls}">${icon?ic(icon,19):''}<span>${label}</span></button>`
 const heading=(code,title,sub='')=>`<header>${code?`<bdi dir="ltr">${esc(code)}</bdi>`:''}<div><h3>${esc(title)}</h3>${sub?`<small>${esc(sub)}</small>`:''}</div></header>`
 const ticketHead=o=>heading(pickupCode(o),o.truckName||truckName(o.truck),[o.name,o.status!=null?statusName(o.status):cashLabel(),money(o.amount)].filter(Boolean).join(' · '))
 const param=o=>({truck:o.truck,num:o.num,from:o.status,revision:o.revision||0,demo:o.num<0})
 const live=box=>box?.isConnected&&sheet.open&&role&&active==='kitchen'
 function alertBox(box,msg){
   const el=box.querySelector('.err')
   el.textContent=msg
   el.scrollIntoView({block:'nearest'})
 }
 async function submit(box,method,body,msg){
   if(!live(box)||editingMove)return
   if(!navigator.onLine)return alertBox(box,cashOfflineText())
   const controls=[...box.querySelectorAll('button,textarea,select,input')].filter(node=>!node.disabled)
   for(const b of controls)b.disabled=true
   box.setAttribute('aria-busy','true')
   queueWriting(true)
   let savedPrep=false
   try{
     await rpc(method,body)
     if(active!=='kitchen'||!role)return
     if(method==='clearStation'||method==='restoreStation'||body.num&&body.num===lastMove?.num){
       clearTimeout(undoTimer);lastMove=null;renderUndo()
     }
     if(live(box)){
       savedPrep=body.operation==='prep'
       close()
     }
     say(msg)
   }catch(err){
     if(!live(box))return
     const conflict=['stale','denied','session'].includes(err.message)
     if(!conflict)for(const b of controls)b.disabled=false
     box.removeAttribute('aria-busy')
     alertBox(box,conflict?t('Køen er endret. Lukk og sjekk på nytt.','Queue changed. Close and check again.','صف تغییر کرده است. ببندید و دوباره بررسی کنید.'):errorMsg())
   }finally{
     queueTag=''
     if(active==='kitchen'&&role)await syncQueue().catch(()=>{queueStatus='offline';connection()})
     try{if(savedPrep)keepEditedTicket(editedCard)}
     finally{queueWriting(false)}
   }
 }
 const confirm=(head,title,info,label,run,cancel,extra='',warning=true)=>{
   const box=dialog(`${head}<h4>${esc(title)}</h4>${info.map(s=>`<p>${esc(s)}</p>`).join('')}${extra}
     <div class="te-pair">${action('back',back,'prev')}${action('confirm',label,warning?'trash':'check',warning?'te-warning':'te-primary')}</div>`)
   const button=box.querySelector('[data-te=confirm]')
   box.querySelector('[data-te=back]').onclick=cancel
   button.onclick=()=>run(box)
   box.querySelector('[data-te=back]').focus({preventScroll:true})
   return box
 }
 function ticket(o,draft={note:o.kitchenNote||'',packed:o.packed||[]}){
   const review=o.status>0?t('Flytt tilbake til','Move back to','برگردان به')+' '+statusName(o.status-1):''
   const count=t('Klargjort','Packed','بسته‌بندی شده')
   const title=t('Kun for kolleger','Staff only','فقط برای کارکنان')
   const paid=t('Betalt','Paid','پرداخت شده')
   const label=o.demo?demoNotice():o.siteTest?(o.channel==='cash'?cashTestNotice():o.vippsSimulated?simulatedWalletLabel():o.channel==='vipps'?walletTestNote():testNotice()):paid
   const box=dialog(`${ticketHead(o)}
     <div class="te-receipt"><span>${esc(o.demo?demoName():channelName(o.channel))}</span><span>${label}</span></div>
     <div class="te-line"><b>${count}</b><output dir="ltr"></output></div>
     <div class="ticketlines">${o.items.map((i,n)=>`<label class="te-item"><input type="checkbox" value="${n}" ${draft.packed.includes(n)?'checked':''}>${lines({items:[i]})}</label>`).join('')}</div>
     ${o.note?`<p class="warn"><strong>!</strong><bdi>${esc(o.note)}</bdi></p>`:''}
     <label class="te-label" for="te-note">${kitchenNote} <small>${title}</small></label>
     <textarea id="te-note" rows="2" maxlength="180" dir="auto" autocomplete="off">${esc(draft.note)}</textarea>
     <div class="te-save">${action('save',txtSave(),'check','te-primary')}</div>
     <div class="te-options">
     ${review?action('rewind',esc(review),'undo'):''}
     ${admin?action('remove',off,'trash','te-remove'):''}
     </div>`,'te-details')
   const read=()=>({note:box.querySelector('textarea').value,packed:[...box.querySelectorAll('input:checked')].map(i=>+i.value)})
   const sync=()=>{
     const snapshot=read()
     box.querySelector('output').textContent=snapshot.packed.length+' / '+o.items.length
     box.querySelector('[data-te=save]').disabled=snapshot.note.trim()===(o.kitchenNote||'')&&JSON.stringify(snapshot.packed)===JSON.stringify(o.packed||[])
   }
   box.oninput=sync
   box.onchange=sync
   sync()
   box.querySelector('[data-te=save]').onclick=()=>submit(box,'ticketChange',{...param(o),operation:'prep',...read()},
     pickupCode(o)+' · '+t('Lagret','Saved','ذخیره شد'))
   const reviewMove=remove=>{
     const unsaved=!box.querySelector('[data-te=save]').disabled
     const reenter=read()
     const info=remove?[...(o.demo||o.siteTest?[]:[noRefund]),archivedInfo]:[]
     if(o.status===2)info.push(readyInfo)
     if(unsaved)info.push(t('Ulagrede endringer blir forkastet.','Unsaved edits will be discarded.','تغییرات ذخیره‌نشده از بین می‌رود.'))
     const reason=remove?select(t('Årsak','Reason','دلیل'),'reason',[['',t('Velg årsak','Choose a reason','انتخاب دلیل')],...reasons],''):''
     const check=confirm(ticketHead(o),(remove?off:review)+'?',info,remove?off:t('Flytt tilbake','Move back','برگردان'),
       panel=>submit(panel,'ticketChange',{...param(o),operation:remove?'remove':'back',...(remove?{confirm:true,reason:panel.querySelector('select').value}:{})},
         pickupCode(o)+' · '+(remove?t('Fjernet fra køen','Removed from queue','از صف حذف شد'):statusName(o.status-1))),
       ()=>ticket(o,reenter),reason,remove)
     if(remove){
       const submitButton=check.querySelector('[data-te=confirm]')
       submitButton.disabled=true
       check.querySelector('select').onchange=e=>{submitButton.disabled=!e.target.value}
     }
   }
   if(review)box.querySelector('[data-te=rewind]').onclick=()=>reviewMove(false)
   if(admin)box.querySelector('[data-te=remove]').onclick=()=>reviewMove(true)
 }
 async function request(title,method,p,retry){
   const box=dialog(heading('',title)+`<p role="status">${t('Henter køen …','Checking queue…','در حال بررسی صف…')}</p>`)
   try{
     const result=await rpc(method,p)
     if(live(box))return result
   }catch{
     if(!live(box))return
     box.querySelector('p').textContent=t('Kunne ikke hente køen.','Couldn’t load the queue.','دریافت صف ممکن نشد.')
     box.insertAdjacentHTML('beforeend',action('reload',t('Prøv igjen','Try again','تلاش دوباره'),'undo'))
     box.querySelector('[data-te=reload]').onclick=retry
   }
 }
 async function removed(page=0){
   const params={station:mode,demo:!!service.demoOrders,page}
   const data=await request(recently,'removedTickets',params,()=>removed(page))
   if(!data)return
   const {rows,more}=data
   const code=o=>pickupCode({...o,siteTest:service.siteTest,demo:o.num<0})
   const groups=service.siteTest?rows.filter((o,i)=>o.batch&&o.batch_count>1&&rows.findIndex(v=>v.batch===o.batch)===i):[]
   const entire=t('Angre tømming','Undo clear','برگرداندن صف')
   const undoGroups=groups.map((o,n)=>action('group'+n,entire+' · '+esc(truckName(o.truck))+' ('+o.batch_count+')','undo','te-undo-group')).join('')
   const content=rows.map((o,n)=>`<button type="button" class="te-archived" data-row="${n}">
     <bdi dir="ltr">${code(o)}</bdi><span><bdi>${esc(truckName(o.truck))}</bdi><small>${reasonsName(o.reason)}</small></span>
     <span>${restore}<small>${t('innen','by','تا')} ${new Date(o.until).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</small></span></button>`).join('')
   const box=dialog(heading('',recently,truckName(mode))+`<p>${rows.length?archivedInfo:t('Ingen fjernede ordrer de siste 15 minuttene.','No removed orders in the last 15 minutes.','در ۱۵ دقیقهٔ گذشته سفارشی حذف نشده است.')}</p>${undoGroups}${content}
     <div class="te-pair">${action('before',page?back:queueLabel(),'prev')}${more?action('after',t('Neste','Next','بعدی'),'next'):''}</div>`)
   box.querySelector('[data-te=before]').onclick=()=>page?removed(page-1):kitchenTools()
   if(more)box.querySelector('[data-te=after]').onclick=()=>removed(page+1)
   for(const [i,o] of groups.entries()){
     box.querySelector('[data-te="group'+i+'"]').onclick=()=>confirm(heading('',truckName(o.truck),recently),
       t('Gjenopprette '+o.batch_count+' testordrer?','Restore '+o.batch_count+' test orders?','بازگردانی '+o.batch_count+' سفارش آزمایشی؟'),
       [t('Køtidene beholdes. Sjekk tidligere klare ordrer under Tilberedes.','Queue times are preserved. Recheck previously ready orders under Preparing.','زمان صف حفظ می‌شود. سفارش‌های قبلاً آماده را در بخش «در حال آماده‌سازی» بررسی کنید.'),
        t('Nye ordrer beholdes. Ingen SMS sendes.','New orders stay in place. No texts will be sent.','سفارش‌های جدید در صف می‌مانند. پیامکی ارسال نمی‌شود.')],
       restore,panel=>submit(panel,'restoreStation',{truck:o.truck,batch:o.batch,count:o.batch_count,confirm:true},
         truckName(o.truck)+' · '+t('Kø gjenopprettet','Queue restored','صف بازگردانده شد')),()=>removed(page),'',false)
   }
   for(const button of box.querySelectorAll('[data-row]')){
     const o=rows[+button.dataset.row]
     button.onclick=()=>confirm(heading(code(o),truckName(o.truck)),restore+' · '+statusName(o.target)+'?',
       [t('Bestillingen får tilbake sin opprinnelige tid i køen.','The original queue time will be kept.','زمان اولیهٔ سفارش در صف حفظ می‌شود.')],restore,
       panel=>submit(panel,'ticketChange',{...param({...o,status:3}),operation:'restore'},code(o)+' · '+statusName(o.target)),()=>removed(page),'',false)
   }
 }
 const clearTitle=t('Tøm testkø','Clear test queue','پاک کردن صف آزمایشی')
 async function reviewTruck(truck){
   const plan=await request(clearTitle,'clearStation',{truck},()=>reviewTruck(truck))
   if(!plan)return
   const head=heading('',truckName(truck),clearTitle)
   if(!plan.count){
     const box=dialog(head+`<p>${t('Testkøen er tom.','The test queue is empty.','صف آزمایشی خالی است.')}</p>`+action('back',back,'prev'))
     box.querySelector('[data-te=back]').onclick=kitchenTools
     return
   }
   const list=plan.sample.map(pickup=>pickupCode({siteTest:true,pickup})).join(' · ')+(plan.sample.length<plan.count?' …':'')
   const checkLabel=t('Jeg har kontrollert vogn og antall','I checked the truck and count','ماشین و تعداد را بررسی کردم')
   const box=confirm(head,t('Fjern alle testordrer?','Remove all test orders?','همهٔ سفارش‌های آزمایشی حذف شوند؟')+' ('+plan.count+')',
     [plan.stages.map((n,i)=>statusName(i)+' '+n).join(' · '),list,
       t('Ubetalte kontantordrer og salg beholdes.','Unpaid cash slips and sales are kept.','رسیدهای نقدی پرداخت‌نشده و فروش حفظ می‌شوند.'),archivedInfo],
     clearTitle,panel=>submit(panel,'clearStation',{truck,confirm:true,count:plan.count,fingerprint:plan.fingerprint},
       truckName(truck)+' · '+t('Testkø tømt','Test queue cleared','صف آزمایشی پاک شد')),kitchenTools,
       `<label class="te-item"><input type="checkbox"><span>${checkLabel}</span></label>`)
   const confirmButton=box.querySelector('[data-te=confirm]')
   confirmButton.disabled=true
   box.querySelector('input').onchange=e=>{confirmButton.disabled=!e.target.checked}
 }
 if(key==='dismissCash'){
   const o=refreshCashCheck()
   if(!o)return
   return confirm(ticketHead(o),t('Fjern ubetalt ordre?', 'Remove unpaid order?', 'سفارش پرداخت‌نشده حذف شود؟'),
     [t('Dette avslutter reservasjonen. Ingen betaling registreres.','This ends the reservation. No payment will be recorded.','رزرو پایان می‌یابد. پرداختی ثبت نمی‌شود.')],
     off,panel=>submit(panel,'dismissCash',{id:o.id,pickup:o.pickup,truck:o.truck,cents:Math.round(o.amount*100),confirm:true},
       pickupCode(o)+' · '+t('Fjernet','Removed','حذف شد')),()=>cashDialog(o.id))
 }
 if(key==='options'){
   const o=queue.find(row=>row.num===+value&&selected(row)),card=buttonEl.closest('[data-ticket]')
   if(!o||ticketKey(o)!==card?.dataset.ticket||(o.revision||0)!==+card.dataset.revision)throw problem(stale())
   return ticket(o)
 }
 // A cook can group the next few dishes without advancing any orders.
 // Don't regroup under a finger. A newer revision invalidates the list.
 function prepList(stage=activeLane===1||!laneCount(0)&&laneCount(1)?1:0,limit=5){
   if(kitchenPages[stage]){
     const box=dialog(heading('',prepListLabel(),truckName(mode))+
       action('first',t('Vis fra starten av køen','Show the start of the queue','نمایش از ابتدای صف'),'arrow'))
     box.querySelector('[data-te=first]').onclick=async e=>{
       const btn=e.currentTarget
       btn.disabled=true
       try{
         await loadPages(allStages,[0,0,0])
         if(live(box)&&!kitchenPages[stage])prepList(stage,limit)
       }catch{if(live(box))alertBox(box,errorMsg())}
       finally{btn.disabled=false}
     }
     return
   }
   const rows=queueFor(stage).slice(0,limit)
   const groups=new Map()
   let portions=0,packed=0
   for(const [n,order] of rows.entries()){
     for(const [index,item] of order.items.entries()){
       if(order.packed?.includes(index)){packed+=item.qty;continue}
       // Never combine separate trucks, removals, extras or instructions.
       const {qty,...dish}=item
       const groupKey=JSON.stringify([order.truck,dish,order.note,order.kitchenNote])
       if(!groups.has(groupKey))groups.set(groupKey,{dish,order,qty:0,parts:new Map()})
       const g=groups.get(groupKey)
       g.parts.set(n,(g.parts.get(n)||0)+qty)
       g.qty+=qty;portions+=qty
     }
   }
   const toggle=(name,entries,on)=>`<div class="te-choices">${entries.map(([k,value])=>
     `<button type="button" data-${name}="${k}" aria-pressed="${on===k}">${value}</button>`).join('')}</div>`
   const countLabel=n=>t('Første '+n,'First '+n,n+' سفارش اول')
   const watch=t('Køen er endret','Queue changed','صف تغییر کرد')
   const list=[...groups.values()].map(g=>`<section class="te-group">
     ${mode==='both'?`<bdi>${esc(truckName(g.order.truck))}</bdi>`:''}
     <div class="ticketlines">${lines({items:[{...g.dish,qty:g.qty}]})}</div>
     ${g.order.note?`<bdi class="te-guest-note">${esc(g.order.note)}</bdi>`:''}
     ${g.order.kitchenNote?`<div class="prep-note">${ic('edit',15)}<bdi>${esc(g.order.kitchenNote)}</bdi></div>`:''}
     <div class="te-orders">${[...g.parts].map(([n,qty])=>`<button type="button" data-part="${n}" aria-label="${editTicketLabel()} ${pickupCode(rows[n])}">
       <bdi dir="ltr">${pickupCode(rows[n])} · ${qty}×</bdi>${ic('edit',14)}</button>`).join('')}</div>
     </section>`).join('')
   const title=heading('',prepListLabel(),truckName(mode))
   const box=dialog(`${title}
     ${toggle('group-stage',[[0,statusName(0)],[1,statusName(1)]],stage)}
     ${toggle('group-size',[[5,countLabel(5)],[10,countLabel(10)]],limit)}
     <div class="te-summary" role="status">
       <span><bdi dir="ltr">${rows.length} / <span data-lane-total>${laneCount(stage)}</span></bdi> ${t('ordrer','orders','سفارش')}</span>
       <b>${portions} ${t(portions===1?'rett igjen':'retter igjen','to pack','غذا باقی‌مانده')}</b>
       ${packed?`<span>${packed} ${t('klargjort','packed','بسته‌بندی شده')}</span>`:''}
     </div>
     <div class="te-batches">${list||(packed?`<p>${t('Alle rettene er klargjort','All items packed','همهٔ غذاها بسته‌بندی شده‌اند')}</p>`:emptyLane(stage))}</div>`,'te-prep')
   const summary=box.querySelector('.te-summary'),html=summary.innerHTML
   const current=()=>queueFor(stage).slice(0,limit)
   const stamp=list=>JSON.stringify(list.map(o=>[o.num,o.revision]))
   const before=stamp(rows),truck=mode
   const offline=t('Frakoblet','Offline','آفلاین')
   const refresh=t('Oppdater','Refresh','به‌روزرسانی')
   box.checkList=()=>{
     if(!live(box))return false
     const lost=queueStatus==='offline'
     const reason=lost?offline:mode!==truck||kitchenPages[stage]||before!==stamp(current())?watch:''
     if((summary.dataset.reason||'')!==reason){
       summary.dataset.reason=reason
       summary.innerHTML=reason?`<b>${reason}</b>${lost?'':action('reload',refresh,'down')}`:html
       for(const b of box.querySelectorAll('[data-part]'))b.disabled=!!reason
     }
     const counter=summary.querySelector('[data-lane-total]')
     if(counter&&counter.textContent!==String(laneCount(stage)))counter.textContent=laneCount(stage)
     return !reason
   }
   box.onclick=e=>{
     const b=e.target.closest('button')
     if(!b||!live(box))return
     if(b.dataset.groupStage)return prepList(+b.dataset.groupStage,limit)
     if(b.dataset.groupSize)return prepList(stage,+b.dataset.groupSize)
     if(b.dataset.te==='reload')return prepList(stage,limit)
     if(b.dataset.part&&box.checkList())ticket(rows[+b.dataset.part])
   }
   box.checkList()
 }
 if(key==='prepList')return prepList()
 if(!admin)return
 if(key==='removedTickets')return removed()
 if(key==='clearStation'&&service.siteTest){
   if(mode!=='both')return reviewTruck(mode)
   const trucks=fleet()
   const box=dialog(heading('',clearTitle,t('Velg én vogn','Choose one truck','یک ماشین را انتخاب کنید'))+
     trucks.map((v,i)=>action(i,esc(truckName(v.id)),'next')).join(''))
   for(const b of box.querySelectorAll('[data-te]'))b.onclick=()=>reviewTruck(trucks[+b.dataset.te].id)
 }
}
