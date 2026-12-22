import {timing,skater,position,skate,ranking,bestLap,podiumPlace} from '../public/track.js'

function newRace(){return {queue:[],lock:0,start:0,grid:[],out:[],until:0,results:[],board:[]}}
function rider(h,g){
 const i=h.grid.indexOf(g.id)
 if(i<0||h.out.includes(g.id))return null
 return g.skate?.start===h.start?g.skate:skater(h.start,i,h.grid.length)
}
export function advanceRider(row,prior,id,input,now,snapshot){
 if(!row)return
 const h=JSON.parse(row)
 if(!h.start||h.until)return
 const s=rider(h,{id,skate:prior.skate})
 if(s)Object.assign(snapshot,position(skate(s,input,Math.min(h.deadline,now))),{skate:s})
}
function riderMap(h,guests){
 const map=new Map()
 for(const g of guests){const s=rider(h,g);if(s)map.set(g.id,s)}
 return map
}
function stepHeat(h,guests,id,cmd,now){
 const live=new Set(guests.map(p=>p.id))
 h.queue=h.queue.filter(k=>live.has(k))
 h.board=h.board.filter(r=>live.has(r.id))
 if(h.until&&now>=h.until)Object.assign(h,{start:0,grid:[],out:[],until:0,deadline:0})
 if(h.start&&!h.until){
  for(const k of h.grid)if((!live.has(k)||cmd==='quit'&&k===id)&&!h.out.includes(k))h.out.push(k)
  if(now<h.start&&h.grid.length-h.out.length<2){
   h.queue=[...h.grid.filter(k=>!h.out.includes(k)),...h.queue]
   Object.assign(h,{grid:[],out:[],start:0,deadline:0})
  }
 }
 if(cmd==='leave')h.queue=h.queue.filter(k=>k!==id)
 if(!h.start){
  if(h.queue.length<2)h.lock=0
  if(h.lock&&now>=h.lock){
   h.grid=h.queue.splice(0,10)
   h.start=h.lock+timing.lights;h.deadline=h.start+timing.limit;h.lock=0;h.results=[]
  }
 }
 if(cmd==='join'&&!h.queue.includes(id)&&live.has(id)&&(!h.grid.includes(id)||h.out.includes(id)||h.until))h.queue.push(id)
 if(!h.start&&h.queue.length>=2&&!h.lock)h.lock=now+timing.wait
 if(h.start&&!h.until&&now>=h.start){
  const order=ranking(h.grid,riderMap(h,guests))
  if(order[0]?.s?.done)h.deadline=Math.min(h.deadline,h.start+order[0].s.done+timing.grace)
  if(now>=h.deadline||order.every(r=>!r.s||r.s.done)){
   h.until=now+timing.podium
   h.results=order.map(({id,s})=>({id,name:guests.find(g=>g.id===id)?.name||'Left park',time:s?.done||0,lap:s?.done?bestLap(s):0}))
   for(const [i,row] of h.results.entries()){
    if(!row.time)continue
    let score=h.board.find(r=>r.id===row.id)
    if(!score){score={id:row.id,name:row.name,wins:0,lap:row.lap};h.board.push(score)}
    if(i===0)score.wins++
    score.lap=Math.min(score.lap,row.lap)
   }
   h.board.sort((a,b)=>b.wins-a.wins||a.lap-b.lap)
  }
 }
}
// Room changes are conditional on the revision read with the roster. Racing
// inputs only update the individual guest, keeping busy heats independent.
export async function raceSync(sql,room,row,guests,id,command,now,cutoff){
 if(!row&&command!=='join')return {}
 let h
 for(let i=0;i<24;i++){
  h=row?JSON.parse(row.data):newRace()
  stepHeat(h,guests,id,command,now)
  const serialized=JSON.stringify(h)
  if(row?.data===serialized)break
  const result=row?await sql('UPDATE races SET data=?,rev=rev+1,changed=? WHERE room=? AND rev=?',serialized,now,room,row.rev).run():
   await sql('INSERT OR IGNORE INTO races(room,rev,changed,data) VALUES(?,1,?,?)',room,now,serialized).run()
  if(result.meta.changes)break
  if(i===23)return {error:'Registration is busy. Try again.'}
  row=await sql('SELECT rev,data FROM races WHERE room=?',room).first()
  const fresh=await sql('SELECT id,nickname,state,seen FROM guests WHERE room=? AND seen>?',room,cutoff).all()
  guests.splice(0,guests.length,...fresh.results.map(g=>({...JSON.parse(g.state),id:g.id,name:g.nickname,seen:g.seen})))
 }
 const riders=riderMap(h,guests)
 for(const g of guests){
  delete g.skate
  if(!riders.has(g.id))continue
  const rank=h.results.findIndex(r=>r.id===g.id&&r.time)
  Object.assign(g,h.until?podiumPlace(rank):position(riders.get(g.id)))
 }
 return {heat:{...h,riders:Array.from(riders)}}
}
