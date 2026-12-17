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
