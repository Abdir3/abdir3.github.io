// Norwegian Merchant Test only. This operator command never starts a payment,
// sends a text, modifies live credentials or accepts secrets as arguments.
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve,delimiter} from 'node:path'
import {fileURLToPath} from 'node:url'
import {mtClient,mtConfigured,mtEvents} from '../supabase/functions/coco/vipps-mt.mjs'

const root=resolve(import.meta.dirname,'..')
const project='lkqjzsjpmlqiunhvhgtj'
export const vippsHook=`https://${project}.supabase.co/functions/v1/coco/vipps`
const prefix='COCO_TEST_VIPPS_'
const names=['MSN','CLIENT_ID','CLIENT_SECRET','SUBSCRIPTION_KEY','WEBHOOK_SECRET']
const enabled=prefix+'ENABLED'
class OperatorError extends Error{}
const requireStep=(condition,info)=>{if(!condition)throw new OperatorError(info)}
const sha=v=>createHash('sha256').update(v).digest('hex')
const same=(value,expected)=>value===expected||value?.toLowerCase()===sha(expected)
export function inspectSecrets(secrets){
 const keys=new Map(secrets.map(s=>[s.name,s.value]))
 requireStep(same(keys.get('COCO_SITE_TEST'),'enabled'),'FOODTRUCK is not in website test mode. Stopped.')
 for(const k of ['PAYMENTS_ENABLED','SMS_ENABLED']){
   requireStep(!keys.has(k)||same(keys.get(k),'false'),'Cannot verify the live switches are off. Stopped.')
 }
 const present=names.filter(key=>keys.has(prefix+key))
 const active=same(keys.get(enabled),'true')
 requireStep(!active||present.length===names.length,'Flag is on but credentials are incomplete. Turn off the Vipps test flag in Supabase.')
 return {count:present.length,complete:present.length===names.length,active}
}
export async function registerMT(env,save,transport=fetch){
 const client=mtClient(env,transport)
 const {webhooks}=await client.listHooks()
 requireStep(Array.isArray(webhooks),'Could not verify existing hooks.')
 requireStep(!webhooks.some(h=>h.url?.replace(/\/$/,'')===vippsHook),
   'This callback is already registered. Reuse the original signing secret in Supabase. No webhook was replaced.')
 const hook=await client.addHook(vippsHook)
 const next={...env,[prefix+'WEBHOOK_SECRET']:hook.secret}
 requireStep(hook.id&&mtConfigured(next),'Test webhook did not return a usable signing secret. Review the registration in the portal.')
 // The signing secret is returned only once. Save it before a second
 // network call, in case listing the new subscription takes time.
 await save(next)
 const {webhooks:registered}=await client.listHooks()
 requireStep(registered?.some(h=>h.id===hook.id&&h.url===vippsHook&&mtEvents.every(v=>h.events?.includes(v))),
   'Credentials saved, choice still off. Check all eight subscriptions in the test portal before enabling.')
}

