import { THREE, V, canvasTexture, patch, rng, mark, OVAL, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Babusia's Scarves: two caring hands in knitted mittens wrap you up, one layer after another, and never without a pyrizhok. */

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
/** Quick tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 5) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => { const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, Math.sin(w) * R); }, true);
}
/** Round thing with half-axes. */
const egg = (x: number, y: number, z: number, w = 10, h = 7) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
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
/** Bones that stand upright at rest; shapes are modelled in place, and each vertex follows one or two bones. */
class Bones {
  readonly root = new THREE.Group(); readonly j: Record<string, THREE.Object3D> = {}; readonly m: THREE.Matrix4[] = []; readonly ids: Record<string, number> = {}; readonly at: Record<string, THREE.Vector3> = {}; private inv: THREE.Matrix4[] = []; private list: THREE.Object3D[] = [];
  add(id: string, x: number, y: number, z: number, parent?: string) {
    const o = new THREE.Object3D(), p = parent ? this.at[parent] : V(); this.at[id] = V(x, y, z); this.ids[id] = this.list.length; this.j[id] = o; o.position.set(x - p.x, y - p.y, z - p.z); o.userData.home = o.position.clone();
    (parent ? this.j[parent] : this.root).add(o); this.list.push(o); this.m.push(new THREE.Matrix4()); this.inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z)); return this;
  }
  step() { this.root.updateMatrixWorld(true); for (let i = 0; i < this.list.length; i++) this.m[i].multiplyMatrices(this.list[i].matrixWorld, this.inv[i]); }
}
const SKIN = (n: number) => `attribute vec3 aJ; uniform mat4 uJ[${n}];\n`, BONE = 'mat4 jm=uJ[int(aJ.x+0.5)]*(1.0-aJ.z)+uJ[int(aJ.y+0.5)]*aJ.z;';
/** Kinds of surface in a Bag. */
const PLAIN = 0, FELT = 1;
/** Many small smooth parts in one draw call; each has its own colour, roughness, kind and bone. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aj: number[] = []; private rm: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, bind: Bind = 0, rough = 0.6, kind = PLAIN, at?: THREE.Vector3) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = this.pos.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null; if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); m.fromBufferAttribute(N, i); if (at) p.add(at); fn?.(c, p, m, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.pos.push(p.x, p.y, p.z); this.nor.push(m.x, m.y, m.z); this.col.push(c.r, c.g, c.b);
      const b = typeof bind === 'number' ? [bind, bind, 0] : bind(p, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.aj.push(b[0], b[1], b[2]); this.rm.push(rough, kind);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aJ', this.aj, 3); f('aRM', this.rm, 2); g.setIndex(this.idx);return g; }
}
const bagMaterial = (rig: Bones, o: THREE.MeshStandardMaterialParameters = {}) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9, ...o }), 'babbag' + rig.m.length, (s) => {
  s.uniforms.uJ = { value: rig.m };
  s.vertexShader = SKIN(rig.m.length) + 'attribute vec2 aRM; varying vec2 vRM;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', BONE + ' vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aRM;');
  s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;')
    .replace('#include <opaque_fragment>', `if(vRM.y>0.5) outgoingLight+=(diffuseColor.rgb*0.8+0.04)*pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2)*0.55*(ambientLightColor+vec3(0.35));\n#include <opaque_fragment>`);
});
const loose = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x; };
/** An own geometry object over shared numbers, so that one instance can free it and the others keep theirs. */
const again = (g: THREE.BufferGeometry) => { const out = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); return out; };

// ---------------------------------------------------------------- fur: the body drawn many times, each time a little further out; only the hairs that reach that far are left
const LIGHTS = `struct DirL{ vec3 direction; vec3 color; }; uniform DirL directionalLights[NUM_DIR_LIGHTS]; struct HemiL{ vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemiL hemisphereLights[NUM_HEMI_LIGHTS];
  vec3 lit(vec3 n,float w){ vec3 l=vec3(0.0); for(int i=0;i<NUM_DIR_LIGHTS;i++) l+=directionalLights[i].color*max(0.0,(dot(n,directionalLights[i].direction)+w)/(1.0+w)); for(int i=0;i<NUM_HEMI_LIGHTS;i++) l+=mix(hemisphereLights[i].groundColor,hemisphereLights[i].skyColor*1.25,0.5+0.5*dot(n,hemisphereLights[i].direction)); return l*0.36; }`;
