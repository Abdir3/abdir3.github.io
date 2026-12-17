import postgres from 'npm:postgres@3.4.7'
import Stripe from 'npm:stripe@20.4.0'
import {sandbox} from './gateway.mjs'

declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void }
const raw=Deno.env.toObject()
const sql=postgres(raw.SUPABASE_DB_URL,{prepare:false,max:2,idle_timeout:15})
const query=(client:typeof sql)=>(s:string,values:never[]=[])=>client.unsafe(s,values)
const db={query:query(sql),tx:(fn:(run:ReturnType<typeof query>)=>Promise<unknown>)=>sql.begin(tx=>fn(query(tx as unknown as typeof sql)))}
let instance:ReturnType<typeof sandbox>|undefined
Deno.serve(async req=>{
  try{
    instance??=sandbox({
      raw,db,identity:undefined,
      makeStripe:(key:string)=>new Stripe(key,{httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:1}),
      defer:(task:Promise<unknown>)=>EdgeRuntime.waitUntil(task)
    })
    return await (await instance).respond(req)
  }catch{
    instance=undefined
    return Response.json({message:'sandbox_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}})
  }
})
