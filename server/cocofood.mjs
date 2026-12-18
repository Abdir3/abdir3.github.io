// The public D-order profile. None of these addresses grant access or change DNS.
import {createHash} from 'node:crypto'
import {mkdir,readFile,readdir,writeFile,lstat} from 'node:fs/promises'
import path from 'node:path'

export const storefront='https://cocofood.no/'
export const mediaOrigin='https://media.cocofood.no'
export const project='https://lkqjzsjpmlqiunhvhgtj.supabase.co'

// Only the two approved film cuts go into the public R2 bucket. A release
// can be rolled back without overwriting videos being played by older tabs.
export async function films(root,out){
  const folder=path.join(out,'..','media')
  const movies={},files=new Map()
  for(const cut of ['tall','wide']){
    const bytes=await readFile(path.join(root,'street-duo','assets','rhythm-'+cut+'.mp4'))
    const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16)
    const key='rhythm-'+cut+'-'+hash+'.mp4'
    movies[cut]=mediaOrigin+'/'+key
    files.set(key,bytes)
  }
  await mkdir(folder,{recursive:true})
  if((await lstat(folder)).isSymbolicLink())throw Error('Media output cannot be a link')
  for(const item of await readdir(folder,{withFileTypes:true})){
    if(!item.isFile()||!files.has(item.name))throw Error('Use a clean .coco/cocofood/media directory. Unexpected or previous films found.')
  }
  for(const [name,bytes] of files)await writeFile(path.join(folder,name),bytes)
  return movies
}

export async function stampStorefront(out,files){
  const file=name=>path.join(out,name)
  const privacy=await readFile(file('personvern.html'),'utf8')
  const translated=privacy.replace('Nettstedet ligger på GitHub Pages, som leverer sidene og ikke lagrer Google-profilen.',
      'Cloudflare leverer nettsiden og filmen på forsiden.')
    .replace('Supabase, GitHub og Google','Supabase, Cloudflare og Google')
    .replace('The site is hosted on GitHub Pages.','Cloudflare delivers the site and homepage video.')
    .replace('<h2>اطلاعات سفارش و رزرو</h2>','<h2>اطلاعات سفارش و رزرو</h2>\n   <p>صفحات سایت و ویدیوی صفحهٔ اصلی از طریق Cloudflare ارائه می‌شوند.</p>')
  if(/github/i.test(translated)||!translated.includes('Cloudflare'))throw Error('Review the storefront hosting notice')
  await writeFile(file('personvern.html'),translated)
  // Tie the offline shell to the exact public build, including the film
  // links in site.js. An update must not inherit another release's cache.
  const hash=createHash('sha256')
  for(const name of [...files].sort())hash.update(name).update('\0').update(await readFile(file(name)))
  const worker=await readFile(file('sw.js'),'utf8')
  const stamped=worker.replace(/const cacheName='coco-public-[^']+'/,`const cacheName='coco-public-food-${hash.digest('hex').slice(0,16)}'`)
  if(worker===stamped)throw Error('Missing offline release identifier')
  await writeFile(file('sw.js'),stamped)
}
