import {parkBounds} from './bounds.js'

export const winterModes=[
 {id:'battle',name:'Snowball Battle',place:'Twin Forts',min:2,minutes:3,info:'Red vs Blue. Score a point per hit. Three hits send you back to your flag.'},
 {id:'hide',name:'Hide and Seek',place:'Christmas Park',min:3,minutes:4,info:'Hide for 30 seconds. The seeker must find and tag every hider before time runs out.'},
 {id:'freeze',name:'Freeze Tag',place:'Aurora Run',min:3,minutes:3,info:'Taggers freeze on contact. Runners can hold Interact for two seconds to free a teammate.'}
]
// Half extents in metres, followed by rotation, height and material.
export const barricades=[
 [-3,10.1,1.22,.29,-.22,1.72,'snow'],[3,10.1,1.22,.29,.22,1.72,'snow'],
 [-3,14.5,1.15,.28,.22,1.65,'wood'],[3,14.5,1.15,.28,-.22,1.65,'wood'],
 [-8.8,13.5,.62,.62,0,1.48,'wood'],[8.8,13.5,.62,.62,0,1.48,'wood'],
 [-1.5,-11,1.1,.34,.4,1.87,'snow'],[1.5,-16,1.1,.34,-.4,1.87,'snow'],
 [-8,0,.7,.7,0,1.8,'wood'],[8,0,.7,.7,0,1.8,'wood']
]
export const fieldBounds=[...parkBounds,...barricades]
// Dedicated playgrounds use their own local coordinates and collision geometry.
const forts=[],aurora=[]
for(const side of [-1,1]){
 for(const end of [-1,1]){
  forts.push([side*4.1,end*4, .42,1.75,side*end*.28,1.64,'snow'],
   [side*8.7,end*6.8,1.36,.56,side*end*.24,1.32,'wood'],
   [side*2.65,end*9.7,.48,1.38,-side*end*.48,1.72,'snow'])
  aurora.push([side*5.7,end*5.6,1.64,.58,side*end*.76,1.47,'crystal'],
   [side*10.8,end*3.3,.78,1.68,-side*end*.44,1.8,'crystal'])
 }
 forts.push([side*10.4,0,.55,2.55,0,1.77,'fort'],
  [0,side*5.6,1.38,.46,0,1.22,'wood'])
 aurora.push([0,side*9.7,2.08,.52,0,1.44,'crystal'],
  [side*2.25,0,.68,1.75,0,1.64,'crystal'])
}
export const grounds={
 hide:{obstacles:fieldBounds,radius:21.5},
 battle:{obstacles:forts,radius:15},
 freeze:{obstacles:aurora,radius:16.5}
}
export function obstruction(x,z,r,blocks,y=0){
 for(const [u,v,w,d,a,h] of blocks){
  const dx=x-u,dz=z-v
  if(Math.abs(dx)>w+(d||0)+r||Math.abs(dz)>w+(d||0)+r)continue
  if(d){
   if(y>(typeof h==='number'?h:h?4:w>3?6:w>1.6?2.7:1.1)+r)continue
   if(Math.abs(dx*Math.cos(a)-dz*Math.sin(a))<w+r&&Math.abs(dx*Math.sin(a)+dz*Math.cos(a))<d+r)return true
  }else if(dx*dx+dz*dz<(w+r)**2)return true
 }
 return false
}
export function fieldClear(x,z,mode='hide'){
 const {radius,obstacles}=grounds[mode]
 return Math.hypot(x,z)<=radius&&!obstruction(x,z,.2,obstacles)
}
export function reachable(a,b,r=.2,mode='hide'){
 const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.12)
 for(let i=1;i<=n;i++){
  if(obstruction(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,r,grounds[mode].obstacles,r<.1?1.04:0))return false
 }
 return true
}
export function throwDistance(power){
 const levels=[3,7,12,16,20],p=Math.min(1,Math.max(0,power))*4,i=Math.min(3,Math.floor(p))
 return levels[i]+(levels[i+1]-levels[i])*(p-i)
}
export function launchBall(p,angle,range,t,who){
 const distance=Number.isFinite(range)?Math.max(3,Math.min(20,range)):12
 return {x:p.x,z:p.z,y:1.36+p.y-(p.crouch?.34:0),a:Number.isFinite(angle)?angle:0,range:distance,t,who,duration:Math.round(275+distance*37)}
}
export function flight(b,f){
 const d=b.range*f
 return [b.x+Math.sin(b.a)*d,b.y*(1-f)+(.52+.039*b.range)*4*f*(1-f),b.z-Math.cos(b.a)*d]
}
// Trace the swept path so slow frames and missed packets cannot skip a wall.
export function traceBall(b,from,to,blocks,targets=[]){
 const n=Math.max(1,Math.ceil((to-from)*b.range/.09))
 for(let i=1;i<=n;i++){
  const f=from+(to-from)*i/n,point=flight(b,f),[x,y,z]=point
  if(obstruction(x,z,.09,blocks,y))return {point,f}
  for(const p of targets){
   if(p.id!==b.who&&y>=p.y-.08&&y<=p.y+(p.crouch?1.51:1.87)&&Math.hypot(x-p.x,z-p.z)<.52)return {point,f,hit:p}
  }
 }
 if(to>=1)return {point:flight(b,1),f:1}
}
