import test from 'node:test'
import assert from 'node:assert/strict'
import {orbit,ease} from '../public/camera.js'
const world={obstacles:[[0,0,5.16],[0,26.5,3.97,3.49,Math.PI]]}
const p={x:0,y:0,z:10.86,zone:0}
const view={yaw:0,pitch:.16,distance:5.5,side:0,first:false}
test('third person at spawn and both shoulders are visibly distinct from first person',()=>{
 const camera=orbit(p,world,view,.016)
 assert.equal(camera.arm,5.5)
 assert.ok(camera.eye[1]>.4)
 assert.equal(orbit(p,world,{...view,side:-1},.016).eye[0],-.64)
 assert.equal(orbit(p,world,{...view,side:1},.016).eye[0],.64)
 assert.equal(orbit(p,world,{...view,first:true},.016).arm,0)
})
test('third person lifts at obstructions and stays inside every cabin wall',()=>{
 for(let x of [-3.5,-2.5,0,2.5,3.5])for(let z of [-3,-1,1.85,3]){
  for(let side of [-1,0,1])for(let i=0;i<60;i++){
   let cam=orbit({...p,x,z,zone:2},world,{...view,side,yaw:i*Math.PI/30},.016)
   let [cx,cy,cz]=cam.eye
   assert.ok(Math.abs(cx)<3.56&&Math.abs(cz)<3.08&&cy<3.42)
   assert.ok(Math.hypot(cx-x,cy-1.46,cz-z)>1.29)
   assert.ok(Number.isFinite(cam.angle))
  }
 }
})
test('the tree shortens the camera arm without hiding the player, then zoom recovers smoothly',()=>{
 const lookingAway={...view,yaw:Math.PI}
 let cam=orbit({...p,z:5.4},world,lookingAway,.04)
 assert.ok(cam.arm<.21&&cam.eye[1]>2.5)
 let next=orbit(p,world,lookingAway,.04,cam)
 assert.ok(next.arm>cam.arm&&next.arm<5.5)
 assert.ok(Math.abs(ease(ease(0,1,8,.02),1,8,.02)-ease(0,1,8,.04))<1e-5)
})
