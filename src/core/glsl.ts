import * as THREE from 'three';

/** Uniforms that the camera picture, the face paint and the overlays share. */
export const shared = {
  uVideo: { value: null as THREE.Texture | null },
  /** Visible part of the camera frame: offset xy, size zw (0..1, y up). */
  uCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
  uFlip: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uAspect: { value: 1 },
  uTime: { value: 0 },
  /** Warp centres xy (x in units of height), radius, strength. */
  uWarp: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 1, 0)) },
  uWarps: { value: 0 },
  uExposure: { value: 1 },
  uContrast: { value: 1 },
  uSat: { value: 1 },
  uShadows: { value: new THREE.Color(0, 0, 0) },
  uHighlights: { value: new THREE.Color(1, 1, 1) },
  uToning: { value: 0 },
  uVignette: { value: 0 },
  uVigColor: { value: new THREE.Color(0, 0, 0) },
  uBloom: { value: 0 },
  /** Soft light on the lead face in dark rooms: centre xy (x in units of height), radius, gain. */
  uLamp: { value: new THREE.Vector4(0.3, 0.6, 0.3, 0) },
};

/** `vec3 cameraColor(vec2 uv)`: the finished camera picture at a canvas position (0..1, y up), warped and graded. */
export const CAMERA_GLSL = /* glsl */ `
uniform sampler2D uVideo; uniform vec4 uCrop; uniform float uFlip; uniform vec2 uRes; uniform float uAspect; uniform float uTime;
uniform vec4 uWarp[10]; uniform int uWarps;
uniform float uExposure, uContrast, uSat, uToning, uVignette, uBloom; uniform vec3 uShadows, uHighlights, uVigColor; uniform vec4 uLamp;
vec2 unwarp(vec2 uv){
  vec2 p = vec2(uv.x*uAspect, uv.y);
  for(int i=0;i<10;i++){ if(i>=uWarps) break;
    vec4 w=uWarp[i]; vec2 d=p-w.xy; float r=length(d)/w.z;
    if(r<1.0){ float k=1.0-r*r; p=w.xy+d*(1.0-w.w*k*k); } }
  return vec2(p.x/uAspect, p.y);
}
vec3 rawCamera(vec2 uv){ vec2 v=uCrop.xy+uv*uCrop.zw; if(uFlip>0.5) v.x=1.0-v.x; return texture2D(uVideo, clamp(v,0.001,0.999)).rgb; }
float luma(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
vec3 graded(vec3 c, vec2 uv){
  vec2 ld=(vec2(uv.x*uAspect,uv.y)-uLamp.xy)/uLamp.z;
  c*=uExposure*(1.0+uLamp.w*exp(-dot(ld,ld)));
  c=(c-0.38)*uContrast+0.38;
  float l=luma(c);
  c=mix(vec3(l),c,uSat);
  l=clamp(l,0.0,1.0);
  vec3 tone=mix(uShadows,uHighlights,smoothstep(0.0,1.0,l));
  c=mix(c, tone*(0.35+0.65*l)+c*0.25, uToning);
  vec2 q=(uv-0.5)*vec2(min(uAspect,1.0)*0.9+0.1,1.0);
  float v=smoothstep(0.28,0.78,length(q)*1.25)*uVignette;
  return mix(c,uVigColor,v);
}
vec3 cameraColor(vec2 uv){
  vec2 s=unwarp(uv);
  vec3 c=rawCamera(s);
  if(uBloom>0.001){
    vec3 b=vec3(0.0);
    for(int i=0;i<8;i++){ float a=float(i)*0.785+0.3; float r=(i%2==0)?0.012:0.03; vec3 x=rawCamera(s+vec2(cos(a)/uAspect,sin(a))*r); b+=x*smoothstep(0.55,1.0,luma(x)); }
    c+=b*0.125*uBloom*(1.0-c*0.6);
  }
  return graded(c,uv);
}`;

/** `vec4 warpClip(vec4 clip)`: moves a vertex along with the warped picture. */
export const WARP_VERTEX_GLSL = /* glsl */ `
uniform vec4 uWarp[10]; uniform int uWarps; uniform float uAspect;
vec4 warpClip(vec4 clip){
  vec2 uv=clip.xy/clip.w*0.5+0.5; vec2 p=vec2(uv.x*uAspect,uv.y);
  for(int n=9;n>=0;n--){ if(n>=uWarps) continue;
    vec4 w=uWarp[n]; vec2 d=p-w.xy; vec2 e=d; float R=w.z;
    if(length(d)<R){ for(int k=0;k<4;k++){ float r=min(1.0,length(e)/R); float q=1.0-r*r; e=d/(1.0-w.w*q*q); } if(length(e)<R) p=w.xy+e; } }
  uv=vec2(p.x/uAspect,p.y);
  return vec4((uv*2.0-1.0)*clip.w, clip.z, clip.w);
}`;
