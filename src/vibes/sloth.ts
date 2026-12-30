import { THREE, V, taperTube, canvasTexture, patch, rng, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Slow Motion: a sloth hangs over your head upside down, copies you a second and a half late and tries to put a flower behind your ear. */

const tones = new Map<string, THREE.Color>(), kept = new Map<string, unknown>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
/** Heavy shapes and pictures are made once and shared by all instances. */
const keep = <T>(id: string, make: () => T): T => { if (!kept.has(id)) kept.set(id, make()); return kept.get(id) as T; };
type Ink = THREE.ColorRepresentation | ((c: THREE.Color, p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => void);
type Bind = number | ((p: THREE.Vector3, u: number, v: number) => [number, number, number]);
const G3 = (pos: ArrayLike<number>, nor: ArrayLike<number> | null, uv: ArrayLike<number>, idx: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos as number[], 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor as number[], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv as number[], 2)); g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; };
/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], p = V();
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { at(j / nu, i / nv, p); pos.push(p.x, p.y, p.z); uv.push(j / nu, i / nv); }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = G3(pos, null, uv, idx);
  if (closed) { const n = g.attributes.normal, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
type Sdf = (x: number, y: number, z: number) => number;
const el = (x: number, y: number, z: number, a: number, b: number, c: number) => { x /= a; y /= b; z /= c; const k0 = Math.sqrt(x * x + y * y + z * z); x /= a; y /= b; z /= c; const k1 = Math.sqrt(x * x + y * y + z * z); return k1 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** A soft body: six squares blown up from the origin onto the surface of a distance function, with true normals and an even uv for fur. */
function soft(sdf: Sdf, n: number, tile = 9) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], tan = (i: number) => Math.tan(((i / n) * 2 - 1) * Math.PI * 0.25), d = [0, 0, 0], e = 0.02;
  for (let f = 0; f < 3; f++) for (const end of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      d[f] = end; d[(f + 1) % 3] = tan(i); d[(f + 2) % 3] = tan(j); const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), x = d[0] / l, y = d[1] / l, z = d[2] / l; let t = 0.2;
      for (let k = 0; k < 48; k++) { const q = sdf(x * t, y * t, z * t); if (q > -0.004) break; t += Math.max(-q * 0.9, 0.012); }
      const X = x * t, Y = y * t, Z = z * t, gx = sdf(X + e, Y, Z) - sdf(X - e, Y, Z), gy = sdf(X, Y + e, Z) - sdf(X, Y - e, Z), gz = sdf(X, Y, Z + e) - sdf(X, Y, Z - e), gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      pos.push(X, Y, Z); nor.push(gx / gl, gy / gl, gz / gl); uv.push((Math.atan(tan(i)) * t) / tile + f * 0.37 + end * 0.21, (Math.atan(tan(j)) * t) / tile + f * 0.61);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = base + i * (n + 1) + j, b = a + n + 1; if (end > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  return G3(pos, nor, uv, idx);
}
/** Tube with a rounded end or ends. */
const limb = (pts: THREE.Vector3[], r: (k: number) => number, segs: number, sides: number, squash = 1) => taperTube(pts, (k) => r(k) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (k - 0.93) / 0.07) ** 2)), segs, sides, squash);
/** Bones that stand upright at rest; shapes are modelled in place, and each vertex follows one or two bones. */
class Rig {
  readonly root = new THREE.Group(); readonly j: Record<string, THREE.Object3D> = {}; readonly m: THREE.Matrix4[] = []; readonly ids: Record<string, number> = {}; readonly at: Record<string, THREE.Vector3> = {}; private inv: THREE.Matrix4[] = []; private list: THREE.Object3D[] = [];
  add(id: string, x: number, y: number, z: number, parent?: string) {
    const o = new THREE.Object3D(), p = parent ? this.at[parent] : V(); this.at[id] = V(x, y, z); this.ids[id] = this.list.length; this.j[id] = o; o.position.set(x - p.x, y - p.y, z - p.z); o.userData.home = o.position.clone();
    (parent ? this.j[parent] : this.root).add(o); this.list.push(o); this.m.push(new THREE.Matrix4()); this.inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z)); return this;
  }
  step() { this.root.updateMatrixWorld(true); for (let i = 0; i < this.list.length; i++) this.m[i].multiplyMatrices(this.list[i].matrixWorld, this.inv[i]); }
}
const SKIN = (n: number) => `attribute vec3 aJ; uniform mat4 uJ[${n}];\n`, BONE = 'mat4 jm=uJ[int(aJ.x+0.5)]*(1.0-aJ.z)+uJ[int(aJ.y+0.5)]*aJ.z;';
/** Many small smooth parts in one draw call; each has its own colour, roughness, shine and bone. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aj: number[] = []; private rm: number[] = []; private uv: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, bind: Bind = 0, rough = 0.6, metal = 0, cell?: readonly [number, number, number, number]) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = (this.from = this.pos.length / 3), p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null; if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); m.fromBufferAttribute(N, i); fn?.(c, p, m, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.pos.push(p.x, p.y, p.z); this.nor.push(m.x, m.y, m.z); this.col.push(c.r, c.g, c.b); const b = typeof bind === 'number' ? [bind, bind, 0] : bind(p, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.aj.push(b[0], b[1], b[2]); this.rm.push(rough, metal); if (cell && U) this.uv.push(cell[0] + cell[2] * U.getX(i), cell[1] + cell[3] * U.getY(i)); else this.uv.push(0.995, 0.5); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i); return this;
  }
  private from = 0;
  /** The vertices of the newest part, to bend it further. */
  last() { return { from: this.from, to: this.pos.length / 3, pos: this.pos }; }
  geometry() { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aJ', this.aj, 3); f('aRM', this.rm, 2); f('uv', this.uv, 2); g.setIndex(this.idx); return g; }
}
const bagMaterial = (rig: Rig, o: THREE.MeshStandardMaterialParameters = {}) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'rigbag' + rig.m.length, (s) => {
  s.uniforms.uJ = { value: rig.m }; s.vertexShader = SKIN(rig.m.length) + 'attribute vec2 aRM; varying vec2 vRM;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', BONE + ' vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aRM;');
  s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;');
});
const loose = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x; };
/** An own geometry object over shared numbers, so that one instance can free it and the others keep theirs. */
const again = (g: THREE.BufferGeometry) => { const out = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); return out; };

// ---------------------------------------------------------------- fur: the body drawn many times, each time a little further out; only the hairs that reach that far are left
const LIGHTS = `struct DirL{ vec3 direction; vec3 color; }; uniform DirL directionalLights[NUM_DIR_LIGHTS]; struct HemiL{ vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemiL hemisphereLights[NUM_HEMI_LIGHTS];
  vec3 lit(vec3 n,float w){ vec3 l=vec3(0.0); for(int i=0;i<NUM_DIR_LIGHTS;i++) l+=directionalLights[i].color*max(0.0,(dot(n,directionalLights[i].direction)+w)/(1.0+w)); for(int i=0;i<NUM_HEMI_LIGHTS;i++) l+=mix(hemisphereLights[i].groundColor,hemisphereLights[i].skyColor*1.25,0.5+0.5*dot(n,hemisphereLights[i].direction)); return l*0.36; }`;
