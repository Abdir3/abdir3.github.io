import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'

const asset=f=>readFile(new URL('../street-duo/assets/'+f,import.meta.url))
for(const [cc,size,municipalities,urban,small,required] of [
 ['NO',16000,357,1000,0,['Oslo','Tromsø','Ålesund','Bø','Longyearbyen','Kautokeino','Seljord','Våler','Bergen']],
 ['SE',31000,290,2009,3058,['Malmö','Göteborg','Stockholm','Kiruna','Säffle','Arvika','Åre','Strömstad','Visby']]
])test(cc+' locality index covers national releases and valid coordinates',async()=>{
 const bytes=await asset('places-'+cc.toLowerCase()+'.json')
 assert.ok(gzipSync(bytes).length<500000)
 const d=JSON.parse(bytes)
 assert.equal(d.country,cc);assert.equal(d.version,1)
 assert.equal(d.urban,urban);assert.equal(d.smallAreas,small)
 assert.ok(d.places.length>=size)
 assert.equal(Object.keys(d.towns).length,municipalities)
 const codes=new Set(),names=new Set()
 let coded=0
 for(const [name,code,lat,lng,kind='',alt=''] of d.places){
   assert.ok(name.trim()&&Number.isFinite(lat)&&Number.isFinite(lng))
   assert.ok(lat>54&&lat<82&&lng>-11&&lng<34)
   assert.ok(!code||d.towns[code]||d.regions[code])
   assert.ok(['','m','s','r'].includes(kind))
   assert.ok(!/[<>\r\n]/.test(name+alt))
   if(kind==='m'){assert.equal(d.towns[code],name);codes.add(code)}
   else if(kind==='s'){assert.match(name,/^\d{4}S[A-Z]\d{3}$/);coded++}
   else names.add(name)
 }
 assert.equal(codes.size,municipalities);assert.equal(coded,small)
 for(const name of required)assert.ok(names.has(name),name)
 if(cc==='NO')assert.ok(new Set(d.places.filter(x=>x[0]==='Bø').map(x=>x[1])).size>=3)
 if(cc==='SE')assert.ok(d.places.find(x=>x[0]==='Göteborg')[5].includes('Gothenburg'))
 assert.ok((await asset(d.notice)).toString().includes('creativecommons.org/licenses/by/4.0'))
})

test('Area markers match a single locality or municipality even outside the map label set',async()=>{
 const bytes=await asset('nord-data.json')
 assert.ok(gzipSync(bytes).length<100000,'keep the map independent of the two full search indexes')
 const map=JSON.parse(bytes)
 for(const cc of ['NO','SE']){
  const directory=JSON.parse(await asset('places-'+cc.toLowerCase()+'.json'))
  const key=(name,region)=>name.normalize('NFC').toLowerCase()+'|'+region
  const all=new Map(),used=new Set()
  for(const entry of directory.places){
   const [name,code,,,kind]=entry
   if(kind&&kind!=='m')continue
   const k=key(name,directory.regions[code.slice(0,2)])
   if(!all.has(k))all.set(k,[])
   all.get(k).push(entry)
  }
  const councils=directory.places.filter(row=>row[4]==='m').map(([name,code,lat,lng])=>
   [name,map.regions[cc].indexOf(directory.regions[code.slice(0,2)]),lat,lng])
  assert.equal(map.municipalities[cc].length,councils.length)
  for(const [name,index,lat,lng] of map.municipalities[cc]){
   assert.ok(councils.some(([n,i,a,b])=>n===name&&i===index&&Math.abs(a-lat)<.00051&&Math.abs(b-lng)<.00051))
  }
  for(const [name,index,lat,lng,parent] of map.areas[cc]){
   const k=key(name,map.regions[cc][index])
   assert.ok(!used.has(k),k)
   used.add(k)
   const rows=all.get(k)
   assert.equal(new Set(rows.map(r=>r[1])).size,1,k)
   const towns=rows.filter(r=>!r[4])
   assert.ok(towns.length<=1,k)
   const place=towns[0]||rows[0]
   if(parent!=null)assert.equal(map.municipalities[cc][parent]?.[0],directory.towns[place[1]],k)
   assert.ok(Math.abs(place[2]-lat)<.00051&&Math.abs(place[3]-lng)<.00051,k)
  }
  for(const name of cc==='NO'?['Bærum','Trondheim','Mosjøen']:['Gotland','Kivik','Jokkmokk','Östersund']){
   assert.ok(map.areas[cc].some(row=>row[0]===name),name)
  }
 }
})
