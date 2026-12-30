import { THREE, V, ball, plate, put, lathe, warp, taperTube, onHead, noise3, canvasTexture, patch, mat, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, TAU, EYE_L, EYE_R, LIPS, type VibeDef } from '../kit/index.ts';

/** High Note: velvet, a tiara and feathers, a mole in tails who conducts from the top of the head, and a wine glass that has heard enough. */

type Ink = THREE.ColorRepresentation | ((c: THREE.Color, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => void);
const tones = new Map<string, THREE.Color>(), C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = V();
  for (let i = 0, k = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) { at(j / nu, i / nv, p); p.toArray(pos, k * 3); uv[k * 2] = j / nu; uv[k * 2 + 1] = i / nv; }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) seam(g, nu, nv); return g;
}
function seam(g: THREE.BufferGeometry, nu: number, nv: number) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
/** Many small parts in one draw call; each has its own colour, roughness, metalness, light of its own and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, glow = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, glow);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  done() { const g = new THREE.BufferGeometry(), f = (a: number[], s = 3) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx); return g; }
}
const kept = new Map<string, THREE.BufferGeometry>();
/** Builds a shape once; every wearer gets its own geometry over the same numbers. */
function keep(id: string, make: () => THREE.BufferGeometry) {
  let g = kept.get(id); if (!g) kept.set(id, (g = make())); const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); return out;
}
/** Material for a Bag: moves each part with its joint. */
const rig = (joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, key = '', end = '') => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'rig' + joints.length + key, (s) => {
  s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
  s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
  s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*vRM.z; ${end}\n#include <opaque_fragment>`);
});

const NAMES = ['still', 'pod', 'mole', 'mhead', 'hair', 'jaw', 'eyes', 'armL', 'foreL', 'armR', 'foreR', 'tailL', 'tailR', 'tray', 'wine', 'neck'] as const; type Name = (typeof NAMES)[number];
const id = (n: Name) => NAMES.indexOf(n);
const egg = (x: number, y: number, z: number, a: number, b: number, c: number, d = 4) => put(ball(1, d), x, y, z, 0, 0, 0, [a, b, c]);

/** The tiara's settings: angle, height and width of each loop, stone. */
const STONES: [number, number, number, string][] = [[0, 6.8, 4.4, '#e0062a'], [0.44, 5.8, 3.4, '#04a860'], [-0.44, 5.8, 3.4, '#04a860'], [0.80, 4.4, 2.8, '#1a4bff'], [-0.80, 4.4, 2.8, '#1a4bff'], [1.12, 3.1, 2.3, '#e0062a'], [-1.12, 3.1, 2.3, '#e0062a']];
/** Frame of a setting: x along the band, y up and a little back, z outwards. */
const seat = (a: number, up = 0) => { const p = onHead(a, 0.47, 2.35, V()), z = V(Math.sin(a), 0.16, Math.cos(a)).normalize(), x = V(Math.cos(a), 0, -Math.sin(a)), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p.addScaledVector(y, up)); };

function gemsGeometry() {
  const bag = new Bag(), stone = (m: THREE.Matrix4, w: number, h: number, d: number, col: string, n = 1) => { const g = new THREE.IcosahedronGeometry(1, n).deleteAttribute('uv') as THREE.BufferGeometry; warp(g, (v) => { const k = v.y > 0 ? 1 - 0.42 * v.y * v.y : 1; v.set(v.x * w * k, v.y * h, (v.z > 0 ? Math.min(v.z, 0.72) : v.z * 0.4) * d); }); bag.add(g.applyMatrix4(m), col, id('still'), 0.05); };
  for (const [a, h, w, col] of STONES) { stone(seat(a, h * 0.42).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.25)), w * 0.30, h * 0.27, 1.05 * (w / 3.6), col); const t = seat(a, h + 0.55); stone(t, 0.46 + w * 0.04, 0.6 + h * 0.03, 0.5, '#dff2ff'); }
  for (let i = 0; i < 26; i++) { const a = -1.36 + (i / 25) * 2.72; stone(seat(a, 0.02).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.22)), 0.36, 0.38, 0.36, '#e6f4ff', 0); }
  // necklace: drops of the same stones, sits with the feathers
  for (let i = -5; i <= 5; i++) { const a = i * 0.21, big = 1 - Math.abs(i) * 0.09, p = V(Math.sin(a) * 9.6, -13.4 - 2.6 * Math.cos(a) ** 3, -3.4 + Math.cos(a) * 9.4), g = new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv') as THREE.BufferGeometry; warp(g, (v) => { const k = v.y > 0 ? 1 - 0.5 * v.y * v.y : 1; v.set(v.x * 0.92 * k * big, v.y * 1.45 * big, Math.min(v.z, 0.7) * 0.7 * big); }); bag.add(put(g, p.x, p.y - 1.5 * big, p.z + 0.35, 0.2, a, 0), i % 2 ? '#04a860' : i ? '#e0062a' : '#1a4bff', id('neck'), 0.05); }
  return bag.done();
}

