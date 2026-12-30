import { THREE, V, mat, taperTube, lathe, canvasTexture, patch, rng, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Cat Hat: a big long-haired ginger cat has moved onto your head, cushion and all. It yawns when you do and pushes your cup off when you wink. */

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
const orb = (r: number, n: number, s: [number, number, number] = [1, 1, 1]) => soft((x, y, z) => el(x, y, z, r * s[0], r * s[1], r * s[2]), n);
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

// ---------------------------------------------------------------- the cat, modelled in head space
const HC = V(0.3, 16.3, 6.6), EYE = V(2.2, 0.72, 2.95), EYE_SIZE = 1.52, HINGE = V(0, -1.75, 0.5), CUP = V(-9.5, 11.6, 4.4), SIDES = [['L', 1], ['R', -1]] as const;
const TAIL = [V(6.5, 14.6, -6.5), V(10.2, 15.0, -4.4), V(12.2, 12.6, -1.6), V(12.7, 8.4, 0), V(12.3, 3.8, 0.6), V(12.3, 0.2, 1.1), V(13.6, -2.2, 1.3)];
function skeleton() {
  const r = new Rig().add('body', 0, 12.5, -3).add('head', HC.x, HC.y - 1.6, HC.z - 3.2, 'body').add('jaw', HC.x + HINGE.x, HC.y + HINGE.y, HC.z + HINGE.z, 'head').add('tongue', HC.x, HC.y - 2.05, HC.z + 1.6, 'jaw').add('maw', HC.x, HC.y - 1.9, HC.z + 2.5, 'head');
  for (const [n, s] of SIDES) r.add('ear' + n, HC.x + s * 3.1, HC.y + 3.0, HC.z - 0.4, 'head').add('lid' + n, HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z, 'head').add('low' + n, HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z, 'head').add('leg' + n, s * 4.6, 14.2, 4.6, 'body').add('paw' + n, s * 4.9, 11.6, 9.2, 'leg' + n);
  for (let i = 0; i < 5; i++) r.add('tail' + i, TAIL[i].x, TAIL[i].y, TAIL[i].z, i ? 'tail' + (i - 1) : 'body');
  return r.add('cup', CUP.x, CUP.y, CUP.z).add('toy', 0, 0, 0);
}
const GINGER = C('#d9762a'), DEEP = C('#a8480f'), CREAM = C('#fbe3bf'), WHITE = C('#fff6e8'), APRICOT = C('#f0a455');
/** Three coats: the long one (body, tail, bib), the face, the legs. */
function coats(rig: Rig) {
  const id = rig.ids, long = new Pelt(), face = new Pelt(), legs = new Pelt();
  const body = V(0, 14.8, -3.2), fine = 1.45;
  long.add(soft((x, y, z) => { const ax = Math.abs(x); let d = el(x, y, z + 0.6, 8.2, 4.4, 7.2); d = smin(d, el(ax - 4.4, y + 0.5, z - 5.4, 3.2, 3.0, 3.4), 2); d = smin(d, el(ax - 6.9, y + 0.9, z + 2.2, 3.4, 3.7, 4.8), 1.6); return smin(d, el(x, y - 0.8, z - 6.2, 4.2, 3.6, 3.8), 2); }, 7), {
    ink: (c, p) => { c.copy(GINGER).lerp(APRICOT, clamp01(0.4 - p.y * 0.1)).lerp(CREAM, clamp01((-1.6 - p.y) / 2.4) * 0.8); }, hair: (p) => [1.75 + 0.25 * noise3(p.x * 0.5, p.y * 0.5, p.z * 0.5), Math.abs(p.x) * 0.2 + p.z * 0.22, clamp01((p.y + 1.5) / 2) * 0.85], comb: (p, _n, o) => o.set(p.x * 0.07, -0.6, -0.55), bind: id.body,
  }, body, undefined, fine);
  long.add(orb(1, 4, [3.5, 1.9, 2.2]), { ink: WHITE, hair: () => [1.6, 0, 0], comb: (p, _n, o) => o.set(p.x * 0.14, -1.2, 0.2), bind: id.body }, V(0.2, 12.7, 6.0), undefined, fine);
  const tail = limb(TAIL, (k) => 0.95 + 0.25 * Math.sin(k * 3), 18, 8);
  long.add(tail, { ink: (c, _p, _n, _u, v) => { c.copy(GINGER).lerp(APRICOT, 0.3).lerp(CREAM, smooth01((v - 0.86) / 0.1)); }, hair: (_p, _n, _u, v) => [1.05 + 0.5 * Math.sin(v * 2.6) + 0.2 * v, v * 6.2, 0.95 * (1 - smooth01((v - 0.84) / 0.06))], comb: (p, _n, o) => { let k = 0, b = 1e9; TAIL.forEach((t, i) => { const d = t.distanceTo(p); if (d < b) { b = d; k = i; } }); o.copy(TAIL[Math.min(6, k + 1)]).sub(TAIL[Math.max(0, k - 1)]).normalize().multiplyScalar(0.7); },
    bind: (_p, _u, v) => { const k = Math.min(3.999, Math.max(0, v * 6 - 0.6)), i = Math.floor(k); return [id['tail' + i], id['tail' + (i + 1)], smooth01(k - i)]; } }, V(), undefined, 1.6);
  // face
  const skull: Sdf = (x, y, z) => { const ax = Math.abs(x); let d = el(x, y - 0.4, z + 0.3, 5.0, 4.2, 4.4); d = smin(d, el(ax - 2.7, y + 1.3, z - 0.6, 2.7, 2.2, 2.8), 1.5); d = smin(d, el(x, y - 0.1, z - 3.0, 1.25, 2.0, 1.5), 1.4); d = smax(d, -el(ax - EYE.x, y - EYE.y, z - 4.5, 1.6, 1.35, 1.5), 0.7); d = smin(d, el(ax - 0.98, y + 1.3, z - 3.85, 1.38, 1.08, 1.2), 0.5); return smax(d, -el(x, y + 3.5, z - 4.0, 2.15, 1.55, 2.9), 0.4); };
  const eyeDist = (p: THREE.Vector3) => Math.hypot(Math.abs(p.x) - EYE.x, p.y - EYE.y) + (p.z < 1 ? 9 : 0), pad = (p: THREE.Vector3) => Math.min(Math.hypot((Math.abs(p.x) - 0.95) / 1.5, (p.y + 1.3) / 1.2), 9) + (p.z < 3 ? (3 - p.z) : 0);
  face.add(soft(skull, 10, 8), {
    ink: (c, p) => { const e = eyeDist(p), m = pad(p), blaze = Math.exp(-((p.x / (0.55 + 0.25 * Math.max(0, 1 - p.y))) ** 2)) * smooth01((3.4 - p.y) / 2) * (p.z > 1 ? 1 : 0); c.copy(GINGER).lerp(APRICOT, 0.25 + 0.25 * noise3(p.x, p.y, p.z)).lerp(CREAM, clamp01((2.5 - e) * 0.9) * 0.85).lerp(WHITE, clamp01(blaze * 0.9 + (1.5 - m) * 1.6)).lerp(CREAM, clamp01((-1.9 - p.y) / 1.4)); if (p.y < -1.8 && p.y > -4.2 && p.z > 0.6 && p.z < 3.7 && Math.abs(p.x) < 1.6) c.copy(C('#a8324c'));  },
    hair: (p) => { const e = eyeDist(p), m = pad(p), ax = Math.abs(p.x), side = smooth01((ax - 2.2) / 2.6) * smooth01((2.6 - p.y) / 2.5), back = smooth01((1.5 - p.z) / 3); let L = 0.42 + side * 1.35 + back * 0.6; L = Math.min(L, 0.05 + Math.max(0, e - 1.45) * 0.5, 0.22 + Math.max(0, m - 0.9) * 0.6); if (Math.hypot(p.x, p.y + 0.25) < 0.9 && p.z > 3.4) L = 0.12; if (p.y < -1.7 && p.z > 0.6 && ax < 2.0 && p.z < 4.2 && p.y > -4.6) L = 0.02;
      const brow = p.y > 1.5 ? 1 : 0, cheek = ax > 3.0 && p.y < 1.2 ? 1 : 0; return [L, brow ? p.x * 0.50 + 0.5 : p.y * 0.42 + ax * 0.22, brow ? smooth01((p.y - 1.7) / 0.8) * 0.95 : cheek * smooth01((ax - 3.1) / 0.8) * 0.85]; },
    comb: (p, _n, o) => o.set(p.x * 0.28, p.y > 1.5 ? 0.35 : -0.55 + p.y * 0.12, -0.9), bind: id.head,
  }, HC, undefined, fine);
  face.add(soft((x, y, z) => smin(el(x, y, z, 1.8, 0.78, 2.1), el(x, y + 0.1, z - 1.3, 1.15, 0.75, 0.9), 0.6), 5, 8), { ink: (c, p) => { c.copy(WHITE); if (p.y > 0.42) c.copy(C('#c9606a')); }, hair: (p) => [p.y > 0.4 ? 0 : 0.35 + 0.45 * clamp01(-p.y) + 0.3 * clamp01(-p.z), 0, 0], comb: (_p, _n, o) => o.set(0, -0.5, -0.8), bind: id.jaw }, V(HC.x, HC.y - 2.55, HC.z + 2.6), undefined, fine);
  for (const [n, s] of SIDES) face.add(earShape(1, 7, 5), { ink: (c, p) => { c.copy(GINGER).lerp(DEEP, clamp01((p.y - 2.4) / 1.8) * 0.8); }, hair: (p) => [0.2 + 0.35 * clamp01(1 - p.y), 0, 0], comb: (_p, _n, o) => o.set(0, 0.25, 0), bind: id['ear' + n] }, V(HC.x + s * 3.1, HC.y + 2.8, HC.z - 0.4), earTurn(s), fine).add(orb(1, 2, [0.5, 1.15, 0.26]), { ink: (c, p) => c.copy(CREAM).lerp(APRICOT, 0.2 + 0.2 * p.y), hair: () => [1.15, 0, 0], comb: (_p, _n, o) => o.set(s * 0.75, 1.1, 0.5), bind: id['ear' + n] }, V(HC.x + s * 2.75, HC.y + 3.9, HC.z + 0.1), earTurn(s), fine);
  // legs that hang over the edge, white socks, toes
  for (const [n, s] of SIDES) {
    const leg = [V(s * 4.4, 14.0, 3.6), V(s * 4.9, 13.7, 7.2), V(s * 5.0, 12.0, 9.5), V(s * 4.8, 10.0, 9.4), V(s * 4.5, 8.5, 8.2)], bend = (p: THREE.Vector3): [number, number, number] => [id['leg' + n], id['paw' + n], smooth01((13.4 - p.y) / 2.6)];
    legs.add(limb(leg, (k) => 1.6 - 0.25 * k, 10, 8), { ink: (c, p) => { c.copy(GINGER).lerp(APRICOT, 0.4).lerp(WHITE, smooth01((10.8 - p.y) / 0.7)); }, hair: (p) => [0.75, p.y * 0.42, smooth01((p.y - 10.4) / 0.6) * 0.9], comb: (_p, _n, o) => o.set(0, -0.9, 0), bind: bend }, V(), undefined, fine);
    legs.add(soft((x, y, z) => { let d = el(x, y, z, 1.72, 1.35, 1.7); for (const q of [-1.14, -0.4, 0.4, 1.14]) d = smin(d, el(x - q * 0.98, y + 0.72 - 0.12 * Math.abs(q), z - 1.12 + 0.22 * q * q, 0.56, 0.78, 0.78), 0.16); return d; }, 6, 8), { ink: (c, p) => { c.copy(WHITE); let g = 9; for (const q of [-0.75, 0, 0.75]) g = Math.min(g, Math.abs(p.x - q)); if (p.z > 0.8 && p.y < 0.1) c.lerp(C('#c98f78'), clamp01(1 - g / 0.2) * 0.75); }, hair: (p) => [0.16 + 0.4 * clamp01((p.y + 0.2) * 1.2), 0, 0], comb: (_p, _n, o) => o.set(0, -0.7, 0.3), bind: id['paw' + n] }, V(s * 4.4, 8.1, 7.9), undefined, fine);
    legs.add(lidShape(EYE_SIZE * 1.05, 100, 12, 6), { ink: (c, _p, _n, _u, v) => { c.copy(APRICOT).lerp(CREAM, 0.3).lerp(GINGER, 0.35 * (1 - v)); if (v > 0.8) c.lerp(C('#3b1a10'), v > 0.86 ? 0.95 : 0.4); }, hair: (_p, _n, _u, v) => [v > 0.8 ? 0 : 0.2, 0, 0], comb: (_p, _n, o) => o.set(0, 0.3, 0.6), bind: id['lid' + n] }, V(HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z), undefined, 0.9);
    legs.add(lidShape(EYE_SIZE * 1.045, 60, 12, 5).rotateZ(Math.PI), { ink: (c, _p, _n, _u, v) => { c.copy(CREAM).lerp(APRICOT, 0.35 * (1 - v)); if (v > 0.79) c.lerp(C('#3b1a10'), v > 0.86 ? 0.95 : 0.3); }, hair: (_p, _n, _u, v) => [v > 0.8 ? 0 : 0.18, 0, 0], comb: (_p, _n, o) => o.set(s * 0.5, -0.5, 0.2), bind: id['low' + n] }, V(HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z), undefined, 0.9);
  }
  return { long: long.geometry(), face: face.geometry(), legs: legs.geometry() };
}
const earTurn = (s: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, s * 0.42, -s * 0.30));
/** Cupped triangle, open to the front. */
function earShape(grow: number, nu: number, nv: number) { return grid(nu, nv, (u, v, o) => { const a = (0.5 - u) * Math.PI * 0.98, w = (2.05 * Math.pow(1 - v, 0.72) + 0.06) * grow; o.set(Math.sin(a) * w, v * 4.3 * grow - 0.3, -Math.cos(a) * w * 0.62 + 0.35 * v); }); }
/** Nose, mouth, teeth, lids, whiskers, the cup and the toy mouse. */
function details(rig: Rig) {
  const id = rig.ids, b = new Bag(), at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); return g.translate(HC.x + x, HC.y + y, HC.z + z); };
  b.add(at(soft((x, y, z) => { const w = 0.62 + 0.28 * clamp01(y * 1.6 + 0.4); let d = el(x, y, z, w, 0.46, 0.42); for (const s of [-1, 1]) d = smax(d, -el(x - s * 0.36, y + 0.12, z - 0.36, 0.16, 0.12, 0.2), 0.1); return d; }, 5), 0, -0.42, 4.72), (c, p) => { c.copy(C('#f08c8c')).lerp(C('#ffb9ae'), clamp01((p.y - HC.y + 0.3) * 1.5)); if (p.y < HC.y - 0.62) c.lerp(C('#9b4048'), 0.5); }, id.head, 0.34);
  const lip = '#7a3a34'; b.add(at(taperTube([V(0, -0.82, 4.98), V(0, -1.2, 5.12), V(0, -1.62, 5.02)], () => 0.055, 6, 5), 0, 0, 0), lip, id.head, 0.5);
  for (const s of [-1, 1]) b.add(at(taperTube([V(0, -1.62, 5.02), V(s * 0.55, -2.08, 4.98), V(s * 1.25, -2.12, 4.6), V(s * 1.95, -1.78, 3.9)], (k) => 0.065 * (1 - k * 0.5), 10, 5), 0, 0, 0), lip, id.head, 0.5);
  // throat, tongue, teeth
  b.add(at(grid(20, 5, (u, v, o) => { const a = u * TAU, r = 1 - v; o.set(Math.sin(a) * 1.95 * r, -3.4 + Math.cos(a) * 1.55 * r, 3.75 - 1.9 * Math.sqrt(Math.max(0, 1 - r * r))); }, true), 0, 0, 0), (c, p, _n, _u, v) => { c.copy(C('#ff9aa0')).lerp(C('#d84c66'), smooth01((v - 0.08) / 0.35)).lerp(C('#5e1028'), smooth01((v - 0.4) / 0.45)); if (p.y > HC.y - 2.75) c.lerp(C('#ff9aa0'), 0.25 * (0.5 + 0.5 * Math.sin(p.z * 14))); }, id.maw, 0.35);
  b.add(at(grid(12, 9, (u, v, o) => { const a = u * TAU, w = 1.12 * Math.sqrt(Math.max(0.001, 1 - ((v - 0.42) / 0.585) ** 2)), top = Math.sin(a) > 0 ? 1 : 0, x = Math.cos(a) * w; o.set(x, 0.26 * Math.sin(a) * Math.min(1, w * 1.4) + 0.34 * v * v - top * 0.16 * Math.exp(-((x / 0.28) ** 2)) * (1 - v * 0.6) + 0.10 * x * x, lerp(-1.7, 1.9, v)); }, true), 0, -2.0, 2.5), (c, _p, n, _u, v) => { c.copy(C('#ff97a2')).lerp(C('#c8405e'), clamp01(0.55 - v * 0.8) + clamp01(-n.y) * 0.3); }, id.tongue, 0.4);
  for (const s of [-1, 1]) { b.add(at(lathe([[0.001, -0.8], [0.1, -0.42], [0.18, 0]], 8, 3), s * 0.8, -1.95, 4.0, -0.1), '#fffaf0', id.head, 0.2); b.add(at(lathe([[0.001, 0.62], [0.08, 0.3], [0.14, 0]], 8, 4), s * 0.72, -2.05, 4.0), '#fffaf0', id.jaw, 0.2); }
  for (let i = 0; i < 5; i++) b.add(at(orb(0.09, 2), (i - 2) * 0.2, -1.95, 4.3), '#fffaf0', id.jaw, 0.25);
  // whiskers and brow hairs
  for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { const y = -1.0 - i * 0.24, L = 5.2 - Math.abs(i - 1.5) * 0.5, r = 0.34 - i * 0.22; b.add(at(taperTube([V(s * 1.5, y, 4.75 - i * 0.05), V(s * (1.5 + L * 0.45), y + r * 1.4 + 0.25, 5.0), V(s * (1.5 + L), y + r * 2.4 - 0.35, 3.8)], (k) => 0.05 * (1 - k * 0.8), 10, 4), 0, 0, 0), '#fffdf6', id.head, 0.4); b.add(at(new THREE.SphereGeometry(0.08, 6, 4), s * (1.05 + 0.25 * (i % 2)), y - 0.02, 5.0 - 0.08 * i), '#a7654c', id.head, 0.8); }
    for (let i = 0; i < 2; i++) b.add(at(taperTube([V(s * (1.9 + i * 0.5), 2.2, 3.7), V(s * (2.2 + i * 0.7), 3.6, 4.5), V(s * (3.0 + i * 0.9), 4.8, 4.4)], (k) => 0.04 * (1 - k * 0.8), 8, 4), 0, 0, 0), '#fffdf6', id.head, 0.4); }
  for (const [n, s] of SIDES) {
    const inner = earShape(0.98, 9, 6).applyQuaternion(earTurn(s)); b.add(at(inner, s * 3.1, 2.83, -0.36), (c, _p, _n, u, v) => { c.copy(C('#ee9d8e')).lerp(C('#b65a50'), (1 - Math.abs(u * 2 - 1)) * (1 - v) * 0.9).lerp(APRICOT, smooth01((Math.abs(u * 2 - 1) - 0.72) / 0.2)); }, id['ear' + n], 0.8);
  }
  // the cup: old enamel, with a fishbone
  const cup = (g: THREE.BufferGeometry, ink: Ink, r = 0.25) => b.add(g.translate(CUP.x, CUP.y, CUP.z), ink, id.cup, r);
  cup(lathe([[0.001, 0], [1.05, 0], [1.2, 0.15], [1.36, 1.4], [1.42, 2.5], [1.47, 2.62], [1.4, 2.66], [1.3, 2.5], [1.22, 1.9]], 18, 2), (c, p) => { const y = p.y - CUP.y, a = Math.atan2(p.x - CUP.x, p.z - CUP.z); c.copy(C('#f7f3e8')); if (y > 2.42) c.copy(C('#2d6f9e')); const u = a * 1.35, w = y - 1.25, bone = Math.abs(w) < 0.1 && Math.abs(u) < 1.0; if (bone) c.copy(C('#2d6f9e')); });
  cup(new THREE.CircleGeometry(1.28, 20).rotateX(-Math.PI / 2).translate(0, 2.2, 0), '#8a5230', 0.12); cup(new THREE.TorusGeometry(0.62, 0.15, 7, 14, 3.6).rotateZ(1.35).translate(-1.6, 1.35, 0), '#f7f3e8');
  { const f = (g: THREE.BufferGeometry) => cup(g.applyMatrix4(new THREE.Matrix4().makeRotationY(0.25)), '#2d6f9e', 0.3); for (const x of [-0.45, -0.15, 0.15, 0.4]) f(new THREE.BoxGeometry(0.09, 0.62 - Math.abs(x) * 0.5, 0.05).translate(x, 1.3, 1.34 - x * x * 0.35)); f(new THREE.BoxGeometry(1.3, 0.09, 0.05).translate(0, 1.3, 1.34)); f(new THREE.CircleGeometry(0.28, 10).translate(-0.72, 1.3, 1.24)); f(new THREE.CircleGeometry(0.24, 3).rotateZ(Math.PI).translate(0.74, 1.3, 1.24)); }
  // the toy: felt, two button eyes, a leather tail, hanging head up on a string from its bone at 0,0,0
  const toy = (g: THREE.BufferGeometry, ink: Ink, r = 0.95) => b.add(g, ink, id.toy, r);
  toy(taperTube([V(0, 90, 0), V(0, 40, 0), V(0, 0, 0)], () => 0.055, 4, 5), '#f3e7cf'); toy(soft((x, y, z) => el(x * (1 + 0.16 * y), y, z * (1 + 0.16 * y), 1.05, 1.6, 0.95), 6).translate(0, -1.7, 0), (c, p, n) => { c.copy(C('#8d98b8')).lerp(C('#5d6788'), clamp01(-n.y) * 0.6); if (Math.abs(p.x) < 0.06 && p.z > 0) c.copy(C('#f6e6c4')); });
  for (const s of [-1, 1]) { toy(new THREE.SphereGeometry(0.62, 10, 6).scale(1, 1, 0.32).rotateY(-s * 0.5).translate(s * 0.85, -0.55, 0.05), (c, _p, n) => c.copy(C(n.z > 0.3 ? '#f4a3ab' : '#6d779a'))); toy(new THREE.SphereGeometry(0.17, 8, 6).translate(s * 0.4, -1.0, 0.72), '#17131c', 0.15); }
  toy(new THREE.SphereGeometry(0.16, 8, 6).translate(0, -1.35, 0.95), '#e2606e', 0.4); toy(taperTube([V(0, -3.2, 0), V(0.4, -4.1, 0.1), V(-0.3, -5, 0.1), V(0.2, -5.9, 0)], () => 0.09, 14, 5), '#b98a60');
  return b.geometry();
}
/** Round velvet cushion with a cord, gathered at the rim. */
function cushion() {
  const at = (r: number, a: number, side: number, o: THREE.Vector3) => { const g = 1 + 0.014 * Math.sin(a * 26) * r ** 6, q = Math.pow(Math.max(0, 1 - r ** 3.2), 0.5), y = side * 2.5 * q * (1 - 0.35 * Math.exp(-((r * 1.6) ** 2)) * (side > 0 ? 1 : 0)) + 0.10 * Math.sin(a * 26) * r ** 5 * q * side; return o.set(Math.sin(a) * r * 11.1 * g, y - 1.5 * r * r * (0.6 + 0.4 * Math.cos(a)), Math.cos(a) * r * (Math.cos(a) > 0 ? 10.2 : 10.8) * g); };
  const g = grid(78, 12, (u, v, o) => at(1 - Math.abs(v * 2 - 1), (u - 0.5) * TAU, v < 0.5 ? -1 : 1, o), true), col = new Float32Array(g.attributes.position.count * 3), c = new THREE.Color();
  // v = 0.5 would be the middle: turn it round so that the rim is in the middle of the strip
  const p = g.attributes.position, o = V(); for (let i = 0; i < p.count; i++) { const v = g.attributes.uv.getY(i), a = (g.attributes.uv.getX(i) - 0.5) * TAU, r = Math.sin(Math.min(v, 1 - v) * Math.PI); at(r, a, v < 0.5 ? -1 : 1, o); p.setXYZ(i, o.x, o.y, o.z); c.set('#1f7f86').lerp(C('#0c3f49'), clamp01(0.35 + 0.4 * Math.sin(a * 26) * r ** 5 + (v < 0.5 ? 0.35 : 0))); c.toArray(col, i * 3); }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const n = g.attributes.normal, w = V(); for (let i = 0; i <= 12; i++) { const a = i * 79, b = a + 78; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); }
  const rim: THREE.Vector3[] = []; for (let i = 0; i <= 60; i++) rim.push(at(1, (i / 60 - 0.5) * TAU, 1, V())); const rope = grid(150, 5, (u, v, q) => { const a = (u - 0.5) * TAU, b = v * TAU, r = 0.36 * (1 + 0.2 * Math.sin(b * 2 + u * 260)); at(1, a, 1, q); q.x += Math.sin(a) * Math.cos(b) * r; q.z += Math.cos(a) * Math.cos(b) * r; q.y += Math.sin(b) * r; }, true);
  return { g, rope };
}

