import { THREE, V, mat, taperTube, canvasTexture, patch, fuzz, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Hen Party: a very serious speckled hen in a straw nest. Her body dances, her head stays exactly where it is. Open your mouth and she lays an egg. */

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

// ---------------------------------------------------------------- feathers
/** A feather lying along +y, face to +z: `hook` bends the tip back, `keel` folds it along the middle. */
const leaf = (len: number, wid: number, hook = 0.2, keel = 0.2, nv = 3) => grid(2, nv, (u, v, o) => { const x = u * 2 - 1, w = wid * 0.5; o.set(x * w, len * v, -hook * len * v * v - Math.abs(x) * keel * w); });
/** Places on the sheet of painted feathers: speckled, hackle, wing, tail. */
const SHEET = [0, 1, 2, 3].map((i) => [i * 0.245 + 0.004, 0.01, 0.237, 0.98] as const);
const basis = (g: THREE.BufferGeometry, at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) => { const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(), x = y.clone().cross(z); return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(at)); };
const RUST = C('#a2451b'), DARK = C('#5c1f0d'), GOLD = C('#e08a2e'), WHITE = C('#fff8ec'), RED = C('#e0202c'), STRAW = C('#e9b955');
/** The colour is on the sheet; the vertices only make some feathers lighter and all of them darker at the root. */
const tone = (t: number, tint = WHITE): Ink => (c, _p, _n, _u, v) => { c.copy(tint).multiplyScalar(t * lerp(0.5, 1.08, smooth01(v * 1.6))); };
const sheet = () => keep('feathers', () => canvasTexture(1024, 512, (c) => {
  const r = (i: number) => { const q = Math.sin(i * 91.7) * 43758.5; return q - Math.floor(q); };
  const draw = (k: number, wide: number, paint: (g: CanvasRenderingContext2D) => void, split: number) => {
    c.save(); c.translate(k * 251 + 125, 0); c.beginPath(); c.moveTo(0, 508); c.bezierCurveTo(-wide * 1.15, 400, -wide * 1.1, 60, 0, 6); c.bezierCurveTo(wide * 1.1, 60, wide * 1.15, 400, 0, 508); c.save(); c.clip(); paint(c);
    for (let i = 0; i < 230; i++) { const y = 500 - i * 2.2, s = i % 2 ? 1 : -1; c.strokeStyle = r(i + k) < 0.5 ? 'rgba(255,240,220,0.16)' : 'rgba(20,4,0,0.20)'; c.lineWidth = 1 + 2 * r(i * 3 + k); c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(s * wide * 0.5, y - 34, s * wide, y - 84); c.stroke(); }
    c.restore(); c.strokeStyle = 'rgba(255,226,190,0.75)'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 508); c.lineTo(0, 60); c.stroke();
    c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < split; i++) { const s = r(i * 7 + k) < 0.5 ? -1 : 1, y = 90 + 330 * r(i * 5 + k), L = 0.45 + 0.35 * r(i + 9); c.beginPath(); c.moveTo(s * wide * (1 - L), y + 40); c.lineTo(s * wide * 1.2, y - 56); c.lineTo(s * wide * 1.2, y - 40 + 14 * r(i)); c.fill(); } c.restore();
  };
  const grad = (stops: [number, string][]) => { const g = c.createLinearGradient(0, 508, 0, 6); for (const [p, s] of stops) g.addColorStop(p, s); return g; }, blob = (y: number, rx: number, ry: number, col: string, blur = 5) => { c.filter = `blur(${blur}px)`; c.fillStyle = col; c.beginPath(); c.ellipse(0, y, rx, ry, 0, 0, TAU); c.fill(); c.filter = 'none'; };
  c.fillStyle = 'rgba(162,69,27,0.004)'; c.fillRect(0, 0, 1024, 512);
  draw(0, 104, () => { c.fillStyle = grad([[0, '#5a2210'], [0.35, '#b04e1e'], [0.62, '#c46226'], [1, '#c46226']]); c.fillRect(-125, 0, 250, 512); blob(80, 118, 96, '#17100f', 7); blob(48, 62, 52, '#fffaf0', 3); }, 7);
  draw(1, 98, () => { c.fillStyle = grad([[0, '#8a3a14'], [0.4, '#c9701f'], [0.8, '#efa23a'], [1, '#ffcf6e']]); c.fillRect(-125, 0, 250, 512); blob(230, 30, 170, 'rgba(38,14,10,0.85)', 8); }, 9);
  draw(2, 96, () => { c.fillStyle = grad([[0, '#4a1c10'], [0.5, '#8f3a18'], [0.72, '#2a1512'], [0.86, '#17100f'], [1, '#17100f']]); c.fillRect(-125, 0, 250, 512); blob(34, 58, 40, '#fff6e8', 3); c.fillStyle = 'rgba(214,120,50,0.55)'; c.fillRect(56, 60, 60, 400); }, 5);
  draw(3, 90, () => { c.fillStyle = grad([[0, '#3a1a12'], [0.3, '#1b2020'], [0.7, '#1d4038'], [0.9, '#14282a'], [1, '#fff4e4']]); c.fillRect(-125, 0, 250, 512); blob(26, 60, 30, '#fff6e8', 4); }, 6);
  c.fillStyle = '#fff'; c.fillRect(1006, 0, 18, 512);
}));
interface CoatO { c: THREE.Vector3; r: THREE.Vector3; q: THREE.Quaternion; rows: number; e0: number; e1: number; len: number; wid: number; lift: number; ink: (t: number, k: number) => Ink; cell: number; keep?: (p: THREE.Vector3, k: number) => boolean; bind: Bind; nv?: number }
/** Feathers in rows on a ball, from the pole at +y (turned by q) down. */
function coat(b: Bag, r: () => number, o: CoatO) {
  const n = V(), p = V(), d = V();
  for (let i = 0; i < o.rows; i++) { const k = i / (o.rows - 1), e = lerp(o.e0, o.e1, k), m = Math.max(5, Math.round((Math.cos(e) * TAU * (o.r.x + o.r.z) * 0.5) / (o.wid * 0.66)));
    for (let j = 0; j < m; j++) { const a = ((j + (i % 2) * 0.5 + (r() - 0.5) * 0.25) / m) * TAU; n.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); p.copy(n).multiply(o.r).applyQuaternion(o.q).add(o.c); if (o.keep && !o.keep(p, k)) continue;
      d.set(Math.sin(e) * Math.sin(a) * o.r.x, -Math.cos(e) * o.r.y, Math.sin(e) * Math.cos(a) * o.r.z).normalize(); n.divide(o.r).normalize(); d.addScaledVector(n, o.lift).applyQuaternion(o.q); n.applyQuaternion(o.q); const at = p.clone(), one = typeof o.bind === 'function' ? o.bind(at, 0, 0) : null, fix: Bind = one ? () => one : o.bind; b.add(basis(leaf(o.len * (0.88 + r() * 0.26), o.wid * (0.9 + r() * 0.2), 0.16, 0.22, o.nv ?? 3), at, d, n), o.ink(0.84 + r() * 0.32, k), fix, 0.62, 0, SHEET[o.cell]); } }
}