/** Gold, the podium, the mole, the tray with the wine. */
function partsGeometry() {
  const bag = new Bag(), gold = '#ffc04a', still = id('still'), G = (g: THREE.BufferGeometry, j = still, r = 0.2) => bag.add(g, gold, j, r, 1);
  // --- tiara: a band of two rails, loops that hold the stones, scrolls and pearls between them
  for (const up of [-0.55, 0.6]) { const pts: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) pts.push(V().setFromMatrixPosition(seat(lerp(-1.5, 1.5, i / 40), up))); G(taperTube(pts, (k) => 0.26 * (0.5 + 0.5 * Math.sin(k * Math.PI)) + 0.06, 44, 5)); }
  for (const [a, h, w] of STONES) { const m = seat(a), pts: THREE.Vector3[] = []; for (let i = 0; i <= 28; i++) { const t = (i / 28) * TAU, s = Math.sin(t), c = Math.cos(t), wd = w * 0.5 * (1 - 0.38 * clamp01(-c)); pts.push(V(s * wd * (c < 0 ? 1 - 0.55 * c * c : 1), h * 0.5 - c * h * 0.5 + 0.3, 0.05)); } pts.reverse(); G(taperTube(pts, () => 0.21, 28, 5).applyMatrix4(m));
    for (const k of [-1, 1]) G(taperTube([V(k * w * 0.30, h * 0.62, 0.1), V(k * w * 0.42, h * 0.78, 0.1), V(k * w * 0.2, h * 0.88, 0.1), V(k * w * 0.05, h * 0.78, 0.1)], (q) => 0.14 * (1 - 0.5 * q), 7, 4).applyMatrix4(m));
    for (let i = 0; i < 4; i++) { const t = 0.8 + i * 1.57; G(put(ball(0.22, 0), Math.sin(t) * w * 0.29, h * 0.42 + Math.cos(t) * h * 0.25, 0.55).applyMatrix4(m)); } }
  for (const a of [0.24, 0.63, 0.97]) for (const s of [-1, 1]) { const m = seat(s * a), h = 3.6 - a * 1.4; G(taperTube([V(-0.5, 0.5, 0), V(-0.95, h * 0.5, 0), V(-0.1, h * 0.85, 0), V(0.35, h * 0.55, 0), V(-0.1, h * 0.42, 0)], (q) => 0.17 * (1 - 0.5 * q), 13, 4).applyMatrix4(m)); G(taperTube([V(0.5, 0.5, 0), V(0.95, h * 0.45, 0), V(0.45, h * 0.8, 0)], (q) => 0.17 * (1 - 0.5 * q), 8, 4).applyMatrix4(m)); bag.add(put(ball(0.5, 1), 0, h + 0.15, 0.05).applyMatrix4(m), '#fff4ea', still, 0.16, 0.05, 0.12); }
  // necklace chain
  { const pts: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const a = lerp(-1.75, 1.75, i / 40); pts.push(V(Math.sin(a) * 9.6, -13.4 - 2.6 * Math.max(0, Math.cos(a)) ** 3, -3.4 + Math.cos(a) * 9.4)); } for (const d of [0, 0.55]) G(taperTube(pts.map((p) => p.clone().add(V(0, d, -d * 0.3))), () => 0.24, 32, 5), id('neck')); for (let i = -9; i <= 9; i++) { const a = i * 0.105 * 1.6; bag.add(put(ball(0.42, 1), Math.sin(a) * 9.7, -13.1 - 2.6 * Math.max(0, Math.cos(a)) ** 3, -3.3 + Math.cos(a) * 9.6), '#fff4ea', id('neck'), 0.16, 0.05, 0.1); } }

  // --- podium: red velvet, gold rims, a bit of brass rail
  bag.add(lathe([[3.4, 0], [3.35, 0.3], [2.95, 0.5], [2.9, 1.5], [3.0, 1.62], [0.01, 1.64]], 28, 2), (c, _u, _v, p) => { const a = Math.atan2(p.x, p.z); c.copy(C('#8e0a1c')).multiplyScalar(p.y > 1.55 ? 1.25 : 0.7 + 0.4 * Math.abs(Math.sin(a * 9))); }, id('pod'), 0.9).add(put(new THREE.TorusGeometry(3.38, 0.2, 4, 24), 0, 0.16, 0, Math.PI / 2), gold, id('pod'), 0.22, 1).add(put(new THREE.TorusGeometry(2.98, 0.17, 4, 24), 0, 1.56, 0, Math.PI / 2), gold, id('pod'), 0.22, 1);

  // --- the maestro. Stands on y = 0, looks along +z
  const coat = '#17131d', fur: Ink = (c, _u, _v, p, n) => { c.copy(C('#4b3f57')).lerp(C('#83708f'), clamp01(n.y * 0.4 + 0.15 + 0.35 * noise3(p.x * 3, p.y * 2, p.z * 3))); }, pink = '#ff9aa6';
  for (const s of [-1, 1]) { bag.add(taperTube([V(s * 0.72, 1.6, 0), V(s * 0.78, 0.8, 0.05), V(s * 0.8, 0.25, 0.05)], () => 0.55, 6, 9), coat, id('mole'), 0.8).add(egg(s * 0.85, 0.24, 0.5, 0.52, 0.3, 0.92, 2), '#0c0a10', id('mole'), 0.12); }
  bag.add(warp(egg(0, 2.55, 0, 1.85, 1.95, 1.55, 4), (v) => { if (v.y > 3) { const k = 1 - 0.13 * (v.y - 3); v.x *= k; v.z *= k; } }), (c, u, v, p, n) => { const f = p.z > 0.4 && Math.abs(p.x) < 0.42 + 0.26 * Math.max(0, p.y - 1.5) && p.y > 1.15; c.copy(C(f ? '#fbf7ee' : coat)); void u; void v; void n; }, id('mole'), 0.75);
  for (const s of [-1, 1]) bag.add(taperTube([V(s * 0.28, 1.35, 1.52), V(s * 0.72, 2.3, 1.55), V(s * 1.02, 3.3, 1.28), V(s * 0.75, 4.1, 0.95)], (k) => 0.12 + 0.24 * Math.sin(k * 2.6), 14, 7, 0.4), '#2b2436', id('mole'), 0.35);
  for (const y of [1.9, 2.6]) bag.add(egg(0, y, 1.6, 0.12, 0.12, 0.09, 1), gold, id('mole'), 0.2, 1); for (const s of [-1, 1]) bag.add(put(warp(ball(1, 2), (v) => { v.y *= 0.35 + 0.65 * Math.abs(v.x); }), s * 0.48, 3.85, 1.42, 0, 0, 0, [0.5, 0.46, 0.22]), '#ffffff', id('mole'), 0.6); bag.add(egg(0, 3.85, 1.52, 0.17, 0.2, 0.17, 1), '#ffffff', id('mole'), 0.6);
  for (const [n, s] of [['tailL', 1], ['tailR', -1]] as const) bag.add(grid(5, 10, (u, v, o) => { const w = lerp(1.05, 0.5, v); o.set(s * (0.1 + u * w) + s * 0.25 * v, -v * 3.3, -0.25 * Math.sin(v * 2.4) + 0.18 * Math.sin(u * 3)); }), (c, _u, v) => { c.copy(C(coat)).lerp(C('#3a3148'), v * 0.4); }, id(n), 0.6);
  bag.add(egg(0, 0, 0, 1.75, 1.62, 1.6, 5), fur, id('mhead'), 0.9);
  bag.add(taperTube([V(0, -0.25, 0.9), V(0, -0.12, 1.9), V(0, 0.18, 2.8), V(0, 0.42, 3.35)], (k) => lerp(1.12, 0.42, Math.pow(k, 0.8)), 14, 12), (c, _u, v, p, n) => { (fur as any)(c, 0, 0, p, n); c.lerp(C('#e9a7ae'), smooth01(v * 1.6 - 0.55)); }, id('mhead'), 0.85).add(egg(0, 0.5, 3.5, 0.52, 0.45, 0.42, 3), '#ff5d78', id('mhead'), 0.2);
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) bag.add(taperTube([V(s * 0.4, 0.1 + k * 0.08, 2.75), V(s * 1.2, 0.1 + k * 0.35, 2.8), V(s * 1.9, k * 0.65, 2.5)], (q) => 0.032 * (1 - q * 0.7), 5, 4), '#fff6e8', id('mhead'), 0.5);
  bag.add(warp(egg(0, 0, 0.75, 0.62, 0.3, 1.05, 2), (v) => { if (v.y > 0) v.y *= 0.25; }), (c, _u, _v, _p, n) => { c.copy(C(n.y > 0.5 ? '#a3203c' : '#6b5a77')); }, id('jaw'), 0.8);
  for (const s of [-1, 1]) { bag.add(egg(s * 0.72, 0, 0, 0.27, 0.3, 0.2, 2), '#0b080d', id('eyes'), 0.06).add(put(ball(0.1, 1), s * 0.72 + 0.09, 0.1, 0.17), '#ffffff', id('eyes'), 0.2, 0, 1); bag.add(put(new THREE.TorusGeometry(0.62, 0.075, 5, 20), s * 0.74, 0.62, 1.72, -0.1, s * 0.18, 0), gold, id('mhead'), 0.18, 1); bag.add(taperTube([V(s * 1.32, 0.68, 1.62), V(s * 1.7, 0.72, 0.9), V(s * 1.75, 0.6, 0.1)], () => 0.05, 7, 5), gold, id('mhead'), 0.18, 1);
    bag.add(taperTube([V(s * 0.3, 1.36, 1.35), V(s * 0.8, 1.62, 1.3), V(s * 1.3, 1.5, 1.05)], (k) => 0.17 * Math.sin(0.5 + k * 2.2), 8, 6), '#ffffff', id('hair'), 0.9); }
  bag.add(taperTube([V(-0.12, 0.62, 1.78), V(0, 0.72, 1.86), V(0.12, 0.62, 1.78)], () => 0.05, 5, 5), gold, id('mhead'), 0.18, 1);
  // hair of a genius: grows out sideways and up
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2) / 12, a = lerp(0.15, 2.5, k), z = -0.2 - 0.9 * Math.sin(k * 7) * 0.6, r = 1.5, L = 1.5 + 0.9 * Math.abs(Math.sin(i * 2.7)), x0 = s * Math.sin(a) * r, y0 = Math.cos(a) * r * 0.95; bag.add(taperTube([V(x0, y0, z), V(x0 * (1 + 0.22 * L) + s * 0.1, y0 * 1.12 + 0.35 * L, z - 0.2), V(x0 * (1 + 0.45 * L) + s * 0.3 * Math.sin(i), y0 * 1.05 + 0.42 * L, z - 0.1 + 0.3 * Math.sin(i * 1.7))], (q) => 0.34 * (1 - q) ** 0.7 + 0.03, 5, 4), (c, _u, v) => { c.copy(C('#cfc8d6')).lerp(C('#ffffff'), 0.3 + v * 0.7); }, id('hair'), 0.9); }
  // arms: sleeve, cuff, and the big pink spades moles have
  for (const [arm, fore, s] of [['armL', 'foreL', 1], ['armR', 'foreR', -1]] as const) {
    bag.add(taperTube([V(0, 0, 0), V(s * 0.75, 0, 0), V(s * 1.5, 0, 0)], (k) => 0.62 - 0.14 * k, 7, 9), coat, id(arm), 0.75); bag.add(taperTube([V(0, 0, 0), V(s * 0.7, 0, 0), V(s * 1.25, 0, 0)], (k) => 0.5 - 0.05 * k, 6, 9), coat, id(fore), 0.75).add(egg(0, 0, 0, 0.5, 0.5, 0.5, 2), coat, id(fore), 0.75).add(put(new THREE.CylinderGeometry(0.5, 0.52, 0.34, 12), s * 1.35, 0, 0, 0, 0, Math.PI / 2), '#ffffff', id(fore), 0.6).add(egg(s * 2.0, 0, 0.05, 0.72, 0.78, 0.4, 2), pink, id(fore), 0.55);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42; bag.add(taperTube([V(s * 2.2, Math.sin(a) * 0.5, 0.08), V(s * (2.35 + Math.cos(a) * 0.5), Math.sin(a) * 0.95, 0.16), V(s * (2.4 + Math.cos(a) * 0.95), Math.sin(a) * 1.25, 0.34)], (k) => 0.25 * (1 - 0.72 * k), 5, 5), (c, _u, v) => { c.copy(C(pink)).lerp(C('#fff3ea'), smooth01(v * 2.4 - 1)); }, id(fore), 0.45); }
  }
  bag.add(taperTube([V(-2.2, -0.75, 0.55), V(-2.2, 0.2, 0.6), V(-2.25, 2.6, 0.75), V(-2.3, 4.6, 0.95)], (k) => 0.11 * (1 - k * 0.55), 12, 6), '#fffaf0', id('foreR'), 0.4, 0, 0.35).add(egg(-2.2, -0.6, 0.55, 0.22, 0.42, 0.22, 1), '#b5713a', id('foreR'), 0.5);

  // --- a silver tray on a white glove, and the wine in the glass
  const tr = id('tray'); bag.add(lathe([[0.01, -0.1], [3.1, -0.08], [3.6, 0.1], [3.85, 0.42], [3.72, 0.46], [3.45, 0.2], [2.9, 0.06], [0.01, 0.05]], 26, 2), '#e4e9f2', tr, 0.13, 1); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; bag.add(put(ball(0.17, 0), Math.sin(a) * 3.8, 0.45, Math.cos(a) * 3.8), '#ffffff', tr, 0.13, 1); }
  { const W = '#fffdf8'; bag.add(egg(0, -0.95, 0.2, 1.55, 0.62, 1.4, 3), W, tr, 0.8); for (let i = 0; i < 4; i++) { const x = -1.15 + i * 0.76; bag.add(taperTube([V(x * 0.9, -0.95, 1.0), V(x * 1.05, -0.85, 2.0), V(x * 1.15, -0.4, 2.75)], (k) => 0.42 * (k > 0.85 ? Math.sqrt(Math.max(0, 1 - ((k - 0.85) / 0.15) ** 2)) : 1), 7, 7), W, tr, 0.8); } bag.add(taperTube([V(-1.3, -0.95, 0), V(-2.3, -0.8, 0.5), V(-2.9, -0.35, 1.0)], (k) => 0.44 * (k > 0.85 ? Math.sqrt(Math.max(0, 1 - ((k - 0.85) / 0.15) ** 2)) : 1), 9, 8), W, tr, 0.8);
    bag.add(taperTube([V(0.1, -1.0, -0.2), V(0.5, -2.0, -0.8), V(0.9, -3.3, -1.2)], (k) => 1.0 + 0.15 * k, 4, 12), W, tr, 0.8).add(put(new THREE.TorusGeometry(1.15, 0.2, 5, 16), 0.9, -3.3, -1.2, Math.PI / 2 - 0.25, 0.25, 0), W, tr, 0.8).add(egg(0.75, -3.0, -0.05, 0.2, 0.2, 0.12, 1), gold, tr, 0.2, 1); bag.add(taperTube([V(0.9, -3.4, -1.2), V(1.5, -5.6, -1.8), V(2.4, -8.0, -2.4)], (k) => 1.42 + 0.28 * k, 4, 14), (c, _u, v) => { c.copy(C(v < 0.1 ? '#ffffff' : '#241c2c')); }, tr, 0.7).add(egg(2.4, -8.0, -2.4, 1.7, 0.5, 1.7, 2), '#17121d', tr, 0.8); }
  const wi = id('wine'); bag.add(lathe([[0.01, 0.25], [1.05, 0.55], [1.85, 1.4], [2.1, 2.4], [2.06, 2.75], [0.01, 2.78]], 20, 2), (c, _u, _v, p, n) => { c.copy(C(n.y > 0.8 ? '#ff3a5e' : '#a00526')).multiplyScalar(0.8 + 0.12 * p.y); }, wi, 0.08, 0, 0.22);
  return bag.done();
}
/** Outline of the wine glass from its foot up: [radius, y]. The bowl starts at 3.6. */
const GLASS: [number, number][] = [[0.01, 0.12], [1.7, 0.1], [1.75, 0.2], [0.5, 0.42], [0.2, 0.9], [0.17, 2.3], [0.24, 3.2], [0.85, 3.7], [1.95, 4.7], [2.3, 6.0], [2.12, 7.4], [1.85, 8.5]];

