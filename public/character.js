import {sculpt,sweptHair,distantFace} from './face.js'
import {shapeOf} from './identity.js'
// Original full-body characters. All distances are in metres in the player's
// right/up/forward frame. Ring sections share vertices across moving joints.
import {armPose,legPose,bodyPose} from './motion.js'
const {sin,cos,abs,min,max,hypot,sqrt,exp,PI}=Math,T=PI*2
const sides=[-1,1],cream=[229,217,195],coal=[32,32,36],brass=[209,157,82],burgundy=[158,17,26]
const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,l=0,h=1)=>max(l,min(h,v))
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t]
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=v=>mul(v,1/max(.0000001,sqrt(dot(v,v))))
const bell=(x,y)=>exp(-x*x-y*y)
const knit=(u,v)=>[u,v]
const rings=new Map()
function circle(n){
 if(!rings.has(n))rings.set(n,Array.from({length:n+1},(_,i)=>[sin(T*i/n),cos(T*i/n),i/n]))
 return rings.get(n)
}
// Linear-light approximation for a warm side key, soft blue ambient and
// grazing highlights. Surface normals come from the posed geometry.
function modeler({vertex},p,scene,light){
 const eye=scene.eye||[0,1.45,16.9]
 const view=unit(sub(eye,[p.x,p.y+(scene.portrait?(p.outfit[0]?1.53:1.65):1.38),p.z]))
 const right=unit([view[2],0,-view[0]])
 const key=unit(add(sub(view,mul(right,.77)),[0,.85,0]))
 const rim=unit(add(sub(right,mul(view,.57)),[0,.52,0]))
 const half=unit(add(key,view))
 const lamp=unit([-light[0],.82,-light[1]])
 const illuminate=(normal,color,amount,m)=>{
  if(p.distant){
   const k=(.63+.39*max(0,dot(normal,key))+.09*normal[1])*amount
   return mul(color,k)
  }
  const skin=m===14||m===15||m===28||m===29,hair=m===20||m===31
  const front=max(0,dot(normal,key)),edge=max(0,dot(normal,rim)),sky=max(-.5,normal[1])
  const grazing=1-min(1,abs(dot(normal,view)))
  const glow=edge**3*(.24+.68*grazing)+.06*grazing*grazing
  const spec=max(0,dot(normal,half))**(hair?9:24)*(hair?32:skin?9:m===22?28:m===16||m===17?15:4)
  const amber=max(0,dot(normal,lamp))*light[2]*.16
  if(m===28||m===29){
   const lighting=(.855+.155*front+.026*sky)*amount
   return [color[0]*lighting+glow*31,color[1]*lighting+glow*38,color[2]*lighting+glow*46]
  }
  const soft=skin?.665:.506
  const diffuse=soft+(skin?.296:.472)*front+.12*sky
  return [
   (color[0]*(diffuse+.058*front+amber-.037)+glow*104+spec)*amount,
   (color[1]*(diffuse+.061*amber)+glow*138+spec)*amount,
   (color[2]*(diffuse+.096-.12*front)+glow*189+spec*1.07)*amount
  ]
 }
 // Each sample is [world position, u, v, ambient occlusion, optional tint].
 function shell(n,rows,material,tint,sample){
  // Retain the original material seams and end caps at the lower sample rate.
  const compact=p.economy&&!p.distant
  if(compact&&n>=8)n=typeof material==='function'?max(8,4*Math.round(n*.16)):max(6,2*Math.round(n*.3))
  const grid=[],arc=circle(n)
  for(let j=0;j<rows.length;j++){
   if(compact&&rows.length>9&&j%2&&j<rows.length-1)continue
   const row=[]
   for(let i=0;i<=n;i++){
    const [s,c,u]=arc[i]
    row.push(sample(rows[j],s,c,u,j))
   }
   grid.push(row)
  }
  function emit(point,m){
   vertex(point[0],point[5],m,point[1],point[2])
  }
  for(let j=0;j<grid.length;j++){
   const row=grid[j],prev=grid[max(j-1,0)],next=grid[min(grid.length-1,j+1)]
   for(let i=0;i<=n;i++){
    const v=row[i]
    const across=sub(row[(i+1)%n][0],row[(i+n-1)%n][0])
    const along=sub(next[i][0],prev[i][0])
    const normal=unit(cross(across,along))
    const m=typeof material==='number'?material:material(arc[i][1])
    v[5]=illuminate(normal,v[4]||tint,v[3]??1,m)
    if(!i||!j)continue
    const face=typeof material==='number'?m:material(arc[i][1]+arc[i-1][1])
    const A=prev[i-1],B=prev[i],D=row[i-1]
    emit(A,face);emit(B,face);emit(v,face);emit(v,face);emit(D,face);emit(A,face)
   }
  }
 }
 // Horizontal cross-sections, in bottom-to-top order.
 function form(f,rows,color,m=13,n=16,uv=knit){
  shell(n,rows,m,color,([y,w,d,z=0,x=0,k=1],s,c,u,j)=>{
   const [a,b]=uv(u,1-j/(rows.length-1),s,c,y)
   return [f(x+w*s,y,z+d*c),a,b,k]
  })
 }
 // Parallel-transport an elliptical sleeve along the skeleton, from its
 // lower end to its upper end. This avoids gaps as knees and elbows bend.
 function tube(nodes,col,m=13,n=10,map=knit,ref=[1,0,0]){
  const rows=[]
  for(let j=0;j<nodes.length;j++){
   const [pt,rx,rz=rx,shade=1,v=1-j/(nodes.length-1)]=nodes[j]
   const axis=unit(sub(nodes[min(nodes.length-1,j+1)][0],nodes[max(0,j-1)][0]))
   let z=cross(ref,axis)
   if(dot(z,z)<.0001)z=cross([0,0,1],axis)
   z=unit(z);ref=unit(cross(axis,z))
   rows.push([pt,mul(ref,rx),mul(z,rz),shade,v])
  }
  shell(n,rows,m,col,([pt,x,z,shade,v],s,c,u)=>{
   const uv=map(u,v,s,c)
   return [add(pt,add(mul(x,s),mul(z,c))),uv[0],uv[1],shade]
  })
 }
 return {shell,form,tube}
}

