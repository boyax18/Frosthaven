import {features} from './identity.js'
const {sin,cos,sqrt,abs,exp,PI,max,min}=Math
const mix=(a,b,t)=>a+(b-a)*t,clamp=t=>max(0,min(1,t))
const mul=(c,k)=>[c[0]*k,c[1]*k,c[2]*k]
const tint=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
const fall=(x,y=0)=>exp(-x*x-y*y)
const skinTones=[[252,189,152],[224,151,108],[194,121,81],[154,90,62],[118,66,47],[80,45,35]]
const pigment=skinTones.map(([r,g,b])=>[r*.935,g*1.255,b*1.565])
const eyes=[[167,275,351],[326,193,123],[174,277,170],[131,118,102],[349,273,132],[218,262,293]]
// Head sections in millimetres. Each row describes height relative to the
// pupil plane, half width, anterior depth and occipital depth.
const profile=[
 [-110,2,59,56],[-107,15,77,35],[-99,29,86,7],[-87,44,88,-23],
 [-71,56,88,-49],[-53,63,88,-72],[-32,70,90,-91],[-15,74,90,-101],
 [0,76,88,-107],[19,77,92,-108],[42,77,93,-107],[61,76,90,-100],
 [79,72,81,-91],[95,65,66,-79],[111,53,48,-65],[126,30,25,-40],[132,1,0,-3]
]
function sample(y){
 let i=0
 while(i<profile.length-2&&profile[i+1][0]<y)i++
 const a=profile[i],b=profile[i+1],p=profile[max(0,i-1)],q=profile[min(i+2,profile.length-1)]
 const d=b[0]-a[0],t=clamp((y-a[0])/d)
 return [1,2,3].map(k=>mix(a[k],b[k],t*t*(3-2*t))+d*t*(1-t)*((1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(q[k]-a[k])/(q[0]-a[0])))
}
const layers=[true,false].map(fine=>{
 const ys=[]
 for(let y=-110;y<132;y+=(fine?1:2)*(y< -88||y>30?6:y< -15?2.5:2))ys.push(y)
 return [...ys,132].map(y=>[y,...sample(y)])
})
const uv=(g,x,y)=>[(x-(g?1249:43))/512,(y-(g?49:39))/512]
const coords=(g,x,y)=>uv(g,(g?1505:299)+x*(g?1.89:2.02),(g?345:328)-y*(g?1.78:1.94))
function surface(vertex,m,cols,rows,point){
 let last
 const emit=([p,c,u=0,v=0])=>vertex(p,c,m,u,v)
 for(let j=0;j<=rows;j++){
  const row=[]
  for(let i=0;i<=cols;i++){
   row.push(point(i/cols,j/rows))
   if(i&&j){
    emit(last[i-1]);emit(last[i]);emit(row[i])
    emit(row[i]);emit(row[i-1]);emit(last[i-1])
   }
  }
  last=row
 }
}
// The eyes, nose, lips, jaw and cheekbones are part of one closed cranium.
// Each face has its own landmark field. The skin's albedo follows the joints.
export function sculpt(ctx,h){
 const {pose,girl:g,skin,p,shape,detail,portrait,faceIndex,iris,shell,form}=ctx
 const [spacing,aperture,tilt,arch,jaw,cheek,length,nose,width,expression,brow]=features[faceIndex]
 const tone=skinTones[skin],size=shape.waist-1
 const {clock,gesture,gain,wave}=pose
 const blink=ctx.icon||portrait?0:clamp(1-abs((clock+.073)%4.57-.11)*10)
 const laugh=gesture===4?gain:0,smile=([1,2,3].includes(gesture)?.7*gain:laugh)
 const open=clamp((p.speaking?.55+.37*sin(clock*16):0)+laugh*(.78+.22*wave))
 const H=(x,y,z)=>h(x*.001,y*.001,z*.001)
 const dim=portrait?108:detail?60:36
 const recolor=iris===g?[237,240,241]:eyes[iris].map((k,i)=>k*(g?[.82,1.22,1.64]:[1.16,.82,.70])[i])
 shell(dim,layers[portrait?0:1],28+g,pigment[skin],([y,w,front,back],s,c)=>{
  const x=s*w,u=abs(x),a=clamp(-y/85),v=clamp(c*3)
  const temple=fall((y+22)/39)
  const jawWidth=1+(jaw-1)*a**1.5+(cheek-1)*temple+size*.29*fall((y+61)/43)-g*.067*a
  const orbital=fall((u-35)/21,y/13),eye=fall((u-35)/26,y/22)
  const lid=clamp((16-abs(y))/5)*clamp((24-abs(u-35))/6)
  const bridge=9*fall(x/10,(y+17)/34)
  const bulb=(14.9-2.9*g)*fall(x/13,(y+38)/14)
  const nostril=5*fall((u-12.5)/6,(y+42)/7)
  const lips=fall(x/26,(y+65)/11)
  const chin=3*fall(x/24,(y+90)/11)-2*fall(x/20,(y+77)/6)
  const corner=fall((u-23)/14,(y+65)/9)
  const base=(front+back)*.5+(front-back)*.5*(c>0?c**.68:c)
  const cheeks=(4+4*size)*fall((u-44)/20,(y+22)/19)
  const browRidge=3*fall((u-35)/22,(y-18)/10)
  const z=base+v*(nose*(bridge+bulb+nostril)+cheeks-5*eye+7*orbital+browRidge+3*lips+chin)
  const ridge=fall((u-35)/26,(y-21)/9)
  const fx=x*jawWidth+v*(Math.sign(x)*clamp(u/20)*(spacing-35)*eye+x*(width-1)*lips+x*(nose-1)*fall(x/17,(y+38)/14))
  const fy=y*(1+(length-1)*a)+v*(eye*((tilt-.8)*(u-35)/17+(aperture-1)*y)
    +ridge*((arch-1)*9+(brow-1)*(y-21))+(expression+.65+smile*6)*corner
    -lid*(y+3)*(.95*blink+.28*laugh*(1-blink))-open*6*clamp((-y-64)/6)*fall(x/20,(y+70)/23))
  const sideU=clamp((.55-c)/.57)
  const su=mix(x,(s<0?-1:1)*114,sideU**2)
  const [U,V]=coords(g,su,max(-110,min(89,y)))
  // Follow the almond-shaped eye contour when tinting its whites.
  const ex=(u-36)/(g?20:18.3),ey=(y+ex*ex*(g?4.5:3)-ex*(g?5:.5))/(g?11:9.8)
  const orbit=clamp((1.05-ex*ex-ey*ey)*2.8)*v
  const pupil=clamp((10.1-Math.hypot(u-35,y))/2.6)*orbit
  const color=orbit?tint(pigment[skin],tint([238,238,239],recolor,pupil),orbit):pigment[skin]
  const fringeHeight=g?74-50*clamp((-x-26)/46):76-18*clamp((-x-23)/48)
  const ao=1-.24*clamp((y-(ctx.hat<2?27:fringeHeight-21))/22)-.1*(1-v)-.055*fall((u-60)/16,(y-22)/37)
  return [H(fx,fy,z),U,V,ao,color]
 })
 for(const side of [-1,1]){
  const ear=(x,y,z)=>H(77*side+x*1000+y*228*side,y*1000-21,z*1000+6-x*side*218)
  const rows=[]
  for(let j=0;j<=16;j++){
   const t=j*PI/16
   rows.push([-.027*cos(t),.0001+.017*sin(t),.0001+.012*sin(t)])
  }
  form(ear,rows,pigment[skin],28+g,detail?24:12,(u,v,s,c)=>{
   const x=side<0?32:83
   return [(x+15*s*(1-.56*abs(2*v-1)))/512,(18+61*v)/512]
  })
  if(g&&detail)ctx.sphere(ear(.006*side,-.019,.009),.003,[249,204,133],8,true)
 }
 return tone
}

// Volumetric side part. Cross-sections travel from one temple across
// the forehead and wrap over the crown towards the nape.
const fringe=[
 [96,205,208],[107,197,213],[129,173,216],[153,130,212],[185,101,201],
 [218,79,183],[260,65,182],[302,57,177],[331,56,176],[357,65,173],
 [378,82,167],[391,101,161],[398,121,148],[400,134,138]
]
function curve(rows,u){
 const q=u*(rows.length-1),i=min(rows.length-2,q|0),t=q-i
 const a=rows[i],b=rows[i+1],p=rows[max(0,i-1)],r=rows[min(rows.length-1,i+2)]
 return a.map((v,j)=>mix(v,b[j],t*t*(3-2*t))+.5*t*(1-t)*((1-t)*(b[j]-p[j])-t*(r[j]-v)))
}
export function sweptHair(ctx,h){
 const {hair,detail,portrait,hat,vertex,style}=ctx
 if(hat<2)return
 const long=style===1,g=long?1:0
 const H=(x,y,z)=>h(x*.001,y*.001,z*.001)
 const dye=long?[hair[0]*2.03,hair[1]*3.18,hair[2]*4.36]:[hair[0]*1.05,hair[1]*1.30,hair[2]*1.92]
 const material=30,n=portrait?54:detail?28:14
 const sideLocks=long?[
  [[1529,113,150],[1507,103,202],[1470,89,197],[1425,96,218],[1388,122,266],[1352,173,304],[1329,222,322],[1282,277,356],[1263,301,351],[1259,325,342]],
  [[1481,115,166],[1504,107,201],[1544,91,196],[1582,102,208],[1617,126,245],[1650,167,316],[1665,212,333],[1682,264,338],[1703,304,337],[1712,331,333]]
 ]:[
  [[369,135,162],[396,125,177],[414,130,202],[431,142,263],[447,161,313],[459,179,288],[469,197,259],[476,215,226]],
  [[181,171,187],[165,195,213],[151,204,252],[144,213,308],[134,219,301],[118,223,279],[111,237,259],[108,248,249]],
  fringe
 ]
 // Closed elliptical sections curl under at the fringe and merge into the
 // cranium at the back. The grain follows the surface on the return arc.
 for(const [i,points] of sideLocks.entries()){
  const quiff=i===2
  surface(vertex,material,n,portrait?54:detail?30:16,(u,t)=>{
   const [X,top,bottom]=curve(points,u)
   const arc=(t*2-.5)*PI,v=.5+.5*sin(arc),c=cos(arc)
   const X0=long?1505:299,Y0=long?345:328
   const Y=mix(bottom,top,v)
   const x=(X-X0)*(long?.448:.484),y=(Y0-Y)*(long?.535:.502)
   const d=sqrt(max(0,1-(max(0,y-23)/119)**2-(x/90)**2))*112-8
   const tassel=quiff?clamp((-x-46)/46):long?clamp((abs(x)-62)/32):0
   const drop=clamp((bottom-top)/52)
   const front=max(d+3,quiff?61*tassel:long?44*tassel:4)
   const z=mix(front-8,front+(quiff?16:11)*drop,c)-v**7*12-3*fall((v-.35)/.061)*drop
   const depth=c<0?z-43*drop*(-c):z
   const lift=quiff?4*sin(u*PI):0
   const fade=clamp((abs(x)-65)/27)
   const sx=x*(1-.055*fade*(1-c)*drop)
   const edge=long?mix(5,11,clamp((-x-27)/37)):quiff?9:4
   const sy=y+lift-edge*(1-v)**2
   const roots=clamp((.42-v)*3.9)*clamp((v+.08)*12)
   const sz=depth+(long||quiff?12:5)*fade+(long?12:10)*roots
   const k=(.93+.075*c)*(.96+.068*sin(PI*u))*(1-.24*fade)*(.85+.15*clamp(v*6))
   const U=g?.5+(X-1253)/940:(X-81)/820,V=.5+(Y-(g?81:49))/(g?580:552)
   return [H(sx,sy,sz),mul(dye,k),U,V]
  })
 }
}

// Preserve the face atlas at a distance without building individual eyelids.
export function distantFace({girl,skin,shell},h){
 shell(10,profile.filter((_,i)=>i%2===0),28+girl,pigment[skin],([y,w,front,back],s,c)=>{
  const x=s*w,z=(front+back+(front-back)*c)*.5
  const [u,v]=coords(girl,c>0?x:Math.sign(s)*114,min(y,89))
  return [h(x*.001,y*.001,z*.001),u,v]
 })
}
