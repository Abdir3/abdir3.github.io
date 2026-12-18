'use strict'
// Map adapters share [longitude,latitude] points and the 256px tile zoom scale.
// All imagery up to regional scale is local. Only a close view loads street tiles.
const nordMaps=(()=>{
 const street='https://tile.openstreetmap.org/{z}/{x}/{y}.png'
 const absolute=file=>new URL('assets/'+file,document.baseURI).href
 const pitchCap=58
 const tileLat=y=>180/Math.PI*Math.atan(Math.sinh(Math.PI*(1-y/16)))
 const extent=[[-11.25,tileLat(11)],[45,tileLat(6)]]
 const art=[['terrain',extent[1][1],extent[0][1]],['arctic',tileLat(2),extent[1][1]]]
 const tone={NO:'#70ffdf',SE:'#ffe68a'}
 const countries=['NO','SE']
 const radians=Math.PI/180
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
 const merc=([lng,lat])=>[lng/360,(1-Math.asinh(Math.tan(lat*radians))/Math.PI)/2]
 const at=([x,y])=>[360*x,tileLat(32*y)]
 // Only count tiles covering the point in view. A neighbouring tile or
 // a late response from the previous venue cannot make this view usable.
 function streetCoverage(events){
   const seen=new Set()
   const key=c=>c.z+'/'+c.x+'/'+c.y
   return {
     forget:c=>{if(c)seen.delete(key(c))},
     add:c=>{
       if(!c)return
       seen.add(key(c))
       if(seen.size>512)seen.delete(seen.values().next().value)
       events.streets(true)
     },
     has:(p,zoom)=>{
       const [x,y]=merc(p),level=Math.round(zoom)
       for(let z=Math.max(8,level-1);z<=Math.min(19,level+1);z++){
         const n=2**z
         if(seen.has(key({z,x:Math.floor((x+.5)*n),y:Math.floor(y*n)})))return true
       }
       return false
     }
   }
 }
 function offset(center,zoom,right,down){
   if(!right&&!down)return center
   const [x,y]=merc(center),span=256*2**zoom
   return at([x-right/span,y-down/span])
 }
 function bounds(points,width,height,bearing=0,max=18){
   const r=bearing*radians,c=Math.cos(r),s=Math.sin(r)
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
   for(const p of points){
     const [x,y]=merc(p),u=x*c+y*s,v=-x*s+y*c
     x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)
   }
   const x=(x0+x1)/2,y=(y0+y1)/2
   return {center:at([x*c-y*s,y*c+x*s]),bearing,
     zoom:Math.min(max,Math.log2(Math.min(width/(x1-x0),height/(y1-y0))/256))}
 }
 // A true distance ring. At these latitudes a circle in degrees would be misleading.
 function ring(area,km){
   if(!area)return []
   const lat=area.lat*radians,lng=area.lng*radians,a=km/6371
   const arc=Array.from({length:96},(_,i)=>{
     const theta=i*2*Math.PI/96
     const y=Math.asin(Math.sin(lat)*Math.cos(a)+Math.cos(lat)*Math.sin(a)*Math.cos(theta))
     const x=lng+Math.atan2(Math.sin(theta)*Math.sin(a)*Math.cos(lat),Math.cos(a)-Math.sin(lat)*Math.sin(y))
     return [x/radians,y/radians]
   })
   return [...arc,arc[0]]
 }
 const limit=p=>[clamp(p.lng,-9,34),clamp(p.lat,54,81.2)]
 const feature=(code,xy)=>({type:'Feature',properties:{code},geometry:{type:'MultiPolygon',coordinates:xy}})
 const circleData=arc=>({type:'FeatureCollection',features:arc.length?[{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[arc]}}]:[]})
 let registered=false,heights=null
 function terrainProtocol(gl){
   if(registered)return
   // One local single-channel grid at zoom 5. Generate the requested aligned
   // DEM tiles for lower zooms in memory, without a terrain service or keys.
   gl.addProtocol('cocodem',async(params,abort)=>{
     if(!heights){
       const img=new Image()
       img.src=absolute('nord-elevation.png')
       heights=img.decode().then(()=>img).catch(e=>{heights=null;throw e})
     }
     const img=await heights
     if(abort.signal.aborted)throw new DOMException('Cancelled','AbortError')
     const [z,x,y]=params.url.slice('cocodem://'.length).split('/').map(Number)
     const scale=2**(5-z)
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=256
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='#000'
     ctx.fillRect(0,0,256,256)
     ctx.imageSmoothingQuality='high'
     ctx.drawImage(img,256*(15/scale-x),256*(6/scale-y),img.width/scale,img.height/scale)
     return {data:await createImageBitmap(canvas)}
   })
   registered=true
 }
 function glStyle(data){
   const sources={},layers=[{id:'ocean',type:'background',paint:{'background-color':'#061928'}}]
   for(const [id,n,s] of art){
     sources[id]={type:'image',url:absolute('nord-'+id+'.webp'),coordinates:[[-11.25,n],[45,n],[45,s],[-11.25,s]]}
     layers.push({id,type:'raster',source:id,paint:{'raster-fade-duration':0}})
   }
   sources.roads={type:'raster',tiles:[street],tileSize:256,minzoom:8,maxzoom:19,bounds:[-11,49,45,82]}
   layers.push({id:'roads',type:'raster',source:'roads',minzoom:7,paint:{
     'raster-opacity':['interpolate',['linear'],['zoom'],7,0,8.15,1],
     'raster-saturation':-.22,'raster-brightness-max':.92,'raster-fade-duration':240
   }})
   for(const code of countries){
     sources[code]={type:'geojson',data:feature(code,data.countries[code]),tolerance:.15}
     layers.push({id:'wash'+code,type:'fill',source:code,paint:{'fill-color':tone[code],'fill-opacity':.025}},
      {id:'mist'+code,type:'line',source:code,paint:{'line-color':tone[code],'line-width':6,'line-blur':5,'line-opacity':.3}},
      {id:'line'+code,type:'line',source:code,paint:{'line-color':tone[code],'line-width':1,'line-opacity':.78}})
   }
   sources.radius={type:'geojson',data:circleData([])}
   layers.push({id:'inside',type:'fill',source:'radius',paint:{'fill-color':'#41ffe0','fill-opacity':.13}},
     {id:'outer',type:'line',source:'radius',paint:{'line-color':'#004653','line-width':4,'line-opacity':.55}},
     {id:'limit',type:'line',source:'radius',paint:{'line-color':'#83ffdf','line-width':2,'line-dasharray':[3,2]}})
   return {version:8,sources,layers,transition:{duration:220,delay:0}}
 }
 async function gpu(el,data,events,first){
   await Promise.all([staffModule('assets/maplibre.css'),staffModule('assets/maplibre.js')])
   if(!el.isConnected)return
   const gl=window.maplibregl
   gl.setWorkerUrl(absolute('maplibre-worker.js'));gl.setWorkerCount(1)
   const map=new gl.Map({
     container:el,style:glStyle(data),center:first.center,zoom:first.zoom-1,bearing:first.bearing||0,
     minZoom:1.5,maxZoom:18,maxPitch:pitchCap,renderWorldCopies:false,attributionControl:false,
     pixelRatio:Math.min(2,devicePixelRatio||1),fadeDuration:150,trackResize:false,
     transformRequest:url=>url.startsWith('https://tile.openstreetmap.org/')?{url,referrerPolicy:'origin',credentials:'omit'}:{url}
   })
   let removed=false,loaded=false,arc=[],selected='',high='',relief=false,failed=false
   const hideOnStreet=a=>['interpolate',['linear'],['zoom'],5.8,a,7.8,0]
   function highlight(code){
     high=code
     if(!loaded)return
     for(const k of countries){
       const active=(high||selected)===k,dim=!!selected&&!active
       map.setPaintProperty('wash'+k,'fill-opacity',hideOnStreet(active?.16:.015))
       map.setPaintProperty('mist'+k,'line-opacity',hideOnStreet(active?.58:dim?.04:.25))
       map.setPaintProperty('line'+k,'line-opacity',hideOnStreet(active?1:dim?.26:.72))
       map.setPaintProperty('line'+k,'line-width',active?1.85:.9)
     }
   }
   function damage(){
     if(removed||failed||!el.isConnected)return
     failed=true;events.fallback()
   }
   map.on('error',e=>{
     if(removed)return
     if(e.sourceId==='roads'||String(e.error?.message).includes('openstreetmap.org'))events.streets(false)
     else if(e.sourceId==='heights'){if(map.getTerrain())map.setTerrain(null);events.noTerrain()}
     else if(!loaded||e.sourceId==='terrain')damage()
   })
   map.on('webglcontextlost',damage)
   const coverage=streetCoverage(events)
   const tile=e=>e.coord?.canonical||e.tile?.tileID?.canonical
   map.on('sourcedataloading',e=>{if(e.sourceId==='roads')coverage.forget(tile(e))})
   map.on('sourcedata',e=>{if(!removed&&e.sourceId==='roads'&&e.tile?.state==='loaded')coverage.add(tile(e))})
   map.on('move',events.draw)
   map.on('movestart',e=>{events.moving();if(e.originalEvent)events.grab()})
   map.on('moveend',()=>{
     if(removed)return
     const p=map.getCenter(),c=limit(p)
     if(Math.abs(c[0]-p.lng)>.001||Math.abs(c[1]-p.lat)>.001)map.easeTo({center:c,duration:events.motion(320)})
     else events.settle()
   })
   map.on('click',e=>events.click(e.lngLat))
   map.on('mousemove',e=>events.hover(e.lngLat))
   map.on('mouseout',()=>events.hover(null))
   map.on('load',()=>{
     if(removed)return
     loaded=true
     map.getSource('radius').setData(circleData(arc))
     highlight(high)
     events.ready()
   })
   // On a slow phone, switch once to the locally bundled flat map.
   const timer=setTimeout(()=>{if(!loaded)damage()},el.clientWidth<700?7100:12500)
   return {
     hasStreet:coverage.has,
     gl:true,getZoom:()=>map.getZoom()+1,getCenter:()=>map.getCenter(),bearing:()=>map.getBearing(),pitch:()=>map.getPitch(),
     project:p=>map.project(p),resize:()=>map.resize(),min:z=>map.setMinZoom(z-1),
     zoomBy:n=>map.easeTo({zoom:map.getZoom()+n,duration:events.motion(380)}),
     to:({center,zoom,bearing=0,pitch=0},ms)=>{
       const options={center,zoom:zoom-1,bearing,pitch,duration:ms}
       if(!ms)map.jumpTo(options)
       else if(Math.abs(map.getZoom()+1-zoom)<1.3&&map.getCenter().distanceTo(center)<200000)map.easeTo(options)
       else map.flyTo({...options,curve:1.25})
     },
     style:(code,outline)=>{
       selected=code;arc=outline
       if(loaded)map.getSource('radius').setData(circleData(arc))
       highlight('')
     },
     highlight,
     terrain:on=>{
       if(!loaded||relief===on)return
       relief=on
       if(!on){map.setTerrain(null);return}
       terrainProtocol(gl)
       if(!map.getSource('heights'))map.addSource('heights',{type:'raster-dem',tiles:['cocodem://{z}/{x}/{y}'],
         encoding:'custom',redFactor:10,greenFactor:0,blueFactor:0,baseShift:0,
         tileSize:256,maxzoom:5,bounds:[-11.25,extent[0][1],45,extent[1][1]]})
       map.setTerrain({source:'heights',exaggeration:3.5})
     },
     stop:()=>map.stop(),
     remove:()=>{removed=true;clearTimeout(timer);map.remove()}
   }
 }

 async function flat(el,data,events,first){
   await Promise.all([staffModule('assets/leaflet.css'),staffModule('assets/leaflet.js')])
   if(!el.isConnected)return
   const L=window.L
   const ll=p=>[p[1],p[0]]
   const map=L.map(el,{center:ll(first.center),zoom:first.zoom,minZoom:2.5,maxZoom:19,zoomSnap:0,zoomDelta:.75,
     scrollWheelZoom:true,zoomControl:false,attributionControl:false,preferCanvas:true,trackResize:false})
   let selected='',high='',removed=false,band=0
   // Leaflet's default image pane sits above street tiles. Keep the local
   // imagery behind them so loaded street detail is actually visible.
   const terrainPane=map.createPane('cocoTerrain')
   terrainPane.style.zIndex='180'
   terrainPane.style.pointerEvents='none'
   for(const [id,n,s] of art){
     L.imageOverlay(absolute('nord-'+id+'.webp'),[[s,-11.25],[n,45]],{interactive:false,pane:'cocoTerrain'})
       .on('load',()=>{if(!removed&&id==='terrain')events.ready()})
       .on('error',()=>{if(!removed&&id==='terrain')events.noMap()}).addTo(map)
   }
   const coverage=streetCoverage(events)
   const roads=L.tileLayer(street,{
     minZoom:8,maxZoom:19,noWrap:true,bounds:[[49,-11],[82,45]],referrerPolicy:'origin',keepBuffer:1
   }).on('tileerror',()=>{if(!removed)events.streets(false)})
     .on('tileload',e=>{if(!removed)coverage.add(e.coords)})
     .on('tileunload',e=>coverage.forget(e.coords)).addTo(map)
   const shapes=countries.map(code=>L.geoJSON(feature(code,data.countries[code]),{interactive:false}).addTo(map))
   const outline=L.polygon([],{color:'#73ffe2',weight:2,dashArray:'6 5',fillColor:'#25d6ba',fillOpacity:.12,interactive:false}).addTo(map)
   function highlight(code){
     high=code
     shapes.forEach((shape,index)=>{
       const k=countries[index],focus=(high||selected)===k,dim=!!selected&&!focus
       shape.setStyle({color:tone[k],weight:focus?1.8:1,opacity:band*(focus?1:dim?.26:.72),fillOpacity:band*(focus?.17:.015)})
     })
   }
   function style(){
     band=clamp((8.7-map.getZoom())/1.6,0,1)
     roads.setOpacity(clamp((map.getZoom()-7.9)/1.3,0,1))
     highlight(high)
   }
   style()
   map.on('movestart',()=>{events.moving();events.draw()})
   map.on('move',events.draw)
   map.on('zoomend',style)
   map.on('dragstart boxzoomstart',events.grab)
   map.on('moveend',()=>{
     if(removed)return
     const p=map.getCenter(),c=limit(p)
     if(Math.abs(c[0]-p.lng)>.03||Math.abs(c[1]-p.lat)>.03)map.panTo(ll(c),{animate:false})
     else events.settle()
   })
   map.on('click',e=>events.click(e.latlng))
   map.on('mousemove',e=>events.hover(e.latlng))
   map.on('mouseout',()=>events.hover(null))
   return {
     hasStreet:coverage.has,
     gl:false,getZoom:()=>map.getZoom(),getCenter:()=>map.getCenter(),bearing:()=>0,pitch:()=>0,
     project:p=>map.latLngToContainerPoint(ll(p)),resize:()=>map.invalidateSize({animate:false}),
     min:z=>map.setMinZoom(z),zoomBy:n=>map.setZoom(map.getZoom()+n,{animate:!!events.motion(1)}),
     to:({center,zoom},ms)=>{
       if(ms)map.flyTo(ll(center),zoom,{duration:ms/1000,animate:true})
       else map.setView(ll(center),zoom,{animate:false})
     },
     style:(code,arc)=>{outline.setLatLngs(arc.map(ll));selected=code;highlight('')},
     highlight,terrain:()=>{},stop:()=>map.stop(),remove:()=>{removed=true;map.remove()}
   }
 }
 function supportsGPU(){
   try{
     const ctx=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true})
     if(!ctx)return false
     ctx.getExtension('WEBGL_lose_context')?.loseContext()
     return true
   }catch{return false}
 }
 return {gpu,flat,supportsGPU,ring,bounds,offset}
})()