// Skull contour at each height relative to the eyes. The last two columns
// describe the forward facial plane and the back of the skull.
const skull=[
 [-.127,.009,.073,.059],[-.123,.026,.085,.036],[-.114,.042,.092,.013],
 [-.101,.054,.093,-.011],[-.087,.062,.089,-.038],[-.079,.066,.091,-.048],
 [-.074,.068,.091,-.057],[-.069,.069,.091,-.064],[-.062,.071,.09,-.071],
 [-.053,.073,.089,-.078],[-.048,.074,.089,-.082],[-.044,.075,.089,-.085],
 [-.04,.076,.089,-.089],[-.034,.077,.089,-.093],[-.028,.078,.089,-.096],
 [-.019,.0785,.089,-.1],[-.011,.079,.088,-.104],[-.006,.079,.087,-.106],
 [-.002,.079,.087,-.107],[.002,.079,.087,-.108],[.006,.079,.088,-.109],
 [.011,.079,.09,-.109],[.017,.079,.092,-.109],[.025,.079,.093,-.108],
 [.041,.079,.094,-.106],[.058,.078,.091,-.1],[.074,.075,.085,-.092],
 [.092,.068,.069,-.078],[.111,.052,.047,-.053],[.124,.029,.021,-.032],[.13,.003,.001,-.003]
]
function portrait(ctx,h){
 const {p,pose,detail,girl,skin,shell,form,tube,beam}=ctx
 const male=!girl
 const skinGain=[[317,307,314],[259,249,242],[227,199,179],[189,151,132],[143,111,97],[102,80,75]][skin]
 const skinColor=mul([skinGain[0]*.83,skinGain[1]*.62,skinGain[2]*.505],.96)
 const n=detail?72:32
 const {clock,gesture,gain,wave}=pose
 const blink=clamp(1-abs((clock+.073)%4.07-.098)*10.6)
 const laugh=gesture===4?gain:0,smile=([1,2,3].includes(gesture)?.58*gain:laugh)
 const open=clamp((p.speaking?.58+.42*sin(clock*16):0)+laugh*(.78+.22*wave))
 const brow=(gesture===1?gain:0)*.002
 // Different jaw and nose bridges for each character, with a separate
 // lateral plane for the temples and sides of the jaw.
 shell(n,detail?skull:skull.filter((r,i)=>i%2===0),14+girl,skinGain,([y,w,front,back],s,c)=>{
  const width=w*(1-girl*(.026+.093*clamp(-y*11)))
  let x=s*width,u=abs(x),v=y
  const middle=(front+back)*.5
  let z=middle+(front-middle)*Math.sign(c)*abs(c)**(c>0?.73:1)
  const lip=bell(u/.031,(y+.075)/.014),corner=bell((u-.028)/.012,(y+.072)/.015)
  const eye=bell((u-.034)/.019,(y-.001)/.01)
  const eyelid=clamp(blink+laugh*.49)*bell((u-.034)/.021,y/.011)
  if(c>0){
   const nose=bell(x/.0102,(y+.017)/.036)*.014+bell(x/.0132,(y+.037)/.0125)*.0176
   const wing=bell((u-.0138)/.0066,(y+.043)/.0075)*.01
   z+=nose*(male?1:.89)+wing
   z-=.005*bell(x/.006,(y+.06)/.009)
   z+=.0047*bell((u-.044)/.021,(y+.026)/.018)-.006*eye
   z+=.0038*bell((u-.033)/.029,(y-.019)/.011)
   z+=lip*(.003+.002*cos((y+.069)*415))
   z-=.005*bell((u-.036)/.015,(y+.076)/.022)
   v+=smile*corner*.0035+brow*eye
   v-=open*.009*clamp((-y-.074)*170)
  }
  const xMap=(girl?466:470)+Math.sign(x)*min((girl?237:234),u*(girl?3090:3215))
  // Keep the silhouette in skin, with no projection of the photo background.
  const edge=clamp((.37-c)/.38)
  const tx=mix(xMap,(girl?466:470)+Math.sign(x)*203,edge)
  const photoY=(girl?415:395)-y*(girl?3178:3275)
  const ty=mix(photoY,clamp(photoY,260,577),edge)
  const lid=eyelid*(y>-.002?-32:22)
  const ao=(.77+.23*clamp((c+.1)*2.5))*(1-.24*clamp((y-(ctx.hat<2?.011:.039))*25))
  return [h(x,v,z),tx/887,clamp((ty+lid)/887,.038,.92),ao]
 })
 if(open>.02){
  form(h,[[-.074-open*.008,.008,.001,.093],[-.074-open*.004,.022,.002,.095],[-.074,.016,.001,.094]],[48,21,22],0,12)
 }
 if(detail)for(const s of sides){
  // Independent ears, shaped helix rim and lobe behind the jaw.
  const ear=(x,y,z)=>h(s*.079+x,-.025+y,z-.006)
  form(ear,[[-.031,.003,.005],[-.026,.009,.01],[-.011,.012,.014],[.009,.014,.015],[.023,.012,.012],[.031,.005,.004]],mul(skinColor,.87),0,12)
  const edge=i=>ear(s*(.005+.008*cos(i)),.027*sin(i),.006+.004*cos(i))
  for(let j=0;j<8;j++)beam(edge((j-3)*.58),edge((j-2)*.58),.0027,skinColor,5)
  if(girl)beam(ear(s*.011,-.019,.002),ear(s*.011,-.025,.004),.0033,brass,6)
 }
 return skinColor
}

