import test from 'node:test'
import assert from 'node:assert/strict'
import {providers} from './provider-fixture.mjs'
import {normalizeMarket,parseLeads} from '../supabase/functions/coco/markets.mjs'

const lead={name:'Torgets mathelg',place:'Oslo',region:'Oslo',start:'2030-07-20',end:'2030-07-22',verified:true,deadline:'2030-03-01',
 evidence:'Matvogner 1. mars 2030',fee:'1200 kr + strøm',requirements:'Vann',terms:'Ingen binding før kontrakt',source:'https://arrangor.example.invalid/info',apply:'mailto:stands@example.invalid',lat:59.9,lng:10.8}
const company={org:'123456789',name:'Kitchen fixture',email:'owner@example.invalid',contact:'Ada',phone:'+4790000000',menu:'Tacos',space:'6 m × 3 m',power:'16A'}
const id=()=>crypto.randomUUID()
const review=r=>({market:r.market,id:r.id,changed:r.changed,confirm:r.id,subject:r.contents.subject,body:r.contents.body,to:r.contents.recipient,fee:r.contents.fee,terms:r.contents.terms})
test('Imported facts require organizer links and a separate deadline review',()=>{
 assert.equal(normalizeMarket(lead).verified,false)
 assert.equal(normalizeMarket({...lead,evidence:''},'reviewed').verified,false)
 assert.throws(()=>parseLeads([lead,lead]),/duplicate/)
 const privateUrl=new URL('https://example.invalid')
 privateUrl.username='test'
 privateUrl.password='invalid'
 for(const input of [{source:''},{apply:'javascript:alert(1)'},{source:'data:text/html,a'},{source:privateUrl.href},{apply:'mailto:first@example.invalid?bcc=other@example.invalid'},{start:'2030-02-31'},{lat:120},{end:'2022-01-01'}])assert.throws(()=>parseLeads([{...lead,...input}]))
})
test('Market drafts, signed-in owner approval, immutable delivery and atomic quotas',async t=>{
 const sent=[],searches=[]
 let timeout=false
 const p=await providers({env:{XAI_ENABLED:'true',XAI_API_KEY:id(),XAI_MODEL:'fixture',XAI_DAILY_LIMIT:'2',
  APPLICATION_EMAIL_ENABLED:'true',APPLICATION_FROM:'office@example.invalid',RESEND_API_KEY:id()},
  marketTransport:async(url,params)=>{
   const body=JSON.parse(params.body)
   if(url==='https://api.x.ai/v1/responses'){
     searches.push(body)
     assert.equal(body.store,false)
     const content=body.tools?JSON.stringify([lead,{name:'Missing source'}]):'Et utkast med matvognen vår.'
     return Response.json({output:[{type:'message',content:[{type:'output_text',text:content}]}]})
   }
   assert.equal(url,'https://api.resend.com/emails')
   sent.push({key:params.headers['Idempotency-Key'],body})
   if(timeout)throw Error('An ambiguous network failure')
   return Response.json({id:id()})
  }})
 t.after(p.close)
 await p.op('staff',{email:'taco@example.invalid',role:'kitchen',truck:'taco'})
 await p.op('staff',{email:'crepe@example.invalid',role:'manager'})
 for(const action of ['letters','letterSend','marketSave','importMarkets','profileSave','marketSearch']){
   await assert.rejects(p.command(action),/denied/)
   await assert.rejects(p.command(action,{},'taco'),/denied/)
 }
 assert.equal((await p.op('desk')).leads.length,3)
 const search=await Promise.allSettled([p.op('marketSearch'),p.op('marketSearch')])
 assert.equal(search.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(searches.length,1)
 const source=(await p.op('desk')).leads.find(l=>l.data.title===lead.name)
 assert.equal(source.data.verified,false)
 await assert.rejects(p.op('importMarkets',{items:[lead]}),/confirm/)
 await p.op('importMarkets',{items:[lead],reviewed:true})
 assert.equal((await p.op('desk')).leads.length,4)
 const record=await p.op('marketSave',{id:source.id,data:{...source.data,verified:true}})
 assert.equal(record.data.verified,true)
 assert.equal((await p.op('desk')).leads.length,3)
 await assert.rejects(p.op('letterDraft',{market:source.id}),/profileMissing/)
 await p.op('profileSave',{data:company})
 const draft=await p.op('letterDraft',{market:source.id,grok:true})
 assert.equal(draft.contents.generated,true)
 assert.equal(searches.length,2)
 assert.equal(sent.length,0)
 await assert.rejects(p.op('letterDraft',{market:source.id,grok:true}),/dailyLimit/)
 await assert.rejects(p.command('letterSend',review(draft),'crepe'),/denied/)
 await assert.rejects(p.op('letterSend',{...review(draft),fee:'0'}),/confirm/)
 const revised=await p.op('letterReview',{...review(draft),body:'Vår endelige tekst.'})
 assert.equal(sent.length,0)
 await assert.rejects(p.op('letterSend',review(draft)),/stale|confirm/)
 const tries=await Promise.allSettled([p.op('letterSend',review(revised)),p.op('letterSend',review(revised))])
 assert.equal(tries.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(sent.length,1)
 assert.equal(sent[0].body.text,'Vår endelige tekst.')
 assert.deepEqual(sent[0].body.to,['stands@example.invalid'])
 const letters=await p.op('letters',{market:source.id})
 assert.equal(letters[0].state,'sent')
 assert.equal(letters[0].contents.body,sent[0].body.text)
 assert.equal((await p.op('desk')).records.find(r=>r.id===source.id).data.status,'sent')
 const target=await p.op('marketSave',{id:id(),data:{...source.data,title:'Webform',apply:'https://apply.example.invalid/form'}})
 const form=await p.op('letterDraft',{market:target.id})
 await assert.rejects(p.op('letterSend',review(form)),/notMail/)
 timeout=true
 const other=await p.op('marketSave',{id:id(),data:{...source.data,title:'Network'}})
 const uncertain=await p.op('letterDraft',{market:other.id})
 assert.equal((await p.op('letterSend',review(uncertain))).state,'unknown')
 await assert.rejects(p.op('letterDraft',{market:other.id}),/mailBusy/)
 assert.equal(sent.length,2)
})
test('Public stops update atomically only for an accepted market chosen for publication',async t=>{
 const p=await providers();t.after(p.close)
 const data={...normalizeMarket(lead),status:'confirmed',publish:true,truck:'taco',hours:'12–20'}
 const row=await p.op('marketSave',{id:id(),data})
 const list=await p.command('catalog')
 assert.equal(list.config.stops.length,1)
 assert.equal(list.config.stops[0].fee,undefined)
 assert.equal(list.config.stops[0].apply,undefined)
 await assert.rejects(p.op('marketSave',{id:id(),data:{...data,title:'Also same time'}}),/collision/)
 await p.op('marketSave',{...row,data:{...data,publish:false}})
 assert.equal((await p.command('catalog')).config.stops.length,0)
 await assert.rejects(p.op('marketSave',row),/stale/)
})
