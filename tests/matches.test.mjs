import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../server/local.mjs'
import {api} from '../server/api.mjs'
import {grounds,fieldClear,fieldBounds,launchBall,flight,throwDistance,traceBall} from '../public/winter.js'
import {parkBounds} from '../public/bounds.js'
import {build,liveMesh} from '../public/world.js'
import worker from '../dist/server/index.js'

test('the authoritative collision footprint matches the rendered park',()=>{
 global.document={createElement:()=>({getContext:()=>new Proxy({createImageData:()=>({data:new Uint8Array(512*512*4)})},{get:(o,k)=>o[k]||(()=>{})})})}
 const expected=build().obstacles.filter(([x,z,w,d=0])=>Math.hypot(x,z)-Math.hypot(w,d)<23)
 assert.deepEqual(parkBounds,expected.map(b=>b.map(v=>typeof v==='number'?(+v.toFixed(4)||0):v)))
})
test('charged path and swept collisions agree through long and short frames',()=>{
 assert.deepEqual([0,.25,.5,.75,1].map(throwDistance),[3,7,12,16,20])
 const b=launchBall({x:0,y:0,z:10},0,100,0,'A')
 assert.deepEqual(flight(b,1),[0,0,-10])
 assert.ok(traceBall(b,0,1,fieldBounds).f<.25)
 const person={id:'B',x:0,z:-6,y:0}
 assert.equal(traceBall(b,0,1,fieldBounds,[person]).hit,undefined)
 assert.equal(traceBall(b,0,1,[],[person]).hit,person)
})
async function fixture(t,mode,n,hosted=false,ready=true){
 let time=1700000000000,key=0
 t.mock.method(Date,'now',()=>time)
 const db=localDB(),sql=(s,...args)=>db.prepare(s).bind(...args)
 const call=async body=>{
  const req=new Request('https://test/api/park',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({room:'plaza',...body})})
  const res=await(hosted?worker.fetch(req,{DB:db}):api(req,db))
  assert.equal(res.status,200)
  return res.json()
 }
 const users=[]
 for(let i=0;i<n+1;i++)users.push(await call({op:'join',name:'Guest'+i}))
 const load=()=>JSON.parse(sql('SELECT data FROM matches WHERE room=?','plaza').first().data)[0]
 const modify=fn=>{
  const m=load();fn(m)
  sql('UPDATE matches SET data=? WHERE room=?',JSON.stringify([m]),'plaza').run()
 }
 const pass=ms=>{time+=ms;sql('UPDATE guests SET seen=?',time-120).run()}
 const sync=async(id,type,extras={},pose)=>{
  const u=users.find(u=>u.id===id)
  pass(125)
  return call({...u,op:'sync',state:{x:0,z:12},game:{cmd:type?{type,mode,key:String(++key),...extras}:null,pose}})
 }
 for(const u of users.slice(0,n))await sync(u.id,'join')
 if(ready){
  for(const u of users.slice(0,n))await sync(u.id,'ready',{value:true})
  assert.equal(load().phase,'count')
 }
 return {load,modify,pass,sync,users,call,sql}
}
test('battle server scores, deduplicates, respawns and isolates team messages on the built worker',async t=>{
 const {load,sync,users,pass}=await fixture(t,'battle',2,true)
 const m=load(),red=m.members.find(p=>p.role==='Red'),blue=m.members.find(p=>p.role==='Blue')
 pass(5100)
 const outsider=await sync(users[2].id)
 assert.equal(outsider.guests.length,1);assert.ok(!outsider.match)
 const chat=await sync(red.id,'chat',{team:true,text:'private'})
 assert.ok(chat.match.feed.some(e=>e.text==='private'))
 assert.ok(!(await sync(blue.id)).match.feed.some(e=>e.text==='private'))
 for(let i=0;i<3;i++){
  const shot={round:m.round,rev:red.rev,range:16,angle:Math.PI/2,key:'shot'+i}
  await sync(red.id,'fire',shot)
  await sync(red.id,'fire',shot)
  pass(1000);await sync(blue.id)
 }
 assert.equal(load().red,3)
 assert.equal(load().members.find(p=>p.id===red.id).shots,3)
 assert.ok(load().members.find(p=>p.id===blue.id).down)
 pass(3100);await sync(blue.id)
 assert.ok(load().members.find(p=>p.id===blue.id).safe)
 pass(180000)
 assert.equal((await sync(red.id)).match.winner,'Red wins')
 assert.equal((await sync(red.id,'again')).match.phase,'results')
 assert.equal((await sync(blue.id,'again')).match.phase,'lobby')
 assert.equal((await sync(red.id,'leave')).match,undefined)
})
test('seekers cannot see the hiding roster positions or tag through cover',async t=>{
 const {sync,load,modify,pass}=await fixture(t,'hide',3)
 const m=load(),s=m.members.find(p=>p.role==='Seeker'),h=m.members.find(p=>p.role==='Hider')
 const tag={target:h.id,round:m.round,rev:s.rev}
 pass(5200)
 const blind=await sync(s.id,'tag',tag)
 assert.equal(blind.guests.length,1);assert.equal(blind.match.phase,'hide')
 assert.ok(blind.match.members.every(p=>p.x===undefined))
 pass(31000)
 const place=(x,z)=>modify(m=>{
  Object.assign(m.members.find(p=>p.id===s.id),{x:-3,z:9.45})
  Object.assign(m.members.find(p=>p.id===h.id),{x,z})
 })
 place(-3,10.82)
 assert.ok((await sync(s.id,'tag',tag)).error)
 place(-3,8.6)
 await sync(s.id,'tag',tag)
 assert.ok(load().members.find(p=>p.id===h.id).found)
 pass(240000);assert.equal((await sync(s.id)).match.winner,'Hiders win')
})
test('freeze, movement lock, hold to rescue, protection and disconnect',async t=>{
 const {load,sync,modify,pass,call,users}=await fixture(t,'freeze',3)
 pass(5500)
 const game=load(),[a,b]=game.members.filter(p=>p.role==='Runner'),tagger=game.members.find(p=>p.role==='Tagger')
 modify(m=>{for(const p of m.members)Object.assign(p,{x:p.id===a.id?0:p.id===b.id?1.3:-.8,z:12.25})})
 await sync(tagger.id)
 assert.ok(load().members.find(p=>p.id===a.id).frozen)
 const pose={round:game.round,rev:b.rev,x:1.3,z:12.25,y:0,a:0,move:0,rescue:a.id}
 await sync(a.id,null,{}, {...pose,rev:a.rev+1})
 assert.equal(load().members.find(p=>p.id===a.id).x,0)
 for(let i=0;i<18;i++)await sync(b.id,null,{},pose)
 const saved=load().members.find(p=>p.id===a.id)
 assert.ok(saved.safe&&!saved.frozen)
 await call({...users.find(u=>u.id===tagger.id),op:'leave'})
 assert.equal((await sync(b.id)).match.winner,'Runners win')
})
for(const mode of ['battle','freeze','hide'])test(mode+' has 20 distinct walkable spawns and can be watched',async t=>{
 const {load,users,sync}=await fixture(t,mode,20)
 const m=load()
 const seen=new Set()
 for(const p of m.members){
  assert.ok(fieldClear(p.x,p.z,mode),JSON.stringify([p.x,p.z]))
  seen.add([p.x,p.z].join('/'))
 }
 assert.equal(seen.size,20)
 const viewer=await sync(users.at(-1).id,'watch')
 assert.equal(viewer.match.members.filter(p=>p.watch).length,1)
})