function cliBinary(){
 if(process.env.COCO_SUPABASE_EXE)return resolve(process.env.COCO_SUPABASE_EXE)
 // npm exec makes the package binary available via a shim. Start the
 // native program directly so no shell or command interpolation is needed.
 for(const folder of process.env.PATH.split(delimiter)){
   if(!folder)continue
   const exe=process.platform==='win32'?'supabase.exe':'supabase'
   for(const candidate of [join(folder,'..','@supabase','cli-'+(process.platform==='win32'?'windows':process.platform)+'-'+process.arch,'bin',exe),join(folder,exe)]){
     if(existsSync(candidate))return candidate
   }
 }
 throw new OperatorError('Supabase CLI not found. Use the npm exec command in COCO.md.')
}
function cli(...args){
 const r=spawnSync(cliBinary(),args,{cwd:root,encoding:'utf8',timeout:60000,windowsHide:true,stdio:['ignore','pipe','pipe']})
 requireStep(r.status===0,'Supabase CLI failed. Verify access and link, then recheck state before retrying.')
 return r.stdout
}
const list=()=>JSON.parse(cli('secrets','list','--remote='+project,'--output','json'))
export function privateFile(values,operation){
 const dir=mkdtempSync(join(tmpdir(),'coco-merchant-test-'))
 const file=join(dir,'mt.env')
 try{
   // Restrict the empty directory before writing anything. No secret in
   // process arguments, repository files, console output or shell history.
   if(process.platform==='win32'){
     const win=(exe,args)=>spawnSync(join(process.env.SystemRoot,'System32',exe),args,{encoding:'utf8',windowsHide:true})
     const sid=win('whoami.exe',['/user','/fo','csv','/nh']).stdout?.match(/S-1-\d+(?:-\d+)+/)?.[0]
     requireStep(sid&&win('icacls.exe',[dir,'/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F']).status===0,'Could not secure the temporary folder.')
   }
   const lines=Object.entries(values).map(([k,v])=>{
     requireStep((k===enabled&&['true','false'].includes(v)||names.includes(k.slice(prefix.length))&&k.startsWith(prefix))&&
       typeof v==='string'&&/^[A-Za-z0-9+_.:/=-]{1,2048}$/.test(v),'Unexpected field format. Use the Supabase secret editor instead.')
     return k+'='+v
   })
   writeFileSync(file,lines.join('\n')+'\n',{flag:'wx',mode:0o600})
   return operation(file)
 }finally{
   if(existsSync(file))unlinkSync(file)
   rmdirSync(dir)
 }
}
function publish(values){
 privateFile(values,file=>cli('secrets','set','--remote='+project,'--env-file',file))
 const stored=new Map(list().map(s=>[s.name,s.value]))
 for(const [name,value] of Object.entries(values))requireStep(same(stored.get(name),value),'Readback failed. Check Supabase before going further.')
}
function hidden(label){
 const input=process.stdin
 requireStep(input.isTTY&&process.stdout.isTTY,'Open a local interactive terminal. No piped input accepted.')
 process.stdout.write(label+' (hidden)  ')
 return new Promise((resolve,reject)=>{
   let result=''
   function done(ok){
     input.off('data',read)
     input.setRawMode(false)
     input.pause()
     process.stdout.write('\n')
     if(ok&&result.trim())resolve(result.trim())
     else reject(new OperatorError('Setup cancelled.'))
   }
   function read(chunk){
     for(const c of chunk.toString()){
       if(c==='\r'||c==='\n')return done(true)
       if(c==='\u0003'||c==='\u0004'||result.length>2048)return done(false)
       if(c==='\x7f'||c==='\b')result=result.slice(0,-1)
       else if(c>=' '&&c<='`')result+=c
     }
   }
   input.setRawMode(true)
   input.on('data',read)
   input.resume()
 })
}
async function main(){
 const cmd=process.argv[2]||'--check'
 requireStep(['--check','--install','--enable','--disable'].includes(cmd)&&process.argv.length<=3,'Choose --check, --install, --enable or --disable. Never supply credentials as arguments.')
 requireStep(readFileSync(join(root,'supabase/.temp/project-ref'),'utf8').trim()===project,'Link the FOODTRUCK project first.')
 const status=inspectSecrets(list())
 console.log('FOODTRUCK, website test mode. Vipps test settings '+status.count+'/5. Choice '+(status.active?'on.':'off.'))
 if(cmd==='--check')return
 if(cmd==='--enable'||cmd==='--disable'){
   requireStep(cmd==='--disable'||status.complete,'Install the five merchant test settings first.')
   publish({[enabled]:String(cmd==='--enable')})
   console.log('Vipps MT switch verified. Live switches and SMS settings unchanged.')
   return
 }
 requireStep(status.count===0&&!status.active,'Some Vipps settings already exist. Review them in the Supabase secret editor. No replacements made.')
 console.log('Enter only the four values for the Norwegian TEST sales unit. This registers a test webhook. Checkout stays off.')
 const env={}
 for(const key of names.slice(0,-1)){
   const value=await hidden(key)
   requireStep(/^[A-Za-z0-9+_.:/=-]{1,2048}$/.test(value),'Unexpected key format. No registration made.')
   env[prefix+key]=value
 }
 // Ensure file permissions work before registering a one-time signing secret.
 privateFile({[enabled]:'false'},()=>{})
 await registerMT(env,async values=>{
   for(;;){
     try{publish(values);return}catch{
       console.error('Could not verify all five settings. Restore CLI access before retrying. If cancelled, review the webhook in Merchant Test.')
       requireStep(await hidden('Type RETRY to save the same registration')==='RETRY','Registration pending review.')
     }
   }
 })
 console.log('Verified MT registration and all five settings. Run --enable when the test user is ready.')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 main().catch(error=>{
   console.error(error instanceof OperatorError?error.message:'Setup stopped. Check CLI access and the test webhook registration. No provider response was logged.')
   process.exitCode=1
 })
}
