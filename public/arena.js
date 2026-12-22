import {Z,LAP,track,pads} from './track.js'

// The scoreboard is an ordinary depth-tested texture in the scene. Updating
// it does not require rebuilding the geometry or the wardrobe textures.
export function scoreboard(canvas,title,rows,status){
 const c=canvas.getContext('2d')
 c.fillStyle='#051b37';c.fillRect(0,0,512,512)
 c.save();c.scale(1,1.4)
 c.fillStyle='#12395b';c.fillRect(0,0,512,66)
 c.fillStyle='#ffdb91';c.textAlign='center';c.font='bold 30px Arial';c.fillText(title,256,43,472)
 if(!rows.length){
  c.font='italic 52px Georgia';c.fillStyle='#fff1cf';c.fillText('Winter Circuit',256,175)
  c.font='bold 20px Arial';c.fillStyle='#b1dbff';c.fillText('3 LAPS    •    2–10 SKATERS',256,228)
 }else for(let i=0;i<Math.min(10,rows.length);i++){
  const x=i<5?16:267,y=102+(i%5)*43
  c.textAlign='left';c.font='bold 18px Arial';c.fillStyle='#8ad8ed';c.fillText(String(i+1).padStart(2,'0'),x,y)
  c.fillStyle='white';c.font='bold 21px Arial';c.fillText(rows[i],x+34,y,192)
 }
 c.fillStyle='#103452';c.fillRect(0,302,512,64)
 c.textAlign='center';c.font='bold 25px Arial';c.fillStyle='#95ffe0';c.fillText(status,256,343,470)
 c.restore()
}
export function arena({atlas,quad,box,tri,beam,taper,sphere,glow,obstacles,garland,local,bench,lamp,spruce,pool,R}){
 const navy=[16,39,75],blue=[13,87,151],mint=[92,249,251],cream=[299,248,168],ruby=[196,24,56],brass=[242,163,65],wood=[110,62,45],white=[213,231,255],ink=[12,23,45],lit=[273,273,273]
 const {PI,sin,cos}=Math
 const ctx=atlas.getContext('2d')
 const board=document.createElement('canvas');board.width=board.height=512
 scoreboard(board,'ICE RACE',[],'Registration open')
 ctx.drawImage(board,0,3072)
 for(let i=1;i<=3;i++){
  ctx.save();ctx.translate(512*i,3072);ctx.fillStyle=['','#aa1535','#075c91','#0f2547'][i];ctx.fillRect(0,0,512,512)
  ctx.fillStyle='#ffdf98';ctx.fillRect(0,16,512,10);ctx.fillRect(0,486,512,10)
  ctx.textAlign='center';ctx.fillStyle='white';ctx.font='bold 52px Arial';ctx.scale(1,i===3?2.15:5.65)
  ctx.fillText(['','START  /  FINISH','CHECKPOINT','ICE RACE'][i],256,i===3?134:64,459);ctx.restore()
 }
 const sign=(f,w,h,t)=>quad(f(-w/2,h/2,0),f(w/2,h/2,0),f(w/2,-h/2,0),f(-w/2,-h/2,0),lit,t)
 function point(d,l,y=.075){const p=track(d,l);return [p.x,y,p.z]}
 quad([-47,-.085,-89],[47,-.085,-89],[47,-.085,-35],[-47,-.085,-35],[108,137,181],1,15,10)
 for(let i=0;i<62;i++){
  const a=2*PI*i/62,x=37*sin(a),z=Z+24*cos(a)
  if(z<-33||Math.abs(x)>15)spruce(x,z,R(6,14))
 }
 for(const side of [-1,1]){
  for(let j=0;j<5;j++)spruce(side*R(14,21),R(-31,-25),R(4,9))
  for(let i=0;i<26;i++){
   const z=-19-.5*i
   box([side*6,-.026,z],2.68,.05,.49,wood,0,2)
   if(i%4===0)for(let j of [-1,1]){
    const p=[side*6+j*1.42,.41,z]
    box(p,.135,.92,.135,wood,0,2);glow([p[0],.92,z],cream,.48)
    box([p[0],.91,z],.153,.106,.16,cream)
   }
  }
  const x=side*6
  box([x,2.96,-20],3.5,.99,.16,navy);sign(local(x,2.96,-19.91),3.49,.98,27)
  for(let d of [-1,1])box([x+d*1.61,1.39,-20],.129,2.8,.13,wood)
  box([x,3.48,-20],3.6,.09,.3,white)
  garland(local(x,0,-19.84),-1.78,1.78,2.46,0,15,.16)
 }
 for(let j=0;j<18;j++)box([0,-.083,-31-j*.338],26,.16,.329,j%2?[138,88,60]:[149,93,65],0,2)
 for(let x of [4,9])bench(x,-34.9,PI)
 for(let x of [-11.9,-2.68,1.68,11.9])lamp(x,-36,4.62)
 const bx=-6.4
 box([bx,2.4,-35.62],5.68,4.9,.83,wood,0,2)
 box([bx,2.84,-35.17],5.27,3.81,.13,ink);sign(local(bx,2.84,-35.07),5.2,3.64,24)
 for(let d of [-1,1]){
  box([bx+d*2.77,2.4,-35.1],.23,4.86,.34,ruby)
  for(let j=0;j<12;j++)box([bx+d*2.77,j*.415+.18,-35.1],.235,.16,.345,white)
 }
 box([bx,.96,-35.02],5.89,.16,.71,brass)
 box([bx,4.89,-35.4],6.17,.27,1.64,ruby)
 box([bx,5.08,-35.4],6.28,.15,1.72,white,0,1)
 garland(local(bx,0,-34.57),-3,3,4.95,0,27,.13)
 obstacles.push([bx,-35.55,2.92,.79,0])
 const n=176
 for(let i=0;i<n;i++){
  const d=i*LAP/n,b=(i+1)*LAP/n
  const shade=(l,q)=>{
   let v=9*cos(q*2*PI/LAP*16)+3*cos(q*3)+5*sin(l+q)
   return [127+v+5*l,179+v+3*l,210+v*.7]
  }
  for(let l=-5;l<5;l++)quad(point(d,l),point(b,l),point(b,l+1),point(d,l+1),shade(l,d),1,.72,.92,shade(l,b),shade(l+1,b),shade(l+1,d))
  for(let j=0;j<5;j++){
   const l=R(-4.88,4.88),k=R(-.12,.12)
   tri(point(d,l,.078),point(d+R(.28,1.5),l+k,.078),point(d,l+.018,.078),j%2?[163,208,241]:[117,164,197])
  }
  for(const h of [-1,1]){
   const l=h*5.08,y=h<0?.43:.78
   quad(point(d,l,0),point(b,l,0),point(b,l,y),point(d,l,y),i%16<8?navy:blue)
   for(let height of [.12,y])beam(point(d,l,height),point(b,l,height),.047,height===y?white:mint,4)
   if(i%2===0)glow(point(d,l,y+.021),i%8===0?cream:mint,.39)
   if(i%4===0){
    taper(point(d,l,y),.19,.06,.06,brass,5)
    sphere(point(d,l,y+.22),.077,cream,4)
   }
  }
  if(i%3===0)for(let l of [-3.3,0,3.3])quad(point(d,l,.082),point(b,l,.082),point(b,l+.047,.082),point(d,l+.047,.082),white)
 }
 for(const [d,l] of pads)for(let j=0;j<3;j++)for(let side of [-1,1]){
  const s=d+j*.57-.6
  quad(point(s,l,.084),point(s-.72,l+1.35*side,.084),point(s-.43,l+1.35*side,.084),point(s+.29,l,.084),[2,120,175])
  quad(point(s+.095,l,.086),point(s-.62,l+1.35*side,.086),point(s-.43,l+1.35*side,.086),point(s+.29,l,.086),[78,301,300])
 }
 for(let i=0;i<24;i++){
  const d=i*LAP/24,p=point(d,5.75,0),b=(i+1)*LAP/24
  taper(p,5.28,.084,.064,navy,7)
  sphere(point(d,5.75,5.26),.15,brass,6,true)
  for(let j=0;j<12;j++){
   const pos=t=>point(d+(b-d)*t,5.75,5.18-2.56*t*(1-t))
   beam(pos(j/12),pos((j+1)/12),.014,navy,3)
   glow(pos(j/12),j%3?[415,232,89]:mint,.61)
  }
  if(i%2){
   pool(p[0],p[2],7,1.42)
   box(point(d,5.75,4.81),.62,.42,.36,cream)
   glow(point(d,5.75,4.79),[426,322,172],1.9)
  }
 }
 for(let i=0;i<4;i++){
  const d=i*LAP/4
  for(const side of [-1,1]){
   const l=5.12*side
   taper(point(d,l,0),5.01,.16,.16,i?blue:ruby,8)
   for(let j=0;j<8;j++){
    taper(point(d,l,.43+j*.58),.24,.168,.168,white,8)
    glow(point(d,l,.58+j*.58),i?mint:cream,.69)
   }
  }
  const p=track(d),f=local(p.x,5.16,p.z,-p.yaw)
  box(point(d,0,5.16),10.62,1.08,.39,i?blue:ruby,-p.yaw)
  box(point(d,0,5.77),10.77,.15,.53,white,-p.yaw)
  for(const side of [-1,1]){
   sign(local(...f(0,0,.21*side),-p.yaw+(side<0?PI:0)),9.86,1.02,i?26:25)
   for(let j=-10;j<=10;j++)glow(f(j*.51,-.51,.22*side),cream,.37)
  }
  for(let j=0;j<24;j++)for(let k=0;k<2;k++){
   const s=d+.415*k,l=-5+j*10/24
   quad(point(s,l,.086),point(s+.416,l,.086),point(s+.416,l+.418,.086),point(s,l+.418,.086),(j+k)%2?white:i?blue:ink)
  }
 }
 for(let i=0;i<3;i++){
  const x=[0,-1.65,1.65][i],h=[1.16,.77,.5][i],k=[brass,[185,212,236],[192,101,61]][i]
  box([x,(h-.19)/2,Z],1.61,h+.01,1.51,navy)
  box([x,h-.046,Z],1.62,.092,1.52,k)
  for(let j=0;j<=i;j++)box([x+(j-i*.5)*.138,h*.45,Z+.762],.079,.27,.02,k)
  glow([x,h-.04,Z+.79],k,.33)
 }
 for(let j=-2;j<=2;j++){
  let x=j*3.85,h=j?4.2:6.8
  spruce(x,Z-3.52,h)
  for(let i=0;i<38;i++){
   let v=i/38,r=(1-v)*h*.238
   glow([x+sin(i*2.4)*r,v*h+.17,Z-3.52+cos(i*2.4)*r],i%3?cream:mint,.46)
  }
 }
 return board
}
