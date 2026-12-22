export class ParkSession {
 constructor({room,state,onEvent,onStatus,onPlayers,onBusy,onError,onRenew,raceInput,onRace}){
  Object.assign(this,{room,state,onEvent,onStatus,onPlayers,onBusy,onError,onRenew,raceInput,onRace})
  this.out=[];this.last=0;this.clock=0;this.first=true;this.active=false;this.ids=new Set()
 }
 connect(){
  this.socket?.close()
  if(typeof WebSocket==='undefined'||location.protocol!=='https:')return
  try{
   const ws=new WebSocket('wss://'+location.host+'/api/live')
   const known=new Map()
   this.socket=ws
   const stop=()=>{
    if(ws!==this.socket)return
    this.socket=null
    this.pending?.reject(new Error('Disconnected'))
    this.pending=null
    if(ws.readyState<2)ws.close()
   }
   ws.onclose=ws.onerror=stop
   ws.onmessage=({data})=>{
    if(ws!==this.socket||!this.pending)return
    try{
     const {code,state}=JSON.parse(data)
     const {resolve,reject}=this.pending
     if(code!==200)reject(Object.assign(new Error(state.error),{code}))
     else{
      for(const id of state.left)known.delete(id)
      for(const row of state.guests)known.set(row[0],row)
      state.guests=Array.from(known.values())
      this.live=true;resolve(state)
     }
     this.pending=null
    }catch{stop()}
   }
   ws.addEventListener('close',()=>{if(!this.socket)this.live=false})
  }catch{this.socket=null}
 }
 async request(op,extra={}){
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
    this.socket=null;this.pending=null;this.live=false
    ws.close()
    // Reconnect through HTTP. Do not submit an unacknowledged chat twice.
    if(extra.msg){this.out.shift();this.onError('Connection lost. Check chat history before resending.');throw e}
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
 race(action){if(this.active&&!this.command){this.command=action;this.poke()}}
 send(msg){if(!this.active)return;if(this.out.length<3)this.out.push(msg);this.poke()}
 poke(){if(!this.busy&&this.active){clearTimeout(this.timer);this.timer=setTimeout(()=>this.sync(),Math.max(12,this.readyAt-Date.now()))}}
 now(){return Date.now()+this.clock}
 async sync(){
  if(!this.active||this.busy)return
  this.busy=true
  let delay=550
  const msg=this.out[0],race=this.command,skate=this.raceInput?.()
  try{
   let start=Date.now(),d=await this.request('sync',{compact:true,state:this.state(),last:this.last,first:this.first,msg,race,skate})
   if(!this.active)return
   this.ping=Math.max(0,Date.now()-start)
   this.clock=d.now-(start+Date.now())/2
   if(msg)this.out.shift()
   if(race)this.command=null
   if(d.error)this.onError(d.error)
   if(d.occupied)this.onBusy()
   this.first=false;this.onStatus('')
   const guests=d.guests.map(([id,name,zone,x,y,z,a,move,emote,seat,code])=>({id,name,zone,x,y,z,a,move,emote,seat,outfit:Array.from(code,Number)}))
   this.onPlayers(guests)
   this.onRace?.(d.heat,race,d.error)
   for(let event of [...d.shared,...d.events]){
    if(this.ids.has(event.seq))continue
    this.ids.add(event.seq);this.onEvent(event)
   }
   if(d.events.length)this.last=d.events.at(-1).seq
   if(this.ids.size>480)this.ids=new Set([...this.ids].slice(-220))
   const active=guests.some(g=>g.move||g.emote||g.y)
   const interval=skate||d.heat?.start&&!d.heat.until?170:d.heat?.lock?320:guests.length===1?1200:active?(guests.length>24?(this.live?310:390):(this.live?165:245)):600
   delay=Math.max(115,interval-(Date.now()-start))
   if(msg?.kind==='report'&&!d.error)this.onError('Report saved for review.')
  }catch(e){
   if(!this.active)return
   if(e.code===401){
    try{await this.join(this.name);this.onRenew(this.id);this.onStatus('Rejoined the park');delay=220}
    catch{this.onStatus('Trying to rejoin…');delay=2400}
   }else if(e.code===429)delay=190
   else{this.onStatus('Reconnecting…');delay=2100}
  }finally{
   this.busy=false
   if(this.active)this.timer=setTimeout(()=>this.sync(),document.hidden?6000:this.out.length||this.command?Math.max(120,Math.min(delay,230)):delay)
  }
 }
 leave(){
  if(!this.active)return
  this.active=false;clearTimeout(this.timer);this.socket?.close()
  navigator.sendBeacon('/api/park',new Blob([JSON.stringify({op:'leave',id:this.id,token:this.token,room:this.room})],{type:'application/json'}))
 }
}
