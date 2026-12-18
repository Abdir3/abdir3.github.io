'use strict'
// Coordinates in this directory describe localities, never bookings or stall assignments.
// Only staff who use the search field request the static files. All typing stays local.
const townSearch=(()=>{
 const cached=new Map()
 let request=0,timer,results=[],cursor=-1,scope='',limit=8
 const country=k=>k==='NO'?t('Norge','Norway','نروژ'):t('Sverige','Sweden','سوئد')
 const type=k=>({
  m:t('Kommune','Municipality','شهرداری'),r:t('Fylke / län','County','استان'),
  s:t('Småort · SCB','SCB small area','ناحیه کوچک · SCB')
 })[k]||''
 function fold(s){
   return s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replaceAll('ø','o').replaceAll('æ','ae')
    .replaceAll('đ','d').replaceAll('ŋ','n').replaceAll('ي','ی').replaceAll('ك','ک')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 }
 const inputBox=()=>$('#town-search')
 const hint=()=>t('Søk etter steder og markeder i Norge og Sverige','Search places and events in Norway and Sweden','جست‌وجوی شهر و بازار در نروژ و سوئد')
 const prompt=()=>t('Sted eller marked','Town or event','شهر یا بازار')
 function control(){
   return `<div class="town-lookup">
    <button class="town-shade" type="button" tabindex="-1" data-do="closeTowns" aria-hidden="true"></button>
    <div class="town-field">${ic('search',21)}
     <input id="town-search" type="search" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="100" role="combobox"
      aria-label="${hint()}" placeholder="${prompt()}" aria-controls="town-options" aria-autocomplete="list" aria-expanded="false" enterkeyhint="search" dir="auto">
     <span dir="ltr" aria-hidden="true">NO · SE</span>
     ${iconBtn('closeTowns','close',t('Lukk søk','Close search','بستن جست‌وجو'),'town-cancel')}
    </div>
    <div class="town-panel" hidden>
     <div class="town-countries">${['','NO','SE'].map(k=>button('townScope:'+k,k?country(k):t('Begge','Both','هر دو'),'country-pick','aria-pressed="'+(scope===k)+'"')).join('')}</div>
     <div class="town-info" role="status"></div>
     <div id="town-options" role="listbox" aria-label="${prompt()}"></div>
     <div class="town-foot"></div>
    </div>
   </div>`
 }
 function load(k){
   if(cached.has(k))return cached.get(k)
   const task=fetch('assets/places-'+k.toLowerCase()+'.json',{credentials:'omit',signal:AbortSignal.timeout(17000)})
    .then(r=>{if(!r.ok)throw Error('index');return r.json()})
    .then(d=>{
     if(d.country!==k||d.version!==1||!d.towns||!d.regions||!Array.isArray(d.places)||!d.places.length)throw Error('places')
     const fields=new Map()
     const places=d.places.map(([name,code,lat,lng,kind='',alt=''],rank)=>{
       if(!Number.isFinite(lat)||!Number.isFinite(lng)||!name)throw Error('point')
       if(!fields.has(code)){
         const municipality=d.towns[code]||'',region=d.regions[code.slice(0,2)]||''
         fields.set(code,{municipality,region,area:fold([municipality,region,code,k].join(' '))})
       }
       const key=fold(name),local=name.toLowerCase().replaceAll('å','aa').replace(/[øö]/g,'oe').replaceAll('ä','ae')
       const aliases=(alt?alt.split('|'):[]).map(fold).filter(Boolean)
       if(key!==fold(local))aliases.push(fold(local))
       return {name,code,lat,lng,kind,key,aliases,rank,k,...fields.get(code)}
     })
     return {places,date:d.updated}
    }).catch(e=>{cached.delete(k);throw e})
   cached.set(k,task);return task
 }
 function label(r){
   const area=[type(r.kind),r.name!==r.municipality?r.municipality:'',r.name!==r.region?r.region:''].filter(Boolean)
   return [...new Set(area),country(r.k)].join(' · ')
 }
 function ranked(sets,query){
   const q=fold(query),terms=q.split(' '),found=[]
   if(!q&&query.trim())return found
   for(const set of sets){
     for(const r of set.places){
       let score=0
       if(q){
         if(r.key===q)score=r.name.toLowerCase()===query.trim().toLowerCase()?0:1
         else if(r.aliases.includes(q)||r.kind==='m'&&r.code===q)score=2
         else if(r.key.startsWith(q))score=3
         else if(r.key.includes(' '+q))score=4
         else if(terms.length>1&&terms.some(w=>r.key.startsWith(w))&&terms.every(w=>r.key.includes(w)||r.area.includes(w)))score=5
         else if(q.length>2&&r.aliases.some(s=>s.startsWith(q)))score=6
         else if(q.length>2&&r.key.includes(q))score=7
         else continue
       }else if(r.kind||r.rank>=4)continue
       found.push({r,score:score+(r.kind==='m' ? 0.35 : r.kind==='r' ? 0.5 : 0)})
     }
   }
   return found.sort((a,b)=>a.score-b.score||a.r.rank-b.r.rank).map(x=>x.r)
 }
 // Search the market records already on this device. A real event has its own
 // action and identity. A town suggestion can never become a festival pin.
 function marketHits(query){
   const q=fold(query)
   if(q.length<2)return []
   const terms=q.split(' ')
   const found=[]
   for(const {id,data:d} of opportunities()){
     if(d.archived||!d.title)continue
     const k=nordic.countryOf(d)
     if(scope&&k!==scope)continue
     const name=fold(d.title),area=fold([d.location,d.region,d.date,d.end].join(' '))
     if(!terms.every(w=>name.includes(w)||area.includes(w)))continue
     found.push({market:id,d,k,score:name===q?0:name.startsWith(q)?1:name.includes(q)?2:3})
   }
   return found.sort((a,b)=>a.score-b.score||String(a.d.date||'9999').localeCompare(b.d.date||'9999'))
 }
 function marketOption(r,i){
   const type=t('Marked','Event','بازار')
   const label=[r.k,r.d.location].filter(Boolean).join(' · ')
   const hint=point(r.d)?'':' · '+reportWords().missing
   return button('seekMarket:'+r.market,
     `<i>${type}</i><span><strong dir="auto">${esc(r.d.title)}</strong><small dir="auto">${esc(label)}</small><small>${when(r.d)}${hint}</small></span>${ic('next',17)}`,
     'town-result market-hit',`id="town-result-${i}" role="option" tabindex="-1" aria-selected="false"`)
 }
 function paint(){
   const list=$('#town-options')
   if(!list)return
   const visible=results.slice(0,limit)
   list.innerHTML=visible.map((r,i)=>r.market?marketOption(r,i):button('pickTown:'+i,
    `<i dir="ltr">${r.k}</i><span><bdi>${esc(r.name)}</bdi><small>${esc(label(r))}</small></span>${ic('next',17)}`,
    'town-result',`id="town-result-${i}" role="option" tabindex="-1" aria-selected="false"`)).join('')
   const more=$('[data-do="moreTowns"]')
   if(more)more.hidden=limit>=results.length
 }
 async function lookup(){
   const box=inputBox(),panel=$('.town-panel')
   if(!box||!panel||panel.hidden)return
   const id=++request,query=box.value,keys=scope?[scope]:['NO','SE']
   const state=$('.town-info'),foot=$('.town-foot'),hits=marketHits(query)
   // Operators can open a loaded finding while a place index is unavailable.
   const events=hits.length?shiftNumber(hits.length)+' '+t(hits.length===1?'marked':'markeder',hits.length===1?'event':'events','بازار'):''
   results=hits;cursor=-1;limit=8
   box.removeAttribute('aria-activedescendant')
   foot.replaceChildren()
   paint()
   state.textContent=[events,t('Søker etter steder …','Looking up places…','جست‌وجوی مکان‌ها…')].filter(Boolean).join(' · ')
   const settled=await Promise.allSettled(keys.map(load))
   if(request!==id||panel.hidden||!box.isConnected||box.value!==query)return
   const sets=settled.filter(v=>v.status==='fulfilled').map(v=>v.value)
   const offline=keys.filter((k,i)=>settled[i].status==='rejected')
   const towns=ranked(sets,query),q=fold(query)
   // An exact place or alias remains the first choice for a radius search.
   let at=0
   while(q&&at<towns.length&&(towns[at].key===q||towns[at].aliases.includes(q)||towns[at].code===q))at++
   const selected=results[cursor]?.market
   results=[...towns.slice(0,at),...hits,...towns.slice(at)]
   cursor=selected?results.findIndex(r=>r.market===selected):-1
   limit=Math.max(limit,cursor+1)
   const info=query.trim()?towns.length?shiftNumber(towns.length)+' '+t('stedstreff',towns.length===1?'matching place':'matching places','مکان پیدا شد'):t('Ingen stedstreff','No matching places','مکانی پیدا نشد'):t('By, tettsted eller marked','City, town or event','شهر، روستا یا بازار')
   state.textContent=[events,sets.length?info:''].filter(Boolean).join(' · ')
   const warning=offline.length?`<div class="town-offline">${offline.map(country).join(' · ')} · ${t('Utilgjengelig','Unavailable','در دسترس نیست')}${button('retryTowns',t('Prøv igjen','Retry','تلاش دوباره'),'textlink')}</div>`:''
   const osm=query.trim()&&!results.length?orgLink('https://www.openstreetmap.org/search?query='+encodeURIComponent(query.trim()),t('Søk på OpenStreetMap','Search on OpenStreetMap','جست‌وجو در OpenStreetMap')):''
   const sourceDate=sets[0]?.date
   foot.innerHTML=warning+button('moreTowns',t('Flere treff','More results','نتایج بیشتر'),'soft-action')+osm+
    `<a class="town-source" href="assets/places-notice.txt" target="_blank" rel="noopener">GeoNames · Kartverket · SSB · SCB ${sourceDate?'· '+dated(sourceDate):''} ${ic('upRight',12)}</a>`
   paint()
   if(cursor>=0)highlight()
 }
 function close(){
   request++;clearTimeout(timer);cursor=-1;results=[]
   const box=inputBox()
   if(!box)return
   box.value='';box.setAttribute('aria-expanded','false');box.removeAttribute('aria-activedescendant')
   $('.town-panel').hidden=true
 }
 // On phones the software keyboard can cover the last matches without changing
 // layout height. Keep the list scrollable above both it and the fixed tabs.
 function fitResults(){
   const panel=$('.town-panel'),viewport=window.visualViewport
   if(!panel||panel.hidden||!viewport)return
   const top=viewport.offsetTop,bottom=top+viewport.height
   const nav=$('.shift-nav')?.getBoundingClientRect()
   const end=nav&&innerWidth<=920?Math.min(bottom,nav.top):bottom
   panel.style.setProperty('--usable',Math.max(132,Math.floor(end-panel.getBoundingClientRect().top-10))+'px')
 }
 window.visualViewport?.addEventListener('resize',fitResults)
 function open(){
   const box=inputBox()
   if(!box)return
   box.setAttribute('aria-expanded','true')
   $('.town-panel').hidden=false
   fitResults()
   lookup()
 }
 function reset(){
   close();scope=''
 }
 function chooseEvent(id){
   const row=findMarket(id)
   if(!row)return
   close()
   inputBox()?.blur()
   if(atlasMode==='map'&&point(row.data))reportPin(id)
   else marketDetails(id)
 }
 function choose(i){
   const item=results[i]
   if(!item)return
   if(item.market)return chooseEvent(item.market)
   const {name,lat,lng,kind,region,k,municipality,rank}=item
   close()
   pickArea({name,lat,lng,kind,region,k,municipality,rank,label:label(item),country:country(k)})
 }

 function highlight(){
   const list=$('#town-options'),row=list.children[cursor]
   if(!row)return
   Array.from(list.children).forEach((item,i)=>item.setAttribute('aria-selected',String(i===cursor)))
   inputBox().setAttribute('aria-activedescendant',row.id)
   row.scrollIntoView({block:'nearest',behavior:'instant'})
 }
 function bind(){
   const box=inputBox()
   if(!box)return
   const list=$('#town-options')
   box.addEventListener('focus',open)
   box.addEventListener('click',()=>{if($('.town-panel').hidden)open()})
   box.addEventListener('input',()=>{
     request++;cursor=-1;results=[];box.removeAttribute('aria-activedescendant')
     list.replaceChildren();$('.town-foot').replaceChildren()
     if($('.town-panel').hidden)return open()
     clearTimeout(timer);timer=setTimeout(lookup,65)
   })
   box.addEventListener('keydown',e=>{
     if(e.isComposing)return
     if(e.key==='Escape'){e.preventDefault();close();box.blur();return}
     if(e.key==='Enter'){
       e.preventDefault()
       // A location must be chosen from the directory, never inferred from free text.
       if(results.length)choose(Math.max(0,cursor))
       return
     }
     if(!['ArrowDown','ArrowUp'].includes(e.key)||!results.length)return
     e.preventDefault()
     cursor=Math.max(0,Math.min(results.length-1,cursor+(e.key==='ArrowDown'?1:-1)))
     if(cursor>=limit){limit+=12;paint()}
     highlight()
   })
   box.closest('.town-lookup').addEventListener('mousedown',e=>{
     if(e.target.closest('button'))e.preventDefault()
   })
 }
 document.addEventListener('pointerdown',e=>{
   if(inputBox()&&!e.target.closest('.town-lookup'))close()
 })
 document.addEventListener('focusin',e=>{
   if(inputBox()&&!e.target.closest('.town-lookup'))close()
 })
 Object.assign(ops,{
   seekMarket:chooseEvent,pickTown:i=>choose(Number(i)),closeTowns:()=>{close();inputBox()?.blur()},retryTowns:lookup,
   townScope:k=>{
     scope=['NO','SE'].includes(k)?k:''
     $$('.country-pick').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.do==='townScope:'+scope)))
     inputBox()?.focus({preventScroll:true});lookup()
   },
   moreTowns:()=>{
     const first=limit
     limit+=20;paint()
     const item=$('#town-result-'+first)
     item?.scrollIntoView({block:'nearest',behavior:'instant'})
   }
 })
 // Offer matches only. The operator chooses a real directory entry.
 function search(query,k){
   const box=inputBox()
   if(!box)return
   scope=['NO','SE'].includes(k)?k:''
   $$('.country-pick').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.do==='townScope:'+scope)))
   box.value=query
   if(document.activeElement===box)open()
   else box.focus({preventScroll:true})
 }
 return {control,bind,close,reset,label,country,search}
})()