import {orbit} from '../public/camera.js'

for(const mode of ['battle','freeze','hide']){
 test(mode+' stages 20 visible players safely and accepts movement before ready',async t=>{
  const {load,sync,users}=await fixture(t,mode,20,false,false)
  const m=load()
  const view=await sync(users[0].id)
  assert.equal(view.guests.length,20)
  assert.equal(m.phase,'lobby')
  assert.ok(view.match.members.every(p=>p.visible))
  for(const p of m.members){
   assert.ok(fieldClear(p.x,p.z,mode))
   const camera=orbit(p,grounds[mode],{yaw:Math.PI-p.a,pitch:-.08,distance:5.5,side:0},.1)
   assert.ok(camera.arm>.3,JSON.stringify([mode,p.x,p.z,camera.arm]))
   assert.ok(m.members.every(q=>q===p||Math.hypot(p.x-q.x,p.z-q.z)>.9))
  }
  const p=m.members[0],pose={x:p.x+.1,z:p.z,y:0,a:p.a,move:1,rev:p.rev,round:0}
  await sync(p.id,null,{},pose)
  assert.equal(load().members[0].x,pose.x)
 })
 test(mode+' cancels countdown on lineup change and reassigns roles',async t=>{
  const {load,sync,pass}=await fixture(t,mode,4)
  const id=load().members.find(p=>p.slot===0).id
  await sync(id,'leave');pass(5500)
  const players=load().members
  const {match}=await sync(players[0].id)
  assert.equal(match.phase,'lobby')
  assert.ok(match.members.every(p=>!p.ready&&!p.role))
  for(const p of players)await sync(p.id,'ready',{value:true})
  assert.equal(load().phase,'count')
  assert.equal(new Set(load().members.map(p=>p.role)).size,2)
 })
}
test('lost seeker before countdown expires never awards hiders a win',async t=>{
 const {load,users,sync,call,pass}=await fixture(t,'hide',4)
 const id=load().members.find(p=>p.role==='Seeker').id
 await call({...users.find(u=>u.id===id),op:'leave'})
 pass(5200)
 assert.equal((await sync(users.find(u=>u.id!==id).id)).match.phase,'lobby')
})
test('spectators cannot reset results and rematch consent expires individually',async t=>{
 const {sync,users,pass}=await fixture(t,'battle',2)
 const [a,b,s]=users
 await sync(s.id,'watch');pass(186000)
 const r=await sync(s.id,'again')
 assert.equal(r.match.phase,'results');assert.ok(r.error)
 assert.equal((await sync(a.id,'again')).match.phase,'results')
 assert.equal((await sync(b.id)).match.phase,'results')
 pass(61000)
 const next=await sync(a.id)
 assert.equal(next.match.phase,'lobby')
 assert.deepEqual(next.match.members.map(q=>q.id),[a.id])
 assert.equal((await sync(s.id)).match,undefined)
})
test('match reports prioritize the selected message and exclude opposing team chat',async t=>{
 const {load,users,pass,sync,sql,call}=await fixture(t,'battle',4,true)
 const [sender,...rest]=load().members
 const opponent=users.find(u=>rest.some(p=>p.id===u.id&&p.role!==sender.role))
 pass(5100)
 await sync(sender.id,'chat',{team:true,text:'private'})
 assert.ok((await sync(sender.id,'chat',{text:'too fast'})).error)
 pass(1150)
 const d=await sync(sender.id,'chat',{text:'selected'})
 const messageId=d.match.feed.at(-1).messageId
 for(let i=0;i<6;i++){pass(1200);await sync(sender.id,'chat',{text:'later '+i})}
 pass(185000);await sync(sender.id)
 const res=await call({...opponent,op:'sync',msg:{kind:'report',to:sender.id,text:'Spam',messageId}})
 assert.ok(!res.error)
 const rows=JSON.parse(sql('SELECT recent FROM feedback').first().recent)
 assert.equal(rows.length,5)
 assert.equal(rows[0].content,'selected')
 assert.ok(rows.every(e=>e.channel==='Match'))
})
test('matches use unique camera offsets on the shared park mesh',()=>{
 const scene={quality:'Auto',eye:[0,1,1],balls:[],found:new Set(),steps:[],build:0}
 const frame=mode=>liveMesh([],{...scene,match:mode},.1).court
 const a=frame('battle'),b=frame('freeze')
 assert.notEqual(a,b)
 assert.ok(a.x>0&&b.x<0&&a.z===46&&b.z===46)
 assert.equal(frame('battle'),a)
 assert.equal(frame('hide'),undefined)
 assert.equal(frame(null),undefined)
 assert.ok(!fieldClear(0,0,'hide')&&fieldClear(0,0,'battle'))
 assert.ok(fieldClear(2.25,0,'battle')&&!fieldClear(2.25,0,'freeze'))
})

