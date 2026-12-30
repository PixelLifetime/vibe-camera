import { THREE, V, mat, ball, plate, put, lathe, warp, taperTube, noise3, canvasTexture, patch, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** Rusty Knight: a dented helmet whose visor will not stay up, far too much feather, and a mouse in a thimble who does the oiling. */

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

const HZ = -2.6, RX = 10.4, RF = 9.9, RB = 11.4, HINGE = V(0, 5.0, -1.8), VX = 11.5, VR = 13.0;
const NAMES = ['helm', 'visor', 'mouse', 'mhead', 'eyeL', 'eyeR', 'jaw', 'earL', 'earR', 'armL', 'armR', 'tail'] as const; type Name = (typeof NAMES)[number];
const id = (n: Name) => NAMES.indexOf(n);
const egg = (x: number, y: number, z: number, a: number, b: number, c: number, d = 4) => put(ball(1, d), x, y, z, 0, 0, 0, [a, b, c]);
const near = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Half the width of the face opening (as an angle) at a height; 0 above the forehead. */
const gate = (y: number) => (y > 7.7 ? 0 : y > 1.5 ? 0.99 * Math.sqrt(Math.max(0, 1 - ((y - 1.5) / 6.2) ** 2.4)) : 0.99 - 0.17 * smooth01((1.5 - y) / 8));
const DENTS: [number, number, number, number][] = [[1.75, 2.5, 2.6, 0.8], [-1.6, -2.5, 2.4, 0.6], [-1.35, 6.5, 2.0, 0.55], [0.8, 12.5, 2.4, 0.6], [2.6, 4, 3, 0.7], [-0.5, 13.5, 2, 0.5]];
/** Point on the helmet: a = angle, v = 0 at the lower edge, 1 at the crown. */
function skull(a: number, v: number, o: THREE.Vector3, grow = 0) {
  let y: number, r: number; if (v < 0.58) { const k = v / 0.58; y = lerp(-8.2 - 1.4 * smooth01((Math.abs(a) - 0.8) / 1.6), 8, k); r = 1 - 0.075 * (1 - k) ** 1.5 + 0.03 * Math.sin(k * Math.PI); } else { const t = ((v - 0.58) / 0.42) * Math.PI * 0.5; y = 8 + 9.2 * Math.sin(t); r = Math.max(0, Math.cos(t)) ** 0.86; }
  const s = Math.sin(a), c = Math.cos(a); let d = grow + 0.07 * noise3(s * 5, y * 0.5, c * 5); for (const [da, dy, w, dp] of DENTS) d -= dp * Math.exp(-(((near(a, da) * 10.5) / w) ** 2 + ((y - dy) / w) ** 2));
  return o.set(s * (RX * r + d), y + (v > 0.58 ? grow * (1 - r) : 0), HZ + c * ((c > 0 ? RF : RB) * r + d));
}
/** Point on the visor when it is shut: U = angle from the middle, f = height angle around the hinges. */
function visorAt(U: number, f: number, o: THREE.Vector3, grow = 0) {
  const beak = 2.7 * Math.exp(-((U / 0.36) ** 2)) * Math.exp(-(((f + 0.42) / 0.3) ** 2)), r = VR * Math.max(0.02, Math.cos(U)) ** 0.58 + grow + beak * Math.cos(U) - 0.45 * Math.exp(-(((U - 0.62) / 0.16) ** 2 + ((f + 0.62) / 0.12) ** 2));
  return o.set(Math.sin(U) * (VX + grow), Math.sin(f) * r, Math.cos(f) * r);
}
/** The visor's edges: it narrows towards the hinges. */
const VTOP = (U: number) => lerp(0.34, 0.24, Math.abs(U) / 1.42) - 0.05 * Math.exp(-((U / 0.3) ** 2)), VLOW = (U: number) => lerp(-0.98, -0.34, smooth01((Math.abs(U) - 0.45) / 0.97)) - 0.10 * Math.exp(-((U / 0.3) ** 2));

/** Old steel: shine, fine scratches, rust where `wear.x` says so, dark leather inside. */
const steel = (key: string, more = '') => patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 1.2 }), 'steel' + key, (s) => {
  s.vertexShader = 'attribute vec2 wear; varying vec3 vPo; varying vec2 vWr;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position; vWr=wear;');
  s.fragmentShader = `varying vec3 vPo; varying vec2 vWr;
    float h3(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }\n` + s.fragmentShader
    .replace('#include <color_fragment>', `${more} float na=n3(vPo*0.9+4.0), nb=n3(vPo*4.3), nc=n3(vec3(vPo.x*0.8+vPo.y*0.5,vPo.y*5.0,vPo.z*0.8))*0.6+n3(vPo*2.1+7.0)*0.4; float run=n3(vec3(vPo.x*2.6,vPo.y*0.22+2.0,vPo.z*2.6)); float ru=smoothstep(0.42,0.78,(run-0.5)*0.5*smoothstep(12.0,2.0,vPo.y)+vWr.x+(na-0.5)*0.85+(nb-0.5)*0.42+(nc-0.5)*0.3); float inside=gl_FrontFacing?0.0:1.0;
      vec3 st=vec3(0.56,0.585,0.63)*(0.80+0.24*nc)*(0.84+0.24*na); vec3 rc=mix(vec3(0.17,0.055,0.018),vec3(0.58,0.20,0.045),nb*0.7+0.3*nc); diffuseColor.rgb=mix(st,rc,ru)*vWr.y; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.085,0.045,0.028)*vWr.y,inside);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(0.24+0.12*nb+0.14*nc,0.92,ru),0.9,inside);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mix(0.96,0.12,ru),0.0,inside);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat bh=nb*(0.10+0.90*ru)+0.12*nc; normal=normalize(normal-vec3(dFdx(bh),dFdy(bh),0.0)*0.8);');
});
/** wear per point: rust 0..1 and shade 0..1. */
const wear = (g: THREE.BufferGeometry, fn: (p: THREE.Vector3, u: number, v: number) => [number, number]) => { const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv, a = new Float32Array(p.count * 2), q = V(); for (let i = 0; i < p.count; i++) { const [r, s] = fn(q.fromBufferAttribute(p, i), uv.getX(i), uv.getY(i)); a[i * 2] = r; a[i * 2 + 1] = s; } g.setAttribute('wear', new THREE.BufferAttribute(a, 2)); return g; };
const angOf = (p: THREE.Vector3) => Math.atan2(p.x / RX, (p.z - HZ) / (p.z > HZ ? RF : RB));

const helmGeometry = () => wear(grid(72, 32, (u, v, o) => {
  const vv = v < 0.62 ? (v / 0.62) * 0.58 : 0.58 + ((v - 0.62) / 0.38) * 0.42; skull(0, vv, o); const g = gate(o.y), a = lerp(g, TAU - g, u); skull(a > Math.PI ? a - TAU : a, vv, o);
}), (p, u, v) => { const a = angOf(p), low = Math.exp(-(((v) / 0.09) ** 2)), edge = Math.min(u, 1 - u); let r = 0.30 + 0.42 * low + 0.35 * Math.exp(-((edge / 0.012) ** 2)); for (const s of [-1, 1]) r += 0.65 * Math.exp(-(((p.x - s * 10) / 4) ** 2 + ((p.y - 4 + 0.35 * Math.max(0, 4 - p.y)) / 2.2) ** 2 + ((p.z + 1.8) / 2.0) ** 2)); r += 0.3 * Math.exp(-((near(a, 2.1) / 0.3) ** 2)) * clamp01((8 - p.y) / 10); return [r, 0.62 + 0.38 * smooth01((p.y + 9) / 9)]; });
const visorGeometry = () => wear(grid(60, 20, (u, v, o) => { const U = lerp(1.42, -1.42, u); visorAt(U, lerp(VTOP(U), VLOW(U), v), o); }), (p, u, v) => [0.31 + 0.5 * Math.exp(-(((Math.abs(u - 0.5) - 0.5) / 0.07) ** 2)) + 0.4 * Math.exp(-(((v - 1) / 0.05) ** 2)) + 0.28 * Math.exp(-(((p.x + 5) / 2.5) ** 2 + ((p.y + 5) / 2.5) ** 2)), 0.9 + 0.1 * Math.sin(v * 3)]);

/** Everything small: rolled edges, rivets, hinges, the mouse. */
function partsGeometry() {
  const bag = new Bag(), brass: Ink = (c, _u, _v, p) => { c.copy(C('#d9a03c')).lerp(C('#7a4a1c'), clamp01(noise3(p.x * 1.3, p.y * 1.3, p.z * 1.3) * 0.9 - 0.05)).lerp(C('#5a8f78'), clamp01(noise3(p.x * 0.8 + 9, p.y * 0.8, p.z * 0.8) - 0.35)); }, iron: Ink = (c, _u, _v, p) => { c.copy(C('#aab0ba')).lerp(C('#7a3a16'), clamp01(noise3(p.x * 1.1, p.y * 1.1, p.z * 1.1) * 1.4 - 0.2)); };
  // rolled brass edge round the face, with rivets beside it
  const rim: THREE.Vector3[] = [], at = (s: number, y: number, extra: number, grow: number) => { let v = y < 8 ? ((y + 8.2) / 16.2) * 0.58 : 0.58; const q = skull(s * (gate(y) + extra), v, V(), grow); return q; };
  const ys = [-8.2, -6.5, -4.5, -2.5, -0.5, 1.5, 3.2, 4.7, 5.8, 6.6, 7.15, 7.5, 7.66]; for (const y of ys) rim.push(at(-1, y, 0, 0.05)); rim.push(skull(0, 0.572, V(), 0.05)); for (const y of [...ys].reverse()) rim.push(at(1, y, 0, 0.05));
  bag.add(taperTube(rim, () => 0.42, 84, 7), brass, 0, 0.3, 0.95);
  for (const s of [-1, 1]) for (const y of [-7, -4.4, -1.8, 0.8, 3.2, 5.3, 6.9]) { const q = at(s, y, y > 5 ? 0.13 : 0.12, 0.04); bag.add(put(ball(0.36, 1), q.x, q.y + (y > 5 ? 0.9 : 0), q.z, 0, 0, 0, [1, 1, 1]), brass, 0, 0.3, 0.95); }
  // lower edge and the comb over the top
  { const low: THREE.Vector3[] = []; for (let i = 0; i <= 50; i++) { const g = gate(-8.2), a = lerp(g, TAU - g, i / 50); low.push(skull(a > Math.PI ? a - TAU : a, 0.004, V(), 0.05)); } bag.add(taperTube(low, () => 0.4, 56, 6), iron, 0, 0.42, 0.85);
    bag.add(grid(6, 40, (u, v, o) => { const back = v > 0.5, k = back ? (v - 0.5) * 2 : 1 - v * 2, vv = lerp(1, back ? 0.35 : 0.6, k), h = 1.35 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.5; skull(back ? Math.PI : 0, vv, o); const m = V(0, 6, HZ), d = o.clone().sub(m).normalize(), w = (u - 0.5) * 2; o.addScaledVector(d, h * (1 - Math.abs(w) ** 1.6) - 0.15); o.x = w * 0.75; }), brass, 0, 0.32, 0.95); }
  // hinges: big bolts with a slot; they need oil
  for (const s of [-1, 1]) {
    const m = new THREE.Matrix4().compose(V(s * 11.35, HINGE.y, HINGE.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -s * Math.PI / 2)), V(1, 1, 1));
    bag.add(lathe([[2.5, 0], [2.55, 0.25], [2.1, 0.55], [1.5, 0.62], [1.45, 0.95], [1.1, 1.2], [0.01, 1.28]], 22, 2).applyMatrix4(m), brass, 0, 0.3, 0.95); bag.add(put(new THREE.BoxGeometry(1.9, 0.3, 0.34), 0, 1.22, 0, 0, 0.6 * s, 0).applyMatrix4(m), '#2a1a10', 0, 0.9, 0.2);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bag.add(put(ball(0.24, 1), Math.sin(a) * 2.05, 0.48, Math.cos(a) * 2.05).applyMatrix4(m), iron, 0, 0.35, 0.9); }
  }
  // visor: rolled edges, rivets, a little knob to lift it
  for (const e of [VTOP, VLOW]) { const pts: THREE.Vector3[] = []; for (let i = 0; i <= 44; i++) { const U = lerp(-1.4, 1.4, i / 44); pts.push(visorAt(U, e(U), V(), 0)); } bag.add(taperTube(pts, () => (e === VTOP ? 0.3 : 0.42), 58, 7), e === VTOP ? iron : brass, id('visor'), 0.32, 0.92); }
  { const ridge: THREE.Vector3[] = []; for (let i = 0; i <= 16; i++) ridge.push(visorAt(0, lerp(0.27, -1.05, i / 16), V(), 0.02)); bag.add(taperTube(ridge, () => 0.32, 24, 6), brass, id('visor'), 0.32, 0.92); }
  for (const s of [-1, 1]) for (const [U, f] of [[0.5, 0.2], [0.95, 0.17], [1.2, -0.05], [1.05, -0.45], [0.4, -0.95]]) { visorAt(s * U, f, V(), 0.05); const q = visorAt(s * U, f, V(), 0.05); bag.add(put(ball(0.33, 1), q.x, q.y, q.z), brass, id('visor'), 0.3, 0.95); }
  { const q = visorAt(-0.8, -0.72, V(), 0), d = V(q.x, q.y, q.z).normalize(); bag.add(taperTube([q, q.clone().addScaledVector(d, 1.1)], () => 0.26, 4, 8), brass, id('visor'), 0.3, 0.95).add(put(ball(0.62, 3), q.x + d.x * 1.5, q.y + d.y * 1.5, q.z + d.z * 1.5), '#c22026', id('visor'), 0.25); }

  // --- the squire: a mouse with a thimble on his head. Stands on y = 0, looks along +z
  const fur: Ink = (c, _u, _v, p, n) => { c.copy(C('#a98b74')).lerp(C('#e8d5bd'), smooth01((n.z * 0.5 - n.y * 0.6 - 0.25) * 2)).lerp(C('#7d6250'), clamp01(noise3(p.x * 3, p.y * 2, p.z * 3) * 0.6 + n.y * 0.25)); }, pink = '#f5a3a0';
  bag.add(warp(egg(0, 2.1, 0, 1.55, 2.0, 1.35, 4), (v) => { v.x *= 1.12 - 0.13 * v.y; v.z *= 1.1 - 0.1 * v.y; }), fur, id('mouse'), 0.9);
  // tabard: one half teal, one half cream, a brass belt, a snail on the chest
  bag.add(grid(36, 9, (u, v, o) => { const a = u * TAU, y = 3.75 - v * 3.1, r = 0.72 + 0.98 * Math.sin(Math.min(1, v * 1.15) * 1.5) + 0.16 * v * v * (1 + 0.6 * Math.sin(a * 6)); o.set(Math.sin(a) * r * 1.03, y, Math.cos(a) * r * 0.93); }, true), (c, u, v) => { c.copy(C(u < 0.5 ? '#117f86' : '#f2e3c0')); if (v > 0.88) c.copy(C('#d9a03c')); }, id('mouse'), 0.85);
  bag.add(put(new THREE.TorusGeometry(1.62, 0.16, 7, 28), 0, 1.95, 0, Math.PI / 2, 0, 0, [1.02, 0.94, 1]), '#5a3218', id('mouse'), 0.6).add(put(new THREE.TorusGeometry(0.3, 0.09, 6, 12), 0, 1.95, 1.58), '#ffc861', id('mouse'), 0.25, 1);
  for (const s of [-1, 1]) bag.add(egg(s * 0.85, 0.18, 0.75, 0.5, 0.3, 0.95, 3), pink, id('mouse'), 0.6);
  bag.add(warp(egg(0, 1.25, 0, 1.85, 1.62, 1.6, 7), (v) => { if (v.z > 0) { const k = Math.exp(-(((v.y - 0.8) / 0.95) ** 2 + (v.x / 1.05) ** 2)); v.z += 1.25 * k; } }), (c, u, v, p, n) => { (fur as any)(c, u, v, p, n); c.lerp(C('#ff9c8c'), 0.6 * Math.exp(-((Math.hypot(Math.abs(p.x) - 1.25, p.y - 0.75, p.z - 1.15) / 0.5) ** 2))); }, id('mhead'), 0.9);
  bag.add(egg(0, 1.12, 2.85, 0.42, 0.34, 0.32, 3), '#e8596a', id('mhead'), 0.25);
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) bag.add(taperTube([V(s * 0.5, 0.75 + k * 0.08, 2.35), V(s * 1.5, 0.75 + k * 0.32, 2.35), V(s * 2.6, 0.7 + k * 0.62, 2.0)], (q) => 0.035 * (1 - q * 0.7), 6, 4), '#fff6e8', id('mhead'), 0.5);
  bag.add(warp(egg(0, 0, 0, 0.62, 0.36, 0.75, 4), (v) => { if (v.y > 0) v.y *= 0.2; }), (c, _u, _v, _p, n) => { c.copy(C(n.y > 0.5 ? '#a82f42' : '#ead8c2')); }, id('jaw'), 0.8); for (const s of [-1, 1]) bag.add(put(new THREE.BoxGeometry(0.2, 0.42, 0.1), s * 0.12, 0.42, 2.42), '#fffdf2', id('mhead'), 0.3);
  for (const [n, s] of [['earL', 1], ['earR', -1]] as const) bag.add(put(warp(ball(1, 4), (v) => { const r = Math.hypot(v.x, v.y); v.z = v.z * 0.16 - 0.32 * (1 - r * r); v.x *= 1.32; v.y *= 1.38; }), s * 0.55, 1.0, 0, 0, s * 0.35, 0), (c, _u, _v, p, nn) => { const r = Math.hypot((p.x - s * 0.55) / 1.3, (p.y - 1.0) / 1.38); c.copy(C(nn.z > 0.1 && r < 0.78 ? '#f7aaa2' : '#a98b74')); }, id(n), 0.85);
  for (const n of ['eyeL', 'eyeR'] as const) bag.add(egg(0, 0, 0, 0.42, 0.5, 0.32, 2), '#140d10', id(n), 0.06).add(put(ball(0.15, 2), 0.12, 0.18, 0.27), '#ffffff', id(n), 0.2, 0, 1).add(put(ball(0.07, 1), -0.13, -0.17, 0.27), '#ffffff', id(n), 0.2, 0, 0.7);
  // the thimble, dimpled, with a feather nearly as silly as the big one
  { const m = new THREE.Matrix4().compose(V(0.1, 2.55, 0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, 0, -0.14)), V(1, 1, 1)); bag.add(lathe([[1.5, 0], [1.55, 0.16], [1.36, 0.3], [1.3, 0.6], [1.18, 1.5], [0.95, 1.95], [0.01, 2.05]], 26, 2).applyMatrix4(m), (c, _u, _v, p) => { const y = p.y - 2.55, a = Math.atan2(p.x, p.z), d = (Math.sin(a * 15 + Math.floor(y * 4) * 1.57) > 0.35 && y > 0.45 && Math.sin(y * 25) > 0) ? 0.42 : 1; c.copy(C('#d5dae2')).multiplyScalar(d); }, id('mhead'), 0.24, 0.95);
    for (let i = 0; i < 9; i++) { const k = i / 8, a = -0.9 + k * 1.5; bag.add(taperTube([V(0, 1.9, -0.2), V(Math.sin(a) * 0.8, 1.9 + Math.cos(a) * 0.95, -0.25), V(Math.sin(a) * 1.75, 1.85 + Math.cos(a) * 1.5 - 0.35 * k, -0.2 + 0.1 * (i % 2))], (q) => 0.2 * (1 - q * 0.75), 7, 5).applyMatrix4(m), i % 2 ? '#e0242c' : '#ff5a3c', id('mhead'), 0.8); } }
  // arms, oil can with a long spout
  const sleeve = '#117f86'; bag.add(taperTube([V(0, 0, 0), V(-0.7, -0.6, 0.4), V(-0.9, -1.2, 0.95)], (k) => 0.44 - 0.1 * k, 9, 8), (c, _u, v) => { c.copy(C(v < 0.6 ? '#f2e3c0' : '#a98b74')); }, id('armL'), 0.85).add(egg(-0.95, -1.35, 1.1, 0.36, 0.34, 0.36, 3), pink, id('armL'), 0.6);
  bag.add(taperTube([V(0, 0, 0), V(0.85, -0.25, 0.5), V(1.5, 0.15, 1.05)], (k) => 0.44 - 0.1 * k, 9, 8), (c, _u, v) => { c.copy(C(v < 0.6 ? sleeve : '#a98b74')); }, id('armR'), 0.85).add(egg(1.6, 0.2, 1.15, 0.38, 0.36, 0.38, 3), pink, id('armR'), 0.6);
  { const m = new THREE.Matrix4().compose(V(2.15, -0.35, 1.45), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, -0.25)), V(1, 1, 1)), cop = (g: THREE.BufferGeometry, k: string, r = 0.2) => bag.add(g.applyMatrix4(m), k, id('armR'), r, 0.95);
    cop(lathe([[0.01, -0.75], [1.05, -0.72], [1.12, -0.5], [0.98, 0.05], [0.42, 0.62], [0.26, 0.95], [0.3, 1.1]], 18, 2), '#e2602f'); cop(taperTube([V(0, 0.9, 0), V(0.25, 1.75, 0), V(1.2, 2.25, 0.05), V(2.4, 1.9, 0.1), V(3.3, 0.9, 0.1)], (k) => 0.2 - 0.1 * k, 20, 7), '#f0b45a'); cop(taperTube([V(-0.8, 0.2, 0), V(-1.55, 0.35, 0), V(-1.5, -0.45, 0), V(-0.95, -0.55, 0)], () => 0.12, 12, 6), '#f0b45a'); }
  bag.add(taperTube([V(0, 0.4, -1.2), V(-1.2, 0.2, -2.0), V(-2.6, 0.9, -1.6), V(-3.2, 2.2, -1.0), V(-2.7, 3.2, -0.8)], (k) => 0.24 * (1 - k * 0.75) + 0.02, 24, 7), (c, _u, v) => { c.copy(C('#f0a7a0')).multiplyScalar(0.88 + 0.12 * Math.sin(v * 90)); }, id('tail'), 0.6);
  return bag.done();
}

/** Ostrich feathers, every barb a strip; each point knows where it is when the plume hangs and when it stands. */
function plumeGeometry() {
  const hang: number[] = [], stand: number[] = [], nor: number[] = [], col: number[] = [], k0: number[] = [], idx: number[] = [], c = new THREE.Color(), t0 = V(), t1 = V(), s0 = V(), s1 = V(), p0 = V(), p1 = V(), Zf = V(0, 0, 1);
  // [hanging points], [standing points], barb length, colour shift
  const F: [THREE.Vector3[], THREE.Vector3[], number, number][] = [
    [[V(0, 0, 0), V(-2.6, 4.4, 0), V(-7.0, 5.4, 1.2), V(-11.0, 2.4, 2.4), V(-12.8, -3.0, 2.6)], [V(0, 0, 0), V(-1.6, 3.8, 0), V(-3.6, 7.6, 0.4), V(-6.2, 10.6, 1.0), V(-9.2, 11.6, 1.6)], 3.7, 0],
    [[V(0, 0, 0.4), V(-1.0, 5.0, 0.6), V(-4.0, 8.2, 1.6), V(-8.0, 7.6, 3.0), V(-10.4, 4.6, 3.6)], [V(0, 0, 0.4), V(-0.2, 4.6, 0.4), V(-0.8, 9.0, 0.6), V(-2.6, 12.4, 1.2), V(-5.0, 13.6, 2)], 3.5, 0.35],
    [[V(0, 0, -0.5), V(1.0, 5.4, -1.2), V(-0.6, 9.4, -0.8), V(-4.0, 10.8, 0.4), V(-7.0, 9.6, 1.2)], [V(0, 0, -0.5), V(1.2, 4.6, -1), V(2.4, 8.8, -1), V(2.8, 12.2, -0.4), V(1.6, 14.4, 0.6)], 3.4, 0.7],
    [[V(0, 0, -1), V(3.6, 4.6, -2.4), V(7.6, 5.6, -2.8), V(10.8, 3.0, -2.6), V(12.0, -1.0, -2.2)], [V(0, 0, -1), V(3.0, 4.2, -2.4), V(6.0, 7.8, -2.8), V(9.0, 9.6, -2.6), V(11.4, 9.0, -2.2)], 3.1, 0.15],
  ];
  const push = (a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, k: number, f: number) => { hang.push(a.x, a.y, a.z); stand.push(b.x, b.y, b.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); k0.push(k, f); };
  F.forEach(([h, s, bl, sh], fi) => {
    const ch = new THREE.CatmullRomCurve3(h), cs = new THREE.CatmullRomCurve3(s), N = 58;
    for (let i = 0; i <= N; i++) for (const side of [-1, 1]) {
      const k = i / N, j = noise3(i * 1.7, side * 3, fi * 5), len = bl * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.16 + 0.80 * k)) ** 0.7) * (1 + 0.22 * j); ch.getPointAt(k, p0); cs.getPointAt(k, p1); ch.getTangentAt(k, t0); cs.getTangentAt(k, t1); s0.crossVectors(t0, Zf).normalize().multiplyScalar(side); s1.crossVectors(t1, Zf).normalize().multiplyScalar(side);
      const base = hang.length / 3, lean = 0.55 + 0.5 * k, w = 0.42;
      for (let q = 0; q <= 4; q++) { const e = q / 4, curl = e * e, ww = w * (1 - 0.8 * e) * (0.7 + 0.3 * j), out = len * (e - 0.18 * curl), up = len * lean * e * 0.8, dz = 0.9 * Math.sin(e * 2.6) + 0.5 * j - 0.7 * curl;
        c.set('#5e020b').lerp(C('#c4040f'), clamp01(e * 1.5 + 0.1)).lerp(C('#f23a12'), clamp01(e - 0.55) * (0.5 + sh)).multiplyScalar(0.82 + 0.3 * Math.abs(j) + 0.1 * Math.sin(i * 2.1)); const n = V(side * e * 0.55, 0.25 + 0.3 * e, 0.8).normalize();
        for (const d of [-1, 1]) { const a = V().copy(p0).addScaledVector(s0, out).addScaledVector(t0, up + d * ww); a.z += dz; a.y -= curl * len * 0.34; const b = V().copy(p1).addScaledVector(s1, out).addScaledVector(t1, up + d * ww); b.z += dz; b.y -= curl * len * 0.16; push(a, b, n, k, fi); }
        if (q) { const x = base + (q - 1) * 2; idx.push(x, x + 1, x + 2, x + 2, x + 1, x + 3); } }
    }
    const qb = hang.length / 3; for (let i = 0; i <= 20; i++) { const k = i / 20; ch.getPointAt(k, p0); cs.getPointAt(k, p1); ch.getTangentAt(k, t0); cs.getTangentAt(k, t1); s0.crossVectors(t0, Zf).normalize(); s1.crossVectors(t1, Zf).normalize(); c.set('#ffd9b0'); for (const d of [-1, 1]) push(V().copy(p0).addScaledVector(s0, d * 0.16 * (1 - k * 0.8)).add(V(0, 0, 0.55)), V().copy(p1).addScaledVector(s1, d * 0.16 * (1 - k * 0.8)).add(V(0, 0, 0.55)), V(0, 0.3, 1).normalize(), k, fi); if (i) { const x = qb + (i - 1) * 2; idx.push(x, x + 1, x + 2, x + 2, x + 1, x + 3); } }
  });
  const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(hang)); g.setAttribute('aUp', f(stand)); g.setAttribute('normal', f(nor)); g.setAttribute('color', f(col)); g.setAttribute('aK', f(k0, 2)); g.setIndex(idx); return g;
}

/** Our animal: a snail in arms, crowned and in no hurry. Drawn in a box of about 200 x 200 around 0. */
function snail(c: CanvasRenderingContext2D, body: string, shell: string, ink: string) {
  c.save(); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = ink; c.lineWidth = 9;
  c.fillStyle = body; c.beginPath(); c.moveTo(-96, 74); c.bezierCurveTo(-50, 48, 6, 62, 32, 44); c.bezierCurveTo(52, 28, 40, -8, 50, -34); c.bezierCurveTo(58, -60, 98, -56, 96, -22); c.bezierCurveTo(94, 10, 98, 52, 66, 74); c.closePath(); c.fill(); c.stroke();
  for (const [x, y] of [[58, -92], [94, -88]]) { c.beginPath(); c.moveTo(74, -46); c.quadraticCurveTo(x * 0.95 + 3, -66, x, y); c.lineWidth = 13; c.strokeStyle = ink; c.stroke(); c.lineWidth = 6; c.strokeStyle = body; c.stroke(); c.lineWidth = 6; c.strokeStyle = ink; c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(x + 3, y, 4.5, 0, TAU); c.fill(); }
  c.lineWidth = 9; c.fillStyle = shell; c.beginPath(); c.arc(-22, 0, 62, 0, TAU); c.fill(); c.stroke(); c.beginPath(); for (let i = 0; i <= 70; i++) { const a = i * 0.215 + 0.6, r = 58 * (1 - i / 76); c.lineTo(-22 + Math.cos(a) * r, Math.sin(a) * r); } c.lineWidth = 8; c.stroke();
  c.lineWidth = 6; c.beginPath(); c.arc(86, -14, 14, 0.4, 1.7); c.stroke();
  c.fillStyle = '#ffc83a'; c.beginPath(); c.moveTo(-54, -58); c.lineTo(-62, -98); c.lineTo(-40, -80); c.lineTo(-22, -106); c.lineTo(-4, -80); c.lineTo(18, -98); c.lineTo(10, -58); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

const def: VibeDef = {
  id: 'knight',
  colors: ['#c8232c', '#d5dae2'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), helm = new THREE.Group(), visor = new THREE.Group(); head.add(helm); helm.add(visor); visor.position.copy(HINGE);

    helm.add(new THREE.Mesh(keep('helm', helmGeometry), steel('helm')));
    // slits for the eyes and holes for the breath are cut by the shader
    const visorM = steel('visor', `float vph=atan(vPo.y,vPo.z)*${VR.toFixed(1)}; vec2 vq=vec2(abs(vPo.x)-4.3,vph+2.25+0.10*(abs(vPo.x)-4.3)); vec2 vd=abs(vq)-vec2(2.9,0.42); float hole=length(max(vd,0.0))-0.22; vec2 hc=vec2(abs(vPo.x)-3.0,vph+6.0); vec2 hi=vec2(clamp(floor(hc.x/1.35+0.5),0.0,3.0),clamp(floor(hc.y/1.35+0.5),-2.0,1.0)); float hd=length(hc-hi*1.35)-0.40; hole=min(hole,hd); if(hole<0.0) discard; float lipd=smoothstep(0.34,0.05,hole);`);
    patch(visorM, 'lip', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=1.0-0.75*lipd;\n#include <opaque_fragment>'); }); visor.add(new THREE.Mesh(keep('visor', visorGeometry), visorM));

    // --- small parts and the mouse
    const J = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<Name, THREE.Group>, root = new THREE.Group(); root.add(J.helm); J.helm.add(J.visor, J.mouse); J.visor.position.copy(HINGE); J.mouse.add(J.mhead, J.armL, J.armR, J.tail); J.mhead.add(J.eyeL, J.eyeR, J.jaw, J.earL, J.earR);
    J.mhead.position.set(0, 3.55, 0.15); J.eyeL.position.set(0.78, 1.75, 1.42); J.eyeR.position.set(-0.78, 1.75, 1.42); J.jaw.position.set(0, 0.42, 1.75); J.earL.position.set(1.05, 2.05, -0.35); J.earR.position.set(-1.05, 2.05, -0.35); J.armL.position.set(-1.1, 3.25, 0.3); J.armR.position.set(1.1, 3.25, 0.3);
    const parts = new THREE.Mesh(keep('parts', partsGeometry), rig(NAMES.map((n) => J[n]), { envMapIntensity: 1.3 })); parts.frustumCulled = false; head.add(parts);

    // --- plume
    const U = { uUp: { value: 0 }, uLean: { value: new THREE.Vector2() }, uT: { value: 0 } }, plumeM = patch(mat.std({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.35 }), 'plume', (s) => { Object.assign(s.uniforms, U); s.vertexShader = 'attribute vec3 aUp; attribute vec2 aK; uniform float uUp,uT; uniform vec2 uLean; varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', 'float k=aK.x, q=clamp(uUp,-0.15,1.25); vec3 transformed=mix(position,aUp,q); float l=k*(0.35+0.65*k); transformed.x+=uLean.x*l*9.0+sin(uT*2.3+aK.y*1.7+k*3.2)*0.42*l+sin(uT*31.0+k*9.0)*0.16*l*max(0.0,q); transformed.z+=uLean.y*l*8.0+cos(uT*1.9+aK.y*2.3+k*2.6)*0.4*l; transformed.y+=sin(uT*2.9+aK.y+k*4.0)*0.22*l; vK=k;'); s.fragmentShader = 'varying float vK;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=outgoingLight*0.82+diffuseColor.rgb*0.12; outgoingLight*=0.55+0.45*smoothstep(0.0,0.25,vK);\n#include <opaque_fragment>'); });
    const plume = new THREE.Mesh(keep('plume', plumeGeometry), plumeM); plume.frustumCulled = false; const socket = new THREE.Group(); socket.position.set(0, 16.6, -6.2); socket.add(plume); helm.add(socket);

    // --- mail over the shoulders
    const rings = (mode: 0 | 1) => canvasTexture(128, 128, (c) => { c.fillStyle = mode ? '#202020' : '#1e2024'; c.fillRect(0, 0, 128, 128); c.lineWidth = 6; for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) { const px = x * 32 + (y & 1 ? 16 : 0) + 8, py = y * 32 + 8; const g = c.createLinearGradient(px - 14, py - 14, px + 14, py + 14); g.addColorStop(0, mode ? '#ffffff' : '#ffffff'); g.addColorStop(1, mode ? '#606060' : '#9aa0aa'); c.strokeStyle = g; c.beginPath(); c.arc(px, py, 15, y & 1 ? Math.PI * 0.95 : -0.15, y & 1 ? TAU + 0.15 : Math.PI + 0.15); c.stroke(); c.beginPath(); c.arc(px, py, 15, y & 1 ? 0 : Math.PI, y & 1 ? Math.PI : TAU); c.globalAlpha = 0.75; c.stroke(); c.globalAlpha = 1; } }, { linear: mode === 1, repeat: [30, 11] });
    const mailMap = rings(0), mailBump = rings(1), mail = new THREE.Group();
    const mailAt = (a: number, v: number, o: THREE.Vector3) => { const f = Math.cos(a), side = Math.abs(Math.sin(a)), k = Math.pow(v, 0.85), fold = (0.25 + 0.55 * v) * Math.sin(a * 7 + 1.2 * Math.sin(a * 3)) * v; const rx = lerp(8.4, 20.5, k) + fold, rz = lerp(8.2, 12.6, k) + fold; const top = -9.6 - 2.6 * smooth01(f * 1.2 - 0.1), y = lerp(top, -21.5 - 4.5 * (1 - side) * smooth01(f + 0.5), Math.pow(v, 1.25)); return o.set(Math.sin(a) * rx, y - 0.9 * Math.sin(v * Math.PI) * side * 0, -3.6 + f * rz); };
    const NZ = 26, mailG = keep('mail', () => { const g = grid(NZ * 4, 18, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, t = Math.abs(((u * NZ) % 1) * 2 - 1); mailAt(a, v, o); if (v > 0.85) o.y -= (1 - t) * 1.7 * ((v - 0.85) / 0.15); }, true); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, (_, i) => { const v = g.attributes.uv.getY(i), a = g.attributes.uv.getX(i) * TAU, l = lerp(0.32, 1, smooth01(v * 2.6)) * (0.85 + 0.15 * Math.sin(a * 7)); return v > 0.93 ? [1.25 * l, 0.82 * l, 0.36 * l] : [l, l, l * 1.03]; }).flat(), 3)); return g; });
    mail.add(new THREE.Mesh(mailG, mat.std({ color: '#ffffff', map: mailMap, bumpMap: mailBump, bumpScale: 2.2, metalness: 0.8, roughness: 0.38, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.9 }))); torso.add(mail);

    // --- shield, crooked, with a snail
    const shieldT = canvasTexture(512, 640, (c, w, h) => {
      c.fillStyle = '#117f86'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2e3c0'; c.beginPath(); c.moveTo(w, 0); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill(); c.fillStyle = '#c8232c'; c.beginPath(); c.moveTo(w * 0.86, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.12); c.lineTo(w * 0.12, h); c.lineTo(0, h); c.lineTo(0, h * 0.94); c.closePath(); c.fill();
      c.save(); c.translate(w * 0.5, h * 0.42); c.scale(1.72, 1.72); snail(c, '#f7d9a0', '#e8772e', '#2a1712'); c.restore();
      for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h, a = -0.6 + rnd() * 0.7, l = 14 + rnd() * 80; c.strokeStyle = `rgba(${rnd() < 0.5 ? '40,25,20' : '225,225,225'},${0.2 + rnd() * 0.45})`; c.lineWidth = 1 + rnd() * 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
      for (let i = 0; i < 26; i++) { const a = rnd() * TAU, x = w / 2 + Math.cos(a) * w * 0.47, y = h * 0.42 + Math.sin(a) * h * 0.44, r = 14 + rnd() * 34, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(120,56,20,0.65)'); g.addColorStop(1, 'rgba(120,56,20,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    });
    const heater = (s: THREE.Shape | THREE.Path, k = 1) => { s.moveTo(-6 * k, 6.4 * k); s.quadraticCurveTo(0, 7.4 * k, 6 * k, 6.4 * k); s.bezierCurveTo(6.5 * k, 0.5 * k, 5.2 * k, -5.4 * k, 0, -8.6 * k); s.bezierCurveTo(-5.2 * k, -5.4 * k, -6.5 * k, 0.5 * k, -6 * k, 6.4 * k); }, bend = (g: THREE.BufferGeometry) => warp(g, (v) => { v.z -= v.x * v.x * 0.045 + v.y * v.y * 0.006; v.z -= 0.7 * Math.exp(-(((v.x - 3.4) / 1.6) ** 2 + ((v.y - 3.6) / 1.5) ** 2)); });
    const shield = new THREE.Group(), faceG = keep('shield', () => { const g = grid(20, 26, (u, v, o) => { const y = lerp(6.9, -8.5, v), w = y > 6.4 ? 6 : 6.15 * Math.sqrt(Math.max(0, 1 - (Math.max(0, 3.2 - y) / 11.8) ** 2.1)); o.set((u * 2 - 1) * w, y + (1 - (u * 2 - 1) ** 2) * 0.35 * (1 - v), 0.25); }); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 12.6 + 0.5, (p.getY(i) + 8.9) / 16.2); return bend(g); });
    shield.add(new THREE.Mesh(faceG, mat.std({ map: shieldT, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide, envMapIntensity: 1.1 })));
    const rimG = keep('shieldrim', () => { const pts = new THREE.Shape(); heater(pts); const l = pts.getSpacedPoints(80).map((p) => V(p.x, p.y, 0.3)); for (const v of l) { v.z -= v.x * v.x * 0.045 + v.y * v.y * 0.006; } const bag = new Bag(); bag.add(taperTube(l, () => 0.46, 100, 6), (c, _u, _v, p) => { c.copy(C('#c9ced6')).lerp(C('#8a4a20'), clamp01(noise3(p.x * 0.9, p.y * 0.9, 2) * 1.6 - 0.25)); }, 0, 0.32, 0.9); for (let i = 0; i < 14; i++) { const p = l[Math.floor((i / 14) * 80)]; bag.add(put(ball(0.42, 1), p.x * 0.99, p.y * 0.99, p.z + 0.42), '#ffc861', 0, 0.25, 1); } return bag.done(); });
    const still = new THREE.Group(); shield.add(new THREE.Mesh(rimG, rig([still], { envMapIntensity: 1.3 }, 'rim'))); torso.add(shield);

    // --- two banners that unroll
    const bannerT = canvasTexture(256, 512, (c, w, h) => { c.fillStyle = '#c8232c'; c.fillRect(0, 0, w, h); c.fillStyle = '#a5141f'; for (let i = 0; i < 9; i++) c.fillRect(0, i * 60, w, 2); c.fillStyle = '#f2e3c0'; c.fillRect(0, h * 0.62, w, h * 0.13); c.fillStyle = '#117f86'; c.fillRect(0, h * 0.75, w, h * 0.25); c.fillStyle = '#ffc83a'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h); c.fillRect(0, h * 0.605, w, 8); c.fillRect(0, h * 0.75, w, 8); c.save(); c.translate(w / 2 - 4, h * 0.34); c.scale(0.98, 0.98); snail(c, '#f7d9a0', '#f2e3c0', '#2a1712'); c.restore();
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(0, h); c.lineTo(w / 2, h * 0.86); c.lineTo(w, h); c.fill(); });
    const drop = { value: 0 }, bannerM = patch(mat.satin('#ffffff', { map: bannerT, alphaTest: 0.5, roughness: 0.6, metalness: 0 }), 'banner', (s) => { s.uniforms.uDrop = drop; s.uniforms.uT = U.uT; s.vertexShader = 'attribute vec3 aB; uniform float uDrop,uT;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'float an0=max(0.0,aB.y-uDrop*18.0)/0.8; vec3 objectNormal=vec3(cos(uT*2.6+aB.y*0.5+aB.z)*0.35,0.5*step(0.001,an0)*cos(an0*0.5),1.0);').replace('#include <begin_vertex>', 'float L=uDrop*18.0, s1=aB.y; vec3 transformed; if(s1<L){ float w=s1/18.0; transformed=vec3(aB.x+sin(uT*1.7+aB.z)*0.5*w,-s1,sin(uT*2.6+s1*0.5+aB.x*0.5+aB.z)*0.55*w); } else { float r=0.55+0.035*(18.0-s1), an=(s1-L)/r; transformed=vec3(aB.x+sin(uT*1.7+aB.z)*0.5*L/18.0,-L-sin(an)*r,(1.0-cos(an))*r+0.1); } transformed+=vec3(aB.z*15.0,0.0,0.0);'); });
    const bannerG = new THREE.BufferGeometry(); { const pos: number[] = [], uv: number[] = [], idx: number[] = []; for (const s of [-1, 1]) { const b = pos.length / 3; for (let i = 0; i <= 44; i++) for (let j = 0; j <= 8; j++) { pos.push((j / 8 - 0.5) * 7.4, (i / 44) * 18, s); uv.push(s < 0 ? 1 - j / 8 : j / 8, 1 - i / 44); if (i && j) { const q = b + i * 9 + j; idx.push(q - 10, q - 1, q - 9, q - 9, q - 1, q); } } } bannerG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bannerG.setAttribute('aB', new THREE.Float32BufferAttribute(pos, 3)); bannerG.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3)); bannerG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bannerG.setIndex(idx); }
    const banner = new THREE.Mesh(bannerG, bannerM); banner.frustumCulled = false; const flags = new THREE.Group(); flags.add(banner); air.add(flags);
    flags.add(new THREE.Mesh(keep('poles', () => { const bag = new Bag(); for (const s of [-15, 15]) { bag.add(put(new THREE.CylinderGeometry(0.26, 0.26, 9, 8), s, 0.1, 0, 0, 0, Math.PI / 2), '#8a5a2c', 0, 0.6); for (const e of [-1, 1]) bag.add(put(ball(0.62, 2), s + e * 4.6, 0.1, 0), '#ffc861', 0, 0.24, 1); bag.add(taperTube([V(s - 3.6, 0.2, 0), V(s - 1.8, 2.0, 0), V(s, 3.2, -0.2), V(s + 1.8, 2.0, 0), V(s + 3.6, 0.2, 0)], () => 0.12, 20, 5), '#ffd98a', 0, 0.5); } return bag.done(); }), rig([still], { envMapIntensity: 1.3 }, 'pole')));

    // --- sparks, oil, squeaks
    const sheet = canvasTexture(256, 64, (c) => { const cell = (i: number, fn: () => void) => { c.save(); c.translate(i * 64 + 32, 32); fn(); c.restore(); };
      cell(0, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.2, 'rgba(255,240,200,0.8)'); g.addColorStop(1, 'rgba(255,180,80,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 4 : 28; c.lineTo(Math.sin(a) * r, Math.cos(a) * r); } c.fill(); });
      cell(1, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -28); c.bezierCurveTo(6, -10, 17, 0, 17, 11); c.arc(0, 11, 17, 0, Math.PI); c.bezierCurveTo(-17, 0, -6, -10, 0, -28); c.fill(); });
      cell(2, () => { c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = 'round'; for (const r of [9, 18, 27]) { c.beginPath(); c.arc(-16, 0, r, -0.75, 0.75); c.stroke(); } });
      cell(3, () => { for (let i = 0; i < 14; i++) { const a = rnd() * TAU, r = rnd() * 12, x = Math.cos(a) * r, y = Math.sin(a) * r, q = 10 + rnd() * 8, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); } }); });
    const sparks = new Particles({ max: 90, map: sheet, cols: 4, blending: 'add', fadeIn: 0.02, fadeOut: 0.4, renderOrder: 55 }), oil = new Particles({ max: 60, map: sheet, cols: 4, fadeIn: 0.05, fadeOut: 0.3, renderOrder: 52 }); head.add(oil.mesh); air.add(sparks.mesh);

    // --- face: shade of the helmet, a smear of oil, warm cheeks
    const paint = new FacePaint(); paint.shadeTop(0.13, 0.75);
    { const m = paint.make; // our snail, painted on one cheek the way supporters do, and two stripes on the other
      { const [x, y] = paint.at(425); m.save(); m.translate(x + 30, y - 40); m.rotate(-0.12); m.scale(0.50, 0.50); snail(m, '#f7d9a0', '#ee7a2a', '#1d1014'); m.restore(); }
      { const [x, y] = paint.at(205); m.save(); m.translate(x - 26, y - 44); m.rotate(0.2); for (const [dy, c] of [[-17, 'rgba(200,28,38,0.92)'], [13, 'rgba(14,128,136,0.92)']] as const) { m.fillStyle = c; m.beginPath(); m.moveTo(-46, dy - 9); for (let k = 0; k <= 10; k++) m.lineTo(-46 + k * 9, dy - 10 + 2.2 * Math.sin(k * 2.1 + dy)); for (let k = 10; k >= 0; k--) m.lineTo(-46 + k * 9 + 3 * Math.sin(k * 3 + dy), dy + 10 + 2.4 * Math.sin(k * 1.7 + dy)); m.closePath(); m.fill(); } m.restore(); }
      for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 18, y - 34, 60, 44, 0, 0, TAU); paint.soft(m, p, 'rgba(226,74,48,0.16)', 26); }
      const f = paint.fx, l = f.createLinearGradient(60, 0, 190, 0), q = f.createLinearGradient(964, 0, 834, 0); for (const g of [l, q]) { g.addColorStop(0, 'rgb(0,130,0)'); g.addColorStop(1, 'rgb(0,0,0)'); } f.fillStyle = l; f.fillRect(0, 0, 200, 1024); f.fillStyle = q; f.fillRect(824, 0, 200, 1024); }

    // --- light through a high window, dust in it, and a shout one can see
    const cry = { value: 9 }, light = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); float b=q.x*0.86-q.y*0.52, n=noise(vec2(b*7.0,3.0+uTime*0.03)); float shaft=smoothstep(0.35,0.85,n)*smoothstep(-0.1,0.9,uv.y)*0.13; vec2 g=q*26.0+vec2(uTime*0.35,-uTime*0.22); vec2 c=floor(g); float h=hash21(c); vec2 d=fract(g)-0.5-0.3*vec2(sin(uTime+h*20.0),cos(uTime*0.8+h*31.0)); float mote=smoothstep(0.10,0.0,length(d))*step(0.93,h)*(0.4+0.6*sin(uTime*2.0+h*50.0))*0.55;
      float r=length(p)/uFaceR, an=atan(p.x,p.y); float ray=smoothstep(0.55,0.75,fract(an*5.1+0.13*sin(floor(an*5.1)*7.0)))*smoothstep(1.0,0.8,fract(an*5.1)); float shout=ray*smoothstep(0.35,0.0,abs(r-1.75-uCry*4.2))*smoothstep(0.7,0.0,uCry)*0.55*smoothstep(-0.10,0.06,p.y); col=vec3(1.0,0.86,0.62)*(shaft+mote)+vec3(1.0,0.78,0.36)*shout; a=uAmount;`, { blending: 'add', uniforms: { uCry: cry }, head: 'uniform float uCry;' });

    // --- life
    const P = V(), Q = V(), lean = new Wobble(1.8, 0.24, 0.8), dangle = new Wobble(1.2, 0.2, 1.5), hinge = new Spring(1.42, 2.7, 0.34), up = new Spring(0, 2.4, 0.3), roll = new Spring(0.05, 1.7, 0.5), jolt = new Spring(0, 5, 0.22), hop = new Spring(0, 3.4, 0.35), bash = new Spring(0, 3.2, 0.3), arm = new Spring(0, 3, 0.45), pour = new Spring(0, 2.6, 0.6);
    let sink = 0.35, shut = 0, cryT = 9, was = 0, lastBeat = 0, squeak = 0, oilT = 0, clang = false, wave = 0, shot = 0;
    const spark = (x: number, y: number, z: number, n: number, dir: number, v = 26) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, s = v * (0.35 + rnd()); sparks.emit({ x, y, z, vx: Math.cos(a) * s * 0.6 + dir * v * 0.6, vy: Math.sin(a) * s * 0.7 + 8, vz: rnd() * 10, gravity: 46, drag: 1.2, life: 0.35 + rnd() * 0.6, s0: 1.5 + rnd(), s1: 0.3, rot: a, vr: 5, r: 1, g: 0.72 + rnd() * 0.2, b: 0.35, frame: 0 }); } };
    return {
      head, torso, air, paint, overlays: [light],
      grade: { exposure: 0.94, contrast: 1.12, saturation: 0.92, shadows: '#16202e', highlights: '#ffe8c4', toning: 0.24, vignette: 0.66, vignetteColor: '#0d0a0c', bloom: 0.15 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal <= 0.001 || t < was) { sink = 0.35; shut = 0; cryT = 9; hinge.x = 0; hinge.v = up.x = up.v = jolt.x = jolt.v = hop.x = hop.v = bash.x = bash.v = arm.x = arm.v = 0; roll.x = 0.05; roll.v = 0; clang = false; squeak = oilT = wave = shot = 0; sparks.list.length = oil.list.length = 0; } was = t;
        const beatNo = Math.floor(beat.pos), hit = beatNo !== lastBeat; lastBeat = beatNo; U.uT.value = t; lean.step(f, dt); dangle.step(f, dt); squeak -= dt; cryT += dt; cry.value = cryT;

        // the helmet drops on, visor shut; then the show starts
        const ph = pop(reveal, 0, 0.34, 0.7), on = Math.min(1, ph); helm.visible = parts.visible = reveal > 0.004; if (!clang && on > 0.98 && reveal > 0.3) { clang = true; jolt.kick(9); spark(11, 5, 2, 7, 1); spark(-11, 5, 2, 7, -1); }
        const jj = jolt.step(0, dt), shiver = cryT < 0.9 ? (1 - cryT / 0.9) * 0.03 * Math.sin(t * 71) : 0; helm.position.set(0, (1 - on) * 24 + 0.12 * beat.pulse + Math.max(-0.1, jj * 0.25), 0); helm.rotation.set(-0.03 + lean.rx * 0.05 + shiver, 0, 0.035 + lean.rz * 0.07 + jj * 0.02 + shiver); helm.scale.setScalar(lerp(0.75, 1, on));

        // the visor: slips a little on the beat, brows push it up, a nod shuts it for a moment, a shout throws it open
        if (f.on.nod && reveal > 0.9) { shut = 0.34; jolt.kick(4); } if (shut > 0 && shut <= dt) { hinge.kick(10); hop.kick(6); } shut -= dt; const pushed = x.browUp > 0.42 || x.eyesWide > 0.6;
        if (pushed || x.mouthOpen > 0.4) { if (sink > 0.3) { hop.kick(9); squeak = 0.35; jolt.kick(2.5); } sink = damp(sink, 0, 14, dt); } else if (hit && beatNo % 2 === 0 && reveal > 0.95 && sink < 1) { sink = Math.min(1, sink + 0.24); hinge.kick(-1.3); squeak = 0.32; }
        if (f.on.mouthOpen && reveal > 0.55) { cryT = 0; up.kick(5); bash.kick(11); hop.kick(16); shot = 0.55; for (const s of [-1, 1]) { P.set(s * 11.6, 5, -1).applyQuaternion(f.quat); spark(P.x, P.y, P.z, Math.round(15 * detail), s, 34); } }
        const early = reveal < 0.62 && reveal < 0.999 && t < 1.2; P.set(0, 5.25, 5.2).applyMatrix4(f.matrix); const brow = -P.y / P.z; let floor = 0.84; for (; floor < 1.4; floor += 0.04) { const a = floor - 1.08; P.set(0, HINGE.y + Math.sin(a) * 13.2, HINGE.z + Math.cos(a) * 13.2).applyMatrix4(f.matrix); if (-P.y / P.z > brow) break; } // from the camera, its edge rests just above the eyes, however the head is held
        const goal = early || shut > 0 ? 0.02 : lerp(1.45, floor, smooth01(sink)) + (cryT < 1.4 && x.mouthOpen > 0.3 ? 0.12 : 0); let th = hinge.step(goal, dt); if (shut < -0.12 && !early) { if (th < floor - 0.06 && hinge.v < 0) hinge.v *= -0.35; } if (th < -0.02) { th = hinge.x = -0.02; hinge.v = Math.abs(hinge.v) * 0.3; }
        visor.rotation.x = -th; if (squeak > 0.29) for (const s of [-1, 1]) if (rnd() < 0.5) { P.set(s * 13.4, 6.2, 0.5).applyQuaternion(f.quat); sparks.emit({ x: P.x, y: P.y, z: P.z, vx: s * 7, life: 0.42, s0: 1.8, s1: 3.2, rot: s < 0 ? Math.PI : 0, r: 0.9, g: 0.9, b: 1, a: 0.85, frame: 2 }); }

        // feathers
        const pl = pop(reveal, 0.42, 0.45, 1.6); socket.visible = reveal > 0.42; socket.scale.setScalar(pl * 1.02); const cryK = cryT < 1.6 || x.mouthOpen > 0.45 ? 1 : 0; U.uUp.value = up.step(cryK * 0.98 + 0.10 * beat.pulse + 0.14 * x.browUp * (1 - cryK), dt); U.uLean.value.set(-dangle.rz * 0.9 + 0.05 * Math.sin(beat.pos * Math.PI), -dangle.rx * 0.7);

        // the squire
        J.helm.position.copy(helm.position); J.helm.quaternion.copy(helm.quaternion); J.helm.scale.copy(helm.scale); J.visor.rotation.x = -th;
        const pm = pop(reveal, 0.64, 0.34, 1.9), hh = Math.max(0, hop.step(0, dt)), step = Math.sin(beat.pos * Math.PI), flinch = clamp01(squeak * 3.2), ride = smooth01((th - 1.18) / 0.2); J.mouse.position.set(5.0, lerp(15.7, 17.0, ride) + hh * 0.5 + 0.15 * Math.abs(step), -2.5); J.mouse.scale.setScalar(pm * 1.08); J.mouse.rotation.set(0.04, 0.16 - f.yaw * 0.4, -0.2 - f.roll * 0.5 + 0.05 * step);
        J.mhead.rotation.set(-0.12 * hh + 0.06 * Math.sin(beat.pos * TAU) - 0.25 * (cryT < 1 ? 1 - cryT : 0) + 0.2 * clamp01(pour.x), 0.25 * Math.sin(t * 0.9) * (1 - flinch) + 0.4 * clamp01(pour.x), 0.10 * step); J.jaw.rotation.x = 0.06 + 0.75 * clamp01(x.mouthOpen * 1.1) + 0.1 * x.smile; J.jaw.position.y = 0.42 - 0.16 * x.mouthOpen;
        for (const [n, shutE] of [['eyeL', x.blinkL], ['eyeR', x.blinkR]] as const) J[n].scale.set(1 + 0.2 * x.browUp, Math.max(0.1, (1 + 0.35 * clamp01(x.browUp + x.eyesWide)) * (1 - clamp01(shutE * 1.2 - 0.1)) * (1 - 0.35 * x.browDown)), 1);
        const tw = 0.10 * Math.max(0, Math.sin(t * 5.3)) * Math.max(0, Math.sin(t * 0.9)); J.earL.rotation.set(0.1 + 0.4 * flinch, 0, -0.55 * flinch - tw); J.earR.rotation.set(0.1 + 0.4 * flinch, 0, 0.55 * flinch + tw); J.tail.rotation.set(0, 0, 0.14 * Math.sin(t * 2.2 + 1)); J.tail.position.y = 0.05 * step;
        // every other bar he oils the hinge; at a war cry he shoots it into the air
        if (hit && beatNo % 8 === 4 && cryT > 2) oilT = 1.3; oilT -= dt; if (x.smile > 0.45) wave = 0.6; wave -= dt; const pr = pour.step(oilT > 0 ? 1 : 0, dt), ar = arm.step(cryT < 1.6 || x.mouthOpen > 0.45 ? 1 : 0, dt); J.armR.rotation.set(0, 0.1 * step, -0.42 * pr + 1.5 * ar + 0.04 * step); J.armL.rotation.set(wave > 0 ? -2.6 : -0.1 - 1.9 * flinch, 0, (wave > 0 ? 0.35 * Math.sin(t * 14) - 0.3 : -0.25 * ar) - 0.2 * flinch);
        root.updateMatrixWorld(true); if ((oilT > 0.15 && oilT < 1.0 && pr > 0.6) || shot > 0) { const shoot = shot > 0; shot -= dt; oil.stream((shoot ? 60 : 26) * detail, dt, () => { P.set(5.57, -0.25, 1.5).applyMatrix4(J.armR.matrixWorld); Q.set(6.8, -0.9, 1.5).applyMatrix4(J.armR.matrixWorld).sub(P).normalize(); const v = shoot ? 30 + rnd() * 12 : 9 + rnd() * 3; return { x: P.x, y: P.y, z: P.z, vx: Q.x * v + (rnd() - 0.5) * (shoot ? 7 : 1), vy: Q.y * v + (rnd() - 0.5) * 3, vz: Q.z * v + rnd() * 4, gravity: 62, life: shoot ? 1 : 0.42, s0: shoot ? 1.9 : 0.8, s1: shoot ? 1.1 : 0.6, r: 0.13, g: 0.085, b: 0.06, rot: rnd() * 0.6, frame: 1 }; }); }

        // mail, shield, banners
        const pc = pop(reveal, 0.18, 0.42, 0.8), pk = pop(reveal, 0.5, 0.4, 1.7), bb = bash.step(0, dt); mail.visible = reveal > 0.18; mail.scale.set(lerp(0.75, 1, pc), Math.max(0.001, pc), lerp(0.75, 1, pc)); mail.position.y = -11 * (1 - mail.scale.y); mail.rotation.set(lean.rx * 0.08, 0, lean.rz * 0.08 + 0.008 * step);
        shield.visible = reveal > 0.5; shield.position.set(7.4, -26.6 + bb * 0.55 + 0.2 * beat.pulse, 12.2 + Math.max(0, bb) * 0.5); shield.rotation.set(-0.16 + lean.rx * 0.2, 0.12, -0.2 + lean.rz * 0.3 + bb * 0.05 + 0.02 * step); shield.scale.setScalar(pk * 0.98);
        const pb = pop(reveal, 0.6, 0.35, 1.4), open = cryT < 2.6 || x.mouthOpen > 0.45 ? 1 : 0.07; flags.visible = reveal > 0.6; flags.position.set(0, 21.5 + 0.3 * Math.sin(t * 1.3), -9); flags.scale.setScalar(pb); drop.value = Math.max(0.03, Math.min(1.02, roll.step(open, dt)));

        // small lights: glints along the steel, sparks when the visor bangs
        if (x.smile > 0.35 || x.wink > 0.5) sparks.stream(5 * detail, dt, () => { P.set((rnd() - 0.5) * 16, 8 + rnd() * 8, 10).applyQuaternion(f.quat); return { x: P.x, y: P.y, z: P.z, life: 0.55, s0: 0.6, s1: 3.6, rot: rnd(), vr: 1.5, r: 1, g: 0.97, b: 0.9, frame: 0 }; });
        sparks.opacity = oil.opacity = Math.min(1, reveal * 1.6); sparks.update(dt); oil.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); for (const x of [mailMap, mailBump, shieldT, bannerT, sheet]) x.dispose(); paint.dispose(); light.dispose(); },
    };
  },
};
export default def;
