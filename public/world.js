import {barricades,grounds,courts} from './winter.js'
import {eyeColors,faceNames,builds,stature} from './identity.js'
import {giftStand} from './gifts.js'
import {arena} from './arena.js'
import {racingIce,podiumFloor} from './track.js'
import {beginShadows,projectShadow,shadowMesh} from './shadow.js'
import {character} from './character.js'
import {materials} from './materials.js'
const {PI,sin,cos,sqrt,abs,min,max,hypot,floor}=Math,T=2*PI
let seed=32746
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const R=(a,b)=>a+rnd()*(b-a),pick=a=>a[Math.floor(rnd()*a.length)]
const add=(p,q)=>[p[0]+q[0],p[1]+q[1],p[2]+q[2]],mul=(p,s)=>[p[0]*s,p[1]*s,p[2]*s]
const warm=[320,180,48],ice=[172,201,252],snow=[213,225,255],iron=[32,39,54],gold=[255,170,44],pine=[35,88,62],red=[189,18,29]
const seats=[],doors=[],places=[],hidden=[],casters=[]
let buf=new Float32Array(27*160000),len=0,bulbs=[],obstacles=[],pools=[],shadow=[]
function vertex(p,c,m,u,v){
 if(len+9>buf.length){let t=new Float32Array(buf.length*2);t.set(buf);buf=t}
 buf[len++]=p[0];buf[len++]=p[1];buf[len++]=p[2];buf[len++]=c[0];buf[len++]=c[1];buf[len++]=c[2];buf[len++]=u;buf[len++]=v;buf[len++]=m
}
function tri(a,b,c,k,l=k,n=k,m=0){vertex(a,k,m,0,0);vertex(b,l,m,1,0);vertex(c,n,m,0,1)}
function quad(a,b,c,d,k,m=0,u=.999,v=.999,kl=k,kr=k,kd=k){
 vertex(a,k,m,0,0);vertex(b,kl,m,u,0);vertex(c,kr,m,u,v)
 vertex(c,kr,m,u,v);vertex(d,kd,m,0,v);vertex(a,k,m,0,0)
}
function glow(p,col,size){bulbs.push(...p,...col,size)}
function pool(x,z,r,p){pools.push([x,z,r,p])}
function shade(x,z,r,p=.6){shadow.push([x,z,r,p])}
function block(x,z,r){obstacles.push([x,z,r])}
function local(x,y,z,a=0){let s=sin(a),c=cos(a);return (u,v,w)=>[x+c*u+s*w,y+v,z-s*u+c*w]}
function box(p,w,h,d,k,a=0,m=0){
 let f=local(...p,a),x=w/2,y=h/2,z=d/2
 const A=f(-x,-y,z),B=f(x,-y,z),C=f(x,y,z),D=f(-x,y,z),E=f(-x,-y,-z),F=f(x,-y,-z),G=f(x,y,-z),H=f(-x,y,-z)
 let uv=m===2?max(1,w/3):1
 quad(A,B,C,D,k,m,uv,1);quad(F,E,H,G,mul(k,.83),m,uv,1);quad(E,A,D,H,mul(k,.73),m);quad(B,F,G,C,mul(k,.65),m)
 quad(D,C,G,H,mul(k,1.27),m);quad(E,F,B,A,mul(k,.46),m)
}
function taper(p,h,r,b,col,n=10,m=0){
 let [x,y,z]=p,pt=(a,s,v)=>[x+s*sin(a),y+v,z+s*cos(a)]
 for(let i=0;i<n;i++){
  let a=T*i/n,t=T*(i+1)/n,c=mul(col,.79+.24*cos(a+1))
  let A=pt(a,r,0),B=pt(t,r,0),C=pt(t,b,h),D=pt(a,b,h)
  quad(A,B,C,D,c,m);if(b>0)tri(C,D,[x,y+h,z],mul(col,1.14))
  if(r>0)tri(A,B,p,mul(c,.55))
 }
}
function beam(a,b,r,col,n=5){
 let [x,y,z]=add(b,mul(a,-1)),q=hypot(x,z),l=hypot(x,y,z)
 if(l<.001)return
 let u=q>.0001?[z/q,0,-x/q]:[1,0,0],v=q>.0001?[-x*y/q/l,q/l,-z*y/q/l]:[0,0,1]
 let point=t=>add(mul(u,cos(t)*r),mul(v,sin(t)*r))
 for(let j=0;j<n;j++){
  let p=point(T*j/n),s=point(T*(j+1)/n)
  quad(add(a,p),add(b,p),add(b,s),add(a,s),mul(col,.8+.28*sin(T*(j+.5)/n)))
 }
}
function sphere(p,r,col,n=9,shine=false,stretch=[1,1,1],tex=0){
 let stacks=Math.ceil(n*.64),prev=[]
 for(let j=0;j<=stacks;j++){
  let v=PI*(j/stacks-.5),row=[]
  for(let i=0;i<=n;i++){
   let a=i*T/n,x=cos(v)*sin(a),y=sin(v),z=cos(v)*cos(a)
   let xyz=add(p,[x*stretch[0]*r,y*stretch[1]*r,z*stretch[2]*r])
   let t=max(0,-x*.51+y*.69+z*.5)
   let color=mul(col,.43+.25*y+.6*t+.17*max(0,x-z))
   if(shine){
    let spot=pow(max(0,-x*.42+y*.54+z*.728),12)+pow(max(0,x*.71+y*.39-z*.585),18)
    color=add(mul(col,.61+.48*t+.24*sin(8*v)),mul([258,222,180],spot))
   }
   row.push([xyz,color])
   if(i&&j)quad(prev[i-1][0],prev[i][0],xyz,row[i-1][0],prev[i-1][1],tex,1,1,prev[i][1],color,row[i-1][1])
  }
  prev=row
 }
}
const pow=Math.pow
let beyondPond=false
function spruce(x,z,h,hero=false){
 if(!beyondPond&&z< -23&&abs(x)<32)return
 const radius=h*(hero?.361:.234)*R(.98,1.03),base=hero?1.16:.3
 let small=h<5||hypot(x,z)>25,levels=hero?21:small?7:12
 taper([x,-.16,z],h,.19*h/7,.019,[80,54,43],7,2)
 if(!hero)block(x,z,.38+radius*.76)
 shade(x,z,radius*1.39,.82)
 for(let j=0;j<levels;j++){
  let q=j/levels,y=base+(h-base)*q,r=radius*(1-q)**.91
  let thick=(h-base)/levels,reach=thick*1.82+r*.25
  let nr=hero?floor(14+5*r):small?6:14
  let phase=rnd()*T
  // The core is an irregular canopy under textured, folded branches.
  for(let i=0;i<nr;i++){
   let a=phase+T*i/nr,t=a+T/nr
   let tip=r*(hero?R(.9,1.1):R(.82,1.2)),root=r*.17,dy=R(-.14,.14)*thick,wide=(hero?.28:.53)*tip+.085
   let pt=local(x,y+dy,z,a)
   let k=hero?R(.52,1.06):R(.62,1.05)
   let lo=pt(0,0,r*.58),hi=pt(0,min(reach,h-y),r*.23)
   let next=local(x,y,z,t)
   quad(lo,next(0,0,r*.58),next(0,min(reach,h-y),r*.23),hi,mul([9,32,29],k))
   let start=min(h-y,reach*(hero?1:.84)),end=R(-.24,.17)*thick
   let c=hero?mul([169,221,189],k):mul([136,166,210],k)
   // Reserve the fourth snowy spruce tile for the gift billboard.
   let tex=(hero?5:9)+floor(rnd()*(hero?4:3))
   let A=pt(-wide*.58,start,root),B=pt(-wide*.62,end,tip),C=pt(wide*.62,end,tip),D=pt(wide*.58,start,root)
   quad(A,B,C,D,c,tex)
   let droop=wide*(hero?.52:.66)
   quad(pt(0,start+droop*.33,root),pt(0,end+droop*.4,tip*.93),pt(0,end-droop*.66,tip*1.035),pt(0,start-droop*.8,root),mul(c,.91),tex)
   if(!hero&&!small){
    quad(pt(-wide*.64,start*.78,r*.39),pt(-wide*.46,.33*thick,tip),pt(wide*.5,-.14*thick,tip*.95),pt(wide*.64,start*.74,r*.39),mul(c,1.08),tex)
   }
   if(hero){
    let s=R(-.4,.4)
    quad(pt(-wide,start*.91,r*.49),pt(-wide*.72+s,.18*thick,tip*1.03),pt(.78*wide+s,-.45*thick,tip*1.02),pt(wide,start*.78,r*.49),mul(c,1.12),5+floor(rnd()*4))
   }
  }
 }
}
function grand(){
 spruce(0,0,11.7,true);block(0,0,5.16)
 let radius=y=>4.36*max(.019,(11.74-y)/10.8)**.94
 // Helical strings and individual lights between them
 for(let j=0;j<10;j++){
  let y=1.24+j*1.018,r=radius(y),n=floor(38*r)+20,phase=j*2.02
  let point=a=>{let h=y+(.19+.025*r)*sin(a*(9-floor(j*.56))+phase);let v=radius(h)+.083;return [sin(a)*v,h,cos(a)*v]}
  for(let i=0;i<n;i++){
   let a=T*i/n,p=point(a)
   beam(p,point(a+T/n),.012,[125,90,41],3)
   glow(p,pick([[451,236,61],[380,212,69],[477,319,147]]),R(.26,.45))
  }
  for(let i=0;i<r*34;i++){
   let a=rnd()*T,h=y+R(-.29,.78),v=radius(h)+R(-.31,.13)
   glow([sin(a)*v,h,cos(a)*v],pick([[352,152,27],[431,240,75],[315,202,77]]),R(.21,.48))
  }
  for(let i=0;i<r*4.8;i++){
   let a=T*i/Math.ceil(r*4.8)+j,h=y+R(-.33,.5),v=radius(h)+.143
   let p=[sin(a)*v,h,cos(a)*v],size=R(.095,.195)*min(1,r+.28)
   let col=pick([red,red,[212,16,28],[243,164,44],[255,193,65],[203,211,220]])
   sphere(p,size,col,10,true)
   taper(add(p,[0,size*.93,0]),.052,.037,.037,gold,6);beam(add(p,[0,size,0]),add(p,[-.26*sin(a),size+.29,-.26*cos(a)]),.008,gold,3)
   glow(add(p,[0,size*.4,size*.9]),[140,91,44],.08)
  }
 }
 // Double-sided faceted star with a solid rim
 let center=[0,12.04,0]
 let edge=(i,z)=>{let r=i%2?.34:.784;return add(center,[r*sin(i*PI/5),r*cos(i*PI/5),z])}
 for(let i=0;i<10;i++){
  for(let k of [-1,1])tri(edge(i,.067*k),edge(i+1,.067*k),add(center,[0,0,.245*k]),i%2?[255,161,21]:[255,242,124],[255,217,77],[400,369,226])
  quad(edge(i,-.067),edge(i,.067),edge(i+1,.067),edge(i+1,-.067),gold)
  glow(edge(i,.095),[309,169,28],.64)
 }
 for(let i of [-1,1])glow(add(center,[0,0,.312*i]),[390,208,60],2.48)
 for(let i=0;i<26;i++){
  let a=T*i/26,r=R(3.71,4.12),w=R(.47,.85),h=R(.38,.88)
  let x=r*sin(a),z=r*cos(a),f=local(x,0,z,a),col=pick([red,[9,105,95],[200,128,36],[173,16,29]]),rib=col[0]===200?red:gold
  box(f(0,h/2,0),w,h,w*.78,col,a,4)
  box(f(0,h-.038,0),w+.055,.115,w*.78+.055,mul(col,1.24),a)
  box(f(0,h/2,0),.106,h+.05,w*.78+.062,rib,a)
  box(f(0,h/2,0),w+.062,h+.059,.107,rib,a)
  for(let k of [-1,1])for(let j=0;j<8;j++){
   let b=t=>f(k*.11*(1-cos(t)),h+.081+.065*sin(t),.04*sin(t))
   beam(b(j*T/8),b((j+1)*T/8),.024,rib,4)
  }
  shade(x,z,w,.64)
 }
 pool(0,0,9,1);shade(0,0,4.45,.72)
}
function garland(f,l,r,y,z,n,drop){
 let pos=t=>f(l+t*(r-l),y-4*drop*t*(1-t),z)
 for(let i=0;i<n;i++){
  let p=pos(i/n)
  beam(p,pos((i+1)/n),.016,iron,3)
  glow(add(p,[0,-.04,0]),[372,190,57],.39)
 }
}
function lodge(x,z,a){
 const portal=local(x,0,z,a)(0,0,5.6)
 doors.push({x:portal[0],z:portal[2],a,id:doors.length+1})
 const f=local(x,0,z,a),wood=[114,59,38],trim=[84,38,25],roof=[49,39,44]
 let bx=(u,v,w,dx,dy,dz,k,m=2)=>box(f(u,v,w),dx,dy,dz,k,a,m)
 bx(0,.18,0,7.48,.46,6.53,[94,90,104],3)
 // The logs form a hollow shell. Leave the front open up to the lintel.
 for(let j=0;j<16;j++){
  const y=.46+j*.203,w=7.19+(j%2)*.08,k=mul(wood,R(.75,1.12))
  bx(0,y,-3.09,w,.205,.06,k)
  for(const side of [-1,1]){
   bx(side*(w/2-.035),y,0,.07,.205,6.24,k)
   if(j<12)bx(side*(w+1.26)/4,y,3.09,(w-1.26)/2,.205,.06,k)
  }
  if(j>=12)bx(0,y,3.09,w,.205,.06,k)
 }
 for(let j=0;j<13;j++)bx(0,3.68+j*.196,0,7.24*(1-j/13),.2,6.24,mul(wood,R(.8,1.26)),2)
 for(let side of [-1,1]){
  for(let z of [-3.1,3.1])bx(3.57*side,1.9,z,.24,3.6,.24,trim)
  let A=f(0,6.52,3.86),B=f(side*4.29,3.29,3.86),C=f(side*4.29,3.29,-3.86),D=f(0,6.52,-3.86)
  let up=p=>add(p,[0,.26,0])
  quad(A,B,C,D,roof,2,2,2);quad(up(A),up(B),up(C),up(D),mul(ice,side===1?.81:.95),1,2,3)
  quad(A,B,up(B),up(A),ice,1);quad(D,C,up(C),up(D),ice,1);quad(B,C,up(C),up(B),ice,1)
  for(let u of [-3.8,3.8]){
   let q=t=>f(t*4.32*side,6.47-t*3.27,u)
   beam(q(0),q(1),.115,trim,6)
   for(let j=0;j<25;j++){
    let p=add(q(j/25),[0,-.092,u*.018])
    glow(p,[389,191,57],.387)
    if(rnd()<.49)taper(add(p,[0,-.012,0]),-R(.07,.25),.032,.001,ice,4)
   }
  }
  bx(side*4.22,3.3,0,.16,.23,7.68,trim)
 }
 bx(2,5.67,-1.3,.79,2.28,.78,[122,82,69],3);bx(2,6.88,-1.3,.98,.22,.94,ice,1)
 function windowAt(p,a,w,h){
  let g=local(...p,a)
  let pane=(u,v,z,dx,dy,d,k,m=2)=>box(g(u,v,z),dx,dy,d,k,a,m)
  pane(0,0,0,w+.23,h+.23,.14,trim)
  pane(0,0,.088,w,h,.038,[341,169+R(0,44),74],4)
  for(let j=-1;j<=1;j++){pane(j*w*.5,0,.121,.053,h+.08,.066,trim);pane(0,h*.5*j,.126,w+.11,.05,.067,trim)}
  pane(0,-h/2-.099,.14,w+.34,.116,.28,ice,1)
  glow(g(0,.1,.19),[136,69,13],2.11)
 }
 for(let side of [-1,1]){
  for(let j of [-1,1]){
   windowAt(f(j*2.22,1.98,3.15*side),a+(side===1?0:PI),1.43,1.46)
   windowAt(f(3.67*side,1.98,j*1.53),a+side*PI/2,1.4,1.45)
  }
  windowAt(f(0,4.53,3.15*side),a+(side===1?0:PI),1.1,1.04)
 }
 // Keep the seeded wood variation independent of the number of visible rooms.
 doors[doors.length-1].sill=[149,73+R(0,44),34]
 bx(0,.156,3.72,4.46,.31,1.31,wood);bx(0,.093,4.59,2.32,.18,.53,wood)
 for(let s of [-1,1]){
  bx(1.93*s,1.78,4.04,.16,3.1,.16,wood)
  glow(f(1.93*s,2.9,4.16),warm,.82)
 }
 bx(0,3.31,3.92,4.6,.19,1.61,trim);bx(0,3.47,3.92,4.67,.16,1.65,ice,1)
 garland(f,-2.29,2.29,3.29,4.76,24,.22)
 let entry=f(0,0,4.42)
 pool(entry[0],entry[2],4.3,.86);shade(x,z,6.2,.8)
 obstacles.push([x,z,3.97,3.49,a])
 for(let v of [-1,0,1]){
  let p=f(v*1.52,0,4.08);block(p[0],p[2],.86)
 }
}
function lamp(x,z,h=4.17){
 casters.push([x,z,.26,.26,0,.33])
 const k=h/4.17
 function piece(u,v,r,b,col=iron,n=10){taper([x,u*k,z],v*k,k*r,k*b,col,n)}
 piece(0,.16,.252,.24);piece(.16,.25,.189,.17);piece(.4,.42,.151,.09);piece(.77,2.65,.071,.05)
 for(let y of [.4,.48,.79,.91,2.88,3.1,3.26])piece(y,.055,y<1?.159:.103,y<1?.142:.101,[117,82,44])
 piece(3.18,.17,.089,.237);piece(3.34,.064,.262,.25)
 piece(3.4,.56,.215,.282,[510,304,120],6)
 for(let i=0;i<6;i++){
  let a=i*T/6
  beam([x+.23*k*sin(a),3.39*k,z+.23*k*cos(a)],[x+.305*k*sin(a),3.97*k,z+.305*k*cos(a)],k*.023,iron,5)
 }
 piece(3.94,.09,.36,.344);piece(4,.287,.36,.073);piece(4.06,.255,.337,.071,ice,10);piece(4.32,.128,.052,.013)
 glow([x,3.68*k,z+.015],[325,186,61],2.69*k)
 for(let j=0;j<6;j++)glow([x+.279*k*sin(j*T/6+.46),3.68*k,z+.279*k*cos(j*T/6+.46)],[222,136,48],1.78*k)
 for(let j=0;j<4;j++){
  let a=j*PI/2
  for(let i=0;i<9;i++){
   let t=i*T/9+a
   sphere([x+.086*sin(t),k*(2.49+.062*j+sin(t)*.095),z+.086*cos(t)],R(.064,.098),j===3&&i%3?red:pine,5)
  }
 }
 pool(x,z,5.9*k,1.6);shade(x,z,.55,.88);block(x,z,.36)
}
function bench(x,z,a){
 casters.push([x,z,1.52,.43,a,.59])
 for(let i of [-.8,0,.8]){let p=local(x,0,z,a)(i,0,0);seats.push({x:p[0],z:p[2],a,seat:'0-'+seats.length})}
 let f=local(x,0,z,a)
 function plank(y,z,w,h,d,k){box(f(0,y,z),w,h,d,k,a,2)}
 for(let i=0;i<4;i++)plank(.53,.28-.172*i,2.97,.089,.156,[140,67,34])
 for(let i=0;i<3;i++)plank(.81+i*.181,-.35-i*.04,2.97,.155,.074,[141,66,39])
 plank(1.264,-.43,2.966,.051,.09,snow)
 for(let j of [-1,1]){
  let p=(y,z)=>f(j*1.22,y,z)
  for(let z of [-.31,.28])beam(p(0,z),p(.54,z*.81),.056,iron)
  beam(p(.48,.32),p(.48,-.36),.075,iron);beam(p(0,-.21),p(1.227,-.435),.051,iron)
  beam(p(.51,.3),p(.81,.23),.041,iron);beam(p(.81,.23),p(.81,-.32),.045,iron)
 }
 obstacles.push([x,z,1.53,.455,a,.575,'bench']);shade(x,z,2.19,.62)
}
function snowman(x,z){
 casters.push([x,z,.61,.61,0,.72])
 let f=local(x,0,z,-.48)
 for(let [h,r] of [[.54,.625],[1.29,.464],[1.928,.37]])sphere(f(0,h,0),r,[255,285,330],20,false,[1,1,1],1)
 for(let j of [-1,1]){
  beam(f(j*.32,1.19,0),f(j*.95,1.77,.14),.033,[80,45,28])
  beam(f(j*.75,1.59,.084),f(j*.78,1.81,.06),.021,[84,48,29])
  sphere(f(j*.126,1.979,.351),.045,iron,7,true)
 }
 for(let j=-2;j<=2;j++)sphere(f(j*.059,1.81+.012*j*j,.344-.002*j*j),.018,iron,5)
 for(let j of [.46,.75,1.18,1.41])sphere(f(0,j,j<1?.598:.45),.048,iron,7,true)
 for(let j=0;j<8;j++)sphere(f(0,1.925-.005*j,.375+.046*j),.078-.008*j,[255,115,17],7)
 taper(f(0,1.54,0),.165,.406,.36,red,18)
 for(let j=0;j<8;j++)box(f(.175+.009*j,1.55-.075*j,.44-.006*j),.156,.079,.06,j%2?[143,12,31]:red,-.36,4)
 taper(f(0,2.19,0),.055,.457,.448,iron,20);taper(f(0,2.22,0),.402,.294,.271,iron,20);taper(f(0,2.238,0),.09,.301,.297,red,20)
 taper(f(0,2.62,0),.025,.28,.275,snow,18)
 block(x,z,.74);shade(x,z,1.13,.88)
}
// Bake soft, oriented shadows for fixed furniture into the snow and
// paving. Nearby lights are used here and for the live character silhouettes.
function localShade(x,z){
 let factor=1
 for(const [px,pz,w,d,a,height] of casters){
  const dx=x-px,dz=z-pz
  if(abs(dx)>w+2||abs(dz)>w+2)continue
  const [sx,sz]=lamplight(px,pz,0)
  const u=dx-sx*height*.63,v=dz-sz*height*.63
  const q=max(0,abs(u*cos(a)-v*sin(a))-w*.78)
  const r=max(0,abs(u*sin(a)+v*cos(a))-d*.75)
  const edge=1.5*(q*q+r*r)/(.036+height*height*.42)
  factor*=1-.438*Math.exp(-edge)
 }
 return factor
}
let terrain=[]
function path(){
 let N=144,step=.5,rows=[]
 for(let j=0;j<=N;j++){
  let row=[]
  for(let i=0;i<=N;i++){
   let x=i*step-36,z=j*step-36,d=hypot(x,z),v=min(abs(x),abs(z),abs(d-6.75))
   let snowbank=min(1,max(0,v-1.55))*(.086+.065*sin(x*1.51+z*.32)+.044*cos(z*1.02-x))
   let h=-.045+R(-.006,.006)+(z>19.5||z<-30||z<-18&&abs(abs(x)-6)<1.6?0:snowbank)
   let k=R(.957,1.04)*(.85+.065*sin(z*1.3+x*.93)+.03*sin(x*3))
   let light=0
   for(let [u,w,r,b] of pools)light+=max(0,1-((x-u)**2+(z-w)**2)/r**2)**3*b
   for(let [u,w,r,b] of shadow)k*=1-b*max(0,1-((x-u)**2+(z-w)**2)/r**2)**2
   let color=mul(add([121,153,214],mul([200,97,-20],min(1.17,light))),k*localShade(x,z))
   row.push([[x,h,z],color])
   if(i&&j){
    let prev=rows[j-1],a=prev[i-1],b=prev[i],c=row[i],d=row[i-1]
    quad(a[0],b[0],c[0],d[0],a[1],1,.297,.297,b[1],c[1],d[1])
   }
  }
  rows.push(row)
 }
 terrain=rows
 for(let k=0;k<4;k++){
  let f=local(0,0,0,k*PI/2)
  for(let j=0;j<39;j++)for(let i=-3;i<=3;i++){
   let x=.615*i+(j%2?.153:-.153),z=4.53+j*.429
   if(abs(x)>1.87||rnd()<.015)continue
   let pos=f(x,-.014,z),s=R(.94,1.08),lit=0
   for(let [u,w,r,b] of pools)lit+=max(0,1-((pos[0]-u)**2+(pos[2]-w)**2)/r**2)**3*b
   box(pos,.606,.024,.419,mul(add([57,73,103],mul([153,81,10],min(1,lit))),s*localShade(pos[0],pos[2])),k*PI/2,4)
  }
 }
}
function mountains(){
 for(let i=0;i<144;i++){
  let a=T*i/144,b=T*(i+1)/144
  function p(t,h,r){return [sin(t)*r,h,cos(t)*(r+(cos(t)<0?56:61))]}
  function height(t){return 12+3*sin(7*t)+1.5*cos(17*t)+.5*sin(66*t)}
  let A=p(a,height(a),64),B=p(b,height(b),64)
  tri(A,B,p(a,-2,42),[65,93,152],[92,125,176],[25,48,81])
  tri(B,p(a,-2,42),p(b,-2,42),[80,106,152],[31,50,92],[23,43,81])
 }
}
export function build(){
 const atlas=materials(rnd)
 grand();mountains()
 for(let k=0;k<4;k++){
  let a=k*PI/2,f=local(0,0,0,a)
  for(let [x,z] of [[11.65,-6.72],[-11.65,-6.72],[13.5,10.91],[-13.5,10.91]]){
   if(k!==0)continue
   let [u,,v]=f(x,0,z);lodge(u,v,atan(-u,-v))
  }
  for(let s of [-1,1]){
   for(let j of [8.95,15.2,21.3]){
    let [x,,z]=f(s*(j===8.95?4.35:3.41),0,j)
    if(k!==0&&j===8.95)continue
    lamp(x,z,j===8.95?4.38:3.84)
   }
   let [x,,z]=f(s*8.43,0,4.32)
   if(k===0)spruce(x,z,R(7.5,9.16))
   if(k===2){let [u,,v]=f(s*5.42,0,8.5);spruce(u,v,R(4,6))}
   if(k===1||k===3){let [u,,v]=f(0,0,s*18.4);if(s===1)spruce(u+1.5,v-5.4,6)}
   // The north pair of paths leads from the pond to the Ice Race gates.
   if(k!==2){
    let [u,,v]=f(s*6.68,0,17.49)
    spruce(u,v,R(6.8,10))
   }
  }
  if(k===0)snowman(6.26,7.4)
  if(k!==1)bench(...xz(f(-5.18,0,5.89)),a+.65)
  let [x,,z]=f(0,0,26.5)
  lodge(x,z,a+PI)
  for(let j=0;j<5;j++){
   let [x,,z]=f(R(9,16),0,R(19,23.5));spruce(x,z,R(6,12))
  }
 }
 for(let i=0;i<74;i++){
  let a=T*i/74,r=R(28.2,38.2)
  const x=sin(a)*r,z=cos(a)*r
  spruce(z>22?Math.sign(x)*Math.max(10,abs(x)*1.44):x,z>22?z+44:z,R(7.6,15))
 }
 for(let i=0;i<4;i++){
  let a=i*T/4,f=local(0,0,0,a)
  for(let s of [-1,1]){
   if(i===1||i===3)continue
   const pos=t=>f(s*(1+(i===0?7.43:4.42)*t),9.58-(i===0?2.7:5.7)*t-6.48*t*(1-t),.3+(i===0?4.02:8.2)*t)
   for(let j=0;j<27;j++){
    let p=pos(j/27);beam(p,pos((j+1)/27),.017,iron,3)
    glow(add(p,[0,-.044,0]),[387,212,61],.496)
   }
  }
 }
 // The rail marks the walkable edge of the forest.
 for(let j=0;j<88;j++){
  let a=j*T/88,mid=(j+.5)*T/88
  if(cos(mid)>.94||abs(sin(2*mid))<.38||cos(mid)<0&&abs(sin(mid))<.36)continue
  let p=(t,y)=>[23.06*sin(t),y,23.06*cos(t)]
  box(p(a,.55),.163,1.24,.163,[85,49,35],a,2)
  box(p(a,1.19),.19,.071,.19,ice,a,1)
  for(let y of [.37,.87])box(p(mid,y),1.674,.119,.085,[99,61,42],mid,2)
  box(p(mid,.961),1.674,.065,.11,ice,mid,1)
  if(j%2===0)glow(p(a,1.25),[336,191,67],.47)
 }
 giftStand({local,box,beam,sphere,quad,glow,pool,shade,obstacles})
 path()
 attractions()
 beyondPond=true
 const board=arena({atlas,quad,box,tri,beam,taper,sphere,glow,obstacles,garland,local,bench,lamp,spruce,pool,R})
 extendPark()
 // Clip back the handful of spruce branches that used to grow into solid cabins.
 const rooms=doors.map(d=>[...cabinPoint(d,0,0,0),sin(d.a),cos(d.a)])
 for(let i=0;i<len;i+=9){
  if(buf[i+8]<9||buf[i+8]>11||buf[i+1]>3.66)continue
  for(const [x,,z,s,c] of rooms){
   const u=buf[i]-x,v=buf[i+2]-z
   if(abs(u)>5||abs(v)>5)continue
   const localX=u*c-v*s,localZ=u*s+v*c
   if(abs(localX)>3.56||abs(localZ)>3.1)continue
   if(abs(localX)-3.56>abs(localZ)-3.1){
    const offset=Math.sign(localX)*3.57-localX
    buf[i]+=offset*c;buf[i+2]-=offset*s
   }else{
    const offset=Math.sign(localZ)*3.11-localZ
    buf[i]+=offset*s;buf[i+2]+=offset*c
   }
  }
 }
 const mesh=buf.slice(0,len),lights=new Float32Array(bulbs)
 buf=new Float32Array(27*18000);bulbs=[];len=0
 return {atlas,board,mesh,lights,obstacles,seats,doors,places,hidden}
}
const atan=Math.atan2,xz=p=>[p[0],p[2]]

