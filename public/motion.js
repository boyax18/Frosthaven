import {racingIce} from './track.js'
// Poses are evaluated locally for each visible character. No pose data is sent
// over the wire. Distances are in park metres, time is in seconds.
const {PI,sin,cos,abs,exp,max,min,hypot,atan2}=Math
const tau=2*PI
const mix=(a,b,t)=>a+(b-a)*t
const clamp=x=>min(1,max(0,x))
const blend=(a,b,rate,dt)=>{
 const r=mix(a,b,1-exp(-rate*dt))
 return abs(r-b)<.002?b:r
}
export const onRink=p=>!p.floor&&!p.zone&&!p.playground&&(racingIce(p.x,p.z)||(p.x/4.8)**2+((p.z+15)/3.76)**2<.99)
export function updatePose(p,dt,prints=null,ms=0){
 const old=p.motion
 const dx=p.x-(old?.x??p.x),dz=p.z-(old?.z??p.z)
 const distance=hypot(dx,dz)
 const teleport=!old||p.zone!==old.zone||distance>max(1.8,dt*14)||abs(old.y-p.y)>1.45
 const seated=!!p.seat,air=p.y>(p.floor||0)+.005,ice=onRink(p)
 const q=teleport?{cycle:0,weight:0,run:0,angle:p.a,bank:0,land:0,rise:0,tuck:0,ice:+ice,fold:+seated,gesture:0,gain:0,age:0,foot:0,travel:0}:old
 const changeSeat=!teleport&&seated!==q.seated
 const ground=!seated&&!air
 const crawl=ground&&p.crawl?1:0
 const duck=ground&&!crawl&&p.crouch?1:0
 q.crawl=teleport?crawl:blend(q.crawl??0,crawl,13,dt)
 q.duck=teleport?duck:blend(q.duck??0,duck,13,dt)
 const velocity=!teleport&&!changeSeat&&dt>0?distance/dt:0
 const speed=ground&&p.move?velocity:0
 const target=clamp(speed/(ice?1.25:1.55))
 const running=p.move===2&&speed>.04
 const turn=atan2(sin(p.a-q.angle),cos(p.a-q.angle))
 q.angle+=turn*(1-exp(-(seated?19:15)*dt))
 if(abs(turn)<.004)q.angle=p.a
 q.bank=blend(q.bank,clamp(abs(turn))*(turn<0?-1:1)*target,10,dt)
 q.weight=blend(q.weight,target,16,dt)
 q.run=blend(q.run,running?1:0,11,dt)
 q.ice=blend(q.ice,ice?1:0,11,dt)
 q.fold=blend(q.fold,seated?1:0,seated?10:16,dt)
 if(!teleport&&q.air&&!air)q.land=1
 else q.land=blend(q.land,0,14,dt)
 q.tuck=blend(q.tuck,air?clamp((p.y-(p.floor||0))*2.5+.22):0,20,dt)
 q.rise=blend(q.rise,air?((p.y>=(q.y??0))?1:-1):0,14,dt)
 if(speed>.025){
  const length=mix(mix(mix(.84,1.47,q.run),2.68,q.ice)*(1-.23*q.duck),.55,q.crawl)
  const before=q.cycle
  q.cycle+=min(distance,dt*(running?10:5))/(2*length)
  // A foot changes from swing to stance once per half-cycle.
  const next=Math.floor(q.cycle*2),prev=Math.floor(before*2)
  if(prints&&!crawl&&!p.floor&&!ice&&!p.zone&&(next>prev||!q.foot)){
   q.foot=next%2?-1:1
   const toe=(q.foot*.121),ahead=mix(.305,.36,q.run)
   prints.push({x:p.x+toe*cos(p.a)+ahead*sin(p.a),z:p.z-toe*sin(p.a)+ahead*cos(p.a),a:p.a,at:ms})
   if(prints.length>92)prints.splice(0,prints.length-92)
  }
  q.cycle%=1
 }else if(q.weight===0){q.foot=0;q.cycle=0}
 const em=p.emote||0
 if(em&&em!==q.gesture){q.gesture=em;q.age=0;q.gain=0}
 q.age+=dt
 q.gain=blend(q.gain,em?1:0,em===6?32:15,dt)
 if(!em&&!q.gain)q.gesture=0
 Object.assign(q,{x:p.x,y:p.y,z:p.z,zone:p.zone,seated,air})
 p.motion=q
 return !!(q.weight||q.gain||q.tuck||q.land||abs(turn)>.004||q.crawl!==crawl||q.duck!==duck||q.fold!==+seated||q.ice!==+ice)
}
export function previewPose(action,time){
 const run=action===2,move=action===1||run
 return {cycle:time*(run?2.07:1.79)%1,weight:+move,run:+run,ice:0,bank:0,tuck:0,
  land:0,rise:0,fold:0,gesture:action===3?1:action===4?2:0,gain:action>2?1:0,age:time}
}
export function bodyPose(p,time){
 const clock=time+((p.id?.charCodeAt(0)||7)*.38)
 const q=p.motion??{...previewPose(p.move||0,time),fold:+!!p.seat,tuck:clamp((p.air??p.y)*2.5),ice:+onRink(p),gesture:p.emote||0,gain:+!!p.emote}
 const {cycle,weight,run,ice,fold,tuck,land,gesture,gain,age,bank}=q
 const stride=cycle*tau,step=weight*(1-fold)*(1-tuck)
 const glide=step*ice,walk=step*(1-ice),swing=cos(stride)*step
 const dance=gesture===2?gain:0,wave=sin(age*8.5)
 const sway=glide*.124*sin(stride)+dance*.109*sin(age*4.2)+walk*.023*sin(stride)
 const duck=q.duck??0,crawl=q.crawl??0
 const hip=.925-.325*duck-.248*fold-.071*land-.046*tuck+walk*((.032+.027*run)*sin(2*stride-.65)-.022)-glide*(.079+.044*cos(2*stride))+dance*(.044*wave-.032)
 const bow=gesture===5?gain*(1-cos(min(tau,age*4)))*.16:0
 const lean=.012+.29*duck+bow+step*(.053+run*.106)+.176*glide+.078*tuck+.17*land+.14*sin(PI*fold)+.05*fold
 const twist=swing*(.116+.124*run)+dance*.283*wave+(gesture===6?.39*gain*cos(min(1,age/.27)*PI):0)
 return {...q,duck,crawl,step,walk,glide,clock,stride,swing,dance,wave,sway,
  hip:mix(hip,.244+.012*step*sin(2*stride),crawl),lean:lean*(1-crawl),
  twist:mix(twist,.085*swing,crawl),roll:-bank*.135-glide*.084*sin(stride)+dance*.077*cos(age*4.2)}
}
export function legPose(pose,side){
 const {cycle,run,fold,ice,tuck,step,hip,glide,stride,dance,age}=pose
 const phase=(cycle+(side<0?.5:0))%1
 const contact=mix(.39,.238,run)
 const swing=clamp((phase-contact)/(1-contact))
 const drive=phase<contact?1-2*phase/contact:-cos(PI*swing)
 const lift=sin(PI*swing)**2
 const push=max(0,side*sin(stride)),skate=glide*push
 const reach=mix(.84,1.47,run)*contact
 const walk=step*(1-ice)
 let z=drive*reach*walk-.183*skate+.116*glide*side*cos(stride)+dance*.088*side*sin(age*4.2)
 let h=.119+lift*(.165+.172*run)*walk+.048*skate+.026*ice+.069*dance*max(0,side*cos(age*4.2))
 const x=side*(.12+.232*skate+.033*ice+.064*dance)
 z=mix(mix(z,side>0?.199:-.253,tuck),.453,fold)
 h=mix(mix(h,side>0?.356:.226,tuck),.129,fold)
 const duck=pose.duck||0
 z=z*(1-.23*duck)+.096*duck
 h=.119+(h-.119)*(1-.48*duck)
 const span=max(.01,hypot(hip-h,z))
 const bend=mix(.035,Math.sqrt(max(.001,.424**2-span**2/4)),max(tuck,step,fold,pose.land,dance,Math.sqrt(duck)))
 const kneeY=mix((hip+h)*.5+bend*z/span,.624,fold)
 const kneeZ=mix(z*.5+bend*(hip-h)/span,.424,fold)
 const angle=walk*lift*(.45+.34*run)*cos(PI*swing)+tuck*.28
 // Opposite elbow and knee advance together while the trailing leg extends.
 const low=pose.crawl||0,bendLeg=.5+.5*side*pose.swing
 return {x:mix(x,side*(.18+.12*bendLeg),low),h:mix(h,.218+.038*lift*step,low),
  z:mix(z,-.79+.22*bendLeg,low),kneeX:mix(mix(x,side*.109,.34),side*(.155+.26*bendLeg),low),
  kneeY:mix(kneeY,.098+.035*step*lift,low),kneeZ:mix(kneeZ,-.39+.18*bendLeg,low),
  angle:mix(angle,1.84,low),turn:side*mix(.047+.37*skate,.35,low)}
}
export function armPose(q,s){
 const {run,step,swing,glide,fold,tuck,rise,wave,gesture,gain,age,land}=q
 const r=run*step
 let elbow=[s*.249,.173+r*.079+land*.087,-.037-s*swing*(.139+.108*r)]
 let hand=[s*.262,-.105+.092*abs(swing)+.237*r,.069+.083*r-s*swing*(.305+.14*r)]
 function pose(k,e,h){
  if(!k)return
  elbow=elbow.map((v,i)=>mix(v,e[i],k))
  hand=hand.map((v,i)=>mix(v,h[i],k))
 }
 pose(q.duck,[s*.266,.202,-.075-s*swing*.083],[s*.275,.093,.219-s*swing*.14])
 pose(glide,[s*.449,.329,-.045-s*swing*.14],[s*.647,.221+.085*s*swing,-.16-s*swing*.211])
 pose(fold,[s*.251,.188,.066],[s*.153,.047,.341])
 pose(tuck,[s*.435,.456+.093*rise,.072],[s*.582,.565+.23*rise,.187])
 if(gesture===1&&s===1)pose(gain,[.47,.517,.055],[.464+.14*wave,.804-.032*abs(wave),.139])
 if(gesture===2)pose(gain,[s*.435,.451+.14*s*wave,.073],[s*(.426+.114*wave),.679+.17*s*wave,.196])
 if(gesture===3)pose(gain,[s*.312,.261,.141],[s*(.072+.19*(.5+.5*cos(age*13))),.399,.375])
 if(gesture===4)pose(gain,[s*.301,.194,.128],s>0?[.043,.591,.295]:[-.064,.237,.279])
 if(gesture===5&&s<0)pose(gain,[-.287,.27,.123],[.013,.47,.253])
 if(gesture===6&&s<0){
  const reach=clamp(age/.27)
  pose(gain,[-.345,.5,.28*reach],[-.194,.794-.352*reach,-.163+.737*reach])
 }
 if(q.crawl){
  const pull=-s*swing,throwing=gesture===6&&s<0?gain:0
  const reach=.37+.13*pull+.09*throwing
  const lift=.044*step*max(0,-s*sin(q.stride))
  pose(q.crawl,[s*(.33-.055*pull),reach,.274+.045*pull-lift-.085*throwing],
   [s*.241,reach+.246,.373+.045*pull-lift-.32*throwing])
 }
 return {elbow,hand}
}