// The scalp has a recessed temple and a lower edge that follows the nape.
// Locks are swept volumes with an anisotropic fibre pattern, including in profile.
function hairAndHat(ctx,h){
 const {pose,detail,style,hair,hat,shell,tube,form,beam,sphere,trim,jacket}=ctx
 const long=style===1,bob=style===2,curly=style===3
 const dye=mul(hair,1.12),beanie=hat<2,swept=style===6||long&&ctx.faceIndex!==8
 const noise=(i)=>sin(i*59.91)*.5+.5
 const lean=.022*pose.swing+.008*sin(pose.clock*2.1)
 const scalp=(a,q)=>{
  const s=sin(a),c=cos(a)
  const base=long||bob?-.108+.19*clamp((c+.34)*.957)+.004*cos(a*7):
   -.074+.085*clamp((c+.66)*1.37)+.066*clamp((c-.17)*2.09)+.004*sin(a*13)
  const edge=swept&&!long?-.065+.071*clamp((c+.89)*1.52)+.081*clamp((c-.21)*1.97):base
  const y=mix(edge,.139,q)
  const r=sqrt(max(.0001,1-(max(0,y-.023)/.117)**2))*(swept&&!long?1-.174*clamp(-y/.072):1)
  const z=(c<0?.119:.111)*r*c-.009
  return [s*.087*r,y,z]
 }
 shell(detail?48:24,[0,.08,.2,.34,.48,.61,.74,.84,.91,.955,.981,1],swept?31:20,dye,(t,s,c,u)=>{
  const [x,y,z]=scalp(u*T,t)
  return [h(x*(swept?.949:1),y,z*(swept?.957:1)),u*(swept?1.65:3),1-t,swept?.85+.12*t:1-.4*t]
 })
 function lock(points,w,k,tw=.9){
  const path=[]
  for(let i=0;i<points.length;i++){
   const a=points[max(0,i-1)],b=points[i],c=points[min(points.length-1,i+1)]
   if(i===0||i===points.length-1)path.push(b)
   else path.push(lerp(a,b,.76),lerp(b,c,.24))
  }
  const nodes=path.map(([x,y,z],j)=>[h(x,y,z),w*(j===0?.08:j===1?.51:j===2?.77:1),w*tw*(j===0?.15:1)])
  tube(nodes,mul(dye,k),swept?31:20,detail?9:5,(u,v)=>[u*.51,v])
 }
 if(swept)sweptHair(ctx,h)
 const count=detail?37:17
 for(let i=0;i<count;i++){
  const a=(i+.5)*T/count,s=sin(a),c=cos(a),t=noise(i+2)
  const [x,y,z]=scalp(a,0)
  if(swept&&(!long||c>.17))continue
  if(c>.17){
   if(!beanie){
    const sign=long||bob?Math.sign(s+.1):1
    const fringe=(curly?.015:.006)*t
    const crown=(long||bob?.028:.012)*s*s
    lock([[x,y-fringe,z-.008],[x+.003*sign,y+.009,z],[x+.011*sign,y+.029,z-.009],
      [x*.88+.012*sign,.117-crown,z*.57],[x*.67+.009*sign,.139-crown,z*.054],[x*.52,.117,-.05]],.009+t*.005,.72+t*.24,.73)
   }
   continue
  }
  const length=(long?.345:bob?.176:.105)+.023*t
  const X=x*1.12,Z=z-(long?.034:.006)
  if(long||bob){
   const pts=[]
   for(let j=0;j<=9;j++){
    const v=j/9,m=1-v
    pts.push([X*(.93+.23*sin(m*PI))+m*lean+.013*m*sin(11*v+3*a),mix(-length-.057*t,.069,v),
     z+.008-.053*m-.066*m*m+.023*sin(m*7+2*a)*m-.014*sin(v*PI)])
   }
   pts.push([x*.69,.092,z*.64],[x*.33,.112,z*.18],[x*.18,.097,-.01])
   lock(pts,.016+.011*t,.76+.36*t,.81)
  }else{
   lock([[x*.92,y-.007*t,z*.9],[x,y+.018,z],[x,.046,z],[x*.79,.085,z*.71]],.008+t*.004,.83+.21*t)
  }
  if(curly){
   const q=h(x*1.03,.041+.026*sin(i*5),z)
   sphere(q,.023+t*.007,mul(hair,1.09),7)
  }
 }
 if(long||bob)for(let s of sides)for(let i=0;i<(detail?7:2);i++){
  const t=noise(i),x=s*(.084+t*.017),y=long?-.399+.117*t:-.168+.044*t
  const pts=[]
  for(let j=0;j<=8;j++){
   const v=j/8,m=1-v
   pts.push([x*(1+.20*sin(m*PI))+.018*sin(m*15+3*t)*(.32+.68*m)+lean*m,y*m,
    mix(.032+t*.02,long?.155:.066,m)+.021*sin(m*8+2*t)*m])
  }
  pts.push([x*.84,.071,.045],[x*.52,.092,.02],[x*.24,.102,.009])
  lock(pts,.01+.007*t,.74+.39*t,.74)
 }
 if(style===4||style===5)for(const s of style===4?sides:[0]){
  const point=t=>s?h(s*(.073+.046*sin(PI*t))+.64*lean*t,-.046-.341*t,-.031+.217*t):
   h(lean*2*t,.074-.381*t,-.099-.118*sin(t*2.38)-.046*t*pose.step)
  if(!s){
   tube([1,.91,.76,.54,.34,.2,.11,0].map(t=>[point(t),.009+.029*sin((t+.1)*2.8)]),dye,20,12)
  }else{
   for(let i=0;i<11;i++){
    const r=.025-i*.0012
    tube([[point((i+1.15)/11),r*.53],[point((i+.53)/11),r],[point(i/11),r*.73]],mul(dye,.91+i%2*.21),20,8)
   }
  }
  const t=s?.9:.105
  tube([[point(t+.025),s?.016:.028],[point(t-.02),s?.016:.028]],trim,21,10)
 }
 const capColor=hat?burgundy:jacket
 if(hat===0){
  form(h,[[.045,.093,.119,-.011],[.065,.099,.12,-.012],[.093,.097,.119,-.017],[.124,.086,.101,-.023],[.151,.063,.072,-.031],[.167,.024,.034,-.038],[.169,.002,.004,-.04]],mul(capColor,1.22),21,24,(u,v)=>[u*3,v*1.1])
  form(h,[[.043,.096,.119,-.011],[.047,.102,.124,-.011],[.082,.103,.126,-.012],[.089,.097,.122,-.012]],mul(capColor,1.11),21,28,(u,v)=>[u*3,v*.36])
  sphere(h(.002,.182,-.046),.032,cream,12)
  if(detail)for(let j=0;j<124;j++){
   const q=j*2.4,f=j/62-1,r=sqrt(1-f*f)*.031
   beam(h(r*cos(q),.182+.032*f,-.046+r*sin(q)),h(r*1.12*cos(q),.182+.035*f,-.046+r*1.12*sin(q)),.0017,cream,3)
  }
 }else if(hat===1){
  form(h,[[.045,.095,.118,-.01],[.084,.098,.12,-.016],[.132,.079,.104,-.025,.013],[.167,.043,.056,-.041,.058],[.155,.018,.024,-.047,.104]],mul(burgundy,1.24),23,22)
  tube([[h(.123,.10,-.056),.012],[h(.11,.146,-.048),.026],[h(.06,.167,-.041),.035]],burgundy,23,10)
  form(h,[[.035,.092,.118,-.011],[.04,.103,.126,-.011],[.081,.104,.127,-.012],[.089,.097,.122,-.012]],mul(cream,1.3),23,28)
  sphere(h(.124,.095,-.057),.029,cream,10)
 }else if(hat!==3)for(const s of sides){
  for(let j=0;j<10;j++){
   const q=i=>h(s*(long?.118:.097)*cos(i*PI/20),.015+.14*sin(i*PI/20),-.009)
   beam(q(j),q(j+1),.006,hat===2?trim:burgundy)
  }
  if(hat===2){
   form((x,y,z)=>h(s*(long?.119:.097)+x,y-.02,z),[[-.048,.004,.021],[-.035,.026,.041],[.001,.031,.049],[.035,.023,.042],[.05,.004,.02]],mul(trim,1.29),23,14)
  }else{
   const point=(x,y)=>h(x*s,y,0)
   const horn=[point(.061,.105),point(.076,.16),point(.113,.196),point(.128,.242)]
   tube(horn.map((p,i)=>[p,.013-i*.0031]),[186,111,57],22,8)
   for(let j=1;j<3;j++)tube([[horn[j],.008],[add(horn[j],[-s*.018,.035,0]),.002]],[187,115,55],22,7)
   sphere(point(.073,.126),.016,burgundy,8)
   sphere(point(.087,.128),.011,brass,7)
  }
 }
}