function attractions(){
 // Skating pond beyond the north path and two stalls at the west path.
 for(let j=0;j<52;j++){
  const a=j*T/52,b=a+T/52
  const rim=t=>[4.8*sin(t),.076,-15+3.76*cos(t)]
  tri([0,.075,-15],rim(a),rim(b),[145,202,230],[116,158,214],[98,150,196],1)
  if(j%3===0)sphere(rim(a),.19,ice,6,false,[1,.4,1])
 }
 for(let i=0;i<90;i++){
  let a=R(-3.75,3.75),z=R(-17,-13)
  beam([a,.082,z],[a+R(-.35,.35),.082,z+R(.22,.58)],.008,[197,218,249],3)
 }
 for(let k of [-1,1]){
  const x=k<0?-13.6:-12,z=k<0?-1.35:4.32,a=k===1?PI:0,f=local(x,0,z,a)
  let wood=[118,60,32]
  box(f(0,.51,0),3.28,1.02,1.16,wood,a,2)
  box(f(0,1.06,0),3.5,.105,1.45,[183,111,46],a,2)
  for(let i of [-1,1])box(f(i*1.55,1.82,-.36),.12,1.72,.12,wood,a,2)
  for(let j=0;j<14;j++)box(f(-1.69+j*.26,2.59,0),.263,.19,2,j%2?red:snow,a)
  garland(f,-1.8,1.8,2.48,.84,16,.27)
  for(let j=0;j<7;j++){
   let p=f(-1.22+j*.41,1.14,.1)
   if(k>0){taper(p,.22,.102,.124,j%2?red:pine);sphere(add(p,[0,.22,0]),.106,snow,7,false,[1,.62,1])}
   else {box(p,.295,.32,.31,j%2?pine:red,a);box(add(p,[0,.003,0]),.07,.325,.318,gold,a)}
  }
  obstacles.push([x,z,1.76,.84,a]);places.push({x,z:z-1.25*k,kind:k===1?'cocoa':'market'})
 }
 for(let [x,z] of [[-6,13],[13,-2],[-3.9,-20],[6.8,-4.6],[-18,1.6]]){
  hidden.push({x,z,kind:'present',id:hidden.length})
 }
}
export const palette=[
 ['Boy','Girl'],['#ffd5ac','#ecaf7d','#d08c5a','#af6740','#82462e','#60341e'],
 ['#311e1b','#743d26','#b46633','#e4b77b','#191b28','#e9e6e7'],['Short','Long','Bob','Curls','Braids','Ponytail','Swept'],
 ['#db273c','#097967','#3468bb','#e58725','#ab67cd','#e5e8ed'],['#24344d','#4d6591','#302328','#806349','#36665c','#a6b5c9'],
 ['#522d22','#101928','#9e5e35','#932539','#367787','#ece5da'],['#f9dfad','#d92b40','#048673','#f09924','#7b4cb2','#86c7dd'],
 ['Pom hat','Santa hat','Earmuffs','No hat','Antlers'],['Puffer','Peacoat','Sweater','Alpine'],['Scarf','Bow','Satchel','None','Backpack'],
 faceNames[0],builds,eyeColors
]
const color=(i,n)=>palette[i][n].slice(1).match(/../g).map(t=>parseInt(t,16))
const modelTools={vertex,local,box,sphere,beam,color}
export const cabinSeats=[[-2.48,0,PI/2],[-2.48,-.9,PI/2],[-2.48,.9,PI/2],[2.54,-.58,-PI/2],[2.54,.58,-PI/2]]
export const cabinObstacles=[[-2.56,0,.56,1.73,0,.572,'sofa'],[2.64,0,.54,1.32,0,.572,'sofa'],[0,-3.1,1.39,.68,0],[0,.14,.77,.53,0,.551,'table'],[-3,-2.72,.72],[3.1,2.5,.58]]
// The room simulation uses local metres. Render its camera, contents and
// occupants with the same similarity transform so parallax works both ways.
const roomScale=.84,roomFloor=.44
export function cabinPoint(d,x,y,z){
 const u=x*roomScale,v=z*roomScale-5.6,c=cos(d.a),s=sin(d.a)
 return [d.x+c*u+s*v,roomFloor+y*roomScale,d.z-s*u+c*v]
}
function placeRoom(vertices,start,d){
 const [x,y,z]=cabinPoint(d,0,0,0),c=roomScale*cos(d.a),s=roomScale*sin(d.a)
 for(let i=start;i<vertices.length;i+=9){
  const u=vertices[i],v=vertices[i+2]
  vertices[i]=x+c*u+s*v
  vertices[i+1]=y+vertices[i+1]*roomScale
  vertices[i+2]=z-s*u+c*v
 }
}
function doorLeaf(d,amount){
 // The frame is part of the door, including when the closed room skips the park.
 const frame=local(d.x,0,d.z,d.a),trim=[84,38,25]
 for(const side of [-1,1])box(frame(side*.69,1.56,-2.46),.14,2.46,.4,trim,d.a,2)
 box(frame(0,2.76,-2.46),1.52,.2,.4,trim,d.a,2)
 box(frame(0,.369,-2.42),1.42,.132,.6,d.sill,d.a,2)
 // One hinge and one panel serve both sides of the doorway.
 const angle=d.a-amount*PI*.49
 const hinge=local(...frame(-.625,1.54,-2.21),angle)
 const piece=(x,y,z,w,t,depth,c,m=2)=>box(hinge(x+.625,y,z),w,t,depth,c,angle,m)
 piece(0,0,0,1.26,2.32,.075,[90,43,24])
 for(const side of [-1,1]){
  for(let j=-3;j<=3;j++)piece(.177*j,0,side*.045,.166,2.31,.042,[139,63,32])
  piece(0,.49,side*.08,.75,.86,.064,[66,32,19])
  piece(0,.49,side*.121,.63,.73,.028,side<0?[86,145,218]:[355,194,72],4)
  piece(0,.49,side*.14,.055,.76,.046,iron)
  piece(0,.49,side*.14,.68,.05,.046,iron)
  sphere(hinge(1.085,-.19,side*.124),.065,gold,7,true)
 }
}
function inside(style,on,time){
 const wood=[157,85,47],trim=[82,46,33],glass=[53,98,148],rug=[red,[27,133,116],[96,86,175],[211,127,43]][style]
 let begin=len
 box([0,-.11,0],8,.2,7.3,wood,0,2);box([0,3.75,0],8,.21,7.3,trim,0,2)
 for(let j=0;j<4;j++){
  let a=j*PI/2,dep=j%2?4:3.62,f=local(0,0,0,a)
  for(let k=0;k<14;k++){
   const y=.131+k*.26,col=k%2?wood:mul(wood,1.12)
   if(j===0&&k<11){
    for(const side of [-1,1])box(f(side*2.425,y,dep),3.35,.262,.145,col,a,2)
   }else box(f(0,y,dep),8.21,.262,.145,col,a,2)
  }
  for(let i of [-1,1]){
   box(f(i*2,1.96,dep-.101),1.61,1.77,.14,trim,a)
   box(f(i*2,1.96,dep-.198),1.392,1.556,.079,glass,a)
   for(let k=-1;k<=1;k++){
    box(f(i*2+.707*k,1.96,dep-.252),.063,1.65,.08,wood,a)
    box(f(i*2,1.96+k*.78,dep-.254),1.45,.064,.085,wood,a)
   }
   for(let k=0;k<17;k++)sphere(f(i*2+.61*sin(k*42),1.96+.664*cos(k*22.5+time*.5),dep-.243),.014,snow,4)
  }
  for(let i=-12;i<=12;i++){
   let y=3.375-.22*abs(sin(i*.26))
   sphere(f(i*.3,y,dep-.25),.052,on?[540,325,87]:iron,5)
  }
 }
 for(const side of [-1,1])box([side*.82,1.38,3.54],.17,2.84,.29,trim,0,2)
 box([0,2.765,3.54],1.81,.24,.29,trim,0,2)
 box([0,-.055,3.78],1.52,.11,.56,wood,0,2)
 box([-1.727,1.42,3.428],.189,.29,.095,snow)
 box([-1.727,1.42,3.371],.104,.149,.047,on?gold:iron)
 box([0,.003,0],4.11,.021,4.13,rug,0,4)
 for(let j of [-1,1]){
  box([0,.019,j*1.916],3.83,.01,.046,gold)
  box([j*1.898,.019,0],.045,.01,3.85,gold)
  box([j*2.68,.312,0],1.05,.52,j<0?3.43:2.65,rug,0,4)
  box([j*3.11,.733,0],.34,1.116,j<0?3.43:2.65,rug,0,4)
  for(let k of [-1,1])box([j*2.72,.571,k*(j<0?1.63:1.23)],1.03,.64,.227,rug)
 }
 box([0,.502,.14],1.53,.097,1.043,wood,0,2)
 for(let x of [-.62,.62])for(let z of [-.4,.4])box([x,.25,.14+z],.088,.5,.088,trim)
 for(let j=-1;j<2;j++)taper([j*.456,.55,.17],.165,.078,.088,snow)
 box([0,1.88,-3.28],2.21,3.76,.75,[132,100,81],0,3)
 box([0,.78,-2.87],1.63,1.35,.11,[34,19,19]);box([0,1.538,-2.81],2.51,.17,.63,trim,0,2)
 for(let i=0;i<13;i++){
  let x=sin(i*4)*.604,y=.404+.31*sin(time*5+i)
  taper([x,.23,-2.712+.085*cos(i)],y+.23,.147,.013,i%2?[443,156,25]:[432,295,71],6)
 }
 for(let j of [-1,1])beam([-.71,.24,-2.55+j*.095],[.67,.27,-2.55-j*.07],.096,trim)
 for(let i=0;i<15;i++)sphere([.412*sin(i*T/15),2.31+.412*cos(i*T/15),-2.774],.127,i%4?pine:red,6)
 for(let i=0;i<4;i++)taper([-3,.17+i*.41,-2.7],1.13,.815-.137*i,.02,pine,11)
 for(let j=0;j<24;j++)sphere([-3+sin(j)*(.765-j*.025),.41+j*.08,-2.7+cos(j)*(.765-j*.025)],.051,j%2?gold:red,6)
 box([3.13,.472,2.51],.93,.95,.74,trim,0,2)
 box([3.13,1.13,2.51],.717,.393,.359,wood,0,2)
 for(let x of [-.177,.177])sphere([3.13+x,1.13,2.29],.116,iron,7)
 for(let i=begin;i<len;i+=9){
  let x=buf[i],z=buf[i+2],r=max(0,1-hypot(x,z+2.65)/4),heat=r*(1+.08*sin(time*5))
  let fade=on?1.07:.42
  for(let k=0;k<3;k++)buf[i+3+k]*=fade+heat*[.72,.28,.025][k]
 }
}
// Shorter skeletons keep both boots planted and the seat contact fixed.
function fitHeight(actor,start){
 const ratio=stature(actor.outfit)
 if(ratio===1)return
 const base=actor.y+(actor.seat?.677:0)
 for(let j=start+1;j<len;j+=9)buf[j]=base+(buf[j]-base)*ratio
}
// Reuse idle poses, and stagger joint work across crowded frames. The
// vertex positions still follow the interpolated player on every frame.
const poseCache=new WeakMap()
let frame=0
function drawPlayer(p,t,scene,light,count){
 const m=p.motion
 const idle=m&&m.crawl===+!!p.crawl&&m.duck===+!!p.crouch&&!m.weight&&!m.gain&&!m.tuck&&!m.land&&!p.move&&!p.speaking&&m.fold===+!!p.seat
 const stride=p.distant&&count>6?(count>20?3:2):1
 if(!m||scene.preview||scene.portrait||(!idle&&stride===1)){
  if(m)poseCache.delete(m)
  character(p,t,scene,light,modelTools)
  return
 }
 const old=poseCache.get(m),key=(p.crawl?'low':p.crouch?'duck':'up')+p.outfit.join('')+'-'+p.distant+'-'+p.full+'-'+p.economy
 const phase=(p.id?.charCodeAt(0)||0)%stride
 if(old&&old.key===key&&old.idle===idle&&abs(m.angle-old.a)<.08&&t>=old.t&&
    (idle?t-old.t<.16:t-old.t<.095&&frame%stride!==phase)){
  const src=old.data
  if(len+src.length>buf.length){
   const copy=new Float32Array(buf.length*2);copy.set(buf);buf=copy
  }
  buf.set(src,len)
  const dx=p.x-old.x,dy=p.y-old.y,dz=p.z-old.z
  if(dx||dy||dz)for(let i=len;i<len+src.length;i+=9){
   buf[i]+=dx;buf[i+1]+=dy;buf[i+2]+=dz
  }
  len+=src.length
  return
 }
 const start=len
 character(p,t,scene,light,modelTools)
 const data=old?.data.length===len-start?old.data:new Float32Array(len-start)
 data.set(buf.subarray(start,len))
 poseCache.set(m,{key,t,idle,a:m.angle,x:p.x,y:p.y,z:p.z,data})
}
// The courts and their paths are part of the park's static mesh, including during a match.
function extendPark(){
 const spruceBlue=[91,132,193],timber=[124,80,60],light=[342,225,118]
 quad([-58,-.08,35],[58,-.08,35],[58,-.08,94],[-58,-.08,94],spruceBlue,1,32,18)
 for(const court of courts){
  const {x,z,side,mode}=court,stage=playground(mode)
  const face=side*PI/2,accent=side>0?[249,161,92]:[94,252,221]
  const edge=side*5.4
  for(let i=0;i<56;i++){
   const v=19.8+.49*i
   box([edge,-.054,v],2.61,.102,.48,i%2?timber:[143,93,67],0,2)
   for(const s of [-1,1]){
    if(i>49&&s===side)continue
    const u=edge+s*1.31
    box([u,.069,v],.12,.14,.49,ice,0,1)
    if(i%6===0){
     box([u,.48,v],.146,.94,.15,timber,0,2)
     box([u,.99,v],.22,.22,.22,accent)
     glow([u,1.09,v],i%12?accent:light,.82)
    }
   }
  }
  box([side*6.9,-.051,z],1.1,.1,2.4,timber,0,2)
  for(const [cx,cz,a] of [[edge,21.5,PI],[side*6.75,z,face]]){
   const f=local(cx,0,cz,a)
   for(const s of [-1,1]){
    box(f(1.35*s,1.59,0),.17,3.19,.17,timber,a,2)
    box(f(1.35*s,2.27,0),.24,.25,.24,accent,a)
   }
   box(f(0,3.08,0),3.04,.31,.26,[31,59,83],a,2)
   box(f(0,3.27,0),3.15,.105,.32,snow,a,1)
   for(let j=-4;j<=4;j++)glow(f(.32*j,2.88,0),j%2?accent:light,.44)
  }
  for(let i=0;i<22;i++){
   const a=i*T/22,r=grounds[mode].radius+R(4.3,7.9)
   const u=x+sin(a)*r,v=z+cos(a)*r
   if(abs(u)>11&&v>29)spruce(u,v,R(7,13))
  }
  for(const [u,v,...rest] of grounds[mode].obstacles)obstacles.push([x+u,z+v,...rest])
  for(const [u,v,...rest] of stage.pools)pools.push([x+u,z+v,...rest])
  for(let i=0;i<stage.lights.length;i+=7){
   const [u,y,v,r,g,b,w]=stage.lights.subarray(i,i+7)
   glow([x+u,y,z+v],[r,g,b],w)
  }
  const end=len+stage.mesh.length
  if(end>buf.length){const next=new Float32Array(end+27*12000);next.set(buf);buf=next}
  buf.set(stage.mesh,len)
  for(let i=len;i<end;i+=9){buf[i]+=x;buf[i+2]+=z}
  len=end
 }
}
const stages=new Map()
let activeStage=null
function playground(mode){
 if(mode!=='battle'&&mode!=='freeze')return null
 if(stages.has(mode))return stages.get(mode)
 const prior={buf,len,bulbs,obstacles,pools,shadow,seed,casters:casters.length}
 buf=new Float32Array(27*28000);len=0;bulbs=[];obstacles=[];pools=[];shadow=[]
 seed=mode==='battle'?27:73
 try{
  const battle=mode==='battle',rim=grounds[mode].radius
  const team=x=>x<0?[223,47,59]:[55,134,252]
  const mint=[84,251,226],violet=[161,121,255]
  const accent=i=>battle?team(sin(i)):(cos(i*3)>0?mint:violet)

  // Low fence, lanterns and strings of pennants around the play boundary.
  for(let i=0;i<48;i++){
   const a=i*T/48,r=rim+.42,c=accent(a)
   if(i===(battle?36:12))continue
   const f=local(sin(a)*r,0,cos(a)*r,a)
   const span=2*r*Math.tan(PI/48)
   box(f(0,.34,0),span,.74,.22,[48,62,96],a,2)
   box(f(0,.652,-.118),span,.10,.06,c,a)
   box(f(0,.74,0),span,.085,.3,snow,a,1)
   box(f(span/2,.48,0),.15,1.08,.19,iron,a)
   if(i%4===0){
    const h=battle?4.4:5.3
    beam(f(0,0,0),f(0,h,0),.066,iron)
    sphere(f(0,h,0),.12,gold,6);glow(f(0,h,0),warm,1.5)
    const pt=t=>[(r*sin(a+t*PI/6)),h-.05-.84*sin(t*PI),r*cos(a+t*PI/6)]
    for(let j=0;j<12;j++){
     const v=pt(j/12),w=pt((j+1)/12)
     beam(v,w,.016,iron,3)
     if(j%2===0)tri(v,w,add(pt((j+.5)/12),[0,-.44,0]),j%4?c:snow)
     else glow(v,j%3?warm:c,.58)
    }
    pool(r*sin(a),r*cos(a),6,1)
   }
  }
  // Snow texture and inlaid court markings. Ice-coloured lanes retain normal traction.
  const tile=(x,z)=>{
   const r=hypot(x,z),a=Math.atan2(x,z)
   const edge=Math.exp(-((r-rim)**2)/10)
   const base=battle?[160,187,224]:[104,155,204]
   const c=add(base,mul(accent(a),edge*.27))
   return mul(c,.86+.09*cos(2*a+r)+.025*sin(x*3-z))
  }
  for(let z=-18;z<18;z+=2)for(let x=-18;x<18;x+=2){
   if(hypot(x+1,z+1)>rim+1.7)continue
   quad([x,0,z],[x+2,0,z],[x+2,0,z+2],[x,0,z+2],tile(x,z),1,.64,.64,tile(x+2,z),tile(x+2,z+2),tile(x,z+2))
  }
  const ring=(x,z,r,width,c)=>{
   const pt=(i,d)=>[x+d*sin(i*T/72),.012,z+d*cos(i*T/72)]
   for(let i=0;i<72;i++)quad(pt(i,r),pt(i+1,r),pt(i+1,r+width),pt(i,r+width),c)
  }
  ring(0,0,rim-.26,.12,snow)
  if(battle){
   ring(0,0,2.1,.085,snow)
   for(let z=-14;z<=14;z+=1)box([0,.013,z],.075,.012,.56,snow)
   for(const side of [-1,1])ring(side*6.4,0,2.48,.14,team(side))
  }else{
   for(const r of [3.4,8,12.8])ring(0,0,r,.15,r===8?violet:mint)
   for(let i=0;i<8;i++){
    const a=i*T/8,f=local(sin(a)*12.85,.035,cos(a)*12.85,a)
    for(const x of [-.7,0,.7])for(const s of [-1,1])beam(f(x,0,s*.54),f(x+.33,0,0),.062,snow)
   }
  }
  for(const [x,z,w,d,a,h,kind] of grounds[mode].obstacles){
   const f=local(x,0,z,a),c=team(x)
   if(kind==='crystal'){
    const along=w>d
    box(f(0,h*.38,0),w*2,h*.76,d*2,[63,103,172],a,1)
    for(let j=-2;j<=2;j++){
     const k=j===0?1:.88-.1*abs(j)
     const p=f(along?j*w*.37:0,0,along?0:j*d*.37)
     const r=min(w,d)*.88
     taper(p,h*k*.76,r,r*.93,[89,177,219],6)
     taper(add(p,[0,h*k*.76,0]),h*k*.24,r*.93,.01,j%2?mint:[195,214,255],6)
    }
    for(const s of [-1,1])box(f(0,.26,s*d),w*2,.085,.06,mint,a)
    glow(f(0,h+.04,0),mint,1.3)
    continue
   }
   const wood=kind==='wood'
   box(f(0,h/2,0),w*2,h,d*2,wood?[145,83,42]:[146,180,218],a,wood?2:1)
   for(const v of [.15,h-.19])box(f(0,v,0),w*2+.04,.102,d*2+.04,wood?iron:c,a)
   box(f(0,h,0),2*w+.09,.102,2*d+.09,snow,a,1)
   if(kind==='fort'){
    for(let j=-2;j<=2;j++)box(f(0,h+.2,j*1.08),2*w,.4,.56,snow,a,1)
    for(const s of [-1,1]){
     const pole=f(0,0,s*2.12)
     taper(pole,4,.074,.037,iron,7)
     sphere(add(pole,[0,4,0]),.11,gold,6)
     box(f(0,3.34,s*1.46),.06,.81,1.32,c)
     box(f(0,3.34,s*1.07),.07,.81,.12,snow)
    }
   }
  }
  const stage={mesh:buf.slice(0,len),lights:new Float32Array(bulbs),pools}
  stages.set(mode,stage)
  return stage
 }finally{
  ;({buf,len,bulbs,obstacles,pools,shadow,seed}=prior)
  casters.length=prior.casters
 }
}
export function liveMesh(players,scene,t){
 activeStage=playground(scene.match)
 frame++;len=0;beginShadows()
 if(!scene.portrait&&!activeStage&&(scene.zone||scene.homes))for(const d of doors){
  const own=scene.zone===d.id,home=scene.homes?.[d.id]||(own?scene:null)
  const swing=scene.match||scene.preview?0:home?.swing||0
  if(scene.zone&&!own&&!scene.swing)continue
  doorLeaf(d,swing)
  if(!own&&(!swing||!home))continue
  if(!own&&scene.eye){
   const dx=scene.eye[0]-d.x,dz=scene.eye[2]-d.z
   if(dx*sin(d.a)+dz*cos(d.a)<-2.55)continue
   if(scene.direction){
    const [s,c,span]=scene.direction
    const depth=dz*c-dx*s
    if(depth< -3||abs(dx*c+dz*s)>max(0,depth)*span+4)continue
   }
  }
  const start=len
  inside(home.style,home.on,t)
  placeRoom(buf.subarray(0,len),start,d)
 }
 if(!scene.zone&&!scene.portrait&&!activeStage){
  for(let p of hidden)if(!scene.found.has(p.id)){
   let y=.38+.035*sin(t*2+p.x)
   box([p.x,y,p.z],.452,.46,.452,[88,54,166]);box([p.x,y,p.z],.08,.493,.476,gold)
   box([p.x,y,p.z],.483,.496,.081,gold)
  }
  const b=scene.build%4
  if(!b)for(let j=0;j<3;j++)sphere([-6+.38*sin(j*T/3),.18,-2.78+.38*cos(j*T/3)],.266,snow,8)
  for(let step of scene.steps)ellStep(step,t*1000)
  for(let i=0;i<b;i++)sphere([-6,[.54,1.31,1.965][i],-2.78],[.616,.465,.356][i],snow,10)
  if(b===3){
   for(let i of [-1,1])sphere([-6+i*.116,1.99,-2.441],.039,iron,5)
   taper([-6,2.19,-2.78],.32,.351,.234,red,10)
  }
  for(let i=0;i<16;i++){
   let y=(t*.37+i*.271)%2.83
   sphere([12.66+.247*y*sin(i),6.56+y,11.61],.079+.076*y,[103,108,135],5)
  }
 }
 // The first-person shadow keeps the head and the player's true world pose.
 // The visible body follows the camera without changing shared movement.
 function actor(player,shadowOnly){
  const zone=player.zone||0
  const p={...player,air:Math.max(0,player.y-(player.floor||0)),
   y:player.y+(zone||player.floor||player.seat||scene.portrait?0:ground(player.x,player.z))}
  const light=lamplight(p.x,p.z,zone),start=len,shadowStart=shadowMesh().length
  let lighting=scene
  if(zone&&scene.eye){
   const d=doors[zone-1],dx=scene.eye[0]-d.x,dz=scene.eye[2]-d.z
   lighting={...scene,eye:[(dx*cos(d.a)-dz*sin(d.a))/roomScale,(scene.eye[1]-roomFloor)/roomScale,(dx*sin(d.a)+dz*cos(d.a)+5.6)/roomScale]}
  }
  if(shadowOnly)character({...p,full:false,distant:true},t,lighting,light,modelTools)
  else drawPlayer(p,t,lighting,light,players.length)
  fitHeight(p,start)
  if(!shadowOnly)lightCloth(start,light,zone,scene.homes?.[zone]?.on??scene.on)
  if(!scene.portrait)projectShadow(p,buf,start,len,light,ground,zone)
  if(zone){
   if(!shadowOnly)placeRoom(buf.subarray(0,len),start,doors[zone-1])
   placeRoom(shadowMesh(),shadowStart,doors[zone-1])
  }else if(!shadowOnly&&scene.quality!=='Low')reflect(p,scene.eye,start,len)
  if(shadowOnly){
   len=start
   const view=scene.bodyView
   if(!view||view.pitch>-.12&&!p.emote&&!p.crawl)return
   const [cx,,cz]=lighting.eye
   const body={...p,eyeBody:true,full:true,distant:false,
    x:cx-view.reach*sin(view.a),z:cz-view.reach*cos(view.a),a:view.a,
    motion:p.motion?{...p.motion,angle:view.a}:undefined}
   character(body,t,lighting,light,modelTools)
   fitHeight(body,start)
   lightCloth(start,light,zone,scene.homes?.[zone]?.on??scene.on)
   if(zone)placeRoom(buf.subarray(0,len),start,doors[zone-1])
  }
 }
 if(scene.first)actor(scene.first,true)
 for(const player of players)actor(player,false)
 if(scene.match==='hide'){
  for(const [x,z,w,d,a,h,material] of barricades){
   const wood=material==='wood'
   box([x,h/2,z],w*2,h,d*2,wood?[146,88,48]:[174,209,241],a,wood?2:1)
   box([x,h,z],w*2+.05,.105,d*2+.05,snow,a,1)
   if(wood)for(const dy of [.2,h-.23])box([x,dy,z],2*w+.02,.068,2*d+.02,iron,a)
  }
  for(let i=0;i<72;i++){
   const a=i*T/72
   box([21.5*sin(a),.1,21.5*cos(a)],1.55,.1,.11,i%2?gold:ice,a)
  }
 }
 if(scene.match==='freeze'){
  for(const p of players)if(p.frozen){
   for(let i=0;i<9;i++)taper([p.x+.38*sin(i*T/9),p.y+.02,p.z+.38*cos(i*T/9)],.74+.45*(i%3),.18,.01,[114,219,255],5)
  }
 }
 for(let b of scene.balls)sphere(b,.111,snow,8)
 for(const p of scene.arc||[])sphere(p,.045,[367,265,91],5)
 for(const [x,y,z,blue] of scene.flakes||[])sphere([x,y,z],.036,blue?[95,233,255]:snow,4)
 const mesh=buf.subarray(0,len)
 if(activeStage)Object.defineProperty(mesh,'court',{value:courts.find(c=>c.mode===scene.match)})
 Object.defineProperty(mesh,'shadows',{value:shadowMesh()})
 return mesh
}

