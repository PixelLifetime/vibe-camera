import { THREE, V, ball, plate, put, lathe, warp, taperTube, noise3, canvasTexture, patch, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** Potion Mishap: an iron cauldron that boils over, a frog who takes it for a hot tub, and a recipe that turns him into other things. He keeps his eyes. */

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
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[][] = [[], [], [], [], []];
  /** 0..3: only seen as frog, teapot, bat or mushroom; 4: always. */
  form = 4;
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, glow = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, glow);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx[this.form].push(base + I[i]); else for (let i = 0; i < n; i++) this.idx[this.form].push(base + i);
    return this;
  }
  done() { const g = new THREE.BufferGeometry(), f = (a: number[], s = 3) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex([...this.idx[4], ...this.idx[0]]); g.userData.forms = this.idx.slice(0, 4).map((x) => new Uint32Array([...this.idx[4], ...x])); return g; }
}
const kept = new Map<string, THREE.BufferGeometry>();
/** Builds a shape once; every wearer gets its own geometry over the same numbers. */
function keep(id: string, make: () => THREE.BufferGeometry) {
  let g = kept.get(id); if (!g) kept.set(id, (g = make())); const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); out.userData = g.userData; return out;
}
/** Material for a Bag: moves each part with its joint. */
const rig = (joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, key = '', end = '') => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'rig' + joints.length + key, (s) => {
  s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
  s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
  s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*vRM.z; ${end}\n#include <opaque_fragment>`);
});

/** The pot's axis, and how much it is pressed down (what sits in it is not). */
const PZ = -2.2, FLAT = 0.87;
const WALL: [number, number][] = [[7.4, 7.3], [8.8, 7.35], [10.4, 8.7], [11.35, 11.0], [11.1, 13.4], [9.9, 15.4], [8.75, 16.6], [8.7, 17.3], [9.7, 18.0], [10.55, 18.6], [10.5, 19.2], [9.75, 19.35], [9.2, 18.9], [8.6, 17.6]];
/** What the potion runs along: out of the pot, over the lip, down the belly and off its edge. */
const RUN = (() => { const p = [[7.2, 19.5], [8.7, 19.8], [9.9, 19.75], [10.72, 19.1], [10.5, 18.3], [9.75, 17.7], [9.2, 16.9], [9.75, 15.8], [10.85, 14.2], [11.5, 12.3], [11.5, 10.6], [10.95, 8.9], [10.7, 7.4], [10.65, 5], [10.65, 1]], c = new THREE.SplineCurve(p.map(([a, b]) => new THREE.Vector2(a, b))), pts = c.getPoints(150), out: number[][] = []; let s = 0; pts.forEach((q, i) => { if (i) s += q.distanceTo(pts[i - 1]); out.push([s, q.x, q.y]); }); const step = s / 160, even: [number, number][] = []; let k = 0; for (let i = 0; i <= 160; i++) { while (k < out.length - 2 && out[k + 1][0] < i * step) k++; const [a, b] = [out[k], out[k + 1]], f = (i * step - a[0]) / Math.max(1e-4, b[0] - a[0]); even.push([lerp(a[1], b[1], f), lerp(a[2], b[2], f)]); } return { even, step }; })();
/** Fingers of slime: angle, half width, how far (cm along RUN), pace, phase. */
const DRIPS: [number, number, number, number, number][] = [[-2.5, 0.16, 14, 0.3, 4.1], [-1.75, 0.13, 13, 0.38, 3.8], [-1.22, 0.09, 18.5, 0.31, 0.1], [-0.92, 0.055, 9.5, 0.42, 2.9], [-0.62, 0.10, 13.5, 0.37, 2.4], [-0.34, 0.055, 8.6, 0.5, 4.4], [-0.06, 0.115, 12.0, 0.36, 1.2], [0.24, 0.06, 8.4, 0.47, 3.3], [0.60, 0.085, 11.0, 0.43, 5.2], [0.87, 0.06, 8.8, 0.5, 1.9], [1.12, 0.10, 19.5, 0.29, 0.7], [1.42, 0.06, 9.6, 0.4, 5.6], [1.85, 0.13, 13, 0.4, 2.0], [2.6, 0.16, 15, 0.3, 1.1]];

const NAMES = ['pot', 'ringL', 'ringR', 'stick', 'frog', 'fbody', 'fhead', 'jaw', 'armL', 'armR', 'eyeL', 'eyeR', 'lidL', 'lidR', 'tea', 'tlid', 'legL', 'legR', 'bat', 'wingL', 'wingR', 'mush', 'cap', 'b0', 'b1', 'b2'] as const; type Name = (typeof NAMES)[number];
const id = (n: Name) => NAMES.indexOf(n);
const egg = (x: number, y: number, z: number, a: number, b: number, c: number, d = 5) => put(ball(1, d), x, y, z, 0, 0, 0, [a, b, c]);

