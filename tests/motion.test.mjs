import {test} from 'node:test'
import assert from 'node:assert/strict'
import {receivePose,advancePose,armPose,bodyPose,legPose,previewPose,updatePose} from '../public/motion.js'
const player=()=>({x:0,y:0,z:12,a:Math.PI,move:1,zone:0,emote:0,seat:null})
function travel(hz) {
 const p=player(),marks=[]
 updatePose(p,0)
 for(let i=1;i<=hz*3;i++){
  p.z-=3.13/hz
  updatePose(p,1/hz,marks,1000*i/hz)
 }
 return {p,marks}
}
test('stride progress and footfalls follow distance, even across different render rates',()=>{
 const slow=travel(20),fast=travel(120)
 assert.ok(Math.abs(slow.p.motion.cycle-fast.p.motion.cycle)<1e-8)
 assert.equal(slow.marks.length,12)
 assert.equal(slow.marks.length,fast.marks.length)
 for(let i=1;i<fast.marks.length;i++){
  const a=fast.marks[i-1],b=fast.marks[i]
  assert.ok(a.x*b.x<0)
  assert.ok(Math.abs(a.z-b.z-.84)<.04)
 }
})
test('a blocked player settles without sliding or stamping snow in place',()=>{
 const {p,marks}=travel(30)
 const n=marks.length
 for(let i=0;i<90;i++)updatePose(p,1/30,marks,i*1000/30)
 assert.equal(p.motion.weight,0)
 assert.equal(marks.length,n)
 const q=bodyPose(p,2)
 assert.equal(legPose(q,-1).z,0)
 assert.equal(legPose(q,1).z,0)
})
test('skaters glide and lean, and never leave prints on ice or cabin floors',()=>{
 const p=player(),marks=[]
 p.z=-15
 updatePose(p,0)
 for(let i=1;i<=15;i++){
  p.z-=.14
  updatePose(p,1/30,marks)
 }
 const q=bodyPose(p,1)
 assert.ok(q.glide>.9&&q.lean>.2)
 assert.ok(armPose(q,1).hand[0]>.5)
 assert.equal(marks.length,0)
 p.zone=1;p.z=0
 updatePose(p,.02,marks)
 assert.equal(p.motion.ice,0)
 for(let i=0;i<20;i++){p.z+=.12;updatePose(p,.04,marks)}
 assert.equal(marks.length,0)
})
test('takeoff, landing, seating and a change of zone have separate transitions',()=>{
 const p=player(),marks=[]
 updatePose(p,0)
 for(let i=1;i<=6;i++){p.y+=.15;p.z-=.14;updatePose(p,.04,marks)}
 const up=bodyPose(p,.24)
 assert.ok(up.tuck>.96&&up.rise>0)
 assert.ok(legPose(up,1).h>.28)
 for(let i=1;i<=6;i++){p.y=Math.max(0,p.y-.15);p.z-=.14;updatePose(p,.04,marks)}
 assert.equal(p.motion.land,1)
 assert.ok(bodyPose(p,.48).hip<.87)
 p.seat='0-1';p.move=0
 updatePose(p,.04)
 assert.ok(p.motion.fold>0&&p.motion.fold<1)
 for(let i=0;i<25;i++)updatePose(p,.04)
 const seat=bodyPose(p,1.5)
 assert.equal(seat.fold,1)
 assert.ok(legPose(seat,1).z>.4)
 p.seat=null;p.zone=2;p.z=1.8
 updatePose(p,.04)
 assert.equal(p.motion.fold,0)
 assert.equal(p.motion.land,0)
})
test('all preview actions have distinct poses, and turning takes the short path',()=>{
 const p=player(),frames=new Set()
 for(let i=0;i<=4;i++){
  const q=bodyPose({...p,motion:previewPose(i,.14)},.14)
  frames.add(JSON.stringify([legPose(q,-1),armPose(q,1)]))
 }
 assert.equal(frames.size,5)
 p.a=Math.PI-.06;updatePose(p,0)
 p.a=-Math.PI+.08;updatePose(p,.033)
 assert.ok(Math.cos(p.motion.angle)<-.99)
})

test('streamed steps stay smooth across frames, ignore repeats and settle after loss',()=>{
 const sample=(x,seen,move=1)=>({...player(),x,seen,move})
 let g=receivePose(null,sample(0,1000),0)
 let steps=[]
 for(let i=1;i<=60;i++){
  const t=i*1000/60
  if(i%8===0)g=receivePose(g,sample(.05*i,1000+t),t)
  if(i%8===4)g=receivePose(g,g.target,t)
  const before=g.x
  advancePose(g,1/60,t)
  if(i>24)steps.push(g.x-before)
 }
 assert.ok(steps.every(n=>n>.043&&n<.057))
 const end=g.target.x
 for(let i=1;i<=90;i++)advancePose(g,1/60,1000+i*1000/60)
 assert.ok(g.x<=end+.55)
 receivePose(g,sample(end,2500,0),2500)
 for(let i=1;i<=45;i++)advancePose(g,1/60,2500+i*1000/60)
 assert.equal(g.x,end)
 const seated=receivePose(g,{...sample(2,3300,0),seat:'0-1'},3300)
 assert.equal(seated.x,2)
 assert.equal(seated.vx,0)
 const warp=receivePose(seated,{...sample(16,3400),zone:2},3400)
 assert.equal(warp.x,16)
 assert.equal(warp.vx,0)
})

test('crouching lowers hips, bends knees, permits walking and eases back to standing',()=>{
 const p={...player(),move:0}
 updatePose(p,0)
 const standing=bodyPose(p,0)
 p.crouch=true
 for(let n=0;n<32;n++)updatePose(p,1/60)
 const low=bodyPose(p,1)
 assert.ok(standing.hip-low.hip>.31)
 assert.ok(legPose(low,1).kneeZ>legPose(standing,1).kneeZ+.21)
 assert.equal(legPose(low,1).h,.119)
 p.move=2
 for(let n=0;n<19;n++){p.z-=4.15/60;updatePose(p,1/60)}
 const moving=bodyPose(p,2)
 assert.ok(moving.duck===1&&moving.step>.9&&moving.run>.8)
 assert.notEqual(legPose(moving,-1).z,legPose(moving,1).z)
 p.crouch=false;p.move=0
 for(let n=0;n<40;n++)updatePose(p,1/60)
 assert.equal(p.motion.duck,0)
})

test('crawl lowers the hips, alternates reach and clears on jumping',()=>{
 const p={...player(),crawl:true},prints=[]
 updatePose(p,0)
 for(let frame=1;frame<=45;frame++){
  p.z-=1.65/60
  updatePose(p,1/60,prints)
 }
 const pose=bodyPose(p,.75)
 assert.equal(pose.crawl,1)
 assert.equal(pose.duck,0)
 assert.ok(pose.hip<.27&&pose.hip>.21)
 assert.equal(prints.length,0)
 const a={...pose,swing:1},b={...pose,swing:-1}
 assert.ok(legPose(a,1).kneeZ>legPose(b,1).kneeZ)
 assert.ok(armPose(a,-1).hand[1]>armPose(b,-1).hand[1])
 p.y=.45
 for(let i=0;i<40;i++)updatePose(p,1/60)
 assert.equal(p.motion.crawl,0)
})