// Sample the same snow mesh used by the path so boot marks follow snowbanks.
function isIce(x,z){if(activeStage)return false;return racingIce(x,z)||(x/4.8)**2+((z+15)/3.76)**2<.99}
export function bootHeight(p){
 return p.zone||p.floor||p.seat||p.playground?0:ground(p.x,p.z)
}
function ground(x,z){
 if(activeStage||z>19.8&&abs(x)>4.05&&abs(x)<6.7||z>28)return 0
 if(z>0||abs(x)>4)for(const d of doors){
  const dx=x-d.x,dz=z-d.z
  if(abs(dx)>2||abs(dz)>2)continue
  const s=sin(d.a),c=cos(d.a),front=dx*s+dz*c
  if(abs(dx*c-dz*s)<.66&&front<-.7&&front>-2.1)return front< -1.24?.31:.18
 }
 const podium=podiumFloor(x,z)
 if(podium!=null)return podium
 if(isIce(x,z))return .077
 if(z<=-31&&z>=-36.95&&abs(x)<=13||z<=-18.95&&z>=-32&&abs(abs(x)-6)<=1.37)return 0
 const X=x*2+72,Z=z*2+72,i=floor(X),j=floor(Z),a=X-i,b=Z-j
 const y=(i,j)=>terrain[j]?.[i]?.[0][1]??-.046
 const snowLevel=a>b?y(i,j)*(1-a)+y(i+1,j)*(a-b)+y(i+1,j+1)*b:y(i,j)*(1-b)+y(i,j+1)*(b-a)+y(i+1,j+1)*a
 if(min(abs(x),abs(z))<2.14&&max(abs(x),abs(z))<21.09&&max(abs(x),abs(z))>4.29)return max(-.001,snowLevel)
 return snowLevel
}
function lamplight(x,z,zone){
 let best=0,sx=-.095,sz=.052
 const sources=zone?[[0,-2.71,4,1.56]]:activeStage?.pools||pools
 for(const [u,v,r,p] of sources){
  const dx=x-u,dz=z-v,dist2=dx*dx+dz*dz
  if(dist2>r*r*2.69||dist2<.0001)continue
  const d=sqrt(dist2),s=p*max(0,1-d/(r*1.64))**2
  if(s>best)best=s
  // Weight by field strength so a walk between two lamps never flips
  // the shadow from one side to the other in a single frame.
  const influence=s*s/max(d,.44)
  sx+=dx*influence;sz+=dz*influence
 }
 const l=hypot(sx,sz)||1
 return [sx/l,sz/l,min(1,best)]
}
function receiverColor(x,z,zone,on,style=0){
 if(activeStage)return [127,164,206]
 if(zone)return mul(abs(x)<2.05&&abs(z)<2.05?[[189,18,29],[27,133,116],[96,86,175],[211,127,43]][style]:[157,85,47],on?.92:.44)
 if(isIce(x,z))return [120,166,205]
 let lit=0
 for(let [u,v,r,p] of pools)lit+=p*max(0,1-((x-u)**2+(z-v)**2)/(r*r))**3
 const paving=min(abs(x),abs(z))<2.14&&max(abs(x),abs(z))<21.09&&max(abs(x),abs(z))>4.29
 return paving?add([46,58,82],mul([124,66,8],min(1,lit))):add([94,119,162],mul([144,70,-13],min(1.12,lit)))
}
function lightCloth(start,light,zone,on){
 const power=light[2]
 const heat=power*(zone?.25:.16),ambient=zone?(on?.99:.51):.997
 const r=ambient+heat,g=ambient+heat*.45,b=ambient-heat*.13
 for(let i=start;i<len;i+=9){
  const sky=min(.135,.072*buf[i+1])
  buf[i+3]*=r+sky*.52;buf[i+4]*=g+sky*.69;buf[i+5]*=b+sky
 }
}
// Intersect rays to a virtual mirrored player with the surface of the pond.
// Reflected triangles stop at the rim and inherit the blue scattering of the ice.
function reflect(p,eye,start,end){
 if(!eye||eye[1]<=.12||!isIce(p.x,p.z))return
 if(buf.length<len+(end-start)){const fresh=new Float32Array(buf.length*2);fresh.set(buf);buf=fresh}
 const [cx,cy,cz]=eye
 for(let i=start;i<end;i+=27){
  let valid=true
  for(let j=0;j<27;j+=9){
   const k=i+j,h=max(.001,buf[k+1]-.077),s=(cy-.077)/(cy-.077+h)
   let x=cx+s*(buf[k]-cx),z=cz+s*(buf[k+2]-cz)
   if(!isIce(x,z)){valid=false;break}
   const k2=len+j,alpha=.37/(1+h*.46)
   buf[k2]=x;buf[k2+1]=.079+min(.0018,h*.0008);buf[k2+2]=z
   for(let m=3;m<6;m++)buf[k2+m]=[116,165,203][m-3]*(1-alpha)+buf[k+m]*alpha
   buf[k2+6]=buf[k2+7]=0;buf[k2+8]=0
  }
  if(valid)len+=27
 }
}
function ellStep(s,now){
 const t=min(1,max(0,(now-s.at)/28000))
 if(t>=1||isIce(s.x,s.z))return
 const k=receiverColor(s.x,s.z),f=local(s.x,0,s.z,s.a)
 function sole(z,d,w){
  const pt=(u,v)=>{
   const [x,,z2]=f(u,0,v+z)
   return [x,ground(x,z2)+.004+.005*(1-t),z2]
  }
  const middle=pt(0,0),shade=mul(k,.48+.52*t),rim=mul(k,1.26-.26*t)
  let last=pt(0,d)
  for(let i=1;i<=9;i++){
   let a=T*i/9,q=pt(w*sin(a),d*cos(a))
   tri(middle,last,q,shade,shade,rim)
   last=q
  }
 }
 sole(-.081,.053,.062);sole(.043,.091,.071)
}
