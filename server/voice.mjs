// Transport is the already authenticated room socket. Audio is never written to
// SQLite or included in a state snapshot. A channel change requires fresh opt-in.
export function voiceState(ws,state,request){
 const m=state.match,h=state.heat
 const self=m?.members.find(p=>p.id===ws.guest)
 const racing=h?.grid.includes(ws.guest)&&!h.out.includes(ws.guest)&&!h.until
 const channel=m?(self?.watch||self?.found?m.mode+'-spectators':m.mode):racing?'race':'park'
 state.voiceRoom=channel
 const opts=request?.channel===channel?request:null
 ws.voice={channel,at:Date.now(),send:opts?.mic===true,listen:opts?.listen===true,
  exclude:new Set(Array.isArray(opts?.exclude)?opts.exclude.slice(0,50):[])}
}
// 40 ms of mono 12 kHz logarithmic PCM. A small burst allowance accommodates
// scheduling jitter. Drop delayed speech before it can stall movement updates.
export function relayVoice(ws,peers,data,now=Date.now()){
 const v=ws.voice
 if(!v?.send||!peers||data.byteLength!==480||now-v.at>3500)return
 ws.credit=Math.min(5,(ws.credit??5)+(now-(ws.voiceAt??now))/40)
 ws.voiceAt=now
 if(ws.credit<1)return
 ws.credit--
 let packet
 for(const peer of peers){
  const to=peer.voice
  if(!to?.listen||to.channel!==v.channel||peer.guest===ws.guest||now-to.at>3500||
    peer.readyState!==1||peer.bufferedAmount>8192||v.exclude.has(peer.guest)||to.exclude.has(ws.guest))continue
  // Limit simultaneous streams per listener, even in a crowded park.
  const active=peer.speaking??=new Map()
  for(const [id,until] of active)if(until<now)active.delete(id)
  if(active.size>=4&&!active.has(ws.guest))continue
  active.set(ws.guest,now+180)
  if(!packet)packet=Buffer.concat([Buffer.from(ws.guest,'ascii'),Buffer.from(data)])
  peer.send(packet)
 }
}
