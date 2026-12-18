import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {privateFile,registerMT,inspectSecrets,vippsHook} from '../server/vipps-setup.mjs'
import {mtEvents} from '../supabase/functions/coco/vipps-mt.mjs'

const prefix='COCO_TEST_VIPPS_'
const inputs={[prefix+'MSN']:'112233',[prefix+'CLIENT_ID']:randomUUID(),[prefix+'CLIENT_SECRET']:randomUUID(),[prefix+'SUBSCRIPTION_KEY']:randomUUID()}
const text=v=>createHash('sha256').update(v).digest('hex')
const entry=(name,v)=>({name,value:text(v)})
const ready=[entry('COCO_SITE_TEST','enabled'),entry('PAYMENTS_ENABLED','false'),entry('SMS_ENABLED','false')]
test('Vipps setup checks project mode + incomplete flags. Secrets are never CLI arguments.',()=>{
 assert.deepEqual(inspectSecrets(ready),{count:0,complete:false,active:false})
 assert.throws(()=>inspectSecrets([]))
 for(const k of ['SMS_ENABLED','PAYMENTS_ENABLED',prefix+'ENABLED'])assert.throws(()=>inspectSecrets([...ready,entry(k,'true')]))
 const all={...inputs,[prefix+'WEBHOOK_SECRET']:randomUUID()}
 const stored=[...ready,...Object.entries(all).map(([k,v])=>entry(k,v)),entry(prefix+'ENABLED','true')]
 assert.deepEqual(inspectSecrets(stored),{count:5,complete:true,active:true})
 let path
 assert.throws(()=>privateFile(all,file=>{
   path=file
   if(process.platform!=='win32')assert.equal(statSync(file).mode&0o077,0)
   assert.ok(readFileSync(file,'utf8').includes(all[prefix+'WEBHOOK_SECRET']))
   throw Error('simulate CLI failure')
 }),/simulate CLI failure/)
 assert.ok(!existsSync(path))
 for(const other of [{PAYMENTS_ENABLED:'true'},{[prefix+'CLIENT_SECRET']:'bad\nSTRIPE=abc'}]){
   assert.throws(()=>privateFile(other,()=>assert.fail('unexpected write')),/Unexpected field/)
 }
})
test('Vipps setup refuses duplicate registrations and saves the secret before checking all eight callbacks',async()=>{
 const hook={id:randomUUID(),secret:randomUUID()}
 let record,saved,additions=0
 const transport=async(url,request)=>{
   assert.equal(new URL(url).origin,'https://apitest.vipps.no')
   if(url.endsWith('/accesstoken/get'))return Response.json({access_token:randomUUID(),expires_in:5000})
   assert.ok(url.endsWith('/webhooks/v1/webhooks'))
   if(request.method==='GET'){
      if(record)assert.ok(saved)
      return Response.json({webhooks:record?[record]:[]})
   }
   const {events,url:target}=JSON.parse(request.body)
   assert.equal(target,vippsHook)
   assert.equal(events.length,8)
   assert.deepEqual(events,mtEvents)
   record={id:hook.id,url:target,events}
   additions++
   return Response.json(hook,{status:201})
 }
 const first=await registerMT(inputs,v=>{saved=v},transport)
 assert.equal(first,undefined)
 assert.ok(saved[prefix+'WEBHOOK_SECRET']===hook.secret)
 assert.equal(Object.keys(saved).length,5)
 await assert.rejects(registerMT(inputs,()=>assert.fail('no writes'),transport),/already registered/)
 assert.equal(additions,1)
})
