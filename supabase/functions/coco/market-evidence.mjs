// Source-backed facts from the signed desktop feed. A search is an attempt,
// not a claim that every event in a county has been found.
export const regions={
  NO:['Agder','Akershus','Buskerud','Finnmark','Innlandet','Møre og Romsdal','Nordland','Oslo','Rogaland','Telemark','Troms','Trøndelag','Vestfold','Vestland','Østfold'],
  SE:['Blekinge','Dalarna','Gotland','Gävleborg','Halland','Jämtland','Jönköping','Kalmar','Kronoberg','Norrbotten','Skåne','Stockholm','Södermanland','Uppsala','Värmland','Västerbotten','Västernorrland','Västmanland','Västra Götaland','Örebro','Östergötland']
}

function namedRegion(country,value){
 if(typeof value!=='string'||value.length>80)return
 const key=value.trim().normalize('NFC').toLowerCase().replace(/ (?:fylke|län)$/u,'')
 return regions[country]?.find(r=>key===r.toLowerCase()||country==='SE'&&key===r.toLowerCase()+'s')
}
function publicSource(value){
 if(typeof value!=='string'||value.length>480||/[\s\\<>]/.test(value))return
 try{
   const u=new URL(value)
   if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/\.[a-z]{2,}$/i.test(u.hostname)&&
      !/\.(?:localhost|local|internal|lan|home)$/i.test(u.hostname))return u.origin+u.pathname
 }catch{}
}
export function checkedAreas(coverage,day){
 if(!coverage)return {}
 if(!Array.isArray(coverage)||coverage.length>36)return {coverageIssues:1}
 const entries=[],used=new Set()
 for(const o of coverage){
   if(!o||!['NO','SE'].includes(o.country)||!['found','partial','none'].includes(o.outcome))continue
   const {checked,country,outcome}=o,region=namedRegion(country,o.region),source=publicSource(o.source)
   if(!region||!source||used.has(region)||typeof checked!=='string'||!/^\d{4}-\d\d-\d\d$/.test(checked)||
     !Number.isFinite(Date.parse(checked))||new Date(checked).toISOString().slice(0,10)!==checked||checked>day)continue
   entries.push({country,region,source,checked,outcome})
   used.add(region)
 }
 const issues=coverage.length-entries.length
 return {coverage:entries,...(issues?{coverageIssues:issues}:{})}
}

const sentence=(s,limit)=>typeof s==='string'&&s.trim().length<=limit&&
 !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>@]|(?:https?:|www\.|mailto:)/iu.test(s)?s.trim():''
export function vendorFacts(v){
 const evidence=sentence(v.vendorEvidence,300)
 const fit=['food_truck','food_vendor','invite_only','excluded'].includes(v.vendorFit)?v.vendorFit:null
 const method=['form','email','contact'].includes(v.applyMethod)?v.applyMethod:null
 return {
   ...(v.opportunityType==='permit'?{opportunityType:'permit'}:{}),
   ...(v.deadline&&typeof v.deadlineTime==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.deadlineTime)?{deadlineTime:v.deadlineTime}:{}),
   ...(fit?{vendorFit:fit==='food_truck'&&!evidence?'unknown':fit}:{}),
   ...(evidence?{vendorEvidence:evidence}:{}),
   ...(method?{applyMethod:method}:{})
 }
}
const nordicClock=new Intl.DateTimeFormat('sv-SE',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Oslo'})
export function draftAllowed(d,day,now=Date.now()){
 return !['invite_only','excluded'].includes(d.vendorFit)&&!['closed','not_open'].includes(d.applicationState)&&
   (!d.deadline||d.deadline>day||d.deadline===day&&(!d.deadlineTime||nordicClock.format(now)<d.deadlineTime))&&(!d.end||d.end>=day)
}
export function cleanIntro(s,d,day,now){
 const intro=sentence(s,540)
 if(!draftAllowed(d,day,now)||intro.length<35||/(?:\d[ ()-]*){8,}|\b[\w-]+\.(?:no|se|com|org)\b/iu.test(intro))return
 return intro
}
// Never attach text to a different edition, location or set of conditions.
export function matchesDraft(a,b){
 return !!a&&!!b&&['title','country','location','source','date','end','deadline','deadlineTime','applicationState','applyMethod','vendorFit','vendorEvidence','opportunityType','fee','requirements','terms']
   .every(k=>(a[k]||'')===(b[k]||''))
}

export function marketLetter(d,c,intro=''){
 const sv=d.country==='SE'
 const ask=d.applicationState!=='open'||d.vendorFit!=='food_truck'
 const missing=sv?'[saknas]':'[mangler]',s=k=>c[k]||missing
 const dates=d.date?' ('+d.date+(d.end&&d.date!==d.end?' – '+d.end:'')+')':''
 const place=d.title+' i '+d.location+dates
 const context=d.opportunityType==='permit'
   ? sv?'Vi är intresserade av ett foodtrucktillstånd i '+d.location+'. Finns det lediga platser och hur går vi vidare?':
     'Vi er interessert i å søke om plass for matvogn i '+d.location+'. Finnes det ledige plasser, og hvordan går vi frem?'
   : sv
   ? ask?'Tar ni emot foodtrucks på '+place+'? Vi är intresserade av att delta.':'Vi vill ansöka om en plats för vår foodtruck på '+place+'.'
   : ask?'Tar dere imot matvogner på '+place+'? Vi er interessert i å delta.':'Vi ønsker å søke om plass med matvogn på '+place+'.'
 const details=sv?['Vårt koncept','Platsbehov','Elbehov','Bilder','Dokumentation']:['Matkonsept','Plassbehov','Strømbehov','Bilder','Dokumentasjon']
 const askTerms=sv?'Kan ni bekräfta tillgänglighet, totalpris och villkor innan vi tar ställning till ett avtal?':
   'Kan dere bekrefte ledig plass, totalpris og vilkår før en eventuell avtale?'
 const body=[sv?'Hej!':'Hei!','',intro||context,'',
  details[0]+' · '+s('menu'),c.notes||'',details[1]+' · '+s('space'),details[2]+' · '+s('power'),
  c.photos?details[3]+'\n'+c.photos:'',c.certificates?details[4]+'\n'+c.certificates:'',
  '',intro?'':askTerms,'',sv?'Vänliga hälsningar':'Vennlig hilsen',s('contact'),s('name')+' · org.nr. '+s('org'),
  s('phone')+' · '+s('email'),c.site||''].join('\n').replace(/\n{3,}/g,'\n\n').trim()
 const label=sv?(ask?'Förfrågan om foodtruck':'Ansökan om foodtruckplats'):(ask?'Forespørsel om matvogn':'Søknad om matvognplass')
 return {body,subject:(label+' – '+c.name+' – '+d.title).replace(/[\r\n]/g,' ').slice(0,240),language:sv?'sv':'nb',enquiry:ask}
}
