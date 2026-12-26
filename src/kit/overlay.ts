import * as THREE from 'three';
import { shared } from '../core/glsl.ts';

/**
 * A full-screen effect drawn over everything (speed lines, film scratches, light leaks, letterbox).
 * The fragment code sets `col` (vec3) and `a` (float). At hand: vec2 uv (0..1, y up), vec2 p (centred on the lead face,
 * in units of picture height), float uAspect, uTime (s), uAmount (reveal 0..1), uBeat (pulse), uFaceR (face radius in picture heights),
 * and hash21(vec2), noise(vec2), fbm(vec2).
 */
export class Overlay {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  constructor(fragment: string, opts: { blending?: 'normal' | 'add' | 'multiply'; uniforms?: Record<string, THREE.IUniform>; head?: string } = {}) {
    const mode = opts.blending ?? 'normal';
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...opts.uniforms, uAspect: shared.uAspect, uTime: shared.uTime, uAmount: { value: 0 }, uBeat: { value: 0 }, uFace: { value: new THREE.Vector2(0.5, 0.5) }, uFaceR: { value: 0.15 } },
      vertexShader: 'varying vec2 uv_; void main(){ uv_=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `varying vec2 uv_; uniform float uAspect,uTime,uAmount,uBeat,uFaceR; uniform vec2 uFace;
        float hash21(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
        float noise(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 q){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*noise(q); q*=2.03; a*=0.5; } return s; }
        ${opts.head ?? ''}
        void main(){ vec2 uv=uv_; vec2 p=(uv-uFace)*vec2(uAspect,1.0); vec3 col=vec3(0.0); float a=0.0;
          ${fragment}
          a=clamp(a,0.0,1.0);
          gl_FragColor=${mode === 'add' ? 'vec4(col*a,1.0)' : mode === 'multiply' ? 'vec4(mix(vec3(1.0),col,a),1.0)' : 'vec4(col*a,a)'}; }`,
      depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: mode === 'multiply' ? THREE.ZeroFactor : THREE.OneFactor,
      blendDst: mode === 'add' ? THREE.OneFactor : mode === 'multiply' ? THREE.SrcColorFactor : THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 900;
  }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}