function partsGeometry() {
  const bag = new Bag();
  // --- iron things: feet, lugs, rings, rivets
  const iron: Ink = (c, _u, _v, p) => { c.copy(C('#4a4e57')).lerp(C('#6a4a35'), clamp01(noise3(p.x * 0.9, p.y * 0.9, p.z * 0.9) * 0.9 - 0.15)); };
  for (const a of [-0.74, 0.74, Math.PI]) { const s = Math.sin(a), k = Math.cos(a), at = (r: number, y: number) => V(s * r, y, PZ + k * r); bag.add(taperTube([at(8.6, 11.4), at(10.7, 9.6), at(10.9, 8.0), at(10.5, 6.9), at(10.7, 6.1)], (q) => (q > 0.86 ? Math.sqrt(Math.max(0, 1 - ((q - 0.86) / 0.14) ** 2)) : 1) * (1.75 - 0.95 * Math.sin(Math.min(1, q * 1.5) * 1.57) + 0.42 * smooth01((q - 0.62) / 0.2)), 18, 12), iron, 0, 0.36, 0.7); }
  for (const [s, n] of [[1, 'ringL'], [-1, 'ringR']] as const) {
    bag.add(taperTube([V(s * 9.2, 15.9, PZ), V(s * 11.4, 16.2, PZ), V(s * 12.2, 15.2, PZ), V(s * 11.7, 14.1, PZ), V(s * 10.4, 13.9, PZ)], () => 0.62, 18, 10), iron, 0, 0.5, 0.7);
    bag.add(put(new THREE.TorusGeometry(2.35, 0.36, 10, 30), 0, -2.0, 0, 0, Math.PI / 2 - 0.5 * s, 0), iron, id(n), 0.38, 0.85);
  }
  for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU + 0.1; bag.add(put(ball(0.34, 1), Math.sin(a) * 9.55, 15.95, PZ + Math.cos(a) * 9.55, 0, a, 0, [1, 1, 0.7]), iron, 0, 0.35, 0.8); }
  // a repair that did not help: a copper patch with rivets
  { const a = 0.36, m = new THREE.Matrix4().makeRotationY(a).setPosition(Math.sin(a) * 11.32, 11.5, PZ + Math.cos(a) * 11.72); m.multiply(new THREE.Matrix4().makeRotationZ(-0.16));
    bag.add(warp(plate((s) => { s.moveTo(-1.9, -1.5); s.lineTo(1.7, -1.7); s.lineTo(1.9, 1.5); s.lineTo(-1.6, 1.75); }, 0.5, 0.1, 6, 2), (v) => { v.z -= v.x * v.x * 0.045 + 0.03 * v.y * v.y; }).applyMatrix4(m), (c, _u, _v, p) => { c.copy(C('#8f5530')).lerp(C('#d08a52'), 0.5 + 0.5 * noise3(p.x * 1.4, p.y * 2.4, 3)).lerp(C('#4fae95'), clamp01(noise3(p.x * 1.1 + 5, p.y * 1.3, 8) * 2 - 0.5)); }, 0, 0.42, 0.85);
    for (const [x, y] of [[-1.45, -1.1], [1.3, -1.25], [1.45, 1.1], [-1.2, 1.3]]) bag.add(put(ball(0.27, 1), x, y, 0.34 - x * x * 0.045 - 0.03 * y * y).applyMatrix4(m), '#d9ad7c', 0, 0.3, 0.9); }

  // --- the stick that stirs by itself: green wood, a bend, a leaf
  const bark: Ink = (c, u, v) => { c.copy(C('#5f8f2a')).lerp(C('#2f5a1c'), clamp01(0.5 + 0.5 * Math.sin(u * TAU * 3 + v * 22)) * 0.6).lerp(C('#b9d96a'), v > 0.93 ? 0.8 : 0); };
  bag.add(taperTube([V(0, -3, 0), V(0.3, 1.5, 0), V(-0.5, 4.2, 0.2), V(1.0, 6.4, 0), V(1.2, 8.6, -0.2), V(2.6, 10.3, 0)], (k) => 0.62 - 0.2 * k + 0.12 * Math.exp(-(((k - 0.55) / 0.05) ** 2)) + 0.1 * Math.exp(-(((k - 0.8) / 0.04) ** 2)), 34, 9), bark, id('stick'), 0.7);
  bag.add(taperTube([V(0.9, 6.3, 0), V(-0.4, 7.4, 0.3), V(-0.9, 8.6, 0.3)], (k) => 0.3 * (1 - k * 0.7), 8, 6), bark, id('stick'), 0.7);
  for (const [x, y, r, s] of [[-0.9, 8.5, 0.9, 1], [2.6, 10.2, -0.7, 1.25], [2.4, 10.1, 0.5, 0.8]]) bag.add(put(grid(4, 8, (u, v, o) => { const w = Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.02)) ** 0.8 * 0.85, x2 = u * 2 - 1; o.set(x2 * w, v * 2.9, 0.5 * Math.abs(x2) * w - 0.5 * v * v); }), x, y, 0, 0.1, 0.2, r, s), (c, u, v) => { c.copy(C('#9ee04a')).lerp(C('#4a9a28'), Math.abs(u - 0.5) < 0.2 ? 0.7 : 0.15 + v * 0.3); }, id('stick'), 0.5, 0, 0.12);

  // --- the frog
  bag.form = 0;
  const wet = 0.2, skin: Ink = (c, _u, _v, p, n) => { const s = noise3(p.x * 0.75 + 3, p.y * 0.75, p.z * 0.75); c.copy(C('#7fd616')).lerp(C('#c6f04a'), clamp01(n.y * 0.4 + 0.2)).lerp(C('#2f9a1e'), smooth01((s - 0.22) * 6) * 0.75).lerp(C('#f6f3a0'), smooth01((-n.y + n.z * 0.45 - 0.35) * 2.2) * 0.9); };
  bag.add(warp(egg(0, 0.6, 0, 3.7, 3.5, 3.2, 7), (v) => { if (v.y > 1) v.x *= 1 - 0.05 * (v.y - 1); }), (c, u, v, p, n) => { (skin as any)(c, u, v, p, n); c.lerp(C('#f6f3a0'), smooth01(p.z * 0.6 - 0.2) * (1 - smooth01((Math.abs(p.x) - 1.9) * 1.2)) * 0.9); }, id('fbody'), wet);
  // head: a wide bun, split along the smile; both halves close to one shape
  const HW = 4.35, HH = 2.55, HD = 3.35, smile = (x: number) => 0.42 * (x / HW) ** 2 * 1.6;
  bag.add(put(warp(ball(1, 8), (v) => { const y = v.y; v.set(v.x * HW, (y > 0 ? y * HH : y * 0.16) + 0, v.z * HD); v.y += smile(v.x); if (y < 0) v.y -= 0.04; }), 0, 4.1, 0.3), (c, u, v, p, n) => { if (n.y < -0.75 && Math.hypot(p.x / HW, (p.z - 0.3) / HD) < 0.93) c.copy(C('#b5304f')); else { (skin as any)(c, u, v, p, n); const ch = Math.hypot(Math.abs(p.x) - 3.0, p.y - 4.9); c.lerp(C('#ff8a5c'), Math.exp(-ch * ch * 2.2) * (n.z > 0.2 ? 0.6 : 0)); } }, id('fhead'), wet);
  bag.add(warp(ball(1, 7), (v) => { const y = v.y; v.set(v.x * (HW - 0.12), y > 0 ? y * 0.12 : y * 1.75, v.z * (HD - 0.1)); v.y += smile(v.x) - 0.05; v.z += 0.3 + 2.4; }), (c, _u, _v, p, n) => { if (n.y > 0.7) c.copy(C('#c23a58')); else c.copy(C('#f3f2a4')).lerp(C('#a5dc3a'), clamp01(0.55 + p.y * 0.8)); }, id('jaw'), wet);
  bag.add(put(ball(1, 4), 0, 0.12, 3.2, 0, 0, 0, [1.9, 0.26, 1.7]), '#ff7f94', id('jaw'), 0.25);
  for (const s of [-1, 1]) { bag.add(egg(s * 0.55, 5.35, 3.05, 0.15, 0.1, 0.12, 2), '#2f6a14', id('fhead'), 0.5); bag.add(egg(s * 2.15, 5.85, 0.9, 1.62, 1.5, 1.5, 4), skin, id('fhead'), wet); }
  // arms: one hangs over the rim, the other tastes
  const limb = (pts: THREE.Vector3[], r0: number, r1: number) => taperTube(pts, (k) => lerp(r0, r1, k) * (k < 0.08 ? 0.75 + 3 * k : 1), 16, 10);
  bag.add(limb([V(0, 0, 0), V(-1.5, -1.0, 1.4), V(-1.9, -0.3, 3.1), V(-1.5, -0.1, 4.6)], 1.0, 0.62), skin, id('armL'), wet);
  for (let i = 0; i < 4; i++) { const a = -0.75 + i * 0.5, x = -1.5 + Math.sin(a) * 1.35, z = 4.7 + Math.cos(a) * 1.0; bag.add(taperTube([V(-1.5, -0.1, 4.5), V(lerp(-1.5, x, 0.7), 0.12, lerp(4.5, z, 0.75)), V(x, -0.45, z + 0.12)], () => 0.27, 7, 7), skin, id('armL'), wet).add(egg(x, -0.6, z + 0.18, 0.44, 0.46, 0.4, 2), '#ffb23a', id('armL'), wet); }
  bag.add(limb([V(0, 0, 0), V(1.5, -0.7, 1.0), V(2.6, 0.6, 1.9), V(2.7, 2.0, 2.4)], 0.95, 0.6), skin, id('armR'), wet);
  for (let i = 0; i < 4; i++) { const y = 1.75 + i * 0.42; bag.add(taperTube([V(2.45, y, 2.1), V(2.35, y + 0.05, 3.0), V(2.95, y + 0.05, 3.25), V(3.35, y, 2.85)], () => 0.24, 8, 7), skin, id('armR'), wet).add(egg(3.4, y, 2.75, 0.33, 0.3, 0.33, 2), '#ffb23a', id('armR'), wet); }
  // his spoon
  const sp = new THREE.Matrix4().compose(V(2.9, 2.4, 2.7), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0, -0.22)), V(1, 1, 1)), tin = (g: THREE.BufferGeometry) => bag.add(g.applyMatrix4(sp), '#f0e2c0', id('armR'), 0.16, 0.95);
  tin(taperTube([V(0, -2.4, 0), V(0, 0, 0.05), V(0, 2.6, 0), V(0, 3.9, -0.15)], (k) => 0.2 + 0.16 * Math.exp(-((k / 0.12) ** 2)) - 0.04 * k, 16, 8, 0.7)); tin(put(warp(ball(1, 5), (v) => { v.set(v.x * 1.15, v.y * 1.55, (v.z > 0 ? 0.12 : 0.6) * v.z); }), 0, 5.2, -0.05));
  bag.add(put(ball(1, 3), 0, 5.15, 0.05, 0, 0, 0, [0.92, 1.25, 0.42]).applyMatrix4(sp), '#a9ff3c', id('armR'), 0.1, 0, 0.7).add(taperTube([V(0.5, 4.4, 0.2), V(0.6, 3.5, 0.35), V(0.6, 2.9, 0.35)], (k) => 0.17 + 0.2 * Math.exp(-(((k - 0.85) / 0.14) ** 2)) * 1, 10, 7).applyMatrix4(sp), '#a9ff3c', id('armR'), 0.1, 0, 0.7);
  bag.form = 4;
  // his eyes: whatever he turns into, these stay
  const RING: [number, number][] = [[0, 0], [0.42, 0], [0.62, 0], [0.63, 1], [0.86, 2], [0.9, 3], [0.91, 4], [1.5, 4], [2.2, 4], [3.1, 4]], IRIS = ['#0d0a12', '#ffcf2e', '#ff8a12', '#3c1a06', '#fffbe6'];
  for (const n of ['L', 'R'] as const) {
    bag.add(grid(22, RING.length - 1, (u, v, o) => { const t = RING[Math.round(v * (RING.length - 1))][0], a = u * TAU; o.set(Math.sin(t) * Math.sin(a), Math.sin(t) * Math.cos(a), Math.cos(t)); }, true), (c, _u, v) => { c.copy(C(IRIS[RING[Math.round(v * (RING.length - 1))][1]])); }, id(`eye${n}`), 0.06, 0, 0.1);
    bag.add(put(ball(0.2, 2), 0.3, 0.38, 0.86), '#ffffff', id(`eye${n}`), 0.1, 0, 1).add(put(ball(0.1, 1), -0.3, -0.3, 0.9), '#ffffff', id(`eye${n}`), 0.1, 0, 0.7);
    bag.add(grid(18, 9, (u, v, o) => { const a = u * Math.PI, b = v * Math.PI * 0.6 - 0.3; o.set(Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)).multiplyScalar(1.12); }), (c, _u, v) => { c.copy(C('#9be01e')).lerp(C('#3f8a16'), v > 0.93 ? 0.85 : v * 0.2); }, id(`lid${n}`), wet);
  }

  // --- mishap one: a teapot with legs
  bag.form = 1;
  const enamel: Ink = (c, u, v, p) => { c.copy(C(v > 0.9 || v < 0.08 ? '#ffc861' : Math.round(u * 48) % 6 < 3 ? '#ff4f86' : '#fff1dc')).multiplyScalar(0.9 + 0.1 * noise3(p.x, p.y, p.z)); };
  bag.add(grid(48, 18, (u, v, o) => { const a = u * TAU, r = 3.9 * Math.sin(Math.PI * (0.06 + 0.86 * v)) ** 0.62; o.set(Math.sin(a) * r, 2.2 + 5.2 * v, Math.cos(a) * r); }, true), enamel, id('tea'), 0.14);
  bag.add(taperTube([V(2.9, 3.6, 0.6), V(4.9, 3.9, 1.0), V(5.4, 5.6, 1.1), V(6.6, 6.9, 1.3)], (k) => lerp(1.15, 0.5, k ** 0.6), 18, 12), '#ff5d8f', id('tea'), 0.14).add(put(new THREE.TorusGeometry(0.52, 0.16, 8, 16), 6.62, 6.95, 1.32, 1.2, 0.5, 0), '#ffc861', id('tea'), 0.2, 1);
  bag.add(taperTube([V(-3.0, 6.3, 0), V(-5.4, 7.0, 0), V(-6.0, 5.0, 0), V(-4.6, 3.2, 0), V(-3.2, 3.2, 0)], () => 0.42, 24, 9), '#ffc861', id('tea'), 0.2, 1);
  bag.add(put(lathe([[2.5, 0], [2.6, 0.18], [2.2, 0.6], [1.2, 1.05], [0.35, 1.2], [0.28, 1.45], [0.62, 1.8], [0.4, 2.2], [0.01, 2.3]], 28, 3), 0, 0, 0), (c, _u, _v, p) => { c.copy(C(p.y > 1.25 ? '#ffc861' : p.y < 0.22 ? '#fff3e0' : '#ff5d8f')); }, id('tlid'), 0.16);
  for (const n of ['legL', 'legR'] as const) bag.add(taperTube([V(0, 0.6, 0), V(0, -1.0, 0.25), V(0, -2.2, 0)], () => 0.34, 10, 8), '#ffd9b8', id(n), 0.6).add(egg(0, -2.5, 0.5, 0.72, 0.5, 1.15, 4), '#7a2bd6', id(n), 0.2);
  // --- mishap two: a small round bat
  bag.form = 2;
  const fur: Ink = (c, _u, _v, p, n) => { c.copy(C('#7b46c9')).lerp(C('#c79bff'), clamp01(n.y * 0.5 + 0.15)).lerp(C('#4a2390'), clamp01(0.5 + noise3(p.x * 2.6, p.y * 1.5, p.z * 2.6)) * 0.5); };
  bag.add(warp(egg(0, 3.6, 0, 3.0, 3.0, 2.7, 7), (v) => { const n = noise3(v.x * 2.2, v.y * 1.3, v.z * 2.2); v.x *= 1 + 0.045 * n; v.z *= 1 + 0.045 * n; }), fur, id('bat'), 0.85);
  bag.add(warp(egg(0, 2.9, 1.0, 1.9, 1.9, 2.0, 5), () => {}), '#e6ccff', id('bat'), 0.9);
  for (const s of [-1, 1]) { bag.add(put(grid(8, 8, (u, v, o) => { const a = (u - 0.5) * 2.4, w = 1.25 * Math.sin(Math.PI * Math.min(1, 0.22 + v * 0.78)) ** 0.7; o.set(Math.sin(a) * w, v * 3.4, Math.cos(a) * w * 0.55); }), s * 1.7, 5.6, 0, -0.1, 0, -s * 0.42), (c, u) => { c.copy(C(Math.abs(u - 0.5) < 0.3 ? '#ffa9d6' : '#6a38b8')); }, id('bat'), 0.8); bag.add(put(new THREE.ConeGeometry(0.2, 0.75, 7), s * 0.62, 2.35, 2.75, Math.PI + 0.1), '#ffffff', id('bat'), 0.2); }
  bag.add(taperTube([V(-1.0, 2.85, 2.5), V(-0.5, 2.62, 2.8), V(0, 2.72, 2.85), V(0.5, 2.62, 2.8), V(1.0, 2.85, 2.5)], () => 0.09, 12, 5), '#2a1048', id('bat'), 0.5);
  for (const [s, n] of [[1, 'wingL'], [-1, 'wingR']] as const) {
    bag.add(grid(14, 7, (u, v, o) => { const x = u * 7.2, top = 1.9 * Math.sin(u * 2.6) + 0.3, scal = -2.6 + 1.2 * Math.abs(Math.sin(u * Math.PI * 3)) + 2.2 * u * u; o.set(s * x, lerp(top, scal, v) * (0.35 + 0.65 * Math.min(1, u * 4)), 0.5 * Math.sin(v * 3) * Math.sin(u * 3)); }), (c, u, v) => { c.copy(C('#9a5cf0')).lerp(C('#ff8ad0'), v * 0.6).lerp(C('#4a2390'), Math.abs(((u * 3) % 1) - 0.0) < 0.09 ? 0.7 : 0); }, id(n), 0.55);
    bag.add(taperTube([V(0, 0.2, 0), V(s * 2.2, 1.7, 0), V(s * 4.6, 2.2, 0), V(s * 7.2, 1.3, 0)], (k) => 0.36 * (1 - k * 0.6), 16, 7), '#4a2390', id(n), 0.6);
  }
  // --- mishap three: a mushroom, not amused
  bag.form = 3;
  bag.add(grid(30, 14, (u, v, o) => { const a = u * TAU, r = 2.35 - 0.55 * Math.sin(v * 2.6) + 0.5 * (1 - v) ** 3; o.set(Math.sin(a) * r, v * 5.2 - 0.6, Math.cos(a) * r); }, true), (c, u, v) => { c.copy(C('#fff2dc')).lerp(C('#e5c79a'), 0.35 * (0.5 + 0.5 * Math.sin(u * TAU * 11)) + 0.4 * (1 - v) ** 2); }, id('mush'), 0.75);
  bag.add(taperTube([V(-0.8, 1.15, 2.05), V(-0.3, 1.42, 2.2), V(0.3, 1.42, 2.2), V(0.8, 1.15, 2.05)], () => 0.1, 10, 5), '#5a2a1c', id('mush'), 0.6);
  bag.add(grid(40, 14, (u, v, o) => { const a = u * TAU, t = v * 1.0, r = t < 0.75 ? 5.0 * Math.sin((t / 0.75) * 1.62) : lerp(4.95, 2.2, (t - 0.75) / 0.25), y = t < 0.75 ? 3.7 * Math.cos((t / 0.75) * 1.62) + 0.12 : lerp(-0.12, 0.35, (t - 0.75) / 0.25); o.set(Math.sin(a) * r, y, Math.cos(a) * r); }, true), (c, u, v) => { const a = u * TAU; if (v > 0.76) c.copy(C('#ffe6c2')).lerp(C('#d39a6a'), 0.5 + 0.5 * Math.sin(a * 34)); else c.copy(C('#ff4a1f')).lerp(C('#ffb01f'), clamp01(v * 1.3 - 0.35)); }, id('cap'), 0.2);
  for (const [a, t, r] of [[0.2, 0.62, 1.0], [-0.75, 0.75, 0.85], [1.15, 0.85, 0.9], [-0.2, 1.15, 0.72], [0.75, 1.28, 0.6], [-1.3, 1.2, 0.7], [2.2, 0.8, 1], [-2.4, 0.9, 0.9], [0, 0.05, 0.8]]) { const n = V(Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)); bag.add(ball(1, 3).applyMatrix4(new THREE.Matrix4().compose(V(n.x * 4.95, n.y * 3.72 + 0.12, n.z * 4.95), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n), V(r, 0.26, r))), '#fff6e4', id('cap'), 0.5); }

  bag.form = 4;
  // --- three bottles of ingredients: what is inside, cork, label with a drawn sign
  const INK2 = '#3a2440', symbol = [
    (s: THREE.Shape) => { s.moveTo(0.35, 0.95); s.bezierCurveTo(-1.2, 0.95, -1.2, -0.95, 0.35, -0.95); s.bezierCurveTo(-0.5, -0.45, -0.5, 0.45, 0.35, 0.95); },
    (s: THREE.Shape) => { s.moveTo(0, 1); s.bezierCurveTo(0.3, 0.45, 0.72, 0.1, 0.72, -0.35); s.bezierCurveTo(0.72, -1.15, -0.72, -1.15, -0.72, -0.35); s.bezierCurveTo(-0.72, 0.1, -0.3, 0.45, 0, 1); },
    (s: THREE.Shape) => { s.moveTo(0.35, 1); s.lineTo(-0.65, -0.1); s.lineTo(-0.05, -0.1); s.lineTo(-0.35, -1); s.lineTo(0.65, 0.2); s.lineTo(0.05, 0.2); },
  ], fill = ['#ff4f9e', '#33d6ff', '#ffb52e'];
  BOTTLES.forEach((pr, i) => { const n = `b${i}` as Name, z = [3.0, 2.05, 2.8][i], y0 = [-0.2, -0.3, -1.0][i];
    bag.add(put(lathe(pr.filter(([, y]) => y < 1.3).map(([r, y]) => [Math.max(0.01, r - 0.22), y + 0.14] as [number, number]).concat([[0.01, 1.35]]), 18, 2), 0, 0, 0), (c, _u, _v, p) => { c.copy(C(fill[i])).multiplyScalar(0.75 + 0.35 * clamp01((p.y + 3) / 4)); }, id(n), 0.2, 0, 0.55);
    const top = pr[pr.length - 1][1]; bag.add(put(new THREE.CylinderGeometry(0.72, 0.56, 1.5, 12), 0, top + 0.25, 0), '#d29a5a', id(n), 0.9);
    bag.add(put(new THREE.TorusGeometry(0.86, 0.14, 7, 18), 0, top - 0.8, 0, Math.PI / 2), '#e8c88a', id(n), 0.8);
    bag.add(put(warp(plate((s) => { s.moveTo(-1.35, -1.35); s.lineTo(1.3, -1.45); s.lineTo(1.42, 1.3); s.lineTo(-1.25, 1.42); }, 0.03, 0.02, 4, 1), (v) => { v.z -= v.x * v.x * 0.17; }), 0, y0, z, 0, 0, -0.06), '#fff2d2', id(n), 0.9, 0, 0.12);
    bag.add(put(warp(plate(symbol[i], 0.05, 0.02, 10, 1), (v) => { v.z -= v.x * v.x * 0.17; }), 0, y0, z + 0.07, 0, 0, -0.06), INK2, id(n), 0.9);
  });
  return bag.done();
}
/** Outlines of the bottles, [radius, y] from the bottom up. */
const BOTTLES: [number, number][][] = [
  [[0.01, -2.9], [1.6, -2.85], [2.7, -1.6], [2.85, -0.2], [2.2, 1.3], [1.05, 2.1], [0.85, 2.7], [0.85, 3.7], [1.15, 3.9]],
  [[0.01, -3.2], [1.6, -3.2], [1.85, -2.8], [1.85, 0.6], [1.75, 1.3], [0.95, 2.0], [0.8, 2.6], [0.8, 3.3], [1.05, 3.5]],
  [[0.01, -2.7], [2.8, -2.7], [3.1, -2.3], [2.5, -0.9], [1.6, 0.9], [0.95, 2.1], [0.85, 2.8], [0.85, 3.4], [1.1, 3.6]],
];

