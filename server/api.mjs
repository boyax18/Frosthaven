import {parkBounds} from '../public/bounds.js'
import {matchSync} from './matches.mjs'
import {advanceRider,raceSync} from './race.mjs'
// Shared code for the hosted Worker and the standalone Node server.
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const bad=(message,status=400)=>json({error:message},status)
const clean=(s,n)=>typeof s==='string'?Array.from(s.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/gu,' ').trim()).slice(0,n).join(''):''
const clamp=(v,a,b)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):a
const int=(v,b)=>Math.trunc(clamp(v,0,b))
const round=(v,a,b)=>Math.round(clamp(v,a,b)*100)/100
function player(q){
 const zone=int(q.zone,8),outfit=Array.isArray(q.outfit)?q.outfit:[]
 const seat=typeof q.seat==='string'&&/^[0-8]-(?:[0-9]|1[0-4])$/.test(q.seat)&&q.seat.startsWith(zone+'-')?q.seat:null
 const grounded=!seat&&!(q.y>(q.floor||0)+.001)
 return {x:round(q.x,-42,42),z:round(q.z,-72,64),a:round(q.a,-7,7),y:round(q.y,0,2.95),floor:seat?0:round(q.floor,0,round(q.y,0,2.95)),
  zone,seat,crouch:grounded&&q.crouch===true&&q.crawl!==true,crawl:grounded&&q.crawl===true,move:int(q.move,2),emote:int(q.emote,6),
  outfit:[1,5,5,6,5,5,5,5,4,3,4,8,2,5].map((limit,i)=>int(outfit[i]??(i===12?1:0),limit))}
}
const key=()=>crypto.randomUUID().replaceAll('-','')
const entrances=parkBounds.filter(b=>b[2]===3.97&&b[3]===3.49).map(([x,z,w,d,a])=>[x+5.6*Math.sin(a),z+5.6*Math.cos(a)])
const life=24000
export async function api(req,db){
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return bad('JSON POST required',405)
 if(req.headers.get('sec-fetch-site')==='cross-site')return bad('This action is only available in the park.',403)
 if(+req.headers.get('content-length')>4096)return bad('Request too large',413)
 let data
 try{data=await req.json()}catch{return bad('Invalid request')}
 if(!data||typeof data!=='object')return bad('Invalid request')
 const {room,id,token,op}=data,now=Date.now(),cutoff=now-life
 if(typeof room!=='string'||!/^([a-f0-9]{32}|plaza)$/.test(room))return bad('Invalid room')
 const sql=(s,...p)=>db.prepare(s).bind(...p)
 const snapshot=player(data.state||{})
 if(op==='join'){
  const name=clean(data.name,18)
  if(!/^[\p{L}\p{N} _.-]{1,18}$/u.test(name))return bad('Choose a nickname using letters, numbers, spaces or . - _')
  const keyId=key(),secret=key()
  let result=await db.batch([
   sql('DELETE FROM guests WHERE seen<?',cutoff),
   sql('DELETE FROM moments WHERE stamp<?',now-86400000),
   sql('DELETE FROM feedback WHERE stamp<?',now-2592000000),
   sql('INSERT OR IGNORE INTO guests(id,secret,room,nickname,state,seen) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM guests WHERE room=?)<50',keyId,secret,room,name,JSON.stringify({...snapshot,seat:null}),now,room),
   sql('SELECT id,state FROM guests WHERE room=?',room),
   sql('SELECT COALESCE(MAX(seq),0) AS last FROM moments WHERE room=? AND stamp<?',room,now-7000),
   sql('DELETE FROM races WHERE changed<?',now-86400000),
   sql('DELETE FROM matches WHERE changed<?',now-86400000),
   sql('DELETE FROM match_chat WHERE stamp<?',now-86400000)
  ])
  if(!result[3].meta.changes)return bad(result[4].results.length>=50?'This room is full. Start a private room.':'Nickname in use. Try another.',409)
  const group=result[4].results
  let slot=group.length-1
  const others=group.filter(g=>g.id!==keyId).map(g=>JSON.parse(g.state))
  for(let j=0;j<50;j++){
   const i=(group.length-1+j)%50,x=[0,1.16,-1.16,2.32,-2.32][i%5],z=10.86+Math.floor(i/5)*1.045
   if(!others.some(p=>!p.zone&&Math.hypot(p.x-x,p.z-z)<.85)){slot=i;break}
  }
  return json({id:keyId,token:secret,now,last:result[5].results[0].last,name,slot})
 }
 if(typeof id!=='string'||typeof token!=='string')return bad('Session expired',401)
 if(op==='leave'){
  await sql('DELETE FROM guests WHERE id=? AND secret=? AND room=?',id,token,room).run()
  return json({ok:true})
 }
 if(op!=='sync')return bad('Unknown action')
 const msg=data.msg
 const me=await sql('SELECT nickname,posted,seen,state,(SELECT data FROM matches WHERE matches.room=guests.room) AS games,(SELECT data FROM races WHERE races.room=guests.room) AS race FROM guests WHERE room=? AND id=? AND secret=? AND seen>?',room,id,token,cutoff).first()
 if(!me)return bad('Session expired',401)
 if(now-me.seen<95&&(!msg||msg.kind==='door'))return bad('Please slow down',429)
 const inMatch=me.games&&JSON.parse(me.games).some(m=>m.members.some(p=>p.id===id))
 let error='',queries=[]
 if(msg&&typeof msg==='object'){
  let body=clean(msg.text,126),kind=msg.kind
  if(inMatch&&kind!=='report')error='Use match chat while playing.'
  else if(kind==='door'){
   const cabin=msg.cabin,entry=entrances[cabin-1]
   if(!Number.isInteger(cabin)||!entry||typeof msg.open!=='boolean'||
     (snapshot.zone?snapshot.zone!==cabin||Math.hypot(snapshot.x,snapshot.z-3.17)>1.8:
     Math.hypot(snapshot.x-entry[0],snapshot.z-entry[1])>2.6))error='Move closer to the door.'
   else queries.push(sql("INSERT INTO moments(room,who,nickname,kind,content,stamp) VALUES (?,?,?,'door',?,?)",room,id,me.nickname,JSON.stringify([cabin,msg.open]),now))
  }
  else if(now-me.posted<(kind==='ball'?650:1100))error='Give it a moment before sending again.'
  else if(['chat','wish','gift','ball','build','decor','switch','tree','report'].includes(kind)){
   if(kind==='ball')body=JSON.stringify([snapshot.x,snapshot.z,clamp(msg.angle,-7,7),snapshot.zone,Number.isFinite(msg.range)?round(msg.range,3,20):12,snapshot.y,snapshot.crouch,snapshot.crawl])
   if(kind==='build')body='snow'
   if(kind==='tree')body='glow'
   if(kind==='decor'||kind==='switch')body=JSON.stringify([snapshot.zone,int(msg.choice,3)])
   if(kind==='gift'||kind==='report'){
    let target=await sql('SELECT nickname FROM guests WHERE room=? AND id=? AND id<>? AND seen>?',room,clean(msg.to,32),id,cutoff).first()
    if(!target)error='That guest has left.'
    else if(kind==='gift')body=JSON.stringify([msg.to,int(msg.choice,3)])
    else{
     const selected=clean(msg.messageId,40)
     let logs
     if(inMatch||selected){
      logs=await sql(`SELECT id,channel,content,stamp FROM match_chat
       WHERE room=? AND who=? AND stamp>? AND EXISTS (SELECT 1 FROM json_each(audience) WHERE value=?)
       ORDER BY (id=?) DESC,stamp DESC LIMIT 5`,room,msg.to,now-86400000,id,selected).all()
     }else{
      logs=await sql("SELECT content FROM moments WHERE room=? AND who=? AND kind='chat' ORDER BY (seq=?) DESC,seq DESC LIMIT 5",room,msg.to,int(msg.parkSeq,Number.MAX_SAFE_INTEGER)).all()
     }
     queries.push(sql("INSERT OR IGNORE INTO feedback(reporter,subject,nickname,reason,recent,stamp) VALUES(?,?,?,?,?,?)",id,msg.to,target.nickname,body,JSON.stringify(logs.results),now))
    }
   }
   if(!error&&body){
    if(kind!=='report')queries.push(sql('INSERT INTO moments(room,who,nickname,kind,content,stamp) VALUES (?,?,?,?,?,?)',room,id,me.nickname,kind,body,now))
    queries.push(sql('UPDATE guests SET posted=? WHERE id=?',now,id))
   }
  }else error='Unknown action.'
 }
 advanceRider(me.race,JSON.parse(me.state),id,data.skate,now,snapshot)
 const write=me.state!==JSON.stringify(snapshot)||now-me.seen>4200||msg
 if(write&&snapshot.seat)queries.push(sql('UPDATE guests SET seat=NULL WHERE room=? AND seat=? AND seen<=?',room,snapshot.seat,cutoff))
 if(write)queries.push(sql('UPDATE OR IGNORE guests SET state=?,seat=?,seen=? WHERE id=? AND secret=? AND seen=?',JSON.stringify(snapshot),snapshot.seat,now,id,token,me.seen))
 queries.push(sql('SELECT rev,data FROM matches WHERE room=?',room))
 queries.push(sql('SELECT rev,data FROM races WHERE room=?',room))
 queries.push(sql('SELECT id,nickname,state,seen FROM guests WHERE room=? AND seen>? ORDER BY id LIMIT 50',room,cutoff))
 queries.push(sql('SELECT * FROM moments WHERE room=? AND seq>? AND stamp>? ORDER BY seq LIMIT 64',room,int(data.last,Number.MAX_SAFE_INTEGER),now-60000))
 if(data.first)queries.push(sql("SELECT * FROM moments WHERE room=? AND kind IN ('wish','decor','build','switch') AND stamp>? ORDER BY seq DESC LIMIT 100",room,now-86400000))
 if(data.first)queries.push(sql("SELECT * FROM moments WHERE seq IN (SELECT MAX(seq) FROM moments WHERE room=? AND kind='door' AND stamp>? GROUP BY json_extract(content,'$[0]'))",room,now-86400000))
 let result=await db.batch(queries),doors=data.first?result.pop().results:[]
 let shared=data.first?[...result.pop().results.reverse(),...doors]:[]
 let events=result.pop().results,guests=result.pop().results.map(g=>({...JSON.parse(g.state),id:g.id,name:g.nickname,seen:g.seen}))
 const heat=result.pop().results[0],matches=result.pop().results[0]
 const race=await raceSync(sql,room,heat,guests,id,inMatch?undefined:data.race,now,cutoff)
 const play=await matchSync(sql,room,matches,guests,id,data.game,now,race.heat)
 guests=play.guests
 // Send a compact numeric pose, with a small outfit code and the identity on each snapshot.
 const players=data.compact?guests.map(p=>[p.id,p.name,p.zone,p.x,p.y,p.z,p.a,p.move,p.emote,p.seat,p.outfit.join(''),p.seen,p.crawl?2:+!!p.crouch,p.floor||0]):guests
 return json({now,games:play.games,match:play.match,guests:players,events,shared,heat:race.heat,error:play.error||error||race.error,occupied:!!write&&!!snapshot.seat&&!result.pop().meta.changes})
}
