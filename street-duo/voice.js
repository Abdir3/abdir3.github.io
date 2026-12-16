'use strict'
// Loaded for management only. These helpers return local proposals. They have
// no ability to write data and never send a transcript to the COCO backend.
const voiceAll=s=>/^(?:all(?: (?:food )?trucks)?|alle(?: (?:mat)?vogn(?:er|ene))?|همه(?: ماشین ها)?)$/iu.test(fold(s))
const voiceFork=(plan,vehicles,lineFor,all=false)=>{
 const choices=vehicles.filter(v=>!v.archived&&v.name).map(v=>({id:v.id,label:displayTruck(v),line:lineFor(displayTruck(v))}))
 if(all&&choices.length>1)choices.push({id:'both',label:truckName('both'),line:lineFor('all trucks')})
 if(!choices.length)throw problem(voiceErrors().truck)
 plan.choices[plan.index]=choices
 throw problem(t('Hvilken vogn mener du?','Which truck do you mean?','منظورتان کدام ماشین است؟'))
}
function voicePublicText(text){
 const input=text.trim().replace(/^(please|kan du|لطفا)\s+/iu,'')
 const m=input.match(/^(?:set|change|update|edit|sett|endre|bytt|oppdater)\s+(?:the\s+)?(?:(norwegian|english|persian|farsi|norske?|engelske?|persiske?)\s+)?(?:(?:text|teksten) (?:of|on|for|på|i) (?:the )?)?(order(?: food)? button|order button text|homepage button|bestill(?: mat)?[ -]?knappen|bestillingsknappen|truck (?:selection )?intro|intro(?:en)?|teksten ved vognvalg|pickup (?:instructions|text)|hentetekst(?:en)?|henteinstruks(?:en|joner)?)\s+(?:to|til|med)\s+(.+)$/iu)
 const fa=!m&&input.match(/^(?:متن )?(دکمه سفارش|معرفی|راهنمای تحویل|متن تحویل) (?:را |رو )?به (.+?)(?: تغییر بده| تغییر بدهید| عوض کن| کن)$/u)
 if(!m&&!fa)return null
 const token=m?fold(m[2]):fa[1],loc=m?fold(m[1]||''):''
 const field=/button|knappen|دکمه/.test(token)?'order':/pickup|hente|تحویل/.test(token)?'pickup':'intro'
 const language=/^eng/.test(loc)?'en':/^nor/.test(loc)?'nb':/^per|farsi/.test(loc)?'fa':({'en-US':'en','nb-NO':'nb','fa-IR':'fa'})[voiceLang]||lang
 const value=(m?m[3]:fa[2]).trim().replace(/^[«“"](.+)[»”"]$/u,'$1').trim()
 return {field,language,value}
}
const spokenDays=[
 ['monday','mandag','دوشنبه','دو شنبه'],['tuesday','tirsdag','سه شنبه','سهشنبه'],
 ['wednesday','onsdag','چهارشنبه','چهار شنبه'],['thursday','torsdag','پنجشنبه','پنج شنبه'],
 ['friday','fredag','جمعه'],['saturday','lørdag','شنبه'],['sunday','søndag','یکشنبه','یک شنبه']
]
function spokenClock(value){
 const m=value.trim().match(/^(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?$/)
 if(!m)return ''
 let hour=+m[1]
 if(hour>=24||+m[2]>=60||m[3]&&(!hour||hour>12))return ''
 if(m[3])hour=hour%12+(m[3]==='pm'?12:0)
 return String(hour).padStart(2,'0')+':'+(m[2]||'00')
}
function spokenHours(line){
 let s=fold(line).replace(/^(?:set|change|sett|endre|oppdater) (?:the )?/u,'').replace(/^(?:(?:opening )?hours|åpningstid(?:er|ene)?|åpent|ساعت کار|ساعات کار) (?:on |på |for |روز )?/u,'')
 const index=spokenDays.findIndex(names=>names.some(day=>s.startsWith(day+' ')))
 if(index<0)return null
 const day=spokenDays[index].find(k=>s.startsWith(k+' '))
 s=s.slice(day.length).trim().replace(/^(?:(?:opening )?hours|open|åpningstid(?:er|ene)?|åpent|ساعت کار|ساعات کار) /u,'')
 const before=s.match(/^(?:on|at|for|på|hos|در|برای) (.+?) (?=(?:fra |from |kl|از |\d))/u)
 if(before)s=s.slice(before[0].length)
 const match=s.match(/^(?:fra |from |to |til |از )?(?:kl\.? |klokka |klokken |ساعت )?(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:to|til|[-–]|تا)\s*(?:kl\.? |klokka |klokken |ساعت )?(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)(?: (?:for|on|at|på|hos|برای|در) (.+))?$/u)
 const start=match&&spokenClock(match[1]),end=match&&spokenClock(match[2])
 if(!start||!end||start===end||before&&match[3])throw problem(t('Når åpner og stenger vognen? Bruk for eksempel 12:00–20:00.','What are the opening and closing times? Use 12:00–20:00.','ساعت شروع و پایان چیست؟ نمونه ۱۲:۰۰ تا ۲۰:۰۰.'))
 return {index,start,end,scope:before?.[1]||match[3]}
}
function proposeOffice(line,plan,{change,vehicle,editFood,fail}){
 const text=voicePublicText(line)
 if(text){
   const {field,language,value}=text,limit=field==='order'?24:160
   if(!value||value.length>limit||/[<>\p{Cc}]/u.test(value))
     throw problem(t('Bruk ren tekst. Maks antall tegn','Use plain text. Character limit','فقط متن ساده. حداکثر تعداد نویسه')+' '+limit)
   const labels={nb:'Norsk',en:'English',fa:'فارسی'}
   const copy=plan.next.copy??={},values=copy[field]??={}
   const before=values[language]||(field==='order'?{nb:'Bestill mat',en:'Order food',fa:'سفارش غذا'}[language]:'—')
   if(before===value)fail('unchanged')
   values[language]=value
   change(copyLabels()[field]+' · '+labels[language]+' · '+before+' → '+value)
   return true
 }
 const hours=spokenHours(line)
 if(hours){
   const {index,start,end,scope}=hours
   const candidates=plan.vehicles.filter(v=>!v.archived&&!v.draft&&v.name)
   if(!scope&&candidates.length!==1)voiceFork(plan,candidates,v=>dayNames()[index]+' '+start+'–'+end+' for '+v,true)
   const trucks=!scope?candidates:voiceAll(scope)?candidates:[vehicle(scope)]
   const key=weekdays[index]
   let changed=false
   for(const v of trucks){
     const h=v.hours??={manual:true},old=h[key]
     if(old&&old[0]===start&&old[1]===end)continue
     const before=old?old.join('–'):h.manual?t('Manuell','Manual','دستی'):t('Stengt','Closed','بسته')
     h[key]=[start,end]
     const overnight=end<start?' ('+t('neste dag','next day','روز بعد')+')':''
     change(displayTruck(v)+' · '+dayNames()[index]+' · '+before+' → '+start+'–'+end+overnight+' · Oslo','trucks')
     changed=true
   }
   if(!changed)fail('unchanged')
   plan.next.trucks=plan.vehicles
   return true
 }
 const stock=fold(line).match(/^(?:mark |merk |marker |sett )?(.+?) (?:as |som |is |er |را |رو )?(sold out|utsolgt|out of stock|available|tilgjengelig|back in stock|ناموجود|موجود)(?: کن)? (?:on|for|at|på|i|در|برای) (.+)$/u)
 const swapped=!stock&&fold(line).match(/^(?:mark |merk |marker |sett )?(.+?) (?:on|for|at|på|i|در|برای) (all(?: trucks)?|alle (?:mat)?vogn(?:er|ene)|همه ماشین ها) (?:as |som |را |رو )?(sold out|utsolgt|available|tilgjengelig|ناموجود|موجود)(?: کن)?$/u)
 if(stock||swapped){
   const [,name,state,scope]=stock||['',swapped[1],swapped[3],swapped[2]]
   const all=voiceAll(scope),truck=all?null:vehicle(scope)
   const items=dishMatches(name,plan).filter(p=>truck?p.truck===truck.id:plan.vehicles.some(v=>v.id===p.truck&&!v.draft))
   if(!items.length||new Set(items.map(x=>x.truck)).size!==items.length)fail('dish')
   const next=/sold out|utsolgt|out of stock|ناموجود/.test(state)
   const changed=items.filter(p=>!!p.sold!==next)
   if(!changed.length)fail('unchanged')
   for(const p of changed){
     p.sold=next
     editFood(p,nameOf(p)+' · '+(next?sold():t('Tilgjengelig','Available','موجود')))
   }
   if(all)plan.menuTruck='both'
   return true
 }
 return false
}
