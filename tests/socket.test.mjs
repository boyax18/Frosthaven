import test from 'node:test'
import assert from 'node:assert/strict'
import {parkServer,localDB} from '../server/local.mjs'
import {api} from '../server/api.mjs'
import {serveGuest} from '../server/channel.mjs'
import {ParkSession} from '../public/network.js'
const pause=()=>new Promise(r=>setTimeout(r,110))
test('50 guest WebSocket roster, unchanged poses, chat, room binding and departures',async()=>{
 const db=localDB()
 const call=async body=>(await api(new Request('https://test/api/park',{method:'POST',body:JSON.stringify({room:'plaza',...body}),headers:{'content-type':'application/json'}}),db)).json()
 const list=await Promise.all(Array.from({length:50},(_,i)=>call({op:'join',name:'Snow'+i})))
 let frame,closed,receive
 const channel={addEventListener(name,fn){if(name==='message')receive=fn},send(data){frame=JSON.parse(data)},close(code){closed=code}}
 serveGuest(channel,db,api)
 const sync=async overrides=>receive({data:JSON.stringify({...list[0],room:'plaza',op:'sync',compact:true,state:{x:1,z:6},...overrides})})
 await pause();await sync()
 assert.equal(frame.state.guests.length,50)
 assert.equal(frame.code,200);assert.ok(!JSON.stringify(frame).includes(list[0].token))
 await pause();await sync();assert.equal(frame.state.guests.length,0)
 await call({...list[3],op:'sync',state:{x:3,z:7},msg:{kind:'chat',text:'Hello'}})
 await call({...list[6],op:'leave'});await sync()
 assert.equal(frame.state.guests.length,1)
 assert.equal(frame.state.events[0].content,'Hello')
 assert.deepEqual(frame.state.left,[list[6].id])
 await sync({room:'b'.repeat(32)})
 assert.equal(closed,1008)
})
test('client decodes incremental updates and falls back to HTTP when the connection drops',async t=>{
 const prev={location:global.location,WebSocket:global.WebSocket,fetch:global.fetch}
 t.after(()=>Object.assign(global,prev))
 global.location={protocol:'https:',host:'test'}
 let state={left:[],guests:[['abc','Mary'],['def','Holly']]}
 global.WebSocket=class{
  readyState=1
  addEventListener(){}
  send(){queueMicrotask(()=>this.onmessage({data:JSON.stringify({code:200,state})}))}
  close(){this.readyState=3;this.onclose()}
 }
 const session=new ParkSession({room:'plaza'})
 session.connect()
 assert.equal((await session.request('sync')).guests.length,2)
 state={left:['def'],guests:[]}
 assert.equal((await session.request('sync')).guests[0][0],'abc')
 global.fetch=async()=>Response.json({guests:[['fallback']]})
 session.socket.send=()=>session.socket.close()
 assert.equal((await session.request('sync')).guests[0][0],'fallback')
})

import {once} from 'node:events'
import {WebSocket as Client} from 'ws'
test('Node pushes authenticated movement between syncs, confined to one room',{timeout:6000},async t=>{
 const server=parkServer(localDB())
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 const url=origin.replace('http:','ws:')+'/api/live'
 const sockets=[]
 t.after(()=>{
  for(const ws of sockets)ws.terminate()
  server.close()
 })
 async function join(name,room='plaza'){
  const res=await fetch(origin+'/api/park',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'join',room,name})})
  assert.equal(res.status,200)
  const {id,token}=await res.json()
  const ws=new Client(url,{origin})
  sockets.push(ws)
  await once(ws,'open')
  const poses=[]
  ws.on('message',data=>{
   const {pose}=JSON.parse(data)
   if(pose)poses.push(pose)
  })
  async function sync(state){
   const frame=once(ws,'message')
   ws.send(JSON.stringify({op:'sync',compact:true,stream:true,room,id,token,state}))
   const response=JSON.parse((await frame)[0])
   assert.equal(response.code,200)
   return response.state
  }
  return {ws,sync,poses,id,token}
 }
 const a=await join('Spruce'),b=await join('Robin'),c=await join('Star','a'.repeat(32))
 await pause()
 await a.sync({x:1})
 await b.sync({x:2})
 await c.sync({x:3})
 await pause()
 b.poses.length=0
 const moved=once(b.ws,'message')
 await a.sync({x:9.457,move:1})
 const data=JSON.parse((await moved)[0])
 assert.equal(data.pose[0],a.id)
 assert.equal(data.pose[3],9.46)
 assert.equal(data.pose[7],1)
 assert.ok(!JSON.stringify(data).includes(a.token))
 assert.equal(b.poses.length,1)
 assert.equal(c.poses.length,0)
 assert.equal((await b.sync({x:2})).guests.length,0)
})