const tex4 = (S: number, d: Uint8Array) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
const wave = (x: number, y: number, a: number) => 0.5 + 0.17 * (Math.sin((x * 3 + y) * TAU + a) + Math.sin((y * 4 - x * 2) * TAU + a * 2.3) + Math.sin((x * 5 + y * 5) * TAU + a * 3.1));
/** Heights of single hairs (red), their own tone (green), and slow clouds that part the coat into locks (blue, alpha). With `curl` the hairs are little rolled locks of a lamb. */
const hairs = (curl: boolean) => keep('hairs' + curl, () => {
  const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S), T = new Float32Array(S * S), r = rng(curl ? 41 : 77), G = curl ? 15 : 42, c = S / G;
  for (let i = 0; i < G * G; i++) {
    const cx = ((i % G) + 0.12 + r() * 0.76) * c, cy = (Math.floor(i / G) + 0.12 + r() * 0.76) * c, h = curl ? 0.68 + 0.32 * r() : 0.42 + 0.58 * r(), t = r(), R = c * (curl ? 0.92 : 0.62 + 0.3 * r()), n = Math.ceil(R), ph = r() * TAU, dir = r() < 0.5 ? 1 : -1;
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const e = Math.hypot(x, y) / R, q = 1 - e; if (q <= 0) continue; const k = ((Math.floor(cy) + y + S) % S) * S + ((Math.floor(cx) + x + S) % S), v = curl ? h * Math.sqrt(1 - e * e) * (0.80 + 0.20 * Math.cos(e * 13 - dir * Math.atan2(y, x) + ph)) : h * Math.min(1, q * 1.5); if (v > H[k]) { H[k] = v; T[k] = curl ? 0.5 + 0.5 * Math.cos(e * 13 - dir * Math.atan2(y, x) + ph) : t; } }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; d.set([H[k] * 255, T[k] * 255, wave(x / S, y / S, 1) * 255, wave(x / S, y / S, 4) * 255], k * 4); }
  return tex4(S, d);
});
interface Coat { /** Place on the painted sheet. */ paint: (p: THREE.Vector3, n: THREE.Vector3) => [number, number]; bind?: Bind; hair: (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => number; comb?: (p: THREE.Vector3, n: THREE.Vector3, o: THREE.Vector3) => void }
class Pelt {
  private a: Record<string, number[]> = { position: [], normal: [], uv: [], aPaint: [], aJ: [], aHair: [], aComb: [] }; private idx: number[] = [];
  add(g: THREE.BufferGeometry, o: Coat, uvs = 1) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, A = this.a, base = A.position.length / 3, p = V(), n = V(), k = V();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const u = U.getX(i), v = U.getY(i), h = o.hair(p, n, u, v), t = o.paint(p, n); k.set(0, -0.3, 0); o.comb?.(p, n, k);
      const b = typeof o.bind === 'function' ? o.bind(p, u, v) : [o.bind ?? 0, o.bind ?? 0, 0]; A.position.push(p.x, p.y, p.z); A.normal.push(n.x, n.y, n.z); A.uv.push(u * uvs, v * uvs); A.aPaint.push(t[0], t[1]); A.aJ.push(b[0], b[1], b[2]); A.aHair.push(h); A.aComb.push(k.x, k.y, k.z);
    }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(base + g.index!.getX(i)); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const k in this.a) g.setAttribute(k, new THREE.Float32BufferAttribute(this.a[k], k === 'uv' || k === 'aPaint' ? 2 : k === 'aHair' ? 1 : 3)); g.setIndex(this.idx); return g; }
}
/** `layers` = how often it is drawn. The outermost goes first, so that what it hides costs little. */
function fur(shape: THREE.BufferGeometry, rig: Bones, layers: number, o: { map: THREE.Texture; curl?: boolean; sway?: { value: THREE.Vector3 }; root?: number; tip?: number }) {
  const src = again(shape), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => 1 - i / (layers - 1)), 1)); g.instanceCount = layers;
  const m = new THREE.ShaderMaterial({ lights: true, alphaToCoverage: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uHair: { value: null }, uMap: { value: null }, uTip: { value: new THREE.Vector3(o.root ?? 0.42, o.tip ?? 1.12, o.curl ? 1 : 0) }, uSway: { value: V() }, uJ: { value: [] } }]),
    vertexShader: `${SKIN(rig.m.length)} attribute vec2 aPaint; attribute vec3 aComb; attribute float aS,aHair; uniform vec3 uSway; varying vec2 vUv,vPt; varying vec3 vL; varying float vS,vH; ${LIGHTS}
      void main(){ ${BONE} mat3 r=mat3(jm); float size=length(r[1]); vec3 n=normalize(r*normal), lean=r*aComb/max(size,1e-4)+uSway; vec3 dir=normalize(n+lean*aS); vec3 p=(jm*vec4(position,1.0)).xyz+dir*aHair*aS*size; vec4 mv=modelViewMatrix*vec4(p,1.0);
        vec3 N=normalize(normalMatrix*normalize(n+lean*0.35*aS*min(1.0,aHair*1.2))); float rim=pow(1.0-abs(dot(N,normalize(-mv.xyz))),3.0); vL=lit(N,0.35)*(1.0+rim*0.6*aS); vUv=uv; vPt=aPaint; vH=aHair; vS=aS; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uHair,uMap; uniform vec3 uTip; varying vec2 vUv,vPt; varying vec3 vL; varying float vS,vH;
      void main(){ vec4 slow=texture2D(uHair,vUv*0.31); vec2 q=vUv+(slow.ba-0.5)*0.05*vS*min(1.5,vH)*(1.0-uTip.z); vec4 h=texture2D(uHair,q,-0.7); float s=vS, on=1.0; if(vH>0.03&&s>0.0){ float w=max(fwidth(h.r),0.02); on=clamp((h.r*1.08-s*(0.93+0.25*(slow.b-0.5)*(1.0-uTip.z)))/w+0.5,0.0,1.0); if(on<0.06) discard; }
        vec3 c=texture2D(uMap,vPt).rgb; float deep=smoothstep(0.05,0.75,vH); c*=mix(mix(0.95,uTip.x,deep),mix(1.03,uTip.y,deep),pow(s,0.8))*(1.0+(h.g-0.5)*0.34*(0.3+0.7*deep)); c=mix(c,c*c*1.3,(1.0-s)*0.35*deep); gl_FragColor=vec4(c*vL,on);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  m.uniforms.uHair.value = hairs(!!o.curl); m.uniforms.uMap.value = o.map; m.uniforms.uJ.value = rig.m; if (o.sway) m.uniforms.uSway = o.sway; return loose(g, m);
}

// ---------------------------------------------------------------- the shawls: fine wool with big painted roses, and a long knotted fringe
type C2 = CanvasRenderingContext2D;
/** The print, on nothing: the ground colour comes from the shawl. It repeats sideways; the border is at the bottom, the middle of the shawl at the top. */
const print = () => keep('babprint', () => canvasTexture(1024, 1024, (c, W, H) => {
  const r = rng(23), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  /** Draws a thing also at the other end, so that it repeats. */
  const twice = (x: number, y: number, reach: number, f: () => void) => { for (const o of [0, -W, W]) if (x + o > -reach && x + o < W + reach) { c.save(); c.translate(x + o, y); const keepR = seed; f(); seed = keepR; c.restore(); } seed += 7; };
  let seed = 3; const q = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const petal = (len: number, wide: number, base: string, mid: string, light: string, deep: string) => {
    const p = new Path2D(), w = wide * (0.9 + 0.25 * q()), t = len * (0.92 + 0.16 * q()), d = (q() - 0.5) * 0.25 * wide; p.moveTo(0, 0); p.bezierCurveTo(-w * 0.9, -t * 0.25, -w * 1.05 + d, -t * 0.95, -w * 0.22 + d, -t); p.quadraticCurveTo(d * 0.6, -t * 0.9, w * 0.25 + d, -t * 1.02); p.bezierCurveTo(w * 1.05 + d, -t * 0.92, w * 0.9, -t * 0.25, 0, 0);
    c.save(); c.clip(p); const g = c.createLinearGradient(0, 0, 0, -t); g.addColorStop(0, deep); g.addColorStop(0.45, base); g.addColorStop(0.8, mid); g.addColorStop(1, light); c.fillStyle = g; c.fillRect(-w * 2, -t * 1.2, w * 4, t * 1.4);
    // brush strokes that follow the petal
    for (let i = 0; i < 9; i++) { const k = (i / 8) * 2 - 1, a = i % 3; c.strokeStyle = a === 0 ? light : a === 1 ? deep : mid; c.globalAlpha = a === 1 ? 0.35 : 0.5; c.lineWidth = len * (0.03 + 0.04 * q()); c.beginPath(); c.moveTo(k * w * 0.18, -t * 0.12); c.quadraticCurveTo(k * w * 0.95, -t * 0.55, k * w * 0.62 + d, -t * (0.86 + 0.12 * q())); c.stroke(); }
    c.globalAlpha = 0.9; c.strokeStyle = light; c.lineWidth = len * 0.07; c.beginPath(); c.moveTo(-w * 0.78 + d, -t * 0.74); c.quadraticCurveTo(-w * 0.35 + d, -t * 1.02, d * 0.6, -t * 0.9); c.quadraticCurveTo(w * 0.4 + d, -t * 1.04, w * 0.8 + d, -t * 0.72); c.stroke(); c.restore(); c.globalAlpha = 0.45; c.strokeStyle = deep; c.lineWidth = Math.max(1.2, len * 0.03); c.stroke(p); c.globalAlpha = 1;
  };
  const PINK = ['#e0426a', '#f37f98', '#ffd3d4', '#8d1038'], ROSE = ['#d11f45', '#ef5a6c', '#ffb3a8', '#6d0a26'], CREAM = ['#f2c9a2', '#fbe2c0', '#fff8e6', '#c67a56'], PEACH = ['#ef8a52', '#fbb57c', '#ffe6bd', '#a93f22'];
  const rose = (x: number, y: number, R: number, [b, m, l, d]: string[], turn = 0) => twice(x, y, R * 1.3, () => {
    c.rotate(turn); c.fillStyle = d; c.beginPath(); c.arc(0, 0, R * 0.62, 0, TAU); c.fill();
    for (const [n, len, wide, off] of [[7, 1.0, 0.46, 0], [6, 0.80, 0.42, 0.4], [6, 0.60, 0.36, 0.1], [5, 0.42, 0.29, 0.5]] as const) { for (let i = 0; i < n; i++) { c.save(); c.rotate(((i + off + (q() - 0.5) * 0.25) / n) * TAU); petal(R * len, R * wide, b, m, l, d); c.restore(); } const g = c.createRadialGradient(0, 0, 0, 0, 0, R * len * 0.72); g.addColorStop(0, d); g.addColorStop(1, d + '00'); c.globalAlpha = 0.55; c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * len * 0.72, 0, TAU); c.fill(); c.globalAlpha = 1; }
    // the rolled heart
    c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = i * 2.2, k = R * (0.05 + 0.026 * i); c.strokeStyle = i % 3 === 0 ? l : i % 3 === 1 ? m : d; c.lineWidth = R * 0.055; c.beginPath(); c.arc(0, 0, k, a, a + 1.9); c.stroke(); }
  });
  const leaf = (x: number, y: number, L: number, a: number, tone = pick([0, 0, 1, 2])) => twice(x, y, L * 1.2, () => {
    const [b, l, d] = [['#2f7d3c', '#8cc454', '#123f22'], ['#4f8f2e', '#c9d862', '#20491a'], ['#1f7a63', '#74c8a0', '#0d3d38']][tone]; c.rotate(a); const p = new Path2D(), w = L * 0.27; p.moveTo(0, 0); const n = 6; for (let i = 1; i <= n; i++) { const k = i / n, h = w * Math.sin(Math.pow(k, 0.8) * Math.PI) + (i < n ? L * 0.03 : 0); p.quadraticCurveTo(-h * 1.15, -L * (k - 0.09), i === n ? 0 : -h * 0.86, -L * k); } for (let i = n - 1; i >= 0; i--) { const k = i / n, h = w * Math.sin(Math.pow(k, 0.8) * Math.PI) + (i > 0 ? L * 0.03 : 0); p.quadraticCurveTo(h * 1.15, -L * (k + 0.09), i === 0 ? 0 : h * 0.86, -L * k); }
    c.fillStyle = b; c.fill(p); c.save(); c.clip(p); c.fillStyle = l; c.globalAlpha = 0.45; c.fillRect(0, -L, w * 1.4, L); c.globalAlpha = 0.85; c.strokeStyle = l; c.lineWidth = L * 0.035; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -L); c.stroke(); c.lineWidth = L * 0.02; for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -L * i * 0.15); c.quadraticCurveTo(s * w * 0.5, -L * (i * 0.15 + 0.08), s * w, -L * (i * 0.15 + 0.22)); c.stroke(); } c.restore(); c.globalAlpha = 0.6; c.strokeStyle = d; c.lineWidth = 2; c.stroke(p); c.globalAlpha = 1;
  });
  const small = (x: number, y: number, R: number, col: string, eye: string) => twice(x, y, R * 1.4, () => { for (let i = 0; i < 5; i++) { c.save(); c.rotate((i / 5) * TAU + x); c.fillStyle = col; c.beginPath(); c.ellipse(0, -R * 0.58, R * 0.36, R * 0.46, 0, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.globalAlpha = 0.6; c.lineWidth = R * 0.09; c.beginPath(); c.moveTo(0, -R * 0.3); c.lineTo(0, -R * 0.8); c.stroke(); c.restore(); } c.fillStyle = eye; c.beginPath(); c.arc(0, 0, R * 0.26, 0, TAU); c.fill(); });
  const bud = (x: number, y: number, R: number, a: number, pal: string[]) => twice(x, y, R * 2.4, () => { c.rotate(a); c.strokeStyle = '#2f6a34'; c.lineWidth = R * 0.18; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, R * 1.8); c.quadraticCurveTo(R * 0.4, R * 0.8, 0, 0); c.stroke(); for (const s of [-0.45, 0.45, 0]) { c.save(); c.rotate(s); petal(R * 1.35, R * 0.5, pal[0], pal[1], pal[2], pal[3]); c.restore(); } c.fillStyle = '#3f8a3c'; for (const s of [-0.7, 0, 0.7]) { c.save(); c.rotate(s); c.beginPath(); c.ellipse(0, -R * 0.35, R * 0.17, R * 0.5, 0, 0, TAU); c.fill(); c.restore(); } });
  const curl = (x: number, y: number, L: number, a: number) => twice(x, y, L * 1.2, () => { c.rotate(a); c.strokeStyle = '#6f9f3f'; c.lineWidth = L * 0.035; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.3, -L * 0.5, -L * 0.25, -L * 0.7, L * 0.12, -L * 0.95); c.bezierCurveTo(L * 0.3, -L * 1.1, L * 0.34, -L * 0.8, L * 0.16, -L * 0.82); c.stroke(); for (let i = 1; i < 5; i++) { c.fillStyle = i % 2 ? '#e7b23c' : '#8cc454'; c.beginPath(); c.arc(L * (0.09 - 0.05 * (i % 2)) , -L * i * 0.19, L * 0.035, 0, TAU); c.fill(); } });
  // garland: three big roses, leaves behind them, buds and small flowers between
  const base = 590; for (let i = 0; i < 3; i++) { const x = 170 + i * 341, y = base + (i % 2 ? 26 : -14); for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + r() * 0.3; leaf(x + Math.sin(a) * 88, y - Math.cos(a) * 88, 120 + r() * 46, a + (r() - 0.5) * 0.5); } for (let k = 0; k < 4; k++) curl(x + (r() - 0.5) * 200, y - 120 + r() * 40, 90 + r() * 50, (r() - 0.5) * 1.6); }
  for (let i = 0; i < 3; i++) { const x = 340 + i * 341, y = base - 10; leaf(x - 20, y + 90, 96, 2.6); leaf(x + 26, y + 96, 96, -2.7); bud(x + 4, y - 118, 44, (r() - 0.5) * 0.6, pick([PEACH, PINK])); small(x - 46, y + 20, 36, '#4d86d8', '#ffe07a'); small(x + 40, y + 52, 32, '#7a6ad0', '#ffe07a'); small(x + 6, y - 28, 30, '#fff3d6', '#e08a2a'); }
  [PINK, CREAM, ROSE].forEach((p, i) => rose(170 + i * 341, base + (i % 2 ? 26 : -14), i === 1 ? 118 : 132, p, i * 0.7));
  // border: a row of small buds in arches, between two lines
  for (let i = 0; i < 8; i++) { const x = 64 + i * 128; twice(x, 900, 80, () => { c.strokeStyle = '#e7b23c'; c.lineWidth = 7; c.beginPath(); c.moveTo(-64, 34); c.quadraticCurveTo(-60, -48, 0, -56); c.quadraticCurveTo(60, -48, 64, 34); c.stroke(); }); bud(x, 902, 26, 0, i % 2 ? PINK : PEACH); leaf(x - 8, 930, 46, -1.0, 0); leaf(x + 8, 930, 46, 1.0, 1); }
  for (const [y, h, col] of [[948, 9, '#e7b23c'], [962, 20, '#c3203f'], [987, 7, '#fff0cc'], [1000, 24, '#1f5a44']] as const) { c.fillStyle = col; c.fillRect(0, y, W, h); } for (let i = 0; i < 64; i++) { c.fillStyle = '#fff0cc'; c.beginPath(); c.arc(8 + i * 16, 972, 4, 0, TAU); c.fill(); }
  // the middle: scattered sprigs
  for (const [x, y, k] of [[120, 300, 0], [470, 250, 1], [800, 315, 2], [300, 95, 1], [650, 100, 0], [980, 80, 2]]) { leaf(x - 10, y + 8, 74, -0.9 + r() * 0.3); leaf(x + 10, y + 8, 74, 0.9 + r() * 0.3); leaf(x, y + 16, 60, 3.0); rose(x, y, 44, [PINK, PEACH, ROSE][k], r() * 3); small(x + 58, y + 44, 19, '#4d86d8', '#ffe07a'); small(x - 58, y + 40, 17, '#fff3d6', '#e08a2a'); }
  void H;
}, { repeat: [1, 1] }));
/** Silk strands: knotted into a net at the top, loose below. */
const strands = () => keep('babfringe', () => canvasTexture(256, 256, (c) => {
  const r = rng(8), n = 8; c.lineCap = 'round'; const at = (row: number, i: number) => [(i + (row % 2 ? 0.5 : 0)) * (256 / n), 8 + row * 26];
  for (const [dx, col, w] of [[3, '#8a8a8a', 9], [0, '#ffffff', 6]] as const) for (let row = 0; row < 3; row++) for (let i = -1; i <= n; i++) for (const s of [0, 1]) { const a = at(row, i + (row % 2 ? 0 : 0)), b = at(row + 1, i + (row % 2 ? s : s - 1)); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0] + dx, a[1]); c.lineTo(b[0] + dx, b[1]); c.stroke(); }
  for (let row = 0; row <= 3; row++) for (let i = -1; i <= n; i++) { const a = at(row, i); c.fillStyle = '#dcdcdc'; c.beginPath(); c.ellipse(a[0], a[1], 8, 9, 0, 0, TAU); c.fill(); }
  for (let i = -1; i <= n; i++) { const [x, y] = at(3, i); for (let k = 0; k < 13; k++) { const g = 150 + r() * 105, e = x + (k - 6) * 2.5 + (r() - 0.5) * 9; c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 2 + r() * 1.6; c.beginPath(); c.moveTo(x + (k - 6) * 0.5, y); c.bezierCurveTo(x + (k - 6) * 1.7, y + 40, e + (r() - 0.5) * 6, 190, e, 226 + r() * 28); c.stroke(); } }
}));
/** Collects pieces of one shawl. Each point knows its shade, how freely it swings, how far it follows the chin, and whether it is fringe. */
class Shawl {
  private a: Record<string, number[]> = { position: [], normal: [], uv: [], aK: [] }; private idx: number[] = [];
  add(g: THREE.BufferGeometry, k: (u: number, v: number, p: THREE.Vector3) => [number, number, number, number], uv?: (u: number, v: number, p: THREE.Vector3) => [number, number]) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = this.a.position.length / 3, p = V();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const u = U.getX(i), v = U.getY(i), t = uv ? uv(u, v, p) : [u, v]; this.a.position.push(p.x, p.y, p.z); this.a.normal.push(N.getX(i), N.getY(i), N.getZ(i)); this.a.uv.push(t[0], t[1]); this.a.aK.push(...k(u, v, p)); }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(base + g.index!.getX(i)); return this;
  }
  /** Fringe along a line: `hem(k)` a point, `out(k)` where it hangs to. */
  fringe(n: number, L: number, hem: (k: number, o: THREE.Vector3) => void, down: (k: number, o: THREE.Vector3) => void, swing: (k: number) => number, chin = 0, seed = 1) {
    const a = V(), b = V(), d = V(), r = rng(seed);
    for (let i = 0; i < n; i++) { const l = L * (0.88 + 0.24 * r()), lean = (r() - 0.5) * 0.3, off = r(); hem(i / n, a); hem((i + 1) / n, b); down((i + 0.5) / n, d); const A = a.clone(), B = b.clone(), D = d.clone().normalize(), T = B.clone().sub(A), lift = 0.25 * (i % 2); this.add(grid(2, 4, (u, v, o) => { o.copy(A).addScaledVector(T, (u - 0.5) * (1.16 + 0.1 * v) + 0.5 + lean * v * 0.4).addScaledVector(D, v * l - 0.15); o.z += lift + 0.35 * Math.sin(v * 2.6 + off * 6) * v; }), (_u, v) => [0.78 + 0.3 * r() * 0.5, swing((i + 0.5) / n) + 0.55 * v * v, chin, 1], (u, v) => [u * 0.5 + (i % 2) * 0.5, 1 - v]); }
    return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const k in this.a) g.setAttribute(k, new THREE.Float32BufferAttribute(this.a[k], k === 'uv' ? 2 : k === 'aK' ? 4 : 3)); g.setIndex(this.idx); return g; }
}
interface Look { ground: string; fringe: string; /** How strongly the print is tinted, and with what. */ tint: string }
function shawlMaterial(look: Look, moves: { uSwing: THREE.IUniform; uChin: THREE.IUniform }, tie: THREE.IUniform = { value: new THREE.Vector4(0, 0, 0, 1) }) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.45 }), 'babshawl', (s) => {
    Object.assign(s.uniforms, moves, { uPrint: { value: Object.assign(print(), { wrapT: THREE.MirroredRepeatWrapping }) }, uFringe: { value: strands() }, uGround: { value: C(look.ground) }, uSilk: { value: C(look.fringe) }, uTint: { value: C(look.tint) }, uTie: tie });
    s.vertexShader = 'attribute vec4 aK; uniform vec4 uSwing,uTie; uniform float uChin; varying vec4 vK; varying vec2 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; if(aK.y>0.0) transformed=mix(uTie.xyz,transformed,uTie.w); vK=aK; vP=uv; float w=aK.y; transformed.x+=w*(uSwing.x*7.0+0.35*sin(uSwing.w*1.9+position.x*0.5)); transformed.z+=w*(uSwing.y*7.0+0.25*sin(uSwing.w*1.6+position.x*0.4)+uSwing.z*0.5); transformed.y+=w*uSwing.z*0.35-uChin*aK.z;`);
    s.fragmentShader = 'uniform sampler2D uPrint,uFringe; uniform vec3 uGround,uSilk,uTint; varying vec4 vK; varying vec2 vP;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `float silk=step(0.5,vK.w), body=0.0;
        if(silk>0.5){ vec4 f=texture2D(uFringe,vP); if(f.a<0.42) discard; diffuseColor.rgb=uSilk*(0.35+0.85*f.r)*mix(0.62,1.0,smoothstep(0.1,0.7,1.0-vP.y)); }
        else { vec4 p=texture2D(uPrint,vP); body=1.0-p.a; diffuseColor.rgb=mix(uGround,p.rgb*uTint,p.a); }
        float cam=clamp(vK.x,0.0,1.4); diffuseColor.rgb*=cam; if(!gl_FrontFacing&&silk<0.5) diffuseColor.rgb*=0.55;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.88,0.42,silk);')
      .replace('#include <normal_fragment_maps>', `if(silk<0.5){ vec2 q=vP*vec2(150.0,150.0); float fine=smoothstep(0.55,0.15,fwidth(q.x)); float t=sin((q.x+q.y)*6.2832*0.5)*0.5+0.35*sin((q.x-q.y)*6.2832*0.5); vec3 e1=normalize(dFdx(-vViewPosition)), e2=normalize(dFdy(-vViewPosition)); normal=normalize(normal+(e1*dFdx(t)+e2*dFdy(t))*-0.10*fine); }`)
      .replace('#include <opaque_fragment>', `{ float fz=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2); outgoingLight+=(diffuseColor.rgb*0.9+0.03)*fz*0.55*(1.0-silk)*(ambientLightColor+vec3(0.35)); }\n#include <opaque_fragment>`);
  });
}
/** The head and the wrapped neck as one egg, seen from the face: `th` goes round the face from the top, `ph` from the face to the back. */
const wrap = (th: number, ph: number, g: number, o: THREE.Vector3) => { const s = Math.sin(ph), x = Math.sin(th) * s, y = Math.cos(th) * s, z = Math.cos(ph); return o.set(x * (8.8 + g), 0.6 + y * (y > 0 ? 14.6 + g : 12.2 + g * 0.8), -2.6 + z * (z > 0 ? 8.3 + g * 0.75 : 10.6 + g)); };
/** Where the cloth ends around the face: straight over the forehead, along the cheeks, just under the chin. `back` moves it away from the face. */
const edgeAt = (th: number, g: number, back: number) => { const s = Math.abs(Math.sin(th)) / ((7.45 + back) / (8.8 + g)), k = Math.cos(th), t = Math.abs(k) / (k > 0 ? (7.1 + back) / (14.6 + g) : (10.0 + back * 0.55) / (12.2 + g * 0.8)), e = k > 0 ? 2.35 : 2.15; return Math.asin(Math.min(0.97, 1 / Math.pow(Math.pow(s, e) + Math.pow(t, e), 1 / e))); };
/** A shawl on the head: the hood, the knot under the chin and its two ends. */
function hood(g: number, back: number, knotAt: THREE.Vector3, size: number, seed: number) {
  const S = new Shawl(), NV = 26, LIP = 5, row = (v: number) => Math.round(v * NV), kOf = (i: number) => Math.max(0, (i - LIP) / (NV - LIP));
  // soft pleats that run round the cheeks to the knot, and long folds over the crown
  const pleat = (th: number, k: number) => { const low = 0.5 - 0.5 * Math.cos(th), sd = Math.sin(th); return 0.62 * smooth01((low - 0.22) / 0.5) * Math.sin(k * 40 + 1.6 * Math.sin(th * 2 + seed) + 1.2 * sd) * smooth01(k * 9) * (1 - smooth01((k - 0.40) / 0.3)) + 0.42 * smooth01((0.62 - low) / 0.4) * (Math.sin(th * 8 + 2.2 * Math.sin(th * 2.5 + seed) + k * 3) + 0.5 * Math.sin(th * 17 + seed * 2 + k * 5)) * smooth01((k - 0.02) * 4); };
  S.add(grid(72, NV, (u, v, o) => {
    const th = u * TAU, i = row(v), e = edgeAt(th, g, back), k = kOf(i), low = 0.5 - 0.5 * Math.cos(th), ph = i < LIP ? e + [1.0, 0.45, 0.12, 0.02, -0.045][i] : lerp(e, Math.PI - 0.02, Math.pow(k, 1.25));
    wrap(th, i < LIP && g < 2 ? e : ph, i < LIP ? (g < 2 ? g : i < 2 ? 1.9 : g + [0, 0, -0.8, -0.5, 0.05][i]) : g + pleat(th, k), o); if (i < LIP && g < 2) { const q = [0.895, 0.935, 0.975, 0.996, 1.004][i]; o.x *= q; o.y = 0.6 + (o.y - 0.6) * q; o.z -= [3.3, 1.8, 0.6, 0.05, 0][i]; } if (i >= LIP) o.y -= 0.7 * Math.exp(-((k - 0.4) ** 2) * 20) * (1 - low);
  }, true), (u, v) => { const i = row(v), th = u * TAU, low = 0.5 - 0.5 * Math.cos(th), k = kOf(i); return [i < 2 ? 0.22 : i === 2 ? 0.42 : i === 3 ? 0.75 : 1.02 - 0.22 * low * smooth01(k * 4) + 0.42 * pleat(th, k), 0, smooth01((low - 0.55) / 0.4) * (1 - smooth01((k - 0.2) / 0.5)), 0]; },
  (u, v) => { const i = row(v), k = kOf(i); return i < (g < 2 ? 4 : 2) ? [0.332, 0.22] : [u * 3 + seed * 0.13, 0.02 + (i - 3) * 0.012 + 1.35 * Math.pow(k, 1.1)]; });
  // knot: three pads of cloth over each other
  const K = knotAt; for (const [dx, dy, dz, rx, ry, rz, rot] of [[0, 0, 0.4, 1.7, 1.35, 1.25, 0.25], [-1.1, 0.5, -0.1, 1.5, 1.0, 1.0, 0.7], [1.1, 0.5, -0.1, 1.5, 1.0, 1.0, -0.7]]) S.add(egg(rx * size, ry * size, rz * size, 14, 10).applyMatrix4(new THREE.Matrix4().makeRotationZ(rot).setPosition(K.x + dx * size, K.y + dy * size, K.z + dz)), (u, v) => [0.75 + 0.35 * Math.sin(v * Math.PI) + 0.08 * Math.sin(u * 40), 0.02, 1, 0], (u, v) => [u * 0.35 + seed * 0.3, 0.30 + v * 0.25]);
  // ends: two triangles, pleated where they leave the knot
  for (const s of [-1, 1]) {
    const L = 11.5 * size, dir = V(s * 0.60, -1, 0.12).normalize(), side = V(1, s * 0.60, 0).normalize(), at = (u: number, v: number, o: THREE.Vector3) => { const x = u * 2 - 1, w = (0.9 + 3.6 * Math.pow(v, 0.75)) * size, f = 0.55 * (1 - 0.45 * v) * Math.sin(x * 6.5 + s); o.copy(K).addScaledVector(dir, v * L * (1 - 0.13 * x * s)).addScaledVector(side, x * w); o.z += 0.5 + f * smooth01(v * 3) + 0.9 * Math.sin(v * 2.4); return o; };
    S.add(grid(14, 12, (u, v, o) => { at(u, v, o); }), (u, v) => [0.62 + 0.45 * smooth01(v * 2.2) + 0.16 * Math.cos((u * 2 - 1) * 6.5 + s), 0.02 + 0.5 * v * v, 1, 0], (u, v) => [0.17 + seed * 0.333 + s * 0.17 + (u - 0.5) * 0.46, 0.02 + (1 - v) * 0.62]);
    const a = V(), b = V(); S.fringe(7, 5.2 * size, (k, o) => { at(k, 1, o); }, (k, o) => { at(k, 1, a); at(k, 0.9, b); o.copy(a).sub(b).normalize().add(V(0, -0.7, 0)); }, () => 0.52, 1, seed + s + 3);
  }
  return S;
}
/** The rest of the shawl: over the shoulders, with the garland along the hem and long fringe. */
function cape(R: number, y0: number, drop: number, dip: number, L: number, seed: number) {
  const S = new Shawl(), at = (a: number, k: number, o: THREE.Vector3) => { const r = lerp(5.2, R, Math.pow(k, 0.9)), c = Math.cos(a), f = k * (0.75 * Math.sin(a * 11 + 1.5 * Math.sin(a * 4 + seed)) + 0.3 * Math.sin(a * 23 + seed)); return o.set(Math.sin(a) * (r * 1.08 + f), y0 - drop * Math.pow(k, 1.35) - dip * Math.pow(k, 1.3) * Math.max(0, c) ** 1.5 + 0.25 * f, -4.4 + c * (r * 0.75 + f) + 1.7 * k * Math.max(0, c)); };
  S.add(grid(84, 11, (u, k, o) => { at(u * TAU - Math.PI, k, o); }, true), (u, k) => { const a = u * TAU - Math.PI; return [0.55 + 0.5 * smooth01(k * 2.4) + 0.13 * k * Math.sin(a * 11 + 1.5 * Math.sin(a * 4 + seed)), 0.16 * k * k, 0, 0]; }, (u, k) => [u * 5 + 0.17, 0.02 + (1 - k) * 0.80]);
  const a = V(), b = V(); S.fringe(76, L, (k, o) => { at(k * TAU - Math.PI, 1, o); }, (k, o) => { at(k * TAU - Math.PI, 1, a); at(k * TAU - Math.PI, 0.9, b); o.copy(a).sub(b).normalize().multiplyScalar(0.55).add(V(0, -0.8, 0)); }, () => 0.16, 0, seed + 11); return S;
}
/** The last one: folded into a band, from under the chin over the ear muffs to the top, tied there like a present. */
function band() {
  const S = new Shawl(), at = (th: number, x: number, o: THREE.Vector3) => { const s = Math.sin(th), c = Math.cos(th), f = 0.22 * Math.sin(x * 9 + th * 2); const R = 1 - 0.24 * smooth01(-c * 1.7), F = f - 1.35 * (x + 1); return o.set(s * (15.6 * R + F + 0.9 * (1 - x * x)), 2.6 + c * (c > 0 ? 15.2 + F : 16.9 + F), lerp(1.2, 4.2, 0.5 + 0.5 * c) + x * 3.0 * (1 - 0.25 * Math.max(0, c)) - Math.abs(c) * 0.6); };
  S.add(grid(64, 8, (u, v, o) => { at(u * TAU, v * 2 - 1, o); }, true), (u, v) => [0.80 + 0.26 * Math.sin(v * Math.PI) + 0.10 * Math.sin((v * 2 - 1) * 9 + u * TAU * 2), 0, 0, 0], (u, v) => [u * 4 + 0.17, 0.10 + v * 0.42]);
  const K = V(0, 16.4, 6.8); S.add(egg(1.9, 1.5, 1.4, 14, 10).translate(K.x, K.y, K.z), (u, v) => [0.8 + 0.3 * Math.sin(v * Math.PI) + 0.08 * Math.sin(u * 40), 0.02, 0, 0], (u, v) => [u * 0.4, 0.3 + v * 0.25]);
  for (const s of [-1, 1]) { const L = 9.5, dir = V(s * 0.95, 0.72, 0.12).normalize(), side = V(-0.72, s * 0.95, 0).normalize(), end = (u: number, v: number, o: THREE.Vector3) => { const x = u * 2 - 1, w = 0.8 + 3.1 * Math.sin(Math.min(1, v * 0.92 + 0.02) * 2.5) * (v > 0.75 ? 1 - (v - 0.75) * 0.9 : 1); o.copy(K).addScaledVector(dir, v * L).addScaledVector(side, x * w); o.y -= 3.2 * v * v; o.z += 0.4 + 0.5 * Math.sin(x * 5 + s) * (1 - 0.4 * v) + 0.6 * Math.sin(v * 3); return o; };
    S.add(grid(12, 10, (u, v, o) => { end(u, v, o); }), (u, v) => [0.68 + 0.42 * smooth01(v * 2.2) + 0.12 * Math.cos((u * 2 - 1) * 5 + s), 0.45 * v * v, 0, 0], (u, v) => [0.5 + s * 0.17 + (u - 0.5) * 0.44, 0.02 + (1 - v) * 0.62]); const a = V(), b = V(); S.fringe(5, 3.6, (k, o) => { end(k, 1, o); }, (k, o) => { end(k, 1, a); end(k, 0.9, b); o.copy(a).sub(b).normalize().add(V(0, -0.8, 0)); }, () => 0.45, 0, 30 + s); }
  return S;
}