// ---------------------------------------------------------------- the hen, modelled in head space
const B = V(-0.6, 14.7, -2.2), YAW = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.5), NB = V(1.3, 16.6, 1.9), NM = V(2.0, 18.9, 3.4), HB = V(1.3, 20.7, 4.4), EYE = V(1.55, 0.5, 1.12), EYE_SIZE = 0.98, SIDES = [['L', 1], ['R', -1]] as const;
/** Where the eggs come to rest on the rim of the nest. */
const SLOTS = [V(-6.6, 11.0, 6.9), V(6.9, 10.8, 6.4), V(-0.4, 9.9, 9.4)], EGG = 1.18;
function skeleton() {
  const r = new Rig().add('body', B.x, B.y - 3.5, B.z).add('neck', NM.x, NM.y, NM.z).add('head', HB.x, HB.y, HB.z).add('jaw', HB.x, HB.y - 0.55, HB.z + 1.7, 'head').add('comb', HB.x, HB.y + 1.7, HB.z - 0.2, 'head').add('wattle', HB.x, HB.y - 1.0, HB.z + 1.9, 'jaw');
  for (const [n, s] of SIDES) { r.add('lid' + n, HB.x + s * EYE.x, HB.y + EYE.y, HB.z + EYE.z, 'head'); const w = V(s * 5.5, 1.9, 2.0).applyQuaternion(YAW).add(B); r.add('wing' + n, w.x, w.y, w.z, 'body'); }
  const t = V(0, 2.2, -5.6).applyQuaternion(YAW).add(B); r.add('tail', t.x, t.y, t.z, 'body');
  for (let i = 0; i < 3; i++) r.add('egg' + i, 0, 0, 0).add('cap' + i, 0, 0, 0).add('chick' + i, 0, 0, 0).add('bill' + i, 0, 2.35, 1.1, 'chick' + i); return r;
}
function flock(rig: Rig) {
  const id = rig.ids, b = new Bag(), r = (() => { let s = 91; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(), Q0 = new THREE.Quaternion();
  // body: the pole of the feathers is the breast, they run back to the tail
  const lie = YAW.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.95));
  b.add(soft((x, y, z) => smin(el(x, y, z, 6.1, 4.5, 6.6), el(x, y - 1.0, z - 3.2, 4.1, 3.6, 3.4), 2), 8).applyQuaternion(YAW).translate(B.x, B.y, B.z), (c, _p, n) => { c.copy(DARK).lerp(RUST, clamp01(0.4 + n.y * 0.4)); }, id.body, 0.9);
  const neckish: Bind = (p) => { const k = smooth01((p.y - 17.1) / 2.0) * smooth01((p.z + 1.5) / 3); return [id.body, id.neck, k * 0.7]; };
  coat(b, r, { c: B, r: V(6.6, 7.3, 5.25), q: lie, rows: 12, e0: 1.5, e1: -1.0, len: 3.1, wid: 2.3, lift: 0.27, cell: 0, ink: (t) => tone(t), keep: (p) => p.y > 10.3, bind: neckish });
  // neck: a bent column of long golden hackles
  const curve = new THREE.QuadraticBezierCurve3(NB, NM, HB), bend: Bind = (p) => { const s = clamp01((p.y - NB.y) / (HB.y - NB.y)); return s < 0.5 ? [id.body, id.neck, smooth01(s * 2)] : [id.neck, id.head, smooth01(s * 2 - 1)]; };
  b.add(taperTube([V(0.5, 15.5, 0.5), NB, NM, HB.clone().add(V(0, 0.4, 0))], (k) => lerp(3.9, 1.85, smooth01(k * 1.15)), 12, 12), (c) => { c.copy(RUST).lerp(DARK, 0.3); }, bend, 0.9);
  for (let i = 0; i < 12; i++) { const s = 0.99 - i * 0.108, R = lerp(4.7, 1.95, smooth01((s * 0.85 + 0.2) * 1.05)), at = curve.getPoint(Math.max(0, s)), t = curve.getTangent(Math.max(0, s)); if (s < 0) at.addScaledVector(t, s * 4); const e1 = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), e2 = t.clone().cross(e1), m = Math.round((TAU * R) / 0.86);
    for (let j = 0; j < m; j++) { const a = ((j + (i % 2) * 0.5) / m) * TAU + r() * 0.12, n = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)), p = at.clone().addScaledVector(n, R * 0.97), g = basis(leaf(2.6 + r() * 0.5, 1.55, 0.10, 0.25), p, t.clone().negate().addScaledVector(n, 0.22), n), light = 0.86 + r() * 0.3; b.add(g, tone(light, C(i < 4 ? '#ffd9c0' : '#ffffff')), bend, 0.55, 0, SHEET[1]); } }
  // wings, folded
  for (const [n, s] of SIDES) { const c0 = V(s * 5.9, 0.7, -0.6).applyQuaternion(YAW).add(B), wing = id['wing' + n], out = V(s, 0.25, 0.15).applyQuaternion(YAW), back = V(s * 0.12, -0.10, -1).applyQuaternion(YAW), up = V(0, 1, 0);
    for (let row = 0; row < 4; row++) { const m = [6, 7, 6, 5][row], L = [5.6, 4.0, 3.2, 2.5][row]; for (let i = 0; i < m; i++) { const k = i / (m - 1), p = c0.clone().addScaledVector(up, lerp(-2.2, 2.0, k) + row * 0.12).addScaledVector(back, -1.0 - row * 1.35 + 1.1 * Math.abs(k - 0.6)).addScaledVector(out, 0.35 + row * 0.28 - 1.2 * (k - 0.45) ** 2); b.add(basis(leaf(L * (0.92 + r() * 0.15), row ? 2.1 : 1.9, 0.05, 0.18), p, back.clone().addScaledVector(up, (k - 0.55) * 0.35 - 0.12).addScaledVector(out, 0.03), out), tone(0.85 + r() * 0.3), wing, 0.5, 0, SHEET[row > 1 ? 0 : 2]); } } }
  // tail: a dark fan
  for (let i = 0; i < 13; i++) { const k = (i - 6) / 6, side = V(1, 0, 0).applyQuaternion(YAW), back = V(0, 0.72, -0.7).applyQuaternion(YAW), p = rig.at.tail.clone().addScaledVector(side, k * 1.5).add(V(0, -Math.abs(k) * 0.8 - 1, 0)); b.add(basis(leaf(8.0 - Math.abs(k) * 2.4, 2.4, 0.16, 0.2, 4), p, back.clone().addScaledVector(side, k * 0.55), V(0, 0.6, 1).applyQuaternion(YAW).addScaledVector(side, k * 0.4)), tone(1.1), id.tail, 0.35, 0, SHEET[3]); }
  // head: bare red face, short beak, a comb that has flopped over
  const H = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => g.translate(HB.x + x, HB.y + y, HB.z + z);
  b.add(H(soft((x, y, z) => { let d = el(x, y - 0.2, z + 0.1, 1.95, 2.05, 2.15); d = smin(d, el(x, y + 0.1, z - 1.5, 1.05, 0.95, 1.0), 0.8); return smax(d, -el(Math.abs(x) - EYE.x * 1.25, y - EYE.y, z - EYE.z * 1.35, 0.75, 0.8, 0.8), 0.4); }, 9)), (c, p) => { const x = Math.abs(p.x - HB.x), y = p.y - HB.y, z = p.z - HB.z, bare = smooth01((z + 0.1) / 0.5) * smooth01((1.75 - y) / 0.4) * smooth01((y + 1.55) / 0.4); c.copy(RUST).lerp(GOLD, 0.2).lerp(RED, bare * (0.82 + 0.18 * noise3(p.x * 4, p.y * 4, p.z * 4))); if (x < 0.4 && y > 1.2) c.lerp(RED, 0.6); }, id.head, 0.6);
  coat(b, r, { c: V(HB.x, HB.y + 0.15, HB.z - 0.1), r: V(1.95, 2.05, 2.15), q: Q0, rows: 7, e0: 1.35, e1: -0.95, len: 1.15, wid: 0.9, lift: 0.3, nv: 2, cell: 1, ink: (t, k) => tone(t, C(k < 0.35 ? '#e8b090' : '#ffffff')), keep: (p) => { const z = p.z - HB.z, y = p.y - HB.y; return z < 0.15 || y > 1.55 || y < -1.5; }, bind: id.head });
  b.add(H(taperTube([V(0, 0.15, 1.5), V(0, 0.22, 2.4), V(0, -0.08, 3.15), V(0, -0.62, 3.55)], (k) => 0.82 * Math.pow(1 - k, 0.62) + 0.03, 12, 12, 0.85)), (c, _p, _n, _u, v) => { c.copy(C('#f0b14a')).lerp(C('#8a5a26'), smooth01((v - 0.6) * 2.5)); }, id.head, 0.32); for (const s of [-1, 1]) b.add(H(new THREE.SphereGeometry(0.09, 6, 4).scale(1, 0.6, 1.6), s * 0.38, 0.52, 2.3), '#5b3410', id.head, 0.6);
  b.add(H(taperTube([V(0, -0.62, 1.4), V(0, -0.68, 2.3), V(0, -0.62, 3.0)], (k) => 0.66 * Math.pow(1 - k, 0.55) + 0.03, 9, 12, 0.6)), (c, _p, _n, _u, v) => { c.copy(C('#e0a040')).lerp(C('#8a5a26'), smooth01((v - 0.6) * 2)); }, id.jaw, 0.34); b.add(H(new THREE.SphereGeometry(1, 10, 6).scale(0.38, 0.16, 0.95), 0, -0.42, 1.95), '#ff8a92', id.jaw, 0.4); b.add(H(new THREE.SphereGeometry(1, 10, 7).scale(0.62, 0.55, 0.7), 0, -0.25, 1.5), '#7a1022', id.head, 0.7);
  const flesh: Ink = (c, p, n) => { c.copy(RED).lerp(C('#ff5a52'), clamp01(n.y * 0.5 + 0.2 * noise3(p.x * 5, p.y * 5, p.z * 5) + 0.2)).lerp(C('#8f0f1c'), clamp01(-n.y) * 0.4); };
  // the comb: five soft fingers that lean over to one side
  b.add(H(soft((x, y, z) => el(x, y - 0.03 * z * z, z, 0.62, 0.62, 2.1), 6), 0.05, 1.75, -0.1), flesh, id.comb, 0.42);
  for (let i = 0; i < 5; i++) { const k = i / 4, z = 1.55 - k * 3.5, L = [1.5, 2.15, 2.5, 2.2, 1.5][i], f = 0.35 + 0.25 * k; b.add(H(limb([V(0, 1.55, z), V(0.12, 1.75 + L * 0.45, z - 0.05), V(0.35 + f * 0.8, 1.75 + L * 0.85, z - 0.2), V(0.8 + f * 1.7, 1.75 + L, z - 0.4)], (q) => lerp(0.68, 0.26, q ** 1.4), 9, 9, 0.8)), flesh, id.comb, 0.42); }
  for (const s of [-1, 1]) b.add(H(soft((x, y, z) => el(x, y, z, 0.42, 1.05 + 0.1 * y, 0.62), 4), s * 0.52, -1.75, 1.95), flesh, id.wattle, 0.42); for (const s of [-1, 1]) b.add(H(soft((x, y, z) => el(x, y, z, 0.22, 0.6, 0.45), 3), s * 1.88, -0.55, 0.2), '#ffe2d8', id.head, 0.6);
  for (const [n, s] of SIDES) b.add(H(lidShape(EYE_SIZE * 1.08, 100, 14, 6).rotateY(s * 0.62), s * EYE.x, EYE.y, EYE.z), (c, _p, _n, _u, v) => { c.copy(C('#d8747a')).lerp(C('#a02a34'), 0.4 * (1 - v)); if (v > 0.86) c.copy(C('#4a0f18')); }, id['lid' + n], 0.6);
  // eggs: two halves with a jagged edge, a chick inside; built around their own middle
  const R = (y: number) => 1.72 * Math.sqrt(Math.max(0, 1 - (y / 2.2) ** 2)) * (1 - 0.095 * y), jag = (u: number) => 0.25 + 0.30 * (Math.abs(((u * 11) % 1) * 2 - 1) - 0.5) * 2 * 0.9, shell = (up: boolean) => grid(44, 6, (u, v, o) => { const e = jag(u), y = up ? lerp(e, 2.2, Math.sin(v * Math.PI * 0.5)) : lerp(-2.2, e, 1 - Math.cos(v * Math.PI * 0.5)), q = R(y), a = u * TAU; o.set(Math.sin(a) * q, y, Math.cos(a) * q); }, true), round = (g: THREE.BufferGeometry) => { const p = g.attributes.position, n = g.attributes.normal, w = V(); for (let i = 0; i < p.count; i++) { w.set(p.getX(i) / 2.96, p.getY(i) / 4.84 + 0.05, p.getZ(i) / 2.96).normalize(); n.setXYZ(i, w.x, w.y, w.z); } return g; };
  const egg: Ink = (c, p) => { c.copy(C('#f3cfa4')).lerp(C('#fbe8cf'), clamp01(0.5 + 0.3 * p.y)); if (noise3(p.x * 4.1, p.y * 4.1, p.z * 4.1) > 0.52) c.lerp(C('#a8683c'), 0.75); };
  for (let i = 0; i < 3; i++) {
    b.add(round(shell(false)), egg, id['egg' + i], 0.42); b.add(round(shell(true)), egg, id['cap' + i], 0.42);
    const ch = id['chick' + i], bi = id['bill' + i], yellow: Ink = (c, p, n) => { c.copy(C('#ffd23a')).lerp(C('#fff09a'), clamp01(n.y * 0.6 + 0.2)).lerp(C('#f09a1c'), clamp01(-n.y) * 0.5 + clamp01((0.5 - p.y) / 2) * 0.4); };
    b.add(soft((x, y, z) => smin(el(x, y + 0.2, z, 1.5, 1.45, 1.4), el(x, y - 2.3, z - 0.1, 1.42, 1.32, 1.36), 0.6), 7).translate(0, 0, 0), yellow, ch, 0.9);
    for (const s of [-1, 1]) { b.add(new THREE.SphereGeometry(0.30, 10, 7).translate(s * 0.62, 2.62, 1.26), '#17101a', ch, 0.08); b.add(new THREE.SphereGeometry(0.10, 6, 4).translate(s * 0.62 + 0.1, 2.74, 1.53), '#ffffff', ch, 0.1); b.add(new THREE.SphereGeometry(0.24, 7, 5).scale(1, 0.7, 0.4).translate(s * 0.95, 2.1, 1.08), '#ff9a5a', ch, 0.9); b.add(soft((x, y, z) => el(x, y, z, 0.95, 0.5, 0.26), 3).rotateZ(s * 0.55).translate(s * 1.95, 1.35, 0.2), yellow, ch, 0.9); }
    b.add(new THREE.ConeGeometry(0.36, 0.72, 8).scale(1, 1, 0.62).rotateX(Math.PI / 2).translate(0, 2.42, 1.68), '#ff8a24', ch, 0.4); b.add(new THREE.ConeGeometry(0.31, 0.6, 8).scale(1, 1, 0.45).rotateX(Math.PI / 2).translate(0, 2.2, 1.6), '#ee7414', bi, 0.4); b.add(new THREE.SphereGeometry(0.24, 7, 5).translate(0, 2.3, 1.3), '#8a2030', ch, 0.7);
  }
  return b.geometry();
}

