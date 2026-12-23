import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../server/local.mjs'
import {api} from '../server/api.mjs'
import {fieldClear,fieldBounds,launchBall,flight,throwDistance,traceBall} from '../public/winter.js'
import {parkBounds} from '../public/bounds.js'
import {build} from '../public/world.js'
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
async function fixture(t,mode,n,hosted=false){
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
 for(const u of users.slice(0,n))await sync(u.id,'ready',{value:true})
 assert.equal(load().phase,'count')
 return {load,modify,pass,sync,users,call}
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
 assert.equal((await sync(red.id,'again')).match.phase,'lobby')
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
  assert.ok(fieldClear(p.x,p.z),JSON.stringify([p.x,p.z]))
  seen.add([p.x,p.z].join('/'))
 }
 assert.equal(seen.size,20)
 const viewer=await sync(users.at(-1).id,'watch')
 assert.equal(viewer.match.members.filter(p=>p.watch).length,1)
})
