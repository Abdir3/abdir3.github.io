import postgres from 'npm:postgres@3.4.7'
import Stripe from 'npm:stripe@20.4.0'
import {handler} from './http.mjs'
import {siteTest} from './site-test.mjs'
declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void }
const env=Deno.env.toObject()
const sql=postgres(env.SUPABASE_DB_URL,{prepare:false,max:2,idle_timeout:15})
const query=(client:typeof sql)=>(s:string,values:never[]=[])=>client.unsafe(s,values)
const db={query:query(sql),tx:(fn:(run:ReturnType<typeof query>)=>Promise<unknown>)=>sql.begin(tx=>fn(query(tx as unknown as typeof sql)))}
const makeStripe=(key:string)=>new Stripe(key,{httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:1})
const defer=(task:Promise<unknown>)=>EdgeRuntime.waitUntil(task)
const testing=env.COCO_SITE_TEST==='enabled'
let server:ReturnType<typeof handler>|undefined
Deno.serve(async req=>{
  try{
    // Stripe's existing sandbox destination is the only test webhook ingress.
    if(testing&&new URL(req.url).pathname.endsWith('/stripe'))return new Response(null,{status:403})
    server??=testing?siteTest({raw:env,db,makeStripe,defer}):
      handler({db,env,stripe:env.STRIPE_SECRET_KEY?makeStripe(env.STRIPE_SECRET_KEY):null,defer})
    const app=await server
    const result=await app.respond(req,req.headers.get('x-forwarded-for')?.split(',')[0]||'')
    return result
  }catch{server=undefined;return new Response('Service unavailable',{status:503})}
})
