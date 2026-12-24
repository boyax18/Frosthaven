import {createGames,createThrow} from './games.js'
import {launchBall,fieldClear,grounds,surfaceAt,courts,southPath} from './winter.js'
import {defaults as presets,restored,faceNames,stature} from './identity.js'
import {createRacing} from './racing.js'
import {scoreboard} from './arena.js'
import {previewPose,updatePose,onRink,receivePose,advancePose} from './motion.js'
import {orbit,ease} from './camera.js'
import './icons.js'
import {createVoice} from './voice.js'
import {ParkSession} from './network.js'
import {build,liveMesh,palette,cabinObstacles,cabinSeats,cabinPoint,bootHeight} from './world.js'
import {paintSign,hitsSign,present,message,qrLabel} from './gifts.js'
import {renderer} from './renderer.js'
const $=s=>document.getElementById(s),canvas=$('park'),sky=$('sky'),flakes=$('flakes')
const {cos,sin,PI,max,min,hypot}=Math,T=2*PI,clamp=(x,a,b)=>max(a,min(b,x))
const skyCtx=sky.getContext('2d',{willReadFrequently:true}),fx=flakes.getContext('2d')
let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let engine,world,W,H,fxW,fxH,F,ratio=1,cam=[0,1.72,16.9],yaw=0,pitch=.238,lens=1,rot=[0,1,0,1],dirty=true,snow=!reduced,locked=false
let pulse=new Set(),keys=new Set(),walkX=0,walkY=0,drag=null,padID=null,last=0,phase=0,still=0,clearHint=0
const stars=Array.from({length:4900},()=>{
 let a=Math.random()*T,h=Math.random()*1.51
 return [sin(a)*cos(h),sin(h),cos(a)*cos(h),.2+Math.random()**5*1.37]
})
function project(x,y,z,f,w,h){
 const [s,c,sp,cp]=rot
 let d=x*s+z*c,q=d*cp+y*sp
 if(q<.01)return null
 let k=f/q
 return [w/2+(x*c-z*s)*k,h/2-(y*cp-d*sp)*k,k]
}
function disc(c,x,y,r,col){c.beginPath();c.fillStyle=col;c.arc(x,y,r,0,T);c.fill()}
function skyPaint(heading=yaw){
 let c=skyCtx,hor=H/2+F*Math.tan(shownPitch)
 let g=c.createLinearGradient(0,hor-F*.95,0,hor+.02*F)
 for(let [p,k] of [[0,'#01061a'],[.34,'#05102a'],[.67,'#102957'],[.9,'#37609b'],[1,'#7590b1']])g.addColorStop(p,k)
 c.fillStyle=g;c.fillRect(0,0,W,H)
 // The northern sky has curtains of green light.
 const now=reduced?0:performance.now()/1000
 let dir=Math.cos(heading-2.95)
 if(dir>.16){
  c.save();c.globalCompositeOperation='lighter'
  for(let j=0;j<2;j++)for(let x=0;x<W;x+=5){
   let a=x/W*7+heading*2
   let y=hor-F*(.43+.054*sin(a*1.24+j+now*.13)+.02*sin(a*2.85)+j*.09)
   let band=c.createLinearGradient(0,y-F*.31,0,y+F*.043)
   band.addColorStop(0,'#10ffff00');band.addColorStop(.85,j?'#777aff48':'#32fbac50');band.addColorStop(1,'#27ffde00')
   c.globalAlpha=dir*(.54+.29*cos(a*18+now))
   c.fillStyle=band;c.fillRect(x,y-F*.31,5,.36*F)
  }
  c.restore()
 }
 for(let j=0;j<15;j++){
  let a=j*2.39+now*.002,pt=project(sin(a),.255+.059*sin(j),cos(a),F,W,H)
  if(!pt||pt[2]>F*2)continue
  c.save();c.translate(pt[0],pt[1]);c.scale(1,.17)
  let r=F*.24,fog=c.createRadialGradient(0,0,0,0,0,r)
  fog.addColorStop(0,'#c8dcff17');fog.addColorStop(1,'#c8dcff00');disc(c,0,0,r,fog);c.restore()
 }
 for(let [x,y,z,r] of stars){
  let p=project(x,y,z,F,W,H)
  if(!p||p[0]<0||p[0]>W||p[1]<0||p[1]>H)continue
  c.globalAlpha=.31+r*.31
  disc(c,p[0],p[1],r*H/1100,'#dfedff')
 }
 c.globalAlpha=1
 let p=project(.51,.565,1,F,W,H)
 if(p){
  let [x,y,k]=p,r=k*.039
  g=c.createRadialGradient(x,y,r*.8,x,y,r*7.7)
  g.addColorStop(0,'#e7f6ff92');g.addColorStop(.14,'#9fd8ff38');g.addColorStop(1,'#7abdff00')
  disc(c,x,y,r*7.7,g)
  g=c.createRadialGradient(x-r*.33,y-r*.35,.1,x,y,r)
  g.addColorStop(0,'#ffffeb');g.addColorStop(.81,'#e6f4ff');g.addColorStop(1,'#cfdefa')
  disc(c,x,y,r,g)
  for(let i=0;i<113;i++){let a=sin(i*2.4)*r*.79;disc(c,x+sin(i*13.5)*a,y+cos(i*13.5)*a,r*(.087+.068*sin(i*3.3)),'#7592bb19')}
 }
}
function focal(w,h){
 const space=(!showcase()&&third)?(me.zone?.67:boom?.arm<3.15?.76+.24*clamp((boom.arm-1.45)/1.7,0,1):1):1
 // Allow room for both hands on narrow screens when looking down.
 const down=third||showcase()?0:clamp((-shownPitch-.44)/.78,0,1)
 const spread=.76+.33*(me.motion?.crawl||0)
 return Math.min(h*.913,w*(1.71-spread*down))*lens*space
}
let particles=Array.from({length:4900},()=>[Math.random()*36,Math.random()*18,Math.random()*36,.5+Math.random(),Math.random()*T])
const wrap=(n,m)=>n-m*Math.floor(n/m)-m*.5
function snowfall(dt,time){
 fx.clearRect(0,0,fxW,fxH)
 if(!snow||me.zone&&!showcase()||showcase()&&portraitView)return
 let f=focal(fxW,fxH)
 const count=quality==='Auto'&&(!engine.gpu||adaptive<.9)?1200:profiles[quality][2]
 for(let i=0;i<count;i++){
  const p=particles[i]
  p[1]-=dt*p[3]*.83;p[0]+=dt*(.15+.24*sin(time*.0004+p[4]))
  let x=wrap(p[0]-cam[0],36),y=wrap(p[1]-cam[1],18),z=wrap(p[2]+cam[2],36)
  if(y+cam[1]<.04)continue
  let v=project(x,y,z,f,fxW,fxH)
  if(!v||v[0]<0||v[1]<0||v[0]>fxW||v[1]>fxH)continue
  let r=clamp(v[2]*.009*p[3],.4,7)
  fx.globalAlpha=clamp(.72-r*.065,.14,.72)
  disc(fx,v[0],v[1],r,'#f7fcff')
 }
 fx.globalAlpha=1
}
// A small music box with a soft pad beneath the bell melody.
let audio,master,beatTimer,playing=false
function play(){
 if(!audio){
  audio=new AudioContext()
  master=audio.createGain();master.connect(audio.destination)
 }
 audio.resume()
 master.gain.cancelScheduledValues(audio.currentTime)
 master.gain.setTargetAtTime(.18,audio.currentTime,.08)
 let tone=(note,time,vol,len)=>{
  let o=audio.createOscillator(),env=audio.createGain()
  o.frequency.value=440*2**((note-69)/12)
  env.gain.setValueAtTime(.0001,time)
  env.gain.exponentialRampToValueAtTime(vol,time+.014)
  env.gain.exponentialRampToValueAtTime(.0001,time+len)
  o.connect(env);env.connect(master);o.start(time);o.stop(time+len+.03)
 }
 const notes=[76,79,83,81,79,74,72,76,79,83,84,83,81,76,79,74,71,74,79,78,74,71,67,0,76,79,83,86,84,83,81,79,76,74,72,76,74,76,78,81,83,78,79,0,74,71,67,0]
 let i=0,when=audio.currentTime+.05
 function schedule(){
  if(when<audio.currentTime)when=audio.currentTime+.05
  while(when<audio.currentTime+.45){
   let p=i%notes.length,n=notes[p]
   if(p%6===0){let root=[48,48,45,43,52,48,50,43][p/6];tone(root,when,.25,3.9);tone(root+7,when+.4,.1,3.4)}
   if(n){tone(n,when,.28,2.3);tone(n+12,when,.07,1.05);tone(n+19,when,.025,.55)}
   when+=.39;i++
  }
 }
 schedule();beatTimer=setInterval(schedule,240)
}
$('music').onclick=()=>{
 playing=!playing
 if(playing)play()
 else{clearInterval(beatTimer);master.gain.setTargetAtTime(0,audio.currentTime,.06)}
 $('music').setAttribute('aria-pressed',playing)
 $('music').querySelector('span').textContent=playing?'Music on':'Music off'
}
const body=document.body, read=(key,d)=>{try{return JSON.parse(localStorage.getItem('ever-'+key))??d}catch{return d}}
const save=(key,d)=>{try{localStorage.setItem('ever-'+key,JSON.stringify(d))}catch{}}
const abs=Math.abs,angle=a=>Math.atan2(sin(a),cos(a))
let playingPark=false,panel='',tab=0,third=true,photo=false,sprint=false,draft,turntable=0,jumpV=0,dist=clamp(+read("distance",5.5),2.5,8)
let sensitivity=read('sensitivity',1),room=/^#room=[a-f0-9]{32}$/.test(location.hash)?location.hash.slice(6):'plaza'
let targetYaw=0,targetPitch=.16,boom,shownPitch=pitch,orbitMoving=false
let shoulder=0,hand=read('hand',1)===-1?-1:1,quality=read('quality','Auto'),metrics=!!read('metrics',false)
let fps=0,windowStart=0,frames=0,adaptive=1,lastRender=0
const profiles={Low:[.68,.49,1200,2],Auto:[1.16,.78,3200,4],High:[1.48,1,4900,6]}
if(!Object.hasOwn(profiles,quality))quality='Auto'
function switchCharacter(outfit,id){
 const next=presets[id].slice()
 next[12]=outfit[12]
 return next
}
const me={name:'',id:'',x:0,y:0,z:12.85,a:PI,move:0,emote:0,zone:0,seat:null,outfit:restored(read('outfit',null))}
let others=new Map(),notes=[],wishes=[],gifts=read('gifts',[]),muted=new Set(),blocked=new Set(),talking=new Map(),found=new Set(read('found',[])),buildCount=0
let homes=Array.from({length:9},(_,id)=>({style:id%4,on:true,open:false,swing:0,seq:0})),recent='',seatOrigin=null,emoteEnd=0,boost=0,action=null,edit=false,selectedPlayer='',lastEvent=0,treeUntil=0,fireworks=[],lastSec=-1
let noticeTimer
function toast(s){$('notice').textContent=s;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',3100)}
function state(){if(games.active()&&games.origin())return games.origin().pose;let {x,y,z,a,move,seat,emote,zone,outfit,crouch,crawl,floor}=me;return race.snapshot({x,y,z,a,move,seat,emote,zone,outfit,crouch,crawl,floor})}
// Blocked players remain anonymous physical participants in a match.
function guestPose(p){
 if(games.active()){
  p={...p,playground:me.playground}
  if(blocked.has(p.id))Object.assign(p,{name:'Player',outfit:presets[0].slice(),emote:0})
 }
 const old=others.get(p.id),prev=old?.target
 const q=receivePose(old,p,performance.now())
 if(old!==q||prev.floor!==p.floor||prev.crouch!==p.crouch||prev.crawl!==p.crawl||prev.name!==p.name||prev.x!==p.x||prev.z!==p.z||prev.y!==p.y||prev.a!==p.a||prev.move!==p.move||prev.emote!==p.emote||p.outfit.some((n,i)=>n!==prev.outfit[i]))dirty=true
 return q
}
function streamedPose(p){
 if(others.has(p.id)&&(games.active()||!blocked.has(p.id)))others.set(p.id,guestPose(p))
}
function guests(list){
 let next=new Map()
 for(let p of list){
  if(p.id===me.id||blocked.has(p.id)&&!games.active())continue
  next.set(p.id,guestPose(p))
 }
 if(others.size!==next.size||[...others.keys()].some(id=>!next.has(id))){dirty=true;if(panel==='people')setTimeout(()=>{if(panel==='people')people()},0)}
 others=next
 const n=games.game()?.members.filter(q=>!q.watch).length??1+others.size
 $('count').textContent=String(n)
}
function event(e){
 let {who,nickname,kind,content,stamp}=e
 if(kind==='door'){
  const [id,open]=JSON.parse(content),home=homes[id]
  if(home&&e.seq>home.seq){home.seq=e.seq;home.open=open;dirty=true}
  return
 }
 if(blocked.has(who)||muted.has(who)&&['chat','wish'].includes(kind))return
 let age=(net.now()-stamp)/1000
 if(games.active()&&['chat','ball','gift'].includes(kind))return
 if(kind==='chat'){
  if(age<8)talking.set(who,{text:content,until:stamp+8000})
  log(nickname,content,who,stamp,'',{parkSeq:e.seq})
 }else if(kind==='wish'){
  wishes.push({name:nickname,text:content});if(wishes.length>30)wishes.shift()
  if(age<6)toast(nickname+' left a wish on the tree.')
 }else if(kind==='gift'&&age<10){
  let [to,n]=JSON.parse(content)
  if(to===me.id){let gift=['a gold star','a Christmas stocking','a teddy bear','a box of chocolates'][n];gifts.push(nickname+' gave you '+gift);gifts=gifts.slice(-25);save('gifts',gifts);toast(gifts.at(-1))}
  if(who===me.id)toast('Gift delivered!')
 }else if(kind==='ball'&&age<2){
  const [x,z,a,zone,range,y=0,crouch=false,crawl=false]=JSON.parse(content)
  if(zone===me.zone&&who!==me.id)snowballs.add(launchBall({x,z,y,crouch,crawl},a,range,stamp,who))
 }else if(kind==='build'){buildCount++;if(age<4)toast(nickname+' helped with the snowman!')}
 else if(kind==='tree'&&age<10){treeUntil=performance.now()+10000-age*1000;burst()}
 else if(kind==='decor'||kind==='switch'){
  let [zone,n]=JSON.parse(content)
  if(kind==='decor')homes[zone].style=n;else homes[zone].on=!!n
 }
 dirty=true
}
let net
const voice=createVoice({me,toast,session:()=>net,muted,blocked,
 name:id=>games.member(id)?.name||others.get(id)?.name,
 publicPark:()=>room==='plaza'})
function makeSession(){
 return new ParkSession({room,voice,state,gameInput:games.input,onGame:games.receive,onSent:chatAck,raceInput:race.raceInput,onRace:race.receive,onRenew:id=>{me.id=id},onEvent:event,onPlayers:guests,onPose:streamedPose,onError:toast,onBusy:()=>{stand();toast('That seat is taken.')},onStatus:s=>$('net').textContent=s})
}
function emit(kind,text='',more={}){
 if(!net?.active)return
 if(Date.now()-lastEvent<(kind==='ball'?715:1190)){toast('Wait a moment before sending again.');return false}
 if(!net.send({kind,text,...more})){toast('Please wait for the previous action.');return false}
 lastEvent=Date.now();return true
}
function randomName(){
 const choose=a=>a[Math.floor(Math.random()*a.length)]
 $('nick').value=choose(['Cocoa','Winter','Pine','Jolly','Merry','Snow','Star','Frost'])+choose(['Fox','Bun','Owl','Bear','Jay','Elf','Lynx'])+Math.floor(Math.random()*99)
}
$('random').onclick=randomName
$('nick').value=read('name','')
function displayRoom(){
 $('roomTitle').lastChild.textContent=room==='plaza'?'PUBLIC PARK':'PRIVATE ROOM'
 $('private').lastChild.textContent=room==='plaza'?'Create private room':'Back to public park'
}
$('private').onclick=()=>{
 room=room==='plaza'?Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join(''):'plaza'
 history.replaceState(null,'',location.pathname+(room==='plaza'?'':'#room='+room))
 displayRoom();$('warning').textContent=room==='plaza'?'':'Join to copy your room link.'
}
displayRoom()
function showSwatches(){
 for(let [i,b] of Array.from($('gender').children).entries())b.setAttribute('aria-pressed',me.outfit[0]===i)
 $('swatches').replaceChildren()
 for(let i of [4,5,7]){let b=document.createElement('b');b.style.background=palette[i][me.outfit[i]];$('swatches').append(b)}
 dirty=true
}
for(let [i,b] of Array.from($('gender').children).entries())b.onclick=()=>{if(me.outfit[0]!==i)me.outfit=switchCharacter(me.outfit,i);showSwatches()}
showSwatches()
$('entry').onsubmit=async e=>{
 e.preventDefault();if(!engine||playingPark)return
 $('directRace').disabled=$('join').disabled=true;$('join').textContent='Joining…';$('warning').textContent=''
 try{
  net=makeSession()
  let slot=await net.join($('nick').value.trim())
  me.name=net.name;me.id=net.id;save('name',me.name);save('outfit',me.outfit)
  setPreview(0);frameFace(false);playingPark=true;body.className='playing';home(slot)
  if(e.submitter===$('directRace'))games.menu()
  else toast(room==='plaza'?'Welcome, '+me.name+'! Drag to look around.':'Private room ready. Use Players to invite friends.')
 }catch(e){$('warning').textContent=e.code?e.message:'Connection unavailable. Please retry.'}
 finally{$('directRace').disabled=$('join').disabled=false;$('join').textContent='Enter park'}
}
window.addEventListener('pagehide',()=>net?.leave())
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)voice.stop();else net?.poke()})
function showcase(){return !playingPark||panel==='dress'}
function stop(){
 snowballs.cancel();games.release()
 me.move=0;vx=vz=0;keys.clear();pulse.clear();walkX=walkY=0;drag=null;padID=null;$('stick').style.transform=''
}
function unlock(){if(document.pointerLockElement)document.exitPointerLock();stop()}
const gamePanels=['games','gameInfo','match','races','standings']
let interactionPanel=false
function togglePanel(ids,open){
 return ()=>ids.includes(panel)?close():open()
}
function close(){
 interactionPanel=false
 // Hand keyboard control back immediately, even before the next frame
 // removes the hidden panel's input or button from the focus order.
 if(playingPark&&(panel||!$('chatbox').hidden))canvas.focus({preventScroll:true})
 if(panel==='dress'){turntable=0;frameFace(false);if(playingPark)setPreview(0);if(savedView)[yaw,pitch,lens,targetYaw,targetPitch]=savedView}
 $('dialog').classList.remove('giftDialog')
 panel='';$('dialog').hidden=true;body.classList.remove('dressing');$('chatbox').hidden=true;body.classList.remove('typing');$('say').blur()
 dirty=true
}
function dialog(id,title){
 unlock();close();panel=id;$('dialog').hidden=false;$('dialog').classList.toggle('closet',id==='dress')
 $('title').textContent=title;$('content').replaceChildren();$('dialog').scrollTop=0
 return $('content')
}
function el(parent,tag,text='',css=''){
 let n=document.createElement(tag);n.textContent=text;n.className=css;parent.append(n);return n
}
const btn=(p,t,fn,css='')=>{let b=el(p,'button',t,css);b.onclick=fn;b.type='button';return b}
let previewAction=0,previewStart=0,portraitView=false,backgroundKey='',defocused=null
function frameFace(enabled){
 portraitView=enabled
 $('portrait').setAttribute('aria-pressed',enabled)
 dirty=true
}
$('portrait').onclick=()=>frameFace(!portraitView)
function setPreview(n){
 previewAction=n;previewStart=performance.now()
 Array.from($('actions').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===n))
 dirty=true
}
Array.from($('actions').children).forEach((b,i)=>b.onclick=()=>setPreview(i))
$('rotate').onclick=()=>{turntable+=PI/2;dirty=true}
let savedView,variants
function wardrobe(){
 if(playingPark&&games.active())return
 savedView=[yaw,pitch,lens,targetYaw,targetPitch]
 draft=me.outfit.slice();variants=[];tab=0
 dialog('dress','Character studio');body.classList.add('dressing');frameFace(true);turntable=0;setPreview(0);drawWardrobe()
}
// Looks change clothing only. Character, hair and skin are independent.
const looks=[
 ['Holly',0,0,0,0,0,0,0],['Snowdrop',5,1,5,5,2,1,0],
 ['Evergreen',1,2,2,1,4,2,1],['Alpine',2,0,1,0,0,0,4],
 ['Plum',4,2,5,5,2,2,2],['Gingerbread',3,3,0,2,1,1,0]
]
function illustrate(b,[name,coat,,,scarf,,cut]){
 const k=palette[4][coat],trim=palette[7][scarf]
 // Hand-drawn jacket swatches, from the same palette as the mesh.
 const stitching=[
  '<path d="M15 17h18M15 23h18M15 29h18M24 11v25" stroke="#162035" stroke-opacity=".39"/>',
  '<path d="m16 8 8 12 8-12M20 24v1m8-1v1m-8 5v1m8-1v1" stroke="#ffe0a3" stroke-width="2.4"/>',
  '<path d="M15 15h18m-18 16h18M24 18v10m-5-5h10m-8.5-3.5 7 7m-7 0 7-7" stroke="#fff1d7" stroke-width="2"/>'
 ][cut]
 b.insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 48 42" aria-hidden="true" fill="none" stroke="none">
 <path fill="${k}" d="M17 6 9 9 2 29l8 3 5-12-2 17q11 2 22 0l-2-17 5 12 8-3-7-20-8-3Z"/>
 <path d="m15 13-3 10 3-4-2 18h3Zm18 0 3 10-3-4 2 18h-3Z" fill="#040e23" opacity=".25"/>
 <path d="m4 28 5 2m30 0 5-2m-28 8h16" stroke="${trim}" stroke-width="4"/>
 ${stitching}<path d="M17 6q7 4 14 0" stroke="${trim}" stroke-width="6"/></svg>`)
}
function drawWardrobe(focus='',reset=false){
 const p=$('content'),scroll=p.querySelector('.items')?.scrollTop||0;p.replaceChildren()
 const bar=el(p,'div','','opts tabs')
 ;['Avatar','Hair','Looks','Clothes','Extras'].forEach((v,i)=>{
  const b=btn(bar,v,()=>{tab=i;frameFace(i<2);drawWardrobe(v,true)})
  b.setAttribute('aria-pressed',i===tab)
 })
 const list=el(p,'div','','items')
 if(tab===2){
  const grid=el(list,'div','','looks')
  for(const look of looks){
   const [name,...set]=look
   const b=btn(grid,name,()=>{draft.splice(4,7,...set);drawWardrobe(name)})
   b.setAttribute('aria-pressed',set.every((n,i)=>n===draft[i+4]))
   illustrate(b,look)
  }
 }
 for(let i of [[0,12,11,13,1],[3,2,8],[],[9,4,5,6],[8,10,7]][tab]){
  if(i===13&&draft[11]===8)continue
  const label=['Character','Skin tone','Hair color','Hairstyle','Top color','Pants','Boots','Scarf & accents','Headwear','Top','Accessory','Face','Body type','Eye color'][i]
  const title=el(list,'div',label,'label line')
  if(i===11){
   const preset=draft[0]?'Thea look':'Theo look'
   btn(title,preset,()=>{
    draft=switchCharacter(draft,draft[0])
    turntable=0;setPreview(0);frameFace(true);drawWardrobe(preset)
   },'preset')
  }
  const choices=i===11?faceNames[draft[0]]:palette[i]
  const colors=choices[0].startsWith('#'),opts=el(list,'div','',i===11?'faceGrid':colors?'chips':'opts')
  choices.forEach((v,j)=>{
   const name=i===13?['Blue','Brown','Green','Dark brown','Hazel','Gray'][j]+' eyes':colors?label+' '+(j+1):v
   const item=btn(opts,colors?'':v,()=>{
    if(i===0&&j!==draft[0]){
     variants[draft[0]]=draft
     const size=draft[12]
     draft=variants[j]||switchCharacter(draft,j)
     draft[12]=size;turntable=0
    }else draft[i]=j
    if(i===3&&draft[8]<2)draft[8]=3
    if(i===12)frameFace(false)
    else if(tab<2)frameFace(true)
    drawWardrobe(name)
   })
   if(i===11){
    const face=document.createElement('canvas');face.width=face.height=120
    face.setAttribute('aria-hidden','true');item.prepend(face)
   }
   if(colors){item.style.background=v;item.setAttribute('aria-label',name);item.title=name}
   item.setAttribute('aria-pressed',j===draft[i])
  })
 }
 btn(p,'Save avatar',()=>{me.outfit=draft;save('outfit',draft);showSwatches();close();net?.poke()},'primary')
 if(!reset)list.scrollTop=scroll
 if(focus)Array.from(p.querySelectorAll('button')).find(b=>(b.getAttribute('aria-label')||b.textContent.trim())===focus)?.focus({preventScroll:true})
 dirty=true
}
// Use the same animated mesh and materials for the face picker. Never render
// a thumbnail between creating the scene mesh and drawing its shared buffer.
let faceKey='',portraits=[]
const iconBg=new Uint32Array(120*120).fill(0xff362112)
function paintIcons(){
 const targets=document.querySelectorAll('.faceGrid canvas')
 if(!targets.length||targets[0].dataset.ready)return
 const key=[0,1,2,3,12,13].map(k=>draft[k]).join('')
 if(key!==faceKey){portraits=[];faceKey=key}
 const size=120,eye=[0,1.665*stature(draft)-draft[0]*.018,.96]
 targets.forEach((target,index)=>{
  if(!portraits[index]){
   const outfit=draft.slice();outfit[8]=3;outfit[11]=index
   const mesh=liveMesh([{x:0,y:0,z:0,a:0,zone:0,outfit}],{zone:0,preview:true,portrait:true,icon:true,eye,balls:[]},.35)
   engine.draw(size,size,340,eye,[0,1,0,1],true,mesh,true,new Uint8Array(iconBg.buffer))
   target.getContext('2d').drawImage(engine.surface,0,engine.gpu?canvas.height-size:0,size,size,0,0,size,size)
   portraits[index]=target
  }else target.getContext('2d').drawImage(portraits[index],0,0)
  target.dataset.ready='yes'
 })
}
$('dress').onclick=$('outfit').onclick=wardrobe
$('close').onclick=close
function options(){
 const p=dialog('settings','Settings')
 function choose(title,values,current,select){
  el(p,'div',title,'label')
  const list=el(p,'div','','opts')
  for(const option of values){
   const b=btn(list,option,()=>{select(option);for(let n of list.children)n.setAttribute('aria-pressed',n===b)})
   b.setAttribute('aria-pressed',option===current)
  }
 }
 if(playingPark){
  choose('Camera view',['Third person','Shoulder','First person'],modeName(),v=>{camera(v);options()})
  if(shoulder)btn(p,hand>0?'Switch to left shoulder':'Switch to right shoulder',()=>{swap();options()},'row')
  if(third){
   let l=el(p,'label','Camera distance · '+dist.toFixed(1)+' m'),r=el(p,'input')
   r.type='range';r.min=2.5;r.max=8;r.step=.1;r.value=dist;r.id='distance';l.htmlFor='distance'
   r.oninput=()=>{zoom(+r.value);l.textContent='Camera distance · '+dist.toFixed(1)+' m'}
  }
 }
 let label=el(p,'label','Look sensitivity · '+sensitivity.toFixed(1)+'×'),range=el(p,'input')
 range.type='range';range.id='sensitivity';label.htmlFor=range.id;range.min=.2;range.max=3;range.step=.1;range.value=sensitivity
 range.oninput=()=>{sensitivity=+range.value;save('sensitivity',sensitivity);label.textContent='Look sensitivity · '+sensitivity.toFixed(1)+'×'}
 choose('Graphics quality',['Low','Auto','High'],quality,v=>{quality=v;adaptive=1;save('quality',v);dirty=true})
 const stats=btn(p,'Show FPS and ping',()=>{metrics=!metrics;save('metrics',metrics);$('meter').hidden=!metrics;stats.setAttribute('aria-pressed',metrics)},'row')
 stats.setAttribute('aria-pressed',metrics)
 if(playingPark){
  if(!games.active())btn(p,'Back to entrance',()=>{home();close()},'row')
  btn(p,'Chat history',historyView,'row')
  btn(p,'Leave park',()=>{net.leave();location.reload()},'row')
 }
 if(!games.active())btn(p,'Controls & activities',guide,'row')
 el(p,'p','Your nickname and messages are visible to others in this room. Avoid sharing personal information.')
}
$('settings').onclick=togglePanel(['settings'],options)
function people(){
 const game=games.game()
 const players=game?game.members.filter(q=>!q.watch):[me,...others.values()]
 const p=dialog('people','Players · '+players.length+(game?'/20':'/50'))
 if(game)el(p,'p',game.members.length-players.length+' watching')
 el(p,'p',room==='plaza'?'Public park · Everyone with this link joins here.':'Private room · Only share this link with friends.')
 btn(p,'Copy invite link',async()=>{
  try{await navigator.clipboard.writeText(location.href);toast('Room link copied')}
  catch{let field=el(p,'input');field.readOnly=true;field.value=location.href;field.select()}
 },'primary')
 el(p,'div',me.name+'  ·  You','item')
 const roster=el(p,'div','','roster')
 for(const g of [...(game?game.members:others.values())].sort((a,b)=>a.name.localeCompare(b.name))){
  if(g.id===me.id)continue
  if(blocked.has(g.id)){el(roster,'div','Blocked player','item');continue}
  btn(roster,g.name+(g.watch?' · Watching':'')+(muted.has(g.id)?'  ·  Muted':'')+'  ›',()=>profile(g),'row')
 }
 if(players.length===1)el(p,'p','Invite someone to join you.')
 btn(p,'Chat history',historyView,'row')
 if(blocked.size)btn(p,'Unblock all ('+blocked.size+')',()=>{blocked.clear();net.poke();people()},'row')
 if(gifts.length){el(p,'div','Your gifts','label');for(let g of gifts.slice(-6).reverse())el(p,'p',g)}
}
function profile(g,message){
 let p=dialog('profile',g.name)
 if(!games.active())btn(p,'Give a gift',()=>{
  let w=dialog('gift','Gift for '+g.name)
  ;['Gold star','Christmas stocking','Teddy bear','Chocolate box'].forEach((v,i)=>btn(w,v,()=>{if(emit('gift','',{to:g.id,choice:i}))close()},'row'))
 },'primary')
 btn(p,muted.has(g.id)?'Unmute':'Mute chat and voice',()=>{if(muted.has(g.id))muted.delete(g.id);else muted.add(g.id);talking.delete(g.id);voice.silence(g.id);net.poke();people()},'row')
 btn(p,'Block for this visit',()=>{blocked.add(g.id);others.delete(g.id);talking.delete(g.id);voice.silence(g.id);net.poke();dirty=true;people()},'row')
 btn(p,'Report player',()=>{
  let w=dialog('report','Report '+g.name);el(w,'p','Includes up to five recent messages visible to you for the park owner to review.')
  for(let v of ['Harassment','Spam','Inappropriate content'])btn(w,v,()=>{if(emit('report',v,{to:g.id,messageId:message?.messageId,parkSeq:message?.parkSeq})){muted.add(g.id);talking.delete(g.id);voice.silence(g.id);net.poke();close()}},'row')
 },'row')
 btn(p,'Back to players',people,'link')
}
let unread=0,teamChat=false,draftSerial=0,pendingChat=null,sendAt=0,sendTimer
const drafts=['',''],unsent=['','']
const submitChat=$('chatbox').querySelector('button[type=submit]')
function chatControls(){
 clearTimeout(sendTimer)
 const wait=Math.max(0,sendAt-Date.now())
 submitChat.disabled=!!pendingChat||wait>0
 submitChat.textContent=pendingChat?'Sending…':wait?Math.ceil(wait/1000)+'s':'Send'
 $('retryChat').hidden=!unsent[+teamChat]
 if(wait)sendTimer=setTimeout(chatControls,Math.min(wait+5,1000))
}
function chatAck(item,ok){
 if(!pendingChat||pendingChat.id!==item.draftId)return
 const {text,channel}=pendingChat
 pendingChat=null
 if(ok)sendAt=Date.now()+(item.kind?1190:1020)
 else{
  if(channel===+teamChat&&!$('say').value)$('say').value=text
  else unsent[channel]=text
 }
 chatControls()
}
$('retryChat').onclick=()=>{
 const i=+teamChat
 ;[$('say').value,unsent[i]]=[unsent[i],$('say').value]
 chatControls();$('say').focus()
}
function resetChat(){
 drafts.fill('');unsent.fill('');pendingChat=null;sendAt=0;chatControls()
 notes=[];talking.clear();unread=0;teamChat=false
 $('unread').hidden=true;$('searchChat').value=$('say').value=''
 $('chatLog').replaceChildren()
}
function log(name,text,id,at=Date.now(),group='',extra={}){
 notes.push({name,text,id,at,group,...extra})
 if(notes.length>250)notes.shift()
 if(!$('chatbox').hidden)paintChat()
 else if(id&&id!==me.id){
  $('unread').hidden=false;$('unread').textContent=String(++unread)
 }
}
function paintChat(force=false){
 const list=$('chatLog'),bottom=force||list.scrollHeight-list.scrollTop-list.clientHeight<18
 const query=$('searchChat').value.toLowerCase(),offset=list.scrollTop
 const filtered=notes.filter(n=>(teamChat?n.group===games.player()?.role:n.group!=='Red'&&n.group!=='Blue')&&!blocked.has(n.id)&&!muted.has(n.id)&&(n.name+' '+n.text).toLowerCase().includes(query))
 list.replaceChildren()
 for(const n of filtered.slice($('searchChat').hidden?-5:0)){
  const row=el(list,'div','',n.id===me.id?'mine':n.id?'':'system')
  const player=others.get(n.id)||games.member(n.id)
  if(player&&n.id!==me.id)btn(row,n.name,()=>profile(player,n),'speaker')
  else el(row,'b',n.name)
  el(row,'time',(n.group?n.group+' · ':'')+new Date(n.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))
  el(row,'div',n.text)
 }
 if(!filtered.length)el(list,'div',query?'No matching messages.':'No messages yet.','system')
 list.scrollTop=bottom?list.scrollHeight:offset
 $('latest').hidden=bottom
}
function historyView(){chat(true)}
function chat(expanded=false){
 if(race.active())return
 unlock();close();body.classList.add('typing');$('chatbox').hidden=false
 $('unread').hidden=true;unread=0
 const team=games.game()?.mode==='battle'&&games.player()?.role&&!games.watching()
 if(!team&&teamChat){teamChat=false;$('say').value=drafts[0]}
 chatControls()
 $('scope').hidden=!team
 $('scope').setAttribute('aria-pressed',teamChat)
 $('chatTitle').textContent=teamChat?'Team chat':games.watching()?'Spectators':games.active()?'Match chat':'Park chat'
 $('say').placeholder=teamChat?'Message your team…':games.active()?'Write a message…':'Say something to the park…'
 $('searchChat').hidden=expanded!==true;$('searchChat').value=''
 $('expandChat').textContent=expanded===true?'Recent':'History'
 paintChat(true);$(expanded===true?'searchChat':'say').focus()
}
$('talk').onclick=()=>chat();$('people').onclick=togglePanel(['people'],people);$('cancel').onclick=close
$('scope').onclick=()=>{
 drafts[+teamChat]=$('say').value;teamChat=!teamChat;$('say').value=drafts[+teamChat];chat()
}
$('expandChat').onclick=()=>chat($('searchChat').hidden)
$('searchChat').oninput=()=>paintChat(true)
$('latest').onclick=()=>paintChat(true)
$('chatLog').onscroll=()=>{const l=$('chatLog');$('latest').hidden=l.scrollTop+l.clientHeight>=l.scrollHeight-18}
$('chatbox').onsubmit=e=>{e.preventDefault();sendChat()}
function sendChat(dismiss=false){
 const text=$('say').value.trim()
 if(!text||pendingChat||Date.now()<sendAt)return
 const draftId=++draftSerial
 if(games.active()?games.send('chat',{text,team:teamChat,draftId}):emit('chat',text,{draftId})){
  pendingChat={id:draftId,text,channel:+teamChat}
  drafts[+teamChat]='';chatControls()
  $('say').value='';$('searchChat').value=''
  if(dismiss)close()
  else {paintChat(true);$('say').focus()}
 }else if(games.active())toast('Please wait. Your draft is saved.')
}
function emotes(){
 let p=dialog('emotes','Emotes')
 ;['Wave','Dance','Clap','Laugh','Bow'].forEach((v,i)=>btn(p,v,()=>{if(me.crawl)setStance();me.emote=i+1;emoteEnd=performance.now()+3800;me.a=angle(-yaw);close();net.poke()},'row'))
}
$('emote').onclick=togglePanel(['emotes'],emotes)
function travel(x,z,face,elevation=.02){
 if(games.active())return
 stand();close();stop();setStance()
 Object.assign(me,{x,z,zone:0,a:angle(PI-face),seat:null,y:0,floor:0,move:0,emote:0})
 aim(face,elevation);lens=1;vx=vz=jumpV=0;dirty=true;net.poke()
}
function guide(){
 if(games.active())return
 const p=dialog('guide','Explore Everglow')
 if(playingPark){
  for(const c of courts)btn(p,c.title+' · '+c.place,()=>visitCourt(c.mode),'row')
  btn(p,'Ice Race · Winter Circuit',race.open,'primary')
  el(p,'div','Jump to a landmark','label')
  let bar=el(p,'div','','opts')
  for(let [label,x,z,a] of [['Tree',0,6.5,0],['Bench',-5,4.52,PI],['Cabin',0,19.72,PI],['Ice rink',0,-15,0],['Market',-12,2.5,PI],['Snowman',-6,-1.69,0]])btn(bar,label,()=>travel(x,z,a))
 }
 for(let [heading,desc] of [
 ['Town square','Approach the tree to hang a wish or start a shared light show. Use E or tap the prompt.'],
 ['Cabins & benches','Press E or tap Open door, then walk through. Use the same control to close it from either side. Sit by the fire, switch the lights or change the cabin colors.'],
 ['South boardwalks','Follow the lit paths beside Cabin 5 to Twin Forts and Aurora Run. Walk through a gate to look around, or use the game prompt to join.'],
 ['Jumping','Jump toward low, flat surfaces like benches, tables or crates. Release movement to land, then walk or jump again.'],
 ['Ice Race','Take the boardwalk beyond the frozen pond or open Games to register for a three-lap race.'],
 ['Frozen pond','Head straight past the tree from the entrance. Step onto the ice to glide.'],
 ['Market','Take the left path for hot cocoa and festive outfits. Look for a snowman to build near the tree.'],
 ['Treasure hunt',found.size+' / 5 violet presents found. Look along paths and near the forest.'],
 ['Voice chat','Open Chat to turn your mic and speakers on or off separately. Voice is shared with everyone listening in the displayed channel, including both teams. A moving wave means someone is speaking.'],
 ['Controls','WASD to walk, Shift to run, C to duck, V to crawl, repeat either to stand, Space to jump. Hold Shift while crouched to sneak faster. Drag to look or click to capture the mouse. Scroll or use + and − for distance. Z switches first and third person. X enters shoulder view and swaps sides.'],
 ['With friends','Enter opens chat. Press Enter again to send and close, or to close an empty chat. R toggles Games and B toggles Emotes. E uses the nearby prompt and closes the panel it opens. Hold Q to aim a snowball. You can also hold and drag the snowball button. Release to throw. Open Players to invite, give gifts or manage chat. P takes you to photo mode.']
 ]){el(p,'div',heading,'label');el(p,'p',desc)}
 el(p,'p','Shared fireworks every midnight in Manila. Christmas in '+countdown()+'.')
}
$('guide').onclick=togglePanel(['guide'],guide)
function countdown(){
 let now=Date.now()+8*3600000,yr=new Date(now).getUTCFullYear(),day=Date.UTC(yr,11,25)
 if(day<=now)day=Date.UTC(yr+1,11,25)
 let d=(day-now)/3600000
 return Math.floor(d/24)+'d '+Math.floor(d%24)+'h '+Math.floor(d*60%60)+'m'
}
function treeMenu(){
 let p=dialog('tree','The wishing tree')
 el(p,'p','Christmas in '+countdown()+' · Manila')
 let wrap=el(p,'form','','field'),input=el(wrap,'input')
 input.placeholder='Write a Christmas wish';input.maxLength=90;input.required=true
 el(wrap,'button','Hang').type='submit'
 wrap.onsubmit=e=>{e.preventDefault();if(input.value.trim()&&emit('wish',input.value.trim()))close()}
 btn(p,'Start a light show',()=>{if(emit('tree'))close()},'primary')
 let list=el(p,'div','','history')
 for(let n of wishes.slice(-10).reverse())el(list,'p',n.name+' · '+n.text)
 el(p,'p','Wishes are shared with this room for 24 hours.')
}
function photoMode(){
 if(panel)close()
 unlock();if(!photo)voice.stop();photo=!photo;body.classList.toggle('photography',photo);$('photoTools').hidden=!photo
}
$('photo').onclick=$('endphoto').onclick=photoMode
$('snap').onclick=()=>{
 const out=document.createElement('canvas');out.width=W;out.height=H
 const c=out.getContext('2d')
 for(let layer of [sky,canvas,flakes])c.drawImage(layer,0,0,W,H)
 out.toBlob(blob=>{let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Everglow.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)})
}
function home(slot=0){
 if(games.active())return
 setStance()
 Object.assign(me,{x:[0,1.16,-1.16,2.32,-2.32][slot%5],z:10.86+Math.floor(slot/5)*1.045,y:0,floor:0,move:0,a:PI,zone:0,seat:null,emote:0})
 aim(0,.16);lens=1;jumpV=0;dirty=true;stop();net?.poke()
}
function aim(a,b){yaw=targetYaw=a;pitch=targetPitch=b;boom=null}
function modeName(){return !third?'First person':shoulder?'Shoulder':'Third person'}
function updateMode(){
 $('viewName').textContent=modeName()
 $('view').setAttribute('aria-label','Camera view · '+modeName())
 $('view').title='Change camera view (Z) · Shoulder (X)'
}
function camera(mode=third?'First person':'Third person'){
 third=mode!=='First person';shoulder=mode==='Shoulder'?hand:0
 targetPitch=clamp(targetPitch,-.78,.36);lens=1
 if(!third||!boom?.arm)boom=null
 dirty=true;updateMode()
 toast(mode+(shoulder?(hand===1?' · Right':' · Left'):''))
}
$('view').onclick=()=>camera(!third?'Third person':shoulder?'First person':'Shoulder')
function swap(){hand=-hand;save('hand',hand);camera('Shoulder')}
updateMode()
function zoom(value){dist=clamp(value,2.5,8);save('distance',dist);dirty=true}
function stand(){
 if(me.seat&&seatOrigin){[me.x,me.z]=seatOrigin}
 me.seat=null;seatOrigin=null;dirty=true;net?.poke()
}
function setStance(mode=''){
 for(const id of ['crouch','crawl']){
  me[id]=mode===id
  $(id).setAttribute('aria-pressed',String(me[id]))
  $(id).textContent=me[id]?'Stand':id==='crawl'?'Crawl':'Duck'
 }
 dirty=true
}
function toggleStance(mode){
 if(!games.free()||race.active()||me.y>(me.floor||0)+.001||jumpV||panel||!$('chatbox').hidden)return
 if(me.seat)stand()
 setStance(me[mode]?'':mode);me.emote=0;net.poke()
}
for(const id of ['crouch','crawl'])$(id).onclick=()=>toggleStance(id)
function jump(){
 if(!games.free())return
 if(race.active()){race.jump();return}
 if(me.seat){stand();return}
 if(me.y<=(me.floor||0)+.001&&!jumpV){setStance();jumpV=5.72;me.emote=0;me.y+=.01;dirty=true;net.poke()}
}
let doorAt=0
function toggleDoor(d){
 if(performance.now()<doorAt)return
 const open=!homes[d.id].open
 if(net.send({kind:'door',cabin:d.id,open}))doorAt=performance.now()+380
 else toast('Wait for the previous action.')
}
function doorLabel(d){return (homes[d.id].open?'Close door':'Open door')+' · Cabin '+d.id}
function crossing(){
 if(me.inField||me.seat||me.y>.05||jumpV||race.active())return false
 if(me.zone){
  const h=homes[me.zone]
  if(h.open&&h.swing>.8&&abs(me.x)<.56&&me.z>=2.82&&vz>.1){portal(world.doors[me.zone-1],false);return true}
 }else for(const d of world.doors){
  const h=homes[d.id]
  if(!h.open||h.swing<.8)continue
  const sx=sin(d.a),cz=cos(d.a),dx=me.x-d.x,dz=me.z-d.z
  if(abs(dx*cz-dz*sx)<.58&&dx*sx+dz*cz<=-1.48&&dx*sx+dz*cz>=-1.91&&vx*sx+vz*cz<-.1){
   portal(d,true);return true
  }
 }
 return false
}
function portal(d,enter){
 stand();setStance();me.emote=0;me.y=0;me.floor=0;jumpV=0
 if(enter){me.zone=d.id;me.x=0;me.z=1.95;me.a=PI;aim(0,-.11);toast('Pine cabin '+d.id+' · Approach a seat or the fire.')}
 else{me.zone=0;me.x=d.x;me.z=d.z;me.a=d.a;aim(PI-d.a,.025);me.a=d.a;toast('Back outside')}
 dirty=true;stop();net.poke()
}
const race=createRacing({me,net:()=>net,names:()=>others,panel:()=>panel,dialog,btn,toast,travel,stop,read,save,invite:people,
 sign:(...args)=>{scoreboard(world.board,...args);engine.updateBoard(world.board);dirty=true},
 prepare:()=>{
  if(photo)photoMode()
  close();unlock();stand();setStance();me.zone=0;me.emote=0;boost=0;jumpV=0;sprint=false;me.y=0;me.floor=0
  $('sprint').setAttribute('aria-pressed',false)
  clearTimeout(noticeTimer);$('notice').textContent='';dirty=true
 },
 celebrate:()=>{if(!reduced){treeUntil=performance.now()+6200;burst();burst()}},
 view:()=>[third,shoulder,targetYaw,targetPitch,lens],
 restore:v=>{
  if(v){third=v[0];shoulder=v[1];aim(v[2],v[3]);lens=v[4];updateMode()}
  sprint=false;$('sprint').setAttribute('aria-pressed',false);dirty=true
 },
 control:()=>{
  let k=key=>Number(keys.has(key)||pulse.has(key))
  return {f:k('KeyW')+k('ArrowUp')-k('KeyS')-k('ArrowDown')-walkY,
   r:k('KeyD')+k('ArrowRight')-k('KeyA')-k('ArrowLeft')+walkX,
   fast:!!(sprint||k('ShiftLeft')||k('ShiftRight'))}
 }
})
function winterPreview(mode){
 const art=document.createElementNS('http://www.w3.org/2000/svg','svg')
 art.setAttribute('viewBox','0 0 160 64')
 art.setAttribute('aria-hidden','true')
 const marks={
  battle:'<path fill="#ff6576" d="M27 11h28l-9 9 9 10H27z"/><path fill="#55baff" d="M133 11h-28l9 9-9 10h28z"/><path d="M27 11v43m106-43v43M42 42Q77 1 118 40" stroke="white" fill="none" stroke-dasharray="4 2"/><circle cx="80" cy="22" r="9" fill="white"/>',
  hide:'<path d="M41 5L18 52h46zM115 3L94 48h44z" fill="#15665e"/><path d="M41 5L30 27l11-5 11 5zM115 3l-11 24 11-5 11 5z" fill="white"/><path d="M63 50V37a17 17 0 0 1 34 0v13z" fill="#e64958"/><circle cx="74" cy="38" r="3" fill="white"/><circle cx="86" cy="38" r="3" fill="white"/>',
  freeze:'<g stroke="#e8fcff" stroke-width="3" fill="none">'+[0,60,120,180,240,300].map(a=>'<path transform="rotate('+a+' 80 30)" d="M80 30V6m-7 5 7 7 7-7"/>').join('')+'</g>',
  race:'<ellipse cx="80" cy="41" rx="52" ry="13" fill="none" stroke="#a5e2ff" stroke-width="9"/><path fill="#ffda8a" d="M72 4h30l-10 8 10 8H72z"/><path stroke="white" stroke-width="3" d="M72 4v37"/>'
 }
 art.innerHTML='<path fill="#07192da6" d="M0 48 42 15l24 18L98 8l62 41v15H0z"/>'+marks[mode]+'<path fill="#d6ecff" d="M0 46q57 12 91 6t69-5v17H0z"/>'
 return art
}
async function inviteRoom(){
 try{await navigator.clipboard.writeText(location.href);toast('Room link copied · Choose the same game after joining.')}
 catch{if(!panel)games.showMatch();const f=el($('content'),'input');f.value=location.href;f.readOnly=true;f.select()}
}
function visitCourt(mode){
 const c=courts.find(c=>c.mode===mode)
 travel(c.side*5.5,c.z,c.side*PI/2,-.08)
 toast(c.place+' · Walk in or join a match')
}
const games=createGames({visit:visitCourt,me,net:()=>net,others:()=>others,race,panel:()=>panel,dialog,el,btn,toast,close,stop,
 preview:winterPreview,invite:inviteRoom,refresh:()=>dirty=true,
 mask(match){
  if(!blocked.size)return
  for(const p of [...match.members,...match.results||[]])if(blocked.has(p.id)){
   for(const e of match.feed)if(!e.who&&e.text.includes(p.name))e.text=e.text.replaceAll(p.name,'Player')
   p.name='Player'
  }
 },
 transition(){others.clear();boom=null;snowballs.clear();dirty=true},
 prepare(mode){
  if(photo)photoMode()
  close();unlock();stand();setStance();snowballs.clear()
  const saved={pose:state(),view:[yaw,pitch,third,shoulder,lens],notes}
  notes=[];resetChat();steps=[];boost=jumpV=0;sprint=false;$('sprint').setAttribute('aria-pressed',false)
  Object.assign(me,{zone:0,seat:null,y:0,floor:0,emote:0,move:0,inField:true,playground:mode!=='hide'})
  third=true;shoulder=0;lens=1;updateMode()
  return saved
 },
 restore(saved){
  close();unlock();snowballs.clear();others.clear();steps=[];jumpV=0
  setStance();Object.assign(me,saved.pose,{inField:false,playground:false,motion:null,move:0,y:saved.pose.floor||0,emote:0})
  const [a,b,c,d,e]=saved.view
  third=c;shoulder=d;lens=e;aim(a,b);updateMode()
  resetChat();notes=saved.notes
  $('interact').hidden=true;dirty=true
 },
 place(pos,spawn){
  setStance(pos.crawl?'crawl':pos.crouch?'crouch':'')
  Object.assign(me,{x:pos.x,y:pos.y,floor:pos.floor||0,z:pos.z,a:pos.a,move:0,motion:null})
  if(spawn){aim(angle(PI-pos.a),-.08);stop()}
  jumpV=0;dirty=true
 },
 resetChat,message:e=>{
  if(blocked.has(e.who)||muted.has(e.who))return
  log(e.name||'Game',e.text,e.who,e.at,e.group,{messageId:e.messageId})
  if(e.name&&e.group==='Match'&&games.game().mode!=='hide'&&net.now()-e.at<7000)talking.set(e.who,{text:e.text,until:e.at+7000})
  if(!e.name&&!e.hit&&games.game().phase!=='lobby'&&net.now()-e.at<1200)toast(e.text)
 },
 win:()=>{if(!reduced){burst();burst()}},
 cancel:()=>snowballs.cancel(),ball:b=>snowballs.add(b),
 thaw:id=>{let p=id===me.id?me:others.get(id);if(p)snowballs.splash([p.x,1,p.z],performance.now(),true)}
})
const snowballs=createThrow({me,games,net:()=>net,others:()=>others,blocks:()=>world.obstacles,reduced:()=>reduced,
 allowed:()=>playingPark&&!panel&&$('chatbox').hidden&&!photo&&!race.active()&&net?.active,
 yaw:()=>angle(targetYaw),look,emit,toast,refresh:()=>dirty=true,
 animateThrow:a=>{me.a=angle(PI-a);me.emote=6;emoteEnd=performance.now()+440;dirty=true}
})
$('raceButton').onclick=togglePanel(gamePanels,games.menu)
$('matchMenu').onclick=togglePanel(['match'],games.showMatch)
let giftQR=null
function showGift(){
 if(games.active()||!giftQR||panel||!playingPark||me.zone||photo||race.active())return
 const p=dialog('gift',qrLabel)
 el(p,'p',message)
 giftQR.alt=qrLabel+' for an optional gift'
 p.append(giftQR)
 $('dialog').classList.add('giftDialog')
 $('close').focus({preventScroll:true})
}
function prompt(){
 if(games.active()){action=null;games.prompt();return}
 if(race.active()||panel==='races'){$('interact').hidden=true;action=null;return}
 let best=null,score=Infinity
 function near(x,z,r,label,fn){
  let d=hypot(me.x-x,me.z-z)
  if(d<r&&d/r<score){score=d/r;best={label,fn}}
 }
 if(me.seat)best={label:'Stand up',fn:stand}
 else if(me.y===0){
  const seats=me.zone?cabinSeats.map(([x,z,a],i)=>({x,z,a,seat:me.zone+'-'+i})):world.seats
  for(let s of seats){
   if([...others.values()].some(g=>g.seat===s.seat))continue
   near(s.x,s.z,1.76,'Sit down',()=>{
    setStance();seatOrigin=[me.x,me.z];Object.assign(me,s);me.move=0;me.emote=0;aim(-s.a+.18,-.17);dirty=true;net.poke()
   })
  }
  if(me.zone){
   const cabin=homes[me.zone]
   const d=world.doors[me.zone-1]
   near(0,3.17,1.66,doorLabel(d),()=>toggleDoor(d))
   near(0,-2.19,2,'Decorate cabin',()=>{
    let p=dialog('decor','Cabin decor');el(p,'p','Choose a color theme for everyone in this cabin.')
    ;['Cranberry','Evergreen','Mulberry','Gingerbread'].forEach((n,i)=>btn(p,n,()=>{if(emit('decor','',{choice:i}))close()},'row'))
   })
   near(-1.7,2.82,1.66,cabin.on?'Turn lights off':'Turn lights on',()=>emit('switch','',{choice:+!cabin.on}))
   near(3,2.27,1.63,playing?'Stop music':'Play music',()=>$('music').click())
  }else{
   if(giftQR&&!photo)near(present.x,present.z,2.3,'Enlarge GCash QR',showGift)
   near(-6.4,-34.4,4.8,race.queued()?'Leave race queue':'Race registration',race.queued()?race.unqueue:race.open)
   for(const x of [-6,6])near(x,-19.65,2.2,'Ice Race arena',race.open)
   for(const c of courts){
    near(c.x,c.z,grounds[c.mode].radius+2.85,c.title,()=>games.details(c.mode))
    near(c.side*5.4,21.5,1.95,'Visit '+c.place,()=>visitCourt(c.mode))
   }
   for(let d of world.doors)near(d.x,d.z,2.38,doorLabel(d),()=>toggleDoor(d))
   for(let p of world.places)near(p.x,p.z,2.35,p.kind==='cocoa'?'Drink hot cocoa':'Browse winter outfits',()=>{if(p.kind==='cocoa'){boost=performance.now()+30000;toast('Warm cocoa · Speed boost for 30 seconds!')}else wardrobe()})
   for(let p of world.hidden)if(!found.has(p.id))near(p.x,p.z,1.57,'Unwrap present',()=>{found.add(p.id);save('found',[...found]);dirty=true;toast(found.size===5?'All five presents found!':found.size+' / 5 presents found');burst()})
   near(-6,-2.78,1.85,buildCount%4===3?'Start another snowman':'Build snowman · '+buildCount%4+'/3',()=>emit('build'))
   if(!best&&hypot(me.x,me.z)<7.12)best={label:'Wishing tree',fn:treeMenu}
  }
 }
 action=best
 const b=$('interact');if(b.hidden===!!best)b.hidden=!best
 if(best&&b.lastChild.textContent!==best.label)b.lastChild.textContent=best.label
}
$('interact').onclick=()=>{if(!games.active())action?.fn()}
$('interact').onpointerdown=e=>{
 if(!games.active())return
 e.currentTarget.setPointerCapture(e.pointerId);games.interact()
}
$('interact').onlostpointercapture=games.release
function groundAt(x,z){
 if(me.inField)return surfaceAt(x,z,grounds[games.game().mode].obstacles)
 if(!me.zone)for(const d of world.doors){
  const dx=x-d.x,dz=z-d.z
  if(abs(dx)>2||abs(dz)>2)continue
  const s=sin(d.a),c=cos(d.a),front=dx*s+dz*c
  if(front>=-1.76&&front<=0&&abs(dx*c-dz*s)<.57)return 0
 }
 return surfaceAt(x,z,me.zone?cabinObstacles:world.obstacles)
}
function clearAt(x,z){
 if(me.inField)return fieldClear(x,z,games.game().mode,me.y)
 const path=z< -19&&z> -32&&abs(abs(x)-6)<1.24
 const stand=z<= -31&&z>= -36.5&&abs(x)<12.74
 if(me.zone?(abs(x)>3.51||abs(z)>3.01):hypot(x,z)>22.65&&!path&&!stand&&!southPath(x,z))return false
 return groundAt(x,z)<=(me.y||0)+.001
}
let vx=0,vz=0,steps=[]
function walk(dt,t,aiming=false){
 if(me.emote&&t>emoteEnd){me.emote=0;dirty=true;net.poke()}
 let k=n=>+(keys.has(n)||pulse.has(n));if(pulse.size)dt=max(.051,dt)
 let f=k('KeyW')+k('ArrowUp')-k('KeyS')-k('ArrowDown')-walkY
 let r=k('KeyD')-k('KeyA')+walkX,turn=k('ArrowRight')-k('ArrowLeft')
 let running=k('ShiftLeft')||k('ShiftRight')||sprint;pulse.clear()
 if(turn){targetYaw=angle(targetYaw+dt*turn*1.73);dirty=true}
 if(me.seat&&(r||f))stand()
 if(aiming){me.a=angle(PI-targetYaw);me.emote=0}
 let ice=onRink(me)
 const pace=me.crawl?(running?2.55:1.65):me.crouch?(running?4.15:2.35):(running?7.5:3.6)
 const speed=min(me.inField?9:14.3,pace*(boost>t?1.31:1)*(ice?1.45:1))/max(1,hypot(f,r))
 let push=ice?1-Math.exp(-dt*2.1):1
 vx+=((f*sin(yaw)+r*cos(yaw))*speed-vx)*push
 vz+=((-f*cos(yaw)+r*sin(yaw))*speed-vz)*push
 const startX=me.x,startZ=me.z
 const moving=hypot(vx,vz)>=.13
 const slices=max(1,Math.ceil(hypot(vx,vz)*dt/.124),Math.ceil(dt*80))
 const h=dt/slices
 for(let j=0;j<slices;j++){
  if(jumpV||me.y>(me.floor||0)){
   me.y+=jumpV*h-8*h*h;jumpV-=16*h
   if(me.zone&&me.y>1.29){me.y=1.29;jumpV=0}
   if(me.y<=(me.floor||0)){me.y=me.floor||0;jumpV=0;net.poke()}
   dirty=true
  }
  if(moving){
   const x=me.x+vx*h,z=me.z+vz*h
   if(clearAt(x,me.z))me.x=x
   if(clearAt(me.x,z))me.z=z
   if(me.y>0||me.floor){
    me.floor=groundAt(me.x,me.z)
    if(me.y<me.floor)me.y=me.floor
   }
  }
 }
 if(moving&&crossing())return
 const dx=me.x-startX,dz=me.z-startZ
 if(hypot(dx,dz)<.0001){
  if(me.move){me.move=0;dirty=true;net.poke()}
  return
 }
 if(!aiming&&(me.emote!==6||t>=emoteEnd)){me.a=Math.atan2(dx,dz);me.emote=0}
 if(me.move!==(running?2:1))net.poke()
 me.move=running?2:1;dirty=true
 if(ice&&t-lastIce>12000){toast('Frozen pond · Glide on the ice');lastIce=t}
}
let lastIce=-15000
// When a wall leaves no room for the follow camera, keep looking ahead.
// Separate thresholds prevent flicker as the player backs away from a wall.
function followCamera(player,space,view,dt){
 const next=orbit(player,space,view,dt,boom)
 if(!view.first&&next.arm<(boom?.closeView?1.38:1.06)){
  const eyeView=orbit(player,space,{...view,first:true},dt)
  next.eye=eyeView.eye;next.angle=eyeView.angle;next.closeView=player.id
 }
 return next
}
function cameraPosition(t,height){
 const dt=min(.13,max(.001,(t-lastRender)/1000));lastRender=t
 if(showcase()){
  const closeUp=portraitView
  const look=panel==='dress'?draft:me.outfit
  cam=[0,closeUp?1.655*stature(look)-look[0]*.02:clamp((height-150)*.0022,.635,.84),16.9];yaw=0;lens=closeUp?1.87:1
  shownPitch=pitch=closeUp?-.029:panel==='dress'?.042:.17
  return
 }
 const following=games.follow()
 if(following){
  const boomView=followCamera(following,grounds[games.game().mode],{yaw,pitch,distance:dist,side:0,first:false},dt,boom)
  boom=boomView;cam=boom.eye;shownPitch=boom.angle;return
 }
 const chase=race.camera(third)
 if(chase){
  cam=chase.eye;shownPitch=chase.pitch;yaw=chase.yaw;lens=chase.lens;boom=null
  if(race.active()){targetPitch=pitch=chase.pitch;targetYaw=chase.yaw}
  return
 }
 const aiming=snowballs.charging()
 boom=followCamera(me,games.active()?grounds[games.game().mode]:world,{yaw,pitch:aiming&&third?min(-.17,pitch):pitch,distance:dist,side:aiming&&third?hand:shoulder,first:!third},reduced?1:dt,boom)
 cam=boom.eye;shownPitch=boom.angle
 if(!third){
  // Lean forward to see over the chest. Keep the eye on the player's
  // side of a wall even when there is no room to lean.
  const reach=eyeReach(me),sx=sin(yaw),cz=cos(yaw)
  for(let n=1;n<=6;n++){
   const x=me.x+reach*sx*n/6,z=me.z-reach*cz*n/6
   if(!clearAt(x,z))break
   cam[0]=x;cam[2]=z
  }
  // The crouch and crawl offsets scale with the rest of the skeleton.
  const drop=.36*(me.motion?.duck||0)+1.17*(me.motion?.crawl||0)
  cam[1]+=bootHeight(me)+drop*(1-stature(me.outfit))
 }
}
function eyeReach(player){
 const q=player.motion
 return .244+.137*(q?.duck||0)+.425*(q?.crawl||0)+.047*(q?.weight||0)
}
// Only draw across an open threshold. Room coordinates stay local for
// collision, input and networking. The depth buffer masks the walls.
function sharesView(p){
 if(p.zone===me.zone)return true
 if(me.zone&&p.zone||games.active()||race.active())return false
 const id=me.zone||p.zone,d=world.doors[id-1]
 if(!homes[id]?.swing||!d)return false
 const outside=me.zone?p:me
 return (outside.x-d.x)*sin(d.a)+(outside.z-d.z)*cos(d.a)>-2.55
}
let lastRenderQuality=false,lastMotion=-Infinity
function render(moving,t){
 const show=showcase()
 // Keep the same resolution across brief pauses between movement updates.
 if(!show&&moving)lastMotion=t
 moving=!!moving||!show&&!engine.gpu&&t-lastMotion<185
 lastRenderQuality=moving
 let portrait=show&&innerWidth<=680&&innerHeight>=innerWidth
 const dressing=panel==='dress',closeUp=show&&portraitView
 const panelBox=show?(dressing?$('dialog'):$('entry')).getBoundingClientRect():null
 let height=portrait?max(168,panelBox.top):innerHeight
 const [gpu,cpu]=profiles[quality]
 const density=engine.gpu?gpu:moving?cpu:quality==='Low'?.86:1.3
 const autoCPU=!engine.gpu&&!show&&!photo&&quality==='Auto'
 const budget=engine.gpu?3000000:autoCPU?(moving?245000:900000):moving?355000:me.zone&&!show?775000:1650000
 let scale=min(devicePixelRatio,density,Math.sqrt(budget/(innerWidth*height)))*(moving&&quality==='Auto'?adaptive:1)
 W=Math.round(innerWidth*scale);H=Math.round(height*scale)
 if(canvas.style.height!==height+'px')for(let layer of [canvas,sky])layer.style.height=height+'px'
 if(W!==canvas.width||H!==canvas.height) {canvas.width=sky.width=W;canvas.height=sky.height=H}
 if(dressing&&tab===0)paintIcons()
 cameraPosition(t,height)
 F=focal(W,H);rot=[sin(yaw),cos(yaw),sin(shownPitch),cos(shownPitch)]
 const zone=show?0:me.zone,actors=[],door=world.doors[zone-1]
 const eye=zone?cabinPoint(door,...cam):cam,heading=zone?yaw-door.a:yaw
 const viewRot=zone?[sin(heading),cos(heading),rot[2],rot[3]]:rot
 const skyKey=[...eye,...viewRot,W,H,F].join(',')
 if(skyKey!==prevSky||engine.gpu&&!closeUp&&!reduced&&t-lastSky>125){
  const localRot=rot;rot=viewRot;skyPaint(heading);rot=localRot
  prevSky=skyKey;lastSky=t
 }
 if(show){
  // Project the turntable into the area beside the form, or above it on phones.
  const bar=$('tryOn'),narrow=portrait||height<540
  const edge=portrait?0:panelBox.right
  const center=portrait?innerWidth*.713:clamp(innerWidth*.777,(innerWidth+edge)/2,innerWidth-100)
  const barCenter=portrait?innerWidth/2:min(center,innerWidth-bar.offsetWidth/2-9)
  const bottom=innerHeight-height+(narrow?8:max(15,height*.024))
  const place='left:'+barCenter+'px;bottom:'+bottom+'px'
  if(bar.dataset.place!==place){bar.style.cssText=place;bar.dataset.place=place}
  const space=(height-(narrow?79:123))/height
  const hat=(dressing?draft:me.outfit)[8]
  const d=closeUp?max(hat===4||hat<2?1.16:.88,F/W*.52,(portrait?.23:.29)*F/(max(180,innerWidth-edge)*scale)):clamp(cam[1]/Math.tan(max(.04,Math.atan((space-.5)*H/F)-pitch)),2.72,8.35)
  const centerX=closeUp?(portrait?innerWidth*.5:max((innerWidth+edge)/2,innerWidth*.704)):center
  const x=(centerX/innerWidth-.5)*W/F*d
  const action=previewAction,clock=max(0,(t-previewStart)*.001)
  actors.push({...me,x,y:0,z:cam[2]-d,move:0,seat:null,zone:0,emote:0,a:turntable-Math.atan2(x,d)+(closeUp?0:.087),
   motion:previewPose(action,clock),outfit:dressing?draft:me.outfit})
 }else{
  if((third||race.podium())&&boom?.closeView!==me.id&&!race.watching()&&(!games.active()||games.player().visible))actors.push({...me,range:-2})
  for(let g of others.values())if(!(race.trial()&&g.z<-37)&&g.id!==boom?.closeView&&sharesView(g)){
   const pos=g.zone?cabinPoint(world.doors[g.zone-1],g.x,g.y,g.z):[g.x,g.y,g.z]
   const dx=pos[0]-eye[0],dz=eye[2]-pos[2],d=dx*viewRot[0]+dz*viewRot[1],range=hypot(dx,dz)
   if(range>.32&&d>-.7&&abs(dx*viewRot[1]-dz*viewRot[0])<max(d,0)*W/F+.92)actors.push({...g,range})
  }
 }
 // Use radial distance and keep the local avatar out of the guest budget.
 const strained=quality==='Auto'&&adaptive<.9
 const radius=quality==='High'?20:quality==='Low'||strained?10:15
 let budgetLeft=strained?1:profiles[quality][3]-1
 actors.sort((a,b)=>(a.range||0)-(b.range||0))
 for(const p of actors)if(!show&&p.id!==me.id){
  p.distant=p.range>radius||budgetLeft--<=0
 }
 const volley=snowballs.frame(t)
 for(const p of actors){
  p.frozen=games.member(p.id)?.frozen
  p.speaking=(talking.get(p.id)?.until||0)>(net?.now()||0)
  p.economy=!show&&quality!=='High'&&(quality==='Low'||strained||actors.length>1||moving)
  p.full=show||quality==='High'||p.id===me.id&&!p.economy
 }
 // For a close-up, focus on the head. Capture the real 3D background
 // once per camera change, independent of the animated foreground.
 if(closeUp&&skyKey!==backgroundKey){
  engine.draw(W,H,F,cam,rot,false,null,0)
  const layer=document.createElement('canvas')
  layer.width=W;layer.height=H
  const c=layer.getContext('2d')
  c.drawImage(sky,0,0);c.drawImage(canvas,0,0)
  skyCtx.save();skyCtx.filter='blur('+Math.max(4,H*.011)+'px) brightness(.78)'
  const pad=H*.043
  skyCtx.drawImage(layer,-pad,-pad,W+pad*2,H+pad*2);skyCtx.restore()
  defocused=engine.gpu?null:skyCtx.getImageData(0,0,W,H).data
  backgroundKey=skyKey
 }else if(!closeUp){backgroundKey='';defocused=null}
 const first=!show&&!third&&!games.watching()&&(!games.active()||games.player()?.visible)&&!race.watching()&&!race.podium()?me:null
 const bodyView=first&&!race.active()&&boom?{a:PI-yaw,reach:eyeReach(me),pitch:shownPitch}:null
 const live=liveMesh(actors,{zone,quality,preview:show,portrait:closeUp,first,bodyView,eye,direction:[viewRot[0],viewRot[1],W/(2*F)],...homes[zone],found,steps:steps.filter(s=>t-s.at<28000),...volley,match:games.game()?.mode,homes,build:buildCount},t*.001)
 engine.draw(W,H,F,eye,viewRot,moving,live,closeUp||!!zone&&!homes[zone].swing,defocused)
 dirty=false
}
function updateLabels(){
 const root=$('labels')
 if(games.game()?.mode==='hide'&&games.game().phase!=='lobby'||showcase()||race.podium()||panel==='races'){if(root.childElementCount)root.replaceChildren();return}
 const visible=new Set(),tags=[],now=net.now()
 if(!me.zone&&!games.active()&&!race.active())for(const c of courts){
  for(const start of [true,false]){
   const x=c.side*(start?5.4:6.75),z=start?21.5:46
   const distance=hypot(me.x-x,me.z-z)
   if(distance>24||distance<1.3)continue
   const pt=project(x-cam[0],3.28-cam[1],cam[2]-z,focal(innerWidth,innerHeight),innerWidth,innerHeight)
   if(!pt||pt[0]<72||pt[0]>innerWidth-72||pt[1]<60||pt[1]>innerHeight-90)continue
   if(pt[1]<innerHeight*.5&&(pt[0]<146||pt[0]>innerWidth-160))continue
   if(pt[1]<118&&(innerWidth<740||pt[0]>innerWidth-410||pt[0]<240))continue
   const id=c.mode+(start?'Path':'Gate')
   let label=$(id)
   if(!label){label=el(root,'div',c.place,'trail '+c.mode);label.id=id;el(label,'small',c.title)}
   label.style.left=clamp(pt[0],64,innerWidth-64)+'px'
   label.style.top=pt[1]+'px';visible.add(id)
  }
 }
 for(let [id,m] of talking)if(m.until<=now)talking.delete(id)
 for(let p of [me,...others.values()]){
  if(games.active()&&!games.member(p.id)?.visible)continue
  if(p.zone!==me.zone||race.trial()&&p!==me&&p.z< -37||race.active()&&p===me&&!talking.get(p.id))continue
  let talk=talking.get(p.id)
  let first=p===me&&!third||p.id===boom?.closeView
  if(first&&!talk)continue
  let point=first?[innerWidth/2,innerHeight*.42,1]:project(p.x-cam[0],p.y-.36*(p.motion?.duck||0)-1.17*(p.motion?.crawl||0)+(p.seat?1.88:2.11)*stature(p.outfit)-cam[1],cam[2]-p.z,focal(innerWidth,innerHeight),innerWidth,innerHeight)
  if(!point||point[0]<0||point[0]>innerWidth||point[1]<0||point[1]>innerHeight||point[2]<innerHeight*.032)continue
  if(p!==me&&!talk&&others.size>10&&hypot(p.x-me.x,p.z-me.z)>8)continue
  if(p!==me&&!me.zone){
   let hidden=false
   for(let j=1;j<18;j++){
    let x=cam[0]+(p.x-cam[0])*j/18,z=cam[2]+(p.z-cam[2])*j/18
    if((!me.playground&&z<21&&hypot(x,z)<4.02)||(games.active()?grounds[games.game().mode]:world).obstacles.some(([u,v,r,d,a])=>d&&(r>3||me.playground)&&abs((x-u)*cos(a)-(z-v)*sin(a))<r&&abs((x-u)*sin(a)+(z-v)*cos(a))<d)){hidden=true;break}
   }
   if(hidden)continue
  }
  let id='tag'+p.id,n=$(id)
  if(!n){n=el(root,'div','','tag');n.id=id}
  const role=games.member(p.id)?.role||''
  const speaking=voice.speaking(p.id)
  if(n.classList.contains('speaking')!==speaking){n.classList.toggle('speaking',speaking);n.dim=null}
  if(n.dataset.name!==p.name||n.dataset.role!==role||n.dataset.said!==(talk?.text||'')){
   n.replaceChildren();n.dataset.name=p.name;n.dataset.said=talk?.text||''
   if(talk)el(n,'span',talk.text)
   n.dataset.role=role
   n.append(document.createTextNode((role?role+' · ':'')+p.name))
   n.dim=null
  }
  tags.push({node:n,point,talk,self:p===me})
  visible.add(id)
 }
 for(let n of Array.from(root.children))if(!visible.has(n.id))n.remove()
 // Reserve the space above each speaker before fitting quieter guests' names.
 tags.sort((a,b)=>!!b.talk-!!a.talk||b.self-a.self||(b.talk?.until||0)-(a.talk?.until||0)||b.point[2]-a.point[2])
 for(let {node:n} of tags)if(!n.dim||n.dim[2]!==innerWidth)n.dim=[n.offsetWidth,n.offsetHeight,innerWidth]
 const boxes=[]
 let count=0
 for(let {node:n,point:[x,y],talk,self} of tags){
  const [w,h]=n.dim,r=w/2+6
  x=clamp(x,r,innerWidth-r);y=max(y,h+7)
  let show=!!talk||self||count<Math.max(4,Math.floor(innerWidth/111))
  if(!talk&&!self&&others.size>8&&third&&abs(x-innerWidth/2)<r+70&&y>innerHeight*.4)show=false
  if(show)for(let i=0;i<=boxes.length;i++){
   const hit=boxes.find(b=>abs(x-b.x)<r+b.r&&y>b.top-6&&y-h<b.y+6)
   if(!hit)break
   if(!talk||hit.top-h<14){show=false;break}
   y=hit.top-7
  }
  n.style.visibility=show?'visible':'hidden'
  if(!show)continue
  if(!talk)count++
  boxes.push({x,y,r,top:y-h})
  n.style.left=x+'px';n.style.top=y+'px'
 }
}
function burst(white=false){
 let x=white?.5:Math.random()*.64+.18,y=white?.5:.19+Math.random()*.19
 let hue=white?'#fff':['#ffdb71','#ff5e65','#81fff2','#97afff'][Math.floor(Math.random()*4)]
 for(let i=0;i<65;i++){
  let a=Math.random()*T,v=.035+.126*Math.random()
  fireworks.push({x,y,dx:v*sin(a),dy:v*cos(a),life:1,hue})
 }
}
function effects(dt,t){
 const sec=Math.floor((net?.now()||Date.now())/1000)
 if(sec!==lastSec){
  lastSec=sec
  if(playingPark&&(sec+28800)%86400<25&&!me.zone)burst()
  if(treeUntil>t&&!me.playground)burst()
 }
 if(!showcase()&&!me.zone&&!reduced){
  const gx=present.x-cam[0],gz=cam[2]-present.z
  if(!me.playground&&hypot(gx,gz)<11&&gx*.417+gz*.909>.4){
   for(let j=0;j<5;j++){
    const phase=(t*.00058+j*.37)%1
    const p=project(gx+.55*cos(j*2.71),.42+phase*.62-cam[1],gz-.23,F,W,H)
    if(!p)continue
    const r=min(8,p[2]*.042)*sin(PI*phase)
    const x=p[0]*fxW/W,y=p[1]*fxH/H
    fx.fillStyle='#ffe498';fx.fillRect(x-r,y-1,2*r,2);fx.fillRect(x-1,y-r,2,2*r)
   }
  }
  for(let player of [me,...others.values()]){
   if(player.zone||player===me&&!third||hypot(player.x-cam[0],player.z-cam[2])>7.1)continue
   const phase=(t*.00034+abs(player.x)*.53)%1
   if(phase>.44)continue
   const d=.28+.89*phase
   const v=project(player.x+d*sin(player.a)-cam[0],(player.seat?1.46:1.61)+player.y+phase*.52-cam[1],cam[2]-player.z-d*cos(player.a),focal(fxW,fxH),fxW,fxH)
   if(!v||v[2]>fxW*.94)continue
   const [x,y,k]=v,r=k*(.047+.35*phase)
   let mist=fx.createRadialGradient(x,y,0,x,y,r)
   mist.addColorStop(0,'rgba(236,248,255,'+(.25*sin(phase*7.1))+')');mist.addColorStop(1,'#d2eaff00');disc(fx,x,y,r,mist)
  }
 }
 if(treeUntil>t&&!me.zone&&!me.playground){
  let pt=project(-cam[0],6-cam[1],cam[2],focal(fxW,fxH),fxW,fxH)
  if(pt){let [x,y,k]=pt,grad=fx.createRadialGradient(x,y,0,x,y,7*k)
   grad.addColorStop(0,'hsla('+((sec*73)%360)+',94%,64%,.38)');grad.addColorStop(1,'transparent')
   fx.globalCompositeOperation='lighter';disc(fx,x,y,7*k,grad);fx.globalCompositeOperation='source-over'}
 }
 for(let q of fireworks){
  q.x+=q.dx*dt;q.y+=q.dy*dt;q.dy+=.084*dt;q.life-=dt*.58
  fx.globalAlpha=max(0,q.life);disc(fx,q.x*fxW,q.y*fxH,2.35*ratio,q.hue)
 }
 fireworks=fireworks.filter(q=>q.life>0);fx.globalAlpha=1
}
let lastSnow=0,lastSky=0,lastFrame=0,forceClean=false,prevSky=''
function animate(t){
 let dt=min(.14,(t-last)*.001);last=t
 let move=false
 frames++
 if(t-windowStart>=950){
  fps=Math.round(frames*1000/(t-windowStart))
  if(!document.hidden&&windowStart&&quality==='Auto'&&t-windowStart<3000){
   if(fps<23)adaptive=max(.68,adaptive-(fps<12?.16:.08))
   else if(fps>45&&(engine.gpu||lastRenderQuality))adaptive=min(1,adaptive+.04)
  }
  frames=0;windowStart=t
  if(metrics)$('meter').textContent=fps+' FPS  ·  '+(engine.gpu?'WebGL':'WASM')+'  ·  '+(net?.ping!=null?net.ping+' ms':'– ms')+(net?.active?'  ·  '+(net.live?'WebSocket':'HTTP'):'')
 }
 if(playingPark&&!showcase()){
  for(const h of homes)if(h.swing!==+h.open){
   h.swing=reduced?+h.open:clamp(h.swing+(h.open?1:-1)*dt*3.5,0,1)
   dirty=true
  }
  if(!me.motion)updatePose(me,0)
  race.frame();games.frame()
  if(race.active()){pulse.clear();move=true}
  else if(!games.free()){me.move=0;pulse.clear()}
  else if((!panel&&$('chatbox').hidden)||me.y>(me.floor||0))walk(dt,t,snowballs.charging())
  if(updatePose(me,dt,games.active()?null:steps,t))move=true
  if(!me.zone&&!me.seat&&me.move)clearHint=t
  for(let g of others.values()){
   let dest=g.target
   if(!sharesView(g)){Object.assign(g,dest);g.motion=null;continue}
   if(!g.motion)updatePose(g,0)
   if(advancePose(g,dt,t))move=true
   if(updatePose(g,dt,g.zone===me.zone&&!games.active()&&hypot(g.x-me.x,g.z-me.z)<9?steps:null,t))move=true
  }
  if(me.y>(me.floor||0)||snowballs.animating())move=true
  const smooth=reduced?1:dt
  const diff=angle(targetYaw-yaw)
  const delta=snowballs.charging()?diff:ease(0,diff,23,smooth)
  const up=ease(pitch,targetPitch,23,smooth)
  orbitMoving=abs(diff)>.0001||abs(up-pitch)>.0001||boom?.settling
  yaw=angle(yaw+delta);pitch=up
  if(orbitMoving&&panel!=='races')move=true
  if(t-lastFrame>(me.zone?140:engine.gpu?122:220)&&!reduced)dirty=true
  prompt()
 }
 if(showcase()&&(previewAction||!reduced)&&t-lastFrame>(previewAction?(engine.gpu?30:49):(engine.gpu?83:160)))dirty=true
 if(dirty||move){
  render((!showcase()&&(me.move||me.y||move||orbitMoving&&panel!=='races'||race.active()))||!!drag||!!keys.size,t);still=t;lastFrame=t
 }else if(still&&t-still>190){
  if(!engine.gpu&&!showcase()&&!me.zone&&lastRenderQuality)render(false,t)
  still=0
 }
 updateLabels()
 if(t-lastSnow>=24&&(snow||fireworks.length||forceClean||treeUntil>t||lastSec!==Math.floor(Date.now()/1000))){
  let df=min(.16,(t-lastSnow)*.001)
  snowfall(df,t);effects(df,t);lastSnow=t;forceClean=fireworks.length>0
 }
 requestAnimationFrame(animate)
}
function resize(){ratio=min(engine?.gpu?1.5:1,devicePixelRatio);fxW=flakes.width=innerWidth*ratio;fxH=flakes.height=innerHeight*ratio;dirty=true}
function look(dx,dy){
 if(race.active())return
 if(showcase()){turntable-=dx*.012;dirty=true;return}
 targetYaw=angle(targetYaw+dx*.0034*sensitivity/lens)
 targetPitch=clamp(targetPitch-dy*.0034*sensitivity/lens,third?-.93:-1.54,third?.66:1.4)
 dirty=true
}
$('snow').setAttribute('aria-pressed',snow)
$('snow').onclick=()=>{$('snow').setAttribute('aria-pressed',snow=!snow);fx.clearRect(0,0,fxW,fxH)}
if(!document.fullscreenEnabled)$('full').style.display='none'
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onfullscreenchange=()=>{
 let on=!!document.fullscreenElement
 $('full').title=on?'Exit full screen':'Full screen'
 $('full').setAttribute('aria-label',$('full').title)
 $('full').querySelector('path').setAttribute('d',on?'M9 3v6H3m12-6v6h6m-6 12v-6h6M9 21v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')
}

window.onkeydown=e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.keyCode===229)return
 if(race.active()){
  if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowRight','ArrowDown','ShiftLeft','ShiftRight'].includes(e.code)){
   e.preventDefault();keys.add(e.code)
   if(!e.repeat){pulse.add(e.code);net.poke()}
  }
  if(!e.repeat){
   if(e.code==='Escape')race.leave()
   if(e.code==='Space'){e.preventDefault();race.jump()}
   if(e.code==='KeyZ')camera()
   if(e.code==='KeyM')$('music').click()
   if(e.code==='KeyF'&&document.fullscreenEnabled)$('full').click()
  }
  return
 }
 if(e.key==='Escape'){
  if(e.repeat)return
  if(snowballs.charging()){snowballs.cancel();return}
  if(games.active()&&!panel&&$('chatbox').hidden){games.showMatch();return}
  if(panel||!$('chatbox').hidden)close()
  else if(photo)photoMode()
  else if(!locked)options()
  return
 }
 if(!$('chatbox').hidden){
  // Keep native keyboard activation for buttons, and never send a draft
  // from the history search field or from a held Enter key.
  if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){
   e.preventDefault()
   if(e.repeat)return
   if(e.target===$('say')&&$('say').value.trim())sendChat(true)
   else close()
  }
  return
 }
 if(e.target.matches('input,textarea,select')||e.target.isContentEditable)return
 if(panel){
  const dismiss=e.code==='KeyR'&&gamePanels.includes(panel)||
   e.code==='KeyB'&&panel==='emotes'||e.code==='KeyE'&&interactionPanel
  if(dismiss&&!e.repeat){e.preventDefault();close()}
  return
 }
 if(!playingPark)return
 if(games.active()&&['KeyP','KeyM','KeyB','Home'].includes(e.code))return
 if(e.key==='Enter'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return
 if(['Space','Enter','NumpadEnter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
 if(!e.repeat){
  if(e.code==='KeyR'&&!photo)games.menu()
  if(e.code==='KeyP')photoMode()
  if(e.code==='KeyZ')camera()
  if(e.code==='KeyX')swap()
  if(e.code==='Equal')zoom(dist-.4)
  if(e.code==='Minus')zoom(dist+.4)
  if(e.code==='KeyM')$('music').click()
  if(e.code==='KeyF'&&document.fullscreenEnabled)$('full').click()
  if(e.code==='Home')home()
  if(!photo){
   if(e.code==='KeyC')toggleStance('crouch')
   if(e.code==='KeyV')toggleStance('crawl')
   if(e.code==='KeyQ')snowballs.begin('key')
   if(e.code==='KeyE'){
    if(games.active())games.interact()
    else {
     prompt();action?.fn()
     interactionPanel=!!panel
    }
   }
   if(e.code==='KeyB')emotes()
   if(e.key==='Enter')chat()
  }
  if(e.code==='Space')jump()
 }
 if(/^(Key[WASD]|Arrow|Shift)/.test(e.code)){
  keys.add(e.code);if(!e.repeat){pulse.add(e.code);body.classList.add('moved')}
 }
}
window.onkeyup=e=>{
 keys.delete(e.code)
 if(e.code==='KeyQ')snowballs.end('key')
 if(e.code==='KeyE')games.release()
}
window.onblur=stop
canvas.onwheel=e=>{
 e.preventDefault()
 if(race.active())return
 if(showcase()){frameFace(e.deltaY<0);return}
 if(third)zoom(dist*Math.exp(e.deltaY*.00092))
 else lens=clamp(lens*Math.exp(-e.deltaY*.00082),.74,1.94)
 dirty=true
}
canvas.onpointerdown=e=>{
 if(race.active()||locked||document.pointerLockElement||drag||panel&&panel!=='dress')return
 try{canvas.setPointerCapture(e.pointerId)}catch{return}
 drag=[e.pointerId,e.clientX,e.clientY,0]
}
canvas.onpointermove=e=>{
 if(!drag||e.pointerId!==drag[0]||locked)return
 let dx=e.clientX-drag[1],dy=e.clientY-drag[2]
 drag[1]=e.clientX;drag[2]=e.clientY;drag[3]+=abs(dx)+abs(dy)
 look(dx,dy)
}
canvas.onpointerup=e=>{
 if(!drag||e.pointerId!==drag[0])return
 const tap=drag[3]<(e.pointerType==='touch'?9:4)
 if(tap&&giftQR&&!me.inField&&playingPark&&!panel&&!photo&&!me.zone&&!race.active()){
  const rect=canvas.getBoundingClientRect()
  const dx=((e.clientX-rect.left)/rect.width-.5)*W/F
  const dy=(.5-(e.clientY-rect.top)/rect.height)*H/F
  if(hitsSign(cam,rot,dx,dy)){drag=null;showGift();return}
 }
 if(!panel&&!showcase()&&!photo&&tap&&e.pointerType==='mouse'&&canvas.requestPointerLock){
  try{canvas.requestPointerLock()?.catch(()=>{})}catch{}
 }
 drag=null
}
canvas.onpointercancel=()=>drag=null
document.onpointerlockchange=()=>{
 locked=document.pointerLockElement===canvas
 document.body.classList.toggle('lock',locked)
 document.body.classList.remove('moved')
 if(!locked)snowballs.cancel()
 if(locked)toast('Mouse captured · Esc to release')
}
document.addEventListener('mousemove',e=>{if(locked)look(e.movementX,e.movementY)})
function stick(e){
 if(padID!==e.pointerId)return
 let b=$('pad').getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2
 let d=max(hypot(x,y),35);walkX=x/d;walkY=y/d
 $('stick').style.transform='translate('+walkX*32+'px,'+walkY*32+'px)'
}
$('pad').onpointerdown=e=>{padID=e.pointerId;$('pad').setPointerCapture(padID);stick(e)}
$('pad').onpointermove=stick
$('pad').onlostpointercapture=()=>{padID=null;walkX=walkY=0;$('stick').style.transform=''}
$('jump').onclick=jump
$('sprint').onclick=()=>{$('sprint').setAttribute('aria-pressed',sprint=!sprint)}
window.onresize=resize
async function init(){
 $('meter').hidden=!metrics
 world=build();giftQR=await paintSign(world.atlas)
 engine=await renderer(canvas,sky,world)
 document.documentElement.classList.toggle('software',!engine.gpu)
 resize();render(false,0)
 $('load').hidden=true;$('directRace').disabled=$('join').disabled=false;requestAnimationFrame(animate)
}
requestAnimationFrame(()=>requestAnimationFrame(()=>init().catch(e=>{$('load').textContent='Could not load the park. Please reload.';console.error(e.message,e.stack)})))
