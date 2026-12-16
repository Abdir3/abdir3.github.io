// One pass over every blob, tag and commit reachable from local and fetched refs.
// Never print the matching value, digest, surrounding line or a commit message.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
const git=(args,opt={})=>execFileSync('git',args,{maxBuffer:512*1024*1024,windowsHide:true,...opt})
const list=(args)=>git(args).toString().trim().split(/\r?\n/).filter(Boolean)
if(git(['rev-parse','--is-shallow-repository']).toString().trim()==='true')throw Error('Fetch history first')
const records=new Map()
for(const f of list(['rev-list','--objects','--all','--missing=print'])){
 if(f.startsWith('?'))throw Error('Missing reachable objects. Fetch all refs and blobs first.')
 records.set(f.split(' ')[0],f.slice(41)||'commit or tag')
}
for(const f of list(['ls-files','--stage'])){
 const [mode,file]=f.split('\t')
 if(mode.startsWith('100'))records.set(mode.split(' ')[1],file)
}
const batch=git(['cat-file','--batch'],{input:[...records.keys()].join('\n')+'\n'})
const checks=[
 ['private key',/-----BEGIN (?:RSA |DSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g],
 ['payment credential',/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{12,}|\bwhsec_[a-zA-Z0-9]{12,}/g],
 ['cloud credential',/\b(?:AIza[A-Za-z0-9_-]{30,}|AQ\.[\w.-]{30,}|GOCSPX-[\w-]{16,}|(?:AKIA|ASIA)[A-Z0-9]{16})/g],
 ['provider credential',/\b(?:[Ss][Kk][a-fA-F0-9]{32}|[xX][aA][iI]-[\w-]{24,}|sk-(?:proj-|ant-)?[\w-]{24,}|sbp_[\da-f]{30,}|sb_secret_[\w-]{18,}|gh[opsru]_[A-Za-z0-9]{24,}|github_pat_[\w]{24,}|glpat-[\w-]{15,}|npm_[a-zA-Z0-9]{25,})/g],
 ['connection credential',/(?:postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?|https?):\/\/[^/\s@]{1,40}:[^\s@/]{4,}@/g],
 ['credential assignment',/(?:api_?key|auth_?token|client_?secret|secret_?key|password|service_?role(?:_key)?|access_?token|refresh_?token|work_?token|bearer)\b["']?[ \t]*[:=][ \t]*["']?([a-zA-Z0-9_\-./+=]{14,})/gi],
 ['JWT',/eyJ[a-zA-Z0-9_-]{12,}\.[\w-]{14,}\.[\w-]{14,}/g],
 ['public Supabase',/sb_publishable_[\w-]{22,}/g],
]
const files=new Map()
const seen=new Set()
let head=0,blobs=0,meta=0,fail=0,publicTotal=0
for(const [id,path] of records){
 const end=batch.indexOf(10,head),[oid,type,size]=batch.toString('ascii',head,end).split(' ')
 if(id!==oid||!Number.isInteger(Number(size)))throw Error('Unreadable object')
 const bytes=batch.subarray(end+1,end+1+Number(size));head=end+2+Number(size)
 if(type==='tree')continue
 if(type==='blob')blobs++;else meta++
 if(/(?:^|\/)(?:\.env(?:\..+)?|id_rsa|.*\.(?:pem|p12|key|pfx|jks|keystore))$/.test(path)&&!path.endsWith('.env.example')){
   console.log('Review file',path);fail++
 }
 const content=bytes.toString('latin1')
 for(const [label,pattern] of checks)for(const item of content.matchAll(pattern)){
  const value=item[1]||item[0]
  const key=createHash('sha256').update(value).digest('hex')
  if(seen.has(key))continue
  seen.add(key)
  let category=label
  if(label==='JWT')try{
   if(JSON.parse(Buffer.from(value.split('.')[1],'base64url').toString()).role==='anon')category='public Supabase'
  }catch{}
  if(/^sb_publishable_/.test(value))category='public Supabase'
  if(category==='public Supabase'){publicTotal++;continue}
  if(label==='credential assignment'&&/^(?:site\.publishable|(?:s|previous|session)\.(?:refresh|access)_token|req\.headers\.get|init\.headers\.Authorization)$/.test(value))continue
  if(label==='credential assignment'&&/^(?:process\.env\.|env\.|fixture-|test_|randomBytes|crypto\.random|Deno\.env\.)/.test(value))continue
  const location=path==='commit or tag'?oid.slice(0,8):path+':'+content.slice(0,item.index).split('\n').length
  files.set(location+' '+label,oid.slice(0,9))
  fail++
 }
}
console.log({blobs,meta,bytes:head,publicSupabaseValues:publicTotal,review:fail})
for(const [location,oid] of files)console.log('Review',oid,location)
if(fail)process.exitCode=1
