// Procedural food van in metres. X = front, Y = up, Z = counter.
const tau=Math.PI*2,{sin,cos,abs,max,min}=Math;
const limit=(x,a,b)=>min(b,max(a,x));
const unit=v=>{const m=Math.hypot(...v)||1;return v.map(t=>t/m)};
const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
function geometry(type,lite){
 const cr=type==='crepe'||type==='pink',body=cr?0xff5496:({gold:0xffb321,lime:0x8cd553,lilac:0xae8afa,coral:0xff725a})[type]||0x10cbca,trim=cr?0x19e5dd:0xff1464,
 frame=0x10474c,light=0xffedc3,glass=0x144551,rubber=0x201825,steel=0xb8bfce,black=0x231821,yellow=0xffbe16;
 const v=[];
 function face(a,b,c,rgb,spec,n1,n2,n3){
  if(!n1)n1=n2=n3=unit(cross(sub(b,a),sub(c,a)));
  const r=(rgb>>16)/255,g=(rgb>>8&255)/255,bl=(rgb&255)/255;
  v.push(...a,...n1,r,g,bl,spec,...b,...n2,r,g,bl,spec,...c,...n3,r,g,bl,spec)
 }
 function quad(a,b,c,d,rgb,spec=.2,n1,n2,n3,n4){
  face(a,b,c,rgb,spec,n1,n2,n3);face(a,c,d,rgb,spec,n1,n3,n4)
 }
 function box(x,y,z,w,h,d,color,r=0,shine=.43,tilt=0){
  const half=[w/2,h/2,d/2],c=[x,y,z],ct=cos(tilt),st=sin(tilt);
  r=lite&&r<.045?0:min(r,...half.map(a=>a*.997));
  const rot=([a,b,c])=>[a,b*ct-c*st,b*st+c*ct];
  const steps=r===0?1:lite?2:r>.07?4:2;
  function cuts(s){let a=[-s,s];if(!r)return a;for(let n=1;n<=steps;n++)a.push(-s+r*n/steps,s-r*n/steps);return a.sort((a,b)=>a-b)}
  for(let k=0;k<3;k++)for(let sign of [-1,1]){
   let u=(k+1)%3,t=(k+2)%3,rows=cuts(half[u]),cols=cuts(half[t]),last;
   let at=(a,b)=>{
    let p=[0,0,0];p[k]=half[k]*sign;p[u]=a;p[t]=b;
    let anchor=p.map((q,j)=>limit(q,-half[j]+r,half[j]-r)),n;
    if(!r){n=[0,0,0];n[k]=sign}else n=unit(sub(p,anchor));
    return [rot(anchor.map((q,j)=>q+r*n[j])).map((q,i)=>q+c[i]),rot(n)]
   };
   for(let a of rows){let row=cols.map(b=>at(a,b));
    if(last)for(let i=1;i<cols.length;i++){
     const A=last[i-1],B=row[i-1],C=row[i],D=last[i];
     quad(A[0],B[0],C[0],D[0],color,shine,A[1],B[1],C[1],D[1])
    }last=row
   }
  }
 }
 function pipe(a,b,r,color,shine=.3,n=16,r2=r){
  const axis=unit(sub(b,a)),u=unit(cross(axis,abs(axis[1])>.9?[1,0,0]:[0,1,0])),w=cross(axis,u);
  if(lite)n=Math.max(5,Math.floor(n*.69));
  let p,q,N;
  for(let i=0;i<=n;i++){
   let t=tau*i/n,D=u.map((x,j)=>x*cos(t)+w[j]*sin(t)),f=a.map((x,j)=>x+r*D[j]),g=b.map((x,j)=>x+r2*D[j]);
   if(i){
    quad(p,f,g,q,color,shine,N,D,D,N);
    const inv=axis.map(t=>-t);
    face(a,f,p,color,shine,inv,inv,inv);face(b,q,g,color,shine,axis,axis,axis)
   }
   p=f;q=g;N=D
  }
 }
 const xpipe=(x,y,z,r,d,color,s=.42,n=26)=>pipe([x-d/2,y,z],[x+d/2,y,z],r,color,s,n);
 const ypipe=(x,y,z,r,d,color,s=.42,n=26)=>pipe([x,y-d/2,z],[x,y+d/2,z],r,color,s,n);
 const zpipe=(x,y,z,r,d,color,s=.42,n=32)=>pipe([x,y,z-d/2],[x,y,z+d/2],r,color,s,n);
 box(-.1,.51,0,4.15,.25,1.54,rubber,.09);
 box(-.64,1.39,0,3.48,1.99,1.87,body,.20);
 box(.93,1.41,0,1.26,1.97,1.85,body,.22);
 box(1.42,.91,0,1.63,.98,1.82,body,.235);
 box(-.405,2.335,0,3.77,.185,1.834,body,.09);
 box(-.43,2.32,0,3.91,.038,1.9,light,.016);
 // Front windscreen, rounded hood and radiator
 for(let s of [-1,1]){
  box(1.555,1.8,s*.397,.118,.8,.8,frame,.056);
  box(1.61,1.8,s*.395,.053,.68,.71,glass,.025,.85);
  pipe([1.65,1.48,.29*s],[1.65,1.59,.69*s],.014,black);
  box(.99,1.81,.932*s,.84,.8,.076,frame,.035);
  box(.99,1.81,.971*s,.75,.716,.025,glass,.01,.87);
  box(.62,1.24,.953*s,.19,.043,.045,steel,.017,.96);
  pipe([1.335,1.6,.95*s],[1.51,1.78,1.157*s],.023,steel,.9);
  box(1.51,1.83,1.15*s,.12,.23,.15,steel,.052,.97);
  box(.97,1.335,.937*s,1,.038,.038,trim,.017);
  xpipe(2.157,1,.675*s,.205,.18,steel,1);
  xpipe(2.265,1,.675*s,.153,.052,0xffed96,1.9);
  xpipe(2.223,.736,.674*s,.068,.063,0xff790d,.35);
  xpipe(-2.38,.735,.665*s,.086,.05,0xfe1741);
  box(-2.43,1.46,s*.42,.06,1.46,.785,body,.03);
  box(-2.469,1.79,s*.42,.036,.58,.625,glass,.016,.85);
  box(-2.49,1.29,s*.12,.03,.105,.051,steel,.01);
  box(.42,1.44,.947*s,.034,1.49,.026,steel,.01);
  box(-.96,.57,.921*s,2.56,.07,.036,yellow,.016);
  for(let x of [-1.57,1.43]){
   for(let j=0;j<22;j++){
    let a=j*Math.PI/22,b=(j+1)*Math.PI/22;
    pipe([x+.516*cos(a),.46+.516*sin(a),s*.972],[x+.516*cos(b),.46+.516*sin(b),s*.972],.05,body,.55,9)
   }
   zpipe(x,.457,s*.942,.49,.221,rubber,.04,46);
   zpipe(x,.453,s*1.048,.388,.035,light,.06,46);
   zpipe(x,.453,s*1.069,.314,.032,trim,.48,42);
   zpipe(x,.453,s*1.091,.196,.06,steel,1);
   zpipe(x,.453,s*1.126,.142,.019,0xd4d6dc,.96);
   for(let j=0;j<8;j++){let a=j*tau/8;zpipe(x+cos(a)*.256,.453+sin(a)*.256,s*1.09,.033,.015,rubber,.1,8)}
  }
 }
 box(2.209,.896,0,.135,.752,1.015,black,.064);
 for(let j=0;j<7;j++)box(2.291,.619+j*.104,0,.062,.042,.96-.016*abs(j-3),steel,.02,1);
 box(2.26,.48,0,.2,.18,1.97,steel,.089,.98);
 box(-2.39,.497,0,.18,.16,1.968,steel,.074,.98);
 for(let s of [-1,1])box(2.37,.5,s*.575,.094,.28,.068,steel,.032,1);
 // Recessed serving hatch, striped canopy, bulbs, cooking equipment
 box(-.89,1.691,.941,2.49,1.144,.055,frame,.025);
 box(-.89,1.69,.977,2.385,1.044,.04,0x532821,.017,.08);
 box(-.89,1.81,1.013,2.275,.048,.108,steel,.02,.9);
 box(-.89,1.127,1.079,2.59,.086,.475,0xffac43,.037);
 box(-.89,1.11,1.106,2.57,.028,.47,steel,.01,.91);
 for(let x of [-1.9,.125]){
  pipe([x,.856,.98],[x,1.124,1.274],.022,steel,.91);
  pipe([x,1.672,1],[x,2.114,1.587],.017,steel,.92)
 }
 for(let j=0;j<15;j++){
  let x=-2.17+j*.183,c=j%2?yellow:trim;
  box(x,2.234,1.341,.185,.071,.866,c,.024,.12,.24);
  zpipe(x,2.123,1.737,.092,.047,c,.13,18);
  if(j%2){
   ypipe(x,2.123,1.243,.01,.2,black);
   ypipe(x,2.033,1.243,.038,.052,0xc57a34);
   box(x,1.972,1.243,.105,.119,.105,0xffeb82,.052,1.85)
  }
 }
 for(let j=0;j<5;j++)ypipe(-1.86+j*.209,1.914,1.062,.08,.153,j%2?0xffb939:0xfc6d35);
 for(let j=0;j<4;j++){
  let x=-.57+j*.178;
  ypipe(x,1.313,1.132,.069,.273,[0xffb201,0xf3382e,0xffb201,0xffffff][j]);
  pipe([x,1.45,1.132],[x,1.545,1.132],.045,light,.21,12,.012)
 }
 for(let j=0;j<5;j++)box(-.926,1.191+j*.049,1.128,.364,.045,.214,light,.021);
 box(-1.68,1.361,1.111,.692,.365,.211,steel,.061,.8);
 box(-1.68,1.488,1.225,.612,.051,.024,black,.01);
 // Raised flowers and pinstripes on the enamel
 for(let side of [1,-1]){
  let zz=side*.949;
  for(let [cx,cy,r] of [[-.89,.826,.118],[.05,.87,.129],[-.464,.726,.074],...side<0?[[-1.7,1.52,.268],[-.69,1.79,.226],[.02,1.42,.177]]:[]]){
   for(let j=0;j<6;j++){let a=tau*j/6;zpipe(cx+cos(a)*r,cy+sin(a)*r,zz,.68*r,.023,trim,.14,16)}
   zpipe(cx,cy,zz*1.02,.64*r,.035,yellow,.19)
  }
 }
 // Hand-bent dimensional Coco sign, cubic curves extruded into tube strokes
 for(let x of [-1.52,-.14])ypipe(x,2.563,.641,.022,.40,steel,.9);
 const stroke=(offset,P,r=.047)=>{
  let a;
  for(let k=0;k<P.length-3;k+=3){
   for(let i=0;i<=12;i++){
    let t=i/12,u=1-t;
    const [x,y]=[0,1].map(j=>P[k][j]*u*u*u+3*P[k+1][j]*u*u*t+3*P[k+2][j]*u*t*t+P[k+3][j]*t*t*t);
    let b=[offset+x,2.53+y+.112*(offset+x+1.7),.66];
    if(a&&i)pipe(a,b,r,trim,.53,9);
    a=b
   }
  }
 };
 stroke(-1.798,[[.504,.367],[.755,.668],[.327,.863],[.067,.352],[-.116,-.025],[.199,-.178],[.586,.214]],.06);
 for(let x of [-1.225,-.41])stroke(x,[[.31,.296],[.35,.57],[-.042,.31],[.013,.094],[.044,-.072],[.251,-.005],[.32,.253],[.338,.439],[.165,.338],[.231,.238],[.26,.171],[.378,.187],[.448,.271]]);
 stroke(-.835,[[.288,.251],[.435,.453],[.15,.493],[.04,.192],[-.065,-.074],[.199,-.057],[.428,.212]]);
 return new Float32Array(v)
}