// ---------------------------------------------------------------- everything knitted: scarf, hat, mittens, the ball of wool
/** Charts of 48 x 16 stitches, one above the other. */
const SCARF = 0, HATS = 1, RIM = 2, MITT = 3, WRIST = 4, BALL = 5;
const charts = () => keep('babcharts', () => {
  const W = 48, H = 96, d = new Uint8Array(W * H * 4), r = rng(6), pal: Record<string, number[]> = { m: [232, 158, 38], M: [206, 122, 20], c: [252, 240, 214], b: [44, 86, 156], n: [26, 48, 104], r: [196, 28, 62], R: [150, 14, 44], w: [255, 250, 240], g: [60, 128, 84] };
  const at = (id: number, x: number, y: number): string => {
    if (id === SCARF) return y < 4 ? 'c' : y === 4 || y === 15 ? 'r' : y > 6 && y < 13 && (x + y) % 4 === 0 ? 'M' : 'm';
    if (id === HATS) { const X = Math.abs((x % 16) - 8), Y = Math.abs(y - 7); return X === Y && X < 7 ? 'w' : (X === 0 || Y === 0) && X + Y < 7 ? 'w' : X + Y === 4 && X && Y ? 'w' : X + Y > 11 ? 'r' : y === 15 ? 'c' : 'b'; }
    if (id === RIM) return y % 8 < 2 ? 'r' : y % 8 === 2 || y % 8 === 7 ? 'c' : 'w';
    if (id === MITT) { const X = Math.abs((x % 8) - 4), Y = Math.abs((y % 8) - 4); return X + Y === 3 ? 'w' : X + Y === 0 ? 'w' : X + Y > 6 ? 'g' : 'r'; }
    if (id === WRIST) return y % 6 < 2 ? 'w' : 'g';
    return (x + y * 3) % 7 ? 'm' : 'M';
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = pal[at(Math.floor(y / 16), x, y % 16)], f = 0.9 + 0.16 * r(); d.set([Math.min(255, q[0] * f), Math.min(255, q[1] * f), Math.min(255, q[2] * f), 255], (y * W + x) * 4); }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
});
/** Knitted pieces with bones. aSt = column, row, chart, ribs; aK = shade, how much it grows with the needles' work. */
class Knit {
  private a: Record<string, number[]> = { position: [], normal: [], aSt: [], aJ: [], aK: [] }; private idx: number[] = [];
  add(g: THREE.BufferGeometry, bone: number, chart: number, st: (u: number, v: number, p: THREE.Vector3) => [number, number], o: { rib?: number; shade?: (u: number, v: number, p: THREE.Vector3) => number; grow?: (v: number) => number } = {}) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = this.a.position.length / 3, p = V();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const u = U.getX(i), v = U.getY(i), s = st(u, v, p); this.a.position.push(p.x, p.y, p.z); this.a.normal.push(N.getX(i), N.getY(i), N.getZ(i)); this.a.aSt.push(s[0], s[1], chart, o.rib ?? 0); this.a.aJ.push(bone, bone, 0); this.a.aK.push(o.shade?.(u, v, p) ?? 1, o.grow?.(v) ?? 0); }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(base + g.index!.getX(i)); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const k in this.a) g.setAttribute(k, new THREE.Float32BufferAttribute(this.a[k], k === 'aSt' ? 4 : k === 'aK' ? 2 : 3)); g.setIndex(this.idx); return g; }
}
function knitMaterial(rig: Bones, u: { uSwing: THREE.IUniform; uLong: THREE.IUniform }) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.45 }), 'babknit' + rig.m.length, (s) => {
    Object.assign(s.uniforms, u, { uChart: { value: charts() }, uJ: { value: rig.m } });
    s.vertexShader = SKIN(rig.m.length) + 'attribute vec4 aSt; attribute vec2 aK; uniform vec4 uSwing; uniform float uLong; varying vec4 vSt; varying float vShade;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', BONE + ' vec3 objectNormal=mat3(jm)*normal;')
      .replace('#include <begin_vertex>', 'vec3 q0=position; vSt=aSt; vShade=aK.x; if(aK.y>0.0){ q0.y-=aK.y*uLong; vSt.y+=aK.y*uLong/0.92; q0.x+=aK.y*aK.y*uSwing.x*8.0; q0.z+=aK.y*aK.y*(uSwing.y*8.0); } vec3 transformed=(jm*vec4(q0,1.0)).xyz;');
    s.fragmentShader = `uniform sampler2D uChart; varying vec4 vSt; varying float vShade;
      float h21(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      const float SL=0.78;
      float yarn(vec2 st){ float x=fract(st.x)-0.5, ax=abs(x)*2.0, y=st.y-ax*SL, b=fract(y), a=(ax-0.5)*2.0; float r=max(0.0,1.0-a*a); return sqrt(r)*(0.80+0.20*sin(3.14159*b))*smoothstep(0.0,0.20,b)*smoothstep(1.0,0.84,b)+0.10*sin((b*1.9+a*0.55*sign(x))*12.566)*r; }
      float ribs(vec2 st){ float g=0.5+0.5*cos(st.x*3.14159); return yarn(st)*0.45+1.35*smoothstep(0.10,0.80,g); }
      float wound(vec2 st){ float b=fract(st.y); return sqrt(max(0.0,1.0-4.0*(b-0.5)*(b-0.5)))+0.10*sin((st.x*7.0+b*3.0)*6.283); }
      float relief(vec2 st,float rib){ return rib>1.5?wound(st):rib>0.5?ribs(st):yarn(st); }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `vec2 st=vSt.xy; float sx=fract(st.x)-0.5, sy=vSt.w>1.5?st.y:st.y-abs(sx)*2.0*SL; vec2 cell=vec2(floor(st.x),floor(sy)); float fine=smoothstep(0.75,0.28,fwidth(st.x)), hh=relief(st,vSt.w);
        vec3 col=texture2D(uChart,vec2((mod(cell.x,48.0)+0.5)/48.0,(floor(vSt.z+0.5)*16.0+mod(cell.y,16.0)+0.5)/96.0)).rgb; col*=(0.90+0.2*h21(floor(st*vec2(9.0,5.0))))*(0.93+0.14*h21(cell+3.0)); col*=mix(0.80,mix(0.22,1.12,smoothstep(0.0,vSt.w>0.5&&vSt.w<1.5?1.1:0.62,hh)),fine); col*=vShade; if(!gl_FrontFacing) col*=0.4; diffuseColor.rgb=col;`)
      .replace('#include <normal_fragment_maps>', `{ vec3 sX=dFdx(-vViewPosition), sY=dFdy(-vViewPosition); vec3 R1=cross(sY,normal), R2=cross(normal,sX); float det=dot(sX,R1)*faceDirection; float am=0.30*mix(0.3,1.0,fine); vec2 dH=vec2(relief(st+dFdx(st),vSt.w)-hh,relief(st+dFdy(st),vSt.w)-hh)*am; vec3 g=sign(det)*(dH.x*R1+dH.y*R2); normal=normalize(abs(det)*normal-g); }`)
      .replace('#include <opaque_fragment>', `float fz=pow(1.0-abs(dot(normalize(vViewPosition),normalize(vNormal))),2.4); outgoingLight+=(diffuseColor.rgb*0.85+0.05)*fz*0.6*(ambientLightColor+vec3(0.3));\n#include <opaque_fragment>`);
  });
}
/** Loose ends of yarn, one card each is too flat for wool: thick twisted strands. */
const tassel = (b: Bag, bone: number, at: THREE.Vector3, L: number, col: string, n: number, w: number) => { for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * w; b.add(wire(Array.from({ length: 5 }, (_, k) => V(at.x + x * (1 + 0.15 * k / 4) + 0.12 * Math.sin(k * 1.9 + i), at.y - (k / 4) * L * (0.9 + 0.2 * ((i * 7) % 5) / 5), at.z + 0.2 * Math.sin(k * 1.3 + i * 2))), (k) => 0.26 * (1.05 - 0.3 * k), 5), (c, _p, _n, _u, v) => { c.set(col).multiplyScalar(0.7 + 0.35 * v + 0.1 * (i % 2)); }, bone, 0.95, FELT); } };