const def: VibeDef = {
  id: 'hen',
  colors: ['#c8452a', '#ffe08a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), rig = skeleton(), hen = loose(again(keep('hen', () => flock(rig))), fuzz(bagMaterial(rig, { envMapIntensity: 0.75, map: sheet(), alphaTest: 0.45 }), 0.3)); head.add(hen);
    const eyeM = eyeMaterial({ inner: '#ffb52e', outer: '#e0561a', ring: '#3a0d08', white: '#e8c9a0', iris: 0.95, shape: 'round', glow: 0.25 }), eyeG = new THREE.SphereGeometry(EYE_SIZE, 20, 14), eyes = SIDES.map(([, s]) => { const m = loose(eyeG, eyeM); m.matrixAutoUpdate = false; m.userData = { s }; head.add(m); return m; });

    // --- the nest: a woven ring of straw that lands blade by blade
    const NS = Math.round(560 * (detail > 0.75 ? 1 : 0.65)), blade = taperTube([V(0, -0.5, 0), V(0.012, 0, 0.012), V(0, 0.5, 0)], (k) => 0.014 + 0.006 * Math.sin(k * 3), 2, 3); blade.deleteAttribute('uv');
    const straw = new THREE.InstancedMesh(blade, mat.std({ roughness: 0.6, envMapIntensity: 0.7 }), NS), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), col = new THREE.Color(); straw.frustumCulled = false; head.add(straw);
    const rim = (a: number, t: number, o: THREE.Vector3) => { const f = Math.cos(a), R = 9.3 + 1.7 * Math.cos(t), y = 10.3 + 2.0 * Math.sin(t) - 0.8 * f; return o.set(Math.sin(a) * R * 1.04, y, -2.3 + f * R * (f > 0 ? 0.98 : 1.04)); };
    const blades = Array.from({ length: NS }, (_, i) => {
      const a = rnd() * TAU, t = lerp(-1.5, 2.9, rnd()), p = rim(a, t, V()).clone(), ta = V(Math.cos(a), 0, -Math.sin(a)), up = V(Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)), wild = rnd() < 0.16, d = ta.multiplyScalar(rnd() < 0.5 ? 1 : -1).add(V((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.75, (rnd() - 0.5) * 0.7)); if (wild) d.addScaledVector(up, 0.5 + rnd()).add(V(0, rnd() - 0.6, 0)); d.addScaledVector(up, wild ? 0 : -d.dot(up) * 0.75).normalize(); p.addScaledVector(up, rnd() * 0.45);
      col.copy(STRAW).lerp(C(rnd() < 0.3 ? '#fff0b0' : '#a8712a'), rnd() * 0.75).multiplyScalar(lerp(0.45, 1.05, clamp01(0.55 + 0.45 * Math.sin(t) + rnd() * 0.25))); straw.setColorAt(i, col); return { p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), l: 3.4 + rnd() * 3.6, w: 5 + rnd() * 4.5, at: rnd(), fx: (rnd() - 0.5) * 60, fy: 20 + rnd() * 30, r: rnd() * 6 };
    }); let laid = -1;
    const bowl = new THREE.Mesh(grid(48, 10, (u, v, o) => { rim(u * TAU, v * 5.2 - 1.9, o); }, true), mat.std({ map: keep('strawpic', () => canvasTexture(512, 128, (c) => { c.fillStyle = '#6b4218'; c.fillRect(0, 0, 512, 128); let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 900; i++) { const x = r() * 512, y = r() * 128, a = (r() - 0.5) * 0.7, l = 24 + r() * 50; c.strokeStyle = ['#c08a35', '#8a5a22', '#e2b75a', '#a87428', '#5a3612'][i % 5]; c.lineWidth = 1.5 + r() * 2; c.beginPath(); for (const o of [-512, 0, 512]) { c.moveTo(x + o, y); c.lineTo(x + o + Math.cos(a) * l, y + Math.sin(a) * l); } c.stroke(); } }, { repeat: [2, 2] })), roughness: 0.9, side: THREE.DoubleSide })); head.add(bowl);

    // --- a red checked neckerchief
    const check = keep('gingham', () => canvasTexture(256, 256, (c) => { c.fillStyle = '#fff6ea'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(206,24,34,0.62)'; c.fillRect(i * 32, 0, 16, 256); c.fillRect(0, i * 32, 256, 16); } c.fillStyle = 'rgba(60,0,10,0.08)'; for (let i = 0; i < 256; i += 3) { c.fillRect(i, 0, 1, 256); c.fillRect(0, i, 256, 1); } }, { repeat: [1, 1] }));
    const clothM = mat.cloth('#ffffff', { map: check, bumpScale: 0.3 }), scarf = new THREE.Group(); torso.add(scarf);
    scarf.add(new THREE.Mesh(grid(64, 9, (u, v, o) => { const a = (u - 0.5) * TAU, b = v * TAU, f = Math.cos(a), tw = 0.16 * Math.sin(b * 3 + a * 5), r = 1.15 + tw + 0.18 * Math.sin(a * 7); o.set(Math.sin(a) * (7.3 + Math.cos(b) * r), -13.4 - 2.9 * f * (f > 0 ? 1 : 0.4) + Math.sin(b) * r * 1.15, -3.8 + f * (6.6 + (f > 0 ? 1.6 : 0) + Math.cos(b) * r)); }, true), clothM));
    scarf.add(new THREE.Mesh(grid(26, 16, (u, v, o) => { const x = u * 2 - 1, w = 6.9 * (1 - v) + 0.05, fold = Math.sin(x * 9 * (1 - v * 0.5) + v * 2) * 0.35 * (1 - v * 0.7); o.set(x * w, -15.6 - v * 9.0 - 0.8 * (1 - v) * (1 - x * x), 5.4 - 3.4 * x * x * (1 - v) - v * 0.6 + fold + 1.5 * Math.sin(v * 2.4) * (1 - x * x)); }), clothM)); scarf.children.forEach((m, i) => { const uv = (m as THREE.Mesh).geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, i ? 0.5 + (uv.getX(k) - 0.5) * 1.5 * (1 - uv.getY(k)) + uv.getY(k) * 0.5 : uv.getX(k) * 5, uv.getY(k) * (i ? 1.0 : 0.9) + (i ? uv.getX(k) * 0 : 0)); });

    // --- in the air: feathers, corn, chaff
    const pic = keep('henpic', () => canvasTexture(256, 64, (c) => {
      const f = (x: number, a: string, b: string, tip: string) => { c.save(); c.translate(x + 32, 32); c.rotate(0.5); const g = c.createLinearGradient(0, 28, 0, -28); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(0.7, '#1a1016'); g.addColorStop(0.86, tip); c.fillStyle = g; c.beginPath(); c.moveTo(0, 28); c.bezierCurveTo(16, 14, 13, -16, 0, -29); c.bezierCurveTo(-13, -16, -16, 14, 0, 28); c.fill(); c.strokeStyle = 'rgba(255,240,215,0.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 31); c.lineTo(0, -22); c.stroke(); c.restore(); };
      f(0, '#f3d9b8', '#a2451b', '#fff8ec'); f(64, '#fff3dc', '#e08a2e', '#fff8ec'); c.fillStyle = '#ffc62e'; c.strokeStyle = '#b8740e'; c.lineWidth = 3; c.beginPath(); c.moveTo(160, 12); c.bezierCurveTo(186, 12, 182, 44, 160, 54); c.bezierCurveTo(138, 44, 134, 12, 160, 12); c.fill(); c.stroke(); c.fillStyle = '#fff3c0'; c.beginPath(); c.ellipse(160, 45, 6, 6, 0, 0, TAU); c.fill(); const g = c.createRadialGradient(224, 32, 0, 224, 32, 28); g.addColorStop(0, 'rgba(255,240,190,1)'); g.addColorStop(1, 'rgba(255,220,140,0)'); c.fillStyle = g; c.fillRect(192, 0, 64, 64);
    }));
    const bits = new Particles({ max: Math.round(130 * detail) + 10, map: pic, cols: 4, rows: 1, fadeIn: 0.05, fadeOut: 0.25 }); air.add(bits.mesh);

    // --- skin: a day outdoors
    const paint = new FacePaint(), m = paint.make; paint.shadeTop(0.13, 0.8);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), o = new Path2D(); o.ellipse(x + s * 36, y - 48, 70, 50, s * -0.3, 0, TAU); paint.soft(m, o, 'rgba(240,84,56,0.34)', 28); m.save(); m.fillStyle = 'rgba(150,66,28,0.55)'; for (let k = 0; k < 11; k++) { const a = k * 2.4, r = 14 + 11 * Math.sqrt(k); m.beginPath(); m.ellipse(x + s * 14 + Math.cos(a) * r * 1.25, y - 74 + Math.sin(a) * r * 0.7, 3.4 + (k % 3), 3 + (k % 2), 0, 0, TAU); m.fill(); } m.restore(); }

    const farm = new Overlay(`vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float away=smoothstep(0.12,0.5,length(p*vec2(1.0,0.85))); vec2 sun=vec2(0.5*uAspect,0.98); vec2 d=q-sun; float r=length(d), an=atan(d.y,d.x);
      vec3 light=vec3(1.0,0.66,0.26)*(0.30*exp(-r*3.6)+0.08*exp(-r*1.3)*(0.75+0.25*sin(an*17.0+uTime*0.25)*sin(an*9.0-uTime*0.18))*(0.4+0.6*away))*(1.0+0.12*uBeat);
      // the fence in front: two rails, boards with round heads
      float fence=0.0; vec3 fc=vec3(0.0); float rise=(1.0-uAmount)*0.2; float y=uv.y+rise; for(int i=0;i<2;i++){ float ry=0.026+0.054*float(i)+0.004*sin(q.x*7.0+float(i)*2.0); float a1=smoothstep(0.0125,0.0105,abs(y-ry)); float g=noise(vec2(q.x*14.0,y*190.0+float(i)*7.0)); vec3 c1=mix(vec3(0.40,0.22,0.11),vec3(0.66,0.42,0.22),g)*(0.75+0.35*smoothstep(-0.011,0.011,y-ry)); fc=mix(fc,c1,a1); fence=max(fence,a1); }
      float w=uAspect/6.0; float id=floor((q.x+0.5*uAspect)/w); float bx=(fract((q.x+0.5*uAspect)/w)-0.5)*w+0.006*sin(id*7.0); float h1=hash21(vec2(id,2.0)); float tilt=(h1-0.5)*0.10; bx+=(y-0.06)*tilt; float hw=0.026+0.003*h1; float top=0.098+0.022*h1-4.5*bx*bx/0.10; float a2=smoothstep(hw,hw-0.002,abs(bx))*smoothstep(top,top-0.003,y);
      float gr=noise(vec2(bx*150.0+id*9.0,y*9.0))*0.7+0.3*noise(vec2(bx*420.0,y*24.0+id)); vec3 c2=mix(vec3(0.46,0.26,0.13),vec3(0.86,0.60,0.34),gr)*(0.70+0.38*smoothstep(-hw,hw,bx)); c2*=1.0-0.55*smoothstep(0.0045,0.003,length(vec2(bx,mod(y-0.026,0.054)-0.0)))*step(y,0.09); c2=mix(c2,vec3(1.0,0.86,0.55),0.35*smoothstep(top-0.012,top,y)); float sh=smoothstep(0.012,0.0,abs(bx)-hw)*(1.0-a2)*fence*0.5; fc*=1.0-sh; fc=mix(fc,c2,a2); fence=max(fence,a2);
      a=clamp(fence+0.015,0.0,1.0)*uAmount; col=(fc*fence*uAmount+light*uAmount*(1.0-0.5*fence))/max(a,0.001);`);

    // --- life
    const M2 = new THREE.Matrix4(), Qw = new THREE.Quaternion(), Qi = new THREE.Quaternion(), Qt = new THREE.Quaternion(), hold = V(), aim = V(), rest = V(), inv = new THREE.Matrix4(), j = rig.j;
    const sway = new Wobble(1.8, 0.3, 0.8), comb = new Wobble(3.4, 0.14, 1.6), beak = new Spring(0, 8, 0.6), puffS = new Spring(0, 3.6, 0.35), peek = new Spring(0, 3.0, 0.62), wingS = new Spring(0, 5, 0.4), jolt = new Spring(0, 4.5, 0.25), combS = new Spring(0, 4, 0.16);
    const eggs = Array.from({ length: 3 }, () => ({ t: -1, pop: new Spring(0, 3.4, 0.38), cap: new Spring(0, 3, 0.35), done: false, look: 0, hop: 0 }));
    let started = false, lookT = 0, yaw = 0, pitch = 0.1, roll = 0, blinkAt = 2, say = 0, peckT = 4.5, cluckT = 9, beatN = 0, snap = 0, mouthLog = 0, peekT = 0, burst = 0, liftT = 0; const holdQ = new THREE.Quaternion(), wantQ = new THREE.Quaternion(), goal = V();
    const feather = (n: number, x: number, y: number, z: number, v: number) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU; bits.emit({ x, y, z: z + rnd() * 3, vx: Math.cos(a) * v * (0.4 + rnd()), vy: 6 + rnd() * v, vz: 4 + rnd() * 8, gravity: 16, drag: 1.7, sway: 9, life: 1.9 + rnd() * 1.5, s0: 1.9 + rnd() * 1.6, s1: 1.7, frame: rnd() < 0.6 ? 0 : 1, rot: rnd() * 6, vr: (rnd() - 0.5) * 4, tumble: 0.6 }); } };
    return {
      head, torso, air, paint, overlays: [farm],
      grade: { exposure: 0.94, contrast: 1.08, saturation: 1.1, shadows: '#4a1f12', highlights: '#ffe6a8', toning: 0.20, vignette: 0.34, vignetteColor: '#3a1a0a' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal < 0.03) { started = false; peekT = 0; laid = -1; peckT = 4.5; cluckT = 9; for (const e of eggs) { e.t = -1; e.done = false; e.pop.x = e.cap.x = 0; } }
        sway.step(f, dt); comb.step(f, dt); Qi.copy(f.quat).invert(); inv.copy(f.matrix).invert();
        // nest
        if (laid !== reveal) { laid = reveal; for (let i = 0; i < NS; i++) { const b = blades[i], k = clamp01((reveal - b.at * 0.42) / 0.26), e = 1 - (1 - k) ** 3; P.copy(b.p); P.x += b.fx * (1 - e); P.y += b.fy * (1 - e) * (1 - e); Q.copy(b.q); if (k < 1) Q.multiply(Qt.setFromEuler(E.set(b.r * (1 - e), 0, b.r * (1 - e)))); M.compose(P, Q, S.set(b.w, b.l, b.w).multiplyScalar(k > 0 ? 1 : 0.0001)); straw.setMatrixAt(i, M); } straw.instanceMatrix.needsUpdate = true; }
        straw.visible = reveal > 0.004; bowl.visible = reveal > 0.3; bowl.scale.setScalar(clamp01((reveal - 0.3) * 4));
        const ps = pop(reveal, 0.1, 0.4); scarf.visible = reveal > 0.1; scarf.scale.set(lerp(0.6, 1, ps), ps, lerp(0.6, 1, ps)); scarf.position.y = -13 * (1 - ps); scarf.rotation.set(sway.rx * 0.2, 0, sway.rz * 0.25);

        // mood
        const open = clamp01(x.mouthOpen * 1.5), opened = f.on.mouthOpen && reveal > 0.6; cluckT -= dt; if (cluckT < -0.5) cluckT = 2.2 + rnd() * 2.6; const mutter = cluckT < 0 ? Math.max(0, Math.sin(cluckT * 25)) * 0.35 : 0;
        const bk = clamp01(beak.step(Math.max(Math.max(open, burst * 0.95) * (0.82 + 0.18 * Math.sin(t * 27)), mutter), dt)); burst = damp(burst, 0, 1.9, dt); if (opened) { burst = 1; peekT = 0; puffS.kick(16); jolt.kick(26); wingS.kick(14); feather(Math.round(24 * detail), B.x, B.y + 2, 4, 26); combS.kick(12); const k = eggs.findIndex((e) => e.t < 0); if (k >= 0) { eggs[k].t = 0; eggs[k].done = false; } else eggs.forEach((e) => (e.hop = 1)); }
        const puff = puffS.step(open * 0.6, dt), jl = jolt.step(0, dt), lifted = Math.max(x.browUp, x.eyesWide); liftT = lifted > 0.55 && open < 0.3 ? liftT + dt : 0; const down = clamp01(peek.step((peekT = liftT > 0.2 && burst < 0.12 ? Math.max(peekT, 1.1) : lifted > 0.3 && peekT > 0 ? Math.max(peekT, 0.15) : open > 0.3 ? 0 : peekT - dt) > 0 && reveal > 0.8 ? 1 : 0, dt)), wg = wingS.step(Math.max(open, burst * 0.8), dt);
        // the body dances
        const kb = pop(reveal, 0.42, 0.42, 1.0), beatSide = Math.floor(beat.pos) % 2 ? 1 : -1, rock = Math.sin(beat.pos * Math.PI); hen.visible = reveal > 0.42; for (const o of eyes) o.visible = hen.visible;
        j.body.position.copy(j.body.userData.home); j.body.position.y += (1 - clamp01(kb)) * -7 + 0.75 * Math.abs(rock) + jl * 0.10 - 0.9 * down; j.body.position.x += rock * 0.85; j.body.position.z += 0.5 * Math.cos(beat.pos * TAU); j.body.rotation.set(0.10 * down + 0.05 * Math.cos(beat.pos * TAU) - 0.05 * puff, 0.08 * rock, -0.07 * rock + sway.rz * 0.15); j.body.scale.setScalar(Math.max(0.001, clamp01(kb)) * (1 + 0.07 * puff)); j.body.scale.y *= 1 - 0.035 * beat.pulse;
        for (const [n, s] of SIDES) { const flap = wg * (0.75 + 0.45 * Math.sin(t * 30)); j['wing' + n].rotation.set(0.1 * wg, -s * 0.35 * wg, s * (0.05 * beat.pulse + 1.15 * flap), 'YXZ'); } j.tail.rotation.set(-0.12 * Math.sin(beat.phase * Math.PI) - 0.3 * wg, 0, 0.12 * beatSide * Math.sin(beat.phase * Math.PI));

        // the head stays where it is in the room, then jerks to the next place
        peckT -= dt; const peck = peckT < 0 && down < 0.2 && open < 0.2 ? Math.max(0, Math.sin((-peckT / 0.26) * Math.PI)) * (peckT > -0.78 ? 1 : 0) : 0; if (peckT < -0.8) { peckT = 5 + rnd() * 4; } if (peck > 0.9 && rnd() < 0.4) bits.emit({ x: -4.5 + rnd() * 2, y: 13, z: 10, vx: (rnd() - 0.5) * 20, vy: 14 + rnd() * 12, vz: 5, gravity: 80, life: 0.9, s0: 0.9, s1: 0.9, frame: 2, vr: 9 });
        lookT -= dt; const beatNow = Math.floor(beat.pos * 2); let jerk = false; if (beatNow !== beatN) { beatN = beatNow; if (lookT < 0) { lookT = 0.45 + rnd() * 1.1; jerk = true; const c = rnd(); if (c < 0.45) { yaw = (rnd() - 0.5) * 0.25; pitch = 0.12; roll = 0; } else if (c < 0.8) { yaw = (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.45); pitch = 0.05 + rnd() * 0.15; roll = 0; } else { yaw = (rnd() - 0.5) * 0.4; roll = (rnd() < 0.5 ? -1 : 1) * 0.5; pitch = 0.2; } } }
        if (x.browDown > 0.4 || x.smile > 0.5) { if (Math.abs(yaw) > 0.2) jerk = true; yaw = 0; roll = x.smile > 0.5 ? 0.32 : 0; pitch = x.browDown > 0.4 ? 0.3 : 0.05; }
        rest.copy(HB).add(P.set(0, 0.35 * jl * 0.2 + 1.7 * bk + 0.5, 0.6 * (beatNow % 2))); aim.copy(rest).applyMatrix4(f.matrix); if (!started && reveal > 0.42) { started = true; hold.copy(aim); goal.copy(aim); holdQ.identity(); }
        // jumps when the neck is stretched enough, or when she looks elsewhere
        if (goal.distanceTo(aim) > 1.7 || jerk || open > 0.3) { goal.copy(aim); snap = 1; } wantQ.setFromEuler(E.set(pitch - 0.35 * bk, yaw, roll, 'YXZ')); E.order = 'XYZ'; const fast = 1 - Math.exp(-34 * dt); hold.lerp(goal, fast); holdQ.slerp(wantQ, 1 - Math.exp(-30 * dt)); snap = damp(snap, 0, 8, dt);
        P.copy(hold).applyMatrix4(inv); S.copy(P).sub(rest); if (S.length() > 2.6) { S.setLength(2.6); P.copy(rest).add(S); hold.copy(P).applyMatrix4(f.matrix); } Qw.copy(Qi).multiply(holdQ);
        // down over the edge, upside down; or a quick peck
        if (peck > 0) { S.set(-3.2, 13.6, 9.8); P.lerp(S, peck); Qw.slerp(Qt.setFromEuler(E.set(1.15, -0.35, 0)), peck); }
        if (down > 0.001) { S.set(0.2 + 0.4 * Math.sin(t * 0.9), 12.0, 12.2); const b = down * (1 - down) * 4; P.lerp(S, down); P.z += b * 2.4; P.y += b * 0.8; Qw.slerp(Qt.setFromEuler(E.set(0.10, 0.05 * Math.sin(t * 1.3), Math.PI * 0.97 + (beatNow % 4 < 2 ? 0.09 : -0.09))), down); }
        const kh = clamp01(kb); P.lerp(S.set(B.x + 1, 13, 1), 1 - kh); j.head.position.copy(P); j.head.quaternion.copy(Qw); j.head.scale.setScalar(Math.max(0.001, kh) * 1.34);
        // the neck follows from body to head
        S.copy(NB).sub(rig.at.body).applyQuaternion(j.body.quaternion).add(j.body.position); j.neck.position.copy(S).lerp(P, 0.5); j.neck.position.y += 0.4 + 1.6 * down; j.neck.position.z += 0.4 + 3.4 * down - 1.0 * peck * 0; Qt.setFromUnitVectors(aim.set(-0.05, 0.94, 0.33).normalize(), rest.copy(P).sub(S).normalize()); j.neck.quaternion.copy(Qt); j.neck.scale.setScalar(Math.max(0.001, kh) * (1 + 0.10 * puff));
        j.jaw.rotation.x = bk * 0.85; combS.step(0, dt); j.comb.rotation.set(comb.rx * 0.5 + combS.x * 0.05, 0, comb.rz * 0.9 + combS.x * 0.07 + 0.10 * snap); j.wattle.rotation.set(-comb.rx * 0.8 - down * 0.5, 0, comb.rz * 1.1 + combS.x * 0.09 + 0.12 * snap * beatSide); j.wattle.scale.set(1, 1 + 0.15 * bk, 1);
        blinkAt -= dt; if (blinkAt < -0.13) blinkAt = 1.4 + rnd() * 2.6; const own = blinkAt < 0 ? Math.sin((-blinkAt / 0.13) * Math.PI) : 0, stern = clamp01(Math.max(x.browDown, 0.62 - 0.5 * down)); let edge = 0;
        SIDES.forEach(([n, s]) => { const mine = s > 0 ? x.blinkL : x.blinkR, shut = clamp01(Math.max(own, mine * 1.15 - 0.05)); edge = lerp(lerp(44, 6, stern) + 40 * Math.max(down, bk), -58, shut); j['lid' + n].rotation.set((-(edge + 10) * Math.PI) / 180, 0, s * (-0.34 * stern + 0.2 * down), 'ZXY'); }); eyeM.u.uLid.value = Math.sin((edge * Math.PI) / 180); eyeM.u.uPupil.value.setScalar(0.42 + 0.14 * down + 0.10 * bk + 0.05 * beat.pulse);

        // eggs: roll out, bounce, crack, and somebody looks out
        mouthLog = damp(mouthLog, open, 9, dt);
        for (let i = 0; i < 3; i++) {
          const e = eggs[i], s = SLOTS[i], ej = j['egg' + i], cj = j['cap' + i], kj = j['chick' + i], bj = j['bill' + i]; if (e.t < 0) { ej.scale.setScalar(0.0001); cj.scale.setScalar(0.0001); kj.scale.setScalar(0.0001); continue; } e.t += dt; const T = e.t, fly = clamp01(T / 0.42), hop = T > 0.42 ? Math.abs(Math.sin(((T - 0.42) / 0.34) * Math.PI)) * 2.6 * Math.exp(-(T - 0.42) * 3.6) * (T < 1.45 ? 1 : 0) : 0, rolling = 1 - smooth01((T - 0.3) / 0.9), wob = T > 1.1 && T < 1.75 ? Math.sin(T * 46) * 0.12 : 0;
          P.set(lerp(B.x + (i === 2 ? 0 : s.x * 0.25), s.x, fly), lerp(12.5, s.y + 1.6, fly) + Math.sin(fly * Math.PI) * 3.4 + hop, lerp(3, s.z, fly)); const settle = 1.9 * smooth01((T - 0.5) / 0.6); P.y -= settle * 0.35; E.set(rolling * 5, 0, (i === 1 ? -1 : 1) * rolling * 4 + wob + (i === 2 ? 0.05 : i ? -0.14 : 0.14)); ej.position.copy(P); ej.rotation.copy(E); const z = EGG * reveal * clamp01(T * 8 + 0.2); ej.scale.setScalar(Math.max(0.0001, z)); if (T < 1.5 && hop < 0.15 && T > 0.42 && T - dt <= 0.42) for (let q = 0; q < 6; q++) bits.emit({ x: P.x, y: P.y - 1, z: P.z + 1, vx: (rnd() - 0.5) * 16, vy: 6 + rnd() * 8, gravity: 40, life: 0.7, s0: 1.2, s1: 0.8, frame: 3 });
          const hatched = T > 1.75; if (hatched && !e.done) { e.done = true; e.cap.kick(22); for (let q = 0; q < 9; q++) { const a = rnd() * TAU; bits.emit({ x: P.x, y: P.y + 1, z: P.z + 1.5, vx: Math.cos(a) * 14, vy: 8 + rnd() * 12, vz: 4, gravity: 60, life: 0.8, s0: 0.7, s1: 0.6, frame: 3, r: 1, g: 0.93, b: 0.8 }); } }
          const up = clamp01(e.pop.step(hatched ? 1 : 0, dt) * 1), lift = e.cap.step(hatched ? 1 : 0, dt); e.hop = damp(e.hop, 0, 3, dt); const cheer = Math.max(e.hop, x.smile > 0.5 && hatched ? 0.5 : 0), dance = up * (0.35 * Math.abs(Math.sin(beat.pos * Math.PI + i * 0.6)) + cheer * Math.abs(Math.sin(t * 13 + i)) * 0.9), lean = up * 0.10 * Math.sin(beat.pos * Math.PI + i);
          Qt.setFromEuler(E); kj.quaternion.copy(Qt).multiply(Q.setFromEuler(E.set(-0.10 * mouthLog, 0.25 * Math.sin(t * 0.9 + i * 2) - s.x * 0.03, lean + f.roll * 0.3))); S.set(0, lerp(-1.0, 0.75, up) + dance * 0.8, 0).multiplyScalar(z).applyQuaternion(ej.quaternion); kj.position.copy(P).add(S); kj.scale.setScalar(Math.max(0.0001, z * (hatched ? lerp(0.8, 1, up) : 0.0001))); bj.rotation.x = 0.75 * clamp01(mouthLog * 1.1 + 0.4 * Math.max(0, Math.sin(t * 19 + i * 2)) * (cheer > 0.3 ? 1 : 0)); bj.position.y = bj.userData.home.y - 0.12 * mouthLog;
          S.set(0.10, lift * 3.0 + (dance * 0.8 + 0.25 * mouthLog) * up, -0.15 * lift).multiplyScalar(z).applyQuaternion(ej.quaternion); cj.position.copy(P).add(S); cj.quaternion.copy(ej.quaternion).multiply(Q.setFromEuler(E.set(-0.12 * lift, 0, lift * (i === 1 ? -0.24 : 0.26) + lean))); cj.scale.setScalar(Math.max(0.0001, z * lerp(1, 0.94, clamp01(lift))));
        }
        rig.step();
        eyes.forEach((o) => { const s = o.userData.s; M2.makeRotationFromEuler(E.set(-0.05, s * 0.50 - s * 0.10 * stern, 0, 'YXZ')); E.order = 'XYZ'; M.makeTranslation(HB.x + s * EYE.x, HB.y + EYE.y, HB.z + EYE.z).multiply(M2); o.matrix.multiplyMatrices(rig.m[rig.ids.head], M); o.matrixWorldNeedsUpdate = true; });

        // chaff in the light, corn on the first beat of a bar
        bits.stream(7 * detail, dt, () => { const near = rnd() < 0.2, s = rnd() < 0.5 ? -1 : 1; return { x: near ? s * (12 + rnd() * 5) : (rnd() - 0.5) * 44, y: -14 + rnd() * 40, z: near ? 8 : -9 - rnd() * 10, vx: 1.5 - rnd() * 3, vy: 0.5 + rnd(), sway: 1.6, life: 3 + rnd() * 2, s0: 0.4 + rnd() * 0.4, frame: 3, a: 0.7 }; });
        if (beat.bar > 0.9 && reveal > 0.9 && Math.floor(beat.pos / 4) !== say) { say = Math.floor(beat.pos / 4); for (let i = 0; i < 9 * detail; i++) { const s = rnd() < 0.5 ? -1 : 1; bits.emit({ x: s * (22 + rnd() * 4), y: 8 + rnd() * 8, z: rnd() * 10 - 6, vx: -s * (18 + rnd() * 22), vy: 16 + rnd() * 16, gravity: 62, life: 1.5, s0: 1.15, s1: 1.15, frame: 2, vr: 6 + rnd() * 6, rot: rnd() * 6 }); } }
        bits.opacity = reveal; bits.update(dt); 
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); straw.dispose(); bits.dispose(); paint.dispose(); farm.dispose(); },
    };
  },
};
export default def;
