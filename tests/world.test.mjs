import {surfaceAt,southPath,courts,grounds} from '../public/winter.js'
import {updatePose,onRink} from '../public/motion.js'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {build,liveMesh,cabinSeats,cabinObstacles} from '../public/world.js'
global.document={createElement:()=>({getContext:()=>new Proxy({createImageData:()=>({data:new Uint8Array(512*512*4)})},{get:(o,k)=>o[k]||(()=>{})})})}
let world=build()
const src=readFileSync('public/park.js','utf8')
let me={zone:0}
const clearAt=Function('world','me','cabinObstacles','surfaceAt','southPath','let {sin,cos,hypot,abs}=Math;'+src.slice(src.indexOf('function groundAt'),src.indexOf('let vx='))+';return clearAt')(world,me,cabinObstacles,surfaceAt,southPath)
test('all doors, chairs, presents, stalls and spawn points are reachable',()=>{
 const reachable=new Set([120000]),todo=[[0,120]]
 while(todo.length){
  let [x,z]=todo.pop()
  for(let [u,v] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
   let key=u+v*1000
   if(!reachable.has(key)&&clearAt(u/10,v/10)){reachable.add(key);todo.push([u,v])}
  }
 }
 let near=(x,z,r)=>{
  for(let a=-r;a<=r;a+=.1)for(let b=-r;b<=r;b+=.1)if(Math.hypot(a,b)<=r&&reachable.has(Math.round(10*(x+a))+Math.round(10*(z+b))*1000))return true
  return false
 }
 assert.equal(world.doors.length,8)
 for(let p of [...world.doors,...world.seats,...world.hidden,...world.places])assert.ok(near(p.x,p.z,1.48),JSON.stringify(p))
 for(let d of world.doors)assert.ok(clearAt(d.x,d.z),'exit '+d.id)
 for(let i=0;i<50;i++)assert.ok(near([0,1.16,-1.16,2.32,-2.32][i%5],10.86+Math.floor(i/5)*1.045,.2))
 assert.ok(!clearAt(0,0))
})
test('both Ice Race entrances are clear from the pond to the registration deck',()=>{
 for(const side of [-1,1]){
  const center=side*6
  for(let x=-10;x<=10;x++)for(let z=-150;z>=-315;z--){
   assert.ok(clearAt(center+x/10,z/10),`Blocked race path at ${center+x/10}, ${z/10}`)
  }
  // Check the snowy branches too. Foliage can extend past the trunk collider.
  const mesh=world.mesh
  for(let i=0;i<mesh.length;i+=9){
   const material=mesh[i+8]
   if(material<9||material>12||mesh[i+2]>-15||mesh[i+2]<-31.5||mesh[i+1]>2.5)continue
   assert.ok(Math.abs(mesh[i]-center)>1.25,'Spruce branches overhang the race path')
  }
 }
})
test('static and dynamic meshes are finite for walking, seated and jumping guests',()=>{
 assert.ok(world.mesh.every(Number.isFinite))
 for(let i=0;i<12;i++){
  const p={zone:i%2,seat:i%2?'1-1':null,move:i%3,emote:i%6,x:0,y:i%2?0:1,z:0,a:Math.PI,outfit:[i%2,0,1,i%4,i%6,0,2,3,i%4,i%3,i%4]}
  const live=liveMesh([p],{zone:p.zone,style:i%4,on:true,steps:[],balls:[],found:new Set(),build:i%4},42)
  assert.ok(live.length>10000);assert.ok(live.every(Number.isFinite))
 }
})
test('walk, run and jump while leaving footprints on the path',()=>{
 const p={x:0,y:0,z:12,zone:0,move:0,a:Math.PI}
 const keys=new Set(['KeyW'])
 const simulate=Function('me','keys','clearAt','updatePose','onRink','groundAt',`
 const {sin,cos,hypot,abs,max,min}=Math,net={poke(){}},pulse=new Set()
 const crossing=()=>false;let walkX=0,walkY=0,sprint=false,boost=0,yaw=0,jumpV=0,dirty=false
 ${src.slice(src.indexOf('let vx='),src.indexOf('function cameraPosition'))}
 updatePose(me,0)
 return (t,launch=0)=>{if(launch)jumpV=launch; walk(.08,t);updatePose(me,.08,steps,t);return steps.length}
 `)(p,keys,clearAt,updatePose,onRink,(x,z)=>surfaceAt(x,z,world.obstacles))
 assert.equal(simulate(300),1)
 assert.equal(p.move,1)
 const distance=12-p.z
 assert.ok(distance>0)
 keys.add('ShiftLeft')
 assert.equal(simulate(500),1)
 assert.ok(12-p.z>distance*2.8)
 assert.equal(p.move,2)
 simulate(580)
 assert.equal(simulate(660),2)
 assert.equal(simulate(720,5.72),2)
 assert.ok(p.y>0)
 keys.clear()
 for(let i=1;i<=10;i++)simulate(720+80*i)
 assert.equal(p.y,0);assert.equal(p.move,0)
})
test('ice reflections follow a grounded pose, footprints fill and the crowd fits a frame',()=>{
 const player={id:'jo',x:0,z:-15,y:0,a:0,zone:0,outfit:[1,2,3,3,5,4,5,2,1,1,0]}
 const scene={zone:0,style:0,on:true,steps:[],balls:[],found:new Set(),build:0,eye:[0,1,-9.5]}
 const ice=liveMesh([player],scene,1).slice()
 assert.ok(ice.every(Number.isFinite))
 const low=liveMesh([player],{...scene,quality:'Low'},1)
 assert.ok(low.length<ice.length)
 assert.deepEqual(low,ice.subarray(0,low.length))
 const at=steps=>liveMesh([],{...scene,steps},30).length
 assert.ok(at([{a:0,x:1,z:7,at:22000}])>at([]))
 assert.equal(at([{a:0,x:1,z:7,at:0}]),at([]))
 let crowd=Array.from({length:50},(_,i)=>({...player,z:7+i%7,x:i%9-4,distant:i>3,move:i%3,emote:i%5}))
 assert.ok(liveMesh(crowd,scene,55).every(Number.isFinite))
})
test('braids, ponytails, antlers and packs render for close and distant guests',()=>{
 const scene={zone:0,style:0,steps:[],balls:[],build:0,found:new Set()}
 for(const style of [4,5])for(let i=0;i<=6;i++){
  const p={x:0,y:0,z:8,a:i,move:i%3,emote:i,zone:0,outfit:[1,3,2,style,1,2,2,1,4,2,4]}
  updatePose(p,0);p.z-=.17;updatePose(p,.05)
  const frame=liveMesh([p,{...p,distant:true,x:3}],scene,1.4)
  assert.ok(frame.length>10000&&frame.every(Number.isFinite))
 }
})
test('projected shadows preserve floor detail and follow movement, jumps and the first-person player',()=>{
 const state={zone:0,style:0,on:true,steps:[],balls:[],found:new Set(),build:0,eye:[0,1,16.9]}
 const p={id:'fern',zone:0,x:1.5,y:0,z:13,a:-.2,outfit:[0,1,0,0,0,0,0,0,0,0,0]}
 const cast=(actor,s=state)=>liveMesh(actor?[actor]:[],s,1.82).shadows.slice()
 const idle=cast(p),dance=cast({...p,emote:2}),air=cast({...p,y:1})
 const darkness=mesh=>{
  let peak=0
  assert.ok(mesh.every(Number.isFinite))
  for(let j=0;j<mesh.length;j+=9){
   assert.equal(mesh[j+8],0)
   peak=Math.max(peak,mesh[j+3])
  }
  return peak
 }
 assert.ok(idle.length>500)
 assert.notDeepEqual(idle,dance)
 assert.ok(darkness(idle)>darkness(air))
 assert.equal(cast(null).length,0)
 assert.ok(cast(null,{...state,first:p}).length>0)
 assert.equal(cast(p,{...state,portrait:true}).length,0)
})
test('the face and clothing draw as three-dimensional textured surfaces',()=>{
 const scene={zone:0,style:0,on:true,steps:[],balls:[],found:new Set(),build:0,eye:[0,1.47,16.9],preview:true,portrait:true}
 for(let girl=0;girl<=1;girl++){
  const p={zone:0,x:0,y:0,z:16,a:0,outfit:[girl,1,1,1,1,2,2,0,2,girl,0]}
  const mesh=liveMesh([p],scene,.44)
  const ids=new Set()
  let low=Infinity,high=-Infinity
  for(let j=0;j<mesh.length;j+=9){
   const id=mesh[j+8]
   ids.add(id)
   if(id===14+girl){
    low=Math.min(low,mesh[j+2]);high=Math.max(high,mesh[j+2])
    assert.ok(mesh[j+6]>0&&mesh[j+6]<1&&mesh[j+7]>0&&mesh[j+7]<1)
   }
  }
  assert.ok(high-low>.19)
  for(const tile of [girl?18:16,19,20,21,22])assert.ok(ids.has(tile))
 }
})

