// Metres along the rink centre line, plus lateral offset. Both the server
// and the local prediction step use this model, never a submitted lap count.
export const Z=-54,LAP=48+24*Math.PI,ARC=12*Math.PI
export const timing={wait:30000,lights:3000,limit:120000,grace:20000,podium:12000}
export const pads=[[17,-2.6],[46,1.9],[77,-2.1],[108,2.2]]
export function track(d,l=0){
 const s=((d%LAP)+LAP)%LAP,r=12+l
 let x,z,yaw=Math.PI/2,curve=false
 if(s<12||s>=LAP-12){x=s<12?s:s-LAP;z=Z+r}
 else if(s<12+ARC){
  const a=(s-12)/12
  x=12+r*Math.sin(a);z=Z+r*Math.cos(a);yaw-=a;curve=true
 }else if(s<36+ARC){x=24+ARC-s;z=Z-r;yaw=-Math.PI/2}
 else{
  const a=(s-36-ARC)/12
  x=-12-r*Math.sin(a);z=Z-r*Math.cos(a);yaw=-Math.PI/2-a;curve=true
 }
 return {x,z,yaw,curve,a:Math.atan2(Math.sin(yaw),-Math.cos(yaw))}
}
export function racingIce(x,z){
 const r=Math.hypot(Math.max(0,Math.abs(x)-12),z-Z)
 return r>=7&&r<=17
}
export function skater(start,index=0,size=1){
 return {start,t:start,d:0,l:(index-(size-1)*.5)*Math.min(1.32,8.6/Math.max(1,size-1)),v:0,side:0,e:100,jump:0,gate:0,boost:0,splits:[],done:0}
}
export function position(s){
 const p=track(s.d,s.l),jump=(s.t-s.jump)/1000
 return {x:p.x,z:p.z,a:p.a+Math.atan2(s.side,Math.max(4,s.v)),zone:0,seat:null,
  y:s.jump?Math.max(0,jump*(5.35-8*jump)):0,move:s.done||s.v<.12?0:s.v>9?2:1,emote:0}
}
export function skate(s,input,now){
 const stop=Math.min(now,s.start+timing.limit)
 if(s.done||stop<=s.t)return s
 const axis=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0
 const drive=axis(input?.f),steer=axis(input?.r)
 s.t=Math.max(s.t,stop-850)
 if(input?.jump===true&&(!s.jump||s.t-s.jump>730))s.jump=s.t
 while(s.t<stop&&!s.done){
  const ms=Math.min(20,stop-s.t),dt=ms/1000,curve=+track(s.d).curve
  const sprint=input?.fast===true&&drive>0&&!s.tired&&s.e>0
  s.e=Math.max(0,Math.min(100,s.e+dt*(sprint?-24:13)))
  if(!s.e)s.tired=true
  if(s.e>=30)s.tired=false
  const target=(sprint?12.45:9.2)+(s.t<s.boost?3.25:0)
  if(drive>0)s.v+=(target*drive-s.v)*(1-Math.exp(-dt*2.2))
  else s.v=Math.max(0,s.v-dt*(drive<0?13:1.8))
  const slide=curve*.009*s.v*s.v
  s.side+=((steer*5.3+slide-.19*s.l)*Math.min(1,s.v*.42)-s.side)*(1-Math.exp(-dt*5.9))
  const lane=s.l+s.side*dt
  s.l=Math.max(-4.5,Math.min(4.5,lane))
  if(Math.abs(lane)>4.5){s.v*=Math.exp(-dt*(Math.abs(steer)>.3?1.5:.23));s.side=0}
  const before=s.d
  s.d+=s.v*dt/(1+curve*s.l*.041)
  const offset=Math.floor(before/LAP)*LAP
  for(const [at,l] of pads)if(before<offset+at&&s.d>=offset+at&&Math.abs(s.l-l)<1.38&&s.t-s.jump>650)s.boost=s.t+1470
  // Each gate is crossed in order. Interpolate the crossing time within the step.
  const gate=(s.gate+1)*LAP/4
  if(s.d>=gate){
   s.gate++
   if(s.gate%4===0){
    const crossing=Math.round(s.t+ms*(gate-before)/(s.d-before))-s.start
    s.splits.push(crossing)
    if(s.gate===12){s.done=crossing;s.d=3*LAP;s.v=0;s.side=0;s.jump=0}
   }
  }
  s.t+=ms
 }
 return s
}
export function bestLap(s){return Math.min(...s.splits.map((v,i)=>v-(s.splits[i-1]||0)))}
export function ranking(grid,riders){
 return grid.map(id=>({id,s:riders.get(id)})).sort((a,b)=>{
  if(!a.s||!b.s)return +!!b.s-+!!a.s
  return (a.s.done||Infinity)-(b.s.done||Infinity)||b.s.d-a.s.d
 })
}
export function podiumFloor(x,z){
 if(Math.abs(z-Z)>.755)return null
 if(Math.abs(x)<.805)return 1.16
 if(Math.abs(x+1.65)<.805)return .77
 if(Math.abs(x-1.65)<.805)return .5
 return null
}
export function podiumPlace(rank){
 if(rank<0||rank>2)return {x:1,z:-33,y:0,a:Math.PI,move:0,zone:0,seat:null,emote:0}
 return {x:[0,-1.65,1.65][rank],z:Z,y:0,a:0,seat:null,zone:0,move:0,emote:rank===0?1:3}
}