// ---------------------------------------------------------------- shapes
/** Scarf (twice round the neck, one end finished, one still on the needles) and the ball of wool. */
function scarfWool() {
  const rig = new Bones().add('scarf', 0, 0, 0).add('end', -4.6, -15.5, 8.4, 'scarf').add('work', 6.6, -15.8, 8.6, 'scarf').add('ball', 0, 0, 0), k = new Knit(), id = rig.ids, ST = 0.92;
  const loop = (y: number, rx: number, rf: number, rb: number, tilt: number, tw: number, th: number, turn: number) => k.add(grid(44, 11, (u, v, o) => { const a = u * TAU + turn, q = v * TAU, c = Math.cos(a), w = 1 + 0.07 * Math.sin(a * 3 + turn * 2) + 0.05 * Math.sin(a * 7), r = Math.cos(q) * tw * w; o.set(Math.sin(a) * (rx + r), y - tilt * c + Math.sin(q) * th * w + 0.25 * Math.sin(a * 4 + turn), -4 + c * ((c > 0 ? rf : rb) + r)); }, true), id.scarf, SCARF, (u, v) => [v * 16, (u * TAU * (rx + rf) * 0.5) / ST], { shade: (_u, v) => 0.72 + 0.33 * smooth01(0.5 + 0.5 * Math.sin(v * TAU + 0.6)) });
  loop(-16.4, 10.6, 11.6, 9.0, 0.7, 2.2, 2.2, 0.4); loop(-12.9, 9.4, 10.6, 8.2, 1.0, 2.1, 2.1, 0);
  const strip = (bone: number, x: number, L: number, grow: number, z0: number) => k.add(grid(12, 16, (u, v, o) => { const a = u * TAU, sx = Math.sin(a), w = 2.7 * (1 - 0.10 * Math.sin(v * 3)); o.set(x + Math.sign(sx) * Math.pow(Math.abs(sx), 0.7) * w, -15.6 - v * L, z0 + 3.6 * Math.sin(v * 1.5) + Math.cos(a) * 0.62 + 0.3 * Math.cos(sx * 5) * v); }, true), bone, SCARF, (u, v) => [(Math.sin(u * TAU) * 2.7) / ST + 6.5, (v * L) / ST], { grow: () => 0, shade: (_u, v) => 0.6 + 0.45 * smooth01(v * 5) });
  strip(id.end, -4.6, 8.5, 0, 8.4);
  k.add(grid(12, 18, (u, v, o) => { const a = u * TAU, sx = Math.sin(a), w = 2.7; o.set(6.6 + Math.sign(sx) * Math.pow(Math.abs(sx), 0.7) * w, -15.8 - v * 8, 9.5 + 6.4 * Math.sin(v * 1.4) + Math.cos(a) * 0.62); }, true), id.work, SCARF, (u, v) => [(Math.sin(u * TAU) * 2.7) / ST + 6.5, (v * 8) / ST], { grow: (v) => Math.max(0.0001, v), shade: (_u, v) => 0.6 + 0.45 * smooth01(v * 5) });
  // the ball: strands wound in three directions
  for (const [rx, rz, q] of [[0, 0, 1], [1.25, 0.4, 1.012], [0.5, 1.5, 1.02]]) k.add(grid(20, 10, (u, v, o) => { const a = u * TAU, e = q === 1 ? v * Math.PI : 0.62 + v * (Math.PI - 1.24); o.set(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)).multiplyScalar(3.1 * q); }, true).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))), id.ball, BALL, (u, v) => [u * 20, v * 11], { rib: 2, shade: () => (q === 1 ? 0.75 : 1) });
  const b = new Bag(), br = new Bones().add('end', -4.6, -15.5, 8.4).add('n1', 0, 0, 0).add('n2', 0, 0, 0); tassel(b, br.ids.end, V(-4.6, -23.9, 8.4 + 3.6 * Math.sin(1.5)), 4.2, '#e8a02a', 7, 5.0); tassel(b, br.ids.end, V(-4.6, -23.9, 8.4 + 3.6 * Math.sin(1.5) - 0.5), 4.0, '#fbeed4', 6, 4.4);
  for (const [n, s] of [['n1', 1], ['n2', -1]] as const) { b.add(new THREE.CylinderGeometry(0.24, 0.24, 11, 8, 1).translate(0, 1.5, 0), (c, p) => { c.set('#c98a4a').lerp(C('#8a5426'), clamp01(0.5 + 0.5 * noise3(p.x * 4, p.y * 0.6, s))); }, br.ids[n], 0.35); b.add(new THREE.ConeGeometry(0.24, 1.1, 8).rotateX(Math.PI).translate(0, -4.55, 0), '#b07638', br.ids[n], 0.35); b.add(egg(0.62, 0.62, 0.62, 12, 8).translate(0, 7.2, 0), s > 0 ? '#c3203f' : '#2c569c', br.ids[n], 0.2); }
  return { rig, wool: k.geometry(), br, bits: b.geometry() };
}
/** The hat over the shawls. */
function hatWool() {
  const rig = new Bones().add('hat', 0, 8, -2.6).add('mL', 12.6, 2.8, -1.8).add('mR', -12.6, 2.8, -1.8).add('hoop', 0, 3, -1), k = new Knit(), id = rig.ids, ring = (a: number, r: number, y: number, o: THREE.Vector3) => { const c = Math.cos(a); return o.set(Math.sin(a) * r * 10.7, y - (1 - c) * 1.9 * clamp01((18.4 - y) / 10), -2.6 + c * r * (c > 0 ? 9.9 : 11.6)); };
  k.add(grid(48, 9, (u, v, o) => { const a = u * TAU - Math.PI, q = v * TAU; ring(a, 1.0 + 0.075 * Math.cos(q) + 0.004 * Math.cos(a * 48), 9.9 + Math.sin(q) * 2.0, o); }, true), id.hat, RIM, (u, v) => [u * 96, Math.abs(v < 0.25 ? v + 0.25 : v < 0.75 ? 0.75 - v : v - 0.75) * 16], { rib: 1, shade: (_u, v) => 0.7 + 0.35 * smooth01(0.6 + 0.5 * Math.sin(v * TAU)) });
  k.add(grid(48, 10, (u, v, o) => { const a = u * TAU - Math.PI, e = v * 1.44; ring(a, 0.99 * Math.pow(Math.cos(e), 0.75) * (1 + 0.03 * Math.sin(a * 3 + 1)), 10.9 + 7.4 * Math.sin(e), o); }, true), id.hat, HATS, (u, v) => [u * 96, v * 13], { shade: (_u, v) => 0.65 + 0.4 * smooth01(v * 6) });
  const p = new Pelt(), pal = (x: number) => () => [x, 0.5] as [number, number]; p.add(soft((x, y, z) => el(x, y, z, 2.6, 2.5, 2.6), 5, 6).translate(0, 20.1, -2.6), { paint: pal(0.17), hair: () => 1.0, comb: (_p, _n, o) => o.set(0, -0.15, 0), bind: id.hat });
  for (const [n, s] of [['mL', 1], ['mR', -1]] as const) p.add(soft((x, y, z) => el(x, y, z, 2.0, 3.3, 3.3), 5, 7).translate(s * 12.6, 2.8, -1.8), { paint: pal(0.5), hair: () => 1.0, comb: (_p, _n, o) => o.set(s * 0.1, -0.2, 0.1), bind: id[n] });
  const b = new Bag(); b.add(wire(Array.from({ length: 33 }, (_, i) => { const a = (i / 32 - 0.5) * Math.PI; return V(Math.sin(a) * 12.9, 3 + Math.cos(a) * 15.6, 0.4); }), () => 0.62, 8), '#c3203f', id.hoop, 0.6, FELT); for (const s of [-1, 1]) b.add(egg(1.3, 1.9, 1.9, 12, 8).translate(s * 12.3, 3.2, -0.6), '#8f1230', id.hoop, 0.6, FELT);
  return { rig, wool: k.geometry(), pelt: p.geometry(), bits: b.geometry() };
}
/** One caring hand: knitted mitten with fingers to +y, thumb to +x, ribbed cuff. Bones: right hand, left hand (mirrored). */
function handWool() {
  const rig = new Bones().add('L', 0, 0, 0).add('R', 0, 0, 0), k = new Knit();
  const mirror = (g: THREE.BufferGeometry) => { const P = g.attributes.position, N = g.attributes.normal, ix = g.index!; for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); } for (let i = 0; i < ix.count; i += 3) { const q = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, q); } return g; };
  for (const [n, m] of [['L', 1], ['R', -1]] as const) {
    const side = (g: THREE.BufferGeometry) => (m < 0 ? mirror(g) : g), g = side(soft((x, y, z) => el(x, y, z, 3.05 - 0.10 * y, 5.6, 1.95), 7, 9).translate(0, 4.9, 0)), th = side(soft((x, y, z) => el(x, y, z, 1.25, 2.9, 1.25), 5, 9).rotateZ(-0.78).translate(3.55, 3.7, 0.55)), w = side(grid(22, 5, (u, v, o) => { const a = u * TAU, r = 1 + 0.10 * Math.sin(v * Math.PI) + 0.02 * Math.cos(a * 11); o.set(Math.sin(a) * 2.45 * r, -2.9 + v * 3.6, Math.cos(a) * 1.8 * r); }, true));
    { const c = Math.cos(0.78), s = Math.sin(0.78); k.add(th, rig.ids[n], MITT, (_u, _v, p) => { const x = p.x * m - 3.55, y = p.y - 3.7; return [(x * c - y * s) / 0.6 + (p.z < 0.55 ? 24 : 0), (x * s + y * c) / 0.5 + 4]; }); }
    k.add(g, rig.ids[n], MITT, (_u, _v, p) => [p.x / 0.62 + (p.z < 0 ? 24.5 : 0.5) + 8, p.y / 0.52], { shade: (_u, _v, p) => 0.72 + 0.32 * smooth01((p.y + 0.5) / 3) }); k.add(w, rig.ids[n], WRIST, (u, v) => [u * 22, v * 6], { rib: 1 });
  }
  return { rig, wool: k.geometry() };
}
/** Linen sleeve with an embroidered cuff; it hangs down from the wrist at 0. */
const sleeve = () => grid(26, 16, (u, v, o) => { const a = u * TAU, g = smooth01(v * 5), r = lerp(1.62, 3.7, Math.pow(v, 0.5)) * (1 + 0.07 * g * Math.sin(a * 9) * (1 - v * 0.6) + 0.03 * Math.sin(v * 22 + a * 2)); o.set(Math.sin(a) * r * 1.1, 1.0 - v * 46, Math.cos(a) * r * 0.9); }, true);
const linen = () => keep('bablinen', () => canvasTexture(512, 512, (c, W, H) => {
  const r = rng(4); c.fillStyle = '#e8dcc4'; c.fillRect(0, 0, W, H); for (let i = 0; i < 700; i++) { c.fillStyle = r() < 0.5 ? 'rgba(170,150,120,0.10)' : 'rgba(255,255,255,0.35)'; if (r() < 0.5) c.fillRect(0, r() * H, W, 1.5); else c.fillRect(r() * W, 0, 1.5, H); }
  const s = 8, put = (x: number, y: number, col: string) => { c.strokeStyle = col; c.lineWidth = 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x * s + 1.5, y * s + 1.5); c.lineTo(x * s + 6.5, y * s + 6.5); c.moveTo(x * s + 6.5, y * s + 1.5); c.lineTo(x * s + 1.5, y * s + 6.5); c.stroke(); };
  // two rows of steps and a band of stars, in red with a little black
  for (let y = 0; y < 22; y++) for (let x = 0; x < 64; x++) { const m = Math.abs((x % 16) - 8), n = Math.abs(y - 11), e = m + n; let k = ''; if (y === 0 || y === 21) k = 'r'; else if (y === 2 || y === 19) k = x % 4 < 2 ? 'r' : ''; else if (y > 3 && y < 18) k = e === 7 ? 'r' : e === 8 && m > 1 ? 'k' : m === n && m < 5 ? 'r' : (m === 0 || n === 0) && e < 5 ? 'k' : e > 11 ? 'r' : ''; if (k) put(x, y + 3, k === 'r' ? '#b00f26' : '#1c1014'); }
  for (let x = 0; x < 64; x++) for (let y = 30; y < 36; y++) if (Math.abs((x % 8) - 4) === y - 30) put(x, y, '#b00f26');
}));
/** Ice flowers that grow out of a corner of the window (top left of the drawing). */
const ferns = () => keep('babferns', () => canvasTexture(512, 512, (c) => {
  const r = rng(12); c.lineCap = 'round'; c.strokeStyle = '#fff';
  const stem = (x: number, y: number, a: number, len: number, deep: number, turn: number) => { const n = Math.max(3, Math.round(len / (deep ? 5 : 8))), st = len / n; for (let i = 0; i < n; i++) { const k = i / n, nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st; c.globalAlpha = (deep === 0 ? 0.95 : deep === 1 ? 0.75 : 0.5) * (1 - 0.6 * k) * Math.max(0, 1 - Math.hypot(x, y) / 520); c.lineWidth = [2.6, 1.5, 0.9][deep] * (1 - 0.6 * k); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; a += turn + (r() - 0.5) * 0.05; if (deep < 2) for (const s of [-1, 1]) stem(x, y, a + s * (0.85 + 0.15 * r()), len * (deep ? 0.30 : 0.34) * Math.sin(Math.PI * Math.min(1, 0.22 + 0.8 * k)) * (0.8 + 0.4 * r()), deep + 1, -s * turn * 0.6 - s * 0.05); } };
  for (const [x, y, a, l, t] of [[0, 0, 0.80, 330, 0.012], [0, 20, 1.25, 300, -0.016], [20, 0, 0.32, 300, 0.018], [0, 120, 1.05, 260, -0.03], [130, 0, 0.55, 230, 0.03], [0, 250, 1.0, 220, -0.035], [260, 0, 0.62, 190, 0.035], [0, 370, 0.9, 130, -0.04], [380, 0, 0.7, 120, 0.04]]) stem(x, y, a, l, 0, t);
  c.globalAlpha = 1; const g = c.createRadialGradient(0, 0, 0, 0, 0, 330); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512);
}));
/** Baked bun with a pinched seam; `bite` 0 to 3 pieces are gone from its -x end. Inside: sour cherries. */
function bun(bite: number) {
  const cut = [-9, -2.5, -0.7, 0.9][bite], O = 2.3, whole: Sdf = (x, y, z) => { const e = el(x, y * (1 + 0.012 * x * x), z * (1 + 0.014 * x * x), 4.4, 2.0, 2.35); return e - (y > 0 ? 0.42 * Math.exp(-((z / 0.38) ** 2)) * (0.60 + 0.40 * Math.sin(x * 5.2)) * clamp01(1.6 - Math.abs(x) * 0.4) : 0); };
  const gone = (x: number, y: number, z: number) => Math.min(Math.hypot(x - cut + 1.4, y - 0.7, z - 1.05) - 1.75, Math.hypot(x - cut + 1.4, y - 0.4, z + 1.05) - 1.7, Math.hypot(x - cut + 1.5, y + 1.0, z) - 1.8, x - cut + 1.2);
  const g = soft((x, y, z) => { const d = whole(x + O, y, z); return bite ? smax(d, -gone(x + O, y, z), 0.12) : d; }, 13, 9).translate(O, 0, 0), b = new Bag();
  b.add(g, (c, p, n) => { const inside = bite && gone(p.x, p.y, p.z) < 0.10 && whole(p.x, p.y, p.z) < -0.12; if (inside) { const e = Math.hypot(p.y + 0.15, p.z * 0.85); c.set('#fbe7b8').lerp(C('#e2b66a'), clamp01(e - 1.1)); if (e < 1.0 + 0.18 * noise3(p.x * 3, p.y * 3, p.z * 3)) c.set('#7e0b22').lerp(C('#c8203c'), clamp01(noise3(p.x * 4, p.y * 4, p.z * 4) + 0.3)); } else { const t = clamp01(n.y * 0.55 + 0.5 + 0.25 * noise3(p.x * 0.8, p.y, p.z * 0.8)), seam = Math.exp(-((p.z / 0.30) ** 2)) * (p.y > 1 ? 1 : 0); c.set('#f3c878').lerp(C('#dd8d2e'), smooth01(t * 1.5)).lerp(C('#a24e14'), smooth01(t * 1.9 - 0.8)).lerp(C('#f7d28c'), seam * (0.45 + 0.4 * Math.sin(p.x * 5.2))); } }, 0, 0.36); return b.geometry();
}
/** Small enamel kettle. */
function kettle() {
  const rig = new Bones().add('pot', 0, 0, 0).add('lid', 0, 5.6, 0, 'pot'), b = new Bag(), id = rig.ids, turn = (pts: [number, number][], n = 22) => grid(n, pts.length * 3, (u, v, o) => { const k = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(k)), t = smooth01(k - i), r = lerp(pts[i][0], pts[i + 1][0], t), y = lerp(pts[i][1], pts[i + 1][1], t), a = u * TAU; o.set(Math.sin(a) * r, y, Math.cos(a) * r); }, true);
  const enamel: Ink = (c, p) => { c.set('#2f66b0'); if (p.y > 4.9 || p.y < 0.35) c.set('#fff6e2'); };
  b.add(turn([[0.05, 0], [3.3, 0.05], [4.2, 1.2], [4.1, 3.0], [3.1, 4.7], [2.3, 5.3]], 40), enamel, id.pot, 0.16); b.add(turn([[2.45, 5.25], [2.35, 5.6], [1.4, 6.25], [0.4, 6.45], [0.05, 6.45]]), (c, p) => { c.set(p.y < 5.65 ? '#fff6e2' : '#2f66b0'); }, id.lid, 0.16); b.add(egg(0.55, 0.5, 0.55, 10, 7).translate(0, 6.95, 0), '#1c1a22', id.lid, 0.3);
  for (let i = 0; i < 9; i++) for (const [dy, s] of [[0, 1], [0.95, 0.42]]) { const a = -1.5 + i * 0.40 + (dy ? 0.2 : 0), R = 4.18; for (let k = 0; k < (dy ? 1 : 4); k++) { const q = (k / 4) * TAU + 0.4, o = dy ? 0 : 0.36; b.add(egg(0.30 * s * (dy ? 1.2 : 1), 0.30 * s * (dy ? 1.2 : 1), 0.10, 7, 5).translate(Math.cos(q) * o, 2.0 + dy + Math.sin(q) * o, R).rotateY(a), dy ? '#ffd23a' : '#fff6e2', id.pot, 0.2); } }
  b.add(wire([V(3.6, 2.2, 0.4), V(4.9, 2.7, 0.5), V(5.7, 3.9, 0.6), V(6.3, 5.2, 0.6), V(6.8, 5.7, 0.6)], (k) => 0.95 - 0.5 * k, 10), '#2f66b0', id.pot, 0.16); b.add(wire(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI; return V(Math.cos(a) * 3.1, 4.9 + Math.sin(a) * 4.6, 0); }), () => 0.26, 7), '#1c1a22', id.pot, 0.3); b.add(wire([V(-1.3, 9.35, 0), V(0, 9.55, 0), V(1.3, 9.35, 0)], () => 0.5, 8), '#9a5a2c', id.pot, 0.5);
  return { rig, bits: b.geometry() };
}