const def: VibeDef = {
  id: 'cat',
  colors: ['#e07a2c', '#ffe6bd'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), rig = skeleton(), shapes = keep('cat', () => ({ ...coats(rig), bits: details(rig), pillow: cushion() })), lean = { value: V() };
    const layers = (n: number) => Math.round(n * (detail > 0.75 ? 1 : 0.7)), coat = { stripe: '#a5460d', sway: lean };
    head.add(fur(shapes.long, rig, layers(11), { ...coat, root: 0.36 }), fur(shapes.face, rig, layers(8), coat), fur(shapes.legs, rig, layers(5), coat));
    const bits = loose(again(shapes.bits), bagMaterial(rig, { envMapIntensity: 0.9 })); head.add(bits);
    const eyeM = eyeMaterial({ inner: '#d9d24a', outer: '#4f9a3a', ring: '#16280f', white: '#cfd8a0', iris: 0.93, shape: 'slit', glow: 0.22 }), eyeG = new THREE.SphereGeometry(EYE_SIZE, 22, 15);
    const eyes = SIDES.map(([, s]) => { const m = loose(eyeG, eyeM); m.matrixAutoUpdate = false; m.userData = { s }; head.add(m); return m; });
    const seat = new THREE.Group(); seat.position.set(0, 10.9, -2.2); seat.rotation.x = 0.05; head.add(seat);
    seat.add(new THREE.Mesh(again(shapes.pillow.g), mat.velvet('#ffffff', { vertexColors: true })), new THREE.Mesh(again(shapes.pillow.rope), mat.satin('#e9b04a', { roughness: 0.5 })));

    // --- in the air: hair, dust in the sun, purring
    const pic = keep('catpic', () => canvasTexture(256, 128, (c) => { c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = -0.7 + (i / 9) * 1.4; c.strokeStyle = i % 3 ? 'rgba(255,214,160,0.9)' : 'rgba(224,130,52,0.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(56 + a * 10, 108); c.bezierCurveTo(50 + a * 40, 76, 84 + a * 34, 54, 58 + a * 52, 18 + Math.abs(a) * 20 + (i % 4) * 5); c.stroke(); }
      for (const [w, s] of [[15, 'rgba(150,66,20,0.55)'], [9, '#fff4dc']] as const) { c.strokeStyle = s; c.lineWidth = w; for (const r of [20, 40]) { c.beginPath(); c.arc(166, 64, r, -0.7, 0.7); c.stroke(); } } }));
    const fluff = new Particles({ max: 40, map: pic, cols: 2, rows: 1, fadeIn: 0.1, fadeOut: 0.4 }), dust = new Particles({ max: Math.round(60 * detail), blending: 'add', fadeIn: 0.3, fadeOut: 0.4 }); air.add(dust.mesh); head.add(fluff.mesh);

    // --- the person: a pink nose and whiskers
    const paint = new FacePaint(), m = paint.make; paint.shadeTop(0.13, 0.85);
    { const [x, y] = paint.at(4), n = new Path2D(); n.moveTo(x - 46, y - 24); n.quadraticCurveTo(x, y - 42, x + 46, y - 24); n.quadraticCurveTo(x + 40, y + 16, x, y + 34); n.quadraticCurveTo(x - 40, y + 16, x - 46, y - 24); paint.soft(m, n, 'rgba(240,104,118,0.80)', 5); const h = new Path2D(); h.ellipse(x - 14, y - 16, 13, 6, -0.3, 0, TAU); paint.soft(m, h, 'rgba(255,255,255,0.55)', 3); }
    for (const [i, s] of [[425, 1], [205, -1]] as const) {
      const [x, y] = paint.at(i); { const o = new Path2D(); o.ellipse(x + s * 34, y - 40, 60, 42, s * -0.3, 0, TAU); paint.soft(m, o, 'rgba(255,120,96,0.26)', 28); }
      m.save(); m.lineCap = 'round'; m.fillStyle = m.strokeStyle = 'rgba(54,26,20,0.92)'; for (let k = 0; k < 3; k++) { const y0 = y - 12 + k * 26, d = (k - 1) * 0.3; m.beginPath(); m.moveTo(x - s * 26, y0 - 1); m.quadraticCurveTo(x + s * 60, y0 - 12 + d * 40, x + s * 142, y0 + 4 + d * 110); m.quadraticCurveTo(x + s * 60, y0 - 4 + d * 40, x - s * 26, y0 + 6); m.fill(); }
      for (let k = 0; k < 5; k++) { m.beginPath(); m.arc(x - s * (60 + (k % 2) * 18), y - 14 + k * 13, 4.2, 0, TAU); m.fill(); } m.restore();
    }

    const sun = new Overlay(`vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float sh=(q.x+0.5*uAspect)*0.75+(1.0-q.y)*0.62; float away=smoothstep(0.10,0.42,length(p*vec2(1.0,0.85)));
      float beam=0.0; for(int i=0;i<3;i++){ float k=float(i); float c=0.20+k*0.27+0.015*sin(uTime*0.23+k*2.0); float w=0.085; beam+=smoothstep(w,w*0.35,abs(sh-c-0.10*(1.0-q.y))); }
      float haze=0.62+0.38*noise(vec2(q.x*3.0-uTime*0.05,q.y*2.2+uTime*0.07)); float fall=smoothstep(1.35,0.15,length(q-vec2(-0.5*uAspect,1.05)));
      vec3 warm=vec3(1.0,0.74,0.38); col=warm*(beam*haze*fall*(0.10+0.24*away)+0.20*exp(-length(q-vec2(-0.5*uAspect,1.02))*3.2)*(1.0+0.15*uBeat)); a=uAmount;`, { blending: 'add' });

    // --- life
    const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), look = V(), qi = new THREE.Quaternion(), j = rig.j;
    const sway = new Wobble(1.5, 0.3, 0.9), tailW = new Wobble(1.1, 0.25, 1.3), yawn = new Spring(0, 2.1, 0.75), wake = new Spring(0, 3.4, 0.5), swat = new Spring(0, 4.2, 0.55), hy = new Spring(0, 2.4, 0.6), hx = new Spring(0, 2.4, 0.6), drop = new Spring(1, 2.2, 0.34), earT = [new Spring(0, 5, 0.3), new Spring(0, 5, 0.3)];
    let doze = 0, blinkAt = 2, knead = 0, kneadT = 0, happy = 0, cupT = -1, purr = 0, beatN = 0, landed = false, gx = 0, gy = 0, winked = false; const cv = V(), cp = V(), cr = V();
    const home = (n: string) => j[n].userData.home as THREE.Vector3;
    return {
      head, air, paint, overlays: [sun],
      grade: { exposure: 0.95, contrast: 1.06, saturation: 1.04, shadows: '#4a2413', highlights: '#ffe3ad', toning: 0.30, vignette: 0.34, vignetteColor: '#3a1a0c' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal < 0.03) { doze = 0; cupT = -1; landed = false; knead = 0; }
        sway.step(f, dt); tailW.step(f, dt);
        // the cushion plops down, then the cat
        const c0 = pop(reveal, 0, 0.35, 1.2), k0 = pop(reveal, 0.18, 0.5, 0.7); seat.visible = reveal > 0.004; seat.scale.set(lerp(0.3, 1, c0), Math.max(0.001, c0), lerp(0.3, 1, c0)); seat.position.y = 10.9 + (1 - clamp01(c0)) * 7;
        const cat = reveal > 0.18; for (const o of [bits, ...eyes]) o.visible = cat; head.children.forEach((o) => { if ((o as THREE.Mesh).material instanceof THREE.ShaderMaterial && o !== fluff.mesh) o.visible = cat; });
        if (!landed && reveal > 0.42) { landed = true; drop.kick(-9); for (let i = 0; i < 16; i++) { const a = rnd() * TAU; fluff.emit({ x: Math.sin(a) * 9, y: 13 + rnd() * 3, z: 3 + Math.cos(a) * 6, vx: Math.sin(a) * 16, vy: 8 + rnd() * 10, vz: 6, drag: 1.6, gravity: 9, sway: 5, life: 1.6 + rnd(), s0: 1.7, s1: 1.3, rot: rnd() * 6, vr: rnd() * 3 - 1.5, tumble: 0.5 }); } }
        const sq = Math.max(0.7, drop.step(1, dt)), breathe = Math.sin(t * 1.9) * 0.014;
        { const z = 1.07 * lerp(0.55, 1, clamp01(k0 * 1.3)); rig.root.position.set(0, (1 - clamp01(k0)) * 26 + 12 * (1 - z), 0); rig.root.scale.setScalar(z); }

        // mood
        const y = clamp01(yawn.step(x.mouthOpen > 0.25 ? clamp01(x.mouthOpen * 1.25) : 0, dt)), up = clamp01(wake.step(clamp01(Math.max(x.browUp, x.eyesWide) * 1.3), dt)) * (1 - y); happy = damp(happy, clamp01(x.smile * 1.3) * (1 - y), 5, dt);
        const busy = Math.max(y, up, happy); doze += dt / 6; if (busy > 0.3) doze = Math.min(doze, 0.1); if (doze > 1) doze = 0; const nap = smooth01((doze - 0.25) / 0.6) * (1 - smooth01((doze - 0.955) / 0.045)); if (doze > 0.955 && doze - dt / 6 <= 0.955) { wake.kick(5); earT[0].kick(9); earT[1].kick(-9); }
        purr = damp(purr, 0.35 + 0.65 * happy + 0.3 * nap, 3, dt); const hum = Math.sin(t * 148) * 0.028 * purr * (0.6 + 0.4 * Math.sin(t * 2.4));

        // the toy swings by now and then
        const turn = (t + 7.6) % 11.5, show = smooth01(turn / 0.8) * smooth01((5.6 - turn) / 0.8) * clamp01(reveal * 2 - 1), ang = Math.sin((t * TAU) / 2.9) * 0.24 + sway.rz * 0.2; qi.copy(f.quat).invert(); j.toy.visible = true;
        E.set(0.1 * Math.sin(t * 1.7), t * 0.8, ang); Q.setFromEuler(E); j.toy.quaternion.copy(qi).multiply(Q); P.set(10.3 + Math.sin(ang) * 26, 22 + (1 - Math.cos(ang)) * 26 + (1 - show) * 24, 10.5 + Math.sin(t * 1.3) * 1.2); j.toy.position.copy(P); j.toy.scale.setScalar(show > 0.01 ? 1 : 0.0001);
        // what it looks at: the toy, or half nothing
        look.copy(P).sub(HC); const seen = show * (1 - y) * (1 - 0.5 * nap), ty = seen > 0.5 ? Math.atan2(look.x, look.z) : 0, tx = seen > 0.5 ? -Math.atan2(look.y - 1, look.z + 4) : 0;
        gy = damp(gy, ty * 0.55 + (seen > 0.5 ? 0 : -f.yaw * 0.5), 9, dt); gx = damp(gx, tx * 0.5 + (seen > 0.5 ? 0 : 0.10 + f.pitch * 0.3), 9, dt);
        const bob = beat.pulse * (1 - 0.6 * nap);
        j.head.rotation.set(hx.step(0.06 + 0.17 * nap - 0.17 * y - 0.12 * up + tx * 0.38 - 0.07 * happy, dt) + sway.rx * 0.25 - 0.035 * bob, hy.step(ty * 0.5 - f.yaw * 0.15, dt), -0.05 + f.roll * 0.35 + sway.rz * 0.35 + 0.05 * Math.sin(t * 0.6) + (seen > 0.5 ? ang * 0.35 : 0) + 0.05 * nap, 'YXZ');
        j.head.position.copy(home('head')); j.head.position.y += 0.6 * up + 1.7 * y - 0.45 * nap - 0.18 * bob; j.head.position.x += hum;
        j.jaw.rotation.x = y * 0.80 - 0.02; j.maw.scale.set(0.7 + 0.3 * y, Math.max(0.01, y * 0.98), 1); j.jaw.position.copy(home('jaw')); j.jaw.position.z += 0.75 * y; j.jaw.position.y -= 0.5 * y; j.tongue.rotation.x = -0.30 * y; j.tongue.scale.set(1 + 0.25 * y, 1 + 0.8 * y, 1 + 0.12 * y);
        j.body.position.copy(home('body')); j.body.position.x += hum * 0.7; j.body.scale.set((1 + breathe) / Math.sqrt(sq), sq * (1 + breathe * 1.6 - 0.02 * bob), 1 + breathe); j.body.rotation.set(sway.rx * 0.08, 0, sway.rz * 0.10);
        // eyes
        blinkAt -= dt; if (blinkAt < -0.18) blinkAt = 2.4 + rnd() * 3.5; const own = blinkAt < 0 ? Math.sin((-blinkAt / 0.18) * Math.PI) : 0, both = Math.min(x.blinkL, x.blinkR);
        eyeM.u.uPupil.value.set(lerp(lerp(0.17, 0.30, seen), 0.70, up), lerp(0.84, 0.80, up)); let lidMean = 0;
        SIDES.forEach(([n, s], i) => {
          const wink = s > 0 ? x.blinkL : x.blinkR, shut = clamp01(Math.max(own, both * 1.15, x.wink > 0.4 && wink > 0.5 ? wink * 1.1 : 0, y * 1.25, nap * 0.95)), open = lerp(lerp(lerp(0.52, 0.78, seen), 1, up) - 0.12 * happy, 0, shut), edge = lerp(-30, 60, open), low = clamp01(0.55 * happy + 0.5 * y + 0.12 * (1 - up)); lidMean = edge;
          j['lid' + n].rotation.set((-(edge + 10) * Math.PI) / 180, 0, s * 0.22, 'ZXY'); j['low' + n].rotation.set(-0.42 * low, 0, s * 0.22, 'ZXY');
          const e = earT[i].step(0, dt), b = beat.bar > 0.93 && i === Math.floor(beat.pos / 4) % 2 ? 0.25 : 0; j['ear' + n].rotation.set(-0.55 * y + 0.16 * up - 0.10 * nap + e * 0.5 + sway.rx * 0.3, s * (0.5 * y - 0.18 * up), s * (-0.42 * y - 0.14 * nap + 0.14 * up - b * 0.4) + e * 0.6 + sway.rz * 0.4);
        });
        eyeM.u.uLid.value = Math.sin((lidMean * Math.PI) / 180);

        // paws: kneading while they smile; one of them pushes the cup when they wink
        const wk = x.wink > (winked ? 0.25 : 0.45); if (((wk && !winked) || f.on.wink) && cupT < 0 && reveal > 0.9) { cupT = 0; swat.kick(16); } winked = wk;
        knead = damp(knead, happy > 0.35 ? 1 : 0, 4, dt); kneadT = beat.pos * Math.PI; const sw = swat.step(cupT >= 0 && cupT < 0.42 ? 1 : 0, dt);
        for (const [n, s] of SIDES) { const k = knead * Math.max(0, Math.sin(kneadT) * s), hit = s < 0 ? sw : 0; j['leg' + n].rotation.set(-0.20 * k - 0.55 * hit - 0.10 * up, -s * 0.05 * k - 0.35 * hit, s * (0.02 + 0.03 * bob) - 1.05 * hit, 'YXZ'); j['paw' + n].rotation.set(-0.55 * k + 0.16 * (1 - k) * knead - 0.7 * hit + sway.rx * 0.2, 0, sway.rz * 0.25 - 0.2 * hit); j['paw' + n].scale.setScalar(1 + 0.05 * k); }
        // the cup
        if (cupT >= 0) { const was = cupT; cupT += dt; if (was < 0.13 && cupT >= 0.13) { cv.set(-20, 15, 7); cp.set(0, 0, 0); cr.set(0, 0, 0); for (let i = 0; i < 10; i++) dust.emit({ x: CUP.x, y: CUP.y + 3, z: CUP.z, vx: -10 - rnd() * 16, vy: 10 + rnd() * 16, vz: rnd() * 10, gravity: 90, life: 0.7, s0: 0.8, s1: 0.4, r: 0.55, g: 0.3, b: 0.14 }); }
          if (cupT > 0.13) { cv.y -= 150 * dt; cp.addScaledVector(cv, dt); cr.z += dt * 5.5; cr.x += dt * 2; } if (cupT > 4.2) cupT = -1; }
        const flying = cupT > 0.13, back = cupT < 0 ? 1 : cupT > 3.7 ? pop((cupT - 3.7) / 0.5, 0, 1) : cp.y < -60 ? 0 : 1, ck = cupT > 3.7 || cupT < 0; j.cup.position.copy(CUP); if (flying && !ck) { j.cup.position.add(cp); j.cup.rotation.set(cr.x, 0, cr.z); } else j.cup.rotation.set(0, 0, 0.02 * Math.sin(t * 9) * beat.pulse); j.cup.scale.setScalar(Math.max(0.0001, back * pop(reveal, 0.62, 0.3)));

        // tail: a slow swish with a flick on the beat
        for (let i = 0; i < 5; i++) { const w = Math.sin(beat.pos * Math.PI * 0.5 - i * 0.75), flick = Math.sin(Math.min(1, beat.phase * 1.6) * Math.PI) * (i > 2 ? 0.13 : 0.02); j['tail' + i].rotation.set(tailW.rx * 0.2 + 0.05 * Math.sin(t * 1.3 - i), 0, w * (0.03 + 0.045 * i) * (1 + 0.8 * up) + tailW.rz * 0.16 + flick * (Math.floor(beat.pos) % 2 ? 1 : -0.6) + 0.05); }
        lean.value.set(sway.rz * 0.8 - f.vel.x * 0.006, -Math.min(0.4, Math.max(-0.4, f.vel.y * 0.006)), 0.02 * Math.sin(t * 1.6));
        rig.step();
        eyes.forEach((o) => { const s = o.userData.s; M2.makeRotationFromEuler(E.set(gx + 0.02, gy - s * 0.05, 0, 'YXZ')); E.order = 'XYZ'; M.makeTranslation(HC.x + s * EYE.x, HC.y + EYE.y, HC.z + EYE.z).multiply(M2); o.matrix.multiplyMatrices(rig.m[rig.ids.head], M); o.matrixWorldNeedsUpdate = true; });

        // air
        fluff.stream((0.7 + 3 * knead + 2 * y) * detail, dt, () => ({ x: (rnd() - 0.5) * 20, y: 15 + rnd() * 6, z: 4 + rnd() * 5, vx: (rnd() - 0.5) * 6, vy: 2 + rnd() * 3, life: 3 + rnd() * 2, s0: 1.4, s1: 1.2, gravity: 1.6, drag: 0.6, sway: 4, rot: rnd() * 6, vr: rnd() - 0.5, tumble: 0.5, a: 0.8 }));
        if (Math.floor(beat.pos) !== beatN) { beatN = Math.floor(beat.pos); if (purr > 0.6 && reveal > 0.9) for (const s of [-1, 1]) fluff.emit({ x: HC.x + s * 9.4, y: 17.5, z: 6, vx: s * 3, vy: 0.8, life: 0.55, s0: 2.2, s1: 3.6, frame: 1, rot: s > 0 ? -0.15 : Math.PI + 0.15, a: 0.85 * purr }); }
        fluff.opacity = reveal; fluff.update(dt);
        dust.stream(9 * detail, dt, () => { const near = rnd() < 0.25, s = rnd() < 0.5 ? -1 : 1; return { x: near ? s * (11 + rnd() * 6) : (rnd() - 0.5) * 44, y: -16 + rnd() * 44, z: near ? 8 + rnd() * 6 : -10 - rnd() * 12, vx: 0.6 - rnd(), vy: 0.4 + rnd() * 1.2, sway: 1.4, life: 3 + rnd() * 3, s0: near ? 0.5 : 0.3 + rnd() * 0.4, r: 1, g: 0.82, b: 0.5, a: 0.55 }; }); dust.opacity = reveal; dust.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); fluff.dispose(); dust.dispose(); paint.dispose(); sun.dispose(); },
    };
  },
};
export default def;