import {defaults,faceNames,restored} from '../public/identity.js'
test('the editor upgrades older wardrobes and recovers invalid selections',()=>{
 assert.deepEqual(restored([1,1,1,1,1,2,2,0,2,1,0]),defaults[1])
 assert.deepEqual(restored([0,1,0,0,0,0,0,0,0,0,0]),defaults[0])
 const old=[1,3,1,1,1,2,2,0,2,1,0]
 const current=restored(old)
 assert.deepEqual(current.slice(0,11),old)
 assert.deepEqual(current.slice(11),[0,1,1])
 assert.deepEqual(restored([...old,99,-1,'2']),current)
 assert.notEqual(restored(null),defaults[0])
})
test('each portrait has a distinct three-dimensional contour and valid UVs',()=>{
 const scene={zone:0,portrait:true,preview:true,balls:[],eye:[0,1.65,.88]}
 for(const [g,base] of defaults.entries()){
  const shapes=new Set()
  for(let i=0;i<faceNames[g].length-1;i++){
   const outfit=base.slice();outfit[11]=i;outfit[13]=i%6
   const frame=liveMesh([{zone:0,x:0,y:0,z:0,a:0,outfit}],scene,.35)
   let low=Infinity,high=-Infinity,width=0
   assert.ok(frame.every(Number.isFinite))
   for(let k=0;k<frame.length;k+=9){
    if(frame[k+8]===28+g){
     low=Math.min(low,frame[k+2]);high=Math.max(high,frame[k+2])
     width=Math.max(width,Math.abs(frame[k]))
     for(const j of [6,7])assert.ok(frame[k+j]>0&&frame[k+j]<1)
    }
   }
   assert.ok(high-low>.2)
   shapes.add([width,low,high].join(','))
  }
  assert.equal(shapes.size,8)
 }
})
test('all three builds change silhouette and stay grounded in each winter outfit',()=>{
 const scene={zone:0,balls:[],eye:[0,1.61,16.9],steps:[],found:new Set(),build:1}
 for(const base of defaults){
  const widths=[]
  for(const build of [0,1,2]){
   const outfit=base.slice();outfit[12]=build
   const p={zone:0,x:0,y:0,z:13,a:0,outfit}
   const frame=liveMesh([p],{...scene,portrait:true},.24)
   let left=0,right=0,bottom=Infinity
   for(let k=0;k<frame.length;k+=9){
    left=Math.min(left,frame[k]);right=Math.max(right,frame[k]);bottom=Math.min(bottom,frame[k+1])
   }
   assert.ok(Math.abs(bottom)<.01)
   widths.push(right-left)
   for(const [cut,move,seat,z] of [[0,1,null,12],[1,0,'0-2',12],[2,2,null,-15],[3,1,null,-15],[3,0,'0-2',12]]){
    outfit[9]=cut
    const mesh=liveMesh([{...p,move,seat,z}],scene,.53)
    assert.ok(mesh.every(Number.isFinite)&&mesh.shadows.length)
   }
  }
  assert.ok(widths[0]<widths[1]&&widths[1]<widths[2])
 }
})

