import {WebSocketServer} from 'ws'
import {voiceState,relayVoice} from './voice.mjs'
import {serveGuest} from './channel.mjs'
import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {api} from './api.mjs'
export function localDB(path=':memory:'){
 const db=new DatabaseSync(path)
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='guests'").get())
  db.exec(readFileSync('drizzle/0000_everglow.sql','utf8'))
 for(const migration of readdirSync('drizzle').sort().slice(1))db.exec(readFileSync('drizzle/'+migration,'utf8'))
 return {prepare:s=>({bind:(...p)=>{
  const st=db.prepare(s)
  return {first:()=>st.get(...p),all:()=>({results:st.all(...p)}),run:()=>({meta:st.run(...p)}),get query(){return /^SELECT/.test(s)?this.all():this.run()}}
 }}),batch:a=>{db.exec('BEGIN');try{const r=a.map(t=>t.query);db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}
}

function attachLive(server,db){
 const live=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false})
 const rooms=new Map()
 server.on('upgrade',(req,socket,head)=>{
  const {host,origin}=req.headers
  if(req.url!=='/api/live'||!host||(origin!=='https://'+host&&origin!=='http://'+host)){
   socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
   return
  }
  live.handleUpgrade(req,socket,head,ws=>{
   let room,peers,previous
   ws.on('error',()=>ws.terminate())
   const idle=setTimeout(()=>ws.terminate(),24000)
   ws.on('close',()=>{
    clearTimeout(idle)
    peers?.delete(ws)
    if(peers?.size===0)rooms.delete(room)
    // Give a dropped socket time to resume via HTTP, including a background tab.
    if(!ws.guest)return
    const seen=db.prepare('SELECT seen FROM guests WHERE id=?').bind(ws.guest).first()?.seen
    if(seen==null)return
    setTimeout(()=>{
     if([...rooms.get(room)||[]].some(p=>p.guest===ws.guest))return
     db.prepare('DELETE FROM guests WHERE id=? AND seen=?').bind(ws.guest,seen).run()
    },8500).unref()
   })
   serveGuest(ws,db,api,(name,row,stream,known,scope,state,voice)=>{
    if(ws.readyState!==1)return
    idle.refresh()
    if(!peers){
     room=name
     peers=rooms.get(room)??new Set()
     rooms.set(room,peers)
     peers.add(ws)
    }
    ws.guest=row[0];ws.scope=scope
    voiceState(ws,state,voice)
    ws.roster=stream?known:null
    const packed=JSON.stringify(row)
    const pose=JSON.stringify([...row.slice(0,11),...row.slice(12)])
    if(previous===pose)return
    previous=pose
    const frame=JSON.stringify({pose:row})
    for(const peer of peers){
     // Membership changes are still handled by the next roster sync.
     if(peer===ws||peer.scope!==scope||peer.readyState!==1||!peer.roster?.has(row[0])||peer.bufferedAmount>32768)continue
     peer.send(frame)
     peer.roster.set(row[0],packed)
    }
   },data=>relayVoice(ws,peers,data))
  })
 })
}
export function parkServer(db){
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost')
   if(url.pathname==='/api/park'){
    let raw=''
    for await(const chunk of req){raw+=chunk;if(raw.length>4096){res.writeHead(413).end();return}}
    const result=await api(new Request(url,{method:req.method,headers:req.headers,body:raw||undefined}),db)
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(await result.text());return
   }
   let path=url.pathname==='/'?'/index.html':url.pathname
   if(!/^\/[\w.-]+\.(css|js|html|wasm|webp)$/.test(path)||!existsSync('public'+path)){res.writeHead(404).end();return}
   res.setHeader('Content-Type',({webp:'image/webp',js:'application/javascript',wasm:'application/wasm',html:'text/html',css:'text/css'})[path.split('.').pop()])
   res.end(readFileSync('public'+path))
  }catch(e){console.error(e);res.writeHead(500).end()}
 })
 attachLive(server,db)
 return server
}
if(process.argv[1]?.endsWith('local.mjs')){
 const db=localDB(process.env.PARK_DB||':memory:')
 const port=Number(process.env.PORT||process.argv[process.argv.indexOf('--port')+1]&&process.argv.includes('--port')&&process.argv[process.argv.indexOf('--port')+1]||4173)
 parkServer(db).listen(port,'0.0.0.0',()=>console.log('Park ready on port '+port))
}
