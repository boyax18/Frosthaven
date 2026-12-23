import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,readdirSync} from 'node:fs'
mkdirSync('dist/server',{recursive:true});mkdirSync('dist/.openai',{recursive:true})
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
const resources={}
for(const name of readdirSync('public')){
 const type={webp:'image/webp',js:'text/javascript',wasm:'application/wasm',css:'text/css',html:'text/html; charset=UTF-8'}[name.split('.').pop()]
 if(!type)throw Error(name)
 resources['/'+name]=[type,readFileSync('public/'+name,'base64')]
}
// Relative module imports inherit the entry point's content version.
const version=createHash('sha256').update(JSON.stringify(resources)).digest('hex').slice(0,14)
const client='/assets/'+version+'/'
const html=resources['/index.html']
html[1]=Buffer.from(Buffer.from(html[1],'base64').toString('utf8').replace('src="park.js"','src="'+client+'park.js"').replace('href="style.css"','href="'+client+'style.css"')).toString('base64')
const source=['public/track.js','server/race.mjs','public/bounds.js','public/winter.js','server/matches.mjs','server/api.mjs'].map(file=>readFileSync(file,'utf8')
 .replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n')
writeFileSync('dist/server/index.js',source+'\n'+readFileSync('server/channel.mjs','utf8').replace('export function serveGuest','function serveGuest')+'\nconst resources='+JSON.stringify(resources)+';\n'+
`export default {async fetch(request,env){
 const path=new URL(request.url).pathname
 if(path==='/api/live')return upgrade(request,env.DB)
 if(path==='/api/park')return api(request,env.DB)
 const prefix='${client}'
 const asset=path.startsWith(prefix)?'/'+path.slice(prefix.length):path
 const entry=resources[asset==='/'?'/index.html':asset]
 if(!entry)return new Response('Not found',{status:404})
 return new Response(Uint8Array.from(atob(entry[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':entry[0],'Cache-Control':path.startsWith(prefix)?'public, max-age=31536000, immutable':'no-store','X-Content-Type-Options':'nosniff'}})
}}`)
