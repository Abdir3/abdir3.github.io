// Run the storefront-dependent checks on a private, disposable local server.
// Never attach the tests to the developer's own orders or sign-in shortcut.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {mkdir,mkdtemp,unlink,rmdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const free=createServer()
free.listen(0,'127.0.0.1')
await once(free,'listening')
const {port}=free.address()
free.close()
await once(free,'close')
await mkdir('.coco',{recursive:true})
const dir=await mkdtemp('.coco/browser-')
const env={...process.env,PORT:String(port),BASE_URL:'http://127.0.0.1:'+port+'/',COCO_DIR:dir,COCO_EPHEMERAL:'1'}
const child=spawn(process.execPath,['server/local.mjs'],{env,stdio:['ignore','pipe','inherit']})
const stopped=once(child,'exit')
try{
 const [ready]=await Promise.race([once(child.stdout,'data'),stopped.then(()=>{throw Error('Local server did not start')})])
 assert.ok(ready.toString().includes('127.0.0.1:'+port))
 const checks=[['checkout'],['checkout','--google-pay'],['dish'],['cinema'],['layout']]
 for(const [name,...args] of checks){
   const run=spawn(process.execPath,['tests/'+name+'.mjs',...args],{env,stdio:'inherit'})
   const [code]=await once(run,'exit')
   assert.equal(code,0,[name,...args].join(' ')+' failed')
   console.log('PASS local',name,...args)
 }
}finally{
 child.kill()
 await stopped
 for(const file of ['operator.url.txt','COCO Management.url'])await unlink(dir+'/'+file).catch(e=>{if(e.code!=='ENOENT')throw e})
 await rmdir(dir)
}