// The photographed front and back panels meet along the side seams. Raised
// baffles, piping, lapels, cuffs, knitted hems and hood retain their volume.
function outerwear(ctx,body,angle){
 const {girl,cut,jacket,trim,detail,shell,form,tube,beam,box,accessory,pose}=ctx
 const down=cut===0,coat=cut===1
 const alpine=cut===3
 const width=girl?.908:1,hem=(alpine?(girl?-.162:-.012):coat?-.192:down?-.114:-.076)+pose.fold*(coat?.216:.132)
 const wool=girl?[41,66,77]:[151,28,42]
 const originalDye=alpine&&ctx.p.outfit[4]===girl
 const swatch=originalDye?[272,274,272]:mul(jacket,down?1.55:coat?1.57:1.23)
 function waist(t){
  return 1-(girl?.141:.079)*bell((t-.36)/.227,0)+.07*bell((t-.84)/.16,0)
 }
 const suit=(x,y,z)=>body(x*width,y,z)
 const seam=down?[0,.111,.258,.402,.555,.694,.838,1]:[0,.066,.19,.27,.415,.59,.69,.75,.82,.89,1]
 const sections=[]
 for(let i=0;i<seam.length-1;i++){
  const a=seam[i],b=seam[i+1]
  if(down){
   sections.push([a,-.006,.85],[mix(a,b,.14),.004,.99],[mix(a,b,.51),.011,1],[mix(a,b,.87),.005,1])
  }else sections.push([a,.001,1])
 }
 sections.push([1,0,1])
 const top=.49
 shell(detail?32:16,sections,c=>originalDye&&c>=0?30:down?(c>=0?16:17):coat&&c>=0?18:21,swatch,([t,puff,k],s,c,u)=>{
  const hipEase=1-clamp((t-.31)*5.2)
  const swing=abs(pose.swing)
  const y=mix(hem,top,t)+hipEase*swing*(coat?.11:.054)*max(0,c)
  const curve=waist(t)+hipEase*(coat?.11:alpine&&girl?.225+.07*swing:.054)
  const crease=.0023*sin(19*u+23*t)+.0021*cos(27*u-8*t)
  const x=s*((alpine?(girl?.195:.18):coat?.21:down?.201:.18)*curve+puff+crease+(coat?.027*max(0,1-t*3):0))
  const round=Math.sign(c)*abs(c)**(alpine&&girl?.58:.78)
  const z=round*((down?.149:coat?.139:.132)*curve+puff+crease+.019*hipEase+(alpine&&girl?.102:.041)*swing*hipEase)+.005+.011*t
  const ao=k*(1-.16*abs(s)**8-.16*t**12)
  if(originalDye&&c>=0){
   const k=girl?.5:0
   const horiz=girl?.077+.069*(1-clamp(t*2.68))+.027*clamp((t-.44)*3):.119+.011*t
   return [suit(x,y,z),k+(girl?.255:.244)+s*horiz,(girl?.474:.462)-t*(girl?.373:.39),ao]
  }
  return [suit(x,y,z),coat&&c<0?u*3:.5+s*(down?.467:.45),.996-t*.921,ao,originalDye?mul(wool,1.32):swatch]
 })
 // A shaped shoulder yoke closes the neck opening, including on side views.
 form((x,y,z)=>suit(x,y-(alpine?.094*clamp((z-.006)/.058)*clamp((y-.48)/.06):0),z),[[top-.009,down?.219:coat?.228:.196,down?.17:.155,.013],[.504,.206,.139,.009],[.525,.169,.119,.007],[.55,.107,.095,.003],[.556,.051,.052,.002]],mul(originalDye?wool:jacket,down?1.39:coat?1.48:1.23),down?17:coat?18:alpine?23:21,24,(u,v,s,c)=>[.5+s*.397,.054+v*.043])
 if(down){
  const hood=(x,y,z)=>suit(x,y,z-.084)
  form(hood,[[.345,.086,.064],[.368,.143,.102],[.412,.181,.132],[.46,.194,.14],[.506,.186,.127],[.548,.163,.11],[.564,.064,.055]],mul(jacket,1.27),17,22,(u,v)=>[u,v*.34+.29])
  for(const s of sides){
   const edge=[]
   for(let j=0;j<=8;j++){
    const t=j/8,q=t*PI
    edge.push([suit(s*(.067+.084*sin(q)),.478+.085*sin(PI*.63*t)+.021*t,.141-.342*t),.026+.013*sin(q)])
   }
   tube(edge,mul(jacket,1.1),23,9)
  }
  const zip=suit(0,.394,.183)
  box(zip,.009,.026,.006,[156,128,87],angle,22)
 }else if(alpine){
  const shade=originalDye?wool:jacket
  form((x,y,z)=>suit(x,y-.092*clamp(z/.059),z),[[.465,.113,.105,-.013],[.526,.125,.118,-.014],[.569,.117,.102,-.018],[.578,.093,.081,-.018],[.566,.083,.079,-.018],[.511,.081,.083,-.018]],mul(shade,1.26),23,28)
  for(const s of sides){
   const edge=[[suit(.009*s,.368,.149),.002],[suit(.055*s,.467,.153),.007],[suit(.093*s,.526,.092),.015],[suit(.102*s,.564,.048),.014],[suit(.095*s,.566,-.041),.01]]
   tube(edge,mul(shade,1.41),23,10)
  }
  if(!originalDye){
   if(girl)form(suit,[[.115,.169,.127,.013],[.158,.171,.132,.013]],mul(shade,.77),23,26)
   else tube([[suit(0,hem,.156),.003],[suit(0,.154,.147),.003],[suit(0,.32,.158),.003],[suit(0,.41,.166),.003]],mul(jacket,.66),23,7)
  }
 }else if(coat){
  for(const s of sides){
   const lapel=[[suit(.095*s,.285,.154),.006],[suit(.119*s,.394,.141),.014],[suit(.136*s,.479,.121),.014],[suit(.074*s,.553,.062),.018]]
   tube(lapel,mul(jacket,.99),23,9)
  }
 }else{
  for(const y of [hem,.29,.391]){
   const w=y===hem?.19:.195
   form(suit,[[y,w,.155,.012],[y+.022,w,.155,.012]],mul(trim,1.27),21,24)
  }
  for(const s of sides)for(let j=0;j<8;j++){
   const point=(a,r)=>suit(r*sin(a),.347+r*cos(a),.161*s)
   const q=T*j/8
   beam(point(0,0),point(q,.052),.004,cream,5)
   for(const a of [-.37,.37])beam(point(q,.032),point(q+a,.043),.0032,cream,4)
  }
 }
 // Soft folded scarf. Each fold overlaps the one below.
 const cord=mul(trim,1.26)
 if(accessory===0){
  const flutter=.019*pose.swing+.003*sin(pose.clock*2)
  for(let j=0;j<3;j++){
   const y=.464+j*.035,w=.134-.014*j,d=.142-j*.012
   form((x,v,z)=>suit(x,v+.116*(j%2?x:-x)+.014*sin(23*x+j),z),[[y,w*.9,d*.92,.023],[y+.014,w,d,.027],[y+.04,w,d,.023],[y+.056,w*.91,d*.94,.021],[y+.061,.063,.072,.018,0,.67],[y+.04,.045,.049,.011,0,.45]],mul(cord,.91+j*.046),21,22,(u,v)=>[u*2.7,v*.65])
  }
  const tail=(j)=>suit(.07+flutter*(1-j)+.009*sin(j*6),.065+j*.469,(down?.19:.168)+.008*cos(j*8)+.032*pose.step*(1-j)-.038*j**7)
  tube(Array.from({length:13},(_,i)=>[tail(i/12),.042,.01,1,i/12]),cord,21,12,(u,v)=>[u*.69,v*2.19])
  if(detail)for(let i=-6;i<=6;i++)beam(add(tail(0),[i*.006,0,0]),add(tail(0),[i*.0065,-.032-.008*sin(11*i),.005]),.0025,trim,4)
 }else{
  if(alpine)form(suit,[[.421,.037,.045,.092],[.463,.057,.066,.075],[.5,.077,.086,.049],[.531,.078,.079,.026],[.558,.066,.071,.022],[.563,.062,.068,.019],[.568,.061,.068,.019],[.571,.063,.066,.019],[.59,.062,.063,.019],[.601,.058,.061,.018],[.606,.053,.058,.016],[.605,.041,.045,.015]],mul(cream,1.07),21,36,(u,v)=>[u*1.52,v*.25])
  else form(suit,[[.49,.087,.084,.013],[.542,.094,.09,.015],[.579,.084,.087,.019],[.585,.067,.076,.014]],mul(jacket,.72),21,20)
  if(accessory===1)for(let s of sides){
   tube([[body(.042*s,.493,.169),.032,.018],[body(.038*s,.519,.174),.029,.013],[body(.025*s,.535,.172),.032,.014]],cord,21,8)
   box(body(0,.517,.182),.026,.028,.026,brass,angle)
  }
 }
 if(accessory===4){
  const pack=(x,y,z)=>body(x,y+.007*pose.swing,z-.229)
  form(pack,[[.035,.116,.061],[.054,.163,.086],[.362,.162,.092],[.424,.138,.081],[.46,.084,.06],[.46,.004,.003]],mul(trim,1.25),22,20)
  box(pack(0,.168,-.091),.246,.161,.064,ctx.leather,angle,22)
  box(pack(0,.243,-.129),.221,.009,.007,brass,angle)
  for(const s of sides){
   tube([[suit(.181*s,.05,.095),.018,.008],[suit(.159*s,.29,.152),.021,.012],[suit(.157*s,.498,.139),.021,.013],[suit(.147*s,.55,0),.021,.012],[pack(.113*s,.37,0),.021,.013]],ctx.leather,22,9)
   box(suit(.162*s,.325,.167),.043,.032,.01,[158,134,89],angle,22)
   box(suit(.162*s,.325,.173),.032,.021,.006,ctx.leather,angle,22)
  }
 }else if(accessory===2){
  for(const s of sides)tube([[body(.18,.004,s*.175),.021,.008],[body(.016,.274,s*.196),.021,.008],[body(-.127,.532,s*.147),.021,.008]],ctx.leather,22,8)
  box(body(.166,.015,.197),.193,.144,.083,ctx.leather,angle,22)
  box(body(.166,.019,.243),.035,.027,.009,brass,angle)
 }
}

