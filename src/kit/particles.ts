import * as THREE from 'three';
import { softDot } from './textures.ts';

export interface Particle {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Seconds lived and seconds to live. */
  age: number; life: number;
  /** Size in cm at birth and at death. */
  s0: number; s1: number;
  /** Turn (radians) and turning speed. */
  rot: number; vr: number;
  r: number; g: number; b: number; a: number;
  /** Cell of the atlas. */
  frame: number;
  /** Pull downwards (cm/s2), slowing (1/s), sideways sway (cm/s) and its own phase. */
  gravity: number; drag: number; sway: number; seed: number;
  /** Flattened turning in the air, like a petal or confetti: 0 = always faces you, 1 = tumbles. */
  tumble: number;
}
export interface ParticleOptions {
  max: number;
  /** Sprite sheet with cols x rows cells; default is one soft dot. */
  map?: THREE.Texture; cols?: number; rows?: number;
  blending?: 'normal' | 'add';
  /** Share of life for fading in and out. */
  fadeIn?: number; fadeOut?: number;
  /** Hidden behind the head and props (default true). */
  depthTest?: boolean;
  renderOrder?: number;
  update?: (p: Particle, dt: number) => void;
}

/** Sprites that always face the camera, one draw call. Add `mesh` to head, air, torso or world; units are cm. */
export class Particles {
  readonly mesh: THREE.Mesh;
  readonly list: Particle[] = [];
  /** Overall opacity. */
  opacity = 1;
  private geo = new THREE.InstancedBufferGeometry();
  private aPos: THREE.InstancedBufferAttribute; private aCol: THREE.InstancedBufferAttribute; private aMisc: THREE.InstancedBufferAttribute;
  private mat: THREE.ShaderMaterial;
  private acc = 0;
  constructor(private o: ParticleOptions) {
    const q = new THREE.PlaneGeometry(1, 1);
    this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('uv', q.attributes.uv);
    const dyn = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(o.max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.geo.setAttribute('aPos', (this.aPos = dyn(3))); this.geo.setAttribute('aCol', (this.aCol = dyn(4))); this.geo.setAttribute('aMisc', (this.aMisc = dyn(4)));
    this.geo.instanceCount = 0;
    const map = o.map ?? softDot(); const add = o.blending === 'add';
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, uCells: { value: new THREE.Vector2(o.cols ?? 1, o.rows ?? 1) }, uOpacity: { value: 1 } },
      vertexShader: `attribute vec3 aPos; attribute vec4 aCol; attribute vec4 aMisc; uniform vec2 uCells; varying vec2 vUv; varying vec4 vCol;
        void main(){ vCol=aCol; float c=mod(aMisc.z,uCells.x), r=floor(aMisc.z/uCells.x); vUv=vec2((uv.x+c)/uCells.x, 1.0-(r+1.0-uv.y)/uCells.y);
          vec4 mv=modelViewMatrix*vec4(aPos,1.0); vec2 p=position.xy*aMisc.x; p.y*=aMisc.w; float s=sin(aMisc.y),k=cos(aMisc.y); mv.xy+=mat2(k,s,-s,k)*p; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float uOpacity; varying vec2 vUv; varying vec4 vCol;
        void main(){ vec4 t=texture2D(map,vUv); float a=t.a*vCol.a*uOpacity; if(a<0.004) discard; gl_FragColor=vec4(pow(t.rgb,vec3(0.4545))*vCol.rgb*a, ${add ? '0.0' : 'a'}); }`,
      transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = o.renderOrder ?? 50;
  }
  /** Adds one; fields you don't set get plain values. Colours are 0..1 as seen on screen. */
  emit(p: Partial<Particle>) {
    if (this.list.length >= this.o.max) this.list.shift();
    this.list.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, s0: 1, s1: p.s0 ?? 1, rot: 0, vr: 0, r: 1, g: 1, b: 1, a: 1, frame: 0, gravity: 0, drag: 0, sway: 0, seed: Math.random() * 100, tumble: 0, ...p });
  }
  /** Steady stream: calls make() `rate` times a second. */
  stream(rate: number, dt: number, make: () => Partial<Particle>) {
    this.acc += rate * dt; let n = Math.min(20, Math.floor(this.acc)); this.acc -= Math.floor(this.acc);
    while (n-- > 0) this.emit(make());
  }
  update(dt: number) {
    const { fadeIn = 0.12, fadeOut = 0.35, update } = this.o;
    let n = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i]; p.age += dt;
      if (p.age >= p.life) continue;
      this.list[n] = p;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.gravity * dt; p.vz *= k;
      p.x += (p.vx + Math.sin(p.age * 2.3 + p.seed) * p.sway) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      update?.(p, dt);
      const q = p.age / p.life, fade = Math.min(1, q / Math.max(fadeIn, 1e-3)) * Math.min(1, (1 - q) / Math.max(fadeOut, 1e-3));
      this.aPos.setXYZ(n, p.x, p.y, p.z);
      this.aCol.setXYZW(n, p.r, p.g, p.b, p.a * fade);
      this.aMisc.setXYZW(n, p.s0 + (p.s1 - p.s0) * q, p.rot, p.frame, p.tumble ? 1 - p.tumble + p.tumble * Math.cos(p.age * 7 + p.seed) : 1);
      n++;
    }
    this.list.length = n; this.geo.instanceCount = n;
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aMisc.needsUpdate = true;
    this.mat.uniforms.uOpacity.value = this.opacity; this.mesh.visible = n > 0 && this.opacity > 0.003;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
