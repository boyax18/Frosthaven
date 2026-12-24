import {winterModes,grounds,reachable,throwDistance,launchBall,flight,traceBall} from './winter.js'

const $=id=>document.getElementById(id)
const set=(n,t)=>{if(n.textContent!==t)n.textContent=t}
const fmt=ms=>{const n=Math.max(0,Math.ceil(ms/1000));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
const modes=Object.fromEntries(winterModes.map(g=>[g.id,g]))
const phaseNames={lobby:'Waiting',count:'Starting',hide:'Hiding',live:'In progress',results:'Results'}
export function createGames(ctx){
 const {me,net,dialog,el,btn,toast,close,race,others}=ctx
 let match,self,summary=[],saved,watched,screenKey='',rescuing='',seenSeq=0
 const now=()=>net()?.now()||Date.now()
 const active=()=>!!match
 const watching=()=>!!(self?.found||self?.watch)
 const blind=()=>match?.phase==='hide'&&self.role==='Seeker'
 const free=()=>!active()||!watching()&&!self.down&&!self.frozen&&!blind()&&['lobby','live','hide'].includes(match.phase)
 const canThrow=()=>!active()||match.mode==='battle'&&match.phase==='live'&&free()
 const send=(type,data)=>net().game(type,{round:match?.round,rev:match?.rev,...data})
 function menu(){
  if(active()){showMatch();return}
  const p=dialog('games','Winter games')
  el(p,'p','Choose a playground. Friends can join with your room link.')
  const grid=el(p,'div','','winterGrid')
  for(const g of [...winterModes,{id:'race',name:'Ice Race',min:2,minutes:2,info:'Skate three laps, race friends or run a solo time trial.'}]){
   const b=btn(grid,'',()=>g.id==='race'?race.open():details(g),'gameCard '+g.id)
   el(b,'div','','gameArt').append(ctx.preview(g.id))
   el(b,'strong',g.name)
   el(b,'small',g.place||'Winter Circuit','placeName')
   el(b,'span',g.min+'–'+(g.id==='race'?10:20)+' players · '+g.minutes+' min')
   el(b,'small','','gameCount').dataset.mode=g.id
  }
  paintCounts()
 }
 function paintCounts(){
  for(const n of document.querySelectorAll('.gameCount')){
   const g=summary.find(k=>k.mode===n.dataset.mode)
   set(n,g?(phaseNames[g.phase]+' · '+g.count+' playing'):'Open · 0 playing')
  }
 }
 function details(g){
  const p=dialog('gameInfo',g.name)
  el(p,'div',g.place,'placeName')
  el(p,'small','','gameCount').dataset.mode=g.id
  el(p,'p',g.info)
  el(p,'p',g.min+'–20 players · '+g.minutes+' minutes · Starts when everyone is ready.')
  if(g.id==='battle')el(p,'p','Hold E or the snowball button. Move the mouse or drag to aim. Release to throw. Esc cancels.')
  const button=btn(p,'Join lobby',()=>send(button.dataset.action,{mode:g.id}),'primary')
  button.id='joinWinter';button.dataset.mode=g.id
  if(g.id!=='hide')btn(p,'Visit '+g.place+' in the park',()=>ctx.visit(g.id),'row')
  btn(p,'All games',menu,'link')
  updateJoin()
 }
 function updateJoin(){
  paintCounts()
  const b=$('joinWinter')
  if(!b)return
  const g=summary.find(k=>k.mode===b.dataset.mode)
  const watch=g&&['live','hide','count'].includes(g.phase)
  b.dataset.action=watch?'watch':'join'
  b.disabled=!!(g?.phase==='results'||!watch&&g?.count>=20)
  set(b,g?.phase==='results'?'Next round soon':watch?'Watch match':b.disabled?'Lobby full':'Join lobby')
 }
 function showMatch(){
  if(!match)return
  const g=modes[match.mode],result=match.phase==='results',waiting=match.phase==='lobby'
  const p=dialog('match',result?match.winner:g.name)
  const players=match.members.filter(q=>!q.watch)
  if(waiting){
   el(p,'small',g.place,'placeName')
   el(p,'p',g.info)
   el(p,'div',players.filter(q=>q.ready).length+' ready · '+players.length+'/20 players · Minimum '+g.min,'label')
   const list=el(p,'div','','lobbyList')
   for(const q of players)el(list,'div',q.name+(q.id===me.id?' (you)':'')+(q.ready?'  ✓ Ready':'  · Waiting'),'item')
   if(!self.watch)btn(p,self.ready?'Not ready':'Ready up',()=>send('ready',{value:!self.ready}),'primary')
   btn(p,'Explore while waiting',close,'row')
   btn(p,'Copy room invite',ctx.invite,'row')
  }else{
   if(result){
    const podium=el(p,'div','','winterPodium')
    const winners=match.results.filter(q=>match.winner==='Draw'||match.winner.startsWith(q.role))
    for(const [i,q] of winners.slice(0,3).entries())el(podium,'div',['★','✦','✧'][i]+' '+q.name)
   }else el(p,'p',g.info)
   for(const q of result?match.results:players){
    const row=el(p,'div','','winterScore')
    el(row,'b',q.name+' · '+q.role)
    const stat=match.mode==='battle'?q.hits+' hits · '+q.kills+' KOs · '+(q.shots?Math.round(q.hits/q.shots*100):0)+'% accuracy':
     match.mode==='hide'?q.role==='Seeker'?q.tags+' found':result?q.survived+'s survived':q.found?'Found':'Hiding':
      q.role==='Tagger'?q.tags+' freezes':q.saves+' rescues'+(q.frozen?' · Frozen':'')
    el(row,'span',stat)
   }
   if(result){
    if(!self.watch){
     const voted=players.filter(q=>q.again).length
     el(p,'p',voted+' / '+players.length+' want a rematch. Results stay for up to a minute.')
     btn(p,self.again?'Waiting for players':'Play again',()=>send('again'),'primary').disabled=!!self.again
    }else el(p,'p','Return to the park to join the next lobby as a player.')
   }else btn(p,'Resume',close,'primary')
  }
  btn(p,'Return to park',()=>send('leave'),'row')
 }
 $('lobbyReady').onclick=()=>{if(self)send('ready',{value:!self.ready})}
 $('lobbyInvite').onclick=ctx.invite
 $('lobbyLeave').onclick=()=>send('leave')
 function follow(){
  const options=match.members.filter(q=>q.visible&&others().has(q.id)&&(!self.found||q.role==='Seeker'))
  if(!options.some(q=>q.id===watched))watched=options[0]?.id
  return options
 }
 $('watchNext').onclick=()=>{
  const options=follow()
  watched=options[(options.findIndex(q=>q.id===watched)+1)%options.length]?.id
  ctx.refresh()
 }
 function receive(d,guests){
  summary=[...d.games||[]]
  if(d.heat)summary.push({mode:'race',phase:d.heat.start?'live':'lobby',count:d.heat.start?d.heat.grid.length:d.heat.queue.length})
  if(['games','gameInfo'].includes(ctx.panel()))updateJoin()
  const old=match,prior=self
  match=d.match
  if(match)ctx.mask(match)
  self=match?.members.find(p=>p.id===me.id)
  if(!match&&!old)return
  if(!match){
   document.body.classList.remove('inMatch','blind','observer','noThrow','frozen')
   $('matchHud').hidden=true
   ctx.restore(saved);saved=null;seenSeq=0;screenKey='';rescuing=''
   return
  }
  if(!old)saved=ctx.prepare(match.mode)
  const changed=old?.phase!==match.phase||old?.round!==match.round
  if(changed){
   ctx.stop();rescuing='';watched=null
   if(match.phase==='results')ctx.win()
   ctx.transition()
   if(match.phase==='lobby'&&old){seenSeq=0;ctx.resetChat()}
   if(match.phase!=='lobby')close()
  }
  const pos=guests.find(g=>g.id===me.id)
  if(pos&&!self.watch&&(old?.round!==match.round||old.rev!==match.rev||self.down||self.frozen)){
   ctx.place(pos,old?.round!==match.round||!!prior?.down&&!self.down)
  }
  if(!free())ctx.cancel()
  if(!changed&&self.found&&!prior?.found)close()
  document.body.classList.add('inMatch')
  document.body.classList.toggle('blind',blind())
  document.body.classList.toggle('observer',!free())
  document.body.classList.toggle('noThrow',!canThrow())
  document.body.classList.toggle('frozen',!!self.frozen)
  $('matchHud').hidden=false
  for(const e of match.feed)if(e.seq>seenSeq){
   if(e.thaw)ctx.thaw(e.thaw)
   if(e.hit&&e.by===me.id)toast('Hit!  +1')
   else if(e.hit===me.id)toast(self.down?'Knocked out!':'You were hit!')
   ctx.message(e)
  }
  seenSeq=match.seq
  const key=['lobby','results'].includes(match.phase)?JSON.stringify(match.members):match.phase
  if((changed||ctx.panel()==='match'&&screenKey!==key)&&['lobby','results'].includes(match.phase))showMatch()
  screenKey=key
  if(changed||prior?.frozen!==self.frozen||prior?.found!==self.found)ctx.refresh()
  for(const b of match.balls)if(b.who!==me.id)ctx.ball(b)
  frame()
 }
 function frame(){
  if(!match)return
  const t=now(),phase=match.phase,mode=match.mode
  const players=match.members.filter(q=>!q.watch)
  const left=phase==='count'?match.start-t:phase==='hide'?match.start+30000-t:match.end-t
  const count=Math.max(0,Math.ceil(left/1000))
  const score=mode==='battle'?'Red '+match.red+'  ·  '+match.blue+' Blue':
   mode==='hide'?players.filter(q=>q.role==='Hider'&&!q.found).length+' hiding':
    players.filter(q=>q.frozen).length+' / '+players.filter(q=>q.role==='Runner').length+' frozen'
  let status=watching()?'Watching '+(follow().find(q=>q.id===watched)?.name||'match'):self.role
  if(self.down)status='Respawn in '+Math.max(0,Math.ceil((self.down-t)/1000))
  else if(self.frozen)status='Frozen · Wait for a rescue'
  else if(self.safe>t)status+=' · Protected'
  else if(mode==='battle'&&!watching())status+='  '+ '♥'.repeat(self.hp||0)
  if(phase==='hide'&&!watching())status=blind()?'Eyes closed · '+count:'Hide now · '+count
  if(phase==='count')status=(self.role||'Spectator')+' · Starts in '+count
  const pause=['lobby','results'].includes(phase)
  if(phase!=='lobby')set($('matchScore'),pause?modes[mode].name:score+'   '+fmt(left))
  const lobby=phase==='lobby'
  $('lobbyTools').hidden=!lobby
  if(lobby){
   const g=modes[mode],n=players.length,missing=g.min-n,ready=players.filter(p=>p.ready).length
   set($('matchScore'),g.place+'  ·  '+n+'/20')
   set($('matchRole'),missing>0?'Need '+missing+' more · '+ready+' ready':ready+' of '+n+' ready')
   set($('lobbyReady'),self.ready?'Not ready':'Ready')
   if($('lobbyReady').getAttribute('aria-pressed')!==String(!!self.ready))$('lobbyReady').setAttribute('aria-pressed',String(!!self.ready))
  }else set($('matchRole'),pause?'View results · Leave':status)
  $('watchNext').hidden=!watching()||pause||!!self.found
  if(!free()||ctx.panel())rescuing=''
 }
 function target(){
  if(!free()||!match||match.phase!=='live')return
  const rescue=self.role==='Runner'
  if(!rescue&&self.role!=='Seeker')return
  const ps=[...others().values()].filter(q=>{
   const p=member(q.id)
   return p?.visible&&(rescue?p.frozen:p.role==='Hider')&&Math.hypot(q.x-me.x,q.z-me.z,q.y-me.y)<=1.72&&reachable(me,q,.055,match.mode)
  })
  return ps.sort((a,b)=>Math.hypot(a.x-me.x,a.z-me.z)-Math.hypot(b.x-me.x,b.z-me.z))[0]
 }
 function prompt(){
  const q=target(),b=$('interact')
  b.hidden=!q
  if(!q){rescuing='';return}
  if(rescuing&&rescuing!==q.id)rescuing=''
  const pct=match.rescue&&rescuing?Math.min(99,Math.floor((now()-match.rescue.at)/20))+'%':'Hold to rescue'
  set(b.lastChild,(self.role==='Runner'?pct:'Tag')+' '+q.name)
 }
 function interact(){
  const q=target()
  if(!q)return
  if(self.role==='Runner'){rescuing=q.id;net().poke()}
  else send('tag',{target:q.id})
 }
 function release(){if(rescuing){rescuing='';net().poke()}}
 function input(){
  if(!match)return
  const {x,y,z,a,move}=me
  return {round:match.round,after:seenSeq,pose:{round:match.round,rev:match.rev,x,y,z,a,move,crouch:!!me.crouch,crawl:!!me.crawl,rescue:rescuing}}
 }
 function member(id){return match?.members.find(p=>p.id===id)}
 return {menu,details:id=>details(modes[id]),showMatch,receive,frame,input,active,free,watching,canThrow,member,prompt,interact,release,send,
  follow:()=>watching()?others().get(watched):null,game:()=>match,player:()=>self,origin:()=>saved}
}

// E, mouse hold and touch drag share one charge. Only release submits a shot.
export function createThrow(ctx){
 const {me,net,toast,games}=ctx
 const button=$('throw'),bar=$('charge'),cancelZone=$('cancelThrow')
 let hold=null,next=0,particles=[],shots=[],known=new Map()
 const charging=()=>!!hold
 const power=t=>Math.min(1,Math.max(0,(t-hold.t)/1250))
 function begin(id){
  if(hold||!ctx.allowed()||!games.canThrow())return
  if(me.zone){toast('Throw snowballs outdoors.');return}
  if(performance.now()<next){toast('Snowball cooling down');return}
  hold={id,t:performance.now(),cancel:false}
  bar.hidden=false;cancelZone.hidden=id==='key'
  document.body.classList.add('charging')
  ctx.refresh()
 }
 function cancel(){
  if(!hold)return
  hold=null;bar.hidden=cancelZone.hidden=true
  document.body.classList.remove('charging')
  ctx.refresh()
 }
 function end(id){
  if(!hold||hold.id!==id)return
  const t=performance.now(),range=throwDistance(power(t)),angle=ctx.yaw()
  const ok=!hold.cancel&&ctx.allowed()&&games.canThrow()&&!me.zone
  cancel()
  if(!ok)return
  const sent=games.active()?games.send('fire',{range,angle}):ctx.emit('ball','',{range,angle})
  if(!sent)return
  next=t+715
  add(launchBall(me,angle,range,net().now(),me.id))
  ctx.animateThrow(angle)
 }
 button.onpointerdown=e=>{
  if(e.button!==0||hold)return
  e.preventDefault();begin(e.pointerId)
  if(!hold)return
  cancelZone.classList.remove('armed')
  button.setPointerCapture(e.pointerId)
  hold.x=e.clientX;hold.y=e.clientY
 }
 button.onpointermove=e=>{
  if(!hold||hold.id!==e.pointerId)return
  const r=cancelZone.getBoundingClientRect()
  hold.cancel=e.clientX>=r.left-10&&e.clientX<=r.right+10&&e.clientY>=r.top-14&&e.clientY<=r.bottom+14
  cancelZone.classList.toggle('armed',hold.cancel)
  if(!hold.cancel)ctx.look((e.clientX-hold.x)*1.8,e.clientY-hold.y)
  hold.x=e.clientX;hold.y=e.clientY
 }
 button.onpointerup=e=>end(e.pointerId)
 button.onlostpointercapture=button.onpointercancel=e=>{if(hold?.id===e.pointerId)cancel()}
 button.onclick=e=>{if(!e.detail&&!hold&&e.pointerType!=='touch'){begin('assist');end('assist')}}
 document.addEventListener('mousemove',e=>{
  if(hold?.id==='key'&&!document.pointerLockElement&&!e.buttons)ctx.look(e.movementX,e.movementY)
 })
 document.addEventListener('pointerdown',e=>{if(e.button===2&&hold){e.preventDefault();cancel()}},true)
 document.addEventListener('contextmenu',e=>{if(e.target===button||e.target===$('park'))e.preventDefault()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
 function add(b){
  if(b.key&&known.has(b.key))return
  if(b.key)known.set(b.key,b.t)
  shots.push({...b,progress:0})
  ctx.refresh()
 }
 function splash(point,t,blue=false){
  if(ctx.reduced())return
  for(let i=0;i<12;i++){
   const a=i*2.4,v=.5+Math.random()*2
   particles.push({point,t,dx:Math.sin(a)*v,dz:Math.cos(a)*v,dy:1+Math.random()*2,blue})
  }
  if(particles.length>144)particles.splice(0,particles.length-144)
 }
 function frame(t){
  const blocks=games.active()?grounds[games.game().mode].obstacles:ctx.blocks()
  const active=[],arc=[],flakes=[]
  const now=net()?.now()||Date.now()
  for(const [key,at] of known)if(now-at>5000)known.delete(key)
  const targets=shots.length?[me,...ctx.others().values()].filter(p=>!p.zone):[]
  shots=shots.filter(b=>{
   const f=Math.min(1,Math.max(b.progress,(now-b.t)/b.duration))
   const valid=games.active()?targets.filter(q=>games.member(q.id)?.visible&&games.member(q.id)?.role!==games.member(b.who)?.role&&!(games.member(q.id)?.safe>now)):targets
   const hit=traceBall(b,b.progress,f,blocks,valid)
   if(hit){
    splash(hit.point,t)
    if(!games.active()&&hit.hit===me)toast('Snowball hit!')
    return false
   }
   b.progress=f;active.push(flight(b,f));return true
  })
  particles=particles.filter(p=>{
   const dt=(t-p.t)/1000
   if(dt>.42)return false
   const [x,y,z]=p.point
   flakes.push([x+p.dx*dt,y+p.dy*dt-5*dt*dt,z+p.dz*dt,p.blue]);return true
  })
  if(hold){
   const b=launchBall(me,ctx.yaw(),throwDistance(power(t)),now,me.id)
   const hit=traceBall(b,0,1,blocks)
   const count=Math.ceil(hit.f*b.range*2)
   for(let i=1;i<=count;i++)arc.push(flight(b,i/count*hit.f))
   const [x,y,z]=hit.point
   for(let i=0;i<24;i++)arc.push([x+.32*Math.sin(i*Math.PI/12),Math.max(.15,y+.08),z+.32*Math.cos(i*Math.PI/12)])
   $('power').style.width=(100*power(t))+'%'
   set($('range'),hold.cancel?'Release to cancel':(hit.f*b.range).toFixed(1)+' m'+(hit.f<1?' · Cover':' · Release to throw'))
  }
  return {balls:active,arc,flakes}
 }
 return {charging,begin,end,cancel,frame,add,splash,animating:()=>!!(hold||shots.length||particles.length),
  clear(){cancel();shots=[];particles=[];known.clear()}}
}
