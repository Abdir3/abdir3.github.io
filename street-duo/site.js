// Public routes only. The server supplies the publishable Google login client
// configuration on staff pages. No merchant, application or service secrets.
{
  const supabase='https://lkqjzsjpmlqiunhvhgtj.supabase.co'
  window.COCO_SITE=Object.freeze({supabase,api:supabase+'/functions/v1/coco'})
}