test('crowd models retain faces, textured clothing and shoes at a smaller triangle count',()=>{
 const scene={zone:0,portrait:true,balls:[],eye:[0,1.5,16]}
 for(const [i,outfit] of defaults.entries()){
  const p={x:0,y:0,z:0,a:0,zone:0,outfit,move:1,full:false,economy:true}
  const near=liveMesh([p],scene,1).length
  const far=liveMesh([{...p,distant:true}],scene,1)
  assert.ok(far.every(Number.isFinite))
  assert.ok(far.length<near/3)
  const ids=new Set()
  for(let k=8;k<far.length;k+=9)ids.add(far[k])
  for(const id of [28+i,20,21,19,22])assert.ok(ids.has(id))
 }
})

test('both southern walks connect the park to real courts and their common collision map',()=>{
 for(const c of courts){
  for(let z=20;z<=46;z+=.125)assert.ok(clearAt(c.side*5.4,z),c.mode+' path '+z)
  for(let x=5.4;x<10;x+=.125)assert.ok(clearAt(x*c.side,46),c.mode+' gate '+x)
  for(const [u,v] of grounds[c.mode].obstacles)assert.ok(!clearAt(c.x+u,c.z+v))
  const live=liveMesh([],{match:c.mode,balls:[],found:new Set(),steps:[],build:0},.1)
  assert.equal(live.court,c)
 }
 assert.ok(!clearAt(0,41))
})
test('jumping onto a low crate, walking on it, jumping again and falling off at different frame rates',()=>{
 for(const hz of [12,30,60]){
  const p={x:0,z:7.35,y:0,move:0,a:Math.PI,zone:0,floor:0}
  const keys=new Set(['KeyW']),floor=(x,z)=>surfaceAt(x,z,grounds.battle.obstacles)
  const sim=Function('me','keys','groundAt','onRink',`
   const {sin,cos,hypot,abs,max,min}=Math,net={poke(){}},pulse=new Set(),crossing=()=>false
   const clearAt=(x,z)=>groundAt(x,z)<=me.y+.001
   let walkX=0,walkY=0,sprint=false,boost=0,yaw=0,jumpV=0,dirty=false
   ${src.slice(src.indexOf('let vx='),src.indexOf('function cameraPosition'))}
   return (dt,launch=false)=>{if(launch){jumpV=5.72;me.y+=.01}walk(dt,100)}
  `)(p,keys,floor,onRink)
  for(let i=0;i<hz;i++)sim(1/hz)
  assert.ok(p.z>=6.175)
  for(let i=0;i<hz;i++){if(i>=Math.ceil(hz*.41))keys.clear();sim(1/hz,!i)}
  assert.ok(p.y>.88&&p.y===p.floor,JSON.stringify(p))
  keys.add('KeyD');sim(1/hz);keys.clear();assert.ok(p.x>0)
  for(let i=0;i<hz;i++)sim(1/hz,!i)
  assert.equal(p.y,p.floor)
  keys.add('KeyS')
  for(let i=0;i<hz;i++)sim(1/hz)
  assert.equal(p.floor,0);assert.equal(p.y,0)
 }
})

