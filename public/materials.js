// Procedural materials: frosted needles, bark, oak, masonry and wind-rippled snow.
export function materials(rand){
 let atlas=document.createElement('canvas');atlas.width=2048;atlas.height=4096
 let c=atlas.getContext('2d'),R=(a,b)=>a+(b-a)*rand(),{sin,cos,PI}=Math
 function segment(x,y,x2,y2,w,col){c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.lineWidth=w;c.strokeStyle=col;c.stroke()}
 function tile(i,fn){
  c.save();c.translate(i%4*512,Math.floor(i/4)*512);c.beginPath();c.rect(0,0,512,512);c.clip();fn();c.restore()
 }
 for(let i=1;i<5;i++)tile(i,()=>{
  let data=c.createImageData(512,512),grid=Array.from({length:65536},()=>rand()-.5)
  function noise(x,y,n){
   x=x*n/512;y=y*n/512
   let a=x|0,b=y|0,u=x-a,v=y-b
   let p=(x,y)=>grid[(x%n)+256*(y%n)]
   return (p(a,b)*(1-u)+p(a+1,b)*u)*(1-v)+(p(a,b+1)*(1-u)+p(a+1,b+1)*u)*v
  }
  for(let y=0,k=0;y<512;y++)for(let x=0;x<512;x++){
   let g=224+R(-9,9)+noise(x,y,8)*22+noise(x,y,64)*23
   if(i===1)g+=rand()>.996?64:noise(x,y,32)*13
   if(i===2){let v=y+4*sin(x*.025)+5*noise(x,y,8);g+=22*sin(v*2)+noise(x/8,y,128)*64-18}
   if(i===3){let v=y%64,u=(x+((y>>6)%2)*64)%128;g+=v<3||u<3?-90:noise(x,y,16)*46-7}
   if(i===4)g+=R(-13,13)+noise(x,y,32)*35-21
   data.data[k++]=g;data.data[k++]=g;data.data[k++]=g;data.data[k++]=255
  }
  c.putImageData(data,i%4*512,Math.floor(i/4)*512)
 })
 // One branching shoot per material, placed on curved three-dimensional boughs.
 for(let k=5;k<=12;k++)tile(k,()=>{
  let snowy=k>=9
  c.lineCap='round'
  function twig(x,y,a,len,width,level){
   let dx=cos(a)*len,dy=sin(a)*len
   segment(x,y,x+dx,y+dy,width,level>1?'#655238':'#255248')
   if(level>0){
    let n=level===2?24:12
    for(let j=0;j<n;j++){
     let t=.05+j*.94/n,side=j%2===0?1:-1
     twig(x+t*dx,y+t*dy,a+side*R(.47,1.05),len*(level===2?.421:.36)*(1.14-.71*t)*R(.76,1.18),width*.48,level-1)
    }
   }else{
    let v=R(.55,1.26)
    for(let j=0;j<42;j++){
     let t=rand(),ang=a+R(-1.29,1.29),l=R(9,26)
     let u=x+t*dx,r=y+t*dy,f=v*R(.54,1.18)
     segment(u,r,u+l*cos(ang),r+l*sin(ang),R(1.2,2.45),'rgb('+[59*f,116*f,89*f].map(Math.floor).join(',')+')')
    }
    if(rand()<(snowy?.52:.026)){
     let f=R(.58,1)
     for(let j=0;j<9;j++){
      c.fillStyle='rgb('+[208*f,229*f,255*f].map(Math.floor).join(',')+')'
      let t=rand()*.95
      c.beginPath();c.ellipse(x+t*dx,y+t*dy,R(5,19),R(3,10),a,0,PI*2);c.fill()
     }
    }
   }
  }
  twig(12,252,R(-.04,.04),452,9,2)
 })
 // Wool knit with alternating loops and narrow grooves in the ribbing.
 tile(13,()=>{
  const image=c.createImageData(512,512)
  for(let y=0,i=0;y<512;y++)for(let x=0;x<512;x++){
   const bend=cos(x*PI/8)*2.8
   const v=236+8*cos(x*PI/4)+6*sin((y+bend)*PI/4)+5*sin(y*16+x*12)
   image.data[i++]=v;image.data[i++]=v;image.data[i++]=v;image.data[i++]=255
  }
  c.putImageData(image,512,1536)
 })
 return atlas
}