// Keep the last two distinct poses. A roster refresh can repeat a streamed
// pose, so it must not restart prediction or animation.
export function receivePose(old,p,now){
 const reset=!old||old.zone!==p.zone||old.seat!==p.seat||hypot(old.x-p.x,old.z-p.z)>4
 const g=reset?{...p}:old,prev=g.target
 if(prev&&p.seen<prev.seen)return old
 const elapsed=prev?((p.seen-prev.seen)||(now-g.arrived))*.001:0
 if(!prev||prev.x!==p.x||prev.z!==p.z||prev.move!==p.move){
  const valid=prev?.move&&p.move&&!p.seat&&elapsed>.025&&elapsed<.52
  const dx=valid?p.x-prev.x:0,dz=valid?p.z-prev.z:0
  const speed=valid?min(1/elapsed,12/max(.001,hypot(dx,dz))):0
  g.vx=dx*speed;g.vz=dz*speed;g.arrived=now
 }
 g.target=p
 Object.assign(g,{name:p.name,floor:p.floor,crouch:p.crouch,crawl:p.crawl,outfit:p.outfit,move:p.move,seat:p.seat,emote:p.emote})
 return g
}
export function advancePose(g,dt,now){
 const p=g.target
 // Extrapolate only briefly, so a dropped connection cannot cause skating.
 const lead=min(.18,max(0,(now-g.arrived)*.001))
 const turn=atan2(sin(p.a-g.a),cos(p.a-g.a))
 const x=blend(g.x,p.x+lead*g.vx,16,dt),z=blend(g.z,p.z+lead*g.vz,16,dt)
 const y=blend(g.y,p.y,19,dt),a=abs(turn)<.002?p.a:g.a+turn*(1-exp(-22*dt))
 if(x===g.x&&y===g.y&&z===g.z&&a===g.a)return false
 g.x=x;g.y=y;g.z=z;g.a=a
 return true
}