test('all eight cabins admit walking through open doors only, in both directions',()=>{
 for(const d of world.doors){
  const pos={zone:0,y:0,x:d.x,z:d.z},home={open:false,swing:0}
  const cross=Function('me','world','homes','vx','vz',`
   const {abs,sin,cos}=Math,race={active:()=>false},jumpV=0
   function portal(d,enter){me.zone=enter?d.id:0}
   ${src.slice(src.indexOf('function crossing()'),src.indexOf('function portal('))}
   return crossing
  `)(pos,world,Object.fromEntries(world.doors.map(q=>[q.id,q===d?home:{open:false}])),-Math.sin(d.a),-Math.cos(d.a))
  for(let i=0;i<=16;i++){
   pos.x=d.x-i*.1*Math.sin(d.a);pos.z=d.z-i*.1*Math.cos(d.a)
   assert.ok(clearAt(pos.x,pos.z),'door '+d.id+' at '+i)
   assert.equal(cross(),false)
  }
  home.open=true;home.swing=1
  assert.ok(cross());assert.equal(pos.zone,d.id)
  const exit=Function('me','world','homes',`
   const {abs}=Math,race={active:()=>false},jumpV=0,vz=3.6
   function portal(d,enter){me.zone=enter?d.id:0}
   ${src.slice(src.indexOf('function crossing()'),src.indexOf('function portal('))}
   return crossing
  `)(pos,world,{[d.id]:home})
  pos.x=0;pos.z=2.9;home.open=false;assert.equal(exit(),false)
  home.open=true;assert.ok(exit());assert.equal(pos.zone,0)
 }
})

