import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {api} from './api.mjs'
export function localDB(path=':memory:'){
 const db=new DatabaseSync(path)
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='guests'").get())
  db.exec(readFileSync('drizzle/0000_everglow.sql','utf8'))
 for(const migration of readdirSync('drizzle').sort().slice(1))db.exec(readFileSync('drizzle/'+migration,'utf8'))
 return {prepare:s=>({bind:(...p)=>{
  const st=db.prepare(s)
  return {first:()=>st.get(...p),all:()=>({results:st.all(...p)}),run:()=>({meta:st.run(...p)}),get query(){return /^SELECT/.test(s)?this.all():this.run()}}
 }}),batch:a=>{db.exec('BEGIN');try{const r=a.map(t=>t.query);db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}
}
if(process.argv[1]?.endsWith('local.mjs')){
 const db=localDB(process.env.PARK_DB||':memory:')
 const port=Number(process.env.PORT||process.argv[process.argv.indexOf('--port')+1]&&process.argv.includes('--port')&&process.argv[process.argv.indexOf('--port')+1]||4173)
 http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost')
   if(url.pathname==='/api/park'){
    let raw=''
    for await(const chunk of req){raw+=chunk;if(raw.length>4096){res.writeHead(413).end();return}}
    const result=await api(new Request(url,{method:req.method,headers:req.headers,body:raw||undefined}),db)
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(await result.text());return
   }
   let path=url.pathname==='/'?'/index.html':url.pathname
   if(!/^\/[\w.-]+\.(css|js|html|wasm|webp)$/.test(path)||!existsSync('public'+path)){res.writeHead(404).end();return}
   res.setHeader('Content-Type',({webp:'image/webp',js:'application/javascript',wasm:'application/wasm',html:'text/html',css:'text/css'})[path.split('.').pop()])
   res.end(readFileSync('public'+path))
  }catch(e){console.error(e);res.writeHead(500).end()}
 }).listen(port,'0.0.0.0',()=>console.log('Park ready on port '+port))
}
