const origin='https://abdir3.github.io'
const encoder=new TextEncoder()
export async function digest(value){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))
 return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
}

export function settings(raw,clock=Date.now){
 // Never import ordinary Stripe or Twilio settings into this function.
 const names=['STRIPE_ACCOUNT','STRIPE_PUBLISHABLE_KEY','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET',
  'TWILIO_ACCOUNT_SID','TWILIO_MESSAGING_SERVICE_SID','TWILIO_KEY','TWILIO_SECRET','TWILIO_AUTH_TOKEN']
 const env=Object.fromEntries(names.map(k=>[k,raw['COCO_TEST_'+k]||'']))
 const contact=raw.COCO_TEST_RECIPIENT_SHA256||''
 const checks={
   STRIPE_ACCOUNT:/^acct_[a-zA-Z0-9]+$/.test(env.STRIPE_ACCOUNT),
   STRIPE_PUBLISHABLE_KEY:/^pk_test_[a-zA-Z0-9]+$/.test(env.STRIPE_PUBLISHABLE_KEY),
   STRIPE_SECRET_KEY:/^(?:sk|rk)_test_[a-zA-Z0-9]+$/.test(env.STRIPE_SECRET_KEY),
   STRIPE_WEBHOOK_SECRET:/^whsec_[a-zA-Z0-9]+$/.test(env.STRIPE_WEBHOOK_SECRET),
   RECIPIENT_SHA256:/^[0-9a-f]{64}$/.test(contact),
   TWILIO_ACCOUNT_SID:/^AC[0-9a-f]{32}$/i.test(env.TWILIO_ACCOUNT_SID),
   TWILIO_MESSAGING_SERVICE_SID:/^MG[0-9a-f]{32}$/i.test(env.TWILIO_MESSAGING_SERVICE_SID),
   TWILIO_KEY:/^SK[0-9a-f]{32}$/i.test(env.TWILIO_KEY),
   TWILIO_SECRET:/^\S{12,}$/.test(env.TWILIO_SECRET),
   TWILIO_AUTH_TOKEN:/^\S{12,}$/.test(env.TWILIO_AUTH_TOKEN)
 }
 const missing=Object.keys(checks).filter(key=>!checks[key])
 const stripeOK=!missing.some(key=>key.startsWith('STRIPE_'))
 const transportOK=!missing.some(key=>key.startsWith('TWILIO_'))
 const smsOK=transportOK&&checks.RECIPIENT_SHA256
 const project=raw.SUPABASE_URL
 const end=Date.parse(raw.COCO_TEST_WINDOW_UNTIL||'')
 const open=()=>stripeOK&&smsOK&&clock()<end&&end-clock()<=3600_000
 Object.assign(env,{SITE_ORIGIN:origin,OWNER_EMAIL:raw.OWNER_EMAIL,GOOGLE_ENABLED:raw.GOOGLE_ENABLED,
  SUPABASE_URL:project,SUPABASE_ANON_KEY:raw.SUPABASE_ANON_KEY,COCO_PUBLISHABLE_KEY:raw.COCO_PUBLISHABLE_KEY,
  TWILIO_CALLBACK:project+'/functions/v1/coco-sandbox/twilio',SMS_SUPPORT:'Coco Food',
  BROWSE_DRAFT_MENU:'false',DEMO_ORDERS_ENABLED:'false',SMS_ENABLED:String(smsOK),PAYMENTS_ENABLED:String(open())})
 return {stripeOK,smsOK,transportOK,env,contact,open,missing:missing.map(key=>'COCO_TEST_'+key)}
}
