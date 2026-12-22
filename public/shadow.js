// Project the posed triangles into a small light-space height mask. Filter
// the high parts more than the boots so contact stays sharp. The mesh only
// contains shadow intensity, preserving the actual surface underneath.
const {min,max,abs,ceil,floor,hypot}=Math
let buffer=new Float32Array(27*9000),size=0
const grids=new Map()
function grid(w,h){
 const key=w*1000+h
 if(!grids.has(key))grids.set(key,Array.from({length:6},()=>new Float32Array(w*h)))
 return grids.get(key)
}
function smooth(src,dst,tmp,w,h){
 for(let i=1;i<src.length-1;i++)tmp[i]=.25*(src[i-1]+src[i+1])+.5*src[i]
 for(let i=w;i<src.length-w;i++)dst[i]=.25*(tmp[i-w]+tmp[i+w])+.5*tmp[i]
}
function point(x,y,z,k){
 buffer[size++]=x;buffer[size++]=y;buffer[size++]=z
 buffer[size++]=k*255;buffer[size++]=k*238;buffer[size++]=k*206
 buffer[size++]=0;buffer[size++]=0;buffer[size++]=0
}
export function beginShadows(){size=0}
export function shadowMesh(){return buffer.subarray(0,size)}
export function projectShadow(p,src,start,end,light,ground,interior){
 const [lx,lz,power]=light
 const dist=hypot(lx,lz)
 const sx=dist>.001?lx/dist:-.8,sz=dist>.001?lz/dist:.6
 const air=max(0,p.air??p.y)
 const scale=p.distant?9:p.full===false?16:27
 const w=ceil(1.98*scale),slope=interior?.58:.91-.27*power
 const h=ceil((1.92+3.85*.91)*scale)
 const [mask,contact,soft,wide,tmp,floorY]=grid(w,h)
 mask.fill(0);contact.fill(0);soft.fill(0);wide.fill(0)
 const base=p.y-air,half=w*.5,offset=.89*scale
 const span=new Float32Array(9)
 for(let j=start;j<end;j+=27){
  for(let i=0;i<3;i++){
   const o=j+i*9,x=src[o]-p.x,z=src[o+2]-p.z,y=max(0,src[o+1]-base)
   span[i*3]=half+(x*sz-z*sx)*scale
   span[i*3+1]=offset+(x*sx+z*sz+y*slope)*scale
   span[i*3+2]=y
  }
  const ax=span[0],ay=span[1],bx=span[3],by=span[4],cx=span[6],cy=span[7]
  const y0=max(1,ceil(min(ay,by,cy))),y1=min(h-2,floor(max(ay,by,cy)))
  if(y0>y1)continue
  const height=(span[2]+span[5]+span[8])/3
  const k=max(.13,.58-.093*height)*(interior?.83:1)
  for(let row=y0;row<=y1;row++){
   let left=w,right=-1
   for(let i=0;i<9;i+=3){
    const n=(i+3)%9,dy=span[n+1]-span[i+1]
    if(!dy)continue
    const t=(row-span[i+1])/dy
    if(t<0||t>1)continue
    const u=span[i]+(span[n]-span[i])*t
    left=min(left,u);right=max(right,u)
   }
   for(let x=max(1,ceil(left));x<=min(w-2,floor(right));x++){
    const idx=row*w+x
    mask[idx]=max(mask[idx],k)
    if(height<.15)contact[idx]=max(contact[idx],.49*(1-height/.15))
   }
  }
 }
 smooth(mask,soft,tmp,w,h)
 smooth(soft,wide,tmp,w,h)
 if(scale>15&&air>.26)smooth(wide,wide,tmp,w,h)
 smooth(contact,contact,tmp,w,h)
 for(let i=0;i<mask.length;i++){
  const u=(i%w-half)/scale,v=(floor(i/w)-offset)/scale
  const softness=min(1,abs(v)*.8+air*.8)
  const ao=max(0,1-7.5*(u*u+v*v))**2*.21/(1+air*7)
  mask[i]=min(.84,soft[i]*(1-softness)+wide[i]*softness+contact[i]+ao)
  const x=p.x+u*sz+v*sx,z=p.z-u*sx+v*sz
  floorY[i]=interior?abs(x)<2.05&&abs(z)<2.05?.019:-.006:ground(x,z)+.005
 }
 const put=i=>{
  const u=(i%w-half)/scale,v=(floor(i/w)-offset)/scale
  point(p.x+u*sz+v*sx,floorY[i],p.z-u*sx+v*sz,mask[i])
 }
 for(let y=1;y<h;y++)for(let x=1;x<w;x++){
  const a=x+y*w,b=a-1,c=b-w,d=a-w
  if(mask[a]+mask[b]+mask[c]+mask[d]<.021)continue
  if(size+54>buffer.length){
   const copy=new Float32Array(buffer.length*2);copy.set(buffer);buffer=copy
  }
  put(a);put(b);put(c);put(a);put(c);put(d)
 }
}
