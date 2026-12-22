import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {localDB} from '../server/local.mjs'
import {track,skater,skate,racingIce,LAP,timing,podiumFloor,podiumPlace} from '../public/track.js'
function setup(t){
 const DB=localDB(),players=[]
 let time=100000
 t.mock.method(Date,'now',()=>time)
 const call=async body=>{
  const result=await worker.fetch(new Request('https://example.test/api/park',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:'plaza',...body})}),{DB})
  const data=await result.json()
  assert.equal(result.status,200,data.error)
  return data
 }
 const join=async(i,room='plaza')=>{
  const {id,token}=await call({op:'join',room,name:'Pine'+i})
  players[i]={id,token,room}
 }
 const sync=async(i,race,skate)=>(await call({...players[i],op:'sync',state:{x:0,z:1,move:2,skate:{done:1,gate:12}},race,skate})).heat
 return {join,players,sync,tick:ms=>time+=ms,leave:i=>call({...players[i],op:'leave'})}
}
test('the arena covers every lane and all four timing lines without touching the pond',()=>{
 for(let i=0;i<360;i++)for(const offset of [-4.5,0,4.5]){
  const {x,z}=track(LAP*i/360,offset)
  assert.ok(racingIce(x,z))
 }
 assert.ok(!racingIce(0,-15))
 assert.ok(Math.abs(track(LAP).x-track(0).x)<.001)
})
test('solo practice completes only after 12 ordered gates, with sprint limits and steering',()=>{
 const s=skater(2000)
 skate(s,{f:1},1999);assert.equal(s.d,0)
 skate(s,{f:1,r:-1,fast:true,jump:true},2250)
 assert.ok(s.e<100&&s.l<0&&s.jump)
 for(let time=2300;time<66000;time+=50)skate(s,{f:1,fast:true},time)
 assert.equal(s.gate,12);assert.equal(s.splits.length,3);assert.equal(s.done,s.splits[2])
 assert.ok(s.done>25000&&s.done<60000)
})
test('50 guests, ten distinct starting lanes, next heat FIFO, cancellation and room isolation',async t=>{
 const {players,join,sync,tick,leave}=setup(t)
 for(let i=0;i<50;i++)await join(i)
 await join(50,'abcd'.repeat(8));tick(200)
 await Promise.all([sync(0,'join'),sync(1,'join')])
 for(let i=2;i<14;i++)await sync(i,'join')
 assert.equal(await sync(50),undefined)
 tick(10000)
 for(let i=0;i<14;i++)await sync(i)
 tick(10000)
 for(let i=0;i<14;i++)await sync(i)
 tick(10000)
 const h=await sync(2)
 assert.equal(h.grid.length,10)
 assert.equal(new Set(h.riders.map(([id,s])=>s.l)).size,10)
 assert.deepEqual(h.queue,players.slice(10,14).map(p=>p.id))
 tick(200)
 const before=await sync(4,undefined,{f:1,done:5})
 assert.ok(before.riders.every(([id,s])=>s.d===0))
 await leave(11);tick(210)
 assert.deepEqual((await sync(12,'leave')).queue,[players[10].id,players[13].id])
 tick(4000)
 for(let i=0;i<10;i++)await sync(i,'quit')
 await sync(10)
 assert.ok((await sync(13)).until)
 tick(timing.podium+1)
 const next=await sync(10)
 assert.equal(next.grid.length,0);assert.equal(next.lock,Date.now()+30000)
 tick(150)
 assert.equal((await sync(13,'leave')).lock,0)
})
test('two actual sessions race three laps, watcher sees podium, records and reset',async t=>{
 const {join,players,sync,tick}=setup(t)
 for(let i=0;i<3;i++)await join(i)
 tick(300)
 assert.equal((await sync(0,'join')).lock,0)
 const lock=(await sync(1,'join')).lock
 assert.equal(lock,Date.now()+30000)
 let h
 for(let i=0;i<3;i++){tick(10000);h=await sync(0);await sync(1);await sync(2)}
 assert.equal(h.start,Date.now()+3000)
 let final
 for(let i=0;i<340;i++){
  tick(200)
  const a=await sync(0,undefined,{f:1,fast:true,d:99999,done:1})
  const b=await sync(1,undefined,{f:1})
  if(!(i%30))await sync(2)
  if(i<14)assert.ok(a.riders.every(([id,s])=>s.d===0))
  if(b.until){final=b;break}
 }
 assert.ok(final)
 assert.equal(final.results[0].id,players[0].id)
 assert.ok(final.results[0].time>25000)
 assert.ok(final.results[1].time>final.results[0].time)
 assert.equal(final.board[0].wins,1)
 assert.ok(final.board[0].lap>7000)
 tick(200)
 assert.deepEqual((await sync(2)).results,final.results)
 tick(timing.podium)
 assert.equal((await sync(2)).start,0)
})
test('disconnect during countdown sends the remaining player back to registration',async t=>{
 const {join,sync,tick,leave}=setup(t)
 await join(0);await join(1);tick(200)
 await sync(0,'join');await sync(1,'join')
 for(let j=0;j<3;j++){tick(10000);await sync(0);await sync(1)}
 await leave(1);tick(300)
 const h=await sync(0);assert.equal(h.queue.length,1);assert.equal(h.start,0);assert.equal(h.lock,0)
})

test('medallists stand on the right platform without a jump pose',()=>{
 for(const [rank,height] of [1.16,.77,.5].entries()){
  const p=podiumPlace(rank)
  assert.equal(p.y,0)
  assert.equal(podiumFloor(p.x,p.z),height)
 }
})