/** Heights of single hairs (red), their own tone (green), and slow clouds that part the coat into locks (blue, alpha). */
const hairs = () => keep('hairs', () => {
  const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S), T = new Float32Array(S * S), r = rng(77), G = 46, c = S / G;
  for (let i = 0; i < G * G; i++) { const cx = ((i % G) + 0.15 + r() * 0.7) * c, cy = (Math.floor(i / G) + 0.15 + r() * 0.7) * c, h = 0.42 + 0.58 * r(), t = r(), R = c * (0.62 + 0.3 * r()), n = Math.ceil(R); for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const q = 1 - Math.hypot(x, y) / R; if (q <= 0) continue; const k = ((Math.floor(cy) + y + S) % S) * S + ((Math.floor(cx) + x + S) % S), v = h * Math.min(1, q * 1.5); if (v > H[k]) { H[k] = v; T[k] = t; } } }
  const wave = (x: number, y: number, a: number) => 0.5 + 0.17 * (Math.sin((x * 3 + y) * TAU + a) + Math.sin((y * 4 - x * 2) * TAU + a * 2.3) + Math.sin((x * 5 + y * 5) * TAU + a * 3.1));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; d.set([H[k] * 255, T[k] * 255, wave(x / S, y / S, 1) * 255, wave(x / S, y / S, 4) * 255], k * 4); }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
});
interface Coat { ink: Ink; bind?: Bind; /** Length in cm, place in the stripes, strength of the stripes. */ hair: (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => [number, number, number]; /** Which way it lies. */ comb?: (p: THREE.Vector3, n: THREE.Vector3, o: THREE.Vector3) => void; }
class Pelt {
  private a: Record<string, number[]> = { position: [], normal: [], uv: [], color: [], aJ: [], aHair: [], aComb: [] }; private idx: number[] = [];
  /** `at` moves the shape after its colours and hair were worked out around its own middle. */
  add(g: THREE.BufferGeometry, o: Coat, at = V(), turn?: THREE.Quaternion, uvs = 1) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, A = this.a, base = A.position.length / 3, p = V(), n = V(), k = V(), c = new THREE.Color(), fn = typeof o.ink === 'function' ? o.ink : null; if (!fn) c.set(o.ink as THREE.ColorRepresentation);
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const u = U.getX(i), v = U.getY(i); fn?.(c, p, n, u, v); const h = o.hair(p, n, u, v); k.set(0, -0.3, 0); o.comb?.(p, n, k); if (turn) { p.applyQuaternion(turn); n.applyQuaternion(turn); k.applyQuaternion(turn); } p.add(at);
      const b = typeof o.bind === 'function' ? o.bind(p, u, v) : [o.bind ?? 0, o.bind ?? 0, 0]; A.position.push(p.x, p.y, p.z); A.normal.push(n.x, n.y, n.z); A.uv.push(u * uvs, v * uvs); A.color.push(c.r, c.g, c.b); A.aJ.push(b[0], b[1], b[2]); A.aHair.push(h[0], h[1], h[2]); A.aComb.push(k.x, k.y, k.z);
    }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(base + g.index!.getX(i)); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const k in this.a) g.setAttribute(k, new THREE.Float32BufferAttribute(this.a[k], k === 'uv' ? 2 : 3)); g.setIndex(this.idx); return g; }
}
/** `layers` = how often it is drawn. The outermost goes first, so that what it hides costs little. */
function fur(shape: THREE.BufferGeometry, rig: Rig, layers: number, o: { stripe?: string; sway?: { value: THREE.Vector3 }; tip?: number; root?: number } = {}) {
  const src = again(shape), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => 1 - i / (layers - 1)), 1)); g.instanceCount = layers;
  const m = new THREE.ShaderMaterial({ lights: true, alphaToCoverage: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uHair: { value: null }, uStripe: { value: C(o.stripe ?? '#000000').clone() }, uTip: { value: new THREE.Vector2(o.root ?? 0.42, o.tip ?? 1.12) }, uSway: { value: V() }, uJ: { value: [] } }]),
    vertexShader: `${SKIN(rig.m.length)} attribute vec3 color,aHair,aComb; attribute float aS; uniform vec3 uSway; varying vec2 vUv; varying vec3 vCol,vHair,vL; varying float vS; ${LIGHTS}
      void main(){ ${BONE} mat3 r=mat3(jm); float size=length(r[1]); vec3 n=normalize(r*normal), lean=r*aComb/max(size,1e-4)+uSway; vec3 dir=normalize(n+lean*aS); vec3 p=(jm*vec4(position,1.0)).xyz+dir*aHair.x*aS*size; vec4 mv=modelViewMatrix*vec4(p,1.0);
        vec3 N=normalize(normalMatrix*normalize(n+lean*0.45*aS*min(1.0,aHair.x*1.2))); float rim=pow(1.0-abs(dot(N,normalize(-mv.xyz))),3.0); vL=lit(N,0.35)*(1.0+rim*0.55*aS); vUv=uv; vCol=color; vHair=aHair; vS=aS; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uHair; uniform vec3 uStripe; uniform vec2 uTip; varying vec2 vUv; varying vec3 vCol,vHair,vL; varying float vS;
      void main(){ vec4 slow=texture2D(uHair,vUv*0.31); vec2 q=vUv+(slow.ba-0.5)*0.055*vS*min(1.5,vHair.x); vec4 h=texture2D(uHair,q,-0.7); float s=vS, on=1.0; if(vHair.x>0.03&&s>0.0){ float w=max(fwidth(h.r),0.02); on=clamp((h.r*1.08-s*(0.93+0.25*(slow.b-0.5)))/w+0.5,0.0,1.0); if(on<0.06) discard; }
        float z=abs(fract(vHair.y+(slow.a-0.5)*0.20+(h.g-0.5)*0.10)-0.5)*2.0; vec3 c=mix(vCol,uStripe,smoothstep(0.44,0.62,z)*clamp(vHair.z,0.0,1.0));
        float deep=smoothstep(0.08,0.95,vHair.x); c*=mix(mix(0.95,uTip.x,deep),mix(1.03,uTip.y,deep),pow(s,0.8))*(1.0+(h.g-0.5)*0.34*(0.3+0.7*deep)); c=mix(c,c*c*1.3,(1.0-s)*0.35*deep); gl_FragColor=vec4(c*vL,on);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  m.uniforms.uHair.value = hairs(); m.uniforms.uJ.value = rig.m; if (o.sway) m.uniforms.uSway = o.sway; return loose(g, m);
}

// ---------------------------------------------------------------- eyes
/** Wet eye with a deep iris: a ball that looks along +z. uPupil = half width and half height of the pupil in parts of the iris; uLid = height of the upper lid's edge (-1..1) for its shadow. */
function eyeMaterial(o: { inner: string; outer: string; ring: string; white: string; iris: number; shape: 'slit' | 'bar' | 'round'; glow?: number }) {
  const u = { uPupil: { value: new THREE.Vector2(0.3, 0.8) }, uLid: { value: 1 } }, v3 = (s: string) => { const c = C(s); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
  const pupil = { slit: 'float k=clamp(1.0-pow(abs(q.y)/uPupil.y,2.0),0.0,1.0); float pu=smoothstep(-fw,fw,uPupil.x*k-abs(q.x));', bar: 'vec2 b=abs(q-vec2(0.0,-0.10*(1.0-2.0*q.x*q.x)))-uPupil+0.16; float pu=smoothstep(fw,-fw,length(max(b,0.0))+min(max(b.x,b.y),0.0)-0.16);', round: 'float pu=smoothstep(fw,-fw,length(q/uPupil)*uPupil.x-uPupil.x);' }[o.shape];
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.07, envMapIntensity: 1.1 }), 'eye' + Object.values(o).join(), (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = 'varying vec3 vE;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; vE=normalize(position);');
    s.fragmentShader = 'uniform vec2 uPupil; uniform float uLid; varying vec3 vE;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `vec3 e=normalize(vE); vec2 q=e.xy/${o.iris.toFixed(3)}; float r=length(q)+(e.z<0.0?9.0:0.0), an=atan(q.y,q.x), fw=max(fwidth(q.x)+fwidth(q.y),0.004);
        float fib=0.5+0.25*sin(an*31.0+sin(an*9.0)*2.5)+0.25*sin(an*53.0+r*4.0); vec3 iris=mix(${v3(o.inner)},${v3(o.outer)},smoothstep(0.25,0.95,r+0.16*(fib-0.5))); iris*=0.80+0.35*fib*smoothstep(0.2,0.6,r); iris*=1.0+0.55*smoothstep(0.35,-0.8,q.y)*smoothstep(1.0,0.5,r);
        iris=mix(iris,${v3(o.ring)},smoothstep(0.80,0.97,r)); ${pupil} iris=mix(iris,vec3(0.012,0.008,0.012),pu); vec3 sc=${v3(o.white)}*(1.0-0.35*smoothstep(1.0,2.2,r)); float in1=smoothstep(1.0+fw,1.0-fw,r); diffuseColor.rgb=mix(sc,iris,in1); diffuseColor.rgb*=mix(0.35,1.0,smoothstep(0.02,0.42,uLid-e.y));`)
      .replace('#include <opaque_fragment>', `outgoingLight+=iris*in1*(1.0-pu)*${(o.glow ?? 0.18).toFixed(2)}; vec3 vn=normalize(vNormal); float g1=smoothstep(0.972,0.982,dot(vn,normalize(vec3(-0.34,0.44,0.83)))), g2=smoothstep(0.988,0.994,dot(vn,normalize(vec3(0.34,-0.26,0.9)))); outgoingLight=mix(outgoingLight,vec3(1.0),clamp(g1*0.96+g2*0.6,0.0,1.0));\n#include <opaque_fragment>`);
  });
  return Object.assign(m, { u });
}
/** Lid: part of a ball that turns about its own x axis; its edge lies `deg` below the top. */
const lidShape = (r: number, deg: number, nu = 18, nv = 8) => grid(nu, nv, (u, v, o) => { const a = u * Math.PI, b = (v < 0.999 ? v * 1.08 : 1) * deg * (Math.PI / 180), q = r * (v > 0.999 ? 0.965 : 1); o.set(Math.cos(a) * q, Math.sin(a) * Math.cos(b) * q, Math.sin(a) * Math.sin(b) * q); });

