import { THREE, V, HEAD, ball, plate, put, lathe, warp, taperTube, onHead, noise3, canvasTexture, patch, mat, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

/** Cobra on Duty: striped head cloth and broad collar, and a golden cobra on the forehead who takes her job, the music and herself very seriously. */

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

const NAMES = ['still', 'chead', 'cjaw', 'tongue', 'eyeL', 'eyeR', 'lidL', 'lidR', 'camel', 'legA', 'legB', 'cneck', 'ring', 'cat'] as const; type Name = (typeof NAMES)[number];
const id = (n: Name) => NAMES.indexOf(n);
const egg = (x: number, y: number, z: number, a: number, b: number, c: number, d = 4) => put(ball(1, d), x, y, z, 0, 0, 0, [a, b, c]);
/** Joins grids without welding (fast). */
function join(list: THREE.BufferGeometry[]) {
  const g = new THREE.BufferGeometry(), idx: number[] = []; let n = 0; for (const a of list) { for (let i = 0; i < a.index!.count; i++) idx.push(n + a.index!.getX(i)); n += a.attributes.position.count; }
  for (const k of ['position', 'normal', 'uv']) { const size = k === 'uv' ? 2 : 3, out = new Float32Array(n * size); let o = 0; for (const a of list) { out.set(a.attributes[k].array as Float32Array, o); o += a.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(out, size)); } g.setIndex(idx); return g;
}
const flip = (g: THREE.BufferGeometry) => { (g.index!.array as Uint16Array).reverse(); g.computeVertexNormals(); return g; };

// ---------------------------------------------------------------- the head cloth. Its uv is in cm: x along a stripe, y across the stripes.
const PER = 2.05, BAND = (a: number) => 0.355 - 0.05 * (1 - Math.cos(a)) * 0.5, pleat = (c: number) => 0.13 * Math.cos((c / PER) * TAU);
const domeAt = (a: number, k: number, o: THREE.Vector3) => { const e = lerp(BAND(a) - 0.05, Math.PI / 2, k), side = Math.abs(Math.sin(a)); return onHead(a, e, 1.35 + 1.5 * Math.sin(Math.min(1, k * 1.5) * 1.57) - 0.9 * smooth01((k - 0.6) / 0.4) + 0.9 * side * Math.sin(k * Math.PI) + pleat(k * 15.2 + 0.4) * (1 - smooth01((k - 0.75) / 0.25)), o); };
/** One wing: u runs from the edge beside the face over the outer fold to the middle of the back, v from above the ear down to the shoulder. */
function wingAt(s: number, u: number, v: number, o: THREE.Vector3) {
  const y = lerp(8.3, -9.4, v), f = smooth01(v * 1.15), xo = lerp(10.2, 16.6, Math.pow(v, 0.9)) - 0.9 * smooth01((v - 0.86) / 0.14), zo = -3.4 + 0.8 * v, x1 = lerp(8.7, 7.7, v) + 0.45 * Math.sin(v * 3.1), z1 = lerp(3.0, 1.3, f), U = 0.5; let x: number, z: number;
  if (u < U) { const q = u / U; x = lerp(x1, xo, q); z = lerp(z1, zo, Math.pow(q, 1.7)) + 1.15 * Math.sin(q * Math.PI) * (0.4 + 0.6 * v) - 0.7 * Math.exp(-((q / 0.09) ** 2)); } else { const t = ((u - U) / (1 - U)) * Math.PI * 0.5; x = xo * Math.cos(t); z = zo - (12.4 + zo) * Math.sin(t); }
  const c = y + 0.38 * (x - 8), d = pleat(c); return o.set(s * (x + d * (u > 0.4 ? 1 : 0.2)), y, z + d * (u < 0.45 ? 1 : -0.3));
}
/** A lappet: hangs in front of the shoulder. v = 0 under the wing. */
const lapAt = (s: number, u: number, v: number, o: THREE.Vector3) => { const y = lerp(-5.0, -26, v), q = u * 2 - 1, xc = lerp(10.6, 9.7, smooth01(v * 1.4)), hw = lerp(1.6, 3.25, smooth01(v / 0.24)) + 0.15 * v, z = -1.5 + 2.7 * smooth01((v - 0.06) / 0.2) + 7.9 * smooth01((v - 0.13) / 0.6); return o.set(s * (xc + q * hw), y - 0.25 * q * q, z - 0.55 * q * q * (1 - 0.3 * v) + pleat(y) * 0.9 + 0.22 * Math.sin(q * 5 + s) * v); };
const clothGeometry = () => { const list = [grid(96, 40, (u, v, o) => { domeAt(((u * 2 - 1) * Math.PI), v, o); }, true)]; { const g = list[0], uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 15.2 + 0.4); }
  for (const s of [-1, 1]) { const g = grid(34, 46, (u, v, o) => { wingAt(s, u, v, o); }), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(p.getX(i)) + p.getZ(i), p.getY(i) + 0.38 * (Math.abs(p.getX(i)) - 8)); if (s > 0) flip(g); list.push(g); } return join(list); };
const lapGeometry = () => { const list: THREE.BufferGeometry[] = []; for (const s of [-1, 1]) { const g = grid(10, 48, (u, v, o) => { lapAt(s, u, v, o); }), uv = g.attributes.uv, p = g.attributes.position, sk = new Float32Array(p.count); for (let i = 0; i < uv.count; i++) { sk[i] = uv.getY(i); uv.setXY(i, Math.abs(p.getX(i)), p.getY(i)); } if (s > 0) flip(g); g.setAttribute('sk', new THREE.BufferAttribute(sk, 1)); list.push(g); }
  const g = join(list), sk = new Float32Array(g.attributes.position.count); let o = 0; for (const a of list) { sk.set(a.attributes.sk.array as Float32Array, o); o += a.attributes.sk.count; } g.setAttribute('sk', new THREE.BufferAttribute(sk, 1)); return g; };