import {cabinPoint} from '../public/world.js'
// Intersect an eye-level line with the actual rendered triangles in the doorway.
// This catches a solid wall or scenery panel even if walking through still works.
function sightline(mesh,door){
 const [x,y,z]=cabinPoint(door,0,1.56,0),c=Math.cos(door.a),s=Math.sin(door.a)
 const hits=[]
 const side=i=>(mesh[i]-x)*c-(mesh[i+2]-z)*s
 const depth=i=>(mesh[i]-x)*s+(mesh[i+2]-z)*c
 for(let i=0;i<mesh.length;i+=27){
  const j=i+9,k=i+18
  const a=mesh[i+1]-y,b=mesh[j+1]-y,g=mesh[k+1]-y
  if(Math.min(a,b,g)>0||Math.max(a,b,g)<0)continue
  const u=side(i),v=side(j),w=side(k)
  const A=v*g-w*b,B=w*a-u*g,C=u*b-v*a,total=A+B+C
  if(Math.abs(total)<1e-8||Math.min(A/total,B/total,C/total)<-1e-6)continue
  hits.push((A*depth(i)+B*depth(j)+C*depth(k))/total)
 }
 return hits
}
test('every open cabin has a clear sightline between the hearth and the park in both views',()=>{
 const homes=Array.from({length:9},(_,id)=>({style:id%4,on:true,swing:0}))
 const threshold=d=>d>-.2&&d<5.95
 for(const door of world.doors){
  const id=door.id,scene={homes,steps:[],balls:[],found:new Set(),build:0}
  assert.ok(!sightline(world.mesh,door).some(threshold),'park geometry covers door '+id)
  for(const zone of [0,id]){
   for(const swing of [0,1]){
    homes[id].swing=swing
    const hits=sightline(liveMesh([],{...scene,zone,swing},1),door)
    assert.equal(hits.some(threshold),!swing,'door '+id+' zone '+zone+' swing '+swing)
    if(swing)assert.ok(hits.some(z=>z< -2&&z> -3),'missing fireplace behind door '+id)
   }
  }
  homes[id].swing=0
 }
})

test('looking down draws both hands, clothes and boots without hiding the full shadow or rotating the shared pose',()=>{
 const outfit=defaults[0].slice()
 outfit[9]=2
 const p={id:'viewer',zone:0,x:0,y:0,z:12,a:.35,outfit}
 const bodyView={a:Math.PI,reach:.244,pitch:-1.54}
 const scene={zone:0,quality:'Low',steps:[],balls:[],found:new Set(),build:0,eye:[0,1.66,11.756],first:p}
 updatePose(p,0)
 const forward=liveMesh([],{...scene,bodyView:{...bodyView,pitch:0}},.6)
 const start=forward.length,shadow=forward.shadows.slice()
 assert.ok(shadow.length>0)
 const frame=liveMesh([],{...scene,bodyView},.6)
 assert.deepEqual(frame.shadows,shadow)
 assert.equal(p.motion.angle,p.a)
 const body=frame.subarray(start),tiles=new Set(),hands=new Set()
 assert.ok(body.every(Number.isFinite))
 for(let i=0;i<body.length;i+=9){
  const [x,y,z]=body.subarray(i,i+3),tile=body[i+8]
  tiles.add(tile)
  if(tile===22&&y>.65&&y<1.1&&z<p.z-.2)hands.add(Math.sign(x))
 }
 assert.deepEqual(hands,new Set([-1,1]))
 for(const tile of [19,21,22])assert.ok(tiles.has(tile),'missing clothing '+tile)
 for(const tile of [14,15,20,28,29,31])assert.ok(!tiles.has(tile),'head in first person '+tile)
})
