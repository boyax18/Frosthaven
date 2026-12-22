import {Z,LAP,timing,skater,position,track,skate,ranking,bestLap,podiumPlace} from './track.js'
const $=id=>document.getElementById(id)
const text=(n,s)=>{if(n.textContent!==String(s))n.textContent=s}
const pad=n=>String(n).padStart(2,'0')
function clock(ms){
 const t=Math.max(0,Math.floor(ms/10))
 return pad(Math.floor(t/6000))+':'+pad(Math.floor(t/100)%60)+'.'+pad(t%100)
}
const seconds=(end,t)=>Math.max(0,Math.ceil((end-t)/1000))
const empty=()=>({queue:[],grid:[],out:[],board:[],results:[]})
const suffix=n=>n+(['','st','nd','rd'][n]||'th')
function node(root,tag,label,style){
 const n=document.createElement(tag)
 if(style)n.className=style
 if(label!=null)n.textContent=label
 root.append(n)
 return n
}
function mark(kind,opts){
 const n=document.createElementNS('http://www.w3.org/2000/svg',kind)
 for(const k in opts)n.setAttribute(k,opts[k])
 $('mini').append(n)
 return n
}
export function createRacing(ctx){
 const {me,net,travel,dialog,btn,toast,stop,control,read,save}=ctx
 let h=empty(),riders=new Map(),mode='',solo=null,watch='',current=null,view=null
 let completed=false,lastKey='',lastSign='',lastPanel='',lastCue='',lastClock=0,screen,jumpPending=false,jumpUntil=0
 let record=read('time-trial',0),beeps=read('race-audio',true),sound,returnCam
 const now=()=>net()?.now()||Date.now()
 const active=()=>!!mode
 const skating=()=>mode==='practice'||mode==='race'
 const name=id=>id===me.id?me.name:ctx.names().get(id)?.name||h.results.find(r=>r.id===id)?.name||'Guest'
 const racing=()=>h.grid.includes(me.id)&&!h.out.includes(me.id)
 const queued=()=>h.queue.indexOf(me.id)
 const hud=$('timing'),mini=$('mini'),button=$('raceButton')
 const list=()=>ranking(h.grid,riders)
 const start=()=>solo?.start||h.start
 const booth=()=>travel(-5.3,-32.25,-.092,-.14)
 function action(what){net().race(what);paint(true)}
 function unlockSound(){
  if(!beeps)return
  try{sound??=new AudioContext();sound.resume()}catch{}
 }
 function chime(hz,len=.18){
  if(!beeps||!sound)return
  const o=sound.createOscillator(),v=sound.createGain()
  o.frequency.value=hz;v.gain.value=.082;v.gain.exponentialRampToValueAtTime(.0001,sound.currentTime+len)
  o.connect(v);v.connect(sound.destination);o.start();o.stop(sound.currentTime+len)
 }
 function open(){
  if(active())return
  unlockSound()
  booth()
  screen=dialog('races','Ice Race')
  paint(true);net().poke()
 }
 function topLine(t){
  if(h.until)return 'Podium · '+seconds(h.until,t)+' s'
  if(h.start)return t<h.start?'On the grid':'Race in progress'
  if(h.lock)return 'Grid opens in '+seconds(h.lock,t)+' s'
  return h.queue.length?'Waiting for one more racer':'Registration open'
 }
 function results(root,items,limit=10){
  const box=node(root,'div',null,'resultsList')
  for(const [i,r] of items.slice(0,limit).entries()){
   const line=node(box,'div',null,r.id===me.id?'isMe':'')
   node(line,'i',r.time?suffix(i+1):'—');node(line,'span',r.name);node(line,'b',r.time?clock(r.time):'DNF')
  }
 }
 function standings(){
  const p=dialog('standings','Room records')
  if(h.results.length){node(p,'div','Latest race','label');results(p,h.results)}
  if(h.board.length){
   node(p,'div','Skater · Wins · Best lap','label')
   const holder=node(p,'div',null,'resultsList')
   for(const item of h.board){
    const row=node(holder,'div',null,item.id===me.id?'isMe':'')
    node(row,'span',item.name);node(row,'b',item.wins+'   ·   '+clock(item.lap))
   }
  }else node(p,'p','Finish a multiplayer race to set a room record.')
  node(p,'p','Room records last while each skater stays connected. Your solo best on this device is '+(record?clock(record):'still open')+'.')
  btn(p,'Back to registration',open,'row')
 }
 function paint(force=false){
  if(!net()?.active)return
  const t=now(),q=queued(),heat=!!h.start,running=heat&&!h.until
  const status=topLine(t)
  let line=q<0?'Ice Race':q>=10||heat?'Queue #'+(q+1):h.lock?'Grid in '+seconds(h.lock,t)+' s':'Queued · '+h.queue.length+'/10'
  if(q<0&&(h.lock||running))line+=running?' · Live':' · '+seconds(h.lock,t)+' s'
  text(button.querySelector('span'),line)
  const key=[h.queue,h.grid,h.out,h.start,h.until,h.results.length,h.board.length,me.id,net().command,ctx.names().size,beeps].join('|')
  if(ctx.panel()==='races'&&screen){
   if(lastPanel!==key||force){
    const before=screen.parentNode.scrollTop
    lastPanel=key;screen.replaceChildren()
    const banner=node(screen,'div',null,'heatLine')
    node(banner,'span',status,'raceStatus');node(banner,'strong',Math.min(10,h.queue.length)+' / 10')
    node(screen,'div',(heat?'Next heat':'Start list')+'  ·  3 laps','label')
    if(h.queue.length){
     const entries=node(screen,'div',null,'entryRows')
     h.queue.slice(0,10).forEach((id,i)=>{
      const row=node(entries,'div',null,id===me.id?'isMe':'')
      node(row,'i',pad(i+1));node(row,'span',name(id))
     })
    }else node(screen,'p',heat?'Be first in line for the next heat.':'Join with a friend. The 30-second timer starts when two skaters sign up.')
    if(q>=10||q>=0&&heat)node(screen,'p','You’re #'+(q+1)+' in line. The next 10 skate together.')
    else if(h.queue.length>10)node(screen,'p',h.queue.length-10+' more waiting for the next race.')
    if(!racing()||h.until){
     const label=q>=0?'Leave queue':heat||h.queue.length>=10?'Join next heat':'Join race'
     const c=btn(screen,net().command?'Updating…':label,()=>{unlockSound();action(q<0?'join':'leave')},'primary')
     c.disabled=!!net().command
    }
    const pair=node(screen,'div',null,'pair racePair')
    if(running)btn(pair,'Watch live',()=>watchRace())
    if(q<0&&!racing())btn(pair,'Solo practice',practice)
    btn(pair,'Leaderboard',standings)
    if(running){
     node(screen,'div','Follow a skater','label')
     const box=node(screen,'div',null,'opts')
     for(const id of h.grid)if(riders.has(id))btn(box,name(id),()=>watchRace(id))
    }
    if(h.until)results(screen,h.results,3)
    if(q>=0)btn(screen,'Invite friends',ctx.invite,'link')
    node(screen,'p','Hold W or push the joystick forward. Turns are assisted. Steer with A/D, hit blue arrows for speed and sprint with Shift. Brake with S or pull back. Space jumps.')
    const bell=btn(screen,'Countdown sound',()=>{beeps=!beeps;save('race-audio',beeps);if(beeps){unlockSound();chime(740)}paint(true)},'row')
    bell.setAttribute('aria-pressed',beeps)
    screen.parentNode.scrollTop=before
   }
   text(screen.querySelector('.raceStatus'),status)
  }
  if(me.z< -16&&!me.zone&&(!mode||h.until)){
   const rows=h.until?h.results.map(r=>r.name):running?list().filter(r=>r.s).map(r=>name(r.id)):h.queue.slice(0,10).map(name)
   const signKey=status+rows.join(',')
   if(lastSign!==signKey){
    lastSign=signKey
    ctx.sign(running?'ON THE ICE':h.until?'RESULTS':'ICE RACE    '+Math.min(10,h.queue.length)+' / 10',rows,status)
   }
  }
 }
 function enter(next){
  if(!mode)returnCam=ctx.view()
  ctx.prepare()
  mode=next;hud.hidden=false
  completed=false;view=current=null;lastCue='';lastKey='';lastClock=0;jumpPending=false;jumpUntil=0
  document.body.classList.add('competing')
  document.body.classList.remove('ceremony')
  document.body.classList.toggle('following',next==='watch')
  $('settle').hidden=true;$('raceCall').textContent=''
  $('changeRacer').hidden=next!=='watch'
  text($('exitRace'),next==='watch'?'Stop watching':next==='race'?'Leave race':'End practice')
  $('exitRace').disabled=false
 }
 function practice(){
  unlockSound();solo=skater(now()+timing.lights);enter('practice')
 }
 function watchRace(id){
  watch=id||list().find(r=>r.s)?.id
  if(watch)enter('watch')
 }
 function reset(){
  if(!mode)return
  solo=current=view=null;mode='';watch='';completed=false
  hud.hidden=true
  document.body.classList.remove('competing','following','ceremony')
  ctx.restore(returnCam)
  booth()
 }
 function leave(){
  if(mode==='race'&&!h.until){
   $('exitRace').disabled=true;action('quit')
  }else reset()
 }
 $('exitRace').onclick=leave
 $('changeRacer').onclick=()=>{
  const all=h.grid.filter(id=>riders.has(id))
  watch=all[(all.indexOf(watch)+1)%all.length]
 }
 button.onclick=open
 function receive(data,cmd,error){
  const wasQueued=queued()>=0
  h=data||empty();riders=new Map(h.riders||[])
  if(cmd==='join'&&!error&&queued()>=0)toast(queued()>=10||h.start?'You’re on the waiting list.':'You’re on the start list.')
  if(cmd==='leave'&&wasQueued&&!error)toast('You left the queue.')
  if(cmd==='quit'&&error)$('exitRace').disabled=false
  if(mode==='race'&&!racing()){reset();if(queued()>=0)toast('Waiting for a second skater.')}
  if(mode==='watch'&&!h.start)reset()
  if(racing()&&mode!=='race'&&!h.until){solo=null;enter('race')}
  paint()
 }
 function inputs(send=false){
  if(!skating()||now()<start()||completed)return {}
  const input=control()
  if(send&&jumpPending){jumpPending=false;input.jump=true}
  if(!send&&jumpUntil>now())input.jump=true
  return input
 }
 function jump(){
  if(!skating()||now()<start()||completed)return
  if(!solo)jumpPending=true
  jumpUntil=now()+210;net().poke()
 }
 function finish(){
  if(completed)return
  const box=$('settle')
  box.replaceChildren()
  if(solo){
   const best=solo.done&&(!record||solo.done<record)
   if(best){record=solo.done;save('time-trial',record)}
   node(box,'h2',!solo.done?'Time’s up':best?'New personal best':'Practice complete')
   if(solo.done)node(box,'div',clock(solo.done)+'   ·   Best lap '+clock(bestLap(solo)))
   node(box,'p','Personal best   '+(record?clock(record):'—'))
   btn(box,'Skate again',practice,'primary')
  }else{
   const rank=h.results.findIndex(r=>r.id===me.id&&r.time)
   node(box,'h2',rank>=0?suffix(rank+1)+' place':'Race results')
   results(box,h.results)
  }
  text($('exitRace'),'Back to arena')
  $('changeRacer').hidden=true;$('exitRace').disabled=false
  box.hidden=false;document.body.classList.add('ceremony')
  completed=true;stop()
  if(solo?solo.done:h.results.some(r=>r.time)){chime(1046,.65);ctx.celebrate()}
 }
 let dots=[]
 function map(s,order,id){
  const key=order.map(r=>r.id).join('/')+'-'+id
  if(lastKey!==key){
   lastKey=key;mini.replaceChildren();dots=[]
   for(let [width,color] of [[10,'#3a5479'],[.36,'#99bad9']])mark('rect',{x:-24,y:-12,width:48,height:24,rx:12,fill:'none',stroke:color,'stroke-width':width})
   for(let i=0;i<4;i++){
    const p=track(i*LAP/4)
    mark('path',{d:'M'+(p.x-5*Math.cos(p.yaw))+' '+(p.z-Z-5*Math.sin(p.yaw))+' l'+10*Math.cos(p.yaw)+' '+10*Math.sin(p.yaw),stroke:i?'#94effa':'white','stroke-width':i?.7:1.45})
   }
   for(const r of order)dots.push(mark('circle',{r:r.id===id?2.2:1.46,fill:r.id===id?'#ffce6b':'#fff',stroke:'#071a36','stroke-width':.65}))
   const i=order.findIndex(r=>r.id===id)
   if(i>=0)mini.append(dots[i])
  }
  order.forEach((r,i)=>{
   const v=r.id===id?s:r.s,p=track(v.d,v.l)
   dots[i].setAttribute('cx',p.x);dots[i].setAttribute('cy',p.z-Z)
  })
 }
 function frame(){
  const t=now()
  if(t-lastClock>200){lastClock=t;paint()}
  if(!active())return
  if(!solo&&h.until){
   finish()
   if(mode==='race')Object.assign(me,podiumPlace(h.results.findIndex(r=>r.id===me.id&&r.time)))
   return
  }
  if(completed)return
  const order=solo?[{id:me.id,s:solo}]:list().filter(r=>r.s)
  if(mode==='watch'&&!riders.has(watch))watch=order[0]?.id
  const id=mode==='watch'?watch:me.id
  const base=solo||riders.get(id)
  if(!base)return
  const s=solo||{...base,splits:base.splits.slice()}
  if(mode!=='watch')skate(s,inputs(),Math.min(t,solo?Infinity:s.t+340))
  current=s
  if(skating())Object.assign(me,position(s))
  if(solo&&(s.done||t>=s.start+timing.limit)){finish();return}
  if(mode==='watch')text($('changeRacer'),'Watching '+name(id)+'  ›')
  const pre=Math.ceil((start()-t)/1000)
  let cue=pre>0?String(pre):t-start()<800?'GO!':''
  if(cue&&cue!==lastCue)chime(cue==='GO!'?1046:554,cue==='GO!'?.46:.2)
  lastCue=cue
  const remaining=seconds(solo?s.start+timing.limit:h.deadline,t)
  if(s.done)cue='Finished · '+clock(s.done)
  else if(!cue&&remaining<=20)cue=remaining+' s left'
  text($('raceCall'),cue)
  const fast=s.boost>t
  text($('placeLabel'),solo?'PRACTICE':'POSITION')
  text($('place'),solo?'Solo':(order.findIndex(r=>r.id===id)+1)+' / '+order.length)
  text($('lap'),Math.min(3,Math.floor(s.gate/4)+1)+' / 3')
  text($('elapsed'),clock(s.done||t-start()))
  text($('speed'),Math.round(s.v*3.6))
  $('energy').firstElementChild.style.width=s.e+'%'
  text($('stam'),fast?'BOOST':s.tired?'RECOVER':'STAMINA')
  text($('raceHelp'),mode==='watch'?'':s.done?'Waiting for the other skaters':s.v<.2?'Hold W or push forward to skate':t-start()<6900?'Steer toward blue arrows · Shift to sprint':fast?'Speed boost':'')
  map(s,order,id)
 }
 function camera(third){
  const wide=innerWidth>=720
  if(!active())return ctx.panel()==='races'?{eye:wide?[-8.7,4.15,-26.1]:[-6.4,3.3,-22.55],yaw:0,pitch:wide?-.17:-.365,lens:1}:null
  if(!solo&&h.until)return {eye:[wide?-1.92:0,2.37,Z+6.1],yaw:0,pitch:wide?-.136:-.33,lens:wide?1.02:.89}
  if(!current)return null
  const s=current,dist=third||mode==='watch'?5.15:0
  const p=track(s.d-dist,s.l),look=track(s.d+Math.max(3,dist*.47),s.l)
  const a=Math.atan2(look.x-p.x,p.z-look.z)
  const target={eye:[p.x,dist?3.05+position(s).y*.38:1.72+position(s).y,p.z],yaw:a,pitch:dist?-.247:-.132,lens:(wide?1:.82)-s.v*.009}
  if(view&&view.dist===dist&&view.id===watch){
   const f=1-Math.exp(-Math.max(0,performance.now()-view.time)*.023)
   for(let i=0;i<3;i++)target.eye[i]=view.eye[i]+(target.eye[i]-view.eye[i])*f
   target.yaw=view.yaw+Math.atan2(Math.sin(a-view.yaw),Math.cos(a-view.yaw))*f
  }
  view={...target,time:performance.now(),dist,id:watch}
  return target
 }
 function snapshot(state){
  return solo?{...state,x:-5.3,z:-32.25,a:Math.PI,y:0,move:0,emote:0,seat:null,zone:0}:state
 }
 return {open,receive,active,jump,leave,frame,camera,snapshot,raceInput:()=>mode==='race'?inputs(true):undefined,
  watching:()=>mode==='watch',podium:()=>!!mode&&!solo&&!!h.until,trial:()=>!!solo,queued:()=>queued()>=0,unqueue:()=>action('leave')}
}
