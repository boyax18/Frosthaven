// Each socket is bound to a guest and a room. D1 keeps separate Workers in sync.
export function serveGuest(socket,db,api,onSync,onAudio){
 let bound,previous=new Map(),busy=false
 socket.addEventListener('message',async ({data})=>{
  if(typeof data!=='string'&&onAudio){
   if(bound&&data.byteLength===480)onAudio(data)
   return
  }
  if(busy||typeof data!=='string'||data.length>4096)return socket.close(1008,'Invalid frame')
  busy=true
  try{
   const body=JSON.parse(data)
   if(body?.op!=='sync'||!body.compact||typeof body.token!=='string'||typeof body.id!=='string'||typeof body.room!=='string')return socket.close(1008,'Invalid request')
   const identity=JSON.stringify([body.room,body.id,body.token])
   if(bound&&identity!==bound)return socket.close(1008,'Wrong session')
   const response=await api(new Request('https://park.local/api/park',{method:'POST',headers:{'Content-Type':'application/json'},body:data}),db)
   const state=await response.json()
   if(response.ok){
    bound=identity
    // Only relay the validated pose returned by the room API.
    const own=state.guests.find(row=>row[0]===body.id)
    const next=new Map(),delta=[]
    for(const row of state.guests){
     const key=row[0],packed=JSON.stringify(row)
     next.set(key,packed)
     if(previous.get(key)!==packed)delta.push(row)
    }
    state.left=Array.from(previous.keys()).filter(id=>!next.has(id))
    state.guests=delta;previous=next
    if(own)onSync?.(body.room,own,body.stream===true,next,state.match?.mode||'park',state,body.voice)
   }
   socket.send(JSON.stringify({code:response.status,state}))
  }catch{socket.close(1011,'Session interrupted')}
  finally{busy=false}
 })
}
function upgrade(request,db){
 if(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||typeof WebSocketPair==='undefined')return new Response('Upgrade required',{status:426})
 if(request.headers.get('Origin')!==new URL(request.url).origin)return new Response('Invalid origin',{status:403})
 const [client,server]=Object.values(new WebSocketPair())
 server.accept()
 serveGuest(server,db,api)
 return new Response(null,{status:101,webSocket:client})
}