function arms(ctx,side,body){
 const {cut,pose,girl,jacket,detail,tube,trim,right,front,beam}=ctx
 const target=armPose(pose,side)
 if(ctx.p.eyeBody&&!pose.gesture){
  // Rest the wrists ahead of the hips. Keep the regular animation for
  // seated poses, jumping and gestures.
  const weight=(1-pose.fold)*(1-pose.crawl)*(1-pose.tuck)
  const swing=side*pose.swing
  // Plant the hands closer together while crawling beneath the camera.
  target.hand[0]-=side*.055*pose.crawl
  target.elbow[0]-=side*.04*pose.crawl
  target.elbow=lerp(target.elbow,[side*.241,.188+.05*pose.run,.057-.089*swing],weight)
  target.hand=lerp(target.hand,[side*.225,.008+.066*pose.duck+.12*pose.run,.282-.167*swing],weight)
 }
 const fit=(girl?.912:1)*ctx.shape.shoulder,coat=cut===0
 const sh=body(side*(cut===3?.183:.195)*fit,.456,.003)
 const toWorld=([x,y,z])=>{
  const reach=clamp((.43-abs(x))/.18)
  const spread=((ctx.shape.waist-1)*.119+(cut===3?.026:0))*reach*(1-.7*pose.fold)
  return body(x*(1+(fit-1)*reach)+side*spread,y,z+pose.fold*(ctx.shape.belly-1)*.079)
 }
 const elbow=toWorld(target.elbow)
 let wrist=toWorld(target.hand)
 const forearm=sub(wrist,elbow)
 wrist=add(elbow,mul(unit(forearm),clamp(hypot(...forearm),.238,.295)))
 const upper=(t)=>lerp(elbow,sh,t),lower=(t)=>lerp(wrist,elbow,t)
 const k=(coat?1:cut===3?.81:cut===2?.824:.924)*ctx.shape.arm*(girl?.925:1)
 const widths=[[lower(-.04),.053],[lower(.04),.058],[lower(.115),.061],[lower(.205),.056],[lower(.31),.064],[lower(.45),.067],[lower(.54),.064],[lower(.63),.071],[lower(.84),.073],[lower(.92),.067],[elbow,.071],[upper(.12),.072],[upper(.25),.079],[upper(.37),.078],[upper(.44),.074],[upper(.55),.084],[upper(.73),.086],[upper(.84),.08],[sh,.079],[body(.181*side*fit,.491,0),.064],[body(.154*side*fit,.508,.004),.041],[body(.124*side*fit,.521,.004),.007]]
 const nodes=widths.map(([pt,w],j)=>[pt,w*k,w*k*1.08,j===10?.82:1])
 const cloth=cut===3&&ctx.p.outfit[4]===girl?(girl?[39,63,76]:[135,31,39]):jacket
 tube(nodes,mul(cloth,coat?1.48:cut===3?1.18:1.22),coat?17:cut===3?13:21,detail?14:9,(u,v)=>coat?[.082+u*.65,.045+.887*v]:[u,v*1.81],right)
 tube([[lower(-.108),.041],[lower(-.08),.046],[lower(.063),.049]],mul(cut===2?trim:cloth,.84),21,10,(u,v)=>[u,v*.22],right)
 // Fitted leather gloves, with each digit following the orientation of the wrist.
 const waving=pose.gesture===1&&side===1||pose.gesture===2
 const glove=cut===3?mul(ctx.handTone,.83):lerp([26,23,25],ctx.leather,.42)
 const direction=unit(sub(wrist,elbow))
 let across=cross(direction,right)
 if(dot(across,across)<.03)across=front
 across=unit(across)
 if(waving)across=unit(cross(direction,front))
 const palm=unit(cross(direction,across))
 const hand=(x,y,z)=>add(wrist,add(mul(across,x),add(mul(direction,y),mul(palm,z*side))))
 tube([[hand(0,.005,0),.034,.028],[hand(0,.054,0),.044,.027],[hand(0,.092,.002),.043,.023],[hand(0,.108,.007),.032,.014]],mul(glove,cut===3?1.16:1.43),cut===3?0:22,10,knit,across)
 const curl=waving?.005:.034+.009*pose.run
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.019,length=[.057,.072,.076,.067][i]
  const start=hand(x,.091,.001),mid=hand(x*(waving?1.24:1),.095+length*.54,curl*.37)
  const tip=hand(x*(waving?1.56:1),.092+length-curl*.57,curl)
  if(detail)tube([[start,.011],[mid,.0105],[tip,.008],[add(tip,mul(direction,.005)),.003]],mul(glove,cut===3?1.1:1.34),cut===3?0:22,6,knit,across)
  else beam(start,tip,.01,glove,4)
 }
 tube([[hand(.025,.036,0),.017],[hand(.048,.062,.014),.015],[hand(.048,.089,.029),.009]],glove,22,7)
}

