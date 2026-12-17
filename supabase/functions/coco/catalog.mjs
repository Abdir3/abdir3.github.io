// The six existing dishes can be browsed. Only a staff review can make them sellable.
export const initial = {
  currency:'NOK', eta:15, stops:[], pause:[],
  trucks:[
    {id:'taco',name:'COCO Taco',paint:'gold'},
    {id:'gyros',name:'Holy Gyros',paint:'aqua'},
    {id:'crepe',name:'Holy Crêpe',paint:'pink'},
    {id:'thai',name:'Thai Food',paint:'coral'},
    {id:'truck5',name:'',paint:'lilac',number:5,draft:true},
    {id:'truck6',name:'',paint:'lime',number:6,draft:true}
  ],
  menu:[['pollo','taco',129,'Pollo Asado'],['birria','taco',149,'Birria'],['verde','taco',119,'Verde'],
    ['berry','crepe',99,'Berry Bliss'],['choco','crepe',109,'Choco Banana'],['lemon','crepe',79,'Citron']]
    .map(([id,truck,price,title])=>({id,truck,price,title,verified:false,vat:15,
      omit:truck==='taco'?['Løk','Koriander']:[],extras:truck==='taco'?[{name:'Guacamole',price:15,allergens:''}]:[{name:'Krem',price:15,allergens:'Melk'}]}))
}
export function requireOK(value,message='invalid',status=400){
  if(!value)throw Object.assign(new Error(message),{status})
}
const validId=s=>typeof s==='string'&&/^[a-z0-9_-]{1,60}$/i.test(s)&&!Object.hasOwn(Object.prototype,s)
export const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)
const str=(s,n,optional=false)=>typeof s==='string'&&s.length<=n&&(optional||s.trim().length>0)
const price=p=>Number.isInteger(p)&&p>=1&&p<=9999
const eta=p=>Number.isInteger(p)&&p>=1&&p<=180
export const weekdays=['mon','tue','wed','thu','fri','sat','sun']
const oslo=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function withinHours(hours,at=new Date()){
  if(!hours)return true
  const parts=Object.fromEntries(oslo.formatToParts(at).map(x=>[x.type,x.value]))
  const day=parts.weekday.toLowerCase(),time=parts.hour+':'+parts.minute
  const current=hours[day],previous=hours[weekdays[(weekdays.indexOf(day)+6)%7]]
  // Changing one weekday by voice must not implicitly close the other six.
  if(!current&&hours.manual===true)return true
  const spansMidnight=r=>r&&r[0]>r[1]
  return !!((current&&time>=current[0]&&(spansMidnight(current)||time<current[1]))||
    (spansMidnight(previous)&&time<previous[1]))
}
const validClock=v=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)
const photoOK=v=>typeof v==='string'&&v.length<105000&&/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)
export function validate(c){
  requireOK(c.currency==='NOK'&&eta(c.eta)&&Array.isArray(c.pause)&&Array.isArray(c.stops))
  for (const arr of [c.trucks,c.menu]) requireOK(Array.isArray(arr)&&new Set(arr.map(x=>x.id)).size===arr.length&&arr.every(x=>validId(x.id)))
  requireOK(c.pause.every(id=>c.trucks.some(v=>v.id===id)))
  if(c.copy!==undefined){
    requireOK(c.copy&&typeof c.copy==='object'&&!Array.isArray(c.copy))
    for(const [k,v] of Object.entries(c.copy)){
      requireOK(['order','intro','pickup'].includes(k)&&v&&typeof v==='object'&&!Array.isArray(v))
      for(const [lang,s] of Object.entries(v))requireOK(['nb','en','fa'].includes(lang)&&str(s,k==='order'?24:160))
    }
  }
  for(const t of c.trucks){
    requireOK(str(t.name,46,t.draft||t.archived)&&(!t.eta||eta(t.eta))&&(!t.location||str(t.location,140)))
    if(t.image)requireOK(photoOK(t.image),'image')
    if(t.hours!==undefined){
      requireOK(t.hours&&typeof t.hours==='object'&&!Array.isArray(t.hours),'hours')
      for(const [day,time] of Object.entries(t.hours)){
        if(day==='manual')requireOK(typeof time==='boolean','hours')
        else requireOK(weekdays.includes(day)&&Array.isArray(time)&&time.length===2&&time.every(validClock)&&time[0]!==time[1],'hours')
      }
    }
  }
  for(const p of c.menu){
    requireOK(price(p.price)&&c.trucks.some(t=>t.id===p.truck))
    if(p.verified)requireOK([0,15,25].includes(p.vat),'vat')
    if(p.image)requireOK(photoOK(p.image),'image')
    if(p.category!==undefined)requireOK(str(p.category,36,true),'category')
    if(p.verified)requireOK(str(p.title,70)&&str(p.allergens,150)&&!/^spør oss|^ask us/i.test(p.allergens),'allergens')
    for(const s of p.omit||[])requireOK(str(s,70))
    for(const x of p.extras||[])requireOK(str(x.name,70)&&price(x.price)&&(!p.verified||str(x.allergens,150)),'extras')
  }
  return c
}
export const openTruck=(c,id)=>c.trucks.find(t=>t.id===id&&!t.draft&&!t.archived&&!c.pause.includes(id)&&withinHours(t.hours))
export function quote(c,p){return priced(c,p,false)}
// This result cannot authorize payment or be saved as a sale.
export function demoQuote(c,p){return priced(c,p,true)}
function priced(c,p,practice){
  const truck=openTruck(c,p.truck)
  requireOK(truck&&(truck.location||practice),'closed',409)
  requireOK(Array.isArray(p.items)&&p.items.length&&p.items.length<=500)
  let cents=0
  const items=p.items.map(i=>{
    const dish=c.menu.find(m=>m.id===i.id&&m.truck===truck.id)
    requireOK(dish&&(practice||dish.verified===true)&&!dish.hidden&&!dish.sold,'unavailable',409)
    requireOK(Number.isInteger(i.qty)&&i.qty>0&&i.qty<=999&&str(i.note??'',220,true))
    if(!practice)requireOK([0,15,25].includes(dish.vat),'vat',409)
    const pick=(ids,options)=>{
      requireOK(Array.isArray(ids)&&ids.length<=options.length&&new Set(ids).size===ids.length)
      return ids.map(k=>{requireOK(Number.isInteger(k)&&options[k]!==undefined,'changed',409);return options[k]})
    }
    const omit=pick(i.omit||[],dish.omit||[]),extras=pick(i.extras||[],dish.extras||[])
    const price=dish.price+extras.reduce((n,x)=>n+x.price,0)
    const gross=price*100*i.qty
    cents+=gross
    if(practice)return {id:i.id,qty:i.qty,price,title:dish.title,note:(i.note||'').trim(),omit,extras}
    const vatCents=Math.round(gross*dish.vat/(100+dish.vat))
    return {id:i.id,qty:i.qty,price,title:dish.title,allergens:dish.allergens,note:(i.note||'').trim(),omit,extras,vat:dish.vat,vatCents}
  })
  requireOK(cents===p.cents&&cents<=99999999,'changed',409)
  if(practice)return {items,cents,location:truck.location||truck.name,truckName:truck.name,eta:truck.eta||c.eta}
  const vatCents=items.reduce((sum,item)=>sum+item.vatCents,0)
  return {items,location:truck.location,truckName:truck.name,eta:truck.eta||c.eta,cents,vatCents,netCents:cents-vatCents,
    pickupText:c.copy?.pickup||{}}
}
