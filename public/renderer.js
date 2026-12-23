import {loadWardrobe} from './materials.js'
// Both rendering paths consume the same world-space triangle mesh, atlas and light buffer.
const vs=`
attribute vec3 pos, col, tex;
uniform vec3 eye;
uniform vec4 rot;
uniform vec2 scale;
varying vec3 uv, tint;
varying float distanceZ;
void main(){
 vec3 p=pos-eye;
 float d=p.x*rot.x-p.z*rot.y;
 float z=d*rot.w+p.y*rot.z;
 vec2 screen=vec2(p.x*rot.y+p.z*rot.x,p.y*rot.w-d*rot.z);
 if(tex.z<0.0){screen+=tex.xy*(-tex.z);z-=0.045;}
 gl_Position=vec4(screen*scale,z-0.16,z);
 uv=tex; tint=col/255.; distanceZ=z;
}`
const fs=`
precision highp float;
varying vec3 uv,tint;
varying float distanceZ;
uniform sampler2D atlas;
void main(){
 if(uv.z<0.){
  float d=dot(uv.xy,uv.xy);
  if(d>=1.)discard;
  float a=(1.-d)*(1.-d)*(.28/(1.+25.*d)+1.65/(1.+1400.*d));
  gl_FragColor=vec4(tint*a,0.);
 }else{
  vec4 sampleColor=vec4(1.);
  if(uv.z>0.5){
   float tile=floor(uv.z+.5);
   vec2 origin=vec2(mod(tile,4.),floor(tile/4.));
   sampleColor=texture2D(atlas,(origin+fract(uv.xy)*.998+.001)*vec2(.25,1./8.));
   if(sampleColor.a<.407)discard;
  }
  float fog=clamp((distanceZ-5.)*.011,0.,.985);
  gl_FragColor=vec4(mix(tint*sampleColor.rgb,vec3(48.,76.,126.)/255.,fog),1.);
 }
}`
function hardware(gl,mesh,lights,atlas){
 const prog=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(prog,shader)
 }
 gl.linkProgram(prog)
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
 gl.useProgram(prog)
 const uniforms=['eye','rot','scale'].map(k=>gl.getUniformLocation(prog,k))
 const attrs=['pos','col','tex'].map(k=>gl.getAttribLocation(prog,k))
 function buffer(a){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);return b}
 function draw(b,n){
  gl.bindBuffer(gl.ARRAY_BUFFER,b)
  attrs.forEach((v,i)=>{gl.enableVertexAttribArray(v);gl.vertexAttribPointer(v,3,gl.FLOAT,false,36,12*i)})
  gl.drawArrays(gl.TRIANGLES,0,n)
 }
 const actors=gl.createBuffer(),scenes=new Map()
 function geometry(mesh,lights){
  if(scenes.has(mesh))return scenes.get(mesh)
  const sprites=[]
  for(let i=0;i<lights.length;i+=7){
   const [x,y,z,r,g,b,size]=lights.subarray(i,i+7)
   for(const [a,v] of [[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]])sprites.push(x,y,z,r,g,b,a,v,-size)
  }
  const scene={geo:buffer(mesh),count:mesh.length/9,bulbs:buffer(new Float32Array(sprites)),glows:sprites.length/9}
  scenes.set(mesh,scene)
  return scene
 }
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
 gl.enable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE)
 const paint=(w,h,f,eye,rot,moving,live,interior)=>{
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.uniform3fv(uniforms[0],eye);gl.uniform4fv(uniforms[1],rot);gl.uniform2f(uniforms[2],2*f/w,2*f/h)
  const scene=live?.stage?geometry(live.stage.mesh,live.stage.lights):geometry(mesh,lights)
  if(!interior)draw(scene.geo,scene.count)
  if(live?.length){
   gl.bindBuffer(gl.ARRAY_BUFFER,actors);gl.bufferData(gl.ARRAY_BUFFER,live,gl.DYNAMIC_DRAW);draw(actors,live.length/9)
  }
  if(live?.shadows?.length){
   gl.bindBuffer(gl.ARRAY_BUFFER,actors);gl.bufferData(gl.ARRAY_BUFFER,live.shadows,gl.DYNAMIC_DRAW)
   gl.enable(gl.BLEND);gl.depthMask(false);gl.colorMask(true,true,true,false)
   gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_COLOR)
   draw(actors,live.shadows.length/9)
   gl.colorMask(true,true,true,true);gl.depthMask(true);gl.blendFunc(gl.ONE,gl.ONE);gl.disable(gl.BLEND)
  }
  if(interior)return
  gl.enable(gl.BLEND);gl.depthMask(false);draw(scene.bulbs,scene.glows);gl.depthMask(true);gl.disable(gl.BLEND)
 }
 paint.updateBoard=board=>gl.texSubImage2D(gl.TEXTURE_2D,0,0,3072,gl.RGBA,gl.UNSIGNED_BYTE,board)
 return paint
}
export async function renderer(canvas,sky,world){
 const {mesh,lights,atlas}=world
 // Use the cached software renderer when WebGL would be severely degraded.
 await loadWardrobe(atlas)
 const gl=canvas.getContext('webgl',{failIfMajorPerformanceCaveat:true,alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true})
 if(gl){
  try{
   let paint=hardware(gl,mesh,lights,atlas)
   canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
   canvas.addEventListener('webglcontextrestored',()=>{paint=hardware(gl,mesh,lights,atlas);window.dispatchEvent(new Event("resize"))})
   return {gpu:true,surface:canvas,updateBoard:board=>paint.updateBoard(board),draw:(...args)=>paint(...args)}
  }catch(error){console.warn('Using software renderer',error)}
 }
 const inst=await WebAssembly.instantiate(await (await fetch(new URL('./park.wasm',import.meta.url))).arrayBuffer())
 const {memory,render,__heap_base}=inst.instance.exports
 const tex=__heap_base.value,tri=tex+atlas.width*atlas.height*4,light=tri+mesh.byteLength,groups=light+lights.byteLength
 // Software rendering uses conservative sphere culling for batches of adjacent faces.
 const stride=64*27,batches=[]
 for(let base=0;base<mesh.length;base+=stride){
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,n=Infinity,m=-Infinity,end=Math.min(base+stride,mesh.length)
  for(let i=base;i<end;i+=9){
   l=Math.min(l,mesh[i]);r=Math.max(r,mesh[i]);b=Math.min(b,mesh[i+1]);t=Math.max(t,mesh[i+1]);n=Math.min(n,mesh[i+2]);m=Math.max(m,mesh[i+2])
  }
  batches.push((l+r)*.5,(b+t)*.5,(n+m)*.5,Math.hypot(l-r,t-b,n-m)*.5)
 }
 const base=groups+4*batches.length
 let stage=null,frame=base
 function reserve(n){if(n>memory.buffer.byteLength)memory.grow(Math.ceil((n-memory.buffer.byteLength)/65536))}
 reserve(frame)
 new Float32Array(memory.buffer,groups,batches.length).set(batches)
 new Uint8Array(memory.buffer,tex,atlas.width*atlas.height*4).set(atlas.getContext('2d').getImageData(0,0,atlas.width,atlas.height).data)
 new Float32Array(memory.buffer,tri,mesh.length).set(mesh)
 new Float32Array(memory.buffer,light,lights.length).set(lights)
 // Preserve both color and depth for a stationary camera. Characters, speech,
 // footprints and weather can then animate without drawing the forest again.
 let cached='',copy
 const ctx=gl?sky.getContext('2d'):canvas.getContext('2d',{alpha:false})
 return {gpu:false,surface:ctx.canvas,updateBoard(board){
  const data=board.getContext('2d').getImageData(0,0,512,512).data
  for(let i=0;i<512;i++)new Uint8Array(memory.buffer,tex+(3072+i)*8192,2048).set(data.subarray(i*2048,(i+1)*2048))
  cached=''
 },draw(w,h,f,eye,rot,moving,live,interior,background){
  if(stage!==(live?.stage||null)){
   stage=live?.stage||null;cached='';frame=base
   if(stage){
    frame=base+stage.mesh.byteLength+stage.lights.byteLength
    reserve(frame)
    new Float32Array(memory.buffer,base,stage.mesh.length).set(stage.mesh)
    new Float32Array(memory.buffer,base+stage.mesh.byteLength,stage.lights.length).set(stage.lights)
   }
  }
  const actors=frame+8*w*h,shadows=live?.shadows
  const mask=actors+Math.max(live?.byteLength||0,shadows?.byteLength||0)
  reserve(mask+(shadows?.length?4*w*h:0))
  let pixels=new Uint8ClampedArray(memory.buffer,frame,w*h*4)
  // WASM mode 2 is reserved for overlays. A sprint also uses the value 2
  // in the movement state, but it needs a fresh scene depth buffer.
  const mode=moving?1:0
  const key=interior?'':[w,h,f,...eye,...rot,mode].join(',')
  const data=new Uint8Array(memory.buffer,frame,w*h*8)
  if(key&&cached===key) data.set(copy)
  else{
   if(background)pixels.set(background)
   else if(interior)new Uint32Array(memory.buffer,frame,w*h).fill(0xff181029)
   else{
    pixels.set(sky.getContext('2d').getImageData(0,0,w,h).data)
    if(stage)render(frame,frame+w*h*4,tex,base,stage.mesh.length/27,base+stage.mesh.byteLength,stage.lights.length/7,w,h,f,...eye,...rot,0,mode)
    else render(frame,frame+w*h*4,tex,tri,mesh.length/27,light,lights.length/7,w,h,f,...eye,...rot,groups,mode)
    if(!copy||copy.length!==data.length)copy=new Uint8Array(data.length)
    copy.set(data);cached=key
   }
  }
  if(live?.length){
   new Float32Array(memory.buffer,actors,live.length).set(live)
   render(frame,frame+w*h*4,tex,actors,live.length/27,light,0,w,h,f,...eye,...rot,0,interior?0:2)
  }
  if(shadows?.length){
   // Test against the scene depth buffer. Composite the shadow into the
   // original paving, snow, rugs and ice without replacing their texture.
   const m=new Uint32Array(memory.buffer,mask,w*h);m.fill(0)
   new Float32Array(memory.buffer,actors,shadows.length).set(shadows)
   render(mask,frame+w*h*4,tex,actors,shadows.length/27,light,0,w,h,f,...eye,...rot,0,2)
   for(let i=0;i<m.length;i++){
    const value=m[i]
    if(!value)continue
    const k=i*4
    pixels[k]*=1-(value&255)/255
    pixels[k+1]*=1-(value>>8&255)/255
    pixels[k+2]*=1-(value>>16&255)/255
   }
  }
  ctx.putImageData(new ImageData(pixels,w,h),0,0)
 }}
}
