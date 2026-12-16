import {readdir, readFile} from 'node:fs/promises'

// The local server and isolated tests share the same ordered schema as staging.
export async function migrateLocal(db){
  const dir=new URL('../supabase/migrations/',import.meta.url)
  await db.exec('create table if not exists public.local_migrations (file text primary key)')
  for(const file of (await readdir(dir)).filter(n=>/^\d+_.*\.sql$/.test(n)).sort()){
    if((await db.query('select 1 from public.local_migrations where file=$1',[file])).rows.length)continue
    const sql=await readFile(new URL(file,dir),'utf8')
    await db.transaction(async tx=>{
      await tx.exec(sql)
      await tx.query('insert into public.local_migrations values ($1)',[file])
    })
  }
}
