// Freestanding, perspective-correct software renderer for devices without WebGL.
// Build with zig cc --target=wasm32-freestanding -nostdlib -O3 -Wl,--no-entry -Wl,--export-dynamic -Wl,--export=__heap_base -Wl,--export-memory src/raster.c -o public/park.wasm
typedef unsigned int uint;
typedef struct {float x,y,z,r,g,b,u,v,m;} Vertex;
typedef struct {float x,y,z,r,g,b,radius;} Glow;
static uint *pixels,*atlas;
static float *depth;
static int W,H;
static float F, cx,cy,cz,sn,cs,sp,cp;
static inline float mn(float a,float b){return a<b?a:b;}
static inline float mx(float a,float b){return a>b?a:b;}
static inline uint rgb(float r,float g,float b){return (uint)mn(255,r)|((uint)mn(255,g)<<8)|((uint)mn(255,b)<<16)|0xff000000;}
static inline void rotate(float *v){
 float x=v[0]-cx,y=v[1]-cy,z=cz-v[2];
 float d=x*sn+z*cs;
 v[0]=x*cs-z*sn;v[1]=y*cp-d*sp;v[2]=d*cp+y*sp;
}
static inline Vertex interp(Vertex a,Vertex b){
 float t=(.08f-a.z)/(b.z-a.z);
 return (Vertex){a.x+t*(b.x-a.x),a.y+t*(b.y-a.y),.08f,a.r+t*(b.r-a.r),a.g+t*(b.g-a.g),a.b+t*(b.b-a.b),a.u+t*(b.u-a.u),a.v+t*(b.v-a.v),a.m};
}
static inline Vertex project(Vertex a){
 float q=1/a.z;
 a.x=W*.5f+a.x*F*q; a.y=H*.5f-a.y*F*q;
 a.z=q;a.u*=q;a.v*=q; a.r*=q;a.g*=q;a.b*=q;
 return a;
}
static void draw(Vertex a,Vertex b,Vertex c){
 a=project(a);b=project(b);c=project(c);
 float top=mn(a.y,mn(b.y,c.y)),bottom=mx(a.y,mx(b.y,c.y));
 float left=mn(a.x,mn(b.x,c.x)),right=mx(a.x,mx(b.x,c.x));
 if(top>=H||bottom<0||left>=W||right<0)return;
 int x0=mx(0,__builtin_ceilf(left)),x1=mn(W-1,right),y0=mx(0,__builtin_ceilf(top)),y1=mn(H-1,bottom);
 float dx1=b.x-a.x,dy1=b.y-a.y,dx2=c.x-a.x,dy2=c.y-a.y;
 float det=dx1*dy2-dx2*dy1;
 if(__builtin_fabsf(det)<.00001f)return;
 float d=1/det,ds=dy2*d,dt=-dy1*d,es=-dx2*d,et=dx1*d;
 int m=(int)a.m,off=((m&3)<<9)+((m>>2)<<20);
 for(int y=y0;y<=y1;y++){
  float s=ds*(x0-a.x)+es*(y-a.y),t=dt*(x0-a.x)+et*(y-a.y);
  int start=x0,end=x1;
  if(x1-x0>12){
   float l=0,r=x1-x0,dh=-ds-dt;
   if(ds>0)l=mx(l,-s/ds);else if(ds<0)r=mn(r,-s/ds);
   if(dt>0)l=mx(l,-t/dt);else if(dt<0)r=mn(r,-t/dt);
   if(dh>0)l=mx(l,(s+t-1)/dh);else if(dh<0)r=mn(r,(s+t-1)/dh);
   if(l>r+.01f)continue;
   start+=(int)l;end=x0+(int)r;
   s+=(start-x0)*ds;t+=(start-x0)*dt;
  }
  int k=y*W+start;
  for(int x=start;x<=end;x++,k++,s+=ds,t+=dt){
   float h=1-s-t;
   if(s<-.00003f||t<-.00003f||h<-.00003f)continue;
   float q=a.z*h+b.z*s+c.z*t;
   if(depth[k]>=q)continue;
   float z=1/q;
   uint tex=0xffffffff;
   if(m){
    float u=(a.u*h+b.u*s+c.u*t)*z,v=(a.v*h+b.v*s+c.v*t)*z;
    tex=atlas[off+((int)(u*512+32768)&511)+(((int)(v*512+32768)&511)<<11)];
    if(tex<0x68000000)continue;
   }
   float fog=mn(.985f,mx(0,(z-5)*.011f));
   float coef=z*(1-fog)*.00392157f;
   float r=(a.r*h+b.r*s+c.r*t)*(tex&255)*coef+fog*48;
   float g=(a.g*h+b.g*s+c.g*t)*((tex>>8)&255)*coef+fog*76;
   float bl=(a.b*h+b.b*s+c.b*t)*((tex>>16)&255)*coef+fog*126;
   pixels[k]=rgb(r,g,bl);depth[k]=q;
  }
 }
}
static void glow(Glow g){
 rotate(&g.x);
 if(g.z<.15f)return;
 float u=W*.5f+F*g.x/g.z,v=H*.5f-F*g.y/g.z,r=mn(F*.58f,mx(1.75f,F*g.radius/g.z));
 if(u+r<0||u-r>=W||v+r<0||v-r>=H)return;
 int y0=mx(0,v-r),y1=mn(H-1,v+r),x0=mx(0,u-r),x1=mn(W-1,u+r);
 float q=1/mx(.05f,g.z-.045f),rr=1/(r*r);
 for(int y=y0;y<=y1;y++){
  float yy=(y-v)*(y-v)*rr;
  for(int x=x0,k=y*W+x0;x<=x1;x++,k++){
   if(depth[k]>q)continue;
   float d=yy+(x-u)*(x-u)*rr;
   if(d>=1)continue;
   float a=(1-d)*(1-d)*(.28f/(1+25*d)+1.65f/(1+1400*d));
   uint p=pixels[k];
   pixels[k]=rgb((p&255)+g.r*a,((p>>8)&255)+g.g*a,((p>>16)&255)+g.b*a);
  }
 }
}
__attribute__((visibility("default")))
void render(uint *frame,float *zb,uint *tex,Vertex *tri,int n,Glow *light,int count,int w,int h,float f,float x,float y,float z,float s,float c,float pitchS,float pitchC,float *groups,int moving){
 W=w;H=h;F=f;cx=x;cy=y;cz=z;sn=s;cs=c;sp=pitchS;cp=pitchC;
 pixels=frame;depth=zb;atlas=tex;
 if(moving!=2)for(int k=0;k<w*h;k++)depth[k]=0;
 float hh=.5f*H/F,ww=.5f*W/F,rw=__builtin_sqrtf(1+ww*ww),rh=__builtin_sqrtf(1+hh*hh);
 int small=0;
 for(int i=0;i<n;i++,tri+=3){
  if(groups&&!(i&63)){
   float *p=groups+(i>>6)*4,rad=p[3],center[3]={p[0],p[1],p[2]};
   rotate(center);
   float d=center[2];
   if(__builtin_fabsf(center[0])>ww*d+rw*rad || __builtin_fabsf(center[1])>hh*d+rh*rad || d+rad<.08f){
    i+=63;tri+=63*3;continue;
   }
   small=moving&&d-rad>20;
  }
  if(small&&tri->m>=5 && i%6>=4)continue;
  Vertex a=tri[0],b=tri[1],c=tri[2];
  rotate(&a.x);rotate(&b.x);rotate(&c.x);
  if(a.z<.08f&&b.z<.08f&&c.z<.08f)continue;
  float hlim=.5f*H/F,wlim=.5f*W/F;
  if((a.x>a.z*wlim&&b.x>b.z*wlim&&c.x>c.z*wlim)||
     (-a.x>a.z*wlim&&-b.x>b.z*wlim&&-c.x>c.z*wlim)||
     (a.y>a.z*hlim&&b.y>b.z*hlim&&c.y>c.z*hlim)||
     (-a.y>a.z*hlim&&-b.y>b.z*hlim&&-c.y>c.z*hlim))continue;
  if(a.z>=.08f&&b.z>=.08f&&c.z>=.08f){draw(a,b,c);continue;}
  Vertex t[3]={a,b,c},p[4]; int j=0;
  for(int k=0;k<3;k++){
   Vertex v=t[k],u=t[(k+1)%3];
   if(v.z>=.08f)p[j++]=v;
   if((v.z<.08f)!=(u.z<.08f))p[j++]=interp(v,u);
  }
  draw(p[0],p[1],p[2]);if(j==4)draw(p[0],p[2],p[3]);
 }
 for(int i=0;i<count;i++)glow(light[i]);
}
