import {readFile} from 'node:fs/promises'
import {parseEnv} from 'node:util'

// This profile accepts Google-backed sessions only. No operator shortcut or
// payment, messaging or production database configuration is inherited.
export async function googleLocal(origin){
  const file=new URL('../.coco/private/google-staff.env',import.meta.url)
  const {OWNER_EMAIL,SUPABASE_URL,COCO_PUBLISHABLE_KEY}=parseEnv(await readFile(file,'utf8'))
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(OWNER_EMAIL||'')||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(SUPABASE_URL||'')||
    !/^sb_publishable_[\w-]+$/.test(COCO_PUBLISHABLE_KEY||'')){
    throw Error('Check the private owner, project URL and publishable key in .coco/private/google-staff.env')
  }
  const env={SITE_ORIGIN:origin,OWNER_EMAIL,SUPABASE_URL,COCO_PUBLISHABLE_KEY,
    GOOGLE_ENABLED:'true',BROWSE_DRAFT_MENU:'true',PAYMENTS_ENABLED:'false',SMS_ENABLED:'false'}
  // Only this allowlisted subset can be delivered to the browser.
  const site={supabase:SUPABASE_URL,publishable:COCO_PUBLISHABLE_KEY,api:'/api'}
  return {env,site}
}
