'use strict'
// Private, full-screen market explorer. A place, a lead, and an accepted booking
// are distinct records. The map does not create or submit market applications.
const nordic=(()=>{
 const both=['NO','SE']
 let earth,loading,session,preferFlat=false
 const countries=new WeakMap()
 const motion=ms=>matchMedia('(prefers-reduced-motion: reduce)').matches?0:ms
 const isCurrent=s=>s===session&&s?.root.isConnected&&active==='manage'&&section==='markets'&&!!role
 const isOpen=()=>!!session&&isCurrent(session)
 const countryName=k=>k?townSearch.country(k):t('Norge og Sverige','Norway and Sweden','نروژ و سوئد')
 const allText=()=>t('Vis hele kartet','Show full map','نمایش کل نقشه')
 const zoomText=plus=>plus?t('Zoom inn','Zoom in','بزرگ‌نمایی'):t('Zoom ut','Zoom out','کوچک‌نمایی')
 const status=n=>shiftNumber(n)+' '+t(n===1?'marked':'markeder',n===1?'market':'markets','بازار')
 const hasFilters=()=>Object.values(atlasFilters).some(Boolean)
 const coord=d=>[d.lng,d.lat]
 const command=(doIt,icon,name,cls='',extra='')=>button(doIt,ic(icon,20)+'<span>'+name+'</span>','sky-key '+cls,`aria-label="${esc(name)}" title="${esc(name)}" ${extra}`)
 const flag=code=>`<i class="sky-flag flag-${code}" aria-hidden="true"></i>`
 Object.assign(icons,{
   permitDoc:'M14 2H5v20h14V7l-5-5zM14 2v5h5M8 14l3 3 5-6',
   atlasBack:'M20 12H4m7-7-7 7 7 7',
   frame:'M9 4H4v5m0 6v5h5m6 0h5v-5m0-6V4h-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
   playTrip:'M7 4v16l13-8z',stopTrip:'M8 5v14M16 5v14',
   infoMap:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v5M12 8v.1',
   peaks:'M2 19 10 5l8 14H2Zm12-7 3-5 5 12h-4M7 11l2 1 2-1 3 1'
 })
 function view(){
   const w=marketWords()
   const turn=t('Mot nord','Face north','رو به شمال')
   const flat=t('Vipp kartet','Tilt map','نمای مایل')
   const info=t('Kartinformasjon','Map information','اطلاعات نقشه')
   const imported=t('Hent fra Grok','Import from Grok','دریافت از Grok')
   return `<div class="workspace shift sky-desk"><section class="atlas sky" aria-label="${titleSet().markets}">
    <div class="sky-surface" dir="ltr"><div id="venue-map" role="region" aria-label="${countryName('')}"></div></div>
    <div class="sky-vignette"></div>
    <div class="sky-labels" dir="ltr"></div>
    <div class="sky-top">
      <div class="sky-brand">
       ${command('section:overview','atlasBack',titleSet().overview,'sky-back')}
       <span class="sky-word" dir="ltr">${cocoScript()}</span>
       <div class="sky-heading"><h2>${titleSet().markets} ${ic('down',15)}</h2><small class="sky-count"></small>
        ${button('mapCounts','','sky-breakdown','aria-label="'+mapCountsLabel()+'" aria-haspopup="dialog"')}
       </div>
      </div>
      ${townSearch.control()}
      <div class="sky-actions">
       ${command('atlasMode:list','mapList',t('Liste','List','فهرست'),'sky-list')}
       ${command('atlasFilter','filter',w.filter,'sky-filter')}
       ${command('editMarket:new','plus',w.add,'sky-add')}
      </div>
      <div class="sky-scopes" aria-label="${countryName('')}" role="group">
       ${both.map(k=>button('mapCountry:'+k,flag(k)+countryName(k),'sky-scope','aria-pressed="'+(atlasCountry===k)+'"')).join('')}
       ${hasReports()?button('grok','<i aria-hidden="true"></i><bdi>Grok</bdi>','sky-reports','aria-label="'+reportWords().title+'" title="'+reportMode()+'"'):''}
      </div>
    </div>
    <div class="sky-switch">
      ${button('mapNorth','<i aria-hidden="true"></i>','sky-key sky-north','aria-label="'+turn+'" title="'+turn+'" hidden')}
      ${button('mapTilt',ic('peaks',17)+'3D','sky-key sky-tilt','aria-label="'+flat+'" title="'+flat+'" aria-pressed="false" hidden')}
      <div class="sky-zoom">${command('mapZoom:in','plus',zoomText(true))}${command('mapZoom:out','minus',zoomText(false))}</div>
      ${command('mapExtent','frame',allText(),'sky-home')}
    </div>
    <div class="sky-loading" role="status"><i></i>${t('Henter kartet …','Loading map…','در حال بارگیری نقشه…')}</div>
    <aside class="sky-dock">
     <div class="sky-notice" role="status" hidden></div>
     <div class="sky-local"></div>
     <div class="sky-events"></div>
    </aside>
    <div class="sky-credits">
      <div>${langSelect()}${hasReports()?'':command('grok','fileIn',imported,'sky-grok')}</div>
      <div dir="ltr">
       <a href="assets/nord-sources.txt" target="_blank" rel="noopener">NOAA · Natural Earth</a>
       <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
       ${command('mapInfo','infoMap',info,'sky-info')}
      </div>
    </div>
    <div class="sky-announcement" role="status"></div>
   </section></div>`
 }
 function help(){
   const w=marketWords()
   const legend=[['urgent',t('Under 7 dager','Under 7 days','کمتر از ۷ روز')],['soon',t('7–29 dager','7–29 days','۷ تا ۲۹ روز')],['later',t('30 dager eller mer','30 days or more','۳۰ روز یا بیشتر')],['uncertain',w.unknown],['past',t('Frist ute','Closed','مهلت گذشته')]]
   modal(`<div class="atlas sky-help"><h3>${countryName('')}</h3>
    <p>${t('Velg en by for å se markeder i nærheten. Trykk på et tall for å zoome inn. Velg en dato for å se stedet og fristen.','Choose a town to see nearby markets. Tap a number to zoom in. Pick a date to see the venue and deadline.','برای دیدن بازارهای نزدیک نام شهر را بزنید. برای بزرگ‌نمایی عدد را لمس کنید. برای دیدن محل و مهلت، تاریخ را انتخاب کنید.')}</p>
    <b>${w.deadline}</b><div class="map-legend">${legend.map(([tone,label])=>`<span><i class="${tone}"></i>${esc(label)}</span>`).join('')}</div>
    <p>${t('≈ viser kun stedet. Bekreft adressen hos arrangøren. Avstand er målt i luftlinje. Høyder er overdrevet i 3D.','≈ indicates a town, never a venue. Distances are in a straight line. Heights are exaggerated in 3D.','≈ یعنی محدوده شهر و مکان دقیق مشخص نیست. فاصله‌ها مستقیم هستند. ارتفاع‌ها در نمای سه‌بعدی برجسته‌تر نمایش داده می‌شوند.')}</p>
    <a class="source-link" target="_blank" rel="noopener" href="assets/nord-sources.txt">${t('Kartkilder','Map credits','منابع نقشه')} ${ic('upRight',14)}</a>
    <a class="source-link" target="_blank" rel="noopener" href="assets/places-notice.txt">GeoNames · Kartverket · SSB · SCB ${ic('upRight',14)}</a></div>`,'sheetbody market-sheet')
 }
 // Hit-testing stays on the device. The artistically shaded terrain never
 // determines a market's country. Retain named counties for coastal sites.
 function contains(ring,x,y){
   let hit=false
   for(let i=0,j=ring.length-1;i<ring.length;j=i++){
     const [ax,ay]=ring[i],[bx,by]=ring[j]
     if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit
   }
   return hit
 }
 function under(p){
   if(!p||!earth)return ''
   for(const code of both)for(const poly of earth.countries[code]){
     const b=poly.bounds
     if(p.lng<b[0]||p.lat<b[1]||p.lng>b[2]||p.lat>b[3])continue
     if(contains(poly[0],p.lng,p.lat)&&!poly.slice(1).some(r=>contains(r,p.lng,p.lat)))return code
   }
   return ''
 }
 function countryOf(d){
   if(both.includes(d.country))return d.country
   if(!earth)return ''
   if(!countries.has(d)){
     const region=d.region?.toLowerCase()?.replace(/ län$/,'')?.trim()
     const code=under(d)||both.find(k=>region&&earth.regions[k].has(region))||''
     countries.set(d,code)
   }
   return countries.get(d)
 }
 async function readEarth(){
   if(!loading)loading=fetch('assets/nord-data.json',{credentials:'omit',signal:AbortSignal.timeout(18000)})
    .then(async r=>{
      if(!r.ok)throw Error('atlas')
      const data=await r.json()
      const towns=[],regions={},areas=[],councils=[]
      for(const k of both){
        if(!data.countries?.[k]?.length||!data.cities?.[k]?.length)throw Error('atlas')
        for(const poly of data.countries[k]){
          const xs=poly[0].map(p=>p[0]),ys=poly[0].map(p=>p[1])
          poly.bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
        }
        regions[k]=new Set(data.regions[k].map(r=>r.toLowerCase().replace(/ län$/,'')))
        for(const [name,idx,lat,lng,parent] of data.areas?.[k]||[]){
          const region=data.regions[k][idx],municipality=data.municipalities?.[k]?.[parent]?.[0]
          if(region&&name&&Number.isFinite(lat)&&Number.isFinite(lng))areas.push({k,name,region,lat,lng,municipality})
        }
        for(const [name,idx,lat,lng] of data.municipalities?.[k]||[]){
          const region=data.regions[k][idx]
          if(region&&name&&Number.isFinite(lat)&&Number.isFinite(lng))councils.push({k,name,region,lat,lng})
        }
        data.cities[k].forEach(([name,lat,lng,region],i)=>towns.push({k,name,lat,lng,region,rank:i,kind:''}))
      }
      towns.sort((a,b)=>a.rank-b.rank)
      earth={countries:data.countries,regions,towns,areas,councils}
      return earth
    }).catch(e=>{loading=null;throw e})
   return loading
 }
 const mapCountsLabel=()=>t('Treff på og utenfor kartet','On and off the map','نتیجه‌های روی نقشه و بدون موقعیت')
 const dateBox=d=>d.opportunityType==='permit'?`<span class="sky-permit" aria-label="${callTypes()[1][1]}">${ic('permitDoc',21)}</span>`:validDay(d.date)?`<time datetime="${esc(d.date)}"><b dir="ltr">${shiftNumber(+d.date.slice(8))}</b><small>${new Intl.DateTimeFormat(locale(),{month:'short',timeZone:'Europe/Oslo',calendar:'gregory'}).format(new Date(d.date+'T12:00Z'))}</small></time>`:ic('calendar',21)
 const placeName=d=>d.location?.split(',').at(-1)?.trim()||d.region||''
 const sortByDate=(a,b)=>(a.data.date||'9999').localeCompare(b.data.date||'9999')||a.data.title.localeCompare(b.data.title)
 const title=d=>esc(d.title.replace(new RegExp('\\s'+(d.date||'').slice(0,4)+'$'),''))
 function playButton(s){
   const label=s.play?t('Pause','Pause','مکث'):t('Omvisning','Tour','گشت')
   return button('mapPlay',ic(s.play?'stopTrip':'playTrip',18)+'<span>'+label+'</span>','sky-play','aria-pressed="'+s.play+'" aria-label="'+label+'" title="'+label+'"')
 }
 function card(r){
   const d=r.data
   return button('mapStop:'+r.id,`${dateBox(d)}
    <span><b dir="auto">${title(d)}</b><small><i></i><bdi>${esc(placeName(d))}</bdi> · ${d.opportunityType==='permit'?t('Tillatelse','Permit','مجوز')+(r.approximate?' ≈':''):r.approximate?areaOnly():validDay(d.date)?Number(d.date.slice(0,4)).toLocaleString(locale(),{useGrouping:false}):marketWords().unknown}</small></span>`,
     'sky-ticket '+dueTone(d),'title="'+esc(d.title+' · '+when(d))+'"')
 }
 function selection(s,r){
   const d=r.data,idx=s.rows.indexOf(r),w=marketWords()
   const tag=verifiedDate(d)?w.deadline+' · '+callDate(d):t('Frist ikke bekreftet','Unverified deadline','مهلت تأیید نشده')
   const prev=t('Forrige marked','Previous market','بازار قبلی'),next=t('Neste marked','Next market','بازار بعدی')
   return `<div class="sky-focus ${dueTone(d)}" data-market="${esc(r.id)}">
     <div class="sky-topline"><span>${shiftNumber(idx+1)} / ${shiftNumber(s.rows.length)} &nbsp;·&nbsp; ${when(d)}</span>
      ${iconBtn('mapExit','close',t('Lukk marked','Close market','بستن بازار'),'sky-dismiss')}</div>
     <button class="sky-description" data-do="place:${esc(r.id)}" type="button">
      <span><bdi>${esc(d.title)}</bdi><small>${r.approximate?areaOnly()+' · ':''}<bdi>${esc(d.location)}</bdi></small></span>
      <strong>${w.details} ${ic('next',16)}</strong>
     </button>
     <div class="sky-facts"><span><i></i>${tag}</span><b>${statusOf(d)}</b></div>
     ${s.rows.length>1?`<div class="sky-steps">${command('mapStep:prev','prev',prev,'sky-step')}${playButton(s)}${command('mapStep:next','next',next,'sky-step')}</div>`:''}
    </div>`
 }
 function timeline(rows,start=0,end=start+marketChunk){
   const cards=rows.slice(start,end).map(card).join('')
   return end<rows.length?cards+button('moreStops',t('Flere datoer','More dates','تاریخ‌های بیشتر')+ic('next',16),'sky-find sky-more'):cards
 }
 function moreStops(_,x,b){
   if(!isOpen())return
   const prev=b.previousElementSibling
   const start=b.parentElement.querySelectorAll('.sky-ticket').length
   b.insertAdjacentHTML('beforebegin',timeline(session.rows,start))
   b.remove()
   const first=prev?.nextElementSibling
   first?.focus({preventScroll:true})
   first?.scrollIntoView({block:'nearest',inline:'start',behavior:'instant'})
 }
 // A municipality is not an address. Project a separate, explicitly coarse
 // marker only for an exact, unique place in the reported country AND county.
 // Never give radius search, routing, saved records or the editor these coordinates.
 const areaOnly=()=>t('Kun område','Area only','فقط محدوده')
 function mapRows(list){
   const key=(country,region,name)=>[country,region,name?.normalize('NFC').toLowerCase().trim()].join('|')
   if(!earth?.areas.length||!list.some(r=>!point(r.data)&&r.data.research))return list.filter(r=>point(r.data))
   if(!earth.areaIndex){
     const index=new Map()
     for(const p of earth.areas){
       const region=researchRegion(p.k,p.region)
       if(!region)continue
       const code=key(p.k,region,p.name)
       index.set(code,index.has(code)?null:p)
     }
     // A slow or older service may not have supplied the county list yet.
     if(index.size)earth.areaIndex=index
   }
   return list.flatMap(r=>{
     const d=r.data
     if(point(d))return [r]
     if(!d.research||!d.country||!d.region||!d.location||d.mapSource)return []
     const region=researchRegion(d.country,d.region)
     if(!region)return []
     // Only match a complete town name. A trailing town in "Venue, Town"
     // can locate an area but gives no support for a precise venue marker.
     const parts=d.location.split(',').map(v=>v.trim())
     const suffix=parts.at(-1).replace(/ (?:centrum|sentrum)$/iu,'')
     const name=d.country==='SE'?suffix.replace(/^(?:marknadsplats(?:en)?|torget|festivalområdet) i centrala /iu,''):suffix
     const lookup=v=>earth.areaIndex?.get(key(d.country,region,v))
     let place=lookup(name)
     // A fairground may be named after the village, followed by the
     // municipality. A second name alone is insufficient to infer a place.
     if(d.country==='NO'&&parts.length===2){
       const village=parts[0].match(/^(.+) (?:marknadsplass|markedsplass)(?:en)?$/iu)?.[1]
       const area=village&&lookup(village)
       if(area?.municipality&&key('NO',region,area.municipality)===key('NO',region,name))place=area
     }
     // Some localities repeat inside a county. Only a municipal permit
     // explicitly naming a single council can use its broad area instead.
     if(!place&&d.opportunityType==='permit'){
       const title=d.title.toLowerCase().normalize('NFC')
       const label=title.match(d.country==='NO'?/^(.+) kommune(?:\s|$)/u:/^(.+) kommun(?:\s|$)/u)?.[1]
       if(label){
         const matches=earth.councils.filter(p=>{
           const town=p.name.toLowerCase().normalize('NFC')
           return p.k===d.country&&(town===label||p.k==='SE'&&town+'s'===label)&&researchRegion(p.k,p.region)===region
         })
         if(matches.length===1)place=matches[0]
       }
     }
     return place?[{...r,approximate:true,data:{...d,lat:place.lat,lng:place.lng}}]:[]
   })
 }
 // Keep unplaced results one tap away even if the horizontal timeline
 // spans hundreds of listings. A shared town name is not a venue.
 function mapCounts(){
   if(!isOpen())return
   const s=session
   stop(s)
   const seen=new Set(s.rows.map(r=>r.id))
   const missing=cleanMarkets().filter(r=>!seen.has(r.id))
   const areas=s.rows.filter(r=>r.approximate).length
   const counts=[
    [s.rows.length-areas,t('Med kartpunkt','With a pin','دارای نشان')],
    [areas,areaOnly()],
    [missing.length,t('Kun i listen','List only','فقط فهرست')]
   ]
   modal(`<div class="atlas cluster-list"><h3>${mapCountsLabel()}</h3>
     <div class="map-counts">${counts.map(([n,l])=>`<div><b>${shiftNumber(n)}</b>${l}</div>`).join('')}</div>
     ${areas?`<p>≈ ${t('Viser bare området. Avklar oppmøtested med arrangøren.', 'Area only. Check the meeting point with the organizer.', 'فقط محدوده را نشان می‌دهد. محل دقیق را از برگزارکننده بپرسید.')}</p>`:''}
     ${missing.length?`<h4>${counts[2][1]}</h4>${marketPage(missing)}`:''}
     ${button('mapListAll',t('Åpne listen','Open list','نمایش فهرست'),'addmore')}
   </div>`,'sheetbody market-sheet')
   sheet.querySelector('.cluster-list').venues=missing
 }
 // A town center and a venue can share coordinates. A precision change
 // still invalidates both the tap target and the street-level camera.
 const samePin=(a,b)=>a.id===b.id&&!!a.approximate===!!b.approximate&&
   a.data.lat===b.data.lat&&a.data.lng===b.data.lng
 function dock(s){
   const grok=$('.sky-reports')
   if(grok){
     grok.title=reportMode()
     grok.classList.toggle('recent',reportMode()===reportWords().active)
   }
   const list=cleanMarkets()
   const nextRows=mapRows(list).sort(sortByDate)
   // The camera paints on its next frame. A previous town's buttons must
   // stop accepting taps as soon as the operator changes the results.
   if(s.groups.length&&(s.rows.length!==nextRows.length||s.rows.some((r,i)=>!samePin(r,nextRows[i])))){
     s.groups=[]
     for(const [id,node] of s.nodes)if(id.startsWith('pin')){node.remove();s.nodes.delete(id)}
   }
   s.rows=nextRows
   if(!s.rows.some(r=>r.id===s.id))s.id=''
   const r=s.rows.find(v=>v.id===s.id)
   const more=list.filter(r=>!point(r.data)).length
   const areas=s.rows.filter(r=>r.approximate).length
   $('.sky-count').textContent=areas&&s.rows.length===list.length?shiftNumber(s.rows.length-areas)+' '+t(s.rows.length-areas===1?'sted':'steder',s.rows.length-areas===1?'venue':'venues','محل')+' · '+shiftNumber(areas)+' '+t(areas===1?'område':'områder',areas===1?'area':'areas','محدوده'):more?shiftNumber(s.rows.length)+' / '+shiftNumber(list.length)+' '+t('på kartet','mapped','روی نقشه'):status(s.rows.length)
   $('.sky-breakdown').setAttribute('aria-label',mapCountsLabel()+' · '+$('.sky-count').textContent)
   $('.sky-filter').setAttribute('aria-pressed',hasFilters()?'true':'false')
   for(const b of $$('.sky-scope'))b.setAttribute('aria-pressed',String(b.dataset.do==='mapCountry:'+atlasCountry))
   const local=$('.sky-local')
   local.innerHTML=(r?'':areaPanel(s.rows.length))
   const bar=$('.sky-events')
   const missing=more?button('unmapped',shiftNumber(more)+' '+t('uten bekreftet sted','without a confirmed venue','بدون مکان تأییدشده')+ic('next',14),'sky-missing'):''
   const scope=atlasCountry?countryName(atlasCountry):''
   const empty=hasFilters()?t('Ingen treff med valgte filtre','No matches for these filters','نتیجه‌ای با این فیلترها پیدا نشد'):
      scope?t('Ingen registrerte markeder i '+scope,'No saved markets in '+scope,'بازاری در '+scope+' ثبت نشده است'):
       t('Ingen markeder på kartet ennå','No mapped markets yet','هنوز بازاری روی نقشه نیست')
   const action=hasFilters()?button('clearFilter',t('Fjern filtre','Clear filters','پاک کردن فیلترها'),'sky-find'):button('grok',ic('fileIn',16)+t('Søk med Grok','Find with Grok','جست‌وجو با Grok'),'sky-find')
   const rendered=Math.max(marketChunk,bar.querySelectorAll('.sky-ticket').length)
   bar.innerHTML=r?selection(s,r):s.rows.length?
    `<div class="sky-timeline">${s.rows.length>1?playButton(s):''}<div class="sky-track">${timeline(s.rows,0,rendered)}${missing}</div></div>`:
    missing||`<div class="sky-empty">${!localArea||hasFilters()?'<span>'+esc(empty)+'</span>':''}${action}</div>`
   s.root.classList.toggle('with-focus',!!r)
   s.root.classList.toggle('with-area',!!localArea&&!r)
   s.root.classList.toggle('is-playing',s.play)
   $('.sky-announcement').textContent=r?r.data.title+' · '+when(r.data)+' · '+statusOf(r.data):status(s.rows.length)
   if(marketMap)marketMap.style(atlasCountry,localArea?nordMaps.ring(localArea,withinKm):[])
   draw(s)
 }
 // Labels share screen space with the pins. Use projections from the active
 // camera, including its pitch, instead of fixed coordinates on an image.
 function draw(s){
   if(!marketMap||s.frame||!isCurrent(s))return
   s.frame=requestAnimationFrame(()=>{s.frame=0;if(isCurrent(s)&&marketMap)paint(s)})
 }
 function paint(s){
   const m=marketMap,zoom=m.getZoom(),w=s.root.clientWidth,h=s.root.clientHeight
   const inFrame=p=>Number.isFinite(p.x)&&p.x>0&&p.y>0&&p.x<w&&p.y<h
   const group=[],blocks=[],next=new Set(),dir=lang==='fa'?'rtl':'ltr'
   const top=s.top.getBoundingClientRect().bottom+4
   const deck=s.bottom.getBoundingClientRect(),end=deck.width>w*.78?deck.top-6:h-48
   if(deck.width<=w*.78)blocks.push([deck.left-6,deck.top-6,deck.right+6,deck.bottom+6])
   const keys=s.controls.getBoundingClientRect()
   const addBlock=(x,y,width,height)=>blocks.push([x,y,x+width,y+height])
   addBlock(keys.left-3,keys.top-3,keys.width+6,keys.height+6)
   const free=(x,y,a,b)=>x>=4&&y>top&&x+a<w-4&&y+b<end&&!blocks.some(([l,t,r,bottom])=>x<r&&x+a>l&&y<bottom&&y+b>t)
   const put=(id,html,x,y)=>{
     let node=s.nodes.get(id)
     if(!node||node.content!==html){
       if(node)node.remove()
       const temp=document.createElement('template')
       temp.innerHTML=html
       node=temp.content.firstElementChild
       node.content=html
       s.nodes.set(id,node);s.labels.append(node)
     }
     next.add(id)
     node.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)'
   }
   const north=$('.sky-north')
   if(!north.hidden)north.style.setProperty('--turn',-m.bearing()+'deg')
   s.root.classList.toggle('at-street',zoom>8.6&&!s.tileError)
   for(const r of s.rows){
     const p=m.project(coord(r.data))
     if(!inFrame(p))continue
     const g=group.find(o=>Math.hypot(o.x-p.x,o.y-p.y)<(zoom<5.5?28:45))
     if(g)g.rows.push(r)
     else group.push({x:p.x,y:p.y,rows:[r]})
   }
   s.groups=group
   const mid=localArea&&!s.id?m.project(coord(localArea)):null
   const selected=group.find(g=>g.rows.some(r=>r.id===s.id))
   // Opposite sides for close towns such as Seljord and Oslo. A badge count
   // always means multiple venues. Exact overlaps can be browsed separately.
   group.forEach((g,i)=>{
     const many=g.rows.length>1
     const best=g.rows.find(r=>r.id===s.id)||g.rows[0]
     const first=placeName(best.data)
     const labelText=g.rows.every(row=>placeName(row.data)===first)?first:''
     const txt=labelText.length>21?labelText.slice(0,19)+'…':labelText
     const tip=g.rows.slice(0,4).map(v=>v.data.title+(v.approximate?' · '+areaOnly():'')).join(' · ')+(g.rows.length>4?' · +'+shiftNumber(g.rows.length-4):'')
     const labelWidth=Math.ceil(txt.length*7.6)+24
     const gap=many?20:16
     const near=group.some(q=>q!==g&&Math.abs(q.x-g.x)<44&&Math.abs(q.y-g.y)<42)
     const candidates=[
       {side:'left',x:g.x-labelWidth-gap,y:g.y-15},
       {side:'right',x:g.x+gap,y:g.y-15}
     ]
     if(g.x>w/2)candidates.reverse()
     candidates.push({side:'above',x:g.x-labelWidth/2,y:g.y-51},{side:'below',x:g.x-labelWidth/2,y:g.y+21})
     const open=txt&&zoom<10&&candidates.find(c=>free(c.x,c.y,labelWidth,30)&&
       !group.some(q=>q!==g&&q.x>c.x-20&&q.x<c.x+labelWidth+20&&q.y>c.y-20&&q.y<c.y+50))
     const type=g===selected?'chosen':many?'cluster':'dot'
     const approximate=g.rows.every(v=>v.approximate)||g===selected&&best.approximate
     const html=`<i>${many?shiftNumber(g.rows.length):approximate?'≈':''}</i>${open?'<b dir="auto">'+esc(txt)+'</b>':''}`
     const text=button('mapGroup:'+i,html,'atlas-pin '+(approximate?'area-pin ':'')+(open?.side||'')+' '+type+' '+dueTone(best.data)+(near?' snug':''),
       `data-count="${g.rows.length}" aria-label="${esc(tip)}" title="${esc(tip)}" aria-pressed="${selected===g}"`)
     put('pin'+best.id,text,g.x-21,g.y-21)
     addBlock(g.x-22,g.y-22,44,44)
     if(open)addBlock(open.x-2,open.y-3,labelWidth+4,36)
   })
   if(mid&&inFrame(mid)){
     const clash=group.some(g=>Math.hypot(g.x-mid.x,g.y-mid.y)<26)
     if(!clash){
       put('center','<i class="sky-center"></i>',mid.x-9,mid.y-9)
       addBlock(mid.x-21,mid.y-21,42,42)
     }
   }
   if(zoom<9.1||s.tileError){
     if(zoom<6.45){
       for(const [code,x,y,a] of [['NO',8,61.55,-53],['SE',15.6,62.35,-64]]){
         const p=m.project([x,y])
         if(!inFrame(p))continue
         const tilt=a-m.bearing()
         const country=countryName(code)
         const dx=lang==='fa'?28:Math.max(40,country.length*6)
         if(!free(p.x-dx,p.y-19,2*dx,38))continue
         put('country'+code,button('mapCountry:'+code,`<span style="transform:rotate(${tilt}deg)">${country}</span>`,
          'sky-name '+code,`dir="${dir}"`),p.x,p.y)
         addBlock(p.x-dx,p.y-31,2*dx,62)
       }
     }
     const limit=zoom<4.9?16:zoom<5.6?25:zoom<6.6?50:zoom<7.6?125:450
     const max=Math.min(Math.max(9,Math.round(w*(end-top)/16500)),46)
     let labeled=0
     for(const [k,place] of earth.towns.entries()){
       if(place.rank>limit||labeled>=max)break
       if(localArea&&localArea.name===place.name||atlasCountry&&place.k!==atlasCountry)continue
       const p=m.project(coord(place))
       if(!inFrame(p))continue
       const a=place.name.length*(place.rank<2?8.25:7.5)+24,b=32
       // Keep the town dot on its actual coordinate whichever side has space.
       const y=p.y-b/2,left=!free(p.x-10,y,a,b)
       const x=left?p.x-a+10:p.x-10
       if(left&&!free(x,y,a,b))continue
       const html=button('mapTown:'+k,`<i></i>${esc(place.name)}`,'sky-city city-'+place.k+(left?' align-left':'')+(place.rank===0?' capital':''),
         `dir="ltr" title="${esc(place.name+' · '+countryName(place.k))}"`)
       put('city'+k,html,p.x,p.y)
       addBlock(x-3,y-2,a+6,b+4)
       labeled++
     }
   }
   for(const [k,node] of s.nodes)if(!next.has(k)){node.remove();s.nodes.delete(k)}
 }
 function focusOn(s,k){
   const place=earth?.towns[k]
   if(!place||!isCurrent(s))return
   pickArea({...place,municipality:'',country:countryName(place.k)})
 }
 function country(k){
   if(!isOpen()||!both.includes(k)||!earth)return
   const s=session
   atlasCountry=k===atlasCountry?'':k;localArea=null
   refresh()
 }
 const localCenter=p=>[p.lng,p.lat]
 // Set the home camera against the usable part of the viewport, not the
 // area under the address bar, search, tour or device safe area.
 function overview(s,gl){
   const k=atlasCountry
   const w=s.root.clientWidth,h=s.root.clientHeight
   const a=s.top.getBoundingClientRect().bottom,b=s.bottom.getBoundingClientRect().top
   const wide=gl&&w>740&&w>h*1.15
   const heading=wide?(k==='SE'?-24:-37):0
   const width=Math.max(168,w-(w<640?30:115))
   const start=wide?$('.sky-actions').getBoundingClientRect().bottom+10:a
   const height=Math.max(155,wide?b-start-16:Math.min(h-45,2*Math.min(h/2-a,b-h/2))-(w<600?6:25))
   const frame=nordMaps.bounds(s.extents[k],width,height,heading,7)
   const zoom=frame.zoom+.055
   const shift=wide?(b+start-h)/2:0
   return {...frame,zoom,center:nordMaps.offset(frame.center,zoom,Math.sin(heading*Math.PI/-180)*shift,Math.cos(heading*Math.PI/-180)*shift)}
 }
 function placeView(s,center,zoom,pitch=0){
   const w=s.root.clientWidth,h=s.root.clientHeight,deck=s.bottom.getBoundingClientRect()
   const panel=deck.width<w*.65
   const horizontal=panel?(lang==='fa'?-1:1)*deck.width*.41:0
   const vertical=panel?0:Math.min(0,deck.top-h/2-64)
   return {center:nordMaps.offset(center,zoom,horizontal,vertical),zoom,pitch,bearing:0}
 }
 function camera(s,animate=true){
   if(!isCurrent(s)||!marketMap)return
   const m=marketMap
   const spot=s.rows.find(r=>r.id===s.id)
   const home=overview(s,m.gl)
   if(!spot&&!localArea&&s.tileError){s.tileError=false;clearTimeout(s.scan);notice(s,'')}
   let view=home
   if(spot)view=placeView(s,coord(spot.data),s.tileError?7:spot.approximate?8:13.7,!spot.approximate&&m.gl&&s.tilt?48:0)
   else if(localArea){
     const arc=nordMaps.ring(localArea,withinKm)
     const width=s.root.clientWidth,height=s.root.clientHeight
     const bottom=s.bottom.getBoundingClientRect()
     const panel=bottom.width<width*.65
     const available=panel?height-152:Math.min(height-s.top.getBoundingClientRect().bottom*2,2*(bottom.top-height/2))
     const fit=nordMaps.bounds(arc,Math.max(140,width-100-(panel?bottom.width:0)),Math.max(122,available-22),0,s.tileError?7:11)
     view=placeView(s,localCenter(localArea),fit.zoom,m.gl&&s.tilt?40:0)
   }
   m.min(Math.min(3.65,home.zoom-.35))
   m.to(view,animate?motion(spot||localArea?1570:1180):0)
   s.atHome=!spot&&!localArea
   draw(s)
 }
 function area(){
   const s=session
   if(!isOpen())return
   stop(s);s.id=''
   resetStreet(s)
   dock(s);camera(s)
   $('.area-selection')?.focus({preventScroll:true})
 }
 function home(){
   if(!isOpen())return
   atlasCountry='';localArea=null
   refresh()
 }
 function refresh(){
   if(!isOpen())return
   const s=session
   stop(s);s.id=''
   tilt(false,false)
   dock(s);camera(s)
 }
 function tilt(on,move=true){
   if(!isOpen()||!marketMap?.gl)return
   const s=session,m=marketMap
   if(!s.ready||s.tilt===on)return
   stop(s)
   s.tilt=on
   $('.sky-tilt').setAttribute('aria-pressed',String(on))
   $('.sky-tilt').lastChild.textContent=on?'2D':'3D'
   m.terrain(on)
   if(!move)return
   const pos=m.getCenter()
   if(on){
     s.lift={center:localCenter(pos),zoom:m.getZoom(),bearing:m.bearing(),home:s.atHome}
     const portrait=s.root.clientWidth<s.root.clientHeight
     const geographic=s.atHome&&m.getZoom()<6
     const turn=geographic?(portrait?10:-2):0
     const lift=geographic?(portrait?.09:.12):0
     m.to({center:localCenter(pos),zoom:m.getZoom()+lift,pitch:geographic?43:48,bearing:m.bearing()+turn},motion(1050))
   }else{
     const prev=s.lift
     m.to(prev||{center:localCenter(pos),zoom:m.getZoom(),bearing:0},motion(900))
     s.atHome=prev?.home||false;s.lift=null
   }
 }
 function stop(s){
   clearTimeout(s.timer)
   if(!s.play)return
   s.play=false
   s.root.classList.remove('is-playing')
   const play=$('.sky-play')
   if(play)play.outerHTML=playButton(s)
 }
 function tourNext(s){
   clearTimeout(s.timer)
   if(!s.play||!isCurrent(s))return
   s.timer=setTimeout(()=>{
     if(!s.play||!isCurrent(s))return
     const i=s.rows.findIndex(r=>r.id===s.id)+1
     if(i>=s.rows.length){stop(s);return}
     visit(s,s.rows[i].id,true)
   },6000)
 }
 function play(){
   const s=session
   if(!isOpen()||!s.rows.length)return
   if(s.play){stop(s);return}
   let at=s.rows.findIndex(r=>r.id===s.id)
   if(at<0||at===s.rows.length-1)at=0
   s.play=true;visit(s,s.rows[at].id,true)
 }
 function visit(s,id,auto=false){
   if(!isCurrent(s)||!s.rows.some(r=>r.id===id))return
   if(!auto){stop(s);resetStreet(s)}
   s.id=id
   s.lift=null
   dock(s)
   camera(s)
   if(auto)tourNext(s)
 }
 function step(dir){
   if(!isOpen())return
   const s=session,j=s.rows.findIndex(r=>r.id===s.id)
   const next=(s.rows.length+j+(dir==='next'?1:-1))%s.rows.length
   if(s.rows[next])visit(s,s.rows[next].id)
 }
 function pickPin(i){
   if(!isOpen()||!marketMap)return
   const s=session,g=s.groups[i]
   if(!g)return
   stop(s)
   if(g.rows.length===1){
     if(s.id===g.rows[0].id)marketDetails(s.id)
     else visit(s,g.rows[0].id)
     return
   }
   const box=nordMaps.bounds(g.rows.map(r=>coord(r.data)),s.root.clientWidth*.47,s.root.clientHeight*.36,0,17)
   if(box.zoom-marketMap.getZoom()<.65||box.zoom>10&&g.rows.some(r=>r.approximate)){
     // Identical coordinates remain individually accessible even at street scale.
     const venues=g.rows.map(r=>findMarket(r.id)).filter(Boolean)
     modal(`<div class="atlas cluster-list"><h3>${status(g.rows.length)}</h3>${marketPage(venues)}</div>`,'sheetbody market-sheet')
     sheet.querySelector('.cluster-list').venues=venues
     return
   }
   s.id='';s.atHome=false;s.lift=null
   tilt(false,false)
   dock(s)
   marketMap.to(box,motion(1200))
 }
 function notice(s,txt){
   if(!isCurrent(s))return
   const n=$('.sky-notice')
   n.hidden=!txt
   n.textContent=txt
 }
 function resetStreet(s){
   clearTimeout(s.scan)
   if(s.pendingStreet||s.tileError)notice(s,'')
   s.pendingStreet=false;s.tileError=false
 }
 function hasStreet(s,m){
   const row=s.rows.find(r=>r.id===s.id)
   let target=row?coord(row.data):localArea&&localCenter(localArea)
   if(target){
     const {x,y}=m.project(target)
     if(x<0||x>s.root.clientWidth||y<0||y>s.root.clientHeight)target=null
   }
   return m.hasStreet(target||localCenter(m.getCenter()),m.getZoom())
 }
 function checkStreet(s,m){
   clearTimeout(s.scan)
   if(m.getZoom()<8){
     if(s.pendingStreet||(!s.id&&!localArea&&s.tileError))resetStreet(s)
     return
   }
   resetStreet(s)
   if(hasStreet(s,m))return
   // A radio can stall without ever emitting a tile error. Start the deadline
   // once the camera settles and never extend it on unrelated tile events.
   s.pendingStreet=true;s.earlyScan=false
   notice(s,t('Laster gatekart …','Loading street map…','در حال بارگذاری نقشه خیابان‌ها…'))
   s.scan=setTimeout(()=>regional(s,m),3800)
 }
 function regional(s,m){
   if(!isCurrent(s)||!s.pendingStreet||m!==marketMap)return
   if(m.getZoom()<8||hasStreet(s,m)){resetStreet(s);return}
   s.pendingStreet=false;s.tileError=true
   notice(s,t('Gatekart utilgjengelig. Bruk områdekartet.','Street detail unavailable. The regional map still works.','جزئیات خیابان‌ها در دسترس نیست. نقشه منطقه فعال است.'))
   if(s.id||localArea)camera(s,false)
   else m.to({center:localCenter(m.getCenter()),zoom:7},motion(440))
 }
 function dispose(){
   const s=session
   if(!s)return
   session=null
   clearTimeout(s.timer)
   clearTimeout(s.scan)
   s.abort.abort()
   cancelAnimationFrame(s.frame)
   cancelAnimationFrame(s.resize)
   s.watch?.disconnect()
   if(marketMap)marketMap.remove()
   marketMap=null
 }
 function retire(s){
   if(!isCurrent(s))return
   stop(s)
   $('.sky-loading').innerHTML=`<span>${t('Kartet er utilgjengelig.','Map unavailable.','نقشه در دسترس نیست.')}</span>
     ${button('atlasMode:map',t('Prøv igjen','Retry','تلاش دوباره'),'sky-find')}
     ${button('atlasMode:list',t('Vis liste','Open list','نمایش فهرست'),'sky-find')}`
   $('.sky-loading').hidden=false
   s.root.classList.add('map-down')
 }
 function wire(s){
   const signal=s.abort.signal
   const grab=()=>{
     if(!isCurrent(s))return
     stop(s);s.atHome=false;s.lift=null
   }
   const on=(el,name,fn)=>el.addEventListener(name,fn,{signal})
   on(s.surface,'pointerdown',grab)
   on(s.surface,'wheel',grab)
   on(document,'visibilitychange',()=>{if(document.hidden)stop(s)})
   on(s.root,'focusin',e=>{if(e.target.closest('.town-lookup'))stop(s)})
   on(s.root,'click',e=>{
     if(e.target.closest('[data-do]:not([data-do="mapPlay"]),a'))stop(s)
   })
   on(document,'keydown',e=>{
     if(!isCurrent(s)||sheet.open||e.defaultPrevented||e.target.closest('.town-lookup,select,input,textarea'))return
     if(e.key==='Escape'){
       if(s.play)stop(s)
       else if(s.id)refresh()
       else if(localArea||atlasCountry||!s.atHome)home()
       else ops.atlasMode('list')
     }else if(s.id&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.target.closest('.sky-dock')){
       e.preventDefault()
       step((e.key==='ArrowRight')!==(lang==='fa')?'next':'prev')
     }
   })
   on(s.bottom,'keydown',e=>{if(e.target.closest('button')&&e.key==='Tab')stop(s)})
   s.watch=new ResizeObserver(()=>{
     if(!isCurrent(s))return
     cancelAnimationFrame(s.resize)
     s.resize=requestAnimationFrame(()=>{
       if(!isCurrent(s)||!marketMap)return
       const size=s.root.clientWidth+':'+s.root.clientHeight
       if(s.size!==size){
         const hadSize=!!s.size
         s.size=size;marketMap.resize()
         if(hadSize&&!s.tilt&&(s.atHome||s.id||localArea))camera(s,false)
       }
       draw(s)
     })
   })
   for(const node of [s.root,s.top,s.bottom])s.watch.observe(node)
   return {
     motion,grab,moving:()=>{if(isCurrent(s)&&s.pendingStreet)resetStreet(s)},draw:()=>draw(s),settle:()=>{
       if(!isCurrent(s))return
       draw(s)
       if(marketMap)checkStreet(s,marketMap)
     },
     click:p=>{
       if(!isCurrent(s)||!marketMap||marketMap.getZoom()>=7||s.id||localArea)return
       const k=under(p)
       if(k&&k!==atlasCountry)country(k)
     },
     hover:p=>{
       if(!isCurrent(s)||!marketMap)return
       const k=marketMap.getZoom()<7&&!s.id&&!localArea?under(p):''
       if(s.hover!==k){
         s.hover=k
         s.surface.classList.toggle('sky-over',!!k)
         marketMap.highlight(k)
       }
     },
     streets:ok=>{
       const m=marketMap
       if(!isCurrent(s)||!m||!s.pendingStreet)return
       if(ok&&hasStreet(s,m))resetStreet(s)
       if(!ok&&!s.earlyScan){
         s.earlyScan=true
         clearTimeout(s.scan)
         s.scan=setTimeout(()=>regional(s,m),650)
       }
     },
     ready:()=>{
       if(!isCurrent(s))return
       s.ready=true
       s.root.classList.add('sky-ready')
       $('.sky-loading').hidden=true
       // A deep link can finish moving before the renderer finishes loading.
       if(!s.pendingStreet&&marketMap?.getZoom()>=8)checkStreet(s,marketMap)
       if(marketMap?.gl){
         $('.sky-tilt').hidden=false
         $('.sky-north').hidden=false
       }
       draw(s)
     },
     noTerrain:()=>{
       if(!isCurrent(s))return
       notice(s,t('Høydedata mangler. Viser kart med skygger.','Height data unavailable. Showing shaded relief.','داده ارتفاع در دسترس نیست. نقشه با سایه‌روشن نمایش داده می‌شود.'))
     },
     noMap:()=>retire(s),fallback:()=>{
       if(!isCurrent(s))return
       preferFlat=true
       connect(s,false)
     }
   }
 }
 async function connect(s,gl){
   if(!isCurrent(s))return
   const id=++s.run
   // Keep the regional view if street detail has already failed.
   if(!s.tileError)resetStreet(s)
   if(marketMap)marketMap.remove()
   marketMap=null
   s.ready=false;s.tilt=false
   $('.sky-north').hidden=true;$('.sky-tilt').hidden=true
   const el=document.createElement('div')
   el.id='venue-map';el.setAttribute('role','region');el.setAttribute('aria-label',countryName(''))
   s.surface.replaceChildren(el)
   try{
     const renderer=gl?nordMaps.gpu:nordMaps.flat
     const m=await renderer(el,earth,s.events,overview(s,gl))
     if(!m)return
     if(!isCurrent(s)||id!==s.run){m.remove();return}
     marketMap=m
     s.root.dataset.engine=m.gl?'terrain':'flat'
     if(s.ready&&m.gl){$('.sky-tilt').hidden=false;$('.sky-north').hidden=false}
     dock(s)
     camera(s,false)
   }catch{
     if(!isCurrent(s)||id!==s.run)return
     if(gl)return s.events.fallback()
     retire(s)
   }
 }
 async function start(){
   const root=$('.sky')
   if(!root)return
   const s=session={
     root,run:0,frame:0,id:'',play:false,tilt:false,atHome:true,tileError:false,
     abort:new AbortController(),nodes:new Map(),labels:$('.sky-labels'),surface:$('.sky-surface'),
     top:$('.sky-top'),bottom:$('.sky-dock'),controls:$('.sky-switch'),groups:[],rows:[]
   }
   try{
     s.events=wire(s)
     await Promise.all([staffModule('cartography.js'),readEarth()])
     if(!isCurrent(s))return
     s.extents={}
     for(const k of both)s.extents[k]=earth.countries[k].flatMap(poly=>poly[0]).filter(p=>p[1]<73&&p[0]>0)
     s.extents['']=s.extents.NO.concat(s.extents.SE)
     dock(s)
     await connect(s,!preferFlat&&nordMaps.supportsGPU())
     if(isCurrent(s)&&s.initialLead)visit(s,s.initialLead)
   }catch{retire(s)}
 }
 Object.assign(ops,{
   mapCounts,mapListAll:()=>{close();ops.atlasMode('list')},
   moreStops,mapCountry:country,mapExtent:home,mapGroup:pickPin,mapInfo:help,mapExit:refresh,
   mapTown:i=>focusOn(session,+i),mapPlay:play,mapStep:step,mapStop:id=>visit(session,id),
   mapZoom:k=>{
     if(!isOpen()||!marketMap)return
     session.atHome=false;session.lift=null;marketMap.zoomBy(k==='in'?1:-1)
   },
   mapTilt:()=>{if(isOpen())tilt(!session.tilt)},
   mapNorth:()=>{
     if(!isOpen()||!marketMap)return
     const m=marketMap
     session.atHome=false;session.lift=null
     m.to({center:localCenter(m.getCenter()),zoom:m.getZoom(),bearing:0,pitch:session.tilt?52:0},motion(650))
   }
 })
 function update(){
   if(!isOpen()||!session.extents)return
   const s=session,track=$('.sky-track')?.scrollLeft
   const prev=s.id&&s.rows.find(r=>r.id===s.id)
   dock(s)
   if(track&&$('.sky-track'))$('.sky-track').scrollLeft=track
   if(!prev||!marketMap)return
   // Keep a correction in view, including after a long offline period.
   // Other updates (fees, deadlines) must respect the operator's camera.
   const next=s.id&&s.rows.find(r=>r.id===s.id)
   if(next&&samePin(prev,next))return
   if(!next)stop(s)
   s.lift=null
   camera(s,false)
 }
 function showLead(id){
   if(!isOpen())return
   if(!session.extents||!marketMap){session.initialLead=id;return}
   dock(session);visit(session,id)
 }
 return {view,active:isOpen,start,dispose,home,refresh,area,countryOf,showLead,update}
})()
