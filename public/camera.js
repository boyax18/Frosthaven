import {stature} from './identity.js'
const {abs,sin,cos,hypot,min,max,atan2,exp,tan}=Math
const clamp=(x,l,h)=>min(h,max(l,x))
export function ease(x,y,rate,dt){
 const v=x+(y-x)*(1-exp(-rate*dt))
 return abs(y-v)<.0005?y:v
}
export function orbit(player,world,view,dt,previous){
 const {x,z,zone,seat,y}=player
 const {yaw,pitch,distance,side}=view
 const crawl=player.motion?.crawl??+!!player.crawl
 const drop=.36*(player.motion?.duck??+!!player.crouch)+(view.first?1.17:.67)*crawl
 const pivot=(seat?1.09:1.46-drop)+y*.84
 if(view.first)return {eye:[x,(seat?.677+.683*stature(player.outfit):1.66*stature(player.outfit)-drop)+y,z],angle:pitch,arm:0,offset:0}
 const goal=min(zone?3.05:8,distance*(side?.6:1))
 const length=ease(previous?.length??goal,goal,14,dt)
 const sx=sin(yaw),cz=cos(yaw)
 const offset=ease(previous?.offset??side*.64,side*.64,13,dt)
 const dx=-sx+cz*offset/length,dz=cz+sx*offset/length
 let limit=length
 function blocked(u,v){
  if(zone)return abs(u)>3.55||abs(v)>3.07||abs(u)<1.26&&v<-2.36||hypot(u+3,v+2.7)<.76
  if(hypot(u,v)>23.3&&v>-19&&v<18)return true
  for(const [i,j,w,d,a,tall] of world.obstacles){
   if(abs(u-i)>w+(d||0)+.15||abs(v-j)>w+(d||0)+.15)continue
   if(d){
    if(w<=1.6&&!tall||typeof tall==='number'&&tall<=y+.08)continue
    if(abs((u-i)*cos(a)-(v-j)*sin(a))<w+.145&&abs((u-i)*sin(a)+(v-j)*cos(a))<d+.145)return true
   }else if((i*i+j*j===0||w>.29)&&(u-i)**2+(v-j)**2<(w+.12)**2)return true
  }
  return false
 }
 for(let l=.06;l<=length+.055;l+=.065)if(blocked(x+l*dx,z+l*dz)){limit=max(0,l-.067);break}
 // Pull the boom in immediately at boundaries, ease it back out when clear.
 const arm=min(limit,ease(previous?.arm??limit,limit,7.6,dt))
 const squeeze=clamp(1-arm/(side?2.52:2.88),0,1)
 const lift=squeeze*squeeze*(3-2*squeeze)
 const desired=pivot-arm*tan(pitch-.21*crawl)
 const minHeight=.42+(pivot+1.45-.42)*clamp((2.19-arm)/1.10,0,1)
 const height=clamp(desired*(1-lift)+(pivot+1.91)*lift,minHeight,zone?3.38:9)
 const angle=atan2(pivot-height,max(.001,arm))
 return {eye:[x+dx*arm,height,z+dz*arm],angle,arm,offset,length,settling:abs(goal-length)>.001||arm<limit-.001||abs(offset-side*.64)>.001}
}
