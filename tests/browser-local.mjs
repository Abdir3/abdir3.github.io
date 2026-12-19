// Run the storefront-dependent checks on a private, disposable local server.
// Never attach the tests to the developer's own orders or sign-in shortcut.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {privateService} from './private-service.mjs'
import assert from 'node:assert/strict'

const {env,stop}=await privateService('browser')
try{
 const checks=[['checkout'],['checkout','--google-pay'],['dish'],['cinema'],['layout']]
 for(const [name,...args] of checks){
   const run=spawn(process.execPath,['tests/'+name+'.mjs',...args],{env,stdio:'inherit'})
   const [code]=await once(run,'exit')
   assert.equal(code,0,[name,...args].join(' ')+' failed')
   console.log('PASS local',name,...args)
 }
}finally{
 await stop()
}
