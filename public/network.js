function guest([id,name,zone,x,y,z,a,move,emote,seat,code,seen,low,floor=0]){
 return {id,name,zone,x,y,z,a,move,emote,seat,floor,crouch:low===1,crawl:low===2,outfit:Array.from(code,Number),seen}
}
export class ParkSession {
 constructor({room,state,onEvent,onStatus,onPlayers,onPose,onBusy,onError,onRenew,raceInput,onRace,gameInput,onGame,onSent,voice}){
  Object.assign(this,{room,state,onEvent,onStatus,onPlayers,onPose,onBusy,onError,onRenew,raceInput,onRace,gameInput,onGame,onSent,voice})
  this.commandSeq=0;this.out=[];this.last=0;this.clock=0;this.first=true;this.active=false;this.ids=new Set()
 }
 connect(){
  this.voice?.channel(null);this.socket?.close()
  this.live=false;this.retryAt=Date.now()+15000
  if(typeof WebSocket==='undefined')return
  const secure=location.protocol==='https:'
  if(!secure&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return
  try{
   const ws=new WebSocket((secure?'wss://':'ws://')+location.host+'/api/live')
   const known=this.roster=new Map()
   this.socket=ws;ws.binaryType="arraybuffer"
   const stop=()=>{
    if(ws!==this.socket)return
    if(this.live&&this.active)this.onStatus?.('Reconnecting…')
    this.voice?.channel(null);this.socket=null;this.live=false;this.retryAt=Date.now()+5000
    this.pending?.reject(new Error('Disconnected'))
    this.pending=null
    if(ws.readyState<2)ws.close()
   }
   ws.onclose=ws.onerror=stop
   ws.onmessage=({data})=>{
    if(ws!==this.socket||!this.active&&!this.pending)return
    try{
     if(data instanceof ArrayBuffer){this.voice?.receive(data);return}
     const {code,state,pose}=JSON.parse(data)
     if(pose){
      if(known.has(pose[0])){
       known.set(pose[0],pose)
       this.onPose?.(guest(pose))
      }
      return
     }
     if(!this.pending)return
     const {resolve,reject}=this.pending
     if(code!==200)reject(Object.assign(new Error(state.error),{code}))
     else{
      for(const id of state.left)known.delete(id)
      for(const row of state.guests)known.set(row[0],row)
      state.guests=Array.from(known.values())
      this.live=true;this.voice?.channel(state.voiceRoom||null);resolve(state)
     }
     this.pending=null
    }catch{stop()}
   }
  }catch{this.socket=null}
 }
 async request(op,extra={}){
  if(op==='sync'&&this.socket?.readyState===1&&this.voice)extra.voice=this.voice.settings(this.roster)
  const body=JSON.stringify({op,room:this.room,id:this.id,token:this.token,...extra})
  const ws=this.socket
  if(op==='sync'&&ws?.readyState===1){
   let timer
   try{
    return await new Promise((resolve,reject)=>{
     this.pending={resolve,reject}
     timer=setTimeout(()=>reject(new Error('Timeout')),3400)
     ws.send(body)
    })
   }catch(e){
    if(e.code)throw e
    this.voice?.channel(null);this.socket=null;this.pending=null;this.live=false;this.retryAt=Date.now()+5000
    ws.close()
    // Reconnect through HTTP. Do not submit an unacknowledged chat twice.
    if(extra.msg){this.out.shift();this.onSent?.(extra.msg,false);this.onError('Connection lost. Check chat history before resending.');throw e}
   }finally{clearTimeout(timer)}
  }
  const response=await fetch('/api/park',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(9000)})
  const data=await response.json()
  if(!response.ok)throw Object.assign(new Error(data.error||'Could not reach the park.'),{code:response.status})
  return data
 }
 async join(name){
  let data=await this.request('join',{name,state:this.state()})
  Object.assign(this,{id:data.id,token:data.token,last:data.last,first:true,name:data.name,clock:data.now-Date.now(),active:true})
  this.connect()
  this.readyAt=Date.now()+115
  return data.slot
 }
 game(type,values={}){
  if(!this.active||this.commands?.length>=4)return false
  this.commands??=[]
  this.commands.push({...values,type,key:this.id.slice(0,8)+'-'+(++this.commandSeq)})
  this.poke()
  return true
 }
 race(action){if(this.active&&!this.command){this.command=action;this.poke()}}
 send(msg){if(!this.active||this.out.length>=3)return false;this.out.push(msg);this.poke();return true}
 poke(){
  if(!this.active)return
  if(this.busy){this.urgent=true;return}
  clearTimeout(this.timer)
  this.timer=setTimeout(()=>this.sync(),Math.max(12,this.readyAt-Date.now()))
 }
 now(){return Date.now()+this.clock}
 async sync(){
  if(!this.active||this.busy)return
  this.busy=true
  let delay=550
  const cmd=this.commands?.[0],msg=this.out[0],race=this.command,skate=this.raceInput?.()
  try{
   const start=Date.now()
   if(!this.socket&&start>=this.retryAt)this.connect()
   this.readyAt=start+115
   const d=await this.request('sync',{compact:true,stream:true,game:{...this.gameInput?.(),cmd},state:this.state(),last:this.last,first:this.first,msg,race,skate})
   if(!this.active)return
   this.ping=Math.max(0,Date.now()-start)
   this.clock=d.now-(start+Date.now())/2
   if(cmd)this.commands.shift()
   if(msg)this.out.shift()
   if(race)this.command=null
   if(cmd?.type==='chat')this.onSent?.(cmd,!!d.match&&!d.error)
   if(msg?.kind==='chat')this.onSent?.(msg,!d.error)
   if(d.error)this.onError(d.error)
   if(d.occupied)this.onBusy()
   this.first=false;this.onStatus('')
   const guests=d.guests.map(guest)
   this.onGame?.(d,guests,cmd)
   this.onPlayers(guests)
   this.onRace?.(d.heat,race,d.error)
   for(let event of [...d.shared,...d.events]){
    if(this.ids.has(event.seq))continue
    this.ids.add(event.seq);this.onEvent(event)
   }
   if(d.events.length)this.last=d.events.at(-1).seq
   if(this.ids.size>480)this.ids=new Set([...this.ids].slice(-220))
   const active=guests.some(g=>g.move||g.emote||g.y>g.floor)
   const crowded=guests.length>24
   const cadence=this.live?(crowded?165:125):(crowded?270:185)
   const interval=d.match?(d.match.phase==='lobby'&&!active||d.match.phase==='results'?400:cadence):skate||d.heat?.start&&!d.heat.until?cadence:d.heat?.lock?320:guests.length===1?900:active?cadence:450
   // Count the round trip toward the interval. Send changes queued in flight promptly.
   delay=Math.max(12,(this.urgent?115:interval)-(Date.now()-start))
   if(msg?.kind==='report'&&!d.error)this.onError('Report saved for review.')
  }catch(e){
   if(!this.active)return
   if(e.code===401){
    for(const item of [...this.commands||[],...this.out])this.onSent?.(item,false)
    this.commands=[];this.out=[];this.command=null
    try{await this.join(this.name);this.onRenew(this.id);this.onStatus('Rejoined the park');delay=220}
    catch{this.onStatus('Trying to rejoin…');delay=2400}
   }else if(e.code===429)delay=115
   else{this.onStatus('Reconnecting…');delay=2100}
  }finally{
   this.busy=false;this.urgent=false
   if(this.active)this.timer=setTimeout(()=>this.sync(),document.hidden?6000:this.out.length||this.command||this.commands?.length?Math.max(this.readyAt-Date.now(),Math.min(delay,230)):delay)
  }
 }
 leave(){
  if(!this.active)return
  this.voice?.channel(null);this.active=false;clearTimeout(this.timer);this.socket?.close()
  navigator.sendBeacon('/api/park',new Blob([JSON.stringify({op:'leave',id:this.id,token:this.token,room:this.room})],{type:'application/json'}))
 }
}
