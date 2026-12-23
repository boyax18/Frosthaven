const $=id=>document.getElementById(id)
const decode=Float32Array.from({length:256},(_,n)=>{
 const x=(n-128)/127
 return Math.sign(x)*(256**Math.min(1,Math.abs(x))-1)/255
})
const decoder=new TextDecoder()
export function createVoice({me,toast,session,muted,blocked,name,publicPark}){
 let context,loaded,stream,source,recorder,channel=null,listening=false,pending=false,token=0,listenToken=0
 const speakers=new Map(),players=new Map()
 const mic=$('mic'),speaker=$('listen'),dock=$('voiceDock')
 const who=id=>id===me.id?'You':name(id)
 const speaking=id=>(speakers.get(id)||0)>performance.now()
 function audience(){
  if(!channel)return 'Voice needs a live connection'
  if(channel==='park')return publicPark()?'Public park voice':'Private room voice'
  if(channel.endsWith('-spectators'))return 'Spectators only'
  if(channel==='race')return 'Race voice'
  return channel==='battle'?'Match voice · both teams':'Match voice · all players'
 }
 function display(){
  for(const [id,active] of [['mic',!!stream],['quickMic',!!stream],['listen',listening],['quickListen',listening]]){
   const b=$(id)
   b.setAttribute('aria-pressed',String(active));b.disabled=!channel
   b.title=(id.toLowerCase().includes('mic')?'Microphone':'Voice speaker')+' · '+audience()
  }
  mic.querySelector('span').textContent=pending?'Cancel':stream?'Mic on':'Mic off'
  speaker.querySelector('span').textContent=listening?'Speaker on':'Speaker off'
  dock.hidden=!channel||(!stream&&!listening&&!pending&&channel!=='race')
  refresh()
 }
 function refresh(){
  const now=performance.now()
  for(const [id,end] of speakers)if(now>end||!who(id))speakers.delete(id)
  const self=speakers.has(me.id)
  for(const id of ['mic','quickMic'])$(id).classList.toggle('speaking',self)
  const names=Array.from(speakers.keys(),who).join(', ')
  const info=names?'Speaking · '+names:pending?'Waiting for mic':stream?'Mic on':''
  $('nowSpeaking').textContent=info
  $('nowSpeaking').classList.toggle('active',!!names)
  $('voiceAudience').textContent=audience()+(names?' · '+names+' speaking':'')
 }
 function mark(id,duration){
  const fresh=!speakers.has(id)
  speakers.set(id,performance.now()+duration)
  if(fresh)refresh()
 }
 function silence(id){
  const p=players.get(id)
  if(p)for(const node of p.nodes)node.stop()
  players.delete(id)
  if(speakers.delete(id))refresh()
 }
 function mute(){
  token++;pending=false
  if(recorder){recorder.port.onmessage=null;recorder.disconnect();recorder.port.close();recorder=null}
  source?.disconnect();source=null
  stream?.getTracks().forEach(t=>t.stop());stream=null
  silence(me.id);display()
 }
 function deafen(){
  listenToken++;listening=false
  for(const id of players.keys())silence(id)
  display()
 }
 function stop(){
  mute();deafen();speakers.clear()
  if(context){context.close().catch(()=>{});context=null;loaded=null}
  session()?.poke()
 }
 async function ready(){
  if(!window.AudioContext)throw Error('Audio unavailable')
  if(!context){
   context=new AudioContext({latencyHint:'interactive'})
   const ctx=context
   ctx.onstatechange=()=>{if(ctx===context&&ctx.state==='interrupted')stop()}
  }
  if(context.state!=='running')await context.resume()
 }
 async function toggleMic(){
  if(!channel)return
  if(stream||pending){mute();session().poke();return}
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)return toast('Microphone unavailable. Use a supported browser on HTTPS.')
  const key=++token
  pending=true;display()
  try{
   await ready()
   if(key!==token)return
   loaded??=context.audioWorklet.addModule(new URL('./capture.js',import.meta.url))
   await loaded
   if(key!==token)return
   const input=await navigator.mediaDevices.getUserMedia({video:false,audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   if(key!==token||document.hidden){input.getTracks().forEach(t=>t.stop());return}
   stream=input;pending=false
   stream.getAudioTracks()[0].onended=()=>{if(key===token){mute();session().poke();toast('Microphone disconnected.')}}
   source=context.createMediaStreamSource(input)
   recorder=new AudioWorkletNode(context,'park-capture',{numberOfOutputs:1,outputChannelCount:[1]})
   recorder.port.onmessage=({data})=>{
    const net=session(),ws=net?.socket
    if(key!==token||!stream||!net?.active||!net.live||ws?.readyState!==1||document.hidden||ws.bufferedAmount>4096)return
    ws.send(data);mark(me.id,180)
   }
   recorder.onprocessorerror=()=>{if(key===token){mute();session().poke();toast('Microphone stopped. Try again.')}}
   source.connect(recorder);recorder.connect(context.destination)
   display();session().poke()
  }catch(e){
   if(key!==token)return
   loaded=null;mute()
   toast(e.name==='NotAllowedError'?'Microphone permission denied. You can still listen.':'Could not start the microphone. Check your device and retry.')
  }
 }
 async function toggleSpeaker(){
  if(!channel)return
  if(listening){deafen();session().poke();return}
  const key=++listenToken
  try{
   await ready()
   if(key!==listenToken)return
   listening=true;display();session().poke()
  }catch{if(key===listenToken)toast('Could not start voice playback.')}
 }
 function receive(packet){
  if(!listening||context?.state!=='running'||document.hidden||packet.byteLength!==512)return
  const id=decoder.decode(new Uint8Array(packet,0,32))
  if(!who(id)||id===me.id||blocked.has(id)||muted.has(id))return
  const now=context.currentTime
  const p=players.get(id)||{nodes:new Set(),end:0}
  if(p.end>now+.24)return
  const buffer=context.createBuffer(1,480,12000)
  const samples=buffer.getChannelData(0),data=new Uint8Array(packet,32)
  let energy=0
  for(let i=0;i<data.length;i++){samples[i]=decode[data[i]]*.82;energy+=samples[i]*samples[i]}
  const node=context.createBufferSource()
  node.buffer=buffer;node.connect(context.destination)
  p.nodes.add(node);players.set(id,p)
  node.onended=()=>{
   node.disconnect();p.nodes.delete(node)
   if(!p.nodes.size&&players.get(id)===p)players.delete(id)
  }
  const at=p.end<now?now+.065:p.end
  node.start(at);p.end=at+buffer.duration
  if(energy/480>.004**2)mark(id,230+(at-now)*1000)
 }
 mic.onclick=$('quickMic').onclick=toggleMic
 speaker.onclick=$('quickListen').onclick=toggleSpeaker
 setInterval(()=>{if(speakers.size)refresh()},100)
 display()
 return {speaking,receive,silence,stop,
  channel(next){
   if(next===channel)return
   if(channel)stop()
   channel=next;display()
  },
  settings(ids){
   if(!channel||(!stream&&!listening))return
   return {channel,mic:!!stream,listen:listening,exclude:Array.from(new Set([...blocked,...muted])).filter(id=>ids.has(id)||name(id)).slice(0,50)}
  }}
}