function legs(ctx,side,f,hip,angle){
 const {pose,detail,right,tube,form,beam,pants,girl,leather,local}=ctx
 const l=legPose(pose,side)
 const thigh=f(side*.086*ctx.shape.hip*(girl?1.04:1)+pose.sway*.89,hip,.004)
 const knee=f(l.kneeX*.93*(1+(ctx.shape.thigh-1)*.68),l.kneeY,l.kneeZ)
 const ankle=f(l.x*.87*(1+(ctx.shape.hip-1)*.49),l.h,l.z),shin=(t)=>lerp(ankle,knee,t),upper=(t)=>lerp(knee,thigh,t)
 const fit=girl?.885:.97
 const sections=[[shin(.11),.061,.06],[shin(.21),.066,.071],[shin(.27),.062,.068],[shin(.32),.066,.075],[shin(.4),.063,.069],[shin(.58),.069,.079],[shin(.75),.067,.078],[shin(.84),.065,.073],[shin(.905),.067,.077],[shin(.954),.063,.072],[knee,.069,.078],[upper(.052),.068,.079],[upper(.14),.073,.083],[upper(.24),.071,.085],[upper(.42),.078,.092],[upper(.65),.084,.104],[upper(.85),.093,.114],[thigh,.097,.12],[add(thigh,[0,.057,0]),.084,.101]]
 tube(sections.map(([pt,w,d],i)=>{
  const underCoat=girl&&ctx.cut===3?clamp((i-13)/2.6)*(1-pose.fold):0
  const k=fit*mix(ctx.shape.calf,ctx.shape.thigh,clamp((i-8)/8))*(girl?1+.084*clamp((i-11)/6):1)*(1-.24*underCoat)
  return [pt,w*k,d*k,i===0||i===9?.81:1,1-i/(sections.length-1)]
 }),mul(pants,1.65),19,detail?16:10,(u,v,s,c)=>[.292-.04*v+s*.114,.122+.796*v],right)
 // Ankle flex is independent of sole pitch. Leather upper tilts into the shin.
 const flex=l.angle-.82*clamp((l.kneeZ-l.z-.105)*3.36)*clamp((l.h-.132)*5.9)
 const base=local(...ankle,angle+l.turn),c=cos(flex),s=sin(flex)
 const up=unit(sub(knee,ankle))
 const boot=(x,y,z)=>{
  x*=.92;z*=.934
  const v=base(x,y*c-z*s,z*c+y*s)
  if(y<0)return v
  return add(v,mul(sub(add(ankle,mul(up,y)),base(0,y*c,y*s)),min(1,y/.082)))
 }
 const soot=[29,25,24]
 form(boot,[[-.118,.061,.139,.052],[-.113,.07,.147,.054],[-.094,.071,.148,.053],[-.086,.07,.145,.054]],soot,22,16)
 form(boot,[[-.092,.072,.149,.053],[-.086,.072,.148,.053]],mul(leather,1.57),22,16)
 form(boot,[[-.086,.071,.146,.052],[-.063,.071,.145,.052],[-.047,.069,.135,.047],[-.033,.069,.113,.031],[.005,.067,.092,.012],[.045,.069,.078,.009],[.09,.073,.078],[.114,.077,.079]],mul(leather,1.4),22,18)
 form(boot,[[.085,.074,.079],[.092,.081,.084],[.12,.082,.085],[.132,.074,.079],[.13,.054,.054]],mul(leather,.73),22,15)
 if(detail){
  for(let j=0;j<5;j++){
   const y=-.019+.022*j,z=.11-j*.008
   for(const d of sides)beam(boot(d*.031,y,z),boot(-d*.032,y+.021,z-.009),.0038,mul(cream,.61),5)
  }
  for(const d of sides)beam(boot(.068*d,-.066,.058),boot(.066*d,.071,.023),.0025,mul(leather,1.39),4)
 }
 if(pose.ice>.5){
  beam(boot(0,-.14,-.114),boot(0,-.14,.188),.009,[245,251,265],5)
  for(const z of [-.059,.136])beam(boot(0,-.14,z),boot(0,-.105,z),.013,coal,5)
 }
}

