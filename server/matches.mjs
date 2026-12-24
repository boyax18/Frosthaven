import {winterModes,courts,grounds,surfaceAt,fieldClear,reachable,launchBall,traceBall} from '../public/winter.js'

// One independent lobby per game in each public or invite-only park.
function lobby(mode){
 return {mode,phase:'lobby',members:[],start:0,end:0,red:0,blue:0,balls:[],feed:[],seq:0,round:0}
}
function announce(m,text,now,extra={}){
 m.feed.push({seq:++m.seq,text,at:now,...extra})
 if(m.feed.length>64)m.feed.shift()
}
function contestants(m){return m.members.filter(p=>!p.watch)}
function assignSides(m,now){
 const players=contestants(m)
 const draw=crypto.getRandomValues(new Uint32Array(players.length))
 const order=players.map((p,i)=>[draw[i],p]).sort((a,b)=>a[0]-b[0]).map(r=>r[1])
 m.startCount=players.length;m.round=now;m.start=now+5000;m.phase='count'
 m.end=m.start+winterModes.find(k=>k.id===m.mode).minutes*60000
 for(const [i,p] of order.entries()){
  p.role=m.mode==='battle'?(i%2?'Blue':'Red'):m.mode==='hide'?(i?'Hider':'Seeker'):i<Math.ceil(order.length/5)?'Tagger':'Runner'
  p.slot=i;p.hits=p.kills=p.shots=p.saves=p.tags=0
  spawnWinter(p,now,m.mode)
 }
}
function spawnWinter(p,now,mode){
 const side=p.slot%2?1:-1,row=Math.floor(p.slot/2)
 let x=side*[6.4,5.3,7.5,6.4,5.3,7.5,6.4,5.3,7.5,4.2][row]
 let z=[12.25,12.25,12.25,13.48,13.48,13.48,11,11,11,12.25][row]
 if(p.role==='Tagger'||p.role==='Seeker'){
  x=-6.4+p.slot*1.4;z=12.25
 }else if(p.role==='Runner'||p.role==='Hider'){
  x=4.7+(p.slot-1)%3*1.25;z=11+Math.floor((p.slot-1)/3)*1.18
  if(p.slot>9){x=-4.5+(p.slot-10)%5*1.9;z=p.slot<15?16.55:18.4}
 }
 if(mode==='battle')z-=12.25
 if(mode==='freeze'){
  if(p.role==='Tagger'){x=-7;z=(p.slot-1.5)*1.9}
  else{x=5+(p.slot%4)*1.14;z=(Math.floor(p.slot/4)-2)*1.43}
 }
 Object.assign(p,{x,z,y:0,floor:0,takeoff:0,a:-Math.sign(x||1)*Math.PI/2,move:0,crouch:false,crawl:false,emote:0,hp:3,down:0,safe:0,at:now,rev:(p.rev||0)+1})
}
function stagePlayer(m,p,now){
 const used=new Set(m.members.filter(q=>q!==p&&!q.watch).map(q=>q.slot))
 let slot=0
 while(used.has(slot))slot++
 p.slot=slot
 spawnWinter(p,now,m.mode)
 // Stagger the waiting positions so late arrivals don't land on a moving guest.
 const clear=(x,z)=>fieldClear(x,z,m.mode)&&!m.members.some(q=>q!==p&&!q.watch&&Math.hypot(q.x-x,q.z-z)<.94)
 if(!clear(p.x,p.z)){
  for(let i=0;i<48;i++){
   const a=i*Math.PI/12,r=7+Math.floor(i/24)*2
   if(clear(r*Math.sin(a),r*Math.cos(a))){p.x=r*Math.sin(a);p.z=r*Math.cos(a);break}
  }
 }
}
function reopen(m,players,now){
 const next=lobby(m.mode)
 next.members=players.map(q=>({id:q.id,name:q.name,ready:false,watch:false,last:q.last,rev:q.rev}))
 Object.assign(m,next,{winner:null,results:null,finished:0})
 for(const p of m.members)stagePlayer(m,p,now)
}
function finish(m,now,winner){
 m.phase='results';m.winner=winner;m.finished=now;m.balls=[]
 m.results=contestants(m).map(p=>({
  id:p.id,name:p.name,role:p.role,hits:p.hits,kills:p.kills,shots:p.shots,tags:p.tags,saves:p.saves,
  survived:Math.max(0,Math.floor(((p.found||now)-m.start)/1000))
 })).sort((a,b)=>b.hits-a.hits||b.tags-a.tags||b.saves-a.saves||b.survived-a.survived)
 announce(m,winner,now)
}
function canReach(a,b,d=1.72,mode='freeze'){
 return Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)<=d&&reachable(a,b,.055,mode)
}
function updateBattle(m,players,now){
 for(const p of players)if(p.down&&now>=p.down){
  spawnWinter(p,now,m.mode);p.safe=now+2200
 }
 m.balls=m.balls.filter(b=>{
  const owner=players.find(p=>p.id===b.who)
  if(!owner)return false
  const f=Math.min(1,(now-b.t)/b.duration)
  if(f<=b.f)return true
  const impact=traceBall(b,b.f,f,grounds.battle.obstacles,players.filter(p=>p.role!==owner.role&&!p.down&&p.safe<=now))
  b.f=f
  if(!impact)return true
  const target=impact.hit
  if(target){
   owner.hits++;m[owner.role.toLowerCase()]++
   if(--target.hp===0){target.down=now+3000;target.move=0;owner.kills++}
   announce(m,target.down?owner.name+' knocked out '+target.name:owner.name+' hit '+target.name,now,{hit:target.id,by:owner.id})
  }
  return false
 })
}
function updateFreeze(m,players,now){
 const runners=players.filter(p=>p.role==='Runner')
 for(const p of runners){
  if(p.frozen||p.safe>now)continue
  const tagger=players.find(q=>q.role==='Tagger'&&canReach(q,p,1.12))
  if(tagger){
   tagger.tags++;p.frozen=true;p.crouch=false;p.crawl=false;p.move=0;p.y=surfaceAt(p.x,p.z,grounds.freeze.obstacles);p.floor=p.y;p.rev++;p.rescue=null
   announce(m,tagger.name+' froze '+p.name,now)
  }
 }
 for(const p of runners){
  if(!p.rescue)continue
  const q=runners.find(r=>r.id===p.rescue.id)
  if(!q?.frozen||p.frozen||now-p.rescue.last>650||!canReach(p,q)){p.rescue=null;continue}
  if(now-p.rescue.at>=2000){
   q.frozen=false;q.safe=now+3500;q.rev++;p.saves++;p.rescue=null
   announce(m,p.name+' rescued '+q.name,now,{thaw:q.id})
  }
 }
}
function advanceWinter(m,now){
 const players=contestants(m)
 if(m.phase==='lobby'){
  const min=winterModes.find(k=>k.id===m.mode).min
  if(players.length>=min&&players.every(p=>p.ready))assignSides(m,now)
  return
 }
 if(m.phase==='results'){
  if(players.length&&players.every(p=>p.again))reopen(m,players,now)
  return
 }
 if(m.phase==='count'){
  if(players.length!==m.startCount){
   reopen(m,players,now)
   announce(m,'Lineup changed. Ready up again.',now)
   return
  }
  if(now<m.start)return
  m.phase=m.mode==='hide'?'hide':'live'
 }
 if(m.phase==='hide'&&now>=m.start+30000)m.phase='live'
 const has=role=>players.some(p=>p.role===role)
 const expired=now>=m.end
 if(m.mode==='battle'){
  updateBattle(m,players,Math.min(m.end,now))
  if(!has('Red')||!has('Blue'))finish(m,now,has('Blue')?'Blue wins by default':'Red wins by default')
  else if(expired)finish(m,m.end,m.red===m.blue?'Draw':m.red>m.blue?'Red wins':'Blue wins')
 }else if(m.mode==='hide'){
  if(!has('Seeker'))finish(m,now,'Hiders win')
  else if(!players.some(p=>p.role==='Hider'&&!p.found))finish(m,now,'Seeker wins')
  else if(expired)finish(m,m.end,'Hiders win')
 }else{
  if(!expired)updateFreeze(m,players,now)
  if(!players.some(p=>p.role==='Runner'&&!p.frozen))finish(m,now,'Taggers win')
  else if(expired||!has('Tagger'))finish(m,Math.min(now,m.end),'Runners win')
 }
}
function winterMove(m,p,input,now){
 if(!input||input.round!==m.round||input.rev!==p.rev||p.watch||p.down||p.frozen||p.found)return
 if(m.phase!=='lobby'&&m.phase!=='live'&&!(m.phase==='hide'&&p.role==='Hider'))return
 const {x,z,a,y,move}=input
 if(![x,z,a,y].every(Number.isFinite))return
 // Idle guests do not need a new pose timestamp or a database write on every poll.
 const crawl=input.crawl===true&&y===(p.floor||0)
 const crouch=!crawl&&input.crouch===true&&y===(p.floor||0)
 if(crawl===!!p.crawl&&crouch===!!p.crouch&&!move&&!p.move&&!p.rescue&&!input.rescue&&x===p.x&&z===p.z&&y===p.y&&Math.abs(a-p.a)<1e-6)return
 const distance=Math.hypot(x-p.x,z-p.z)
 const dt=Math.max(0,Math.min(500,now-p.at))
 const budget=Math.min(4.9,(p.credit??.48)+dt*.0093)
 const floor=surfaceAt(x,z,grounds[m.mode].obstacles)
 const takeoff=p.y<=(p.floor||0)+.001?p.floor||0:p.takeoff||0
 if(distance>budget+.06||y<0||y>takeoff+1.06||!fieldClear(x,z,m.mode,y)||!reachable(p,{x,z,y},.2,m.mode)){
  p.rev++;p.move=0;p.at=now;return
 }
 Object.assign(p,{x,z,crouch,crawl,a:Math.atan2(Math.sin(a),Math.cos(a)),y:Math.max(y,floor),floor,takeoff,move:move===2?2:move===1?1:0,at:now,credit:Math.max(0,budget-distance)})
 if(p.role==='Runner'){
  const friend=m.members.find(q=>q.id===input.rescue&&q.frozen)
  if(!friend||!canReach(p,friend))p.rescue=null
  else if(p.rescue?.id===friend.id&&now-p.rescue.last<650)p.rescue.last=now
  else p.rescue={id:friend.id,at:now,last:now}
 }
}
function winterAction(m,p,c,now){
 if(c.type==='ready'&&m.phase==='lobby'&&!p.watch)p.ready=!!c.value
 if(c.type==='again'&&m.phase==='results'){
  if(p.watch)return 'Only players can request a rematch.'
  p.again=true
 }
 if(c.type==='chat'){
  if(c.round!==undefined&&c.round!==m.round)return 'The round changed. Check your draft.'
  const text=typeof c.text==='string'?c.text.trim().slice(0,126):''
  if(!text||now-(p.posted||0)<1000)return 'Please wait a moment.'
  p.posted=now
  if(c.team&&(m.mode!=='battle'||!p.role||p.watch))return 'Team chat is unavailable.'
  const group=p.watch||p.found?'Spectators':c.team?p.role:'Match'
  announce(m,text,now,{group,who:p.id,name:p.name,messageId:crypto.randomUUID(),key:c.key})
 }
 if(!['fire','tag'].includes(c.type))return
 if(m.phase!=='live'||p.watch||p.found||p.down||c.round!==m.round||c.rev!==p.rev)return
 if(c.type==='fire'&&m.mode==='battle'&&Number.isFinite(c.angle)){
  if(now-(p.fired||0)<650)return 'Your snowball is cooling down.'
  p.fired=now;p.shots++
  m.balls.push({...launchBall(p,c.angle,c.range,now,p.id),f:0,key:c.key})
 }
 if(c.type==='tag'&&p.role==='Seeker'){
  const h=m.members.find(q=>q.id===c.target&&q.role==='Hider'&&!q.found)
  if(!h||!canReach(p,h,1.72,'hide'))return 'Move closer to tag.'
  h.found=now;h.move=0;p.tags++;announce(m,h.name+' was found!',now)
 }
}
function winterStep(list,guests,id,request,now,heat){
 const live=new Set(guests.map(p=>p.id))
 const cmd=request?.cmd
 const valid=cmd&&typeof cmd.key==='string'&&cmd.key.length<=64&&cmd.key.length>0
 for(const m of list){
  m.members=m.members.filter(p=>live.has(p.id))
  if(!contestants(m).length)m.members=[]
  else if(m.finished&&now-m.finished>60000)reopen(m,contestants(m).filter(p=>p.again),now)
  else if(m.phase!=='lobby')advanceWinter(m,now)
 }
 list=list.filter(m=>m.members.length)
 let m=list.find(m=>m.members.some(q=>q.id===id)),error
 if(valid&&cmd.type==='leave'){
  if(m)m.members=m.members.filter(q=>q.id!==id)
  m=null
 }else if(valid&&!m&&['join','watch'].includes(cmd.type)){
  const mode=winterModes.find(k=>k.id===cmd.mode),g=guests.find(q=>q.id===id)
  if(!mode||!g)error='Unknown game.'
  else if(heat?.queue.includes(id)||heat?.grid.includes(id)&&!heat.out.includes(id))error='Leave Ice Race first.'
  else{
   let game=list.find(k=>k.mode===mode.id)
   if(!game){game=lobby(mode.id);list.push(game)}
   const watch=cmd.type==='watch'
   if(watch&&!['live','hide','count'].includes(game.phase))error='The match has not started.'
   else if(!watch&&(game.phase!=='lobby'||contestants(game).length>=20))error='The match is full or already running.'
   else{
    const joined={id,name:g.name,watch,ready:false,last:cmd.key}
    game.members.push(joined)
    if(!watch)stagePlayer(game,joined,now)
    announce(game,g.name+(watch?' is watching.':' joined.'),now)
    m=game
   }
  }
 }
 const me=m?.members.find(q=>q.id===id)
 if(me){
  winterMove(m,me,request?.pose,now)
  if(valid&&cmd.key!==me.last){
   me.last=cmd.key
   error=winterAction(m,me,cmd,now)
  }
 }
 for(const game of list)if(contestants(game).length)advanceWinter(game,now)
 list=list.filter(game=>contestants(game).length)
 return {list,error}
}
function canReadWinter(e,p){
 return !e.group||e.group==='Match'||e.group===p.role||e.group==='Spectators'&&(p.watch||p.found)
}
function winterView(list,id,guests,after,round,now){
 const games=list.map(m=>({mode:m.mode,phase:m.phase,count:contestants(m).length}))
 const m=list.find(m=>m.members.some(q=>q.id===id))
 const taken=new Set(list.flatMap(g=>g.members.map(p=>p.id)))
 if(!m){
  const outside=guests.filter(p=>!taken.has(p.id))
  const viewer=outside.find(g=>g.id===id)
  // Onlookers get only the visible court poses. No match feed, team chat or hiding places.
  if(viewer&&!viewer.zone&&viewer.z>20)for(const court of courts){
   const game=list.find(g=>g.mode===court.mode)
   if(!game||game.phase==='results'||Math.hypot(viewer.x-court.x,viewer.z-court.z)>35)continue
   for(const p of game.members){
    if(p.watch||p.down)continue
    const g=guests.find(q=>q.id===p.id)
    if(g)outside.push({...g,x:court.x+p.x,z:court.z+p.z,y:p.y,floor:p.floor||0,crouch:!!p.crouch,crawl:!!p.crawl,
     zone:0,seat:null,move:p.move||0,a:p.a,emote:p.fired+440>now?6:0,seen:p.at||g.seen})
   }
  }
  return {games,guests:outside}
 }
 const me=m.members.find(q=>q.id===id)
 const blind=m.phase==='hide'&&me.role==='Seeker'
 const playing=['lobby','count','live','hide'].includes(m.phase)
 const roster=[]
 const members=m.members.map(p=>{
  const visible=playing&&!p.watch&&!p.found&&!p.down&&(!blind||p.id===id)
  if(visible||p===me){
   const g=guests.find(q=>q.id===p.id)
   roster.push({...g,floor:p.floor||0,crouch:!!p.crouch,crawl:!!p.crawl,x:p.x??0,z:p.z??0,y:p.y??0,a:p.a??0,move:p.move||0,emote:p.fired&&p.fired+440>now?6:0,seat:null,zone:0,seen:p.at||g.seen})
  }
  return {id:p.id,name:p.name,role:p.role,watch:p.watch,ready:p.ready,again:p.again,hp:p.hp,down:p.down,safe:p.safe,frozen:p.frozen,found:p.found,visible,hits:p.hits,kills:p.kills,shots:p.shots,tags:p.tags,saves:p.saves}
 })
 const feed=m.feed.filter(e=>(m.round!==round||e.seq>after)&&canReadWinter(e,me))
 const match={mode:m.mode,phase:m.phase,round:m.round,start:m.start,end:m.end,red:m.red,blue:m.blue,balls:m.balls,results:m.results,winner:m.winner,
  members,feed,seq:m.seq,rev:me.rev,rescue:me.rescue}
 return {games,match,guests:roster}
}
export async function matchSync(sql,room,row,guests,id,request,now,heat){
 if(!row&&!request?.cmd)return {guests,games:[]}
 for(let n=0;n<24;n++){
  let {list,error}=winterStep(row?JSON.parse(row.data):[],guests,id,request,now,heat)
  const data=JSON.stringify(list)
  if(row?.data!==data){
   const changed=row?await sql('UPDATE matches SET data=?,rev=rev+1,changed=? WHERE room=? AND rev=?',data,now,room,row.rev).run():
    await sql('INSERT OR IGNORE INTO matches(room,rev,changed,data) VALUES(?,1,?,?)',room,now,data).run()
   if(!changed.meta.changes){
    row=await sql('SELECT rev,data FROM matches WHERE room=?',room).first()
    const fresh=await sql('SELECT id,nickname,state,seen FROM guests WHERE room=? AND seen>?',room,now-24000).all()
    guests=fresh.results.map(g=>({...JSON.parse(g.state),id:g.id,name:g.nickname,seen:g.seen}))
    continue
   }
  }
  if(request?.cmd?.type==='chat'&&!error){
   const m=list.find(g=>g.members.some(p=>p.id===id))
   const e=m?.feed.find(a=>a.who===id&&a.key===request.cmd.key)
   if(!e)error='Message not sent. The round changed.'
   else{
    // Record only the intended recipients. A later report cannot include another team's messages.
    const audience=m.members.filter(p=>canReadWinter(e,p)).map(p=>p.id)
    await sql('INSERT OR IGNORE INTO match_chat(id,room,who,channel,content,stamp,audience) VALUES(?,?,?,?,?,?,?)',
     e.messageId,room,id,e.group,e.text,e.at,JSON.stringify(audience)).run()
   }
  }
  return {...winterView(list,id,guests,request?.after||0,request?.round,now),error}
 }
 throw Error('Match sync conflict')
}
