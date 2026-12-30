import{d as e,f as t,g as n,m as r,o as i}from"./kit-B76BKf6O.js";import{C as a,E as o,Et as s,I as c,J as l,N,O,S as f,Tt as p,f as m,ft as _,g,h,m as b,p as S,v,wt as x,y}from"./index-0U-8RpzQ.js";var C=[70,63,105,66,107,55,65,52,53,46,222,223,224,225,193,245,188,114,100,101,119,118,117,111,35,124,156,143,230,229,231,228,226,33,133,104,69,71],w=[119,100,230,117,35,143,193,122,104,69,108,71],T=13,E=16,D=-3,d=3.35,k=-2.25,A=5.9,j=null;function M(e){j??=new Map;let t=j.get(e);if(t===void 0){let n=1e9;t=e;let r=-y[e*3],i=y[e*3+1],a=y[e*3+2];for(let e=0;e<468;e++){let o=(y[e*3]-r)**2+(y[e*3+1]-i)**2+(y[e*3+2]-a)**2;o<n&&(n=o,t=e)}j.set(e,t)}return t}var u=e=>new O(e).convertLinearToSRGB(),P=class{style;mesh;warps;open=[1,1];wink=!1;winkSide=0;winkFor=0;winkWait=0;center=[new p,new p];u;geo=new a;rows=[];rest=.3;gaze=new x;light=null;browRest=[0,0,0];seen=0;constructor(e){this.style=e;let t=new Float32Array(1428),n=[],i=[],a=[];for(let t of[-1,1]){let o=t<0?C:C.map(M),s=t<0?33:M(33),c=t<0?133:M(133),l=(y[s*3]+y[c*3])/2,N=(y[s*3+1]+y[c*3+1])/2,O=i.length;for(let s=0;s<=E;s++)for(let c=0;c<=T;c++){let f=r(D,d,c/T),p=r(k,A,s/E),m=l+f*t,_=N+p,g=o.map(e=>({i:e,w:1/((y[e*3]-m)**2+(y[e*3+1]-_)**2+.12)**1.6})).sort((e,t)=>t.w-e.w).slice(0,9),h=g.reduce((e,t)=>e+t.w,0),b=(f/(e.width+.5))**2+(p/2.1)**2;if(this.rows.push({ids:g.map(e=>e.i),w:g.map(e=>e.w/h),lift:.1+.3*Math.max(0,1-b),x:f*t,y:p,side:t}),n.push(f,p),i.push(t),s<E&&c<T){let e=O+s*14+c,n=e+T+1;t>0?a.push(e,e+1,n,n,e+1,n+1):a.push(e,n,e+1,n,n+1,e+1)}}}this.geo.setAttribute(`position`,new f(t,3).setUsage(N)),this.geo.setAttribute(`aQ`,new c(n,2)),this.geo.setAttribute(`aS`,new c(i,1)),this.geo.setIndex(a);let o=()=>({value:[new s,new s]}),m=e.brow;this.u={...b,uFade:{value:0},uLit:{value:new O(1,1,1)},uEyeBeat:{value:0},uA:o(),uB:o(),uBr:o(),uReal:o(),uPts:{value:Array.from({length:w.length*2},()=>new p)},uBridge:{value:[new p,new p]},uShape:{value:new s(e.width,e.up,e.low,e.tilt)},uLid:{value:new s(e.peak,e.lidP,e.lidE,0)},uLow:{value:new x(e.lowP,e.lowE)},uIris:{value:new s(e.iris.rx,e.iris.ry,e.iris.pupilSize,e.stars)},uLash:{value:new s(e.lash,e.lashLength,e.lashCount,e.lidAmount)},cInk:{value:u(e.ink)},cWhite:{value:u(e.white)},cShade:{value:u(e.whiteShade)},cTop:{value:u(e.iris.top)},cMid:{value:u(e.iris.mid)},cLow:{value:u(e.iris.low)},cRing:{value:u(e.iris.ring)},cPupil:{value:u(e.iris.pupil)},cLid:{value:u(e.lid)},cLidGlow:{value:u(e.lidGlow)},cBrow:{value:u(m?.color??`#000`)},cRim:{value:u(m?.rim??`#fff`)},uBrow:{value:new s(m?.thick??0,m?.hide??0,m?.longer??0,+!!m)}};let g=(e,t)=>{let n=new l(this.geo,new _({defines:e,uniforms:this.u,vertexShader:L,fragmentShader:R,transparent:!0,depthWrite:!1,toneMapped:!1,blending:5,blendSrc:201,blendDst:205}));return n.frustumCulled=!1,n.renderOrder=t,n};this.mesh=g({},20),m&&this.mesh.add(g({BROW:`1`},21)),this.mesh.onBeforeRender=(e,t)=>{this.light??=t.children.find(e=>e.isHemisphereLight)??null;let n=this.light?this.light.intensity/1.15:1,i=this.light?.color,a=.5+.5*Math.min(1.15,n),o=this.u.uLit.value;if(i){let e=Math.max(i.r,i.g,i.b,.01);o.setRGB(a*r(1,i.r/e,.55),a*r(1,i.g/e,.55),a*r(1,i.b/e,.55))}};let h=e.warp??{radius:3,strength:.2};this.warps=[{at:[33,133],...h},{at:[263,362],...h}]}update(e,t,i,a,o,s={}){let c=e.local,l=e.expr,N=this.style,O=this.u,f=e=>c[e*3],p=e=>c[e*3+1],m=e=>c[e*3+2],_=(e,t)=>Math.hypot(f(e)-f(t),p(e)-p(t),m(e)-m(t)),b=[_(159,145)/_(33,133),_(386,374)/_(263,362)],S=Math.max(b[0],b[1]);this.rest=g(this.rest,Math.min(.355,Math.max(.26,S)),S>this.rest?1.6:.25,t);for(let n=0;n<2;n++){let r=n?l.blinkL:l.blinkR,i=b[n]/this.rest,a=(1-h((.88-.25*Math.max(0,Math.abs(e.yaw)-.15)-.1*l.browDown-b[n]/Math.max(.05,b[1-n]))/.12)*h((.86-i)/.12)*h((b[1-n]/this.rest-.72)/.1))*Math.min(1-v((r-.12)/.8),h((i-.5)/.4));this.open[n]=g(this.open[n],a<.1?0:a,30,t)}let[x,y]=this.open;this.winkFor=Math.min(x,y)<.2&&Math.max(x,y)>.5&&a>.8&&l.browDown<.5?this.winkFor+t:0,this.winkWait-=t,this.wink=this.winkFor>.07&&this.winkWait<0,this.winkFor>.07&&(this.winkWait=.5),this.wink&&(this.winkSide=+(y<x));let C=l.sleepy,T=l.browDown,E=l.eyesWide*(1-T),D=[this.center[0],this.center[1]],d=(p(33)+p(133)+p(263)+p(362))/4;D[0].set((f(33)+f(133))/2,((p(33)+p(133))/2+d)/2,(m(33)+m(133))/2),D[1].set((f(263)+f(362))/2,((p(263)+p(362))/2+d)/2,(m(263)+m(362))/2);let k=.05+this.open[0],A=.05+this.open[1],j=((f(468)-D[0].x)*k+(f(473)-D[1].x)*A)/(k+A),u=((p(468)-D[0].y)*k+(p(473)-D[1].y)*A)/(k+A);this.gaze.x=g(this.gaze.x,Math.max(-.62,Math.min(.62,j*1.35)),22,t),this.gaze.y=g(this.gaze.y,Math.max(-.3,Math.min(.3,(u-.12)*.9)),18,t),this.seen+=t;let P=N.brow,L=[0,0];for(let e=0;e<2;e++){let t=e?I:F,n=D[e],r=[(p(t[0])+p(t[1]))/2-n.y,(p(t[2])+p(t[3]))/2-n.y,(p(t[4])+p(t[5]))/2-n.y];if(O.uReal.value[e].set(r[0],r[1],r[2],0),L[e]=r[1],P){let t=l.browUp*(1-T*.7),n=P.gain;O.uBr.value[e].set(r[0]+P.lift+n*(t*.75-T*.55),r[1]+P.lift+n*(+t-T*.1),r[2]+P.lift+n*(t*.45+T*.75),1+T*.35)}}if(P){let e=(L[1]-L[0])*.5*(.5+l.browSkew)*P.gain;for(let t=0;t<2;t++){let n=O.uBr.value[t],r=t?e:-e;n.x+=r*.7,n.y+=r,n.z+=r*.8}}let R=n(a,.12,.55,1.6),z=r(.55,1,R)*(s.scale??1)*(1+.012*o.pulse),B=s.happy??0;for(let e=0;e<2;e++){let t=this.open[e],n=this.open[1-e],r=e?1:-1,i=h((n-t)*1.5),a=h(Math.max(l.smile*1.3,i*.9,B)-C*.4*(1-l.smile)-T*.6);O.uA.value[e].set(t*(.9+.2*E+.06*l.browUp),a,T*(1-.5*E),h(l.smile*.85+l.squint*.25)*(1-E*.6)),O.uB.value[e].set(this.gaze.x*r,this.gaze.y,(1-N.shock*E)*(s.iris??1),s.sparkle??0)}O.uLid.value.w=z,O.uFade.value=h(a*5-.35),O.uEyeBeat.value=o.pulse;let V=O.uPts.value;for(let e=0;e<w.length;e++){let t=w[e],n=M(t);V[e].set(f(t),p(t),m(t)),V[e+w.length].set(f(n),p(n),m(n))}O.uBridge.value[0].set(f(9),p(9),m(9)),O.uBridge.value[1].set(f(5),p(5),m(5));let H=this.geo.attributes.position,U=H.array;for(let e=0;e<this.rows.length;e++){let t=this.rows[e],n=D[+(t.side>0)],r=0;for(let e=0;e<t.ids.length;e++)r+=t.w[e]*c[t.ids[e]*3+2];U[e*3]=n.x+t.x,U[e*3+1]=n.y+t.y,U[e*3+2]=r+t.lift}H.needsUpdate=!0,this.mesh.visible=a>.05}dispose(){this.geo.dispose(),this.mesh.traverse(e=>e.material.dispose())}},F=[107,55,105,52,70,46],I=[336,285,334,282,300,276],L=`
${m}
${S.replace(/uniform[^;]+;/g,``)}
attribute vec2 aQ; attribute float aS;
uniform vec4 uA[2], uB[2], uBr[2], uReal[2]; uniform vec3 uPts[${w.length*2}]; uniform vec3 uBridge[2]; uniform vec4 uLid, uBrow;
varying vec2 vQ; varying float vS, vGlass; varying vec4 vA, vB, vBr, vReal; varying vec3 vSkin;
vec2 toUv(vec3 p){ vec4 c=warpClip(projectionMatrix*modelViewMatrix*vec4(p,1.0)); return c.xy/c.w*0.5+0.5; }
vec3 look(vec2 uv){ return graded(rawCamera(unwarp(uv)),uv); }
void main(){
  int i=aS>0.0?1:0; vQ=aQ; vS=aS; vA=uA[i]; vB=uB[i]; vBr=uBr[i]; vReal=uReal[i];
  // Colour of the person's own skin here: samples around the eye, the near ones count more, dark ones (hair, frames, brows) hardly.
  float k=0.011*projectionMatrix[1][1]; vec3 sum=vec3(0.0); float ws=0.0;
  vec3 cs[${w.length}]; float ls[${w.length}]; float top=0.0;
  for(int n=0;n<${w.length};n++){ vec3 q=uPts[n+i*${w.length}]; vec2 uv=toUv(q); vec2 r=vec2(0.0035/uAspect,0.0035);
    vec3 c=(look(uv+r*vec2(1.0,0.3))+look(uv+r*vec2(-0.3,1.0))+look(uv+r*vec2(-1.0,-0.3))+look(uv+r*vec2(0.3,-1.0)))*0.25; cs[n]=c; ls[n]=luma(c); top+=ls[n]; }
  top/=${w.length.toFixed(1)};
  for(int n=0;n<${w.length};n++){ vec3 q=uPts[n+i*${w.length}]; vec2 d=(position.xy-q.xy)*vec2(1.0,0.8); float w=1.0/pow(dot(d,d)+0.5,1.5)*(0.02+smoothstep(0.45,0.85,ls[n]/max(top,0.01))); sum+=cs[n]*w; ws+=w; }
  vSkin=sum/ws;
  // Glasses: a thin dark line across the bridge of the nose, with lighter skin above and below.
  float br[20]; float me=0.0, line=0.0; for(int n=0;n<20;n++){ br[n]=luma(look(toUv(mix(uBridge[0],uBridge[1],0.08+float(n)*0.04)))); me+=br[n]; }
  for(int n=3;n<17;n++) line=max(line,min(br[n-3],br[n+3])-br[n]);
  vGlass=smoothstep(0.3,0.5,line/max(me*0.05,0.03));
  vec4 mv=modelViewMatrix*vec4(position,1.0); vec4 c=warpClip(projectionMatrix*mv);
#ifdef BROW
  float near=3.0;
#else
  float near=0.5;
#endif
  vec4 nearer=projectionMatrix*(mv+vec4(0.0,0.0,near,0.0)); c.z=nearer.z/nearer.w*c.w; gl_Position=c;
}`,R=`
${m}
uniform float uFade,uEyeBeat; uniform vec3 uLit; uniform vec4 uShape,uLid,uIris,uLash,uBrow; uniform vec2 uLow;
uniform vec3 cInk,cWhite,cShade,cTop,cMid,cLow,cRing,cPupil,cLid,cLidGlow,cBrow,cRim;
varying vec2 vQ; varying float vS, vGlass; varying vec4 vA, vB, vBr, vReal; varying vec3 vSkin;
float W,op;
float closedY(float t){ float b=1.0-t*t; return mix(-0.62*b+0.02, 0.62*b-0.38, vA.y)-0.12*(1.0-vA.y)+uShape.w*t*0.6; }
float openU(float t){ float s=t-uLid.x*(1.0-t*t); float y=uShape.y*pow(max(0.0,1.0-pow(abs(s),uLid.y)),uLid.z)+uShape.w*t;
  float cut=uShape.y*(0.62+0.42*t); return mix(y,min(y,cut),vA.z); }
float openL(float t){ float y=-uShape.z*pow(max(0.0,1.0-pow(abs(t),uLow.x)),uLow.y)+uShape.w*t; return y+vA.w*0.42*uShape.z*(1.0-t*t); }
float yU(float t){ t=clamp(t,-1.0,1.0); return mix(closedY(t),openU(t),op); }
float yL(float t){ t=clamp(t,-1.0,1.0); return mix(closedY(t),openL(t),pow(min(op,1.0),0.55)); }
// Distance to a curve y(t), + above it; round ends beyond the corners.
float along(vec2 q,float f0,float f1,float e){ float t=q.x/W; float s=clamp((f1-f0)/(e*W),-2.2,2.2); float d=(q.y-f0)/sqrt(1.0+s*s); float o=max(0.0,abs(t)-1.0)*W; return o>0.0?(d<0.0?-1.0:1.0)*length(vec2(o,q.y-f0)):d; }
float spike(vec2 p,vec2 a,vec2 d,float len,float r,float bend){ d=normalize(d); vec2 n=vec2(-d.y,d.x); float h=clamp(dot(p-a,d)/len,0.0,1.0); vec2 c=a+d*h*len+n*bend*h*h; return length(p-c)-r*(1.0-h); }
float star(vec2 p,float r,float points,float inner){ float a=atan(p.x,p.y), k=3.14159265/points; a=mod(a+k,2.0*k)-k; vec2 q=length(p)*vec2(cos(a),abs(sin(a)));
  vec2 A=vec2(r,0.0),B=vec2(cos(k),sin(k))*r*inner,e=B-A,w=q-A; vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.0,1.0); return length(b)*sign(e.x*w.y-e.y*w.x)*-1.0; }
float px;
float ink(float d){ return 1.0-smoothstep(-0.7*px,0.7*px,d); }
vec4 acc=vec4(0.0);
void lay(vec3 c,float a){ a=clamp(a,0.0,1.0); acc=vec4(c*a,a)+acc*(1.0-a); }
void main(){
  float S=uLid.w; vec2 q=vQ/S; px=max(length(vec2(dFdx(q.y),dFdy(q.y))),0.004);
  W=uShape.x; op=vA.x; float t=q.x/W, e=0.02;
  float lit0=clamp(luma(vSkin)*1.25+0.18,0.25,1.0), rim=0.2+0.75*smoothstep(0.42,0.2,luma(vSkin));
#ifndef BROW
  vec3 cam=cameraColor(gl_FragCoord.xy/uRes);
  float u0=yU(t),u1=yU(t+e*(t>0.0?-1.0:1.0)), l0=yL(t), l1=yL(t+e*(t>0.0?-1.0:1.0));
  float dU=along(q,u0,u1,e), dL=along(q,l0,l1,e);
  float full=mix(openU(clamp(t,-1.0,1.0)),uShape.y,0.0);
  // --- even skin under the drawing
  vec2 h=(q-vec2(0.05,0.12))/vec2(W+0.42,mix(uShape.y,uShape.z,step(q.y,0.12))+0.45); float body=1.0-smoothstep(0.62,1.0,length(h));
  // the real brow, evened out where asked
  float bx=clamp((vQ.x+1.75)/3.6,-0.15,1.15); float ry=mix(mix(vReal.x,vReal.y,clamp(bx*2.0,0.0,1.0)),mix(vReal.y,vReal.z,clamp(bx*2.0-1.0,0.0,1.0)),step(0.5,bx));
  float real=(1.0-smoothstep(0.45,1.02,abs(vQ.y-ry)))*smoothstep(-2.95,-2.3,vQ.x)*(1.0-smoothstep(2.4,3.3,vQ.x))*uBrow.y*(1.0-vGlass);
  float cover=max(body,real*0.96); 
  vec3 sk=vSkin; float lidShade=smoothstep(0.2,1.0,1.0-abs(q.y-full*0.7)/1.2)*body; sk*=1.0-0.10*lidShade;
  lay(sk,cover);
  // --- coloured lid, from the lashes upwards
  float top=max(full,u0+0.15)+0.75, k=clamp((q.y-u0)/max(top-u0,0.1),0.0,1.0);
  float lidIn=step(u0,q.y)*(1.0-smoothstep(0.75,1.12,abs(t+0.0)*0.94));
  vec3 lidC=mix(cLid,cLidGlow,smoothstep(0.1,0.75,k));
  lay(mix(vSkin*lidC*1.25,lidC*lit0,0.45),lidIn*uLash.w*(1.0-smoothstep(0.35,1.0,k)));
  // --- the eye
  float inside=ink(dU)*ink(-dL)*step(abs(t),1.0+px)*smoothstep(0.03,0.16,op);
  if(inside>0.0){
    vec3 col=mix(cWhite,cShade,0.35*smoothstep(0.35,1.0,abs(t))); 
    vec2 R=uIris.xy*vB.z; vec2 c=vec2(vB.x,vB.y+(uShape.y-uShape.z)*0.32+0.02+vA.w*0.16); vec2 d=(q-c)/R; float r=length(d), g=d.y, hx=d.x*vS;
    float ip=px/min(R.x,R.y);
    float disc=1.0-smoothstep(1.0-ip,1.0+ip,r);
    vec3 ir=mix(cMid,cTop,smoothstep(-0.05,0.75,g)); ir=mix(ir,cLow,smoothstep(0.1,-0.95,g));
    float an=atan(d.y,d.x); float ray=0.5+0.5*sin(an*17.0+sin(an*5.0)*1.6); ir*=1.0+0.16*(ray-0.5)*smoothstep(0.35,0.7,r);
    // bright bowl at the bottom, with a hard edge
    float bowl=ink((length((d-vec2(0.0,-0.14))/vec2(0.80,0.78))-1.0)*R.x)*smoothstep(-0.05-ip,-0.05+ip,-g-0.18*(1.0-d.x*d.x)); ir=mix(ir,mix(cLow,vec3(1.0),0.28),bowl*0.62);
    ir=mix(ir,cRing,smoothstep(0.80,0.93,r));
    float pu=length(d/vec2(0.92,1.0))-uIris.z; ir=mix(ir,cPupil,1.0-smoothstep(-0.05,0.05,pu));
    col=mix(col,ir,disc);
    // shadow of the upper lid, one hard step
    float sh=ink(-(dU+0.30*min(1.0,op*1.3))); col=mix(col,col*mix(cShade,vec3(1.0),0.15)*mix(1.0,0.72,disc),sh*0.75);
    col*=uLit;
    // highlights: from the same side in both eyes
    float tw=1.0+0.06*uEyeBeat+0.05*sin(uTime*2.1)+0.12*vB.w*sin(uTime*9.0); vec2 H=vec2(d.x*vS,d.y);
    float hi, hs;
    if(uIris.w<0.5){
      vec2 a=H-vec2(-0.36,0.42); a=mat2(0.92,0.39,-0.39,0.92)*a; hi=(length(a/vec2(0.27,0.36))-tw)*0.3;
      hs=(length((H-vec2(0.40,-0.44))/vec2(0.15,0.19))-tw)*0.17; hs=min(hs,(length(H-vec2(0.52,-0.14))-0.065*tw));
    } else {
      vec2 a=(H-vec2(-0.30,0.36))*R/R.x; float ca=cos(0.22+0.1*sin(uTime*1.3)),sa=sin(0.22+0.1*sin(uTime*1.3)); a=mat2(ca,sa,-sa,ca)*a; hi=star(a,0.47*tw,5.0,0.52)-0.045;
      hs=(length((H-vec2(0.42,-0.40))/vec2(0.17,0.17))-tw)*0.17; vec2 b2=(H-vec2(0.40,0.20))*R/R.x; hs=min(hs,star(b2,0.21*(1.0+0.3*sin(uTime*3.1)),4.0,0.36)); hs=min(hs,length(H-vec2(-0.52,-0.30))-0.07*tw);
      vec2 b3=(H-vec2(-0.12,-0.62))*R/R.x; hs=min(hs,length(b3)-0.055*tw);
    }
    float hp=ip*0.8; vec3 hiC=mix(uLit,vec3(1.0),0.65);
    col=mix(col,hiC,(1.0-smoothstep(-hp,hp,hs))*0.92); col=mix(col,hiC,1.0-smoothstep(-hp,hp,hi));
    lay(col,inside);
  }
  // --- lines
  float edge=smoothstep(-1.05,0.55,t);
  float th=uLash.x*(0.42+0.58*edge)*mix(0.9,1.0,smoothstep(0.0,0.6,op)); vec3 inkC=cInk*mix(vec3(1.0),uLit,0.6);
  float cr=abs(along(q,u0+mix(0.10,0.36,op)+0.10*(1.0-t*t),u1+mix(0.10,0.36,op)+0.10*(1.0-(t-e)*(t-e)),e)-uLash.x*0.6)-0.028; lay(inkC,ink(cr)*smoothstep(-0.55,0.1,t)*(1.0-smoothstep(0.75,0.98,t))*0.6*smoothstep(0.25,0.7,op));
  float low=abs(dL)-0.034*(0.6+edge); lay(inkC,ink(low)*mix(0.25,0.9,smoothstep(-0.1,0.75,t))*step(abs(t),1.02)*smoothstep(0.1,0.3,op));
  float lash=abs(dU-0.16*th)-0.5*th;
  if(abs(t)>1.0) lash=length(vec2((abs(t)-1.0)*W,q.y-u0-0.16*th))-0.5*th;
  float o1=smoothstep(0.0,0.75,op), fl=mix(-0.42,1.0,o1), L=uLash.y*mix(0.7,1.0,o1), cnt=uLash.z;
  lash=min(lash,spike(q,vec2(W*0.985,yU(0.985)+0.05),vec2(1.0,0.42*fl),L,th*0.52,0.16*fl));
  if(cnt>1.5) lash=min(lash,spike(q,vec2(W*0.84,yU(0.84)+0.06),vec2(0.86,0.72*fl),L*0.78,th*0.42,0.14*fl));
  if(cnt>2.5) lash=min(lash,spike(q,vec2(W*0.62,yU(0.62)+0.06),vec2(0.6,0.9*fl),L*0.6,th*0.36,0.10*fl));
  if(cnt>3.5) lash=min(lash,spike(q,vec2(W*0.36,yU(0.36)+0.05),vec2(0.3,1.0*fl),L*0.44,th*0.32,0.06*fl));
  lay(cRim*lit0,ink(lash-0.055)*rim*step(0.0,q.y-l0+0.2)); lay(inkC,ink(lash));
  if(op>0.25){ float ll=spike(q,vec2(W*0.80,yL(0.80)),vec2(0.75,-0.65),L*0.36,0.05,-0.05); ll=min(ll,spike(q,vec2(W*0.60,yL(0.60)),vec2(0.45,-0.9),L*0.30,0.045,-0.04)); lay(inkC,ink(ll)*0.85*smoothstep(0.25,0.5,op)); }
  // --- frames of real glasses stay in front of the drawn eye
  float dark=1.0-smoothstep(0.38,0.62,luma(cam)/max(luma(vSkin),0.03)); vec2 re=vQ/vec2(1.75,0.95); acc*=1.0-vGlass*dark*smoothstep(0.95,1.2,length(re));
#else
  // --- ink brow through its three points
  {
    vec2 b=vQ; float x0=-1.55,x2=2.15+uBrow.z,x1=0.45; float X=clamp(b.x,x0,x2);
    float y=vBr.x*(X-x1)*(X-x2)/((x0-x1)*(x0-x2))+vBr.y*(X-x0)*(X-x2)/((x1-x0)*(x1-x2))+vBr.z*(X-x0)*(X-x1)/((x2-x0)*(x2-x1));
    float dy=vBr.x*(2.0*X-x1-x2)/((x0-x1)*(x0-x2))+vBr.y*(2.0*X-x0-x2)/((x1-x0)*(x1-x2))+vBr.z*(2.0*X-x0-x1)/((x2-x0)*(x2-x1));
    float n=(X-x0)/(x2-x0), w=uBrow.x*vBr.w*mix(1.0,0.0,pow(n,2.2))*(0.86+0.14*smoothstep(0.0,0.25,n));
    float d=(b.y-y)/sqrt(1.0+dy*dy); d=length(vec2(max(0.0,b.x<x0?(x0-b.x)-0.25*(b.y-y):b.x-x2),d))-w; float g2=smoothstep(0.35,0.6,S);
    lay(cRim*lit0,ink(d-0.07)*rim*g2); lay(cBrow*mix(vec3(1.0),uLit,0.6),ink(d)*g2);
  }
#endif
  acc*=uFade; if(acc.a<0.004) discard;
  gl_FragColor=acc;
}`;function z(n,i,a,s,c={}){let{phase:l=0,flex:N=.5,shade:O=1,segs:f=11,sides:p=8,col:m=[0,1],profile:_=e=>Math.min(1,.62+e*1.7)*(1-e**1.7)**.95+.008}=c,g=new o(n,!1,`centripetal`),h=[],b=[],S=[],v=[],x=t(),y=t(),C=t(),w=t();for(let t=0;t<=f;t++){let n=1-(1-t/f)**1.25,o=_(n);g.getPointAt(n,w),g.getTangentAt(n,x),y.crossVectors(x,i).normalize(),C.crossVectors(y,x);for(let t=0;t<=p;t++){let i=t/p*e,c=Math.cos(i),f=Math.sin(i)*(.72+.28*Math.abs(Math.sin(i)));h.push(w.x+y.x*c*a*o+C.x*f*s*o,w.y+y.y*c*a*o+C.y*f*s*o,w.z+y.z*c*a*o+C.z*f*s*o),b.push(r(m[0],m[1],t/p),n),S.push(l,N,O)}}for(let e=0;e<f;e++)for(let t=0;t<p;t++){let n=e*(p+1)+t,r=n+p+1;v.push(n,r,n+1,r,r+1,n+1)}return B(h,b,v,S)}function B(e,t,n,r){let i=new a;return i.setAttribute(`position`,new c(e,3)),i.setAttribute(`uv`,new c(t,2)),r&&i.setAttribute(`color`,new c(r,3)),i.setIndex(n),i.computeVertexNormals(),i}function V(e,n,r,i=e=>e){let a=[],o=[],s=[],c=t();for(let t=0;t<=n;t++)for(let s=0;s<=e;s++)r(s/e,t/n,c),a.push(c.x,c.y,c.z),o.push(i(s/e),t/n);for(let t=0;t<n;t++)for(let n=0;n<e;n++){let r=t*(e+1)+n,i=r+e+1;s.push(r,r+1,i,i,r+1,i+1)}return B(a,o,s)}function H(e){let t=new a,n=[],r=0;for(let t of e){let e=t.attributes.position.count;if(t.index){let e=t.index.array;for(let t=0;t<e.length;t++)n.push(e[t]+r)}else for(let t=0;t<e;t++)n.push(t+r);r+=e}for(let[n,i]of[[`position`,3],[`normal`,3],[`uv`,2],[`color`,3]]){let a=new Float32Array(r*i),o=0;for(let t of e){let e=t.attributes[n]?.array;e&&a.set(e,o),o+=t.attributes.position.count*i}t.setAttribute(n,new f(a,i))}return t.setIndex(n),t}var U=()=>({uT:{value:0},uGust:{value:1},uLag:{value:t()},uSurge:{value:0}});function W(e,t,n,r=1,a=2){return i(e,`windy${n}${r}${a}`,e=>{Object.assign(e.uniforms,t),e.vertexShader=`attribute vec3 color; uniform float uGust,uT,uSurge; uniform vec3 uLag; ${n?`varying float vSh;`:``}
`+e.vertexShader.replace(`#include <project_vertex>`,`
      { float k=uv.y, fx=color.g*pow(max(k,0.0),${a.toFixed(2)}), ph=color.r*6.283; ${n?`vSh=color.b;`:``}
        transformed += fx*(${r.toFixed(2)}*uGust*vec3(0.34*sin(uT*7.1+ph-k*3.0),0.62*sin(uT*8.3+ph*1.7-k*3.6),0.26*sin(uT*6.2+ph)) + uLag + uSurge*vec3(0.55,1.0,0.1)); }
      #include <project_vertex>`),n&&(e.fragmentShader=`varying float vSh;
`+e.fragmentShader.replace(`#include <map_fragment>`,`#include <map_fragment>
diffuseColor.rgb*=vSh;`))})}export{U as a,V as i,z as n,W as o,H as r,P as t};