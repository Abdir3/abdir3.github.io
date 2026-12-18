// The QR stays vector in PDF and has an independent, full-size PNG export.
// Only the artwork is rasterized, so a truck name can use any script or font.
function signArt(canvas,dest,name,url){
 const truck=dest.startsWith('menu-')?dest.slice(5):null
 const labels={
  market:['VELG MATVOGN','SKANN FOR MENY','Scan to choose a truck'],
  home:['COCO STREET FOOD','SKANN HER','Visit our website'],
  booking:['BOOK EN VOGN','SKANN HER','Book a food truck'],
  display:['HENTESKJERM','SKANN HER','See pickup numbers']
 }
 const [title,cta,sub]=labels[dest]||[name,'SKANN FOR MENY','Scan for the menu']
 const ink='#191713'
 const paint=truck?truckPaint(truck):'gold'
 const color=paint==='gold'?'#ffdc38':paintColors[paint]
 const W=595,H=842,C=W/2
 const ratio=3
 canvas.width=W*ratio;canvas.height=H*ratio
 const c=canvas.getContext('2d',{alpha:false})
 c.scale(ratio,ratio)
 c.fillStyle='#fff';c.fillRect(0,0,W,H)
 c.fillStyle=color
 c.beginPath();c.roundRect(22,20,551,802,28);c.fill()
 c.textAlign='center';c.textBaseline='alphabetic'
 const type=(text,at,size,max,font='Anton',weight=400,fill=ink)=>{
  c.font=weight+' '+size+'px '+font+', "DM Sans", Vazirmatn, sans-serif'
  const d=c.measureText(text).width
  if(d>max)c.font=weight+' '+(size*max/d)+'px '+font+', "DM Sans", Vazirmatn, sans-serif'
  // Center accented or long names in their own band, clear of the strapline.
  if(at==null){
   const metrics=c.measureText(text)
   at=164+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2
  }
  c.fillStyle=fill;c.fillText(text,C,at,max)
 }
 // A removable reminder prevents a mockup being sent to the print shop.
 if(service.siteTest||!service.salesSite||service.salesSite!==site.publicUrl){
  c.save()
  c.strokeStyle=ink;c.lineWidth=1.7
  c.beginPath();c.roundRect(465,49,80,30,15);c.stroke()
  c.font='900 14px "DM Sans", sans-serif'
  c.fillStyle=ink;c.fillText('DEMO',505,69)
  c.restore()
 }
 // Trace the same COCO wordmark as the homepage, including its repeated O.
 const mark=document.createElement('template')
 mark.innerHTML=cocoScript()
 c.save();c.translate(C-72,32);c.scale(144/139,144/139)
 c.translate(65,30);c.rotate(-6*Math.PI/180);c.translate(-65,-30)
 c.fillStyle=ink
 for(const path of mark.content.querySelectorAll('path')){
  const stroke=new Path2D(path.getAttribute('d'))
  c.fill(stroke,'evenodd')
  if(path.id==='round-o'){c.save();c.translate(54,0);c.fill(stroke,'evenodd');c.restore()}
 }
 c.restore()
 // The rays echo the movement of the food trucks.
 c.strokeStyle=ink;c.lineCap='round';c.lineWidth=3
 for(const side of [-1,1]){
  c.save();c.translate(C+side*90,70);c.scale(side,1)
  for(const angle of [-0.46,0,0.46]){
   c.save();c.rotate(angle);c.beginPath();c.moveTo(4,0);c.lineTo(angle?19:28,0);c.stroke();c.restore()
  }
  c.restore()
 }
 type('S T R E E T   F O O D',114,12.5,265,'"DM Sans"',950)
 const headline=title.toLocaleUpperCase('nb-NO')
 c.direction=/[\u0590-\u08ff]/.test(headline)?'rtl':'ltr'
 type(headline,null,70,488)
 c.direction='ltr'
 c.fillStyle='#fff'
 c.beginPath();c.roundRect(65.5,215,464,464,23);c.fill()
 type(cta,745,52,472)
 type(sub,775,21,484,'"DM Sans"',750)
 type(url.replace('https://',''),803,13,455,'"DM Sans"',600)
 return {x:C,y:447.5}
}

// PDF 1.4, one A4 page. Only a validated canonical URL enters the PDF syntax.
// Measure offsets in bytes, including the binary JPEG stream.
function qrPdf(qr,url,canvas,center){
 if(!/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9_-]+)*\/#[a-z0-9_-]+$/i.test(url))throw Error('destination')
 const n=qr.getModuleCount(),unit=Math.floor(456/(n+8)),originX=center.x-n*unit/2,originY=center.y-n*unit/2
 const jpeg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.94).split(',')[1]),x=>x.charCodeAt(0))
 let commands='q 595 0 0 842 0 0 cm /Sign Do Q\n0 g\n'
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='black'
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  if(!qr.isDark(i,j))continue
  const x=originX+j*unit,y=originY+i*unit
  commands+=[x,842-y-unit,unit,unit,'re f\n'].join(' ')
  ctx.fillRect(x,y,unit,unit)
 }
 const parts=['%PDF-1.4\n']
 let pos=parts[0].length,offsets=['0000000000 65535 f \n']
 function add(...data){
  offsets.push(String(pos).padStart(10,'0')+' 00000 n \n')
  for(const p of [(offsets.length-1)+' 0 obj\n',...data,'\nendobj\n']){parts.push(p);pos+=p.length}
 }
 add('<< /Type /Catalog /Pages 2 0 R >>')
 add('<< /Type /Pages /Count 1 /Kids [3 0 R] >>')
 add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sign 4 0 R >> >> /Contents 5 0 R /Annots [6 0 R] >>')
 add(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,jpeg,'\nendstream')
 add('<< /Length '+commands.length+' >>\nstream\n'+commands+'endstream')
 add('<< /Type /Annot /Subtype /Link /Rect [62 30 533 628] /Border [0 0 0] /A << /S /URI /URI ('+url+') >> >>')
 parts.push(`xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`)
 return new Blob(parts,{type:'application/pdf'})
}

// Keep customer pages free of QR and printing code. The admin needs only
// one object URL while a poster is visible.
let currentSign
function drawTruckSign(select){
 if(!select.isConnected||!window.qrcode||!/^[a-z0-9_-]+$/i.test(select.value))return
 const base=site.publicUrl||'https://abdir3.github.io/street-duo/'
 if(!loopback&&base!==siteBase())throw Error('wrong domain')
 const url=base+'#'+select.value
 const name=select.selectedOptions[0].text
 $('#target').href=url;$('#target').textContent=url
 $('#qr-title').textContent=name
 const qr=qrcode(0,'M');qr.addData(url);qr.make()
 const n=qr.getModuleCount(),cv=document.createElement('canvas'),ctx=cv.getContext('2d')
 cv.width=cv.height=(n+8)*28;ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle='black'
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*28,(i+4)*28,28,28)
 const file='COCO-'+select.value,sign=$('#qr')
 const png=$('#download'),pdf=$('#download-pdf')
 png.href=cv.toDataURL();png.download=file+'.png'
 cv.width=cv.height=1
 const center=signArt(sign,select.value,name,url)
 const next=URL.createObjectURL(qrPdf(qr,url,sign,center))
 if(currentSign)URL.revokeObjectURL(currentSign)
 currentSign=next
 pdf.href=next;pdf.download=file+'.pdf'
 sign.setAttribute('aria-label',name+' · '+url)
 $('[data-do=printQR]').disabled=false
}
