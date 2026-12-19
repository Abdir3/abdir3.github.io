// Allocate the address inside the running child. Never probe for a free
// port, then hand it to a second process that may lose the race to bind it.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,mkdtemp,readFile,unlink,rmdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function privateService(label,reportKey=''){
 await mkdir('.coco',{recursive:true})
 const dir=await mkdtemp('.coco/'+label+'-')
 const env={...process.env,COCO_DIR:dir,COCO_LOCAL_REPORT_KEY:reportKey,COCO_EPHEMERAL:'1',PORT:'0'}
 const child=spawn(process.execPath,['server/local.mjs'],{env,stdio:['ignore','pipe','inherit']})
 const stopped=once(child,'exit')
 async function stop(){
   child.kill()
   await stopped
   for(const file of ['operator.url.txt','COCO Management.url'])await unlink(dir+'/'+file).catch(e=>{if(e.code!=='ENOENT')throw e})
   await rmdir(dir)
 }
 try{
   const [ready]=await Promise.race([once(child.stdout,'data'),stopped.then(()=>{throw Error('Private service unavailable')})])
   const url=(await readFile(dir+'/operator.url.txt','utf8')).trim()
   const address=new URL(url)
   assert.equal(address.protocol,'http:')
   assert.equal(address.hostname,'127.0.0.1')
   assert.ok(Number(address.port)>0&&ready.toString().includes(address.origin))
   const local=address.origin+'/'
   return {local,url,env:{...env,BASE_URL:local,PORT:address.port},stop}
 }catch(e){await stop();throw e}
}
