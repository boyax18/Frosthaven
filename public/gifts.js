// Front faces the entrance. Keep the inner post outside the paved path.
export const sign={x:3.57,z:7.62,a:-.43,halfWidth:1.18,bottom:1.03,top:3.13}
export const message='Small gifts are highly appreciated.'
export const qrLabel='GCash QR Code'
const {sin,cos,abs,PI}=Math
const {x,z,a,halfWidth,bottom,top}=sign
const s=sin(a),c=cos(a)
export const present={x:x+s*.42,z:z+c*.42}

// Use the same plane for the texture and picking, even when the player
// zooms, changes the camera shoulder or rotates a phone.
export function hitsSign(eye,rot,dx,dy){
 const [sy,cy,sp,cp]=rot
 const forward=cp-dy*sp
 const vx=dx*cy+forward*sy,vy=dy*cp+sp,vz=dx*sy-forward*cy
 const rate=s*vx+c*vz
 if(rate>=-.001)return false
 const t=(.14-(eye[0]-x)*s-(eye[2]-z)*c)/rate
 if(t<=0||t>14)return false
 const u=c*(eye[0]+vx*t-x)-s*(eye[2]+vz*t-z),height=eye[1]+vy*t
 return abs(u)<=halfWidth&&height>=bottom&&height<=top
}

export function giftStand({local,box,beam,sphere,quad,glow,pool,shade,obstacles}){
 const f=local(x,0,z,a),wood=[146,75,38],trim=[186,104,49],snow=[219,235,255]
 const gold=[255,178,47],light=[445,280,102],red=[215,28,43]
 const plank=(u,y,v,w,h,d,color,m=0)=>box(f(u,y,v),w,h,d,color,a,m)
 for(const side of [-1,1]){
  plank(side*.94,1.5,0,.165,3.35,.18,wood,2)
  plank(side*1.12,2.08,.05,.12,2.1,.19,trim,2)
  sphere(f(side*.94,.055,0),.21,snow,8,false,[1.5,.51,1])
 }
 plank(0,2.08,0,2.18,1.96,.14,wood,2)
 for(const y of [bottom+.06,top-.06])plank(0,y,.07,2.4,.12,.18,trim,2)
 plank(0,top+.035,.04,2.49,.092,.29,snow,1)
 for(let i=-6;i<=6;i++)sphere(f(i*.183,top+.045,.09),.124,snow,7,false,[1.32,.47+.16*cos(i*2),1])
 // Tile 12 belongs to the sign. Facing the viewer, UV origin is top left.
 quad(f(-1.06,3.01,.105),f(1.06,3.01,.105),f(1.06,1.15,.105),f(-1.06,1.15,.105),[265,265,265],12)
 const bulb=(u,y)=>{
  const p=f(u,y,.204)
  sphere(p,.03,light,6);glow(p,light,.27)
 }
 for(let i=-5;i<=5;i++)bulb(i*.216,3.067-.04*cos(i*.66))
 for(const side of [-1,1]){
  for(let i=0;i<7;i++)bulb(side*1.12,1.27+i*.24)
  for(let j=0;j<5;j++){
   const p=f(side*(.94-j*.065),1.26-j*.017,.145)
   beam(p,f(side*(.82-j*.082),1.38-j*.059,.16),.041,[27,112-j*6,65],5)
  }
  for(let j=0;j<3;j++)sphere(f(side*(.92-.065*j),1.25+.04*(j%2),.2),.038,red,7)
 }
 plank(0,.32,.42,.82,.66,.68,red,4)
 plank(0,.61,.42,.89,.12,.74,[245,40,48])
 plank(0,.34,.42,.13,.69,.76,gold)
 plank(0,.34,.42,.9,.69,.114,gold)
 for(const side of [-1,1]){
  const loop=t=>f(side*.127*(1-cos(t)),.73+.09*sin(t)+.043*(1-cos(t)),.42+.052*sin(t))
  for(let i=0;i<14;i++)beam(loop(i*PI/7),loop((i+1)*PI/7),.035,gold,6)
 }
 sphere(f(0,.725,.42),.078,gold,8,true)
 obstacles.push([x,z,halfWidth,.16,a,true],[present.x,present.z,.45,.38,a,.69,'gift'])
 pool(present.x,present.z,2.3,.54);shade(present.x,present.z,.78,.65)
}

export async function paintSign(atlas){
 const img=new Image()
 img.src=new URL('./gift.webp',import.meta.url)
 let ready=false
 try{await img.decode();ready=img.naturalWidth===img.naturalHeight&&img.naturalWidth>0}catch{}
 const ctx=atlas.getContext('2d')
 ctx.save();ctx.translate(0,1536)
 ctx.fillStyle='#083e34';ctx.fillRect(0,0,512,512)
 ctx.strokeStyle='#eac77d';ctx.lineWidth=3;ctx.strokeRect(10,10,492,492)
 ctx.textAlign='center';ctx.fillStyle='#fff4d1';ctx.font='bold 43px Georgia, serif'
 ctx.fillText('Small gifts are',256,58,455)
 ctx.fillText('highly appreciated.',256,105,456)
 if(ready){
  // Compensate for the rectangular sign so the printed code stays square.
  ctx.imageSmoothingQuality='high'
  ctx.fillStyle='white';ctx.fillRect(110,118,292,333)
  ctx.drawImage(img,110,118,292,333)
  // Keep the GCash label and expand icon clear of the white scan margin.
  ctx.fillStyle='#0755c5';ctx.fillRect(110,455,292,43)
  ctx.fillStyle='white';ctx.font='bold 32px Arial, sans-serif'
  ctx.fillText(qrLabel,236,488,232)
  ctx.strokeStyle='white';ctx.lineWidth=3
  for(const dx of [-1,1])for(const dy of [-1,1]){
   ctx.beginPath()
   ctx.moveTo(375+dx*4,476+dy*11)
   ctx.lineTo(375+dx*11,476+dy*11)
   ctx.lineTo(375+dx*11,476+dy*4)
   ctx.stroke()
  }
 }else{
  ctx.font='178px Georgia';ctx.fillStyle='#f9c664';ctx.fillText('★',256,345)
  ctx.font='italic 43px Georgia';ctx.fillText('Happy holidays!',256,438)
 }
 ctx.restore()
 return ready?img:null
}