export function character(p,time,scene,light,tools){
 const {local,color}=tools
 const [girl,skin,hair,style,coat,pants,boots,accent,hat,cut,accessory,faceIndex=8,,iris=0]=p.outfit
 const shape=shapeOf(p.outfit)
 const pose=bodyPose(p,time),{clock,hip,roll,twist,lean,gesture,gain}=pose
 const a=pose.angle??p.a,f=local(p.x,p.y,p.z,a)
 const spine=local(...f(pose.sway,hip,0),a+twist)
 const breath=.005*sin(clock*2.16)
 // Rotate the spine and clothing together around the hips. Keep the head facing forward.
 const tilt=1.23*pose.crawl,up=cos(tilt),forward=sin(tilt)
 const body=(x,y,z)=>{
  const height=y+breath*max(0,y)-x*roll-girl*.03*max(0,y)
  return spine(x+y*roll,height*up-z*forward,z*up+height*forward+lean*y)
 }
 const right=[cos(a),0,-sin(a)],front=[sin(a),0,cos(a)]
 const ctx={...tools,...modeler(tools,p,scene,light),right,front,pose,p,girl,skin,hair:color(2,hair),style,
  shape,faceIndex,iris,handTone:color(1,skin),portrait:scene.portrait&&!scene.icon,icon:scene.icon,
  jacket:color(4,coat),pants:color(5,pants),leather:color(6,boots),trim:color(7,accent),hat,cut,accessory,detail:p.full!==false}
 const yaw=a+twist*.43+(scene.portrait?.011:.046)*sin(clock*1.55)-pose.bank*.17
 const nod=(scene.icon?0:scene.portrait?.017:scene.preview?.053:.024)+.016*sin(clock*2.1)+.027*pose.step*cos(pose.stride)+.078*pose.land+gain*(gesture===4?.06*pose.wave-.054:gesture===5?.166*(1-cos(min(T,pose.age*4))):0)
 const head=local(...body(0,.736+breath*.52,.034),yaw)
 const scale=faceIndex===8?1:1.055
 const h=(x,y,z)=>head(x*scale,(y*cos(nod)-z*sin(nod))*scale,(z*cos(nod)+y*sin(nod))*scale)
 // Refit all fabric, closures and accessory anchors in the same rest frame.
 const fit=(x,y,z)=>{
  const low=clamp((.19-y)/.24),high=clamp((y-.18)/.268),collar=clamp((y-.456)/.113)
  const w=mix(mix(shape.waist,shape.hip*(girl?1.07:1),low),shape.shoulder,high)
  const d=mix(mix(shape.belly,shape.hip,low),shape.chest,high)
  const forward=(shape.belly-1)*.047*bell((y-.156)/.169,0)*(1-.65*pose.fold)
  return body(x*mix(w,shape.neck,collar),y,z*mix(d,shape.neck,collar)+forward)
 }
 if(p.distant)return distantGuest(ctx,fit,body,h,f,a)
 if(!scene.icon){
  for(const side of sides)legs(ctx,side,f,hip,a)
  ctx.form(fit,[[-.085,.135,.096,-.017],[-.047,.172,.127,-.012],[.065,.17,.123]],ctx.pants,13,16)
  outerwear(ctx,fit,a+twist)
  for(const side of sides)arms(ctx,side,body)
 }
 // The camera sits above the shoulder yoke. The head is still drawn on
 // the separate shadow caster and on every other client's avatar.
 if(p.eyeBody)return
 const face=faceIndex===8?portrait(ctx,h):sculpt(ctx,h)
 ctx.form((x,y,z)=>fit(x*(cut===3?.75:1),y,z*(cut===3?.74:1)),[[.492,.09,.077],[.538,.083,.071],[.578,.065,.065,.013,0,.82],[.612,.048,.053,.014,0,.79],[.653,.045,.052,.014,0,.67],[.716,.054,.057,.007,0,.58]],mul(face,.92),0,18)
 hairAndHat(ctx,h)
}