// ---------------------------------------------------------------- the sloth, modelled in head space; its head is modelled upright and turned over by its bone
const HC = V(8.8, 12.3, 4.2), EYE = V(1.72, 0.62, 3.0), EYE_SIZE = 1.08, SHOULDER = V(5.4, 17.8, 1.6), UPPER = 6.9, LOWER = 6.4, SIDES = [['L', 1], ['R', -1]] as const;
const COAT = C('#b29c76'), BROWN = C('#6d573c'), MOSS = C('#7d9040'), CREAM = C('#f0dfba'), MASK = C('#3d2a1e');
/** Middle line of the branch. */
const along = (x: number, o = V()) => o.set(x, 22.6 + 0.055 * x + 0.5 * Math.sin(x * 0.17 + 1) + 0.18 * Math.sin(x * 0.6), -1.2 + 0.6 * Math.sin(x * 0.13)), thick = (x: number) => 1.28 - 0.012 * x + 0.12 * Math.sin(x * 0.9) + 0.08 * Math.sin(x * 2.3);
function skeleton() {
  const r = new Rig().add('body', 0, 22.6, -1.2).add('head', HC.x, HC.y, HC.z).add('jaw', HC.x, HC.y - 1.05, HC.z + 0.7, 'head').add('maw', HC.x, HC.y - 1.35, HC.z + 2.6, 'head').add('tongue', HC.x, HC.y - 1.5, HC.z + 1.4, 'jaw').add('smileL', HC.x + 1.3, HC.y - 1.55, HC.z + 3.6, 'head').add('smileR', HC.x - 1.3, HC.y - 1.55, HC.z + 3.6, 'head');
  for (const [n, s] of SIDES) r.add('lid' + n, HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z, 'head').add('low' + n, HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z, 'head');
  return r.add('arm', SHOULDER.x, SHOULDER.y, SHOULDER.z).add('fore', SHOULDER.x + UPPER, SHOULDER.y, SHOULDER.z).add('hand', SHOULDER.x + UPPER + LOWER, SHOULDER.y, SHOULDER.z).add('branch', 0, 22.6, -1.2).add('vines', 0, 22.6, -1.2).add('flower', 0, 0, 0).add('snail', 0, 0, 0).add('feelers', 1.75, 1.5, 0, 'snail');
}
function coats(rig: Rig) {
  const id = rig.ids, long = new Pelt(), face = new Pelt(), moss = new Pelt();
  const ink: Ink = (c, p) => { const m = noise3(p.x * 0.45, p.y * 0.45 + 3, p.z * 0.45); c.copy(COAT).lerp(BROWN, clamp01(0.3 + m)).lerp(MOSS, clamp01(noise3(p.x * 0.3 + 7, p.y * 0.3, p.z * 0.3) * 1.3) * 0.5); };
  // hammock of a body: the belly looks up, the hair hangs down from its parting
  const BC = V(-1.6, 17.3, 0.8);
  long.add(soft((x, y, z) => { let d = el(x + 0.4, y + 0.02 * x * x * 0.4 - 0.4, z, 7.4, 2.9, 3.9); d = smin(d, el(x + 5.6, y - 0.2, z, 3.2, 2.9, 3.4), 1.5); d = smin(d, el(x - 6.4, y + 0.6, z - 1.6, 3.0, 2.8, 3.0), 2); return smin(d, el(x - 9.2, y + 2.9, z - 2.6, 2.4, 2.6, 2.4), 2); }, 8), { ink, hair: (p) => [1.5 + 0.9 * clamp01((2.4 - p.y) / 4), 0, 0], comb: (p, _n, o) => o.set(p.x * 0.03, -1.15, p.z * 0.06), bind: id.body }, BC, undefined, 1.15);
  for (const [a, b, c] of [[V(-7.4, 17.6, 1.8), V(-10.4, 19.6, 1.8), -10.2], [V(-6.0, 18.0, -0.8), V(-4.6, 20.4, -0.6), -4.4], [V(3.6, 17.8, 0.2), V(3.0, 20.6, 0.6), 3.2]] as [THREE.Vector3, THREE.Vector3, number][]) { const t = along(c); long.add(limb([a, b, V(c, t.y + 0.2, t.z + thick(c) + 0.7), V(c + 0.1, t.y + thick(c) + 0.5, t.z + 0.3)], (k) => 1.35 - 0.5 * k, 8, 8), { ink, hair: (_p, _n, _u, v) => [1.1 * (1 - v * 0.55), 0, 0], comb: (_p, _n, o) => o.set(0, -1, 0), bind: id.body }, V(), undefined, 1.2); }
  // head
  const skull: Sdf = (x, y, z) => { const ax = Math.abs(x); let d = el(x, y - 0.2, z, 4.1, 3.7, 3.6); d = smin(d, el(x, y + 0.9, z - 2.4, 2.35, 1.5, 1.55), 1.1); d = smax(d, -el(ax - EYE.x, y - EYE.y, z - 4.2, 1.15, 1.0, 1.2), 0.5); return smax(d, -el(x, y + 2.5, z - 3.4, 1.75, 1.0, 1.9), 0.35); };
  face.add(soft(skull, 9, 8), {
    ink: (c, p) => { const ax = Math.abs(p.x), front = smooth01((p.z - 0.9) / 0.9), disc = smooth01((1.02 - Math.hypot(p.x / 3.35, (p.y + 0.15) / 2.75)) / 0.22) * front, w = clamp01((ax - 1.2) / 2.2), band = smooth01((0.72 - 0.15 * w - Math.abs(p.y - 0.62 + 0.95 * w * w)) / 0.3) * smooth01((ax - 0.75) / 0.35) * smooth01((3.7 - ax) / 0.4) * front; ink(c, p, p, 0, 0); c.lerp(CREAM, disc).lerp(MASK, band * 0.94); if (p.y < -1.6 && p.y > -3.0 && p.z > 1.5 && p.z < 3.2 && ax < 0.8) c.copy(C('#7a2436')); },
    hair: (p) => { const ax = Math.abs(p.x), e = Math.hypot(ax - EYE.x, p.y - EYE.y) + (p.z < 1 ? 9 : 0), front = smooth01((p.z - 0.9) / 0.9), disc = smooth01((1.06 - Math.hypot(p.x / 3.35, (p.y + 0.15) / 2.75)) / 0.3) * front; let L = lerp(1.75, 0.17, disc); L = Math.min(L, 0.05 + Math.max(0, e - 1.0) * 0.55); if (Math.hypot(p.x, p.y + 0.35) < 1.0 && p.z > 3) L = 0.06; if (p.y < -1.5 && p.z > 1.6 && ax < 1.6 && p.z < 3.8) L = 0.02; return [L, 0, 0]; },
    comb: (p, _n, o) => o.set(p.x * 0.22, 0.95, -0.45), bind: id.head,
  }, HC, undefined, 1.25);
  face.add(soft((x, y, z) => el(x, y, z, 1.7, 0.78, 1.75), 4, 8), { ink: (c, p) => { c.copy(CREAM); if (p.y > 0.42) c.copy(C('#8f3446')); }, hair: (p) => [p.y > 0.35 ? 0.02 : 0.45, 0, 0], comb: (_p, _n, o) => o.set(0, 0.2, -0.8), bind: id.jaw }, V(HC.x, HC.y - 1.95, HC.z + 2.25), undefined, 1.2);
  for (const [n, s] of SIDES) { const at = V(HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z), lid: Ink = (c, _p, _n, _u, v) => { c.copy(MASK).lerp(C('#9c7a55'), 0.35 + 0.35 * v); if (v > 0.8) c.copy(C('#24160f')); }, hair = (_p: THREE.Vector3, _n: THREE.Vector3, _u: number, v: number): [number, number, number] => [v > 0.8 ? 0.01 : 0.16, 0, 0]; face.add(lidShape(EYE_SIZE * 1.07, 100, 12, 6), { ink: lid, hair, bind: id['lid' + n] }, at); face.add(lidShape(EYE_SIZE * 1.05, 60, 12, 5).rotateZ(Math.PI), { ink: lid, hair, bind: id['low' + n] }, at); }
  // the free arm, stretched out along +x
  const S = SHOULDER, bend: Bind = (p) => { const k = p.x - S.x; return k < UPPER + 3 ? [id.arm, id.fore, smooth01((k - UPPER + 1.7) / 3.4)] : [id.fore, id.hand, smooth01((k - UPPER - LOWER + 1.2) / 2)]; };
  face.add(limb([V(S.x - 2.2, S.y + 0.2, S.z - 1.0), V(S.x, S.y, S.z), V(S.x + UPPER * 0.5, S.y, S.z), V(S.x + UPPER, S.y, S.z), V(S.x + UPPER + LOWER * 0.55, S.y, S.z), V(S.x + UPPER + LOWER + 0.9, S.y, S.z)], (k) => 1.75 - 0.75 * k + 0.16 * Math.sin(k * 9), 16, 8), { ink: (c, p, n, u, v) => { ink(c, p, n, u, v); c.lerp(CREAM, 0.35 * smooth01((v - 0.8) / 0.2)); }, hair: (_p, _n, _u, v) => [1.35 - 0.85 * v, 0, 0], comb: (_p, _n, o) => o.set(0.55, -0.45, 0), bind: bend }, V(), undefined, 1.5);
  // moss on the branch
  const strip = grid(46, 5, (u, v, o) => { const x = lerp(-27, 27, u), a = lerp(-1.0, 1.25, v) * (0.75 + 0.35 * Math.sin(x * 1.1) * Math.sin(x * 0.43 + 1)), r = thick(x) + 0.03; along(x, o); o.y += Math.cos(a) * r; o.z += Math.sin(a) * r; }); { const ix = strip.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } strip.computeVertexNormals(); }
  moss.add(strip, { ink: (c, p) => c.copy(MOSS).lerp(C('#4f7a2a'), clamp01(0.5 + noise3(p.x, p.y, p.z))).lerp(C('#b9cf5a'), clamp01(noise3(p.x * 0.7, 4, p.z)) * 0.7), hair: (p, _n, _u, v) => [Math.max(0.05, 0.75 + 0.6 * noise3(p.x * 0.8, 1, 2)) * Math.sin(Math.min(1, v * 1.1) * Math.PI), 0, 0], comb: (_p, _n, o) => o.set(0.1, -0.25, 0.1), bind: id.branch }, V(), undefined, 6);
  return { long: long.geometry(), face: face.geometry(), moss: moss.geometry() };
}
/** Branch, leaves, claws, nose, mouth, flower and the snail. */
function details(rig: Rig) {
  const id = rig.ids, b = new Bag(), r = rng(31), at = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => g.translate(HC.x + x, HC.y + y, HC.z + z);
  { const g = grid(12, 64, (u, v, o) => { const x = lerp(-27, 27, v), a = u * TAU, q = thick(x) * (1 + 0.07 * Math.sin(a * 5 + x * 0.8) + 0.05 * Math.sin(a * 9 - x * 1.7)); along(x, o); o.y += Math.sin(a) * q; o.z -= Math.cos(a) * q; }, true); b.add(g, (c, p, n) => { const m = noise3(p.x * 0.6, p.y * 3, p.z * 3); c.copy(C('#7a5a3c')).lerp(C('#3f2c1d'), clamp01(0.45 + m)).lerp(C('#b08d63'), clamp01(m * 1.6 - 0.45)).lerp(MOSS, clamp01(n.y * 0.8 - 0.2)); }, id.branch, 0.95); }
  // twigs with leaves
  const green: Ink = (c, _p, _n, u, v) => { c.copy(C('#1f5a2a')).lerp(C('#5fa336'), clamp01(0.15 + 0.55 * v + 0.2 * Math.cos((u - 0.5) * 9))); if (Math.abs(u - 0.5) < 0.09) c.lerp(C('#b5d873'), 0.5); };
  const leafAt = (p: THREE.Vector3, L: number, w: number, rx: number, ry: number, rz: number, bone = id.branch) => { const g = grid(4, 6, (u, v, o) => { const x = u * 2 - 1, q = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * Math.pow(v, 0.8))), 0.8); o.set(x * q, -v * L, 0.35 * Math.abs(x) * q - 0.22 * L * v * v + 0.06 * Math.sin(v * 14) * Math.abs(x)); }); b.add(g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))), green, bone, 0.62); };
  for (let i = 0; i < 22; i++) { const x = i < 13 ? -25 + i * 0.95 + r() : 14.5 + (i - 13) * 1.2 + r(), p = along(x, V()); p.y += (r() - 0.35) * 1.6; p.z += 0.5 + r() * 1.2; leafAt(p, 3.2 + r() * 2.4, 0.85 + r() * 0.5, -0.5 + r() * 0.9, (r() - 0.5) * 1.6, (r() - 0.5) * 2.4 + (r() < 0.25 ? Math.PI * 0.8 : 0)); }
  for (const [x, L, s] of [[-14.5, 11, 1], [-18.5, 15, -1], [17.5, 13, 1]]) { const p = along(x, V()), pts = Array.from({ length: 6 }, (_, i) => V(p.x + 0.7 * s * Math.sin(i * 1.3), p.y - (i / 5) * L, p.z + 0.4)); b.add(taperTube(pts, () => 0.12, 18, 5), '#4f7a35', id.vines, 0.8); for (let i = 1; i < 7; i++) leafAt(pts[0].clone().lerp(pts[5], i / 7).add(V(0.7 * s * Math.sin((i / 7) * 5 * 1.3), 0, 0)), 2.1, 0.75, -0.3, 0, (i % 2 ? 1 : -1) * 1.0, id.vines); }
  // claws: long hooks
  const claw = (p: THREE.Vector3, d1: THREE.Vector3, d2: THREE.Vector3, bone: number) => b.add(taperTube([p, p.clone().addScaledVector(d1, 0.9), p.clone().addScaledVector(d1, 1.55).addScaledVector(d2, 0.8), p.clone().addScaledVector(d1, 1.5).addScaledVector(d2, 1.9)], (k) => 0.30 * Math.pow(1 - k, 0.6) + 0.03, 9, 6), (c, _p, _n, _u, v) => c.copy(C('#e9d9b4')).lerp(C('#7a6242'), smooth01((0.35 - v) * 3)), bone, 0.35);
  for (const x of [-10.2, -4.4, 3.2]) { const p = along(x, V()); for (let i = -1; i <= 1; i++) claw(V(x + i * 0.62, p.y + thick(x) + 0.55, p.z + 0.2), V(0, 0.25, -1).normalize(), V(0, -1, -0.25).normalize(), id.body); }
  for (let i = -1; i <= 1; i++) claw(V(SHOULDER.x + UPPER + LOWER + 0.7, SHOULDER.y + 0.2, SHOULDER.z + i * 0.55), V(1, 0.1, i * 0.12).normalize(), V(0.25, -1, 0).normalize(), id.hand);
  // nose, smile, mouth
  b.add(at(soft((x, y, z) => { let d = el(x, y, z, 1.12, 0.72, 0.62); for (const s of [-1, 1]) d = smax(d, -el(x - s * 0.44, y + 0.16, z - 0.52, 0.2, 0.15, 0.26), 0.12); return d; }, 6), 0, -0.45, 3.85), (c, _p, n) => c.copy(C('#2a1a16')).lerp(C('#6a4a42'), clamp01(n.y * 0.6)), id.head, 0.22);
  b.add(at(taperTube([V(0, -1.05, 4.05), V(0, -1.35, 4.08)], () => 0.09, 3, 5)), '#3a2018', id.head, 0.6); for (const [n, s] of SIDES) b.add(at(taperTube([V(0, -1.42, 4.06), V(s * 0.8, -1.72, 3.86), V(s * 1.6, -1.55, 3.36), V(s * 2.3, -0.92, 2.72)], (k) => 0.13 + 0.05 * Math.sin(k * 3), 12, 6)), '#3a2018', id['smile' + n], 0.6);
  b.add(at(grid(20, 5, (u, v, o) => { const a = u * TAU, q = 1 - v; o.set(Math.sin(a) * 1.95 * q, -2.5 + Math.cos(a) * 1.2 * q, 3.5 - 1.7 * Math.sqrt(Math.max(0, 1 - q * q))); }, true)), (c, _p, _n, _u, v) => { c.copy(C('#e88c88')).lerp(C('#a83c4c'), smooth01(v / 0.25)).lerp(C('#3a0c18'), smooth01((v - 0.2) / 0.4)); }, id.maw, 0.4);
  b.add(at(grid(10, 7, (u, v, o) => { const a = u * TAU, w = 0.98 * Math.sqrt(Math.max(0.0004, 1 - ((v - 0.42) / 0.581) ** 2)), q = Math.cos(a) * w; o.set(q, 0.15 * Math.sin(a) * Math.min(1, w * 1.4) + 0.22 * v * v + 0.14 * q * q, lerp(-1.2, 1.5, v)); }, true), 0, -1.6, 2.1), (c, _p, _n, _u, v) => c.copy(C('#d8596c')).lerp(C('#ffa3a8'), v), id.tongue, 0.4);
  // hibiscus: five frilled petals and a long stamen, opening to +z
  for (let i = 0; i < 5; i++) { const g = grid(8, 7, (u, v, o) => { const x = u * 2 - 1, w = 1.55 * Math.pow(Math.sin(Math.min(1, v * 0.86 + 0.06) * Math.PI), 0.6) * (0.35 + 0.75 * v), fr = 0.16 * Math.sin(u * 17 + i) * v * v; o.set(x * w, 0.25 + v * 3.0 + 0.12 * Math.sin(u * 11), 0.55 + 0.9 * Math.sin(v * 2.0) - 0.75 * v * v + fr - 0.3 * x * x * w + 0.22 * x); }); b.add(g.rotateZ((i / 5) * TAU), (c, _p, _n, u, v) => { c.copy(C('#ff4a5e')).lerp(C('#ff8f6a'), smooth01((v - 0.5) * 2)).lerp(C('#8a0a2e'), smooth01((0.34 - v) * 4)); c.multiplyScalar(0.92 + 0.1 * Math.cos((u - 0.5) * 34)); }, id.flower, 0.6); }
  b.add(taperTube([V(0, 0, 0.3), V(0.1, 0.25, 1.6), V(0.3, 0.7, 2.9)], (k) => 0.17 - 0.06 * k, 8, 6), '#ffd9a0', id.flower, 0.5); for (let i = 0; i < 12; i++) { const k = 0.5 + 0.5 * (i / 11), a = i * 2.4; b.add(new THREE.SphereGeometry(0.13, 5, 4).translate(0.3 * k + Math.cos(a) * 0.3, 0.7 * k + Math.sin(a) * 0.3, 0.3 + 2.6 * k), '#ffd22e', id.flower, 0.6); } b.add(taperTube([V(0, 0, 0.4), V(0, -0.1, -0.8), V(0.2, -0.7, -2.2)], () => 0.13, 6, 5), '#4f8a35', id.flower, 0.6); for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(1, 8, 5).scale(0.6, 1.4, 0.12).rotateZ(s * 1.0).translate(s * 1.3, -0.6, -0.5), '#3f8a3a', id.flower, 0.5);
  // the snail, crawling to +x, in a hurry
  const sn = id.snail; b.add(taperTube([V(-3.0, 0.15, 0), V(-1.6, 0.32, 0), V(0.4, 0.45, 0), V(1.5, 0.9, 0), V(1.9, 1.7, 0)], (k) => (0.12 + 0.55 * Math.sin(Math.min(1, k * 1.15) * 2.2)) * (k > 0.93 ? 0.8 : 1), 16, 9, 0.9), (c, _p, n) => c.copy(C('#e8b98a')).lerp(C('#b57a4e'), clamp01(-n.y)), sn, 0.35); b.add(new THREE.SphereGeometry(0.62, 10, 8).translate(1.95, 1.75, 0), '#e8b98a', sn, 0.35);
  b.add(grid(10, 46, (u, v, o) => { const a = u * TAU, w = v * TAU * 2.6, s = Math.pow(0.42, w / TAU), r = 0.60 * s * (v < 0.03 ? 0.85 : 1), d = 1.24 * s + Math.cos(a) * r; o.set(-0.75 + Math.cos(w - 0.35) * d, 2.05 + Math.sin(w - 0.35) * d, Math.sin(a) * r * 1.35); }, true), (c, _p, _n, u, v) => { c.copy(C('#e2574a')).lerp(C('#ffd08a'), smooth01(Math.sin(v * 74) * 1.6) * 0.8).lerp(C('#7a2430'), 0.35 * (0.5 - 0.5 * Math.cos(u * TAU))); }, sn, 0.25);
  b.add(new THREE.SphereGeometry(0.86, 14, 7, 0, TAU, 0, 1.72).rotateZ(-0.25).translate(1.95, 1.9, 0), (c, p) => { c.copy(C('#2aa6e0')); if (Math.abs(p.z) < 0.2) c.copy(C('#fff8ea')); }, sn, 0.15); b.add(taperTube([V(1.5, 2.55, 0.62), V(2.2, 2.3, 0.85), V(1.85, 2.15, 0.88), V(2.5, 1.85, 0.72)], () => 0.1, 6, 4), '#ffd23a', sn, 0.4);
  for (const s of [-1, 1]) { b.add(taperTube([V(2.35, 2.1, s * 0.3), V(2.75, 2.75, s * 0.42), V(3.0, 3.3, s * 0.5)], () => 0.09, 5, 5), '#e8b98a', id.feelers, 0.4); b.add(new THREE.SphereGeometry(0.3, 9, 7).translate(3.0, 3.4, s * 0.5), '#ffffff', id.feelers, 0.15); b.add(new THREE.SphereGeometry(0.17, 7, 5).translate(3.16, 3.42, s * 0.5 + 0.14), '#17101a', id.feelers, 0.1); } b.add(taperTube([V(2.35, 1.35, 0.35), V(2.62, 1.3, 0), V(2.35, 1.35, -0.35)], () => 0.05, 6, 4), '#7a3a2a', sn, 0.5);
  return b.geometry();
}