// ---------------------------------------------------------------- what the hands do: way points for the hand on the picture's right, the other one mirrors it. Parts of the job's time, then x, y, z
type Job = 'shawl' | 'scarf' | 'hat' | 'muffs' | 'band' | 'pat' | 'tug';
const WAY: Record<Job, number[][]> = {
  shawl: [[0, 15, -8, 2], [0.30, 11.5, 17, 1], [0.54, 12.6, 3, 9], [0.72, 4.2, -12.5, 11.5], [0.84, 9.2, -13.5, 12], [1, 14, -11.5, 10]],
  scarf: [[0, 15, -9, 9], [0.28, 6, -13, 14], [0.52, 14.5, -14.5, 9], [0.76, 6.5, -15.5, 14.5], [1, 14, -11.5, 10]],
  hat: [[0, 17, 0, 9], [0.34, 12, 22, 8], [0.58, 13, 15, 8], [0.68, 13, 17.5, 8], [0.78, 13, 14, 8], [1, 15, -4, 10]],
  muffs: [[0, 24, 2, 4], [0.5, 19.5, 3, 4], [0.68, 17, 3, 4], [1, 16, -7, 8]],
  band: [[0, 14, -8, 3], [0.36, 13, 16, 0], [0.64, 5, 19.5, 11], [0.80, 11, 22, 11], [1, 16, -5, 10]],
  pat: [[0, 14, -9, 9], [0.18, 12.2, -4.5, 8], [0.28, 10.0, -4.2, 8], [0.42, 12.4, -4.5, 8], [0.54, 10.0, -4.2, 8], [0.70, 12.4, -4.5, 8], [0.80, 10.0, -4.2, 8], [1, 14, -10, 9]],
  tug: [[0, 14, -10, 10], [0.35, 4.6, -13.5, 13], [0.55, 4.6, -13.5, 13], [0.68, 10.5, -14.5, 13], [1, 14, -11.5, 10]],
};
const LAYERS: Job[] = ['shawl', 'scarf', 'shawl', 'hat', 'muffs', 'band'], PULL: Record<Job, number> = { shawl: 0.80, scarf: 0.72, hat: 0.76, muffs: 0.66, band: 0.78, pat: 2, tug: 0.64 }, TIME: Record<Job, number> = { shawl: 1.05, scarf: 1.0, hat: 0.9, muffs: 0.75, band: 1.0, pat: 1.5, tug: 1.0 };
const along = (w: number[][], q: number, o: THREE.Vector3) => { let i = 0; while (i < w.length - 2 && q > w[i + 1][0]) i++; const a = w[i], b = w[i + 1], t = smooth01((q - a[0]) / (b[0] - a[0])); return o.set(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)); };