/** One white ostrich feather, every barb a strip; root at 0, along +y, tip bends towards +z. */
function featherGeometry() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], kk: number[] = [], idx: number[] = [], c = new THREE.Color(), N = 33, L = 18; const q = (k: number, o: THREE.Vector3) => o.set(0.5 * Math.sin(k * 3), L * k * (1 - 0.06 * k * k), 2.6 * k ** 3), p = V(), p2 = V(), t = V();
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c.r, c.g, c.b); kk.push(k); };
  for (let i = 0; i <= N; i++) for (const s of [-1, 1]) { const k = i / N; q(k, p); q(Math.min(1, k + 0.02), p2); t.copy(p2).sub(p).normalize(); if (k >= 1) t.set(0, 1, 0.4).normalize(); const j = noise3(i * 1.9, s * 4, 1), len = 3.5 * (0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, 0.05 + 0.86 * k ** 0.8)) ** 0.8) * (1 + 0.25 * j), b = pos.length / 3;
    for (let e4 = 0; e4 <= 3; e4++) { const e = e4 / 3, w = 0.56 * (1 - 0.72 * e), out = len * (e - 0.15 * e * e), up = len * 0.75 * e; c.setScalar(lerp(0.30, 0.86, clamp01(e * 1.25)) * (0.84 + 0.22 * j)); c.g *= 0.985 - 0.02 * (1 - e); c.b *= 0.95 + 0.05 * e; if (k > 0.86) c.lerp(C('#ffd27a'), (k - 0.86) * 4 * e); for (const d of [-1, 1]) push(p.x + s * out, p.y + t.y * (up + d * w) - e * e * len * 0.22, p.z + t.z * (up + d * w) + 0.7 * Math.sin(e * 2.6) + 0.55 * j * e + 0.5 * e * e * len * 0.3, s * e * 0.32, 0.3, 0.85, k); if (e4) { const x = b + (e4 - 1) * 2; if (s > 0) idx.push(x, x + 2, x + 1, x + 1, x + 2, x + 3); else idx.push(x, x + 1, x + 2, x + 2, x + 1, x + 3); } } }
  const b = pos.length / 3; for (let i = 0; i <= 12; i++) { const k = i / 12; q(k, p); c.set('#ffe9c4'); for (const d of [-1, 1]) push(p.x + d * 0.17 * (1 - 0.8 * k), p.y, p.z + 0.35, 0, 0.2, 1, k); if (i) { const x = b + (i - 1) * 2; idx.push(x, x + 1, x + 2, x + 2, x + 1, x + 3); } }
  const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('color', f(col, 3)); g.setAttribute('aK', f(kk, 1)); g.setIndex(idx); return g;
}
/** A rose with stem and two leaves; the flower looks along +y. */
function roseGeometry() {
  const bag = new Bag(); for (let r = 0; r < 4; r++) { const n = [3, 4, 5, 5][r], R = [0.35, 0.75, 1.15, 1.55][r], H = [1.7, 1.65, 1.4, 1.05][r]; for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU + r * 0.7, wd = (TAU / n) * 0.72; bag.add(grid(3, 3, (u, v, o) => { const a = a0 + (u - 0.5) * 2 * wd, k = v, rr = R * (0.35 + 0.65 * Math.sin(k * 1.7)) * (r < 2 ? 1 - (0.75 - 0.35 * r) * k ** 3 : 1) + 0.35 * k * k * (r / 3) - 0.1 * (u - 0.5) ** 2; o.set(Math.sin(a) * rr, k * H - (u - 0.5) ** 2 * 1.1 * k - (r === 3 ? 0.25 * k * k : 0), Math.cos(a) * rr); }), (c, _u, v) => { c.copy(C('#4a000c')).lerp(C(r < 2 ? '#c80a22' : '#ff2a3c'), v ** 1.4 * (0.8 + r * 0.06)); }, 0, 0.6); } }
  bag.add(egg(0, 1.05, 0, 0.42, 0.75, 0.42, 1), '#a00618', 0, 0.6);
  bag.add(taperTube([V(0, 0.1, 0), V(0.1, -2.2, 0), V(-0.15, -4.6, 0.1)], () => 0.12, 6, 5), '#2f7a2c', 0, 0.7); for (const s of [-1, 1]) bag.add(grid(2, 4, (u, v, o) => { const w = 0.55 * Math.sin(v * 3.0 + 0.1); o.set(s * v * 1.7, -1.9 - (s > 0 ? 0.8 : 0) + v * 0.7, (u - 0.5) * 2 * w); }), '#3f9a3a', 0, 0.6); return bag.done();
}
/** A white glove, fingers up, palm towards +x. */
function gloveGeometry() {
  const bag = new Bag(), W = '#fffdf6', cap = (r: number) => (k: number) => r * (k > 0.82 ? Math.sqrt(Math.max(0, 1 - ((k - 0.82) / 0.18) ** 2)) : 1); bag.add(egg(0, 0, 0, 0.5, 1.05, 1.0, 2), W, 0, 0.75); for (let i = 0; i < 4; i++) { const z = -0.72 + i * 0.48, h = [1.6, 1.95, 1.9, 1.5][i]; bag.add(taperTube([V(0, 0.4, z * 0.9), V(0.06, 0.6 + h * 0.5, z * 1.15), V(0.2, 0.75 + h * 0.85, z * 1.3)], cap(0.3), 6, 5), W, 0, 0.75); }
  bag.add(taperTube([V(0.1, -0.4, 0.7), V(0.35, 0.1, 1.4), V(0.55, 0.65, 1.7)], cap(0.31), 5, 5), W, 0, 0.75).add(taperTube([V(0, -0.7, 0), V(0, -1.6, 0), V(0, -2.4, 0)], (k) => 0.72 + 0.12 * k, 2, 8), W, 0, 0.75).add(put(new THREE.TorusGeometry(0.86, 0.17, 4, 10), 0, -2.3, 0, Math.PI / 2), W, 0, 0.75).add(taperTube([V(0, -2.4, 0), V(0, -4.4, 0), V(0, -7.0, 0)], () => 1.02, 2, 8), '#1d1522', 0, 0.8); return bag.done();
}

