import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../server/local.mjs'
import {api} from '../server/api.mjs'
import worker from '../dist/server/index.js'
const privateRoom='0123456789abcdff'.repeat(2)
function fixture(){
 const db=localDB()
 return async (data,hosted=false)=>{
  let request=new Request('https://example.test/api/park',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({room:'plaza',...data})})
  let resp=await(hosted?worker.fetch(request,{DB:db}):api(request,db))
  return {status:resp.status,...await resp.json()}
 }
}
const tick=()=>new Promise(r=>setTimeout(r,120))
test('built Worker serves client and WebAssembly locally',async()=>{
 for(let path of ['/','/park.js','/camera.js','/motion.js','/character.js','/identity.js','/face.js','/shadow.js','/gift.webp','/alpine.webp','/complexions.webp','/tailoring.webp','/world.js','/arena.js','/track.js','/racing.js','/icons.js','/network.js','/materials.js','/style.css','/renderer.js','/park.wasm']){
  let resp=await worker.fetch(new Request('https://example.test'+path),{})
  assert.equal(resp.status,200);let bytes=await resp.arrayBuffer();assert.ok(bytes.byteLength>0)
  if(path.endsWith('.webp')){assert.equal(resp.headers.get('content-type'),'image/webp');assert.equal(Buffer.from(bytes,8,4).toString(),'WEBP')}
  if(path.endsWith('wasm'))assert.ok(WebAssembly.validate(bytes))
 }
})
test('guest state and chat replicate within one room only',async()=>{
 let call=fixture(),join=async(name,room='plaza')=>call({op:'join',name,room},true)
 const a=await join('Holly'),b=await join('Noel'),c=await join('Noel',privateRoom)
 assert.equal(a.status,200);assert.equal(c.status,200)
 assert.equal((await join('noel')).status,409)
 let state={x:1,z:5.34,zone:0,outfit:[1,2,5,1,3],y:1.01,move:2,emote:1}
 const sent=await call({...a,state,op:'sync',msg:{kind:'chat',text:'Merry Christmas!'}},true)
 assert.equal(sent.guests.length,2);assert.equal(sent.events.length,1)
 const spam=await call({...a,op:'sync',state,msg:{kind:'chat',text:'Again'}})
 assert.ok(spam.error)
 await tick()
 let other=await call({...b,op:'sync'},true),guest=other.guests.find(g=>g.id===a.id)
 assert.deepEqual(guest.outfit.slice(0,5),state.outfit);assert.equal(guest.move,2);assert.equal(guest.y,1.01)
 assert.equal(other.events[0].content,'Merry Christmas!');assert.ok(!JSON.stringify(other).includes(a.token))
 let alt=await call({...c,op:'sync',room:privateRoom},true)
 assert.equal(alt.guests.length,1);assert.equal(alt.events.length,0)
 assert.equal((await call({...c,op:'sync'})).status,401)
 assert.equal((await call({...a,token:b.token,op:'sync'})).status,401)
})
test('seat reservation and release',async()=>{
 const call=fixture(),a=await call({op:'join',name:'Red'}),b=await call({op:'join',name:'Blue'})
 await tick()
 const sit=user=>call({...user,op:'sync',state:{zone:1,seat:'1-2'}})
 assert.equal((await sit(a)).occupied,false);assert.equal((await sit(b)).occupied,true)
 await call({...a,op:'leave'});assert.equal((await sit(b)).occupied,false)
})
test('rejects invalid names, oversized rooms and stale guests',async()=>{
 const call=fixture()
 assert.equal((await call({op:'join',name:'<img>'})).status,400)
 for(let i=0;i<50;i++)assert.equal((await call({op:'join',name:'Guest'+i})).status,200)
 assert.equal((await call({op:'join',name:'Last'})).status,409)
})
test('switches, decor and wishes survive late arrival, reports are private',async()=>{
 const call=fixture()
 for(let [i,kind] of ['wish','decor','switch','build'].entries()){
  let a=await call({op:'join',name:'Elf'+i})
  await call({...a,op:'sync',state:{zone:1},msg:{kind,text:'Joy',choice:2}})
 }
 let r=await call({op:'join',name:'Mai'})
 let x=await call({...r,op:'sync',msg:{kind:'report',to:'missing',text:'Spam'}})
 assert.ok(x.error)
 let z=await call({...r,op:'sync',first:true,msg:{kind:'report',to:x.guests.find(g=>g.id!==r.id).id,text:'Spam'}})
 assert.equal(z.shared.length,4)
 assert.equal(z.events.some(m=>m.kind==='report'),false)
})
for(let size of [30,50])test(size+' simultaneous sessions see the full room and everyone receives the same chat',async()=>{
 const call=fixture()
 let list=await Promise.all(Array.from({length:size},(_,i)=>call({op:'join',name:'Guest'+i},true)))
 assert.equal(new Set(list.map(p=>p.id)).size,size)
 if(size===50)assert.equal((await call({op:'join',name:'Overflow'},true)).status,409)
 await tick()
 await Promise.all(list.map((p,i)=>call({...p,op:'sync',state:{x:i-12,z:7},msg:{kind:'chat',text:'Hello from '+i}},true)))
 await tick()
 for(let p of list){
  let resp=await call({...p,op:'sync',compact:true,state:{x:4,z:8}},true)
  assert.equal(resp.guests.length,size)
  assert.equal(new Set(resp.events.map(e=>e.content)).size,size)
 }
 await call({...list[3],op:'leave'})
 assert.equal((await call({op:'join',name:'NewGuest'})).status,200)
})
test('the release resolves all imports, including WebAssembly, under the same asset version',async()=>{
 const fetchAsset=url=>worker.fetch(new Request(url),{})
 const root='https://example.test/'
 const page=await fetchAsset(root)
 assert.equal(page.headers.get('cache-control'),'no-store')
 const html=await page.text()
 const path=html.match(/src="(\/assets\/[a-f0-9]{14}\/park.js)"/)[1]
 const entry=new URL(path,root)
 const seen=new Set()
 async function check(url){
  if(seen.has(url.href))return
  seen.add(url.href)
  let response=await fetchAsset(url)
  assert.equal(response.status,200)
  assert.match(response.headers.get('cache-control'),/immutable/)
  if(url.pathname.endsWith('.js')){
   const module=await response.text()
   for(const match of module.matchAll(/'(\.\/\w+\.(?:js|wasm|webp))'/g))await check(new URL(match[1],url))
  }
 }
 await check(entry)
 await check(new URL(html.match(/href="([^"]+\.css)"/)[1],root))
 assert.ok(seen.has(new URL('./gifts.js',entry).href))
 assert.ok(seen.has(new URL('./gift.webp',entry).href))
 assert.ok(seen.has(new URL('./capture.js',entry).href))
 assert.ok(seen.has(new URL('./voice.js',entry).href))
 assert.equal(seen.size,27)
})
test('winter selections and the snowball throw survive a compact multiplayer update',async()=>{
 const {palette}=await import('../public/world.js')
 const call=fixture(),guest=await call({op:'join',name:'Maple'},true)
 const max=palette.map(choices=>choices.length-1)
 const state={x:0,z:3,a:0,emote:6,outfit:max}
 const snapshot=await call({...guest,op:'sync',state,msg:{kind:'ball',angle:0},compact:true},true)
 assert.equal(snapshot.status,200,snapshot.error)
 assert.equal(snapshot.events[0].kind,'ball')
 const player=snapshot.guests.find(g=>g[0]===guest.id)
 assert.equal(player[8],6)
 assert.equal(player[10].length,14)
 assert.deepEqual(Array.from(player[10],Number),max)
})

test('another player sees the selected face, build, cut and eye colour',async()=>{
 const {defaults,bounds}=await import('../public/identity.js')
 const {palette}=await import('../public/world.js')
 assert.deepEqual(bounds,palette.map(a=>a.length-1))
 const call=fixture()
 const a=await call({op:'join',name:'Spruce'},true),b=await call({op:'join',name:'Cocoa'},true)
 const outfit=[...defaults[1]]
 outfit[11]=7;outfit[12]=2;outfit[13]=4
 await tick()
 const write=await call({...a,op:'sync',state:{outfit}},true)
 assert.equal(write.status,200)
 const read=await call({...b,op:'sync',compact:true},true)
 const peer=read.guests.find(g=>g[0]===a.id)
 assert.deepEqual(Array.from(peer[10],Number),outfit)
 await tick()
 const old=await call({...b,op:'sync',state:{outfit:defaults[0].slice(0,11)}},true)
 assert.equal(old.guests.find(g=>g.id===b.id).outfit[12],1)
})

test('cabin door changes are visible in the same room, including late arrivals, and require proximity',async()=>{
 const call=fixture(),a=await call({op:'join',name:'Otter'}),b=await call({op:'join',name:'Snow'})
 const door={kind:'door',cabin:5,open:true}
 await tick()
 let result=await call({...a,op:'sync',state:{x:0,z:20.9},msg:door},true)
 assert.deepEqual(JSON.parse(result.events[0].content),[5,true])
 result=await call({...b,op:'sync',state:{x:0,z:8},msg:{...door,open:false}})
 assert.ok(result.error)
 const c=await call({op:'join',name:'Seal'})
 const d=await call({op:'join',name:'Seal',room:privateRoom})
 await tick()
 assert.equal((await call({...c,op:'sync',first:true})).shared[0].kind,'door')
 assert.equal((await call({...d,room:privateRoom,op:'sync',first:true})).shared.length,0)
 result=await call({...a,op:'sync',state:{zone:5,x:0,z:2.9},msg:{...door,open:false}})
 assert.deepEqual(JSON.parse(result.events.at(-1).content),[5,false])
})

test('park sync distinguishes crawl, duck and airborne players in the compact pose',async()=>{
 const call=fixture(),a=await call({op:'join',name:'Fern'})
 for(const [stance,expected] of [[{crawl:true},2],[{crouch:true},1],[{crawl:true,y:.4},0],[{},0]]){
  await tick()
  const result=await call({...a,op:'sync',state:{x:0,y:0,z:8,...stance},compact:true},true)
  assert.equal(result.guests.find(g=>g[0]===a.id)[12],expected)
 }
})