// Use the same rig and dimensions as the close model. A single tube through
// each elbow and knee stays closed during gestures, skating and sitting.
function distantGuest(ctx,fit,body,h,f,a){
 const {pose,shape,girl,cut,jacket,pants,leather,hair,style,hat,accessory,trim,handTone,form,tube,shell,sphere,beam,local}=ctx
 const alpine=cut===3,down=cut===0
 const original=alpine&&ctx.p.outfit[4]===girl
 const cloth=original?(girl?[41,66,77]:[151,28,42]):jacket
 const hem=(cut===1?-.192:alpine?(girl?-.162:-.012):-.086)+pose.fold*.11
 const width=(girl?.91:1)*(down||cut===1?1.1:1)
 const w=(x,y,z)=>fit(x*width,y,z)
 form(w,[[hem,.23,.181],[.15,.17,.13],[.4,.2,.14],[.48,.191,.123],[.536,.086,.082]],mul(cloth,1.25),21,10)
 form(fit,[[.51,.074,.072],[.63,.055,.061,.016],[.7,.054,.06]],handTone,0,7)
 form(fit,[[.498,.113,.107],[accessory===0?.6:.568,.092,.092]],accessory===0||alpine?trim:cloth,21,8)
 if(accessory===4||accessory===2){
  const r=accessory===4?.15:.105
  form((x,y,z)=>body(x+(accessory===4?0:.186),y,z-.144),[[.054,r*.7,.063],[.119,r,.087],[.34,r,.072],[.388,r*.41,.023]],trim,22,7)
 }
 if(accessory===1)for(const s of sides)sphere(fit(s*.048,.491,.118),.044,trim,5)
 for(const s of sides){
  const l=legPose(pose,s)
  const ankle=f(l.x*.87*(1+(shape.hip-1)*.49),l.h,l.z)
  const knee=f(l.kneeX*(1+(shape.thigh-1)*.68),l.kneeY,l.kneeZ)
  const hip=f(s*.086*shape.hip+pose.sway*.89,pose.hip,.004)
  const k=.069*shape.calf,r=.085*shape.thigh
  tube([[lerp(ankle,knee,.2),k],[lerp(ankle,knee,.56),k,.08],[knee,k,.076],[hip,r,r*1.1],[add(hip,[0,.056,0]),r*.87]],mul(pants,1.55),19,7)
  const base=local(...ankle,a+l.turn),up=unit(sub(knee,ankle))
  const boot=(x,y,z)=>y<0?base(x,y,z):add(base(x,0,z),mul(up,y))
  form(boot,[[-.118,0,0,.05],[-.118,.068,.145,.05],[-.055,.075,.142,.05],[.028,.072,.094],[.118,.078,.084],[.12,.054,.052]],mul(leather,1.35),22,7)
  const arm=armPose(pose,s),span=shape.shoulder*(girl?.912:1)
  const point=([x,y,z])=>body(x*span+s*(shape.waist-1)*.104,y,z)
  const elbow=point(arm.elbow),wrist=point(arm.hand)
  const scale=shape.arm*(down?1:.845)
  tube([[wrist,.05*scale],[elbow,.07*scale],[body(s*.19*span,.438,0),.085*scale],[body(s*.17*span,.493,0),.059*scale],[body(s*.122*span,.509,0),.016]],mul(cloth,1.25),21,7)
  const tip=add(wrist,mul(unit(sub(wrist,elbow)),.14))
  tube([[tip,.014],[lerp(tip,wrist,.5),.045],[wrist,.04]],alpine?handTone:leather,0,5)
 }
 distantFace(ctx,h)
 shell(10,[0,.47,.78,1],20,mul(hair,1.32),(t,s,c,u)=>{
  const edge=-.085+.155*clamp(c*1.5+.24)-.018*s,y=mix(edge,.147,t)
  const radius=sqrt(max(0,1-(max(0,y-.025)/.122)**2))
  return [h(s*.097*radius,y,c*.123*radius-.009),u,1-t]
 })
 if(style===1||style===2)form(h,[[style===1?-.335:-.142,.084,.04,-.124],[-.062,.114,.08,-.06],[.072,.083,.069,-.051]],mul(hair,1.25),20,8)
 if(style===4||style===5)for(const s of style===4?sides:[0]){
  tube([[h(s*.117,-.303,-.116),.016],[h(s*.11,-.167,-.144),.044],[h(s*.059,.017,-.075),.054]],hair,20,6)
 }
 if(hat<2){
  form(h,[[.04,.107,.132],[.102,.1,.12],[.176,.016,.019,-.034]],hat?burgundy:jacket,21,9)
  sphere(h(0,.18,-.034),.035,cream,5)
 }else for(const s of sides){
  if(hat===2)sphere(h(s*.095,-.017,0),.054,trim,5)
  if(hat===4){
   beam(h(.057*s,.085,0),h(.132*s,.232,0),.013,brass)
   beam(h(.094*s,.161,0),h(.079*s,.208,0),.008,brass)
  }
 }
}