test('stationary crouch replicates in matches and lowers snowball launch and hit height',async t=>{
 const {users,sync}=await fixture(t,'battle',2,false,false)
 const a=users[0].id,b=users[1].id
 const {match,guests}=await sync(a)
 const pose={...guests.find(q=>q.id===a),crouch:true,round:match.round,rev:match.rev}
 await sync(a,null,{},pose)
 const p=(await sync(b)).guests.find(q=>q.id===a)
 assert.equal(p.crouch,true)
 const high=launchBall({...p,crouch:false},0,8,0,a),low=launchBall(p,0,8,0,a)
 assert.ok(high.y-low.y>.3)
 const target={id:b,x:p.x,y:0,z:p.z-1.65}
 assert.equal(traceBall(high,0,.2,[],[target]).hit,target)
 assert.ok(!traceBall(high,0,.2,[],[{...target,crouch:true}])?.hit)
 await sync(a,null,{},{...pose,crouch:false})
 assert.equal((await sync(b)).guests.find(q=>q.id===a).crouch,false)
})

test('park visitors see the match inside its court without receiving match chat',async t=>{
 const {call,sync,users,pass,load}=await fixture(t,'battle',2,false,false)
 const a=load().members[0]
 await sync(a.id,'chat',{text:'Match only'})
 pass(500)
 const park=await call({...users[2],op:'sync',state:{x:5.5,z:46}})
 assert.equal(park.guests.find(q=>q.id===a.id).x,22+a.x)
 assert.equal(park.guests.find(q=>q.id===a.id).z,46+a.z)
 assert.ok(!park.match&&!JSON.stringify(park).includes('Match only'))
})

test('crawl replaces duck in the lobby and lowers throw and target height',async t=>{
 const {users,sync}=await fixture(t,'battle',2,false,false)
 const a=users[0].id,b=users[1].id
 const {match,guests}=await sync(a)
 const pose={...guests.find(q=>q.id===a),round:match.round,rev:match.rev,crawl:true,crouch:true}
 await sync(a,null,{},pose)
 const p=(await sync(b)).guests.find(q=>q.id===a)
 assert.ok(p.crawl&&!p.crouch)
 const ball=launchBall(p,0,8,0,a)
 assert.ok(ball.y>.36&&ball.y<.5)
 const target={id:b,a:0,x:p.x,z:p.z-1,y:0,crawl:true}
 assert.equal(traceBall(ball,0,.15,[],[target]).hit,target)
 assert.ok(!traceBall({...ball,y:1.36},0,.15,[],[target]))
 await sync(a,null,{},{...pose,crawl:false})
 const duck=(await sync(b)).guests.find(q=>q.id===a)
 assert.ok(duck.crouch&&!duck.crawl)
})
