// Portable proof of the actual QA run. Only screenshots from isolated local
// fixtures are bundled. Credentials, operator URLs and saved orders stay out.
import {readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
const scenes=[
 ['Order','Start at the truck','Customers who scan the market sign choose an open truck. A sign on the truck opens its menu immediately. Both skip the film.','Open trucks first · one truck per basket','market','Shared QR','menu','Taco QR'],
 ['Order','Two tacos, no onion','Open Pollo Asado on its own page. Choose “Uten løk”, add guacamole to both portions and leave the kitchen a note.','2 × (129 kr + 15 kr) = 288 kr','dish','Dish page','plate','Custom order'],
 ['Order','A basket that stays','The basket survived a reload. The server rechecked price, tax and availability. The customer can cancel, change the basket or retry a declined card.','The checkout used a local Stripe simulator. No card was charged.','basket','After reload','guest','Name & mobile number'],
 ['Order','When the signal drops','A previously loaded menu stays available if the network drops. Keep choosing dishes and editing the basket. Checkout waits for prices and availability to be confirmed.','A first visit needs a connection. This example uses one taco.','weak-signal/saved','Saved menu','weak-signal/basket','Basket offline'],
 ['Kitchen','Order #042','COCO checked a simulated Stripe payment before sending the order and instructions to the Taco kitchen. The Crêpe station received nothing.','The confirmation SMS was captured locally with a private status link.','receipt','Customer','new','COCO Taco'],
 ['Kitchen','What comes first?','“Neste” flags the oldest waiting ticket for each truck. At 80% of the estimate the timer turns amber. When overdue it turns red.','The second example advances the clock to 18 minutes on a 15-minute ticket.','new','New ticket','late','3 minutes late'],
 ['Kitchen','On the grill','“Start tilberedning” updates the customer receipt. The same receipt also updated on a second browser opened from the SMS link.','Preparation notes stay on the staff screen.','making','Customer','cook','Preparing'],
 ['Pickup','Ready to collect','One tap on “Klar” updated the customer screens and queued one pickup text. The pickup number is paired with its truck on the public display.','Two simulated texts in total. No live SMS or charge.','ready','Ready notice','board','Pickup display'],
 ['Pickup','Out of signal','If the signal drops after payment, the confirmed number stays on screen. Find the same number under the right truck on the pickup board.','Last confirmed pickup details only. The board example uses 140 simulated tickets.','saved-number','Saved number','board/390','Busy pickup board'],
 ['Office','Today at a glance','The dashboard shows the current location, opening state, next event and nearest application deadline. Pick the sales period and truck below.','The sample bookings and sales are isolated from the live site.','office/nb','Overview','office/sales','Revenue'],
 ['Office','Before you open','Choose “Sjekk nettbestilling” to see what is keeping a truck closed. Open the menu to add extras, set their prices and enter the allergens.','These are isolated examples. Only approve verified information.','office/setup','Opening checklist','office/recipe','Menu extras'],
 ['Office','Make a change','Open Edit to adjust menus or trucks. The microphone handles price, stock, hours and website text. Type when the browser cannot hear you.','When two trucks sell the same dish, COCO asks which one you mean.','office/menu','Menu editor','office/voice-choice','Clarification'],
 ['Office','Review before saving','Check the affected trucks and values before confirming. Edits are reversible from history, including after a page reload.','Norwegian, English and Persian · speech events simulated','office/voice-hours','Saturday hours','office/voice-fa','Persian preview'],
 ['Markets','Find an event','Ask the Grok desktop bot “Oppdater COCO”. In Markets choose “Hent fra Grok” and review the JSON. Check the organizer’s page before trusting a deadline.','Gray means unverified. A suggestion is never a booking.','office/public-map','Organizer map','office/details','Deadline & terms'],
 ['Markets','Your call to apply','“Utkast COCO” prepares a draft. In management, add the business profile once and use “Søk for meg”. Copy answers for official forms or review an email before sending.','Automatic research and outgoing business mail are off. No fees or terms were accepted.','office/market-list','Tracked opportunities','office/form-answers','Draft & form answers']
]
const bytes=async file=>(await readFile(file)).toString('base64')
const shots={}
for(const engine of ['chromium','webkit']){
 for(const key of new Set(scenes.flatMap(row=>[row[4],row[6]]))){
   const [folder,name]=key.includes('/')?key.split('/'):['walk',key]
   const path='.coco/'+folder+'/'+engine+'-'+name+'.png'
   const fallback=path.replace('public-map','map')
   shots[engine+key]='data:image/png;base64,'+await bytes(existsSync(path)?path:fallback)
 }
}
const fonts=await Promise.all([['f2','Display','400'],['f4','Sans','100 1000'],['brush','Coco','400']].map(async ([file,name,weight])=>`@font-face{font-family:${name};font-weight:${weight};src:url(data:font/woff2;base64,${await bytes('street-duo/assets/'+file+'.woff2')}) format('woff2')}`))
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'">
<title>COCO · Order #042</title>
<style>${fonts.join('')}
*{box-sizing:border-box}body{--accent:#ffdc36;--paper:#f9f6ee;background:var(--paper);color:#1b1a15;font:500 16px/1.46 Sans,Arial,sans-serif;margin:0}
a{color:inherit}button,select{font:inherit;color:inherit;cursor:pointer;min-height:44px;border:0;background:transparent}button:focus-visible,a:focus-visible,select:focus-visible{outline:3px solid #008377;outline-offset:4px}
header,footer,main{margin:auto;width:min(92%,1400px)}header,footer,.group{display:flex;align-items:center;justify-content:space-between;gap:14px}
header{height:84px;border-bottom:1px solid #1b1a1529}.brand{font:400 42px/1 Coco,cursive;letter-spacing:-2px}.tag{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:780}.tag:before{content:'';display:block;background:#f44a7e;border-radius:50%;width:9px;height:9px}
select,.controls{border:1px solid #1b1a1530;border-radius:30px;padding:8px 17px;font-weight:700;font-size:14px}.controls{padding:3px;display:flex}.controls button{padding:5px 16px;border-radius:24px;font-size:14px;min-height:38px}.controls [aria-pressed=true]{background:#191814;color:white}
main{min-height:calc(100svh - 174px);display:grid;grid-template-columns:minmax(300px,0.91fr) 1.56fr;gap:4%;align-items:center;padding:24px 0 28px}
.words{max-width:460px}.chip{background:var(--accent);padding:6px 12px;border-radius:30px;font-size:14px;font-weight:780;display:inline-block}
h1{margin:20px 0 22px;text-transform:uppercase;font:400 clamp(53px,5.4vw,91px)/1.05 Display,Impact,sans-serif;letter-spacing:-.015em;text-wrap:balance}
p{font-size:clamp(17px,1.34vw,22px);margin:0;max-width:38ch}.detail{margin-top:22px;border-inline-start:4px solid var(--accent);padding-left:15px;font-size:clamp(15px,1.05vw,18px);font-weight:670;color:#4d4a43}
.preview{display:flex;gap:clamp(12px,2.4vw,36px);align-items:center;justify-content:center;min-width:0}
figure{margin:0;display:flex;flex-direction:column;align-items:center;min-width:0;max-width:48%}figure img{display:block;max-height:clamp(380px,calc(100svh - 262px),870px);height:auto;width:auto;max-width:100%;border:6px solid #191915;border-radius:31px;box-shadow:0 15px 34px -18px #19191560}
figcaption{font-size:14px;font-weight:780;text-align:center;margin-top:13px}.smallswitch{display:none}
footer{min-height:90px;border-top:1px solid #1b1a1529;padding:12px 0}.step{border:1px solid #1b1a1530;border-radius:36px;font-weight:760;padding:10px 22px}.step:disabled{opacity:.34;cursor:default}.next{background:#161612;color:#fff}.step:not(:disabled):hover{background:var(--accent);color:#14120e}
.position{display:flex;align-items:center;gap:15px;font-size:14px;font-weight:740;font-variant-numeric:tabular-nums}.bar{display:flex;gap:4px}.bar button{padding:0 1px;width:clamp(15px,2.65vw,44px);position:relative}.bar button:before{display:block;content:'';height:5px;border-radius:9px;background:#dcd9d0}.bar button[aria-current=true]:before{background:#181814}.bar button:hover:before{background:#fb4382}
@media(max-width:960px){header{height:74px}.brand{font-size:35px}main{display:block;min-height:unset}.words{max-width:none;text-align:center}h1{font-size:49px;margin:13px 0 15px}p{margin:auto;font-size:17px;max-width:58ch}.detail{margin:14px auto 22px;border:0;padding:0;font-size:15px}.preview{gap:15px}figure img{max-height:64svh}.bar{gap:2px}.bar button{width:19px}}
@media(max-width:680px){header{height:auto;min-height:65px;flex-wrap:wrap;gap:6px;padding:8px 0}.group{gap:10px}.tag{font-size:12px}.controls button{font-size:13px;padding:4px 12px}.live{display:none}select{width:100%;font-size:14px;padding:5px 10px;min-height:38px;border:1px solid #19191524}main{padding:12px 0 95px}.words{text-align:left}.chip{font-size:12px;padding:4px 10px}h1{font-size:clamp(33px,9.1vw,48px);margin:10px 0}p{font-size:15px}.detail{font-size:14px;margin:9px 0 15px}.smallswitch{display:flex;justify-content:center;width:fit-content;margin:12px auto;max-width:100%}figure{max-width:100%}figure img{max-height:unset;width:min(85vw,366px);border-width:5px}figure:not(.shown){display:none}figcaption{display:none}footer{position:fixed;bottom:0;left:0;right:0;background:var(--paper);width:100%;padding:10px 4% calc(env(safe-area-inset-bottom,0px) + 10px);min-height:72px}.bar{display:none}.step{padding:8px 16px;font-size:14px}.position{font-size:13px}.group:first-child{margin-right:auto}}
</style></head><body>
<header><div class="group"><span class="brand">Coco</span><span class="tag">Local demo</span></div>
<div class="group"><div class="controls" aria-label="Browser profile"><button data-device="chromium">Pixel 7</button><button data-device="webkit">iPhone 13</button></div><a class="live" href="https://abdir3.github.io/street-duo/" target="_blank" rel="noreferrer">Live site ↗</a></div><select id="jump" aria-label="Choose a scene"></select></header>
<main><section class="words" aria-live="polite"><span class="chip"></span><h1></h1><p id="summary"></p><p class="detail"></p></section>
<section><div class="controls smallswitch" aria-label="Choose a screen"><button></button><button></button></div><div class="preview"><figure><img><figcaption></figcaption></figure><figure><img><figcaption></figcaption></figure></div></section></main>
<footer><button class="step prev">← Back</button><div class="position"><span id="n"></span><div class="bar"></div></div><button class="step next">Next →</button></footer>
<script>
const scenes=${JSON.stringify(scenes)},shots=${JSON.stringify(shots)}
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const phone=matchMedia('(max-width:680px)')
let i=0,device='chromium',side=0
function render(scroll=false){
 const r=scenes[i]
 document.body.style.setProperty('--accent',({Kitchen:'#43dcc5',Office:'#ff9fc2',Markets:'#43dcc5'})[r[0]]||'#ffdc36')
 $('.chip').textContent=r[0]+'  /  '+String(i+1).padStart(2,'0')
 $('h1').textContent=r[1];$('#summary').textContent=r[2];$('.detail').textContent=r[3]
 $('#jump').value=i
 all('figure').forEach((f,k)=>{
   const text=r[k*2+5]
   f.classList.toggle('shown',side===k)
   f.querySelector('img').src=shots[device+r[4+k*2]]
   f.querySelector('img').alt=r[0]+' · '+text
   f.querySelector('figcaption').textContent=text
   const toggle=all('.smallswitch button')[k]
   toggle.textContent=text;toggle.setAttribute('aria-pressed',String(k===side))
 })
 all('[data-device]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.device===device)))
 all('.bar button').forEach((b,j)=>b.setAttribute('aria-current',String(i===j)))
 $('.prev').disabled=i===0&&(!phone.matches||side===0)
 $('.next').textContent=i===scenes.length-1&&(!phone.matches||side===1)?'Restart ↻':'Next →'
 $('#n').textContent=(i+1)+' / '+scenes.length
 if(scroll)scrollTo(0,0)
}
function jump(j,k=0){side=k;i=(j+scenes.length)%scenes.length;render(true)}
function step(inc){
 if(inc<0&&$('.prev').disabled)return
 if(phone.matches&&side+inc>=0&&side+inc<=1){side+=inc;render();return}
 jump(i+inc,phone.matches&&inc<0?1:0)
}
scenes.forEach((r,j)=>{
 const option=document.createElement('option');option.value=j;option.textContent=(j+1)+'  ·  '+r[1];$('#jump').append(option)
 const b=document.createElement('button');b.title=r[1];b.setAttribute('aria-label',r[1]);b.onclick=()=>jump(j);$('.bar').append(b)
})
$('#jump').onchange=e=>jump(+e.target.value)
all('[data-device]').forEach(b=>b.onclick=()=>{device=b.dataset.device;render()})
all('.smallswitch button').forEach((b,k)=>b.onclick=()=>{side=k;render()})
$('.prev').onclick=()=>step(-1);$('.next').onclick=()=>step(1)
addEventListener('keydown',e=>{if(e.target.tagName==='SELECT')return;if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)})
phone.addEventListener('change',()=>render())
render()
</script></body></html>`
await writeFile('.coco/COCO-review.html',html)
console.log('Portable walkthrough:',scenes.length,'scenes,',Object.keys(shots).length,'screens.')