/** Linen woven with gold. */
const linen = (key: string) => patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.15 }), 'linen' + key, (s) => {
  s.vertexShader = 'varying vec2 vSt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt=uv;');
  s.fragmentShader = 'varying vec2 vSt;\n' + s.fragmentShader
    .replace('#include <color_fragment>', `float sc=vSt.y/${PER.toFixed(2)}; float sf=abs(fract(sc)-0.5)*2.0, sw=fwidth(sc)*1.6; float gd=smoothstep(0.52+sw,0.52-sw,sf); float seam=smoothstep(0.09,0.0,abs(sf-0.54)); float wv=sin(vSt.x*34.0)*sin(vSt.y*46.0); float thr=0.5+0.5*sin(vSt.x*3.7+sin(vSt.y*1.3)*2.0);
      vec3 blu=mix(vec3(0.010,0.045,0.27),vec3(0.022,0.105,0.46),smoothstep(0.55,1.0,sf)*0.9+0.10*wv); float tq=smoothstep(0.07,0.03,abs(sf-0.93)); blu=mix(blu,vec3(0.03,0.42,0.46),tq*0.85); vec3 gol=vec3(0.95,0.56,0.12)*(0.86+0.10*thr+0.10*wv); diffuseColor.rgb=mix(blu,gol,gd)*(1.0-0.62*seam); if(!gl_FrontFacing) diffuseColor.rgb*=0.30;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.60,0.36,gd)+0.06*wv;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gd*0.80;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat bh=0.10*wv*step(fwidth(vSt.y)*46.0,2.0)-0.5*seam; normal=normalize(normal-vec3(dFdx(bh),dFdy(bh),0.0)*0.55);');
});

/** Gold trims, tail, cobra's head, camel, earring. */
function partsGeometry() {
  const bag = new Bag(), gold = '#ffbf45', deep = '#c98518', lapis = '#1636b0', turq = '#19b5b0', red = '#c8321c', still = id('still'), o = V(), G = (g: THREE.BufferGeometry, j = still, r = 0.22) => bag.add(g, gold, j, r, 1);
  // forehead band: two rolled edges, a row of inlays between them
  const bandAt = (a: number, k: number, out: number, q: THREE.Vector3) => onHead(a, BAND(a) - 0.125 + k * 0.155, 1.95 + out, q);
  G(grid(96, 5, (u, v, q) => { bandAt((u * 2 - 1) * Math.PI, v, 0.18 * Math.sin(v * Math.PI), q); }, true));
  for (let i = -15; i <= 15; i++) { const a = i * 0.118; if (!i) continue; const p = bandAt(a, 0.5, 0.26, V()), wd = i % 2 ? 0.98 : 0.62; bag.add(put(new THREE.BoxGeometry(wd, 1.12, 0.22), p.x, p.y, p.z, -0.3 * Math.cos(a), a, 0), i % 2 ? lapis : i % 4 ? turq : red, still, 0.12, 0.05); }
  for (const k of [0, 1]) { const pts: THREE.Vector3[] = []; for (let i = 0; i < 60; i++) pts.push(bandAt((i / 60) * TAU - Math.PI, k, 0.05, V())); pts.push(pts[0].clone()); G(taperTube(pts, () => 0.27, 110, 6)); }
  // hems of the wings and the ends of the cloth at the back
  for (const s of [-1, 1]) { const pts: THREE.Vector3[] = [], low: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) pts.push(wingAt(s, 0, lerp(0.09, 1, i / 24), V())); G(taperTube(pts, () => 0.3, 50, 7)); for (let i = 0; i <= 24; i++) low.push(wingAt(s, i / 24, 1, V())); G(taperTube(low, () => 0.26, 40, 6)); }
  // the rest of the snake lies over the crown in loops
  { const pts: THREE.Vector3[] = []; for (let i = 0; i <= 30; i++) { const k = i / 30, e = lerp(0.42, 1.95, k), w = Math.sin(k * 11.5) * 2.7 * Math.sin(Math.min(1, k * 4) * 1.57) * (1 - 0.5 * k), a = e > Math.PI / 2 ? Math.PI : 0; onHead(a, e > Math.PI / 2 ? Math.PI - e : e, 3.55 - 0.35 * k, o); pts.push(V(w, o.y, o.z)); }
    bag.add(taperTube(pts, (k) => lerp(1.0, 0.22, Math.pow(k, 1.3)), 120, 10), (c, u, v) => { const d = Math.sin(v * 230) * 0.5 + 0.5, belly = Math.abs(u - 0.5); c.copy(C(gold)).lerp(C(deep), d * 0.7).lerp(C(turq), Math.sin(v * 38) > 0.72 && belly > 0.12 ? 0.95 : 0); }, still, 0.24, 0.85); }
  // --- her head: broad, flat, with a very small ceremonial beard. Origin at the end of the neck, looks along +z
  const scale: Ink = (c, _u, _v, p, n) => { const d = Math.sin(p.x * 7 + Math.sin(p.z * 6)) * Math.sin(p.z * 7); c.copy(C(gold)).lerp(C(deep), clamp01(0.25 + 0.35 * d - n.y * 0.25)); if (n.y < -0.62 && Math.hypot(p.x / 1.6, (p.z - 0.75) / 2.2) < 0.9) c.copy(C('#c2304a')); if (n.y > 0.55 && Math.abs(p.x) < 0.42 + 0.12 * Math.sin(p.z * 5) && p.z < 1.5) c.copy(C(turq)); };
  bag.add(warp(ball(1, 8), (v) => { const f = v.z, w = 1.75 * (f > 0 ? 1 - 0.34 * f * f : 1 - 0.12 * f * f), y = v.y; v.set(v.x * w, (y > 0 ? y * (1.05 - 0.35 * Math.max(0, f)) : y * 0.3) + 0.55, v.z * 2.25 + 0.75); }), scale, id('chead'), 0.2, 0.9);
  for (const s of [-1, 1]) { bag.add(egg(s * 0.42, 0.88, 2.78, 0.13, 0.1, 0.1, 2), '#4a2608', id('chead'), 0.5); bag.add(warp(egg(s * 1.12, 1.12, 1.0, 0.92, 0.9, 0.86, 4), () => {}), scale, id('chead'), 0.2, 0.9); bag.add(taperTube([V(s * 1.72, 0.95, 1.15), V(s * 1.78, 0.72, 0.5), V(s * 1.7, 0.55, -0.2), V(s * 1.42, 0.42, -0.85)], (k) => 0.17 * (1 - k * 0.8), 10, 5), '#150c14', id('chead'), 0.4); }
  bag.add(warp(ball(1, 6), (v) => { const y = v.y; v.set(v.x * 1.5 * (1 - 0.3 * Math.max(0, v.z) ** 2), y > 0 ? y * 0.12 : y * 0.55, v.z * 2.0 + 1.45); }), (c, _u, _v, _p, n) => { c.copy(C(n.y > 0.5 ? '#c2304a' : '#ffe0a0')); }, id('cjaw'), 0.25, 0.35);
  bag.add(egg(0, 0.05, -0.35, 1.25, 0.75, 0.8, 4), '#8e1c34', id('chead'), 0.4);
  for (const s of [-1, 1]) bag.add(put(new THREE.ConeGeometry(0.13, 0.62, 7), s * 0.62, 0.18, 2.35, Math.PI - 0.15), '#fffbe8', id('chead'), 0.15);
  bag.add(lathe([[0.01, -2.0], [0.26, -1.9], [0.36, -1.4], [0.3, 0]], 12, 3).applyMatrix4(new THREE.Matrix4().compose(V(0, -0.35, 2.75), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0)), V(1, 1, 1))), (c, _u, _v, p) => { c.copy(C(Math.sin(p.y * 13) > 0 ? lapis : gold)); }, id('cjaw'), 0.25, 0.6);
  for (const s of [-1, 1]) bag.add(taperTube([V(0, 0, 0), V(0, 0.05, 1.2), V(s * 0.16, 0.25, 1.9), V(s * 0.75, 0.95, 2.7)], (k) => 0.24 * (1 - 0.8 * k), 12, 6), (c, _u, v) => { c.copy(C('#ff2a1a')).lerp(C('#ffd23a'), smooth01(v * 1.5 - 0.5)); }, id('tongue'), 0.4, 0, 1.1);
  const RING: [number, string][] = [[0, '#0d0a12'], [0.3, '#0d0a12'], [0.5, '#0d0a12'], [0.51, '#ffef9a'], [0.8, '#24c7b4'], [0.98, '#0b5d6e'], [0.99, '#fffaf0'], [1.6, '#fffaf0'], [2.4, '#fffaf0'], [3.1, '#fffaf0']];
  for (const [n, s] of [['L', 1], ['R', -1]] as const) {
    bag.add(grid(20, RING.length - 1, (u, v, q) => { const i = Math.round(v * (RING.length - 1)), t = RING[i][0], a = u * TAU, sl = i < 4 ? 0.42 : 1; q.set(Math.sin(t) * Math.sin(a) * sl, Math.sin(t) * Math.cos(a) * (i < 4 ? 1.35 : 1), Math.cos(t)); }, true), (c, _u, v) => { c.copy(C(RING[Math.round(v * (RING.length - 1))][1])); }, id(`eye${n}`), 0.08, 0, 0.08).add(put(ball(0.19, 2), 0.3, 0.42, 0.86), '#ffffff', id(`eye${n}`), 0.1, 0, 1);
    bag.add(grid(16, 8, (u, v, q) => { const a = u * Math.PI, b = v * Math.PI * 0.6 - 0.3; q.set(Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)).multiplyScalar(1.13); }), (c, _u, v) => { c.copy(C(v > 0.8 ? '#150c14' : v > 0.62 ? turq : gold)); }, id(`lid${n}`), 0.22, 0.75); void s;
  }
  // --- a camel on its way to work: 2.7 cm tall, looks along +x
  const fur = '#d29a5c', furD = '#9a6432'; bag.add(warp(egg(0, 1.55, 0, 1.05, 0.62, 0.5, 4), (v) => { v.y += 0.62 * Math.exp(-((v.x / 0.42) ** 2)) * (v.y > 1.5 ? 1 : 0); }), (c, _u, _v, p) => { c.copy(C(fur)).lerp(C(furD), clamp01(1.6 - p.y) * 0.8); }, id('camel'), 0.9);
  bag.add(grid(10, 6, (u, v, q) => { const a = (u - 0.5) * 2.7; q.set((v - 0.5) * 0.95 - 0.02, 1.62 + Math.cos(a) * 0.82, Math.sin(a) * 0.62); }), (c, _u, v) => { c.copy(C(v < 0.18 || v > 0.82 ? gold : red)); }, id('camel'), 0.8).add(put(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 9), 0, 2.32, 0.42, 0, 0, Math.PI / 2), turq, id('camel'), 0.8).add(put(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 9), 0, 2.32, -0.42, 0, 0, Math.PI / 2), lapis, id('camel'), 0.8);
  bag.add(taperTube([V(0, 0, 0), V(0.42, -0.12, 0), V(0.72, 0.35, 0), V(0.8, 0.95, 0)], (k) => 0.27 - 0.08 * k, 12, 7), fur, id('cneck'), 0.9).add(egg(1.05, 1.08, 0, 0.48, 0.24, 0.22, 3), fur, id('cneck'), 0.9).add(egg(1.42, 1.0, 0, 0.17, 0.16, 0.18, 2), furD, id('cneck'), 0.9); for (const s of [-1, 1]) bag.add(egg(1.05, 1.18, s * 0.2, 0.075, 0.085, 0.05, 2), '#140d10', id('cneck'), 0.1).add(egg(0.72, 1.28, s * 0.17, 0.1, 0.16, 0.06, 2), furD, id('cneck'), 0.9);
  for (const [n, z] of [['legA', 0.24], ['legB', -0.24]] as const) for (const x of [0.62, -0.62]) bag.add(put(taperTube([V(0, 0.1, 0), V(0.05, -0.55, 0), V(-0.03, -0.95, 0), V(0.02, -1.35, 0)], (k) => 0.17 - 0.06 * k, 8, 6), n === 'legA' ? x : x + 0.12, 1.45, z), furD, id(n), 0.9);
  // --- the earring: a ring, and a cat who hangs in there. Hangs down from the origin
  G(put(new THREE.TorusGeometry(0.95, 0.17, 8, 26), 0, -0.95, 0, 0, 0.35, 0), id('ring'));
  { const cat = id('cat'); G(warp(egg(0, -1.75, 0, 0.72, 1.12, 0.66, 4), (v) => { v.x *= 1 - 0.28 * (v.y + 1.75); v.z += 0.15 * (v.y + 1.75); }), cat); G(egg(0, -0.42, 0.12, 0.66, 0.58, 0.58, 4), cat); for (const s of [-1, 1]) { G(put(new THREE.ConeGeometry(0.27, 0.62, 8), s * 0.38, 0.2, 0.05, 0, 0, -s * 0.16), cat); bag.add(egg(s * 0.25, -0.38, 0.66, 0.12, 0.09, 0.06, 2), turq, cat, 0.1); G(egg(s * 0.28, -2.68, 0.55, 0.23, 0.2, 0.34, 2), cat); } bag.add(put(new THREE.TorusGeometry(0.47, 0.11, 6, 18), 0, -0.98, 0.05, Math.PI / 2 + 0.15), lapis, cat, 0.2); bag.add(egg(0, -1.18, 0.52, 0.16, 0.16, 0.1, 2), red, cat, 0.15); G(taperTube([V(0.3, -2.6, -0.3), V(1.0, -2.75, -0.1), V(1.25, -2.0, 0.1), V(1.0, -1.5, 0.15)], (k) => 0.17 - 0.05 * k, 14, 6), cat); }
  return bag.done();
}

/** What is painted on her: gold cells filled with stone and glass. mode 1 gives roughness (green) and metal (blue). u: 0.5 is the front. */
const skinOf = (mode: 0 | 1) => canvasTexture(512, 1024, (c, w, h) => {
  const set = (gold: boolean, col: string) => { c.fillStyle = mode ? (gold ? 'rgb(0,60,235)' : 'rgb(0,40,20)') : col; }; set(true, '#e9a42c'); c.fillRect(0, 0, w, h);
  // scales all over
  if (!mode) for (let y = 0; y < 86; y++) for (let x = 0; x < 22; x++) { const px = (x + (y % 2) * 0.5) * (w / 22), py = y * 12, g = c.createLinearGradient(px, py - 8, px, py + 9); g.addColorStop(0, 'rgba(255,214,120,0.75)'); g.addColorStop(1, 'rgba(130,70,10,0.55)'); c.fillStyle = g; c.beginPath(); c.moveTo(px - 10, py); c.quadraticCurveTo(px, py + 18, px + 10, py); c.quadraticCurveTo(px, py - 10, px - 10, py); c.fill(); }
  const Y = (s: number) => h * (1 - s);
  // belly plates down the front
  for (let i = 0; i < 27; i++) { const s0 = i / 27, s1 = (i + 0.76) / 27, wd = 46 + 20 * Math.sin(Math.min(1, s0 * 1.5) * Math.PI); set(false, i % 6 === 5 ? '#c8321c' : i % 2 ? '#1636b0' : '#17a9a5'); c.beginPath(); c.moveTo(w / 2 - wd, Y(s1) + 3); c.quadraticCurveTo(w / 2, Y(s1) - 7, w / 2 + wd, Y(s1) + 3); c.lineTo(w / 2 + wd, Y(s0)); c.quadraticCurveTo(w / 2, Y(s0) - 9, w / 2 - wd, Y(s0)); c.fill(); if (!mode) { c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(w / 2 - wd * 0.8, Y(s1) + 3, wd * 1.6, 3); } }
  // the hood: feathers in rows on both sides
  for (const s of [-1, 1]) for (let r = 0; r < 9; r++) for (let k = 0; k < 3; k++) { const v0 = 0.50 + r * 0.042, x = w / 2 + s * (76 + k * 29 + (r % 2) * 5), y = Y(v0) - k * 9; set(false, ['#17a9a5', '#1636b0', '#c8321c'][(r + k) % 3]); c.beginPath(); c.moveTo(x - 12, y - 14); c.quadraticCurveTo(x - 13, y + 14, x, y + 17); c.quadraticCurveTo(x + 13, y + 14, x + 12, y - 14); c.closePath(); c.fill(); if (!mode) { c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(x - 4, y - 5, 3, 7, 0.2, 0, TAU); c.fill(); } }
}, { linear: mode === 1 });

/** The broad collar, one stretch of 12 columns: tubes, discs, drops at the end. mode 1: roughness and metal, mode 2: height. */
const beads = (mode: 0 | 1 | 2) => { const t = canvasTexture(512, 512, (c, w, h) => {
  c.clearRect(0, 0, w, h); const put2 = (x: number, y: number, ww: number, hh: number, col: string, gold: boolean, round = 8, drop = false) => {
    const path = () => { c.beginPath(); if (drop) { c.moveTo(x, y); c.bezierCurveTo(x + ww * 0.34, y + hh * 0.25, x + ww * 0.62, y + hh * 0.98, x, y + hh); c.bezierCurveTo(x - ww * 0.62, y + hh * 0.98, x - ww * 0.34, y + hh * 0.25, x, y); } else c.roundRect(x - ww / 2, y, ww, hh, round); };
    if (mode === 1) { c.fillStyle = gold ? 'rgb(0,58,240)' : 'rgb(0,46,20)'; path(); c.fill(); return; } if (mode === 2) { const g = c.createLinearGradient(x - ww / 2, 0, x + ww / 2, 0); g.addColorStop(0, '#404040'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#404040'); c.fillStyle = g; path(); c.fill(); return; }
    c.fillStyle = col; path(); c.fill(); const g = c.createLinearGradient(x - ww / 2, 0, x + ww / 2, 0); g.addColorStop(0, 'rgba(0,0,20,0.55)'); g.addColorStop(0.32, 'rgba(255,255,255,0.30)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,20,0.6)'); c.fillStyle = g; path(); c.fill(); };
  c.fillStyle = mode === 1 ? 'rgb(0,120,200)' : mode === 2 ? '#202020' : '#8a5a14'; c.fillRect(0, 0, w, 418); const n = 12, W = w / n;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * W; put2(x, 2, W, 22, '#ffc450', true, 2); put2(x, 28, W * 0.86, 62, '#18b3ae', false); put2(x, 94, W * 0.7, 26, '#ffc450', true, 13); put2(x, 124, W * 0.86, 62, '#1838b8', false); put2(x, 190, W, 14, '#ffc450', true, 2); put2(x, 208, W * 0.86, 56, '#cf3a1e', false); put2(x, 268, W * 0.7, 26, '#ffc450', true, 13); put2(x, 298, W * 0.86, 62, i % 2 ? '#18b3ae' : '#1838b8', false); put2(x, 364, W, 20, '#ffc450', true, 2); put2(x, 386, W * 0.34, 34, '#ffc450', true, 6); put2(x, 412, W * 0.98, 98, i % 3 === 1 ? '#cf3a1e' : i % 3 ? '#1838b8' : '#18b3ae', false, 8, true); }
}, { linear: mode > 0, repeat: [7, 1] }); return t; };
const collarAt = (a: number, v: number, o: THREE.Vector3) => { const f = Math.cos(a), side = Math.abs(Math.sin(a)), k = Math.pow(v, 0.9); return o.set(Math.sin(a) * lerp(8.2, 21.5, k), lerp(-10.6 - 1.7 * smooth01(f * 1.1), -21.8 - 4.8 * smooth01(f + 0.35) * (1 - 0.55 * side), Math.pow(v, 1.15)), -3.7 + f * lerp(7.9, 12.4, k)); };

const def: VibeDef = {
  id: 'pharaoh',
  colors: ['#1f46c8', '#ffc861'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), world = new THREE.Group(), hat = new THREE.Group(); head.add(hat);
    // --- head cloth; the lappets hang between the head and the shoulders
    const cloth = new THREE.Mesh(keep('cloth', clothGeometry), linen('')); hat.add(cloth);
    const mH = { value: new THREE.Matrix4() }, mT = { value: new THREE.Matrix4() }, swing = { value: new THREE.Vector4() };
    const lapM = patch(linen('lap'), 'lap', (s) => { Object.assign(s.uniforms, { uH: mH, uB: mT, uSw: swing }); s.vertexShader = 'attribute float sk; varying float vSk; uniform mat4 uH,uB; uniform vec4 uSw;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'float lw=smoothstep(0.20,0.85,sk); vec3 objectNormal=mix(mat3(uH)*normal,mat3(uB)*normal,lw);').replace('#include <begin_vertex>', 'vec3 lp=position; lp.y=mix(-5.0,lp.y,uSw.w); lp.x+=uSw.x*sk*sk+0.22*sin(uSw.z+sk*5.0+position.x)*sk; lp.z+=uSw.y*sk*sk; vec3 transformed=mix((uH*vec4(lp,1.0)).xyz,(uB*vec4(lp,1.0)).xyz,lw); vSk=sk;');
      s.fragmentShader = 'varying float vSk;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float hem=smoothstep(0.915,0.922,vSk); gd=mix(gd,1.0,hem); float bar=smoothstep(0.45,0.5,abs(fract(vSk*42.0)-0.5)*2.0)*step(0.935,vSk)*step(vSk,0.985); float cell=step(0.28,fract(vSt.x*1.15)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(0.95,0.56,0.12),fract(vSt.x*0.575)<0.5?vec3(0.02,0.42,0.44):vec3(0.55,0.05,0.02),cell*step(0.94,vSk)*step(vSk,0.982)),hem*(gl_FrontFacing?1.0:0.3)); gd*=1.0-hem*cell*step(0.94,vSk)*step(vSk,0.982);\n#include <roughnessmap_fragment>'); });
    const lap = new THREE.Mesh(keep('lap', lapGeometry), lapM); lap.frustumCulled = false; world.add(lap);

    // --- broad collar
    const cMap = beads(0), cOrm = beads(1), cBump = beads(2), collar = new THREE.Group(); torso.add(collar);
    collar.add(new THREE.Mesh(keep('collar', () => grid(120, 12, (u, v, o) => { collarAt((u * 2 - 1) * Math.PI, 1 - v, o); }, true)), mat.std({ map: cMap, alphaTest: 0.5, roughnessMap: cOrm, metalnessMap: cOrm, roughness: 1, metalness: 1, bumpMap: cBump, bumpScale: 5, side: THREE.DoubleSide, envMapIntensity: 1.4 })));

    // --- joints
    const J = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<Name, THREE.Group>, root = new THREE.Group(); root.add(J.still, J.chead, J.camel, J.ring); J.chead.add(J.cjaw, J.tongue, J.eyeL, J.eyeR, J.lidL, J.lidR); J.camel.add(J.legA, J.legB, J.cneck); J.ring.add(J.cat);
    J.chead.matrixAutoUpdate = J.camel.matrixAutoUpdate = false; J.cjaw.position.set(0, 0.28, -0.6); J.tongue.position.set(0, 0.2, 1.6); J.cneck.position.set(0.8, 1.6, 0); J.cat.position.set(0, -2.0, 0);
    const EP = V(1.28, 1.42, 1.45); for (const [n, s] of [['L', 1], ['R', -1]] as const) for (const k of ['eye', 'lid'] as const) J[`${k}${n}`].position.set(s * EP.x, EP.y, EP.z);
    const parts = new THREE.Mesh(keep('parts', partsGeometry), rig(NAMES.map((n) => J[n]), { envMapIntensity: 1.5 }, 'gold', 'outgoingLight+=diffuseColor.rgb*vRM.y*0.06;')); parts.frustumCulled = false; head.add(parts);

    // --- the cobra's body: bent by hand each frame
    const CN = 42, CS = 18, skinMap = skinOf(0), skinOrm = skinOf(1), snakeG = grid(CS, CN, (_u, _v, o) => { o.set(0, 0, 0); }), snake = new THREE.Mesh(snakeG, mat.std({ map: skinMap, roughnessMap: skinOrm, metalnessMap: skinOrm, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 1.6, emissive: '#3a1c00', emissiveIntensity: 0.35 })); snake.frustumCulled = false; head.add(snake);
    const D = V(), F = V(), R = V(), P = V(), Q = V();
    /** s = 0 at the band, 1 at the head. hood 0..1, bow 0..1, tall 0..1, sway and its phase, look (turn to her left). */
    const bend = (grow: number, hood: number, bow: number, tall: number, sway: number, ph: number, look: number, tip: THREE.Matrix4) => {
      const A = (snakeG.attributes.position as THREE.BufferAttribute).array as Float32Array, L = (12.2 + 1.8 * tall) * grow; P.set(0, 7.9, 6.9);
      for (let i = 0, n = 0; i <= CN; i++) {
        const s = i / CN, ax = 0.12 + (0.50 - 0.24 * tall) * Math.cos(s * 6.5) + bow * 1.75 * smooth01(s * 1.25 - 0.1), az = sway * Math.sin(ph - s * 2.7) * (0.25 + 0.75 * s) + look * 0.22 * s, tw = look * s * s;
        D.set(Math.sin(az), Math.cos(az) * Math.cos(ax), Math.cos(az) * Math.sin(ax)); F.set(0, -Math.sin(ax), Math.cos(ax)); F.addScaledVector(D, -F.dot(D)).normalize(); R.crossVectors(D, F); const ct = Math.cos(tw), st = Math.sin(tw); Q.copy(F).multiplyScalar(ct).addScaledVector(R, st); R.multiplyScalar(ct).addScaledVector(F, -st); F.copy(Q);
        const hk = Math.sin(Math.PI * Math.pow(clamp01((s - 0.30) / 0.66), 1.15)) ** 1.35, w = (lerp(1.12, 0.95, s) + hk * lerp(2.1, 4.1, hood)) * Math.min(1, grow * 1.3), d = lerp(1.05, 0.85, s) * (1 - 0.35 * hk) * Math.min(1, grow * 1.3), curl = hk * lerp(0.35, 1.0, hood);
        for (let j = 0; j <= CS; j++, n += 3) { const a = (j / CS) * TAU + Math.PI, sx = Math.sin(a), x = Math.sign(sx) * Math.pow(Math.abs(sx), 1 - 0.25 * hk) * w, z = Math.cos(a) * d + curl * sx * sx - curl * 0.35; A[n] = P.x + R.x * x + F.x * z; A[n + 1] = P.y + R.y * x + F.y * z; A[n + 2] = P.z + R.z * x + F.z * z; }
        if (i < CN) P.addScaledVector(D, L / CN);
      }
      snakeG.attributes.position.needsUpdate = true; snakeG.computeVertexNormals(); seam(snakeG, CS, CN); tip.makeBasis(R, D, F).setPosition(P);
    };

    // --- the sun behind the head
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(74, 74), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uK: { value: 0 }, uT: { value: 0 }, uP: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 q; uniform float uK,uT,uP; void main(){ float r=length(q), an=atan(q.x,q.y), R=17.5; float disc=smoothstep(R,R-0.25,r); float ring=smoothstep(0.35,0.1,abs(r-R-1.35)); float w=fract(an*32.0/6.28318); float ray=smoothstep(0.34,0.28,abs(w-0.5))*smoothstep(R+2.0,R+2.2,r)*smoothstep(R+4.6+2.6*uP,R+3.6+2.6*uP,r+1.6*abs(w-0.5)*2.0);
        float glow=exp(-max(0.0,r-R)*0.16)*0.42*(1.0-disc)*smoothstep(37.0,26.0,r); vec3 c=mix(vec3(1.0,0.80,0.34),vec3(1.0,0.42,0.12),smoothstep(4.0,-17.0,q.y)); float a=disc*0.92+ring*0.85+ray*0.75; vec3 col=c*(disc*0.92+ring*0.95+ray*0.85)+vec3(1.0,0.55,0.18)*glow; a=clamp(a,0.0,1.0)*uK; gl_FragColor=vec4(col*uK,a); }` })); sun.renderOrder = -60; sun.position.set(0, 5.5, -17); air.add(sun);

    // --- gold dust
    const grain = new Particles({ max: 130, fadeIn: 0.15, fadeOut: 0.5, renderOrder: 54, map: canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, q = i % 2 ? 7 : 26; c.lineTo(32 + Math.sin(a) * q, 32 + Math.cos(a) * q); } c.fill(); }) }); air.add(grain.mesh);

    // --- face: kohl, a turquoise line, a little gold on the cheekbones
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=luma(skin); float g=smoothstep(0.35,0.95,1.0-n.z); col+=vec3(0.55,0.30,0.06)*g*amount*(0.15+l*0.7); return col; }`); paint.shadeTop(0.08, 0.6);
    { const m = paint.make; m.lineJoin = m.lineCap = 'round';
      for (const [e, s, bi] of [[EYE_L, 1, [336, 296, 334, 293, 300]], [EYE_R, -1, [107, 66, 105, 63, 70]]] as const) {
        const pts = e.map((i) => paint.at(i)), up = pts.slice(0, 9), low = [pts[8], ...pts.slice(9), pts[0]], out = pts[0], inn = pts[8]; // upper lid from the outer corner in, lower lid back out
        const tip: [number, number] = [out[0] + s * 74, out[1] - 6];
        // lid colour first
        m.save(); m.filter = 'blur(5px)'; m.fillStyle = 'rgba(16,158,160,0.55)'; m.beginPath(); m.moveTo(inn[0], inn[1] - 4); for (const p of [...up].reverse()) m.lineTo(p[0], p[1] - 24); m.lineTo(tip[0] - s * 18, tip[1] - 10); for (const p of up) m.lineTo(p[0], p[1] - 3); m.closePath(); m.fill(); m.restore();
        const ink = 'rgba(14,9,16,0.95)'; m.fillStyle = ink; m.beginPath(); m.moveTo(inn[0] - s * 13, inn[1] + 5); for (const p of [...up].reverse()) m.lineTo(p[0], p[1] - 6.5); m.quadraticCurveTo(out[0] + s * 30, out[1] - 14, tip[0], tip[1] - 5); m.lineTo(tip[0] + s * 2, tip[1] + 6); m.quadraticCurveTo(out[0] + s * 30, out[1] + 5, out[0] + s * 2, out[1] + 2); for (const p of up) m.lineTo(p[0], p[1] + 0.5); m.closePath(); m.fill();
        m.strokeStyle = ink; m.lineWidth = 6; m.beginPath(); m.moveTo(inn[0] - s * 11, inn[1] + 5); for (const p of low) m.lineTo(p[0], p[1] + 3); m.stroke();
        m.strokeStyle = 'rgba(20,178,174,0.95)'; m.lineWidth = 6; m.beginPath(); m.moveTo(low[2][0], low[2][1] + 12); for (const p of low.slice(3)) m.lineTo(p[0], p[1] + 12); m.quadraticCurveTo(out[0] + s * 30, out[1] + 20, tip[0] - s * 6, tip[1] + 17); m.stroke();
        m.strokeStyle = 'rgba(255,196,80,0.9)'; m.lineWidth = 2.6; m.beginPath(); m.moveTo(low[3][0], low[3][1] + 18); for (const p of low.slice(4)) m.lineTo(p[0], p[1] + 18); m.quadraticCurveTo(out[0] + s * 30, out[1] + 27, tip[0] - s * 16, tip[1] + 24); m.stroke();
        // brows, drawn on to the temple
        const b = bi.map((i) => paint.at(i)); m.save(); m.filter = 'blur(1px)'; m.fillStyle = 'rgba(16,10,18,0.86)'; m.beginPath(); m.moveTo(b[0][0], b[0][1] + 14); m.quadraticCurveTo(b[2][0], b[2][1] - 6, b[4][0] + s * 34, b[4][1] + 4); m.quadraticCurveTo(b[2][0], b[2][1] + 14, b[0][0], b[0][1] + 28); m.closePath(); m.fill(); m.restore();
      }
      for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 40, y - 72, 66, 26, s * -0.5, 0, TAU); paint.soft(m, p, 'rgba(255,186,70,0.24)', 18); } }

    // --- sand, and a horizon along the lower edge
    const desert = new Overlay(`float x=uv.x*uAspect; float base=0.052+0.014*sin(x*7.0+1.0)+0.008*sin(x*17.0);
      float py=0.0, lit=0.0; vec2 c1=vec2(0.115*uAspect/0.5625,0.0), c2=vec2(0.90*uAspect,0.0), c3=vec2(uAspect*0.745,0.0); for(int i=0;i<3;i++){ vec2 c=i==0?c1:i==1?c2:c3; float hh=i==0?0.150:i==1?0.118:0.066; float d=hh-abs(x-c.x)*1.28; if(d>py){ py=d; float ridge=x-c.x-0.22*(hh-uv.y); lit=ridge<0.0?1.0:0.42; } }
      float yy=uv.y, e=0.0016; float pyr=smoothstep(py+e,py-e,yy), dune=smoothstep(base+e,base-e,yy); float steps=0.92+0.08*step(0.5,fract(yy*115.0)); vec3 night=vec3(0.20,0.09,0.17); vec3 pc=mix(night*1.1,vec3(0.92,0.55,0.22),lit*0.85)*steps; pc=mix(pc,vec3(1.0,0.72,0.40),smoothstep(0.11,0.0,yy)*0.35); vec3 dc=mix(vec3(0.66,0.34,0.18),vec3(1.0,0.73,0.38),smoothstep(base-0.05,base,yy))*(0.93+0.07*sin(yy*620.0+sin(x*22.0)*2.5+sin(x*61.0))); vec3 b=mix(pc,dc,dune); float body=max(pyr,dune);
      float n=noise(vec2(x*5.0-uTime*0.55,uv.y*22.0+sin(x*6.0)))*noise(vec2(x*13.0-uTime*1.2,uv.y*60.0)); float wisp=smoothstep(0.20,0.55,n)*smoothstep(0.34,0.03,uv.y)*0.75; float haze=smoothstep(0.34,0.0,uv.y)*0.34*(1.0-body); col=mix(mix(vec3(1.0,0.62,0.30),vec3(1.0,0.86,0.60),wisp),b,body*(1.0-0.4*wisp)); a=max(body*0.94,max(haze,wisp*0.6))*uAmount;`);

    // --- life
    const lean = new Wobble(1.7, 0.25, 0.8), hang = new Wobble(1.3, 0.14, 1.6), hoodS = new Spring(0.3, 2.8, 0.32), bowS = new Spring(0, 1.8, 0.55), tallS = new Spring(0, 2.4, 0.4), lookS = new Spring(0, 1.5, 0.7), jawS = new Spring(0, 5, 0.45), sunS = new Spring(0, 1.8, 0.5);
    const tip = new THREE.Matrix4(), M = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), E = new THREE.Euler(), one = V(1, 1, 1);
    let was = 0, pSlow = NaN, camel = -1, rest = 2.4, flick = 0, lastBeat = 0, ph = 0, joy = 0, fury = 0, camelA = -2;
    return {
      head, torso, air, world, paint, overlays: [desert],
      grade: { exposure: 0.96, contrast: 1.1, saturation: 1.02, shadows: '#2a1238', highlights: '#ffdfa6', toning: 0.27, vignette: 0.55, vignetteColor: '#1c0a18', bloom: 0.2 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal <= 0.001 || t < was) { pSlow = f.pitch; camel = -1; rest = 2.4; flick = fury = joy = 0; hoodS.x = 0; hoodS.v = bowS.x = bowS.v = tallS.x = tallS.v = lookS.x = lookS.v = jawS.x = jawS.v = sunS.x = sunS.v = 0; grain.list.length = 0; } was = t; if (Number.isNaN(pSlow)) pSlow = f.pitch;
        lean.step(f, dt); hang.step(f, dt); const beatNo = Math.floor(beat.pos), hit = beatNo !== lastBeat; lastBeat = beatNo; ph += dt * (beat.bpm / 60) * Math.PI * (1 + 0.0 * joy); joy = damp(joy, x.smile, 4, dt); fury = damp(fury, x.mouthOpen > 0.4 ? 1 : 0, x.mouthOpen > 0.4 ? 16 : 3, dt); pSlow = damp(pSlow, f.pitch, 0.35, dt);

        // cloth, collar, sun
        const pc = pop(reveal, 0.12, 0.42, 0.9); hat.visible = parts.visible = lap.visible = reveal > 0.12; hat.scale.set(lerp(0.6, 1, pc), lerp(0.2, 1, pc), lerp(0.6, 1, pc)); hat.position.set(0, 10 * (1 - hat.scale.y), 0); hat.rotation.set(lean.rx * 0.02, 0, lean.rz * 0.02); J.still.position.copy(hat.position); J.still.scale.copy(hat.scale); J.still.quaternion.copy(hat.quaternion);
        mH.value.copy(f.matrix).multiply(M.compose(hat.position, hat.quaternion, hat.scale)); const par = torso.parent; if (par) mT.value.compose(par.position, par.quaternion, one); else mT.value.copy(f.matrix); swing.value.set(lean.rz * 3.4, -lean.rx * 2.6 + 0.12 * Math.sin(beat.pos * Math.PI), t * 1.6, smooth01((reveal - 0.3) / 0.4));
        const pk = pop(reveal, 0, 0.42, 1.0); collar.visible = reveal > 0.004; collar.scale.set(lerp(0.55, 1, pk), pk, lerp(0.55, 1, pk)); collar.position.y = -11 * (1 - collar.scale.y); collar.rotation.set(lean.rx * 0.1, 0, lean.rz * 0.1);
        const su = pop(reveal, 0.28, 0.6, 0.6), sm = sun.material as THREE.ShaderMaterial; sun.visible = reveal > 0.28; sun.position.set(Math.sin(f.roll) * -5.5, 5.5 * Math.cos(f.roll) - 20 * (1 - Math.min(1, su)), -17); sun.rotation.z = t * 0.05; sun.scale.setScalar(1 + 0.012 * beat.pulse + 0.05 * sunS.step(fury, dt)); sm.uniforms.uK.value = clamp01(su) * 0.96; sm.uniforms.uP.value = 0.35 * beat.pulse + joy * 0.8 + sunS.x * 1.2;

        // a camel comes by now and then; it hurries when she hisses
        rest -= dt; if (camel < 0 && rest < 0 && reveal > 0.98) camel = 0; if (camel >= 0) { camel += dt * (0.15 + 0.55 * fury); if (camel > 1) { camel = -1; rest = 7 + rnd() * 5; } }
        const ca = camel < 0 ? -1.75 : lerp(-1.62, 1.62, camel); camelA = damp(camelA, camel < 0 ? 0 : 1, 6, dt); const lift = 0.10 * Math.exp(-((ca / 0.3) ** 2)); onHead(ca, BAND(ca) + 0.055 + lift, 2.15, P); onHead(ca + 0.02, BAND(ca + 0.02) + 0.055 + lift, 2.15, Q); X.copy(Q).sub(P).normalize(); Y.copy(P).sub(HEAD.center).normalize().multiplyScalar(0.5); Y.y += 0.9; Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X).normalize();
        const stepA = camel * 95, cs = camel < 0 ? 0.0001 : Math.min(1, camel * 14, (1 - camel) * 14) * 1.5; J.camel.matrix.makeBasis(X, Y, Z).setPosition(P); J.camel.matrix.scale(Q.setScalar(Math.max(0.0001, cs))); J.legA.position.y = 0.05 * Math.sin(stepA); J.legA.rotation.z = 0.0; J.legB.rotation.z = 0; J.legA.position.x = 0.22 * Math.sin(stepA); J.legB.position.x = -0.22 * Math.sin(stepA); J.cneck.rotation.z = 0.12 * Math.sin(stepA * 0.5) - 0.1;

        // the cobra: up she comes, sways, follows her person's gaze, forgets everything for a camel
        const grow = Math.max(0.02, pop(reveal, 0.42, 0.5, 1.1)), watch = camel >= 0 && fury < 0.5 ? 1 : 0; snake.visible = reveal > 0.42; J.chead.scale.setScalar(1);
        const look = lookS.step(watch ? Math.max(-1.1, Math.min(1.1, ca * 0.95)) : f.yaw * 1.15 + 0.22 * Math.sin(t * 0.53), dt), hood = Math.max(0, hoodS.step(fury > 0.4 ? 1.05 : 0.30 + 0.10 * beat.pulse + 0.35 * x.browUp + 0.2 * x.browDown + 0.25 * watch, dt)), bow = Math.max(-0.05, bowS.step(clamp01((pSlow - f.pitch - 0.08) / 0.14) * (1 - fury), dt)), tall = tallS.step(Math.max(x.browUp, x.eyesWide) * (1 - 0.8 * fury) - 0.5 * x.sleepy, dt);
        bend(grow, hood, bow * 0.62 + fury * (0.17 + 0.03 * Math.sin(t * 23)), tall, (0.24 + 0.16 * beat.level + 0.10 * joy) * (1 - 0.65 * watch) * (1 - 0.6 * fury) * (1 - 0.6 * bow), ph, look, tip);
        const nod = -0.42 - 0.5 * bow + 0.30 * watch * Math.exp(-((ca / 0.8) ** 2)) - 0.34 * fury + 0.06 * Math.sin(beat.pos * TAU) + 0.12 * x.sleepy; M.makeRotationFromEuler(E.set(nod, 0, -f.roll * 0.55 + 0.10 * Math.sin(ph - 2.7) + 0.12 * x.browSkew)); J.chead.matrix.copy(tip).multiply(M).scale(Q.setScalar(1.42 * Math.min(1.1, grow) * (reveal > 0.42 ? 1 : 0.0001)));
        const open = clamp01(jawS.step(Math.max(x.mouthOpen * 1.1, joy * 0.12), dt)); J.cjaw.rotation.x = 0.03 + open * 0.72; if (hit && beatNo % 4 === 2) flick = 0.5; flick -= dt; const tg = Math.max(flick > 0 ? Math.abs(Math.sin(flick * 19)) * 0.8 : 0, fury * (0.95 + 0.25 * Math.sin(t * 34))); J.tongue.scale.set(1, 1, Math.max(0.0001, tg)); J.tongue.rotation.set(0.12 * Math.sin(t * 27) - 0.05, 0.14 * Math.sin(t * 21), 0);
        const wide = 1 + 0.22 * clamp01(x.browUp + x.eyesWide + fury * 0.5), gx = watch ? Math.max(-0.5, Math.min(0.5, ca * 0.5)) : 0.18 * Math.sin(t * 0.9); for (const [n, s, shut] of [['L', 1, x.blinkL], ['R', -1, x.blinkR]] as const) { const e = J[`eye${n}`], l = J[`lid${n}`]; e.scale.setScalar(0.86 * wide); l.scale.setScalar(0.86 * wide); e.rotation.set(0.05 + 0.35 * watch, s * 0.22 + gx, 0); const c = Math.max(clamp01(shut * 1.25 - 0.1), 0.34 * (1 - clamp01(x.browUp * 1.6 + fury + watch)), x.sleepy * 0.7, 0.42 * x.browDown); l.rotation.set(lerp(-1.0, 0.62, c), s * 0.22, s * (0.12 + 0.3 * clamp01(x.browDown + fury * 0.6)), 'YXZ'); }

        // earring
        const pe = pop(reveal, 0.6, 0.35, 1.6); J.ring.position.set(8.5, -1.9, 3.1); J.ring.scale.setScalar(pe * 0.95); J.ring.rotation.set(-f.pitch * 0.7 + hang.rx * 0.8, 0.25 - f.yaw * 0.5, -f.roll * 0.8 + hang.rz * 0.8 + 0.05 * Math.sin(beat.pos * Math.PI)); J.cat.rotation.set(hang.rx * 0.5, 0.5 * Math.sin(t * 0.8), hang.rz * 0.6);
        root.updateMatrixWorld(true);

        // sand in the air; from her mouth, gold
        grain.stream(16 * detail * reveal, dt, () => { const near = rnd() < 0.2, l = 0.5 + rnd() * 0.5; return { x: 20 - rnd() * 14, y: -26 + rnd() * 42, z: near ? 9 : -12 + rnd() * 12, vx: -(6 + rnd() * 9), vy: 0.6 + rnd() * 1.6, life: 2.4 + rnd() * 1.6, s0: 0.3 + rnd() * 0.6, s1: 0.2, rot: rnd() * 3, vr: 2, r: 1, g: 0.62 + 0.3 * l, b: 0.2 + 0.3 * l, a: 0.85, sway: 4 }; });
        if (fury > 0.5 && reveal > 0.7) { P.set(0, 0.4, 3.0).applyMatrix4(J.chead.matrix); Q.set(0, 0.9, 9).applyMatrix4(J.chead.matrix).sub(P).normalize(); P.applyQuaternion(f.quat); Q.applyQuaternion(f.quat); grain.stream(75 * detail, dt, () => { const v = 9 + rnd() * 20; return { x: P.x, y: P.y, z: P.z, vx: Q.x * v + (rnd() - 0.5) * 22, vy: Q.y * v + 3 + (rnd() - 0.5) * 16, vz: Q.z * v * 0.4, gravity: 9, drag: 1.3, life: 0.8 + rnd() * 1.1, s0: 0.8 + rnd() * 1.2, s1: 0.3, rot: rnd() * 3, vr: 4, r: 1, g: 0.62 + rnd() * 0.3, b: 0.18 + rnd() * 0.2, sway: 6 }; }); }
        grain.opacity = Math.min(1, reveal * 1.6); grain.update(dt);
      },
      dispose() { for (const g of [head, torso, air, world]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); for (const x of [cMap, cOrm, cBump, skinMap, skinOrm]) x.dispose(); paint.dispose(); desert.dispose(); },
    };
  },
};
export default def;
