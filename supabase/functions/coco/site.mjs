// The shop base is configured by the operator. Never derive payment, receipt
// or print destinations from request headers, supplied cart fields or a PR URL.
// GitHub Pages hosts the public demonstration and cannot host online sales.
// https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
export function shopAddress({PUBLIC_SITE_URL:value,SITE_ORIGIN:origin}){
 if(typeof value!=='string'||value.length>190||!/^https:\/\/[a-z0-9.-]+(?:\/[A-Za-z0-9_-]+)*\/?$/.test(value))return null
 try{
  const u=new URL(value)
  if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(u.hostname))return null
  if(/(^|\.)github\.io$|(^|\.)localhost$/.test(u.hostname))return null
  if(u.origin!==(origin||'').replace(/\/$/,''))return null
  return u.href.replace(/\/?$/,'/')
 }catch{return null}
}