/** Potion colours: drips, froth. The first is the usual brew, the others belong to the three mishaps. */
const BREW = [['#7dff1a', '#8a2cff'], ['#ff8a14', '#ff2470'], ['#1fe4ff', '#3a48ff'], ['#ffd21a', '#06c088']].map((p) => p.map((c) => new THREE.Color(c)));

const def: VibeDef = {
  id: 'cauldron',
  colors: ['#7a3df0', '#a8ff3e'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), pot = new THREE.Group(); head.add(pot);
    const cA = { value: BREW[0][0].clone() }, cB = { value: BREW[0][1].clone() }, clock = { value: 0 }, power = { value: 1 }, boom = { value: 0 }, heat = { value: 0 };

    // --- the pot
    const potG = keep('pot', () => {
      const g = lathe(WALL, 56, 3), dents = [[-0.75, 13.2, 2.6, 0.75], [0.95, 10.8, 2.2, 0.6], [0.05, 15.4, 2.0, 0.45], [2, 12, 3, 0.8], [-2.2, 13, 3, 0.9]];
      warp(g, (v) => { const a = Math.atan2(v.x, v.z), r = Math.hypot(v.x, v.z); let d = 0.12 * noise3(v.x * 0.45, v.y * 0.45, v.z * 0.45); for (const [da, dy, w, dp] of dents) { const q = (Math.atan2(Math.sin(a - da), Math.cos(a - da)) * r / w) ** 2 + ((v.y - dy) / w) ** 2; d -= dp * Math.exp(-q * 1.4); } d += 0.24 * Math.exp(-(((v.y - 15.1) / 0.2) ** 2)) * (r > 9.5 ? 1 : 0); const k = (r + d) / Math.max(r, 0.01); v.x *= k; v.z *= k; if (v.y > 19) v.y += 0.22 * Math.sin(a * 2 + 1) * clamp01(v.y - 19); });
      g.translate(0, 0, PZ); return g;
    });
    const hammered = canvasTexture(512, 256, (c, w, h) => { c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const x = rnd() * w, y = rnd() * h, r = 5 + rnd() * 13, g = c.createRadialGradient(x, y, 0, x, y, r), l = rnd() < 0.6 ? 40 : 210; g.addColorStop(0, `rgba(${l},${l},${l},0.28)`); g.addColorStop(1, `rgba(${l},${l},${l},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); if (x < r || x > w - r) { const d = x < r ? w : -w; c.translate(d, 0); c.fillRect(x - r, y - r, r * 2, r * 2); c.translate(-d, 0); } } for (let i = 0; i < 2600; i++) { const l = rnd() * 255; c.fillStyle = `rgba(${l},${l},${l},0.25)`; c.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); } }, { linear: true, repeat: [2, 1] });
    // a crack, and what shines through it (u = 0 is the front)
    const crack = canvasTexture(1024, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); const line = (x: number, y: number, a: number, n: number, lw: number) => { const pts: [number, number][] = [[x, y]]; for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 1.5; x += Math.cos(a) * 11; y += Math.sin(a) * 9; pts.push([x, y]); if (rnd() < 0.24 && lw > 1.6) line(x, y, a + (rnd() < 0.5 ? 1 : -1), Math.ceil(n * 0.4), lw * 0.6); } for (const [b, l, o] of [[7, 5, 0.5], [0, 1, 1]] as const) { c.save(); c.filter = b ? `blur(${b}px)` : 'none'; c.globalAlpha = o; c.strokeStyle = '#fff'; c.lineWidth = lw * l; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke(); c.restore(); } }; line(w - 96, h * 0.62, 1.5, 11, 3.2); line(128, h * 0.78, -1.9, 7, 2.4); }, { linear: true });
    const potM = patch(new THREE.MeshStandardMaterial({ color: '#33363d', roughness: 0.46, metalness: 0.72, bumpMap: hammered, bumpScale: 2.6, side: THREE.DoubleSide, envMapIntensity: 1.5 }), 'cauldron', (s) => {
      Object.assign(s.uniforms, { uA: cA, uB: cB, uPow: power, uBoom: boom, uCrack: { value: crack } });
      s.vertexShader = 'varying vec3 vPo; varying vec2 vCu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position; vCu=uv;');
      s.fragmentShader = 'varying vec3 vPo; varying vec2 vCu; uniform vec3 uA,uB; uniform float uPow,uBoom; uniform sampler2D uCrack; float pn(vec3 q){ return sin(q.x*1.3+sin(q.y*1.7+q.z))*sin(q.y*1.1+sin(q.z*1.9+q.x))*0.5+0.5; }\n' + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat ru=smoothstep(0.55,1.0,pn(vPo*0.8)*0.6+pn(vPo*2.9)*0.3+pn(vPo*7.3)*0.25)*(1.0-0.6*smoothstep(9.0,15.0,vPo.y)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.17,0.075,0.035),ru*0.55); diffuseColor.rgb*=0.55+0.5*smoothstep(7.0,13.0,vPo.y);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,0.85,ru);')
        // the brew lights the iron from above and through the crack
        .replace('#include <opaque_fragment>', `float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.4); float up=smoothstep(12.0,19.0,vPo.y); outgoingLight+=uB*(0.10+0.55*fr)*up*uPow*(1.0+uBoom)+uA*fr*0.22*uPow; float ck=texture2D(uCrack,vCu).r; outgoingLight+=mix(uA,vec3(1.0),0.35)*ck*ck*(1.3+uBoom*2.0)*uPow;\n#include <opaque_fragment>`);
    });
    pot.add(new THREE.Mesh(potG, potM));

    // --- the potion: one glowing slime for the overflow and the froth
    const slimeM = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1, metalness: 0, envMapIntensity: 1.5, side: THREE.DoubleSide }), 'slime', (s) => {
      Object.assign(s.uniforms, { uA: cA, uB: cB, uT: clock, uPow: power, uBoom: boom, uHeat: heat });
      s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position;\n#ifdef USE_INSTANCING\nvPo=(instanceMatrix*vec4(position,1.0)).xyz;\n#endif');
      s.fragmentShader = 'varying vec3 vPo; uniform vec3 uA,uB; uniform float uT,uPow,uBoom,uHeat;\n' + s.fragmentShader.replace('#include <color_fragment>', `float q=sin(vPo.x*0.9+sin(vPo.y*0.7+uT*0.9)*1.6+vPo.z*0.4)*0.5+0.5; float hi=smoothstep(11.5,19.0,vPo.y+(q-0.5)*4.0); vec3 brew=mix(uA,uB,hi); brew=mix(brew,brew*brew*0.6+vec3(0.02,0.0,0.05),uHeat*0.8); diffuseColor.rgb=brew*0.8;`)
        .replace('#include <opaque_fragment>', `float nv=abs(dot(normalize(vViewPosition),normal)); float fr=pow(1.0-nv,2.2); outgoingLight=outgoingLight*0.75+brew*(0.34+0.30*nv+0.25*uBoom)*uPow+mix(brew,vec3(1.0),0.45)*fr*0.55*uPow;\n#include <opaque_fragment>`);
    });
    interface Col { a: number; f: number; x: number; gap: number }
    const cols: Col[] = [], gapAt = (a: number) => 4.15 + 0.75 * Math.sin(a * 5 + 1) + 0.45 * Math.sin(a * 11 + 0.4);
    DRIPS.forEach((d, i) => { // eleven columns across each finger, three in each gap
      for (const x of [-1, -0.97, -0.86, -0.64, -0.34, 0, 0.34, 0.64, 0.86, 0.97, 1]) { const a = d[0] + x * d[1]; cols.push({ a, f: i, x, gap: gapAt(a) }); }
      const n = DRIPS[(i + 1) % DRIPS.length], a0 = d[0] + d[1], a1 = n[0] - n[1] + (i === DRIPS.length - 1 ? TAU : 0); for (const k of [0.2, 0.5, 0.8]) { const a = lerp(a0, a1, k); cols.push({ a, f: -1, x: 1, gap: gapAt(a) + 0.5 * Math.sin(k * Math.PI) * 0 }); }
    }); cols.push({ ...cols[0], a: cols[0].a + TAU });
    const NC = cols.length - 1, NR = 13, rows = Array.from({ length: NR + 1 }, (_, i) => 1 - (1 - i / NR) ** 1.55);
    const slimeG = grid(NC, NR, (_u, _v, o) => { o.set(0, 0, 0); }), slime = new THREE.Mesh(slimeG, slimeM); slime.frustumCulled = false; pot.add(slime);
    const reach = DRIPS.map(() => 0);
    const pour = (t: number, k: number, extra: number) => {
      const P = (slimeG.attributes.position as THREE.BufferAttribute).array as Float32Array, st = RUN.step, ev = RUN.even;
      DRIPS.forEach((d, i) => { const w = (t * d[3] * 0.42 + d[4]) % 1; reach[i] = (d[2] * (0.66 + 0.34 * smooth01(Math.min(1, w * 1.35))) * (w > 0.94 ? lerp(1, 0.66, (w - 0.94) / 0.06) : 1) + extra * 2.2) * k; });
      for (let i = 0, n = 0; i <= NR; i++) { const kk = rows[i]; for (let j = 0; j <= NC; j++, n += 3) {
        const c = cols[j], gap = c.gap * Math.min(1, k * 1.6), hw = c.f < 0 ? 0 : DRIPS[c.f][1] * 11, q = Math.sqrt(Math.max(0, 1 - c.x * c.x)), L = q > 0 ? Math.max(gap, reach[c.f] - hw * 1.2 * (1 - q)) : gap, s = L * kk, x = Math.min(ev.length - 1.01, s / st), m = Math.floor(x), fr = x - m;
        const free = q > 0 ? clamp01((s - 3.6) / 2.6) * clamp01((L - 5) / 3) : 0, tip = Math.exp(-(((L - s - hw * 0.9) / (hw * 1.5 + 0.01)) ** 2)), wide = lerp(1, 0.66 + 0.62 * tip, free), a = c.f < 0 ? c.a : DRIPS[c.f][0] + (c.a - DRIPS[c.f][0]) * wide + (j === NC ? TAU * 0 : 0);
        const end = Math.min(1, (L - s) / Math.max(0.35, hw * 1.1 * q)), e = Math.sqrt(Math.max(0, 1 - (1 - end) ** 2)), th = (0.26 + 0.07 * Math.sin(c.a * 9 + s * 0.8 - t * 1.4) + q * hw * (0.5 + 0.55 * free * wide)) * e * Math.min(1, k * 2);
        const r = lerp(ev[m][0], ev[m + 1][0], fr) + th * (s < 3.0 ? 0.3 : 1), y = lerp(ev[m][1], ev[m + 1][1], fr) + (s < 3.6 ? th * 0.8 * (1 - s / 3.6) : 0); P[n] = Math.sin(a) * r; P[n + 1] = y; P[n + 2] = PZ + Math.cos(a) * r; } }
      slimeG.attributes.position.needsUpdate = true; slimeG.computeVertexNormals(); seam(slimeG, NC, NR);
    };
    const FN = 44, froth = new THREE.InstancedMesh(ball(1, 2), slimeM, FN); froth.frustumCulled = false; pot.add(froth);
    const foam = Array.from({ length: FN }, (_, i) => { const a = i * 2.39996, r = 8.6 * Math.sqrt((i + 0.6) / FN); return { x: Math.sin(a) * r, z: Math.cos(a) * r, r, R: lerp(1.9, 1.35, r / 8.6) * (0.75 + rnd() * 0.5), at: rnd(), len: 1.3 + rnd() * 2.2 }; });

    // --- everything with joints
    const J = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<Name, THREE.Group>, root = new THREE.Group();
    root.add(J.pot, J.b0, J.b1, J.b2); J.pot.add(J.ringL, J.ringR, J.stick, J.frog); J.frog.add(J.fbody, J.fhead, J.armL, J.armR, J.tea, J.bat, J.mush, J.eyeL, J.eyeR, J.lidL, J.lidR); J.fhead.add(J.jaw); J.tea.add(J.tlid, J.legL, J.legR); J.bat.add(J.wingL, J.wingR); J.mush.add(J.cap);
    J.ringL.position.set(12.0, 14.9, PZ); J.ringR.position.set(-12.0, 14.9, PZ); J.jaw.position.set(0, 4.05, -2.4); J.armL.position.set(-3.0, 2.0, 1.0); J.armR.position.set(3.0, 1.9, 0.9); J.tlid.position.set(0, 7.0, 0); J.legL.position.set(1.4, 2.4, 0.4); J.legR.position.set(-1.4, 2.4, 0.4); J.wingL.position.set(2.5, 4.2, -0.3); J.wingR.position.set(-2.5, 4.2, -0.3); J.cap.position.set(0, 4.2, 0);
    const all = NAMES.map((n) => J[n]);
    const partsM = rig(all, { envMapIntensity: 1.25 }, 'potion', 'float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.6); outgoingLight+=uB*fr*0.35*uPow;'); patch(partsM, 'lit', (s) => { Object.assign(s.uniforms, { uB: cB, uPow: power }); s.fragmentShader = 'uniform vec3 uB; uniform float uPow;\n' + s.fragmentShader; });
    const partsG = keep('parts', partsGeometry), forms = (partsG.userData.forms as Uint32Array[]).map((ix) => { const g = new THREE.BufferGeometry(); for (const k of Object.keys(partsG.attributes)) g.setAttribute(k, partsG.attributes[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; }); // the same points, four lists of triangles
    const parts = new THREE.Mesh(forms[0], partsM); parts.frustumCulled = false; head.add(parts);
    const glassG = keep('glass', () => { const bag = new Bag(); BOTTLES.forEach((pr, i) => bag.add(lathe(pr, 20, 3), '#dff6ff', id(`b${i}` as Name), 0.04)); return bag.done(); });
    const glass = new THREE.Mesh(glassG, rig(all, { transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 2, side: THREE.FrontSide }, 'glass', 'float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2); diffuseColor.a=clamp(diffuseColor.a+fr*0.6+luminance(totalSpecular)*0.8,0.0,1.0);')); glass.frustumCulled = false; glass.renderOrder = 20; head.add(glass);

    // --- smoke, rings, bubbles, sparks: one sheet of small pictures
    const sheet = canvasTexture(512, 256, (c) => {
      const cell = (i: number, fn: () => void) => { c.save(); c.translate((i % 4) * 128 + 64, Math.floor(i / 4) * 128 + 64); c.beginPath(); c.rect(-63, -63, 126, 126); c.clip(); fn(); c.restore(); }, blob = (x: number, y: number, r: number, a: number, l = 255) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${l},${l},${l},${a})`); g.addColorStop(0.55, `rgba(${l},${l},${l},${a * 0.55})`); g.addColorStop(1, `rgba(${l},${l},${l},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
      for (const i of [0, 1]) cell(i, () => { for (let n = 0; n < 16; n++) { const a = rnd() * TAU, r = rnd() * 23; blob(Math.cos(a) * r, Math.sin(a) * r, 16 + rnd() * 15, 0.42, 190); } for (let n = 0; n < 9; n++) { const a = rnd() * TAU, r = rnd() * 20; blob(Math.cos(a) * r - 5, Math.sin(a) * r - 8, 10 + rnd() * 12, 0.5, 255); } });
      cell(2, () => { for (let n = 0; n < 46; n++) { const a = (n / 46) * TAU; blob(Math.cos(a) * 43, Math.sin(a) * 17, 9 + 5 * (0.5 + 0.5 * Math.sin(a)) + rnd() * 3, 0.34); } });
      cell(3, () => { const g = c.createRadialGradient(0, 0, 30, 0, 0, 56); g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.75, 'rgba(255,255,255,0.35)'); g.addColorStop(0.94, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-22, -24, 13, 8, -0.8, 0, TAU); c.fill(); c.beginPath(); c.arc(24, 26, 5, 0, TAU); c.fill(); });
      cell(4, () => { c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 10 : i % 4 ? 38 : 58; c.lineTo(Math.sin(a) * r, Math.cos(a) * r); } c.fill(); blob(0, 0, 30, 0.7); });
      cell(5, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -54); c.bezierCurveTo(10, -20, 34, 0, 34, 22); c.arc(0, 22, 34, 0, Math.PI); c.bezierCurveTo(-34, 0, -10, -20, 0, -54); c.fill(); });
      // a storm in a bubble
      cell(6, () => { const g = c.createRadialGradient(-10, -14, 6, 0, 0, 56); g.addColorStop(0, '#8d84a8'); g.addColorStop(0.7, '#3b3350'); g.addColorStop(0.95, '#8f86b5'); g.addColorStop(1, 'rgba(120,110,160,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.fill(); c.fillStyle = '#ffe45c'; c.strokeStyle = '#2a1f3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(12, -36); c.lineTo(-20, 6); c.lineTo(-2, 6); c.lineTo(-10, 36); c.lineTo(20, -6); c.lineTo(2, -6); c.closePath(); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(-26, -28, 11, 6, -0.8, 0, TAU); c.fill(); });
    });
    const puffs = new Particles({ max: 90, map: sheet, cols: 4, rows: 2, fadeIn: 0.12, fadeOut: 0.55, renderOrder: 45 }), glints = new Particles({ max: 70, map: sheet, cols: 4, rows: 2, blending: 'add', fadeIn: 0.1, fadeOut: 0.5, renderOrder: 55 }); air.add(puffs.mesh, glints.mesh);

    // --- face: a few glowing drops from above, freckles that sparkle, light of the brew on the skin
    const paint = new FacePaint(`uniform vec3 uA,uB; uniform float uFlashy; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float l=luma(skin), side=smoothstep(0.30,0.95,1.0-n.z), top=smoothstep(0.35,0.95,n.y); vec3 a=sqrt(uA), b=sqrt(uB); col+=(b*side*smoothstep(0.1,-0.1,n.x)*0.55+a*side*smoothstep(-0.1,0.1,n.x)*0.45)*amount*(0.25+l*0.9); col+=a*top*(0.10+0.35*uFlashy)*amount*(0.3+l); col=mix(col,col*(0.6+a*0.7),uFlashy*0.35*amount);
        // the painted mask: red = slime, green = its shine, blue = freckles
        vec3 m=make.rgb; float slime=make.a*step(m.b,0.4); vec3 ink=mix(a*0.62,a,smoothstep(0.2,0.9,m.r))+vec3(0.85)*smoothstep(0.35,0.95,m.g); col=mix(col,ink,slime*amount*0.95);
        float tw=0.35+0.65*pow(0.5+0.5*sin(uTime*2.6+floor(uv.x*46.0)*2.3+floor(uv.y*52.0)*4.1),2.0)+uBeat*0.35; col=mix(col,mix(b,a,step(0.5,m.r))+0.15*tw,(1.0-step(m.b,0.4))*make.a*amount*tw); return col; }`, { uA: cA, uB: cB, uFlashy: boom });
    paint.skin = { tint: new THREE.Color(1, 1, 1), amount: 0, desaturate: 0, lift: 0, contrast: 1 }; paint.shadeTop(0.09, 0.62);
    { const m = paint.make;
      // three runs from under the pot, beside the brows, never over the eyes
      for (const [i, dx, w, len] of [[54, 2, 22, 158], [103, -14, 14, 96], [284, 0, 20, 120], [297, 14, 12, 74]] as const) { const [x0, y0] = paint.at(i), x = x0 + dx, y = y0 - 80, L = len + 60; m.fillStyle = 'rgb(120,0,0)'; const drop = (g: number) => { m.beginPath(); m.moveTo(x - w * 1.9 - g, y); m.bezierCurveTo(x - w * 0.9 - g, y + 34, x - w * 0.62 - g, y + L * 0.5, x - w * 0.72 - g, y + L * 0.72); m.bezierCurveTo(x - w * 1.45 - g, y + L * 0.9, x - w - g, y + L + g, x, y + L + g); m.bezierCurveTo(x + w + g, y + L + g, x + w * 1.45 + g, y + L * 0.9, x + w * 0.72 + g, y + L * 0.72); m.bezierCurveTo(x + w * 0.62 + g, y + L * 0.5, x + w * 0.9 + g, y + 34, x + w * 1.9 + g, y); m.fill(); }; m.fillStyle = 'rgb(60,0,0)'; drop(2.5); m.fillStyle = 'rgb(235,0,0)'; drop(-1.5); m.save(); m.filter = 'blur(1px)'; m.fillStyle = 'rgb(235,230,0)'; m.beginPath(); m.ellipse(x - w * 0.42, y + L * 0.86, w * 0.2, w * 0.42, 0.25, 0, TAU); m.fill(); m.beginPath(); m.ellipse(x - w * 0.25, y + L * 0.55, w * 0.1, L * 0.12, 0, 0, TAU); m.fill(); m.restore(); }
      for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i); for (let n = 0; n < 11; n++) { const a = n * 2.4, r = 17 * Math.sqrt(n + 0.5), px = x + s * 20 + Math.cos(a) * r * 1.25, py = y - 62 + Math.sin(a) * r * 0.72, q = 3.4 + ((n * 7) % 5) * 0.75; m.fillStyle = n % 2 ? 'rgb(0,255,255)' : 'rgb(255,255,255)'; m.beginPath(); if (n % 5 === 0) for (let k = 0; k < 8; k++) m.lineTo(px + Math.sin((k / 8) * TAU) * (k % 2 ? 3 : 13), py + Math.cos((k / 8) * TAU) * (k % 2 ? 3 : 13)); else m.arc(px, py, q, 0, TAU); m.fill(); } }
    }

    // --- mist from the brew along the edges, its light from above
    const mist = new Overlay(`float n=fbm(vec2(p.x*3.4+uTime*0.13,p.y*4.2-uTime*0.10)); float low=smoothstep(0.30,-0.02,uv.y+0.10*sin(uv.x*7.0+uTime*0.4)), side=smoothstep(0.30,0.52,abs(uv.x-0.5))*smoothstep(0.9,0.2,uv.y);
      float m=(low+side*0.8)*smoothstep(0.28,0.78,n); vec3 A=sqrt(uA),B=sqrt(uB); vec2 g=p-vec2(0.0,uFaceR*1.75); float d=length(g*vec2(1.0,1.25))/uFaceR, halo=exp(-d*d*0.32)*(0.16+0.10*uBeat+0.55*uBoom); float face=smoothstep(0.75,1.25,length(p/vec2(0.85,1.05))/uFaceR);
      col=mix(B,A,smoothstep(0.35,0.85,n+0.25*uv.x))*m*0.62+mix(A,B,0.45)*halo*mix(0.25,1.0,face); a=uAmount;`, { blending: 'add', uniforms: { uA: cA, uB: cB, uBoom: boom }, head: 'uniform vec3 uA,uB; uniform float uBoom;' });

    // --- life
    const M = new THREE.Matrix4(), S = V(), P = V(), jump = new Spring(0, 3.2, 0.28), squash = new Spring(0, 4.2, 0.25), lean = new Wobble(1.7, 0.22, 0.7), ringW = new Wobble(1.5, 0.12, 1.6), look = new Spring(0, 1.6, 0.6), morph = new Spring(1, 3.2, 0.32), gape = new Spring(0, 4, 0.5);
    let odd = false, form = 0, nextForm = 1, hold = 0, was = 0, ringT = 1.2, dripT = 0, stir = 0, rumble = 0, glad = 0, lastBeat = 0, sip = 0;
    const puffBurst = (n: number, big: number) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, u = rnd(), v = 6 + 20 * rnd() * big, c = rnd() < 0.5 ? cA.value : cB.value; puffs.emit({ x: Math.sin(a) * 5, y: 20 + rnd() * 3, z: PZ + Math.cos(a) * 5, vx: Math.sin(a) * v, vy: (7 + u * 20) * big, vz: Math.cos(a) * v * 0.5, drag: 2.4, life: 1.1 + rnd() * 1.1, s0: 5, s1: (13 + rnd() * 9) * big, rot: rnd() * TAU, vr: rnd() * 1.6 - 0.8, r: 0.35 + 0.75 * Math.sqrt(c.r), g: 0.35 + 0.75 * Math.sqrt(c.g), b: 0.35 + 0.75 * Math.sqrt(c.b), a: 0.95, frame: i % 2 }); }
      for (let i = 0; i < n * 0.8; i++) { const a = rnd() * TAU, v = 14 + rnd() * 26, c = rnd() < 0.6 ? cA.value : cB.value; glints.emit({ x: Math.sin(a) * 4, y: 22, z: PZ + Math.cos(a) * 4, vx: Math.sin(a) * v, vy: 8 + rnd() * 26, vz: Math.cos(a) * v * 0.5 + 4, gravity: 22, drag: 1, life: 0.8 + rnd() * 0.9, s0: 1.7, s1: 0.4, rot: rnd() * 3, vr: 4, r: 0.4 + Math.sqrt(c.r), g: 0.4 + Math.sqrt(c.g), b: 0.4 + Math.sqrt(c.b), frame: i % 3 ? 4 : 5 }); } };
    const eyesAt: [number, number, number, number][] = [[2.15, 6.35, 1.35, 1.42], [1.5, 8.75, 1.6, 1.3], [1.3, 4.6, 2.25, 1.18], [1.12, 5.0, 1.95, 1.08]];
    return {
      head, air, paint, overlays: [mist],
      grade: { exposure: 0.88, contrast: 1.1, saturation: 0.97, shadows: '#1b0f3d', highlights: '#fff4e2', toning: 0.2, vignette: 0.7, vignetteColor: '#0c0520' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal <= 0.001 || t < was) { form = 0; parts.geometry = forms[0]; hold = 0; ringT = 1.2; jump.x = jump.v = squash.x = squash.v = 0; morph.x = 1; morph.v = 0; boom.value = 0; heat.value = 0; dripT = 0; cA.value.copy(BREW[0][0]); cB.value.copy(BREW[0][1]); puffs.list.length = glints.list.length = 0; } was = t;
        clock.value = t; lean.step(f, dt); ringW.step(f, dt); const hit = Math.floor(beat.pos) !== lastBeat; lastBeat = Math.floor(beat.pos);
        // the mishap
        const change = (to: number) => { form = to; parts.geometry = forms[to]; morph.x = 0.15; morph.v = 6; };
        if (f.on.mouthOpen && reveal > 0.55) { boom.value = 1; jump.kick(22); squash.kick(5); change(nextForm); nextForm = (nextForm % 3) + 1; hold = 3.4; puffBurst(Math.round(34 * detail), 1); }
        if (hold > 0) { if (x.mouthOpen < 0.35) hold -= dt; if (hold <= 0 && form) { change(0); boom.value = 0.45; squash.kick(-3); puffBurst(Math.round(12 * detail), 0.6); } }
        boom.value = damp(boom.value, 0, 2.6, dt); const brew = BREW[form], kC = 1 - Math.exp(-5 * dt); cA.value.lerp(brew[0], kC); cB.value.lerp(brew[1], kC);
        rumble = damp(rumble, clamp01(Math.max(x.browDown * 1.15, x.frown) - 0.25) * 1.5, 6, dt); heat.value = clamp01(rumble) * 0.85; power.value = (0.86 + 0.16 * beat.pulse) * (1 - 0.25 * heat.value) + 0.5 * boom.value; glad = damp(glad, x.smile, 5, dt);

        // the pot lands, sits, hops on the beat, shakes when it is cross
        const pp = pop(reveal, 0, 0.42, 1.2), j = Math.max(-0.35, jump.step(0, dt)), sq = squash.step(0, dt), shake = clamp01(rumble) * 0.045, bounce = beat.pulse * 0.018;
        pot.visible = parts.visible = glass.visible = reveal > 0.004; pot.position.set(Math.sin(t * 47) * shake * 2, (1 - Math.min(1, pp)) * 20 + j * 0.35, 0); pot.rotation.set(-0.045 + lean.rx * 0.06 + Math.sin(t * 39) * shake * 0.4, 0, 0.045 + lean.rz * 0.09 + Math.sin(t * 43) * shake * 0.5 + 0.012 * Math.sin(beat.pos * Math.PI));
        const sy = FLAT * (1 - bounce * 1.4 + sq * 0.05) * Math.min(1, pp + 0.1), sx = 1 + bounce - sq * 0.03; pot.scale.set(sx * Math.min(1, pp), sy, sx * Math.min(1, pp)); pot.position.y += 7.3 * (1 - sy);
        J.pot.position.copy(pot.position); J.pot.quaternion.copy(pot.quaternion); J.pot.scale.copy(pot.scale);
        for (const [n, s] of [['ringL', 1], ['ringR', -1]] as const) J[n].rotation.set(ringW.rx * 0.9 + 0.05 * Math.sin(t * 2.1 + s), 0, clamp01(ringW.rz * s * 0.9 + 0.08 + beat.pulse * 0.1 + clamp01(rumble) * 0.2 * Math.abs(Math.sin(t * 21))) * s * 0.9);
        // it boils over
        const flow = smooth01((reveal - 0.28) / 0.62); slime.visible = froth.visible = reveal > 0.2; if (slime.visible && ((odd = !odd) || flow < 0.99)) pour(t, flow, boom.value * 1.5); // slime is slow: every other frame will do
        for (let i = 0; i < FN; i++) { const b = foam[i]; b.at += (dt / b.len) * (1 + 1.2 * beat.pulse + 2.5 * boom.value + 2 * clamp01(rumble)); if (b.at >= 1) { b.at -= Math.floor(b.at); if (b.r > 4 && Math.random() < 0.3 && b.z > 0) glints.emit({ x: b.x + pot.position.x, y: 20.6 + pot.position.y, z: PZ + b.z + 1, vx: b.x * 0.7, vy: 7 + rnd() * 5, gravity: 30, life: 0.55, s0: 0.8, s1: 0.4, r: 0.4 + Math.sqrt(cB.value.r), g: 0.4 + Math.sqrt(cB.value.g), b: 0.4 + Math.sqrt(cB.value.b), frame: 5 }); }
          const q = b.at, s = b.R * (q < 0.9 ? 0.45 + 0.6 * Math.sin(Math.min(1, q / 0.8) * 1.57) : lerp(1.1, 0.4, (q - 0.9) / 0.1)) * (i < FN * (0.5 + 0.5 * detail) ? 1 : 0.0001) * flow, dome = 19.0 + 1.9 * (1 - (b.r / 9) ** 2); M.makeScale(s, s * 0.92, s).setPosition(b.x, dome + s * 0.32, PZ + b.z); froth.setMatrixAt(i, M); } froth.instanceMatrix.needsUpdate = true;
        // the stick stirs, faster when something is wrong
        stir += dt * (1.5 + beat.level + 7 * boom.value + 3 * clamp01(rumble)); const ps = pop(reveal, 0.55, 0.35, 1.8); J.stick.position.set(3.6 + Math.sin(stir) * 2.2, 19.6, PZ - 2.2 + Math.cos(stir) * 2.0); J.stick.rotation.set(-0.12 - Math.cos(stir) * 0.16, 0.4, -0.42 - Math.sin(stir) * 0.17); J.stick.scale.set(ps * 0.92, (ps * 0.92) / FLAT, ps * 0.92);

        // the frog, or what is left of him
        const pf = pop(reveal, 0.62, 0.36, 1.9), mo = Math.max(0.02, morph.step(1, dt)), only = (n: Name, i: number) => J[n].scale.setScalar(form === i ? 1 : 0.0001), bob = Math.sin(beat.pos * Math.PI) * 0.25;
        J.frog.position.set(-1.7, 18.9 + bob - (1 - Math.min(1, pf)) * 6 + (form === 2 ? 1.6 + 0.7 * Math.sin(t * 3.1) : 0), PZ + 4.2); J.frog.scale.set(pf * lerp(1.25, 1, mo) * 1.02, pf * mo * 1.02 / FLAT, pf * lerp(1.25, 1, mo) * 1.02); J.frog.rotation.set(0.05, 0.1 + 0.10 * Math.sin(beat.pos * Math.PI * 0.5), -0.06 + 0.07 * Math.sin(beat.pos * Math.PI) - f.roll * 0.35);
        J.fhead.scale.setScalar(form ? 0.0001 : 1); J.fbody.scale.setScalar(form ? 0.0001 : 1); J.armL.scale.setScalar(form ? 0.0001 : 1); J.armR.scale.setScalar(form ? 0.0001 : 1); only('tea', 1); only('bat', 2); only('mush', 3);
        const lk = look.step(-f.yaw * 0.5 + 0.35 * Math.sin(t * 0.7) * (1 - x.mouthOpen), dt), mouth = clamp01(gape.step(Math.max(x.mouthOpen * 1.1, x.kiss * 0.2, sip > 0 ? 0.55 : 0, glad * 0.22), dt)), nod = 0.05 * Math.sin(beat.pos * Math.PI * 2);
        J.fhead.rotation.set(nod - 0.10 * mouth, lk * 0.5, 0.05 * Math.sin(beat.pos * Math.PI)); J.jaw.rotation.set(0.04 + mouth * 0.62, 0, 0); J.jaw.scale.set(1 + 0.03 * glad, 1, 1);
        // now and then he tastes; on a smile he salutes with the spoon
        if (hit && Math.floor(beat.pos) % 16 === 9 && !form) sip = 1.1; sip = Math.max(0, sip - dt); const sp = Math.sin(clamp01(sip / 1.1) * Math.PI); J.armR.rotation.set(-0.15 + 0.6 * sp - 0.3 * glad, -1.05 * sp, 0.12 * Math.sin(beat.pos * Math.PI) + 0.62 * sp + 0.16 * glad - 0.35 * mouth); J.armL.rotation.set(0.03 * Math.sin(beat.pos * Math.PI * 2), 0, 0.04 * beat.pulse);
        const step = Math.sin(beat.pos * Math.PI); J.tea.position.y = -0.9 + 0.5 * Math.abs(step); J.tea.rotation.z = 0.1 * step - (x.mouthOpen > 0.5 ? 0.25 : 0); J.tlid.position.y = 7.05 + 0.9 * Math.max(0, beat.pulse - 0.3) + 1.4 * mouth; J.tlid.rotation.z = 0.12 * Math.sin(t * 19) * (beat.pulse + mouth); J.legL.rotation.x = 0.5 * step; J.legR.rotation.x = -0.5 * step;
        const fl = Math.sin(t * 13); J.wingL.rotation.set(0, -0.35, 0.15 + fl * 0.6); J.wingR.rotation.set(0, 0.35, -0.15 - fl * 0.6); J.bat.rotation.z = 0.08 * Math.sin(t * 2.3);
        J.cap.scale.set(1 + 0.05 * beat.pulse, 1 - 0.09 * beat.pulse + 0.05 * mouth, 1 + 0.05 * beat.pulse); J.cap.rotation.z = 0.06 * step; J.mush.rotation.z = 0.05 * step; J.mush.position.y = 2.2;
        const [ex, ey, ez, es] = eyesAt[form], wide = 1 + 0.2 * clamp01(x.browUp + x.eyesWide + boom.value), drowsy = form ? 0 : 0.3 * (1 - clamp01(x.browUp * 1.5 + x.mouthOpen * 1.6));
        for (const [n, s, shut] of [['L', 1, x.blinkL], ['R', -1, x.blinkR]] as const) { const e = J[`eye${n}`], l = J[`lid${n}`]; P.set(s * ex, ey - 4 * +(form === 0), ez); if (!form) P.applyEuler(J.fhead.rotation).add(S.set(0, 4, 0)); else if (form === 1) P.y += J.tea.position.y; e.position.copy(P); l.position.copy(P); e.scale.setScalar(es * wide); l.scale.setScalar(es * wide);
          e.rotation.set(-0.04 + 0.25 * x.mouthOpen * +(form > 0) + 0.12 * Math.sin(t * 0.9), lk * 0.9 + s * 0.12, 0); const c = Math.max(clamp01(shut * 1.25 - 0.1), drowsy, x.sleepy * 0.7, clamp01(rumble) * 0.35); l.rotation.set(lerp(-0.95, 0.62, c), e.rotation.y * 0.5 + s * 0.12, s * 0.35 * clamp01(rumble) - s * 0.14 * drowsy, 'YXZ'); }

        // ingredients keep their distance
        for (let i = 0; i < 3; i++) { const b = J[`b${i}` as Name], k = pop(reveal, 0.42 + i * 0.1, 0.36, 1.7), [bx, by, bz, br] = [[-14.6, 7.6, -3.5, 0.16], [14.4, 9.4, -4, -0.2], [15.0, -5.4, -4, 0.12]][i], o = boom.value * 5; P.set(bx * lerp(0.5, 1, Math.min(1, k)) + Math.sign(bx) * o, by + Math.sin(t * 1.25 + i * 2.1) * 0.9 + beat.pulse * 0.5 + o * 0.6, bz); b.position.copy(P); b.rotation.set(0.05 * Math.sin(t * 1.7 + i), 0.35 * Math.sin(t * 0.8 + i * 2), br + 0.12 * Math.sin(t * 1.4 + i * 1.7) + boom.value * Math.sin(t * 17 + i) * 0.7); b.scale.setScalar(Math.max(0.0001, k * [1.0, 0.95, 0.9][i])); }
        root.updateMatrixWorld(true);

        // rings of smoke, single drops, sparks, bubbles, thunder
        const px = f.roll, topX = -Math.sin(px) * 17.5, topY = Math.cos(px) * 17.5; ringT -= dt; if (ringT < 0 && reveal > 0.9) { ringT = 1.5 + rnd(); const c = cB.value; puffs.emit({ x: topX * 1.1 + (rnd() - 0.5) * 6, y: topY + 5, z: -5, vy: 5.5, vx: rnd() * 2 - 1, life: 3, s0: 3.5, s1: 12, r: 0.55 + 0.5 * Math.sqrt(c.r), g: 0.55 + 0.5 * Math.sqrt(c.g), b: 0.55 + 0.5 * Math.sqrt(c.b), a: 0.8, frame: 2, sway: 1.5 }); }
        puffs.stream((rumble > 0.25 ? 10 : 4.2) * detail * reveal, dt, () => { const a = rnd() * TAU, r = 7 * Math.sqrt(rnd()), storm = rumble > 0.25 && rnd() < 0.75, c = rnd() < 0.5 ? cA.value : cB.value; return { x: topX + Math.sin(a) * r, y: topY + 2, z: PZ + Math.cos(a) * r, vx: Math.sin(a) * 2.5, vy: 4 + rnd() * 5, life: 1.5 + rnd() * 1.4, s0: storm ? 1.6 : 0.7, s1: storm ? 3.6 : 1.4 + rnd() * 1.4, r: storm ? 1 : 0.4 + 0.7 * Math.sqrt(c.r), g: storm ? 1 : 0.4 + 0.7 * Math.sqrt(c.g), b: storm ? 1 : 0.4 + 0.7 * Math.sqrt(c.b), frame: storm ? 6 : 3, sway: 5 }; });
        glints.stream(7 * detail * reveal, dt, () => { const a = rnd() * TAU, r = 11 + rnd() * 7, c = rnd() < 0.5 ? cA.value : cB.value; return { x: Math.sin(a) * r, y: -14 + rnd() * 34, z: -6 + rnd() * 6, vy: 2 + rnd() * 3, life: 1.3 + rnd(), s0: 0.3, s1: 1.1, rot: rnd(), vr: 1, r: 0.4 + Math.sqrt(c.r), g: 0.4 + Math.sqrt(c.g), b: 0.4 + Math.sqrt(c.b), frame: 4, sway: 2 }; });
        dripT -= dt; if (dripT < 0 && reveal > 0.9) { dripT = 0.9 + rnd() * 1.2; const s = rnd() < 0.5 ? -1 : 1, c = cA.value; P.set(s * 9.2, 4, PZ + 4.5).applyEuler(new THREE.Euler(f.pitch, f.yaw, f.roll, 'YXZ')); puffs.emit({ x: P.x, y: P.y, z: P.z, vy: -2, gravity: 60, life: 0.8, s0: 1.3, s1: 1.0, r: 0.3 + Math.sqrt(c.r), g: 0.3 + Math.sqrt(c.g), b: 0.3 + Math.sqrt(c.b), frame: 5 }); }
        puffs.opacity = glints.opacity = Math.min(1, reveal * 1.6); puffs.update(dt); glints.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); for (const x of [hammered, crack, sheet]) x.dispose(); for (const g of [partsG, ...forms]) g.dispose(); paint.dispose(); mist.dispose(); },
    };
  },
};
export default def;
