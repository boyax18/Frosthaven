import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hitsSign,sign,giftStand,present} from '../public/gifts.js'
import {orbit} from '../public/camera.js'

const {x,z,a}=sign
const c=Math.cos(a),s=Math.sin(a)
function position(d,y=2){return [x+d*s,y,z+d*c]}
test('the board can be picked from the entrance and only from the front',()=>{
 const flat=[0,1,0,1]
 assert.ok(hitsSign([0,2,16.36],flat,x/(16.36-z),0))
 const rot=[-s,c,0,1]
 assert.ok(hitsSign(position(4),rot,0,0))
 assert.ok(!hitsSign(position(-4),[s,-c,0,1],0,0))
 assert.ok(!hitsSign(position(4),rot,.4,0))
 assert.ok(!hitsSign(position(4),rot,0,.4))
 assert.ok(!hitsSign(position(16),rot,0,0))
})
test('the gift and sign have their own footprints and the camera stops at the sign',()=>{
 const obstacles=[]
 const noop=()=>{}
 giftStand({local:()=>noop,box:noop,beam:noop,sphere:noop,quad:noop,glow:noop,pool:noop,shade:noop,obstacles})
 assert.equal(obstacles.length,2)
 assert.deepEqual(obstacles[1].slice(0,2),[present.x,present.z])
 assert.ok(x-sign.halfWidth>2.1)
 const [px,,pz]=position(-1.6)
 const view={yaw:-a,pitch:0,distance:5.5,side:0}
 assert.ok(orbit({x:px,y:0,z:pz},{obstacles},view,.1).arm<1.6)
})
