import test from 'node:test'
import assert from 'node:assert/strict'
import {voiceState,relayVoice} from '../server/voice.mjs'
import {parkServer,localDB} from '../server/local.mjs'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {setTimeout as pause} from 'node:timers/promises'

const frame=Buffer.alloc(480,154)
function peer(name){
 const p={guest:name.repeat(32),readyState:1,bufferedAmount:0,heard:[],send(v){this.heard.push(v)}}
 voiceState(p,{},{channel:'park',mic:true,listen:true})
 return p
}
test('voice requires opt-in and isolates spectators, teams from the park, and races',()=>{
 const a=peer('a'),b=peer('b')
 const peers=[a,b]
 const send=()=>relayVoice(a,peers,frame)
 voiceState(b,{})
 send()
 voiceState(b,{match:{mode:'battle',members:[{id:b.guest}]}},{channel:'park',listen:true})
 assert.equal(b.voice.listen,false)
 voiceState(a,{match:{mode:'battle',members:[{id:a.guest}]}},{channel:'battle',mic:true})
 voiceState(b,{match:{mode:'battle',members:[{id:b.guest,watch:true}]}},{channel:'battle-spectators',listen:true})
 send()
 voiceState(b,{heat:{grid:[b.guest],out:[]}},{channel:'race',listen:true})
 send()
 assert.equal(b.heard.length,0)
 voiceState(b,{match:{mode:'battle',members:[{id:b.guest}]}},{channel:'battle',listen:true})
 send()
 assert.equal(b.heard.length,1)
 assert.equal(a.heard.length,0)
})
test('blocked, stale, malformed, excessive and backlogged audio is dropped',()=>{
 const a=peer('a'),b=peer('b'),peers=[a,b],now=Date.now()
 b.voice.exclude.add(a.guest)
 relayVoice(a,peers,frame,now)
 b.voice.exclude.clear()
 a.voice.exclude.add(b.guest)
 relayVoice(a,peers,frame,now)
 a.voice.exclude.clear()
 relayVoice(a,peers,Buffer.alloc(1),now)
 b.bufferedAmount=10000
 relayVoice(a,peers,frame,now)
 b.bufferedAmount=0
 relayVoice(a,peers,frame,now+4000)
 assert.equal(b.heard.length,0)
 for(let k=0;k<12;k++)relayVoice(a,peers,frame,now+250)
 assert.equal(b.heard.length,5)
})
test('real sockets relay voice only to listening room members and preserve compact crouch state',{timeout:8000},async t=>{
 const server=parkServer(localDB()),sockets=[]
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 t.after(()=>{for(const ws of sockets)ws.terminate();server.close()})
 async function join(name,room='plaza'){
  const res=await fetch(origin+'/api/park',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'join',room,name})})
  const {id,token}=await res.json()
  const ws=new WebSocket(origin.replace('http','ws')+'/api/live',{origin})
  sockets.push(ws);await once(ws,'open')
  const heard=[]
  ws.on('message',(data,binary)=>{if(binary)heard.push(data)})
  async function sync(voice){
   const ack=once(ws,'message')
   ws.send(JSON.stringify({id,room,token,op:'sync',compact:true,voice:{channel:'park',...voice},state:{crouch:true}}))
   const {code,state}=JSON.parse((await ack)[0])
   assert.equal(code,200)
   return state
  }
  return {id,ws,heard,sync}
 }
 const a=await join('Ava'),b=await join('Bob'),c=await join('Cai','f'.repeat(32))
 await pause(130)
 a.ws.send(frame)
 await a.sync({mic:true})
 const state=await b.sync({listen:true})
 assert.equal(state.guests.find(g=>g[0]===a.id)[12],1)
 await c.sync({listen:true})
 const audio=once(b.ws,'message')
 a.ws.send(frame)
 const [packet,binary]=await audio
 assert.ok(binary);assert.equal(packet.subarray(0,32).toString(),a.id)
 assert.deepEqual(packet.subarray(32),frame)
 await pause(130)
 await b.sync({listen:false})
 a.ws.send(frame);await pause(50)
 assert.equal(c.heard.length,0);assert.equal(b.heard.length,1)
})