const def: VibeDef = {
  id: 'opera',
  colors: ['#a3121f', '#ffd27a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const J = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<Name, THREE.Group>, root = new THREE.Group(), joints = NAMES.map((n) => J[n]); root.add(J.still, J.pod, J.tray, J.neck); J.pod.add(J.mole); J.mole.add(J.mhead, J.armL, J.armR, J.tailL, J.tailR); J.mhead.add(J.hair, J.jaw, J.eyes); J.armL.add(J.foreL); J.armR.add(J.foreR); J.tray.add(J.wine);
    J.mhead.position.set(0, 5.15, 0.35); J.jaw.position.set(0, -0.72, 1.15); J.eyes.position.set(0, 0.6, 1.52); J.armL.position.set(1.35, 3.6, 0); J.armR.position.set(-1.35, 3.6, 0); J.foreL.position.set(1.5, 0, 0); J.foreR.position.set(-1.5, 0, 0); J.tailL.position.set(0.15, 1.9, -1.35); J.tailR.position.set(-0.15, 1.9, -1.35); J.wine.position.set(0, 3.55, 0);
    const parts = new THREE.Mesh(keep('parts', partsGeometry), rig(joints, { envMapIntensity: 1.5 }, 'op', 'outgoingLight+=diffuseColor.rgb*vRM.y*0.05;')); parts.frustumCulled = false; head.add(parts);
    const spark = { value: 0 }, clock = { value: 0 }, gems = new THREE.Mesh(keep('gems', gemsGeometry), patch(rig(joints, { flatShading: true, envMapIntensity: 2.4 }, 'gem', 'float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),1.5); float tw=pow(max(0.0,sin(dot(normal,vec3(17.0,23.0,9.0))+uT*2.2)),14.0); outgoingLight=outgoingLight*1.05+diffuseColor.rgb*0.35+mix(diffuseColor.rgb,vec3(1.0),0.55)*fr*0.6+vec3(1.0,0.95,0.85)*tw*(0.7+uSpark*1.6);'), 'gemT', (s) => { s.uniforms.uT = clock; s.uniforms.uSpark = spark; s.fragmentShader = 'uniform float uT,uSpark;\n' + s.fragmentShader; })); gems.frustumCulled = false; head.add(gems);
    const glassG = keep('glass', () => { const bag = new Bag(); bag.add(lathe(GLASS, 22, 3), '#eaf6ff', id('tray'), 0.03); return bag.done(); }), glass = new THREE.Mesh(glassG, rig(joints, { transparent: true, opacity: 0.10, depthWrite: false, envMapIntensity: 2.2 }, 'glass', 'float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.0); diffuseColor.a=clamp(diffuseColor.a+fr*0.75+luminance(totalSpecular)*0.9,0.0,1.0);')); glass.frustumCulled = false; glass.renderOrder = 20; head.add(glass);

    // --- feather fan behind the head
    const FANS = 15, wind = { uT: clock, uSway: { value: 0 }, uPuff: { value: 0 } }, fanM = patch(mat.std({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.55 }), 'fan', (s) => { Object.assign(s.uniforms, wind); s.vertexShader = 'attribute float aK; uniform float uT,uSway,uPuff; varying float vK,vLay;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float gi=float(gl_InstanceID); float l=aK*aK; transformed.x+=(sin(uT*1.7+gi*1.3+aK*3.0)*0.55+uSway*5.0)*l; transformed.z+=(cos(uT*1.4+gi*0.9+aK*2.0)*0.5+uPuff*2.0)*l; vK=aK; vLay=mod(gi,2.0)>0.5?0.72:1.0;'); s.fragmentShader = 'varying float vK,vLay;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=outgoingLight*0.80+diffuseColor.rgb*vec3(0.13,0.115,0.11); outgoingLight*=vLay; outgoingLight*=0.5+0.5*smoothstep(0.02,0.45,vK);\n#include <opaque_fragment>'); });
    const fan = new THREE.InstancedMesh(keep('feather', featherGeometry), fanM, FANS); fan.frustumCulled = false; torso.add(fan);

    // --- roses, shards, clapping gloves
    const ROSES = 8, roses = new THREE.InstancedMesh(keep('rose', roseGeometry), mat.std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.7 }), ROSES); roses.frustumCulled = false; air.add(roses);
    const SH = 34, shardG = new THREE.BufferGeometry(); shardG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.9, 0, -0.55, -0.5, 0.08, 0.6, -0.35, -0.05, 0, 0.9, 0, 0.6, -0.35, -0.05, -0.1, -0.2, 0.22], 3)); shardG.computeVertexNormals();
    const shards = new THREE.InstancedMesh(shardG, mat.std({ color: '#f2fbff', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.8, side: THREE.DoubleSide, envMapIntensity: 3, emissive: '#5a6a78', emissiveIntensity: 0.5, flatShading: true, depthWrite: false }), SH); shards.frustumCulled = false; shards.renderOrder = 22; air.add(shards);
    const HANDS = 5, hands = new THREE.InstancedMesh(keep('glove', gloveGeometry), mat.std({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.8 }), HANDS * 2); hands.frustumCulled = false; hands.renderOrder = 30; air.add(hands);

    // --- notes, petals, wine, glitter
    const sheet = canvasTexture(512, 128, (c) => { const cell = (i: number, fn: () => void) => { c.save(); c.translate(i * 128 + 64, 64); fn(); c.restore(); };
      cell(0, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 7 : 58; c.lineTo(Math.sin(a) * r, Math.cos(a) * r); } c.fill(); });
      cell(1, () => { const g = c.createLinearGradient(0, -50, 0, 50); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#a8a8a8'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 54); c.bezierCurveTo(-56, 20, -44, -46, -8, -44); c.quadraticCurveTo(0, -34, 10, -46); c.bezierCurveTo(48, -40, 52, 22, 0, 54); c.fill(); });
      cell(2, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -56); c.bezierCurveTo(10, -20, 34, 0, 34, 22); c.arc(0, 22, 34, 0, Math.PI); c.bezierCurveTo(-34, 0, -10, -20, 0, -56); c.fill(); });
      cell(3, () => { c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 8; c.beginPath(); c.ellipse(-26, 38, 19, 14, -0.4, 0, TAU); c.fill(); c.beginPath(); c.ellipse(30, 26, 19, 14, -0.4, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-10, 36); c.lineTo(-10, -38); c.moveTo(46, 24); c.lineTo(46, -50); c.stroke(); c.lineWidth = 17; c.beginPath(); c.moveTo(-14, -36); c.lineTo(50, -50); c.stroke(); }); });
    const bits = new Particles({ max: 150, map: sheet, cols: 4, fadeIn: 0.08, fadeOut: 0.4, renderOrder: 54 }); air.add(bits.mesh);

    // --- stage make-up: gold on the lids, a fine line, warm cheeks, red lips, three stones by each eye
    const paint = new FacePaint(`uniform float uTight; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=luma(skin), inn=smoothstep(0.47,0.30,length((uv-vec2(0.5,0.48))*vec2(1.0,1.05))); col+=inn*vec3(0.30,0.16,0.07)*smoothstep(0.1,0.9,n.y*0.7+n.z*0.3)*l*amount*(0.22+0.35*uTight); float g=step(0.97,make.a)*step(0.86,make.r)*step(0.7,make.b); float tw=pow(0.5+0.5*sin(uTime*3.1+floor(uv.x*70.0)*2.1+floor(uv.y*70.0)*1.3),4.0); col+=g*tw*0.7*amount; return col; }`, { uTight: { value: 0 } }); paint.shadeTop(0.07, 0.55);
    { const m = paint.make; m.lineCap = m.lineJoin = 'round'; for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) { const pts = e.map((i) => paint.at(i)), up = pts.slice(0, 9), out = pts[0], inn = pts[8];
        m.save(); m.filter = 'blur(6px)'; const g = m.createLinearGradient(inn[0], 0, out[0] + s * 40, 0); g.addColorStop(0, 'rgba(255,196,96,0.75)'); g.addColorStop(0.55, 'rgba(214,96,52,0.68)'); g.addColorStop(1, 'rgba(128,10,34,0.7)'); m.fillStyle = g; m.beginPath(); m.moveTo(inn[0], inn[1] - 2); for (const p of [...up].reverse()) m.lineTo(p[0], p[1] - 27); m.quadraticCurveTo(out[0] + s * 26, out[1] - 30, out[0] + s * 46, out[1] - 34); m.quadraticCurveTo(out[0] + s * 24, out[1] - 4, out[0], out[1]); for (const p of up) m.lineTo(p[0], p[1] - 2); m.closePath(); m.fill(); m.restore();
        m.fillStyle = 'rgba(28,8,14,0.92)'; m.beginPath(); m.moveTo(inn[0], inn[1]); for (const p of [...up].reverse()) m.lineTo(p[0], p[1] - 4.5); m.quadraticCurveTo(out[0] + s * 16, out[1] - 9, out[0] + s * 34, out[1] - 24); m.quadraticCurveTo(out[0] + s * 18, out[1] - 1, out[0], out[1] + 1); for (const p of up) m.lineTo(p[0], p[1] + 0.5); m.closePath(); m.fill();
        for (const [dx, dy, r] of [[44, 2, 7.5], [60, -13, 6], [40, 21, 5.5]]) { const x = out[0] + s * dx, y = out[1] + dy; m.fillStyle = 'rgba(120,70,20,0.9)'; m.beginPath(); m.arc(x, y + 1, r + 2, 0, TAU); m.fill(); m.fillStyle = '#fff4ff'; m.beginPath(); for (let i = 0; i < 6; i++) m.lineTo(x + Math.sin((i / 6) * TAU) * r, y + Math.cos((i / 6) * TAU) * r); m.fill(); m.fillStyle = 'rgba(150,180,220,0.85)'; m.beginPath(); m.moveTo(x, y); m.lineTo(x + r * 0.86, y + r * 0.5); m.lineTo(x, y + r); m.lineTo(x - r * 0.86, y + r * 0.5); m.fill(); } }
      for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 26, y - 40, 62, 40, s * -0.4, 0, TAU); paint.soft(m, p, 'rgba(226,40,58,0.16)', 26); } paint.soft(m, paint.path(LIPS, { grow: 1.0 }), 'rgba(190,8,30,0.42)', 4); }

    // --- the house: velvet curtains, gold fringe and tassels, the light, the audience in the dark
    const U = { uOpen: { value: 0 }, uIn: { value: 0 }, uTight: { value: 0 }, uGlit: { value: 0 }, uShake: { value: 0 } }; paint.material.uniforms.uTight = U.uTight;
    const house = new Overlay(`vec3 cc=vec3(0.0); float aa=0.0; float kx=min(1.0,0.5625/uAspect); float side=min(uv.x,1.0-uv.x), y=uv.y, yv=1.0-uv.y; float sg=uv.x<0.5?0.0:7.3, near=smoothstep(0.060,0.098,uFaceR); vec3 GOLD=vec3(1.0,0.74,0.30);
      // light: dark house, a warm cone on the singer
      vec2 q=(p-vec2(0.0,0.02))/vec2(1.0,1.22)/uFaceR; float rad=mix(2.5,1.55,uTight); float dk=smoothstep(rad,rad+mix(2.2,0.9,uTight),length(q))*mix(0.42,0.80,uTight)*uIn*mix(0.55,1.0,near); lay(cc,aa,vec3(0.035,0.005,0.02),dk);
      vec2 src=vec2(-0.05*uAspect,1.12-uFace.y); vec2 dir=normalize(p-src), tof=normalize(vec2(0.0,-0.02)-src); float cone=smoothstep(cos(0.24-0.05*uTight),cos(0.10),dot(dir,tof)); lay(cc,aa,vec3(1.0,0.88,0.66),uIn*cone*(0.045+0.07*uTight)*smoothstep(0.0,0.5,1.0-length(q)*0.12));
      // audience: two rows of heads, opera glasses that catch the light
      for(int r=0;r<2;r++){ float fr=float(r), n=5.0-fr*0.6, w1=0.5625/n; float hx=uv.x*uAspect/0.5625*n+fr*0.5+0.13; float c=floor(hx), h=hash21(vec2(c,fr+3.0)), h2=fract(h*7.31), cy=mix(0.058,0.020,fr)+0.012*h+0.003*uBeat*step(0.5,h); vec2 d=vec2((fract(hx)-0.5)*w1+0.012*(h2-0.5),y-cy);
        float bd=length(d*vec2(1.0,0.84))-0.0255; bd=smin(bd,length((d+vec2(0.0,0.058))*vec2(0.62,1.0))-0.031,0.012); float hat=h2<0.27?length(d-vec2(0.0,0.036))-0.0125:h2<0.50?max(abs(d.x)-0.0215,abs(d.y-0.036)-0.024):h2<0.74?length(d-vec2(0.0,0.008))-0.034+0.0022*sin(atan(d.x,d.y)*13.0):length((d-vec2(0.004,0.034))*vec2(1.0,0.60))-0.0185; bd=min(bd,hat); if(h2>=0.27&&h2<0.50) bd=min(bd,max(abs(d.x)-0.034,abs(d.y-0.016)-0.0032));
        float m=smoothstep(0.0012,-0.0012,bd)*smoothstep(0.0,0.4,uIn); vec3 hc=mix(vec3(0.045,0.008,0.022)*(1.0+fr),vec3(0.62,0.22,0.12),smoothstep(-0.0045,0.0005,bd)*0.75*smoothstep(-0.02,0.015,d.y)); lay(cc,aa,hc,m*0.98);
        if(h>0.38){ vec2 g=vec2(d.x-0.036,d.y-0.034-0.006*sin(uTime*1.3+h*9.0)); float ca=cos(0.25*(h2-0.5)),sa=sin(0.25*(h2-0.5)); g=mat2(ca,sa,-sa,ca)*g; vec2 g2=vec2(abs(g.x)-0.0105,g.y); float lens=length(g2), st=max(abs(g.x-0.019)-0.0013,max(g.y,-g.y-0.045)); float tw=pow(0.5+0.5*sin(uTime*(2.0+3.0*h)+h*40.0),6.0)*(0.30+uGlit), k2=smoothstep(0.0,0.4,uIn); float br2=max(abs(g.x)-0.006,abs(g.y)-0.0018); lay(cc,aa,GOLD*0.75,smoothstep(0.0008,-0.0008,min(min(lens-0.0100,st),br2))*k2); lay(cc,aa,mix(vec3(0.16,0.06,0.09),vec3(1.0,0.97,0.86),clamp(tw,0.0,1.0)),smoothstep(0.0078,0.0066,lens)*k2); float gl=(exp(-lens*lens*5000.0)+0.5*exp(-abs(g2.x)*420.0-abs(g2.y)*60.0))*tw*0.9*k2; cc+=GOLD*gl; aa=max(aa,min(1.0,gl)); } }
      // side curtains; narrower when the face is far away or several people share the picture
      float hang=smoothstep(0.36,1.0,y), low=smoothstep(0.36,0.0,y); float rest=kx*(0.058+0.095*pow(hang,1.5)+0.030*low)*mix(0.55,1.0,near); float W=mix(0.53,rest,uOpen); W+=0.004*sin(y*9.0+uTime*1.1+sg)*uOpen+uShake*0.004*sin(uTime*40.0+y*20.0); W=mix(-0.03,W,uIn);
      float sx=side/max(W,0.001); float gather=1.0-0.35*exp(-pow((y-0.36)/0.05,2.0))*uOpen; float fo=sx*gather*mix(9.0,4.6,uOpen); float ph=fo*6.2832+0.9*sin(y*4.0+sg)+0.35*sin(y*13.0+fo*2.0+sg); float sh=0.5+0.5*sin(ph); float nap=noise(vec2(uv.x*uAspect,y)*240.0)*0.10; vec3 vel=mix(vec3(0.085,0.0,0.012),vec3(0.56,0.018,0.050),smoothstep(0.05,0.85,sh))+vec3(0.55,0.10,0.09)*pow(sh,7.0)*0.7; vel*=0.92+nap; vel*=mix(1.0,0.66,smoothstep(0.55,0.0,y))*(0.75+0.25*smoothstep(1.0,0.6,sx)+0.25*smoothstep(0.7,1.0,sx));
      float px=1.2/uRes_.y; float in1=smoothstep(px,-px,(side-W)); float shd=smoothstep(0.045*kx,0.0,side-W)*(1.0-in1)*0.5*step(0.0,W); lay(cc,aa,vec3(0.02,0.0,0.01),shd); lay(cc,aa,vel,in1);
      float br=(W-side); float braid=smoothstep(0.013*kx,0.012*kx,br)*step(0.0,br); lay(cc,aa,GOLD*(0.55+0.45*sin((y*1.0+br*2.0)*620.0))*(0.7+0.4*sh),braid*in1);
      // cord and tassel at the gathering
      float cy=0.36+0.10*(side/kx-0.03)*0.6; float cord=smoothstep(0.0075,0.0062,abs(y-cy))*step(side,W+0.004)*uOpen*smoothstep(0.6,1.0,uIn); lay(cc,aa,GOLD*(0.55+0.45*sin((uv.x*uAspect+y)*520.0)),cord); vec2 tq=vec2((side-0.040*kx)*uAspect,y-(cy-0.030)); lay(cc,aa,tassel(tq,1.0),tasselA(tq,1.0)*uOpen*smoothstep(0.7,1.0,uIn));
      // valance in four swags with a fringe
      float cell=uv.x*4.0, fc=fract(cell), sag=sin(fc*3.14159); float V0=(0.026+0.036*pow(sag,0.8))*mix(0.2,1.0,uIn)-0.05*(1.0-smoothstep(0.0,0.6,uIn)); float vs=yv/max(V0,0.001); float fold=0.5+0.5*sin(vs*15.0-1.2*sag+0.7*sin(fc*6.2832)); vec3 vv=mix(vec3(0.11,0.0,0.014),vec3(0.62,0.022,0.055),smoothstep(0.1,0.9,fold))+vec3(0.55,0.12,0.09)*pow(fold,8.0)*0.6; vv*=(0.92+nap)*(0.55+0.45*pow(sag,0.6)); float inV=smoothstep(px,-px,yv-V0); lay(cc,aa,vec3(0.02,0.0,0.01),smoothstep(0.030,0.0,yv-V0-0.010)*(1.0-inV)*0.45*uIn);
      float fr2=0.010+0.0025*sin(uv.x*uAspect*900.0); float inF=step(V0,yv)*smoothstep(px,-px,yv-V0-fr2)*uIn; lay(cc,aa,GOLD*(0.40+0.60*(0.5+0.5*sin(uv.x*uAspect*900.0))),inF); lay(cc,aa,vv,inV*step(0.001,V0)); lay(cc,aa,GOLD*0.95,smoothstep(0.0022,0.0014,abs(yv-V0+0.001))*uIn);
      vec2 tv=vec2((fract(cell+0.5)-0.5)*0.25*uAspect,-(yv-0.026)); lay(cc,aa,tassel(tv,0.8),tasselA(tv,0.8)*smoothstep(0.6,1.0,uIn));
      a=aa; col=cc/max(aa,0.0001);`, { uniforms: { ...U, uRes_: paint.material.uniforms.uRes }, head: `uniform float uOpen,uIn,uTight,uGlit,uShake; uniform vec2 uRes_; float smin(float a,float b,float k){ float h=clamp(0.5+0.5*(b-a)/k,0.0,1.0); return mix(b,a,h)-k*h*(1.0-h); } void lay(inout vec3 c, inout float a, vec3 n, float k){ k=clamp(k,0.0,1.0); c=mix(c,n,k); a=a+k*(1.0-a); }
      float tasselA(vec2 q, float s){ q/=s; float kn=length((q-vec2(0.0,0.004))*vec2(1.0,0.9))-0.0072; float sk=max(abs(q.x)-(0.0056+0.10*clamp(-q.y,0.0,0.034)),max(q.y,-0.034-q.y+0.0015*sin(q.x*1500.0))); return smoothstep(0.0009,-0.0009,min(kn,sk)); }
      vec3 tassel(vec2 q, float s){ q/=s; float st=0.5+0.5*sin(q.x*1500.0/(1.0+14.0*clamp(-q.y,0.0,0.034))); float band=step(abs(q.y+0.004),0.0018); return vec3(1.0,0.72,0.27)*mix(0.45+0.6*st,1.1,band)*(1.0-0.45*smoothstep(0.003,0.010,abs(q.x))); }` });

    // --- life
    const lean = new Wobble(1.6, 0.25, 0.8), lag = new Wobble(1.4, 0.2, 1.3), hopS = new Spring(0, 3.6, 0.3), bowS = new Spring(0, 2.0, 0.5), trayS = new Spring(0, 2.4, 0.55), crownS = new Spring(0, 4, 0.25), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), P = V(), S = V(), Qt = new THREE.Quaternion(), E = new THREE.Euler();
    const fl = Array.from({ length: SH }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, wx: 0, wy: 0, s: 0, age: 9 })), thrown = Array.from({ length: ROSES }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, wx: 0, wz: 0, age: 9, at: 0, r: 0 }));
    let was = 0, high = 0, cheer = 0, gone = -1, trayX = 13.2, spin = 0, swap = 0, tap = 0;
    const throwRose = (i: number, wait: number) => { const o = thrown[i], s = i % 2 ? 1 : -1; o.age = -wait; o.x = s * (13 + rnd() * 9); o.y = -30 - rnd() * 4; o.z = rnd() < 0.35 ? 9 : -4 + rnd() * 4; o.vx = -s * (2 + rnd() * 5); o.vy = 57 + rnd() * 12; o.wx = -3 + rnd() * 6; o.wz = s * (3 + rnd() * 5); o.r = 0.85 + rnd() * 0.35; o.at = rnd() * 6; };
    return {
      head, torso, air, paint, overlays: [house],
      grade: { exposure: 0.9, contrast: 1.14, saturation: 1.0, shadows: '#22060f', highlights: '#ffe3b8', toning: 0.28, vignette: 0.5, vignetteColor: '#0c0206', bloom: 0.2 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal <= 0.001 || t < was) { high = cheer = spin = swap = tap = 0; gone = -1; hopS.x = hopS.v = bowS.x = bowS.v = trayS.x = trayS.v = crownS.x = crownS.v = 0; for (const o of fl) o.age = 9; for (const o of thrown) o.age = 9; bits.list.length = 0; } was = t;
        lean.step(f, dt); lag.step(f, dt); clock.value = t; const sing = x.mouthOpen > 0.38;
        if (f.on.mouthOpen && reveal > 0.6) { hopS.kick(14); crownS.kick(8); for (let i = 0; i < ROSES; i++) if (thrown[i].age > 2.2) throwRose(i, 0.1 + i * 0.13); }
        high = sing ? Math.min(1, high + dt / 1.3) : damp(high, 0, 2.4, dt); if (sing) cheer = Math.max(cheer, high > 0.45 ? 2.2 : 0); else cheer -= dt; const clap = clamp01(Math.max(sing ? 0 : cheer, x.smile > 0.35 ? 1 : 0)), wild = clamp01((sing ? 0.35 : 0) + high * 0.75);

        // curtain: it falls, waits a moment, and opens on the star
        U.uIn.value = smooth01(reveal / 0.2); U.uOpen.value = smooth01((reveal - 0.3) / 0.6); U.uTight.value = damp(U.uTight.value, sing ? 0.3 + 0.7 * high : 0, 4, dt); U.uGlit.value = damp(U.uGlit.value, sing ? 1 : 0.25 * clap, 6, dt); U.uShake.value = high * (sing ? 1 : 0); spark.value = 0.4 * beat.pulse + high + x.wink;
        const on = reveal > 0.27; parts.visible = gems.visible = on;
        const pt = pop(reveal, 0.36, 0.4, 1.5), cr = crownS.step(0, dt); J.still.scale.setScalar(pt); J.still.position.set(0, 9 * (1 - pt) * 0.6 + 0.10 * cr, 0); J.still.rotation.set(0.02 + lean.rx * 0.02, 0, 0.012 * Math.sin(beat.pos * Math.PI) + lean.rz * 0.02);

        // the maestro
        const pp = pop(reveal, 0.5, 0.35, 1.6), pm = pop(reveal, 0.62, 0.34, 1.9), b = beat.pos, bow = clamp01(bowS.step(x.smile > 0.42 && !sing ? 1 : 0, dt)), hop = Math.max(0, hopS.step(0, dt)) + wild * 0.55 * Math.abs(Math.sin(b * Math.PI)), cross = clamp01(x.browDown * 1.3 - 0.2) * (sing ? 0 : 1); tap = damp(tap, cross, 8, dt);
        J.pod.position.set(0, 14.3, -2.4); J.pod.scale.setScalar(pp); J.pod.rotation.set(-f.pitch * 0.25 + lean.rx * 0.1, -f.yaw * 0.35, -f.roll * 0.3 + lean.rz * 0.1);
        if (high > 0.92 && sing) spin += dt * 11; else { const r = Math.round(spin / TAU) * TAU; spin = damp(spin, r, 7, dt); if (Math.abs(spin - r) < 0.01) spin = 0; }
        J.mole.position.set(0.25 * Math.sin(b * Math.PI) * (1 + wild), 1.62 + hop * 0.42, 0.1); J.mole.scale.set(pm * (1 + 0.03 * beat.pulse), pm * (1 - 0.04 * beat.pulse + 0.06 * wild), pm); J.mole.rotation.set(0.62 * bow - 0.16 * wild + 0.10 * tap, spin + 0.22 * Math.sin(b * Math.PI * 0.5) * (1 - bow), 0.07 * Math.sin(b * Math.PI) * (1 + 1.4 * wild));
        J.mhead.rotation.set(-0.12 - 0.38 * wild + 0.35 * bow + 0.10 * Math.sin(b * TAU) + 0.22 * tap, 0.30 * Math.sin(b * Math.PI * 0.5) * (1 - 0.6 * wild), 0.12 * Math.sin(b * Math.PI) * (1 + wild)); J.jaw.rotation.x = 0.05 + 0.65 * clamp01(x.mouthOpen * 1.15); J.hair.scale.set(1 + 0.16 * wild + 0.02 * beat.pulse, 1 + 0.55 * wild + 0.05 * beat.pulse, 1 + 0.1 * wild); J.hair.rotation.x = 0.05 * Math.sin(t * 29) * wild;
        J.eyes.scale.set(1 + 0.2 * x.browUp, Math.max(0.1, (1 + 0.4 * clamp01(x.browUp + x.eyesWide)) * (1 - Math.max(x.blinkL, x.blinkR, 0.85 * bow))), 1); const td = 0.25 + 0.9 * wild + 0.35 * bow; J.tailL.rotation.set(-td * 0.8 - 0.1 * Math.sin(b * TAU), 0, 0.12 + 0.5 * wild); J.tailR.rotation.set(-td * 0.8 + 0.1 * Math.sin(b * TAU), 0, -0.12 - 0.5 * wild);
        const A = lerp(0.62, 1.25, wild), jit = wild * 0.22 * Math.sin(t * 31), up = -Math.cos(b * TAU), tk = tap * 0.5 * Math.max(0, Math.sin(t * 19));
        J.armR.rotation.set(0, 0.35 * Math.sin(b * Math.PI), -(0.05 + A * (0.40 + 0.42 * up) + 0.5 * wild) * (1 - bow) + 0.75 * bow + jit); J.foreR.rotation.set(0, -0.35 - 0.5 * tap + 1.1 * bow * -1, -(0.45 + 0.42 * A * Math.sin(b * TAU - 0.7) + 0.35 * wild) * (1 - bow) + tk);
        const sl = -Math.cos(b * Math.PI); J.armL.rotation.set(0, -0.3 * Math.sin(b * Math.PI * 0.5), (0.0 + A * (0.36 + 0.40 * sl) + 0.55 * wild) * (1 - bow) + 0.25 * bow + jit); J.foreL.rotation.set(0, 0.35, (0.55 + 0.35 * A * Math.sin(b * Math.PI - 0.7) + 0.3 * wild) * (1 - 0.7 * bow));

        // the glass: trembles, trembles more, and that was the glass
        if (gone < 0 && high > 0.36 && sing && reveal > 0.9) { gone = 0; hopS.kick(8); P.set(trayX, 5.2, 3.2).applyQuaternion(f.quat); for (const o of fl) { const a = rnd() * TAU, u = rnd() * 2 - 1, v = 14 + rnd() * 30, q = Math.sqrt(1 - u * u); o.x = P.x + Math.cos(a) * q * 1.6; o.y = P.y + u * 3; o.z = P.z + Math.sin(a) * q * 1.4; o.vx = Math.cos(a) * q * v + 5; o.vy = u * v * 0.7 + 13; o.vz = Math.sin(a) * q * v * 0.4; o.rx = rnd() * 6; o.ry = rnd() * 6; o.wx = rnd() * 16 - 8; o.wy = rnd() * 16 - 8; o.s = 0.8 + rnd() * 1.1; o.age = 0; }
          for (let i = 0; i < 26 * detail; i++) { const a = rnd() * TAU, v = 8 + rnd() * 20; bits.emit({ x: P.x, y: P.y - 1 + rnd() * 2, z: P.z, vx: Math.cos(a) * v + 3, vy: Math.sin(a) * v * 0.6 + 14, vz: rnd() * 6, gravity: 70, life: 0.8 + rnd() * 0.5, s0: 0.8 + rnd() * 0.9, s1: 0.6, rot: rnd() * 6, r: 0.72, g: 0.02, b: 0.14, frame: 2 }); } for (let i = 0; i < 10; i++) bits.emit({ x: P.x + rnd() * 6 - 3, y: P.y + rnd() * 6 - 3, z: P.z + 2, life: 0.35 + rnd() * 0.4, s0: 1, s1: 6 + rnd() * 4, rot: rnd() * 3, r: 1, g: 0.97, b: 0.9, frame: 0 }); }
        if (gone >= 0) { gone += dt; if (gone > 1.5 && gone < 2.3) swap = 1; else swap = 0; if (gone > 2.3) gone = -1; } const dip = trayS.step(swap, dt), pg = pop(reveal, 0.68, 0.32, 1.4), sh = gone < 0 ? (sing ? 0.35 + high * 2.4 : high * 0.6) : 0; glass.visible = on && gone < 0;
        const hu = house.material.uniforms, R = Math.max(0.03, hu.uFaceR.value), cm = 10 / R, seen = house.mesh.visible && house.mesh.parent; trayX = damp(trayX, seen ? Math.max(10.8, Math.min(13.2, (0.915 - hu.uFace.value.x) * hu.uAspect.value * cm - 2.6)) : 13.2, 3, dt); // stays inside the curtain when the face is close
        J.tray.position.set(trayX, -0.2 - 20 * (1 - Math.min(1, pg)) - dip * 24 + 0.35 * Math.sin(t * 1.4) + 0.25 * beat.pulse, 3.2); J.tray.scale.setScalar(Math.max(0.0001, Math.min(1.05, pg) * 0.92)); J.tray.rotation.set(-f.pitch * 0.6 + lag.rx * 0.3 + sh * 0.030 * Math.sin(t * 63), -0.12 - f.yaw * 0.3, -f.roll * 0.7 + lag.rz * 0.35 + sh * 0.045 * Math.sin(t * 71)); J.wine.scale.set(gone < 0 ? 1 : 0.0001, gone < 0 ? 1 : 0.0001, gone < 0 ? 1 : 0.0001); J.wine.rotation.set(-lag.rx * 0.5, 0, -lag.rz * 0.5 + sh * 0.08 * Math.sin(t * 57));
        { M.copy(f.matrix).invert(); const par = torso.parent; if (par) M.multiply(M2.compose(par.position, par.quaternion, S.set(1, 1, 1))); M.decompose(J.neck.position, J.neck.quaternion, S); const pn = pop(reveal, 0.42, 0.4, 1.2); J.neck.scale.setScalar(pn); J.neck.position.y -= 12 * (1 - pn); }
        root.updateMatrixWorld(true);
        shards.visible = false; for (let i = 0; i < SH; i++) { const o = fl[i]; if (o.age < 1.5) { shards.visible = true; o.age += dt; o.vy -= 58 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.wx * dt; o.ry += o.wy * dt; } M.compose(P.set(o.x, o.y, o.z), Qt.setFromEuler(E.set(o.rx, o.ry, 0)), S.setScalar(o.age < 1.5 ? o.s * (1 - Math.max(0, o.age - 1.1) / 0.4) : 0.0001)); shards.setMatrixAt(i, M); } shards.instanceMatrix.needsUpdate = true;

        // feathers open like a peacock's tail
        const pf = pop(reveal, 0.4, 0.5, 1.1); fan.visible = reveal > 0.4; wind.uSway.value = -lag.rz * 0.35; wind.uPuff.value = -lag.rx * 0.4 + 0.25 * high; for (let i = 0; i < FANS; i++) { const u = (i / (FANS - 1)) * 2 - 1, back = i % 2, th = u * (1.62 + 0.10 * high) * Math.min(1.08, pf); M.compose(P.set(Math.sin(th) * 6.2, -12.4 + Math.cos(th) * 2.2, -6.4 - back * 0.8), Qt.setFromEuler(E.set(-0.10 - 0.06 * back + 0.05 * beat.pulse, 0, -th, 'ZXY')), S.set(1.12, (0.80 + 0.22 * Math.cos(th) + 0.06 * back) * (1 + 0.03 * beat.pulse + 0.08 * high), 1).multiplyScalar(Math.max(0.0001, pf))); fan.setMatrixAt(i, M); } fan.instanceMatrix.needsUpdate = true;

        // roses from the stalls, white gloves in the front row
        let any = false; for (let i = 0; i < ROSES; i++) { const o = thrown[i]; if (o.age < 2.3) { o.age += dt; any = true; if (o.age > 0) { o.vy -= 52 * dt; o.x += o.vx * dt; o.y += o.vy * dt; if (Math.abs(o.x) < 10.5 && Math.abs(o.y) < 13) o.x += Math.sign(o.x) * dt * 16; } } else if (sing && high > 0.5) throwRose(i, rnd() * 0.6); const live = o.age > 0 && o.age < 2.3; M.compose(P.set(o.x, o.y, o.z), Qt.setFromEuler(E.set(0.5 + o.wx * o.age * 0.6, o.at, o.wz * o.age * 0.55)), S.setScalar(live ? o.r : 0.0001)); roses.setMatrixAt(i, M); } roses.visible = any && reveal > 0.3; roses.instanceMatrix.needsUpdate = true;
        const bottom = seen ? 1 - hu.uFace.value.y * cm : -32, halfW = seen ? 0.5 * hu.uAspect.value * cm : 20, midX = seen ? (0.5 - hu.uFace.value.x) * hu.uAspect.value * cm : 0; hands.visible = clap > 0.01 && reveal > 0.8;
        for (let i = 0; i < HANDS; i++) { const u = (i / (HANDS - 1)) * 2 - 1, k = smooth01(clap * 1.6 - 0.12 * ((i * 5) % 4)), cl = Math.abs(Math.sin(t * (9.5 + (i % 3)) + i * 2)), q = halfW / 20; for (const s of [-1, 1]) { M.compose(P.set(midX + u * Math.min(halfW, 30) * 0.80, bottom + (-8 + k * (15.5 + 1.3 * ((i * 3) % 4)) + cl * 0.4) * Math.max(1, q), 3 + (i % 2) * 2).add(S.set(s * (0.55 + 1.15 * cl) * 1.35 * Math.max(1, q), 0, 0)), Qt.setFromEuler(E.set(-0.1, 0.35 * u, -s * (0.05 + 0.24 * cl) - u * 0.12)), S.set(-s * 1.3, 1.3, 1.3).multiplyScalar(Math.max(1, q))); hands.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), M); } } hands.instanceMatrix.needsUpdate = true;

        // petals that never stop falling, notes from the singer, glitter in the cone of light
        bits.stream(3.4 * detail * reveal, dt, () => ({ x: (rnd() - 0.5) * 40, y: 26, z: rnd() < 0.2 ? 8 : -10 + rnd() * 8, vy: -5 - rnd() * 4, life: 5.5, s0: 1.2 + rnd() * 0.8, s1: 1.2, rot: rnd() * 6, vr: rnd() * 2 - 1, tumble: 0.8, r: 0.80, g: 0.05, b: 0.12, a: 0.95, frame: 1, sway: 5 }));
        if (rnd() < dt * 7 * reveal) { const a = rnd() * TAU, r = 11 + rnd() * 8; bits.emit({ x: Math.sin(a) * r, y: Math.cos(a) * r + 3, z: -4 + rnd() * 6, vy: -1, life: 0.8 + rnd() * 0.8, s0: 0.3, s1: 1.7, rot: rnd(), vr: 1, r: 1, g: 0.84, b: 0.5, frame: 0 }); }
        if (sing && rnd() < dt * (6 + 9 * high) && reveal > 0.8) { const s = rnd() < 0.5 ? -1 : 1; P.set(s * 5, -3.5, 7.5).applyQuaternion(f.quat); bits.emit({ x: P.x, y: P.y, z: P.z, vx: s * (11 + rnd() * 9), vy: 5 + rnd() * 9, drag: 0.7, life: 1.5 + rnd() * 0.6, s0: 1.6, s1: 3.6 + rnd() * 1.4, rot: rnd() * 0.6 - 0.3, r: 1, g: 0.78, b: 0.33, frame: 3, sway: 9 }); }
        bits.opacity = Math.min(1, reveal * 1.6); bits.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose(); }); sheet.dispose(); paint.dispose(); house.dispose(); },
    };
  },
};
export default def;