const def: VibeDef = {
  id: 'babusia',
  colors: ['#c3203f', '#fbeed4'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), bundle = new THREE.Group(), shoulders = new THREE.Group(); head.add(bundle); torso.add(shoulders);
    const own = (r: Bones) => { const o = new Bones(); for (const k of Object.keys(r.ids)) { const par = Object.entries(r.j).find(([, x]) => x === r.j[k].parent)?.[0], a = r.at[k]; o.add(k, a.x, a.y, a.z, par); } return o; };
    const S = keep('babshapes', () => ({ hoodA: hood(1.5, 0, V(0, -12.6, 6.3), 0.92, 0).geometry(), hoodB: hood(2.75, 1.55, V(0, -14.4, 11.6), 1.12, 1).geometry(), capeA: cape(16.5, -11.0, 9.1, 5, 5.5, 0).geometry(), capeB: cape(19.8, -10.9, 10.8, 6.5, 6.5, 2).geometry(), band: band().geometry(), scarf: scarfWool(), hat: hatWool(), hands: handWool(), sleeve: sleeve(), buns: [0, 1, 2, 3].map(bun), kettle: kettle() }));
    const moves = { uSwing: { value: new THREE.Vector4() }, uChin: { value: 0 } }, bodySwing = { uSwing: { value: new THREE.Vector4() }, uChin: { value: 0 } }, long = { value: 0 };
    const RED: Look = { ground: '#a5122f', fringe: '#c81f3d', tint: '#fff4ec' }, GREEN: Look = { ground: '#0d4a3a', fringe: '#12664d', tint: '#ffffff' }, CREAM: Look = { ground: '#f4e3c0', fringe: '#f7e8c8', tint: '#ffe9e2' };
    const ties = [[-12.6, 6.3], [-14.4, 11.6], [16.4, 6.8]].map(([y, z]) => ({ value: new THREE.Vector4(0, y, z, 0) })), matA = shawlMaterial(RED, moves, ties[0]), matB = shawlMaterial(GREEN, moves, ties[1]), matC = shawlMaterial(CREAM, moves, ties[2]), hoodA = loose(again(S.hoodA), matA), hoodB = loose(again(S.hoodB), matB), wrapC = loose(again(S.band), matC), capeA = loose(again(S.capeA), shawlMaterial(RED, bodySwing)), capeB = loose(again(S.capeB), shawlMaterial(GREEN, bodySwing)); bundle.add(hoodA, hoodB, wrapC); shoulders.add(capeA, capeB);
    const sr = own(S.scarf.rig), sb = own(S.scarf.br), scarf = loose(again(S.scarf.wool), knitMaterial(sr, { uSwing: bodySwing.uSwing, uLong: long })), needles = loose(again(S.scarf.bits), bagMaterial(sb)); shoulders.add(scarf, needles);
    const swatch = keep('babfur', () => canvasTexture(48, 16, (c) => { ['#fff6e4', '#f58aa2', '#fff6e4'].forEach((k, i) => { c.fillStyle = k; c.fillRect(i * 16, 0, 16, 16); }); })), sway = { value: V() };
    const hr = own(S.hat.rig), hat = loose(again(S.hat.wool), knitMaterial(hr, { uSwing: moves.uSwing, uLong: { value: 0 } })), fluff = fur(S.hat.pelt, hr, detail > 0.75 ? 7 : 5, { map: swatch, sway, curl: true, root: 0.55, tip: 1.22 }), hoop = loose(again(S.hat.bits), bagMaterial(hr)); bundle.add(hat, fluff, hoop);
    const mr = own(S.hands.rig), mitts = loose(again(S.hands.wool), knitMaterial(mr, { uSwing: { value: new THREE.Vector4() }, uLong: { value: 0 } })), linenM = new THREE.MeshStandardMaterial({ map: linen(), roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.6 }); linen().wrapS = linen().wrapT = THREE.RepeatWrapping;
    const slG = again(S.sleeve); { const u = slG.attributes.uv as THREE.BufferAttribute, own1 = new Float32Array(u.count * 2); for (let i = 0; i < u.count; i++) { own1[i * 2] = u.getX(i); own1[i * 2 + 1] = 1 - u.getY(i) * 3.6; } slG.setAttribute('uv', new THREE.BufferAttribute(own1, 2)); } const sleeves = [0, 1].map(() => loose(slG, linenM)); air.add(mitts, ...sleeves);
    const bunRig = new Bones().add('bun', 0, 0, 0), bunG = S.buns.map(again), bread = loose(bunG[0], bagMaterial(bunRig, { envMapIntensity: 1.2 })), kr = own(S.kettle.rig), pot = loose(again(S.kettle.bits), bagMaterial(kr, { envMapIntensity: 1.3 })); air.add(bread, pot);
    // yarn from the needles to the ball
    const yarnN = 20, yarnG = grid(5, yarnN, (u, v, o) => o.set(Math.cos(u * TAU), v, Math.sin(u * TAU)), true), yarn = loose(yarnG, mat1('#e09a28')); shoulders.add(yarn);

    const sheet = keep('babbits', () => canvasTexture(192, 64, (c) => { const soft1 = (x: number, a: number) => { for (let i = 0; i < 7; i++) { const px = x + 32 + Math.sin(i * 2.1) * 9, py = 32 + Math.cos(i * 2.9) * 9, g = c.createRadialGradient(px, py, 0, px, py, 20); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x, 0, 64, 64); } }; soft1(0, 0.26); c.fillStyle = '#c47a2c'; c.beginPath(); c.moveTo(82, 26); c.lineTo(98, 14); c.lineTo(114, 28); c.lineTo(108, 46); c.lineTo(88, 48); c.fill(); c.fillStyle = '#f6cf86'; c.beginPath(); c.ellipse(97, 30, 9, 7, 0.4, 0, TAU); c.fill(); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.moveTo(138, 42); c.bezierCurveTo(146, 8, 164, 60, 182, 22); c.stroke(); }));
    const steam = new Particles({ max: 90, map: sheet, cols: 3, fadeIn: 0.2, fadeOut: 0.6 }), crumbs = new Particles({ max: 60, map: sheet, cols: 3, fadeIn: 0.02, fadeOut: 0.3 }); air.add(steam.mesh, crumbs.mesh);

    // --- skin: the shade of the cloth all round, cheeks that glow after every bite
    const glow = { value: 0 }, paint = new FacePaint(`uniform float uGlow; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=0.3+luma(skin), s=smoothstep(0.35,1.0,1.0-abs(n.z)); return col+(vec3(0.13,0.055,0.01)*(0.22+uGlow*0.7)+vec3(0.10,0.05,0.0)*s)*l*amount*0.8; }`, { uGlow: glow });
    paint.shadeTop(0.10, 0.62); { const f = paint.fx; f.save(); f.filter = 'blur(16px)'; f.strokeStyle = 'rgb(0,120,0)'; f.lineWidth = 92; f.stroke(paint.path(OVAL, { grow: 1.02 })); f.restore(); }
    const cheeks = (k: number) => { const m = paint.make; m.clearRect(0, 0, 1024, 1024); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 10, y - 26, 78, 60, 0, 0, TAU); paint.soft(m, p, `rgba(232,62,58,${(0.19 + 0.17 * k).toFixed(3)})`, 30); } const [x, y] = paint.at(4), p = new Path2D(); p.ellipse(x, y - 6, 34, 26, 0, 0, TAU); paint.soft(m, p, `rgba(232,62,58,${(0.12 + 0.09 * k).toFixed(3)})`, 16); paint.touch(); };
    cheeks(0);

    const frost = new Overlay(`vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float ha=0.5*uAspect, sd=q.x<0.0?0.0:1.0, up=step(0.5,uv.y); vec2 c=vec2(min(q.x+ha,ha-q.x),up>0.5?1.0-uv.y:uv.y)/(up>0.5?0.33:0.17); if(sd+up>0.5&&sd+up<1.5) c=c.yx; float grow=smoothstep(0.0,0.30,uAmount*1.75-(c.x+c.y)*0.95);
      float ic=(c.x<1.0&&c.y<1.0)?texture2D(uFrost,vec2(c.x,1.0-c.y)).a*grow:0.0; float e=min(min(q.x+ha,ha-q.x),min(1.0-uv.y,uv.y)); float n=fbm(q*11.0), haze=smoothstep(0.050,-0.01,e-0.045*n)*uAmount*(0.30+0.70*smoothstep(0.45,0.85,uv.y)); float sp=step(0.985,hash21(floor(q*170.0)))*smoothstep(0.22,0.05,length(fract(q*170.0)-0.5))*(0.5+0.5*sin(uTime*2.0+q.x*70.0+q.y*50.0))*ic;
      col=mix(vec3(0.74,0.87,1.0),vec3(1.0),clamp(ic*0.9+sp,0.0,1.0)); a=clamp(ic*0.66+haze*0.50+sp*0.5,0.0,0.95);
      float warm=0.10*uAmount*exp(-pow(length((uv-vec2(0.5,0.42))*vec2(uAspect*1.2,0.9))/0.55,2.0)); vec3 wc=vec3(1.0,0.72,0.36); float na=a+warm*(1.0-a); col=(col*a+wc*warm*(1.0-a))/max(na,0.001); a=na;`, { uniforms: { uFrost: { value: ferns() } }, head: 'uniform sampler2D uFrost;' });

    // --- care
    const wob = new Wobble(1.7, 0.3, 0.7), bodyWob = new Wobble(1.4, 0.3, 0.55), hopS = new Spring(0, 3.6, 0.28), puffS = LAYERS.map(() => new Spring(0, 3.4, 0.34)), on = LAYERS.map(() => 0), P = V(), Q = V(), D = V(), X = V(), Z = V(), M = new THREE.Matrix4(), qi = new THREE.Quaternion(), E = new THREE.Euler();
    const hand = [1, -1].map((s) => ({ s, p: V(s * 26, -22, 6), v: V(), bend: 0 })); let short = 0, count = 0, job: Job | null = null, jq = 0, wait = 0, cool = 0, idle = 0, turnIdle = 0, full = 0, feed = -1, bites = 0, warmth = 0, shown = -1, was = 0, chin = 0, chin0 = NaN, rowT = 0, toot = 0, munch = 0, offer = 0, pulled = false, owed = 0, off = 0;
    const reset = () => { count = 0; job = null; jq = 0; wait = 0.05; cool = idle = full = bites = warmth = rowT = toot = munch = offer = owed = off = 0; feed = -1; pulled = false; on.fill(0); for (const s of [hopS, ...puffS]) s.x = s.v = 0; for (const h of hand) h.p.set(h.s * 26, -22, 6); long.value = 0; };
    const puff = (x: number, y: number, z: number, n: number, pow: number, size: number) => { for (let i = 0; i < n * (0.5 + 0.5 * detail); i++) { const a = Math.random() * TAU; steam.emit({ x: x + Math.cos(a) * pow, y: y + Math.random() * 2, z: z + Math.sin(a) * pow * 0.5 - 1, vx: Math.cos(a) * 5 * pow, vy: 5 + Math.random() * 9, vz: -2, life: 1.1 + Math.random() * 0.9, s0: size, s1: size * 2.6, rot: Math.random() * 6, vr: Math.random() - 0.5, drag: 1.2, a: 0.75 }); } };
    const start = (j: Job) => { job = j; jq = 0; pulled = false; };

    return {
      head, torso, air, paint, overlays: [frost],
      grade: { exposure: 0.98, contrast: 1.07, saturation: 1.04, shadows: '#3a1d2c', highlights: '#fff0d2', toning: 0.22, vignette: 0.34, vignetteColor: '#5a3340', bloom: 0.2 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 || reveal <= 0.001) reset(); const leaving = reveal < was - 1e-4; was = reveal; wob.step(f, dt); bodyWob.step(f, dt);
        const out = leaving ? reveal : 1, vis = reveal > 0.004;
        // --- the next layer: by itself every few seconds, at once for a frown or raised brows
        if (reveal > 0.02) { wait -= dt; cool -= dt; idle += dt; }
        const cross = x.browDown > 0.5 || x.frown > 0.55; if (off > 0) { off -= dt; } else if (count < 6 && !leaving) { if (!(job && LAYERS.includes(job)) && cool < 0 && (wait < 0 || ((f.on.browUp || cross) && t > 1.2))) { start(LAYERS[count]); count++; cool = 1.15; wait = 2.5; idle = 0; } }
        if (count === 6 && on[5] > 0.95) { full += dt; if (full > 0.6 && (f.on.wink || f.on.smile || full > 9)) { full = 0; count = 2; off = 1.1; wait = 2.4; job = 'pat'; jq = 0; toot = 1; puff(0, 12, 4, 26, 2.4, 5); puff(9, -2, 5, 8, 1.6, 4); puff(-9, -2, 5, 8, 1.6, 4); hopS.kick(-9); } }
        if (!job && idle > 1.0 && t > 1.6) { start((turnIdle++ & 1) ? 'tug' : 'pat'); idle = 0; } if (!job && f.on.smile) start('pat');
        if (job) { jq += dt / TIME[job]; if (!pulled && jq > PULL[job]) { pulled = true; hopS.kick(job === 'hat' ? -9 : job === 'muffs' ? 5 : 8); } if (jq >= 1) { if (job === 'pat') warmth = Math.max(warmth, 0.35); job = null; idle = 0; } }
        LAYERS.forEach((j, i) => { const live = i < count, busy = live && i === count - 1 && job === j ? clamp01(jq / 0.86) : live ? 1 : 0; on[i] = live ? Math.max(on[i] > busy ? Math.min(on[i], 1) : 0, busy) : Math.max(0, on[i] - dt * (3.2 - 0.25 * i)); });
        const hop = hopS.step(0, dt), breath = 0.012 * Math.sin(t * 1.8), beatHop = 0.010 * beat.pulse;
        bundle.scale.set(1 - hop * 0.012 - breath * 0.4, 1 + hop * 0.022 + beatHop, 1 - hop * 0.012); bundle.position.set(0, 0.18 * hop, 0); shoulders.position.set(0, 0.42 * hop, 0); shoulders.scale.set(1 - 0.010 * hop + breath, 1, 1 - 0.010 * hop + breath);

        // --- cloth follows chin, head and beat
        mark(f, P, 152); if (Number.isNaN(chin0)) chin0 = P.y; chin0 = damp(chin0, Math.max(chin0 - 0.02, P.y), 0.5, dt); chin = damp(chin, clamp01(x.mouthOpen) * Math.max(0, Math.min(3.4, chin0 - P.y)), 22, dt); if (!Number.isFinite(chin)) chin = 0; if (!Number.isFinite(chin0)) chin0 = NaN; moves.uChin.value = chin * 0.85; moves.uSwing.value.set(wob.rz * 0.8, -wob.rx * 0.7, beat.pulse + Math.max(0, hop) * 0.4, t); bodySwing.uSwing.value.set(bodyWob.rz * 0.8, -bodyWob.rx * 0.6, beat.pulse + Math.max(0, hop) * 0.5, t); sway.value.set(wob.rz * 0.7, 0, 0);
        // a shawl comes over the head from behind; the knot is tied last
        const lay = (m: THREE.Object3D, q: number, tie: { value: THREE.Vector4 }, py: number, from: number) => { const e = smooth01(q / 0.58), a = -(1 - e) * from, s = smooth01(q / 0.22), sy = 1 - 0.22 * Math.sin(e * Math.PI) * (1 - e); m.visible = vis && q > 0.02; m.rotation.set(a, 0, 0); m.scale.set(s, s * sy, s); m.position.set(0, py - py * Math.cos(a) * m.scale.y, -3 - py * Math.sin(a) * m.scale.y); m.position.z += 3 * Math.cos(a) * 1; tie.value.w = pop(clamp01((q - 0.62) / 0.3), 0, 1, 1.6); }, drape = (m: THREE.Object3D, q: number, here: boolean) => { const k = here ? pop(clamp01((q - 0.34) / 0.6), 0, 1, 1.0) : clamp01(q); m.visible = vis && (here ? q > 0.36 : q > 0.03); m.scale.set(here ? lerp(0.5, 1, clamp01(k)) : k, Math.max(0.02, k), here ? lerp(0.5, 1, clamp01(k)) : k); m.position.y = -12.6 * (1 - m.scale.y) + (here ? (1 - clamp01(k)) * 3 : 0); };
        const L = on.map((q) => q * out); lay(hoodA, L[0], ties[0], -10, 1.5); drape(capeA, L[0], !leaving); lay(hoodB, L[2], ties[1], -10, 1.5); drape(capeB, L[2], count > 2); capeA.visible &&= !(L[2] > 0.93);
        { const e = smooth01(L[1] / 0.9), k = pop(clamp01(L[1] / 0.95), 0, 1, 1.2); scarf.visible = needles.visible = yarn.visible = vis && L[1] > 0.02; sr.j.scarf.rotation.set(0, (1 - e) * 5.2, 0); sr.j.scarf.scale.set(lerp(1.5, 1, e), lerp(0.4, 1, clamp01(k)), lerp(1.5, 1, e)); sr.j.scarf.position.y = -13 * (1 - sr.j.scarf.scale.y); }
        { const q = L[3], e = q < 0.58 ? smooth01(q / 0.58) : 1, k = clamp01((q - 0.40) / 0.45); hat.visible = vis && q > 0.02; const sq = q > 0.4 && q < 1 ? Math.sin(k * TAU * 1.5) * (1 - k) : 0; hr.j.hat.position.set(0, 8 + (1 - e) * 17, -2.6); hr.j.hat.scale.set(1 + 0.09 * sq - 0.010 * hop, 1 - 0.16 * sq + 0.03 * hop + 0.02 * beat.pulse, 1 + 0.09 * sq); hr.j.hat.rotation.set(wob.rx * 0.10, (1 - e) * 1.2, wob.rz * 0.14 + 0.03 * Math.sin(beat.pos * Math.PI)); }
        { const q = L[4], e = pop(clamp01(q / 0.8), 0, 1, 1.8), a = clamp01(e); fluff.visible = vis && (q > 0.02 || L[3] > 0.02); hoop.visible = vis && q > 0.02; for (const [n, s] of [['mL', 1], ['mR', -1]] as const) { const o = hr.j[n], w = 1 + 0.07 * beat.pulse; o.position.set(s * 12.6 * lerp(1.5, 1, e), 2.8 + (1 - a) * 9, -1.8); o.scale.setScalar(q > 0.02 ? Math.max(0.0001, smooth01(q * 5) * w) : 0.0001); } if (L[3] < 0.02) hr.j.hat.scale.setScalar(0.0001); hr.j.hoop.position.set(0, 3 + (1 - a) * 9, -1); hr.j.hoop.scale.set(lerp(1.5, 1, a), lerp(0.7, 1, a), 1); }
        lay(wrapC, L[5], ties[2], -13, 1.35);
        hr.step();

        // --- the scarf grows a row with every beat; the needles click
        const working = L[1] > 0.95; if (working) { rowT += dt; long.value = damp(long.value, Math.min(15, Math.floor(rowT * beat.bpm / 60) * 0.42), 14, dt); } else { long.value = damp(long.value, 0, 6, dt); if (L[1] < 0.02) rowT = 0; }
        const len = 8 + long.value, click = Math.floor(beat.pos * 2) % 2 ? 1 : -1, cl = beat.phase * 2 % 1, tick = click * (1 - smooth01(cl * 1.6)); sr.j.end.rotation.set(-bodyWob.rx * 0.5, -0.45, -0.30 + bodyWob.rz * 0.7 + 0.03 * Math.sin(beat.pos * Math.PI)); sr.j.end.position.set(-8.6, -15.2, 6.2); sr.j.work.rotation.set(0, 0, 0.02 * Math.sin(beat.pos * Math.PI));
        P.set(6.6 + bodySwing.uSwing.value.x * 8, -15.8 - len + 0.2, 9.5 + 6.4 * Math.sin(1.4) + 0.6 + bodySwing.uSwing.value.y * 8); const nk = Math.max(0.0001, pop(clamp01((L[1] - 0.6) / 0.4), 0, 1, 1.5)); for (const [n, s] of [['n1', 1], ['n2', -1]] as const) { const o = sb.j[n]; o.position.set(P.x + s * 0.4 + tick * 0.3, P.y + 0.2 + 0.25 * Math.abs(tick), P.z + 0.5 + s * 0.2); o.rotation.set(0.15, 0, s * (-1.02 + 0.20 * tick * s)); o.scale.setScalar(nk); }
        sb.j.end.rotation.copy(sr.j.end.rotation); sb.j.end.position.copy(sr.j.end.position).applyEuler(sr.j.scarf.rotation).multiply(sr.j.scarf.scale).add(sr.j.scarf.position); sb.j.end.scale.copy(sr.j.scarf.scale); sb.step();
        const jump = Math.abs(Math.sin(beat.pos * Math.PI)) * 0.9, bx = 13.2 - bodyWob.rz * 3 + 0.5 * Math.sin(beat.pos * Math.PI * 0.5), by = -30.5 + jump; sr.j.ball.position.set(bx, by, 9); sr.j.ball.rotation.set(0.3, 0, -rowT * 1.3 + 0.3 * Math.sin(beat.pos * Math.PI)); sr.j.ball.scale.setScalar(nk * lerp(1, 0.86, long.value / 15)); sr.step();
        { const a = yarnG.attributes.position as THREE.BufferAttribute, A = Q.set(P.x + 1.5, P.y, P.z + 0.8); for (let i = 0; i <= yarnN; i++) { const k = i / yarnN, sag = Math.sin(k * Math.PI) * (3.2 + jump), cx = lerp(A.x, bx - 0.5, k) + 0.5 * Math.sin(k * 9 + t), cy = lerp(A.y, by + 2.6, k) - sag, cz = lerp(A.z, 10.5, k); for (let j = 0; j <= 5; j++) { const w = (j / 5) * TAU; a.setXYZ(i * 6 + j, cx + Math.cos(w) * 0.17 * nk, cy + Math.sin(w) * 0.17 * nk, cz + Math.sin(w) * 0.10); } } a.needsUpdate = true; }

        // --- pyrizhok: comes when the mouth opens, a bite is gone each time
        munch = Math.max(0, munch - dt * 1.4); if (feed < 0) { if (x.mouthOpen > 0.45 && reveal > 0.8 && bites < 3) feed = 0; } else { feed += dt; const shut = x.mouthOpen < 0.35; if (feed > 0.30 && (shut || feed > 0.75)) { bites++; feed = -1; munch = 1; warmth = 1; offer = 2.2; mark(f, P, 13, 14).applyQuaternion(f.quat); for (let i = 0; i < 16; i++) { const a = Math.random() * TAU; crumbs.emit({ x: P.x + 1 + Math.cos(a), y: P.y - 0.5, z: P.z + 1.2, vx: Math.cos(a) * 9 + 3, vy: 5 + Math.random() * 9, vz: 3 + Math.random() * 7, life: 0.8 + Math.random() * 0.5, s0: 0.35 + Math.random() * 0.5, frame: 1, gravity: 60, rot: Math.random() * 6, vr: 9 * Math.random() - 4, tumble: 0.3 }); } } }
        offer = Math.max(0, offer - dt); if (bites >= 3 && feed < 0 && munch < 0.05 && offer < 0.4) { bites = 0; offer = 0; } const holding = feed >= 0 || offer > 0 || (count === 6 && !job); warmth = damp(warmth, 0, 0.12, dt); glow.value = damp(glow.value, warmth, 5, dt); const level = Math.round(warmth * 5); if (level !== shown) { shown = level; cheeks(level / 5); }

        // --- the hands
        { const h = 0.6128 * Math.max(20, -f.pos.z), asp = (frost.material.uniforms.uAspect as THREE.IUniform<number>).value; short = damp(short, smooth01((h * Math.min(asp, 1.78) / Math.max(1, asp / 1.78) - 28) / 10), 5, dt); }
        const rise = pop(reveal, 0, 0.5, 0.6); let bunAt = false;
        for (const h of hand) {
          const s = h.s, w = job ? along(WAY[job], clamp01(jq), P) : P.set(14, -11.5 + 0.5 * Math.sin(beat.pos * Math.PI + s), 10); w.x *= s; let quick = 15;
          if (job === 'scarf') { w.x += Math.sin(jq * 9) * 2; w.y += s * Math.sin(jq * 9) * 1.4; } const onHead = w.y > -9 || job === 'pat' || job === 'band' || job === 'shawl'; if (onHead) { Q.copy(w).applyQuaternion(f.quat); w.lerp(Q, 0.85); } else w.applyAxisAngle(Z.set(0, 1, 0), f.yaw * 0.35);
          if (s > 0 && holding) { mark(f, Q, 13, 14); const open = feed >= 0 ? smooth01(feed / 0.24) : 0, nib = 0.35 * Math.sin(beat.pos * TAU) * (1 - open); D.copy(Q).add(X.set(4.6 + bites * 1.7 * open * 0.55, -0.7, 2.4)).applyQuaternion(f.quat); w.set(13.2, -9.5 + nib, 11).lerp(D.add(X.set(4.6, -0.8, 0.4)), open); quick = 22; bunAt = true; }
          h.p.lerp(w, 1 - Math.exp(-quick * dt)); const k = s > 0 ? 'R' : 'L', lift = clamp01((h.p.y + 10) / 28); X.set(s * lerp(27, 40, lift), lerp(-28, -6, lift), lerp(4, 6, lift)); D.copy(h.p); { const gone = 1 - clamp01(rise) * out; D.x += s * 30 * gone; X.x += s * 30 * gone; D.y -= 8 * gone; X.y -= 8 * gone; } Q.copy(D).sub(X).normalize(); if (s > 0 && bunAt) Q.lerp(P.set(-0.80, 0.55, 0.1), 0.75).normalize(); else if (job === 'pat' || job === 'muffs') Q.lerp(P.set(-s * 0.25, 1, 0), 0.6).normalize();
          // fingers along Q, back of the hand to the camera, thumb to the inside
          Z.set(0, 0.1, 1).addScaledVector(Q, -Q.z - 0.1 * Q.y).normalize(); P.crossVectors(Q, Z).normalize(); M.makeBasis(P, Q, Z); const o = mr.j[k]; o.quaternion.setFromRotationMatrix(M); o.position.copy(D).addScaledVector(Q, -5.0); const grip = 1 + 0.05 * hop * (job ? 1 : 0); o.scale.set(grip, 1, grip).multiplyScalar(vis ? 1 : 0.0001);
          const sl = sleeves[s > 0 ? 0 : 1]; sl.visible = vis; P.copy(D).addScaledVector(Q, -7.4); sl.position.copy(P); Q.copy(P).sub(X).normalize(); Z.set(0, 0.1, 1).addScaledVector(Q, -Q.z - 0.1 * Q.y).normalize(); P.crossVectors(Q, Z).normalize(); M.makeBasis(P, Q, Z); sl.quaternion.setFromRotationMatrix(M); sl.scale.set(1, lerp(1, 0.17, short), 1);
        }
        mitts.visible = vis; mr.step();
        { const o = bunRig.j.bun, h = mr.j.R; bread.visible = vis && bunAt; if (bunAt) { const eaten = feed >= 0 ? bites : bites; if (bread.geometry !== bunG[eaten]) bread.geometry = bunG[eaten]; P.set(-0.4, 5.6, 2.3).applyQuaternion(h.quaternion).add(h.position); o.position.copy(P); o.position.x -= 2.2; o.position.y += 0.9; o.rotation.set(0.98, 0.22, -0.10 + 0.05 * Math.sin(beat.pos * Math.PI)); bunRig.step(); } }

        // --- kettle: rattles on the beat, toots when you open your mouth
        if (f.on.mouthOpen) toot = 1; toot = Math.max(0, toot - dt * 0.8); const kp = pop(reveal, 0.45, 0.5, 1.4), rat = beat.pulse * 0.6 + toot; pot.visible = reveal > 0.45 && short < 0.6; kr.j.pot.position.set(-16.0, -32.5 - (1 - clamp01(kp)) * 14, 11); kr.j.pot.scale.setScalar(Math.max(0.0001, kp) * 0.92 * (1 - short)); kr.j.pot.rotation.set(0.12, 0.35, 0.03 * Math.sin(t * 40) * toot); kr.j.lid.position.y = 5.6 + 0.35 * rat * Math.abs(Math.sin(t * 23)); kr.j.lid.rotation.z = 0.10 * rat * Math.sin(t * 31); kr.step();
        steam.stream((4 + 22 * toot) * detail * reveal * (1 - short), dt, () => ({ x: -9.8 + Math.random(), y: -27, z: 12, vx: 0.5 + 3 * toot, vy: 7 + 11 * toot + Math.random() * 3, life: 1.1 + Math.random() * 0.6, s0: 1.1, s1: 4.2 + 1.5 * toot, rot: Math.random() * 6, vr: Math.random() - 0.5, drag: 0.7, sway: 3, a: 0.4 }));
        if (count === 6 || off > 0) { owed += dt * 7 * detail; while (owed > 1) { owed--; const s = Math.random() < 0.5 ? -1 : 1; steam.emit({ x: s * (9 + Math.random() * 4), y: 10 + Math.random() * 8, z: 2, vx: s * 3, vy: 6 + Math.random() * 5, life: 1.3, s0: 2, s1: 6, rot: Math.random() * 6, sway: 3, a: 0.55 }); } }
        paint.amount = smooth01((L[0] - 0.40) / 0.25); steam.opacity = reveal; crumbs.opacity = reveal; steam.update(dt); crumbs.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); bunG.forEach((g) => g.dispose()); steam.dispose(); crumbs.dispose(); paint.dispose(); frost.dispose(); },
    };
  },
};
const mat1 = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
export default def;