const def: VibeDef = {
  id: 'sloth',
  colors: ['#4f8f3f', '#ffd9a8'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), rig = skeleton(), shapes = keep('sloth', () => ({ ...coats(rig), bits: details(rig) })), lean = { value: V() }, layers = (n: number) => Math.round(n * (detail > 0.75 ? 1 : 0.7));
    const pelts = [fur(shapes.long, rig, layers(10), { sway: lean, root: 0.36, tip: 1.2 }), fur(shapes.face, rig, layers(9), { sway: lean, root: 0.42 }), fur(shapes.moss, rig, layers(5), { root: 0.4 })], bits = loose(again(shapes.bits), bagMaterial(rig, { envMapIntensity: 0.8 })); head.add(...pelts, bits);
    const eyeM = eyeMaterial({ inner: '#d49248', outer: '#8a4d22', ring: '#1a0c08', white: '#efe2cc', iris: 0.90, shape: 'round', glow: 0.22 }), eyeG = new THREE.SphereGeometry(EYE_SIZE, 20, 14), eyes = SIDES.map(([, s]) => { const m = loose(eyeG, eyeM); m.matrixAutoUpdate = false; m.userData = { s }; head.add(m); return m; });

    // --- butterflies
    const BN = 6, flap = { value: 0 }, wingT = keep('butterfly', () => canvasTexture(256, 128, (c) => {
      for (const [x, a, d] of [[0, '#3fb4ff', '#0b3a7a'], [128, '#ffb52e', '#c8420e']] as const) { c.save(); c.translate(x, 0); const p = new Path2D(); p.moveTo(6, 66); p.bezierCurveTo(18, 6, 86, -6, 118, 18); p.bezierCurveTo(122, 44, 96, 62, 70, 66); p.bezierCurveTo(104, 74, 104, 112, 78, 122); p.bezierCurveTo(46, 126, 16, 98, 6, 66); c.fillStyle = '#140d18'; c.fill(p); c.clip(p); const g = c.createRadialGradient(20, 62, 6, 40, 60, 78); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, a); g.addColorStop(1, d); c.fillStyle = g; for (const q of [[52, 36, 40, 24, -0.35], [56, 92, 28, 21, 0.5]]) { c.beginPath(); c.ellipse(q[0], q[1], q[2], q[3], q[4], 0, TAU); c.fill(); } c.strokeStyle = '#140d18'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(8, 66); c.lineTo(110, 14 + i * 20); c.stroke(); } c.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(108 - i * 4, 22 + (i > 2 ? 32 : 0) + i * 9, 2.8, 0, TAU); c.fill(); } c.restore(); }
    })), flyG = keep('flygeo', () => { const g = grid(4, 2, (u, v, o) => { const x = u * 2 - 1; o.set(x, 0, 0.62 - v * 1.24); }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(uv.getX(i) * 2 - 1) * 0.47 + 0.015, 1 - uv.getY(i)); return g; });
    const flyM = patch(new THREE.MeshStandardMaterial({ map: wingT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, emissive: '#ffffff', emissiveMap: wingT, emissiveIntensity: 0.28 }), 'slothfly', (s) => { s.uniforms.uFl = flap; s.vertexShader = 'uniform float uFl;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x+=mod(float(gl_InstanceID),2.0)*0.5; vEmissiveMapUv=vMapUv;').replace('#include <begin_vertex>', 'float fa=sin(uFl*(1.0+0.13*float(gl_InstanceID))+float(gl_InstanceID)*2.0)*1.05+0.32; vec3 transformed=vec3(position.x*cos(fa),abs(position.x)*sin(fa),position.z);'); });
    const flies = new THREE.InstancedMesh(again(flyG), flyM, BN); flies.frustumCulled = false; air.add(flies); const route = Array.from({ length: BN }, (_, i) => ({ k: i / BN + rnd() * 0.1, y: 6 + rnd() * 16, z: i % 3 === 0 ? 9 + rnd() * 3 : -5 - rnd() * 8, s: 1.25 + rnd() * 0.6, v: 0.10 + rnd() * 0.05, p: rnd() * 9 }));
    const dustT = keep('slothdust', () => canvasTexture(128, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.4, 'rgba(240,255,190,0.35)'); g.addColorStop(1, 'rgba(220,255,160,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#7fbf4a'; c.strokeStyle = '#3c7a2c'; c.lineWidth = 3; c.beginPath(); c.moveTo(96, 6); c.bezierCurveTo(118, 22, 116, 46, 96, 58); c.bezierCurveTo(76, 46, 74, 22, 96, 6); c.fill(); c.stroke(); c.beginPath(); c.moveTo(96, 10); c.lineTo(96, 54); c.stroke(); }));
    const dust = new Particles({ max: Math.round(80 * detail) + 8, map: dustT, cols: 2, rows: 1, fadeIn: 0.25, fadeOut: 0.35 }); air.add(dust.mesh);

    // --- skin: light that falls through leaves
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 q=uv+0.02*vec2(sin(uTime*0.4),cos(uTime*0.31)); float d=smoothstep(0.17,0.03,length((q-vec2(0.30,0.70))*vec2(1.0,0.7)))+0.8*smoothstep(0.13,0.02,length((q-vec2(0.72,0.44))*vec2(1.0,0.75)))+0.7*smoothstep(0.10,0.02,length((q-vec2(0.60,0.80))*vec2(0.8,1.0))); float side=smoothstep(0.3,1.0,1.0-abs(n.z)); return col*(1.0+0.10*d*amount)+(vec3(0.10,0.08,0.01)*d*0.6+vec3(0.05,0.15,0.03)*side)*amount*(0.3+luma(skin)); }`), m = paint.make;
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), o = new Path2D(); o.ellipse(x + s * 34, y - 46, 66, 46, s * -0.3, 0, TAU); paint.soft(m, o, 'rgba(236,104,72,0.24)', 28); }

    const calm = { value: 0 }, jungle = new Overlay(`vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float away=smoothstep(0.12,0.5,length(p*vec2(1.0,0.82)));
      float rays=0.0; for(int i=0;i<4;i++){ float k=float(i); float x=q.x*0.86+(1.0-uv.y)*0.42+0.30-k*0.21+0.012*sin(uTime*0.21+k*2.0); rays+=smoothstep(0.06,0.0,abs(x))*(0.55+0.45*sin(uTime*0.35+k*1.7)); } vec3 light=vec3(0.86,1.0,0.52)*rays*smoothstep(0.1,1.05,uv.y)*(0.10+0.20*away)+vec3(1.0,0.86,0.55)*0.22*uCalm*exp(-pow((uv.y-0.55)/0.5,2.0))*away;
      float cover=0.0; vec3 lc=vec3(0.0); float grow=smoothstep(0.0,1.0,uAmount);
      for(int i=0;i<8;i++){ float k=float(i); bool low=k<6.0; float s=mod(k,2.0)<0.5?-1.0:1.0; float j=floor(k*0.5); bool palm=low?j!=1.0:true; vec2 root=low?vec2(s*(0.5*uAspect+0.035-0.015*j),-0.035+0.05*j):vec2(s*(0.5*uAspect+0.02),1.02); float an=low?1.5708+s*(0.06+0.36*j):-1.5708-s*0.62; an+=0.045*sin(uTime*(0.8-0.5*uCalm)+k*1.9); float L=(low?0.27-0.055*j:0.17)*grow; vec2 d=q-root; vec2 e=vec2(cos(an)*d.x+sin(an)*d.y,-sin(an)*d.x+cos(an)*d.y)/max(L,0.001); e.y+=0.22*e.x*e.x*s*(low?1.0:-1.0);
        if(e.x>0.0&&e.x<1.0){ float ay=abs(e.y), w, ph=(e.x-ay*(palm?0.95:0.5))*(palm?92.0:44.0), cut=0.5+0.5*cos(ph); if(palm){ w=0.30*pow(sin(3.14159*pow(e.x*0.94+0.06,0.62)),0.8); float gap=smoothstep(0.018,0.16,ay)*smoothstep(0.35,0.75,1.0-cut+0.35*(1.0-ay/max(w,0.001)))*0.0+smoothstep(0.02,0.05,ay)*smoothstep(0.62,0.80,1.0-cut+0.45*ay/max(w,0.001)); w*=1.0-gap; } else w=0.23*pow(sin(3.14159*pow(e.x,0.78)),0.8)*(1.0+0.03*sin(e.x*40.0));
          float a1=smoothstep(w,w-0.014,ay); float rib=smoothstep(0.014,0.004,ay); vec3 g=mix(vec3(0.02,0.15,0.08),vec3(0.13,0.42,0.16),0.25+0.75*e.x)*(0.78+0.40*smoothstep(-0.02,0.02,e.y*s))*(0.82+0.18*cut)+vec3(0.30,0.46,0.14)*rib*0.7; g*=0.72+0.14*j; lc=mix(lc,g,a1); cover=max(cover,a1); } }
      a=clamp(cover*0.96+0.015,0.0,1.0)*uAmount; col=(lc*cover*0.96+light*(1.0-cover*0.7))*uAmount/max(a,0.001);`, { uniforms: { uCalm: calm }, head: 'uniform float uCalm;' });

    const aspect = jungle.material.uniforms.uAspect as THREE.IUniform<number>;
    // --- life: everything here takes too long
    const LAG = 128, log = new Float32Array(LAG * 8); let li = 0, clock = 0, tt = 0, story = 0, yawnT = 99, rate = 1, blink = 0, blinkAt = 3, seen = 0, dropT = 99, landT = 99, gx = 0, gy = 0, spin = 0, room = 0, small = 0; const j = rig.j;
    const past = (ago: number, k: number) => { let best = 0, bd = 1e9; for (let i = 0; i < LAG; i++) { const d = Math.abs(log[i * 8] - (clock - ago)); if (d < bd) { bd = d; best = i; } } return bd > 0.4 ? 0 : log[best * 8 + k]; };
    const slow = { smile: new Spring(0.35, 0.55, 1), wink: new Spring(0, 0.8, 1), up: new Spring(0, 0.55, 1), down: new Spring(0, 0.55, 1), roll: new Spring(0, 0.45, 0.9), jaw: new Spring(0, 0.6, 1), swing: new Spring(0, 0.42, 0.25), sleepy: new Spring(0, 0.6, 1) }, wob = new Wobble(0.8, 0.3, 0.8), drop = new Spring(0, 1.1, 0.35);
    const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), S = V(), T = V(), hand = V(13.2, 20.2, 3.6), elbow = V(), sh = V(), dir = V(), pole = V(), up = V(), fl = V(), XA = V(1, 0, 0), grade = { exposure: 0.98, contrast: 1.05, saturation: 1.08, shadows: '#123a22', highlights: '#fff2c0', toning: 0.22, vignette: 0.36, vignetteColor: '#0a2412', bloom: 0 };
    const WAVE = V(13.0, 20.0, 3.6), SIDE = V(18.2, 10.5, 7.5), EAR = V(9.5, 1.9, 2.6), key = (a: THREE.Vector3, b: THREE.Vector3, k: number, o: THREE.Vector3) => o.copy(a).multiplyScalar((1 - k) ** 2).addScaledVector(SIDE, 2 * k * (1 - k)).addScaledVector(b, k * k);
    return {
      head, air, paint, overlays: [jungle], grade,
      update(f, dt, _t, reveal, beat) {
        const x = f.expr; if (reveal < 0.03) { tt = story = 0; yawnT = dropT = landT = 99; hand.copy(WAVE); }
        clock += dt; { const o = (li++ % LAG) * 8; log[o] = clock; log[o + 1] = x.mouthOpen; log[o + 2] = x.smile; log[o + 3] = Math.max(x.browUp, x.eyesWide); log[o + 4] = x.browDown; log[o + 5] = x.blinkL; log[o + 6] = x.blinkR; log[o + 7] = f.roll; }
        // an open mouth: a yawn that never ends, and the whole jungle slows down
        if (f.on.mouthOpen && reveal > 0.5 && yawnT > 3.2) yawnT = 0; if (x.mouthOpen > 0.3 && yawnT > 1.6 && yawnT < 2.6) yawnT = 1.6; yawnT += dt; const yn = yawnT < 5 ? smooth01(yawnT / 1.5) * (1 - smooth01((yawnT - 2.9) / 1.6)) : 0; calm.value = damp(calm.value, yawnT < 3.6 ? 1 : 0, yawnT < 3.6 ? 4 : 1.2, dt); const cq = calm.value;
        rate = lerp(1, 0.16, cq); tt += dt * rate; grade.exposure = lerp(0.96, 0.82, cq); grade.saturation = lerp(1.1, 1.02, cq); grade.vignette = lerp(0.36, 0.78, cq); grade.toning = lerp(0.18, 0.30, cq); grade.contrast = lerp(1.06, 1.0, cq); grade.bloom = 0.3 * cq;
        // it copies you, one and a half seconds late
        const sm = slow.smile.step(0.35 + 0.65 * past(1.5, 2), dt), bu = clamp01(slow.up.step(past(1.5, 3), dt)), bd = clamp01(slow.down.step(past(1.5, 4), dt)), rl = slow.roll.step(past(1.5, 7), dt), wl = past(1.5, 5), wr = past(1.5, 6);
        wob.step(f, dt); const arrive = pop(reveal, 0.0, 0.5, 0.8), sag = drop.step(0, dt); if (seen < 0.3 && reveal >= 0.3) drop.kick(-7); seen = reveal; const vis = reveal > 0.01; for (const o of [...pelts, bits, ...eyes]) o.visible = vis;
        { const d = Math.max(20, -f.pos.z), hw = (0.6128 * d) / Math.max(1, aspect.value) * aspect.value; small = damp(small, smooth01((hw - 27) / 10), 5, dt); room = damp(room, Math.max(-3.4, Math.min(0, hw - f.pos.x - 15.5)), 3, dt); }
        // close to the camera the picture is narrow: the whole animal shuffles inwards
        rig.root.position.set((1 - clamp01(arrive)) * -4 + room, (1 - clamp01(arrive)) * 26 + sag * 0.5, 0);
        const sway = slow.swing.step(-f.roll * 0.25 + wob.rz * 0.5 + 0.03 * Math.sin(tt * 0.9), dt), beatSag = 0.12 * Math.sin(beat.pos * Math.PI * 0.5);
        j.branch.rotation.z = sway * 0.06; j.branch.position.y = 22.6 + beatSag * 0.6; j.body.position.y = j.branch.position.y;
        // small faces mean several people side by side: a short branch, so that nothing hangs into a neighbour's face
        const cut = lerp(1, 0.58, small); j.branch.scale.x = cut; j.vines.position.copy(j.branch.position); j.vines.rotation.copy(j.branch.rotation); j.vines.scale.set(cut, lerp(1, 0.22, small), 1); j.body.rotation.set(wob.rx * 0.10 + 0.02 * Math.sin(tt * 0.7), 0, sway * 0.35); j.body.scale.set(1, 1 + 0.018 * Math.sin(tt * 1.1) + 0.02 * yn, 1 + 0.02 * Math.sin(tt * 1.1));
        // the story of the flower
        story += dt * rate * (reveal > 0.5 ? 1 : 0); const st = story, W0 = 3.0, W1 = 10.4, W2 = 11.4, W3 = 16, W4 = 27; let holds = 1, k = 0; if (st < W0) k = 0; else if (st < W1) { const q = (st - W0) / (W1 - W0); k = q < 0.5 ? smooth01(q / 0.5) * 0.72 : q < 0.68 ? 0.72 - 0.03 * Math.sin(((q - 0.5) / 0.18) * Math.PI) : lerp(0.72, 1, smooth01((q - 0.68) / 0.32)); } else if (st < W2) { k = 1; } else if (st < W3) { k = 1 - smooth01((st - W2) / (W3 - W2)); holds = 0; } else holds = 0; if (st > W4) { story = 0; dropT = 0; }
        const napping = st > W0 && st < W1 && (st - W0) / (W1 - W0) > 0.46 && (st - W0) / (W1 - W0) < 0.68 ? 1 : 0;
        const greet = (1 - smooth01(k * 4)) * (st < W0 + 1 || st > W3 - 1 ? 1 : 0); key(WAVE, EAR, k, T); T.x += greet * 1.5 * Math.sin(tt * 1.7) + 0.6 + 1.9 * k * k; T.y += greet * 0.5 * Math.cos(tt * 3.4) + 0.5 * (1 - k) + 1.3 * k; T.z += 1.6 * k; hand.lerp(T, 1 - Math.exp(-3.2 * dt));
        // shoulder and two long bones
        sh.copy(SHOULDER).sub(rig.at.body).applyEuler(j.body.rotation).add(j.body.position); dir.copy(hand).sub(sh); const reach = Math.min(dir.length(), (UPPER + LOWER) * 0.985); dir.normalize(); pole.set(0.75 + 0.5 * k, 0.25 - k * 0.2, 0.75 + 0.3 * k).addScaledVector(dir, -pole.dot(dir)).normalize(); const ca = Math.min(1, Math.max(-1, (UPPER ** 2 + reach ** 2 - LOWER ** 2) / (2 * UPPER * reach))), sa = Math.sqrt(1 - ca * ca); elbow.copy(sh).addScaledVector(dir, UPPER * ca).addScaledVector(pole, UPPER * sa); T.copy(sh).addScaledVector(dir, reach);
        j.arm.position.copy(sh); j.arm.quaternion.setFromUnitVectors(XA, S.copy(elbow).sub(sh).normalize()); j.fore.position.copy(elbow); j.fore.quaternion.setFromUnitVectors(XA, S.copy(T).sub(elbow).normalize()); j.hand.position.copy(T); Q.setFromUnitVectors(XA, S.lerp(up.set(-1.0 * k, lerp(1, -0.45, smooth01(k * 1.5)), 0.2), 0.55 + 0.35 * k).normalize()); Q2.setFromAxisAngle(up.set(0, 0, 1), greet * 0.38 * Math.sin(tt * 1.7 - 0.9)); j.hand.quaternion.copy(Q2).multiply(Q);
        // flower: in the claws, then behind the ear
        S.set(1.7, -0.5, 0.35).applyQuaternion(j.hand.quaternion).add(T); P.copy(EAR); P.x -= room; fl.copy(S); if (!holds) fl.copy(P); else if (st > W1 - 0.8) fl.lerp(P, smooth01((st - W1 + 0.8) / 1.2)); E.set(-0.1, holds ? lerp(-0.1, 0.38, k) : 0.38, 0.3 + 0.1 * Math.sin(tt * 1.3) * (1 - k)); j.flower.position.copy(fl); j.flower.quaternion.setFromEuler(E); dropT += dt; if (dropT < 1.2) { j.flower.position.copy(EAR).add(P.set(dropT * 5, -60 * dropT * dropT, dropT * 6)); j.flower.rotation.z += dropT * 5; } const born = dropT < 1.2 ? 1 : dropT < 2 ? smooth01((dropT - 1.2) / 0.8) : 1; j.flower.scale.setScalar(Math.max(0.0001, 0.92 * born * pop(reveal, 0.55, 0.4) * (1 + 0.04 * beat.pulse)));

        // head: upside down, near your forehead; sinks when it nods off
        const lookUp = clamp01(slow.sleepy.step(napping, dt)); spin = damp(spin, 0.16 * Math.sin(tt * 0.33) + (st > W2 && st < W3 ? 0.35 : 0), 0.8, dt); gx = damp(gx, landT < 4 ? 0 : -0.15 + 0.3 * k * holds, 1.4, dt); gy = damp(gy, k > 0.3 && holds ? -0.4 : 0.05, 1.4, dt);
        P.copy(HC).sub(rig.at.body).applyEuler(j.body.rotation).add(j.body.position); j.head.position.copy(P); j.head.position.y += 0.25 * Math.sin(tt * 1.1) - 0.5 * lookUp + 0.4 * yn; j.head.position.z += 0.3 * yn; Q.setFromAxisAngle(up.set(0, 0, 1), Math.PI - 0.20 + rl * 0.9 + spin + sway * 0.5); Q2.setFromEuler(E.set(0.04 - 0.30 * yn + 0.16 * lookUp + 0.04 * Math.sin(tt * 0.8), -(gx * 0.9) - 0.16, 0, 'YXZ')); E.order = 'XYZ'; j.head.quaternion.copy(Q).multiply(Q2); j.head.scale.setScalar(1.25);
        const jw = clamp01(slow.jaw.step(yawnT < 5 ? 0 : past(1.5, 1) * 0.5, dt) + yn); j.jaw.rotation.x = 0.95 * jw - 0.03; j.maw.scale.set(0.75 + 0.25 * jw, Math.max(0.01, jw * 1.1), 1); j.tongue.rotation.x = -0.3 * jw; j.tongue.scale.set(1, 1 + 0.6 * jw, 1 + 0.15 * jw); for (const [n, s] of SIDES) { j['smile' + n].rotation.set(0, 0, s * (0.42 * (sm - 0.45) + 0.12 * yn - 0.3 * bd)); j['smile' + n].scale.set(0.92 + 0.2 * sm - 0.12 * jw, 1, 1); }
        // eyelids: heavy, and a blink takes a whole second
        blinkAt -= dt * rate; if (blinkAt < 0) { blinkAt = 4 + rnd() * 3; blink = 1; } blink = Math.max(0, blink - dt * rate * 0.9); const own = Math.sin(blink * Math.PI); let edge = 0; eyeM.u.uPupil.value.setScalar(0.50 + 0.2 * bu);
        SIDES.forEach(([n, s]) => { const mine = s > 0 ? wl : wr, shut = clamp01(Math.max(own, smooth01(mine * 1.2), yn * 1.15, lookUp)); edge = lerp(34 + 32 * bu - 20 * bd - 6 * sm, -32, shut); j['lid' + n].rotation.set((-(edge + 10) * Math.PI) / 180, 0, s * (-0.24 - 0.2 * bd + 0.1 * bu), 'ZXY'); j['low' + n].rotation.set(-0.42 * clamp01(sm - 0.3) - 0.25 * yn, 0, s * -0.12, 'ZXY'); }); eyeM.u.uLid.value = Math.sin((edge * Math.PI) / 180);
        // the snail overtakes along the branch
        { const sk = ((tt * 0.075 + 0.62) % 1.35), sx = lerp(-25, 25, sk), push = Math.sin(tt * 7); along(sx, P); P.y += thick(sx) + 0.2; P.z += 1.0; along(sx + 1, S); j.snail.position.copy(P).sub(rig.at.branch); j.snail.position.x *= cut; j.snail.position.applyEuler(j.branch.rotation).add(j.branch.position); j.snail.rotation.set(0, 0, 0.055); j.snail.scale.set(1.25 * (1 + 0.07 * push), 1.25 * (1 - 0.05 * push), 1.25).multiplyScalar(sk > 1.02 ? 0.0001 : 1); j.feelers.rotation.z = -0.12 + 0.12 * Math.sin(tt * 5); }
        lean.value.set(wob.rz * 0.7 + 0.06 * Math.sin(tt * 1.2), 0, 0.04 * Math.sin(tt * 0.9)); rig.step();
        eyes.forEach((o) => { const s = o.userData.s; M2.makeRotationFromEuler(E.set(gy + (landT < 4 ? 0.3 : 0), gx * 0.8 - s * (landT < 4 ? 0.45 : 0.02), 0, 'YXZ')); E.order = 'XYZ'; M.makeTranslation(HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z).multiply(M2); o.matrix.multiplyMatrices(rig.m[rig.ids.head], M); o.matrixWorldNeedsUpdate = true; });

        // butterflies overtake; raised brows call one onto its nose
        flap.value += dt * rate * 17; landT += dt; if (f.on.browUp && reveal > 0.9 && landT > 5 && yawnT > 4) landT = 0; const sit = landT < 5 ? smooth01(landT / 1.1) * (1 - smooth01((landT - 4) / 0.9)) : 0; S.set(HC.x, HC.y - 0.35, HC.z + 4.9).applyMatrix4(rig.m[rig.ids.head]).applyQuaternion(f.quat);
        for (let i = 0; i < BN; i++) { const r = route[i]; r.k += dt * rate * r.v; if (r.k > 1) { r.k -= 1; r.y = 5 + rnd() * 17; } const bx = lerp(-30, 30, r.k), by = r.y + 2.2 * Math.sin(tt * 1.6 + r.p) + 0.9 * Math.sin(tt * 4.1 + r.p); P.set(bx, by, r.z + 2 * Math.sin(tt * 1.1 + r.p)); if (r.z > 0 && Math.abs(bx) < 12) P.y = Math.max(P.y, 11 + (12 - Math.abs(bx)) * 0.6); E.set(0.75 + 0.2 * Math.sin(tt * 2 + r.p), 0.9, 0.3 * Math.cos(tt * 1.6 + r.p), 'YXZ'); Q.setFromEuler(E); let sc = r.s * reveal; if (i === 0 && sit > 0) { P.lerp(S, sit); Q.slerp(Q2.setFromEuler(E.set(1.15, 0.2, 0.1)), sit); sc *= lerp(1, 0.9, sit); } M.compose(P, Q, T.setScalar(Math.max(0.0001, sc))); flies.setMatrixAt(i, M); } E.order = 'XYZ'; flies.instanceMatrix.needsUpdate = true;
        dust.stream(9 * detail * rate, dt, () => { const near = rnd() < 0.2, s = rnd() < 0.5 ? -1 : 1, lf = rnd() < 0.10; return { x: near ? s * (12 + rnd() * 5) : (rnd() - 0.5) * 46, y: lf ? 26 : -16 + rnd() * 44, z: near ? 8 : -8 - rnd() * 12, vx: rnd() - 0.5, vy: lf ? -4 - rnd() * 3 : 0.4 + rnd(), sway: lf ? 6 : 1.5, life: lf ? 6 : 3 + rnd() * 3, s0: lf ? 1.6 : 0.4 + rnd() * 0.5, frame: lf ? 1 : 0, rot: rnd() * 6, vr: lf ? 1 : 0, tumble: lf ? 0.6 : 0, a: 0.8 }; }); dust.opacity = reveal; dust.update(dt * lerp(1, 0.3, cq));
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); flies.dispose(); dust.dispose(); paint.dispose(); jungle.dispose(); },
    };
  },
};
export default def;