// The two renderers share 512-square tiles. Load the portrait and textile
// photographs once, outside the frame loop, including on the software path.
export async function loadWardrobe(atlas){
 const load=async url=>{
  const img=new Image()
  img.src=url
  await img.decode()
  return img
 }
 const [alpine,skin,cloth]=await Promise.all([
  load(new URL('./alpine.webp',import.meta.url)),
  load(new URL('./complexions.webp',import.meta.url)),
  load(new URL('./tailoring.webp',import.meta.url))
 ])
 const c=atlas.getContext('2d')
 c.imageSmoothingQuality='high'
 for(let i=0;i<2;i++)c.drawImage(skin,887*i,0,887,887,1024+512*i,1536,512,512)
 for(let i=0;i<4;i++)c.drawImage(cloth,i%2*627,i<2?0:627,627,627,i*512,2048,512,512)
 let state=13761
 const noise=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 // Anisotropic hair fibres, knitted ribs, grained leather and wool.
 const tex=c.createImageData(2048,512),{sin,cos}=Math
 const fibers=Array.from({length:512},()=>noise()-.5)
 for(let y=0,k=0;y<512;y++)for(let x=0;x<2048;x++){
  const a=x*.0122718463,b=y*.0122718463
  let n=0
  if(x<512){
   const strand=(x+5*sin(b+sin(a*4))+2*cos(2*b+a*3)+512)|0
   n=158+fibers[strand%512]*126+31*sin(a*11+b)+21*sin(a*25+b*2)+12*sin(a*7-b)+noise()*14
  }else if(x<1024){
   const loop=cos(a*40+cos(b*32+2*sin(a*40))*.72)
   n=182+33*loop+23*cos(b*32+sin(a*40)*2)+noise()*24
  }else if(x<1536)n=188+noise()*45+5*cos(a*47+sin(b*12))+6*sin(a*24+b*15)
  else n=132+noise()*98+13*sin(17*a+7*b+sin(21*b))+13*cos(31*a-29*b)
  tex.data[k++]=n;tex.data[k++]=n;tex.data[k++]=n;tex.data[k++]=255
 }
 c.putImageData(tex,0,2560)
 // Retain the native texel density at eye level. One UV chart per head,
 // two separate wool jacket panels and a tile of directional hair fibres.
 // Extend the albedo at temples and jaw to wrap the side and back of the
 // skull. The bounds isolate each skin region from the other UV islands.
 for(let g=0;g<2;g++){
  const x0=g?1249:43,y0=g?49:39
  c.drawImage(alpine,x0,y0,512,512,g*512,3584,512,512)
  const patch=c.getImageData(g*512,3584,512,512)
  const bounds=g?[
   [200,1490,1520],[220,1450,1590],[250,1437,1614],[279,1420,1620],
   [300,1403,1627],[323,1382,1630],[382,1380,1633],[428,1390,1620],
   [468,1407,1601],[495,1441,1568],[520,1478,1531],[529,1500,1507]
  ]:[
   [181,291,365],[202,241,393],[229,196,407],[269,165,422],
   [332,154,439],[390,158,432],[445,178,416],[478,200,399],
   [503,229,369],[527,269,334],[540,294,304]
  ]
  const target=[224,159,124]
  let j=1
  for(let y=0;y<512;y++){
   const py=y+y0
   while(j<bounds.length-1&&py>bounds[j][0])j++
   const [h,l,r]=bounds[j-1],[H,L,R]=bounds[j]
   const t=Math.max(0,Math.min(1,(py-h)/(H-h)))
   const left=l+t*(L-l)-x0,right=r+t*(R-r)-x0
   const fade=py<267?22:py<380?11:22
   for(let x=0;x<512;x++){
    const blend=Math.max(0,Math.min(1,(x-left)/fade,(right-x)/fade,(py-bounds[0][0])/20,(bounds.at(-1)[0]-py)/12))
    for(let b=0;b<3;b++){
     const k=(512*y+x)*4+b
     patch.data[k]=target[b]+(patch.data[k]-target[b])*blend*blend*(3-2*blend)
    }
   }
  }
  c.putImageData(patch,g*512,3584)
  // The ears have a separate chart above the forehead.
  c.drawImage(alpine,106,329,45,90,g*512+8,3592,45,90)
  c.drawImage(alpine,443,329,41,90,g*512+64,3592,41,90)
 }
 c.drawImage(alpine,81,49,410,276,1024,3840,256,256)
 c.drawImage(alpine,1253,81,470,290,1280,3840,256,256)
 c.drawImage(alpine,582,140,300,300,1024,3584,256,256)
 c.drawImage(alpine,904,173,260,290,1280,3584,256,256)
 const hair=c.createImageData(512,512)
 for(let y=0,i=0;y<512;y++)for(let x=0;x<512;x++,i+=4){
  const b=2*Math.PI*y/512,q=x*2*Math.PI/512+.018*sin(2*b+x*.011)
  const n=212+16*sin(37*q)+12*cos(73*q)+8*cos(147*q)+12*sin(13*q)+noise()*8
  hair.data.set([n,n,n,255],i)
 }
 c.putImageData(hair,1536,3584)
}