function gpu(canvas,gl){
 const program=gl.createProgram();
 function shader(kind,s){
  const h=gl.createShader(kind);gl.shaderSource(h,s);gl.compileShader(h);
  if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h));
  gl.attachShader(program,h)
 }
 shader(gl.VERTEX_SHADER,`
 attribute vec3 pos,normal;
 attribute vec4 pigment;
 uniform vec4 angle;
 uniform vec2 scale;
 varying vec3 norm;
 varying vec4 material;
 varying vec3 place;
 vec3 turn(vec3 p){
   vec2 xz=vec2(angle.x*p.x-angle.y*p.z,angle.y*p.x+angle.x*p.z);
   return vec3(xz.x,angle.z*p.y-angle.w*xz.y,angle.w*p.y+angle.z*xz.y);
 }
 void main(){
  vec3 p=turn(pos-vec3(0.,1.46,.04));
  float z=1.0-p.z*.052;
  gl_Position=vec4(p.xy*scale,-p.z*.12,z);
  norm=turn(normal);
  material=pigment;
  place=pos;
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision mediump float;
 varying vec3 norm;
 varying vec4 material;
 varying vec3 place;
 float square(float x){return x*x;}
 void main(){
  vec3 N=normalize(norm);
  vec3 R=reflect(vec3(0.,0.,-1.),N);
  vec3 c=material.rgb;
  float gloss=material.w;
  vec3 L=normalize(vec3(-.42,.8,.59));
  float key=max(0.,dot(N,L));
  float rim=pow(1.-max(0.,N.z),3.);
  float ao=smoothstep(-.32,1.04,place.y);
  vec3 sum=c*(vec3(.55,.52,.57)+.25*N.y+vec3(.67,.63,.51)*key+.26*max(dot(N,normalize(vec3(.98,.4,.3))),0.));
  sum+=vec3(1.,.9,.69)*pow(max(0.,dot(L,R)),42.)*gloss*1.3;
  sum+=vec3(1.,.85,.65)*rim*gloss*.64;
  float y=R.y+.09*sin(place.x*1.7+place.z*2.1)+place.y*.023;
  float band=smoothstep(.34,.385,y)*(1.-smoothstep(.39,.61,y));
  float strip=pow(max(0.,1.-abs(R.x+.48+place.x*.07)),14.);
  sum+=gloss*(vec3(.87,.95,1.)*band*.71+vec3(.89,.94,1.)*strip*.55);
  if(gloss>.75){
    vec3 env=mix(vec3(.96,.68,.51),vec3(.28,.18,.25),smoothstep(-.54,-.11,y));
    env=mix(env,vec3(.39,.68,.86),smoothstep(.02,.05,y));
    env+=vec3(.64,.49,.31)*band+.38*strip+.32*pow(max(y,0.),2.);
    sum=mix(sum,env,gloss>.9?.68:.31);
  }
  sum*=.73+.27*ao;
  if(gloss>1.3)sum=vec3(1.,.97,.76);
  gl_FragColor=vec4(sum,1.);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('3D program');
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 for(let [name,n,off] of [['pos',3,0],['normal',3,3],['pigment',4,6]]){
  const loc=gl.getAttribLocation(program,name);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,40,off);gl.enableVertexAttribArray(loc)
 }
 const a=gl.getUniformLocation(program,'angle'),s=gl.getUniformLocation(program,'scale');
 let count=0;
 return {
  paint(type){let v=geometry(type,false);count=v.length/10;gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW)},
  draw(yaw,pitch){
   let w=canvas.width,h=canvas.height,size=Math.min(w/5.95,h/4.07);
   gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform4f(a,cos(yaw),sin(yaw),cos(pitch),sin(pitch));gl.uniform2f(s,size*2/w,size*2/h);
   gl.drawArrays(gl.TRIANGLES,0,count)
  },
  dispose(){gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()}
 }
}
// Small software z-buffer for browsers with hardware rendering disabled.
function raster(canvas){
 const ctx=canvas.getContext('2d');
 let verts;
 return {
  paint(type){verts=geometry(type,true)},
  draw(a,b){
   const w=canvas.width,h=canvas.height,m=min(w/5.95,h/4.07),C=cos(a),S=sin(a),D=cos(b),E=sin(b);
   const pixels=ctx.createImageData(w,h),dst=new Uint32Array(pixels.data.buffer),zbuf=new Float32Array(w*h);zbuf.fill(-10);
   function point(i){
    const x=verts[i],y=verts[i+1]-1.46,z=verts[i+2]-.04,t=S*x+C*z,Z=E*y+D*t,d=m/(1-Z*.052);
    return [w*.5+(C*x-S*z)*d,h*.5-(D*y-E*t)*d,Z]
   }
   for(let i=0;i<verts.length;i+=30){
    let [x,y,z]=point(i),[x1,y1,z1]=point(i+10),[x2,y2,z2]=point(i+20);
    const dx=x1-x,dy=y1-y,u=x2-x,v=y2-y,area=dx*v-dy*u;
    if(abs(area)<.002)continue;
    const nx=C*verts[i+3]-S*verts[i+5],ny=D*verts[i+4]-E*(S*verts[i+3]+C*verts[i+5]),nz=E*verts[i+4]+D*(S*verts[i+3]+C*verts[i+5]);
    if(nz<-.49)continue;
    const gloss=verts[i+9],red=verts[i+6]*255,green=verts[i+7]*255,blue=verts[i+8]*255;
    const k=.62+.58*max(0,-.42*nx+.72*ny+.53*nz)+.125*max(0,nx)+.14*ny;
    const shine=gloss*(165*max(0,ny*.49+nz*.86-nx*.13)**24+100*(1-max(0,nz))**4);
    const band=ny*nz*2;
    const l=max(0,Math.floor(min(x,x1,x2))),r=min(w-1,Math.ceil(max(x,x1,x2))),top=max(0,Math.floor(min(y,y1,y2))),end=min(h-1,Math.ceil(max(y,y1,y2)));
    for(let Y=top;Y<=end;Y++)for(let X=l;X<=r;X++){
     let q=((X-x)*v-(Y-y)*u)/area,t=((Y-y)*dx-(X-x)*dy)/area;
     if(q<-.0001||t<-.0001||q+t>1.0001)continue;
     const depth=z+q*(z1-z)+t*(z2-z),off=Y*w+X;
     if(depth<=zbuf[off])continue;
     zbuf[off]=depth;
     let height=verts[i+1]+q*(verts[i+11]-verts[i+1])+t*(verts[i+21]-verts[i+1]);
     let lx=(X-w*.5)/m,slope=height-lx*.15;
     let lightness=k*(.84+.085*height);
     let glow=shine+gloss*55*max(0,1-abs(slope-2.25)*5);
     let R=red*lightness+glow,G=green*lightness+glow,B=blue*lightness+glow;
     if(gloss>.80&&gloss<=.90){
      let sky=limit((height-1.47)*1.4,0,1),spec=limit(1-abs(lx-.58*slope+.35)*7,0,1)*.46;
      let lane=(lx-.54*height+4.2)*1.2%1;
      if(lane<.08||lane>.94)spec+=.18;
      const L=sky*.92+spec*1.1;
      R=11+L*66;G=34+L*124;B=57+L*136
     }else if(gloss>.90&&gloss<1.3){
      const t=height*6-lx*.6+band*2;
      let line=t-Math.floor(t);
      const sky=limit((line-.42)*8,0,1);
      const L=99+91*sky+82*max(0,1-abs(line-.29)*6)+64*max(0,1-abs(line-.58)*6);
      R=L+13-36*sky+glow*.45;G=L-17+glow*.5;B=L-30+38*sky+glow*.5
     }else if(gloss>1.3){
      R=255;G=244;B=158
     }else if(abs(red-83)<.1&&green<43){
      let lamp=limit(.98-(1.89-height)*2,0,1);
      R=85+140*lamp;G=31+70*lamp;B=20+18*lamp
     }
     dst[off]=0xff000000|(limit(R,0,255)|0)|((limit(G,0,255)|0)<<8)|((limit(B,0,255)|0)<<16)
    }
   }
   ctx.putImageData(pixels,0,0)
  },dispose(){}
 }
}
export function show(host,type,moving){
 const canvas=document.createElement('canvas'),surface=document.createElement('canvas');
 const out=canvas.getContext('2d',{alpha:true,willReadFrequently:true});
 let gl=surface.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
 let engine;
 try{if(gl)engine=gpu(surface,gl)}catch{gl=null}
 if(!gl)engine=raster(canvas);
 // Present through a regular canvas. Test the actual first frame before retiring the cover.
 function present(a,b,verify=false){
  engine.draw(a,b);
  if(!gl)return;
  out.clearRect(0,0,canvas.width,canvas.height);
  out.drawImage(surface,0,0);
  if(gl.isContextLost()||(verify&&!out.getImageData(canvas.width>>1,canvas.height>>1,1,1).data[3])){
   engine.dispose();gl=null;engine=raster(canvas);engine.paint(type);engine.draw(a,b)
  }
 }
 let yaw=.59,pitch=.117,goal=yaw,up=pitch,drag=null,auto=moving,on=true,raf,then=0,touched=0,gone=false;
 const resize=()=>{
  const scale=gl?min(1.5,devicePixelRatio,1080/host.clientWidth):min(1.85,1024/host.clientWidth);
  canvas.width=Math.round(host.clientWidth*scale);canvas.height=Math.round(host.clientHeight*scale);
  if(!canvas.width||!canvas.height)return;
  surface.width=canvas.width;surface.height=canvas.height;present(yaw,pitch,true)
 };
 function loop(now){
  if(gone||!on)return;
  raf=requestAnimationFrame(loop);
  if(now-then<(gl?31:59))return;
  let idle=auto&&!drag&&now>touched;
  if(!idle&&abs(goal-yaw)+abs(up-pitch)<.0002)return;
  then=now;
  let target=idle?goal+.23*sin((now-touched)*.00069):goal;
  yaw+=(target-yaw)*(gl?.16:.32);pitch+=(up-pitch)*.24;
  present(yaw,pitch);
 }
 function spin(n){goal+=n*.79;touched=performance.now()+5000}
 canvas.onpointerdown=e=>{
  drag=[e.clientX,e.clientY,yaw,pitch];canvas.setPointerCapture(e.pointerId);host.focus({preventScroll:true})
 };
 canvas.onpointermove=e=>{
  if(!drag)return;goal=drag[2]+(drag[0]-e.clientX)*.012;up=limit(drag[3]+(e.clientY-drag[1])*.003,-.02,.52)
 };
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;touched=performance.now()+4500};
 host.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();spin(e.key==='ArrowLeft'?-1:1)}};
 engine.paint(type);resize();host.replaceChildren(canvas);
 let observer=new ResizeObserver(resize);observer.observe(host);raf=requestAnimationFrame(loop);
 return {
  spin,motion(val){auto=val;if(!val)goal=yaw},
  paint(next){type=next;engine.paint(next);present(yaw,pitch,true);if(auto){goal+=tau;touched=performance.now()+1800}},
  visible(val){if(on===val)return;on=val;cancelAnimationFrame(raf);if(on)raf=requestAnimationFrame(loop)},
  dispose(){gone=true;cancelAnimationFrame(raf);observer.disconnect();engine.dispose()}
 }
}