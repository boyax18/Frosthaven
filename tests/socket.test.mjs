import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../server/local.mjs'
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
