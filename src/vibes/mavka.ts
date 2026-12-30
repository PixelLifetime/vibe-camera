import { THREE, V, fuzz, patch, canvasTexture, headShell, onHead, mat, ball, put, taperTube, lathe, Particles, FacePaint, Overlay, Wobble, Spring, pop, clamp01, damp, lerp, smooth01, noise3, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

/** Mavka: hair of willow and birch branches that runs through the four seasons, with a hedgehog who offers himself as a comb, a sleepy owl, mushrooms and a snail in the lift. */

type Ink = THREE.ColorRepresentation | ((c: THREE.Color, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => void);
const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
const mixTo = (c: THREE.Color, a: string, b: string, k: number) => c.copy(C(a)).lerp(C(b), clamp01(k));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = V();
  for (let i = 0, k = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) { at(j / nu, i / nv, p); p.toArray(pos, k * 3); uv[k * 2] = j / nu; uv[k * 2 + 1] = i / nv; }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
/** Many small parts in one draw call; each has its own colour, roughness, glow and joint (an Object3D that may move). Snow settles on it in winter. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.7, glow = 0, snow = 1) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, glow, snow);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  geo() { const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx); return g; }
  mesh(joints: THREE.Object3D[], uWin: { value: number }) {
    const m = patch(fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.8 }), 0.3), 'mavkabag' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; s.uniforms.uWin = uWin;
      s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
      s.fragmentShader = 'varying vec3 vRM; uniform float uWin;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <emissivemap_fragment>', 'float sn=smoothstep(0.62,0.86,normal.y)*uWin*vRM.z; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.86,0.93,1.0),sn); roughnessFactor=mix(roughnessFactor,0.8,sn);').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vRM.y;\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(this.geo(), m); mesh.frustumCulled = false; return mesh;
  }
}
const frame = (at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) => { const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(at); };
/** A small body feather or leaf lying along +y, face to +z. */
const feather = (len: number, wid: number, hook = 0.25, keel = 0.18, nv = 3, tip = 0.8) => grid(2, nv, (u, v, o) => { const x = u * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(v, tip))), 0.75) * wid * 0.5; o.set(x * w, len * (v + (Math.abs(x) > 0.5 ? -0.06 * v : 0)), -hook * len * v * v - Math.abs(x) * keel * w); });

// --- the leaf sheet. It holds shape, not colour: red = light and veins, green = distance from the edge, blue = the outline. The shader paints it for each season.
const CELL = { birch: 0, willow: 1, oak: 2, rowan: 3, fern: 4, frost: 5, wild: 6, linden: 7 };
/** Length to width of each cell's leaf. */
const ASPECT = [0.8, 0.21, 0.62, 0.62, 0.42, 0.5, 0.95, 0.92];
function leafSheet(rnd: () => number) {
  const S = 256, W = S * 4, H = S * 2;
  const make = (bg: string) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!; c.fillStyle = bg; c.fillRect(0, 0, W, H); c.lineCap = c.lineJoin = 'round'; return c; };
  const light = make('#8c8c8c'), edge = make('#000'), mask = make('#000'), all = [light, edge, mask];
  /** One blade from (x, y) upwards, turned by `a`: `w(k)` half width along its length, with veins that swell between. */
  const blade = (x: number, y: number, a: number, L: number, wd: number, w: (k: number) => number, o: { veins?: number; tooth?: number; teeth?: number; lean?: number; fine?: number } = {}) => {
    const { veins = 7, tooth = 0.05, teeth = 14, lean = 0.55, fine = 1 } = o, n = 64, pts: [number, number][] = [];
    const half = (k: number) => Math.max(0, w(k)) * wd * (1 + tooth * (2 * ((k * teeth) % 1) - 1) + tooth * 0.4 * (2 * ((k * teeth * 3) % 1) - 1));
    for (let i = 0; i <= n; i++) pts.push([half(i / n), -(i / n) * L]);
    const path = (c: CanvasRenderingContext2D, q: number) => { c.beginPath(); c.moveTo(0, 0); for (const [px, py] of pts) c.lineTo(px * q, py * (0.5 + 0.5 * q) - L * 0.25 * (1 - q)); for (let i = n; i >= 0; i--) c.lineTo(-pts[i][0] * q, pts[i][1] * (0.5 + 0.5 * q) - L * 0.25 * (1 - q)); c.closePath(); };
    for (const c of all) { c.save(); c.translate(x, y); c.rotate(a); }
    mask.fillStyle = '#fff'; path(mask, 1); mask.fill();
    for (let i = 0; i <= 12; i++) { const q = 1 - i / 13, g = Math.round(255 * Math.pow(i / 12, 0.8)); edge.fillStyle = `rgb(${g},${g},${g})`; path(edge, q); edge.fill(); }
    const g = light.createLinearGradient(-wd * 0.5, 0, wd * 0.5, 0); g.addColorStop(0, '#858585'); g.addColorStop(0.49, '#6a6a6a'); g.addColorStop(0.51, '#a4a4a4'); g.addColorStop(1, '#8b8b8b'); light.fillStyle = g; path(light, 1.03); light.fill(); path(light, 1.02); light.clip();
    for (let i = 0; i < veins; i++) for (const s of [-1, 1]) {
      const k = 0.05 + (i / veins) * 0.86 + (s > 0 ? 0.02 : 0), y0 = -k * L, X = s * wd * 0.62, Y = y0 - lean * wd * (0.75 + 0.3 * k), v = (dy: number, lw: number, st: string) => { light.strokeStyle = st; light.lineWidth = lw * fine; light.beginPath(); light.moveTo(0, y0 + dy); light.quadraticCurveTo(X * 0.55, y0 + (Y - y0) * 0.4 + dy, X, Y + dy); light.stroke(); };
      v(L * 0.028, L * 0.05, 'rgba(40,40,40,0.28)'); v(-L * 0.012, L * 0.03, 'rgba(210,210,210,0.18)'); v(0, 2.6, 'rgba(238,238,238,0.72)');
    }
    for (let i = 0; i < 50 * fine; i++) { const v = rnd() < 0.5 ? 30 : 230; light.fillStyle = `rgba(${v},${v},${v},${0.05 + rnd() * 0.1})`; light.beginPath(); light.arc((rnd() - 0.5) * wd, -rnd() * L, 2 + rnd() * 6 * fine, 0, TAU); light.fill(); }
    light.strokeStyle = '#f4f4f4'; light.lineWidth = Math.max(2, 5 * fine); light.beginPath(); light.moveTo(0, 0); light.lineTo(0, -L * 0.97); light.stroke();
    for (const c of all) c.restore();
  };
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, tone = '#cfcfcf') => { for (const [c, st] of [[light, tone], [edge, '#b0b0b0'], [mask, '#fff']] as const) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); } };
  const at = (i: number): [number, number] => [(i % 4) * S + S / 2, (i >> 2) * S + S - 6], bow = (k: number, p: number) => Math.pow(Math.sin(Math.PI * Math.pow(clamp01(k), p)), 0.8);
  { const [x, y] = at(CELL.birch); line(x, y, x, y - 30, 7); blade(x, y - 26, 0, 214, 226, (k) => 0.5 * (k < 0.3 ? smooth01(k / 0.3 * 0.72 + 0.1) / 0.94 : Math.pow(1 - (k - 0.3) / 0.7, 0.88)), { veins: 7, tooth: 0.1, teeth: 13 }); }
  { const [x, y] = at(CELL.willow); blade(x, y, 0, 244, 240, (k) => 0.47 * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.78)), 0.75), { veins: 11, tooth: 0.03, teeth: 24, lean: 0.12 }); }
  { const [x, y] = at(CELL.oak); line(x, y, x, y - 24, 8); blade(x, y - 14, 0, 232, 236, (k) => 0.49 * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.985 + 0.012, 1.25)), 0.55) * (0.58 + 0.42 * Math.pow(Math.abs(Math.sin(Math.PI * (k * 4.6 + 0.02))), 0.75)), { veins: 5, tooth: 0.012, teeth: 9, lean: 0.36 }); }
  { const [x, y] = at(CELL.rowan); line(x, y, x, y - 190, 6); for (let i = 0; i < 6; i++) { const k = i / 6, l = 92 * (0.78 + 0.34 * Math.sin(k * 3)); for (const s of [-1, 1]) blade(x + s * 2, y - 26 - k * 172, s * (1.22 - 0.28 * k), l, 34, (q) => 0.5 * bow(q, 0.75), { veins: 6, tooth: 0.14, teeth: 10, lean: 0.7, fine: 0.55 }); } blade(x, y - 178, 0, 66, 36, (q) => 0.5 * bow(q, 0.75), { veins: 6, tooth: 0.14, teeth: 10, fine: 0.55 }); }
  { const [x, y] = at(CELL.fern); line(x, y, x, y - 236, 6); for (let i = 0; i < 17; i++) { const k = i / 17, l = 118 * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.93 + 0.05, 0.62)), 0.9) + 7; for (const s of [-1, 1]) blade(x, y - 12 - k * 226 - (s > 0 ? 5 : 0), s * (1.36 - 0.55 * k), l, 19, (q) => 0.5 * (1 - 0.75 * q) * (0.62 + 0.38 * Math.abs(Math.sin(q * Math.PI * 7))), { veins: 0, tooth: 0, fine: 0.3 }); } }
  { // hoarfrost: a feather of ice needles
    const [x, y] = at(CELL.frost), needle = (x0: number, y0: number, a: number, l: number, w: number, d: number) => { const x1 = x0 + Math.sin(a) * l, y1 = y0 - Math.cos(a) * l; line(x0, y0, x1, y1, w, d ? '#a8a8a8' : '#ffffff'); if (d < 2) for (let i = 1; i < (d ? 5 : 15); i++) { const k = i / (d ? 5 : 15); for (const s of [-1, 1]) needle(lerp(x0, x1, k), lerp(y0, y1, k), a + s * (0.95 + (rnd() - 0.5) * 0.2), l * (d ? 0.3 : 0.42 * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.7)), 0.8) + 0.05) * (0.75 + rnd() * 0.5), Math.max(3.4, w * 0.62), d + 1); } }; needle(x, y, 0, 240, 11, 0); }
  { const [x, y] = at(CELL.wild); line(x, y, x, y - 96, 7); for (const s of [-1, 1, 0]) blade(x + s * 3, y - (s ? 86 : 96), s * 1.15, s ? 116 : 146, 112, (k) => 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.95)), 0.7), { veins: 7, tooth: 0.16, teeth: 8, lean: 0.7, fine: 0.8 }); }
  { const [x, y] = at(CELL.linden); line(x, y, x, y - 40, 7); blade(x, y - 26, 0, 216, 246, (k) => 0.5 * (k < 0.34 ? Math.pow(k / 0.34, 0.38) : Math.pow(1 - Math.pow((k - 0.34) / 0.66, 1.6), 0.8) * (1 - 0.12 * k)), { veins: 6, tooth: 0.07, teeth: 17, lean: 0.5 }); }
  const out = make('#000'); out.globalCompositeOperation = 'lighter';
  [light, edge, mask].forEach((c, i) => { c.globalCompositeOperation = 'multiply'; c.fillStyle = ['#f00', '#0f0', '#00f'][i]; c.fillRect(0, 0, W, H); out.drawImage(c.canvas, 0, 0); });
  const t = new THREE.CanvasTexture(out.canvas); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

const NP = 14, PIN = 5;
/** Branches that hang from the head. The simulation runs in camera space; the points go to the shader in head space, in a small float texture. */
class Hair {
  readonly P: Float32Array; private O: Float32Array; readonly L: Float32Array; readonly tex: THREE.DataTexture; fresh = true;
  constructor(readonly n: number, private pins: Float32Array, private len: number[], private side: number[], private grow: number[]) {
    this.P = new Float32Array(n * NP * 3); this.O = new Float32Array(n * NP * 3); this.L = new Float32Array(n * NP * 4);
    this.tex = new THREE.DataTexture(this.L, NP, n, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
  }
  /** wind: x y z push in cm/s2; out: push away from the head; (hx hy hz) with radius hr, in head space: something that rolls through the hair. */
  step(M: THREE.Matrix4, I: THREE.Matrix4, dt: number, t: number, w: { x: number; y: number; z: number; out: number; hx: number; hy: number; hz: number; hr: number; beat: number }) {
    const m = M.elements, v = I.elements, { n, P, O, L, pins, len, side, grow } = this, G = 400;
    dt = Math.min(dt, 0.05); const steps = Math.max(1, Math.ceil(dt / 0.0175)), h = dt / steps, drag = Math.exp(-1.9 * h);
    const pin = (s: number, j: number, k: number) => { const a = (s * PIN + j) * 3, b = (s * NP + j) * 3, x = pins[a], y = pins[a + 1], z = pins[a + 2]; P[b] += (m[0] * x + m[4] * y + m[8] * z + m[12] - P[b]) * k; P[b + 1] += (m[1] * x + m[5] * y + m[9] * z + m[13] - P[b + 1]) * k; P[b + 2] += (m[2] * x + m[6] * y + m[10] * z + m[14] - P[b + 2]) * k; };
    const far = Math.hypot(P[0] - m[12], P[1] - m[13], P[2] - m[14]) > 60;
    if (this.fresh || far) { this.fresh = false; for (let s = 0; s < n; s++) { for (let j = 0; j < PIN; j++) pin(s, j, 1); const seg = len[s] / (NP - PIN); for (let j = PIN; j < NP; j++) { const b = (s * NP + j) * 3, a = (s * NP + PIN - 1) * 3; P[b] = P[a]; P[b + 1] = P[a + 1] - seg * (j - PIN + 1); P[b + 2] = P[a + 2]; } } O.set(P); }
    for (let q = 0; q < steps; q++) for (let s = 0; s < n; s++) {
      const seg = len[s] / (NP - PIN), base = s * NP * 3, sg = side[s], g = grow[s]; for (let j = 0; j < PIN; j++) pin(s, j, 1 / (steps - q));
      const sway = Math.sin(t * 1.25 + s * 0.9) * 22 + Math.sin(t * 2.3 + s * 2.1) * 12, ox = m[0] * sg * w.out, oy = m[1] * sg * w.out, oz = m[2] * sg * w.out;
      for (let j = PIN; j < NP; j++) { const b = base + j * 3, k = (j - PIN + 1) / (NP - PIN); for (let c = 0; c < 3; c++) { const p = P[b + c], d = (p - O[b + c]) * drag; O[b + c] = p; P[b + c] = p + d; } P[b] += (w.x + sway * k + ox) * h * h; P[b + 1] += (w.y - G + oy + w.beat * 160 * k) * h * h; P[b + 2] += (w.z + sway * 0.4 * k + oz) * h * h; }
      for (let it = 0; it < 5; it++) {
        for (let j = PIN; j < NP; j++) { const b = base + j * 3, a = b - 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = Math.hypot(x, y, z) || 1e-4, e = (d - seg) / d; if (j === PIN) { P[b] -= x * e; P[b + 1] -= y * e; P[b + 2] -= z * e; } else { const f = e * 0.5; P[a] += x * f; P[a + 1] += y * f; P[a + 2] += z * f; P[b] -= x * f; P[b + 1] -= y * f; P[b + 2] -= z * f; } }
        for (let j = PIN; j < NP - 1; j++) { const b = base + j * 3; for (let c = 0; c < 3; c++) P[b + c] += ((P[b + c - 3] + P[b + c + 3]) * 0.5 - P[b + c]) * 0.16; }
      }
      // out of the head and out of the face, in head space
      for (let j = PIN; j < NP; j++) {
        const b = base + j * 3, X = P[b], Y = P[b + 1], Z = P[b + 2]; let x = v[0] * X + v[4] * Y + v[8] * Z + v[12], y = v[1] * X + v[5] * Y + v[9] * Z + v[13], z = v[2] * X + v[6] * Y + v[10] * Z + v[14], hit = false;
        const ey = (y - 3.2) / (10.9 + g), ex = x / (8.7 + g), ez = (z + 3) / ((z > -3 ? 8.5 : 10.4) + g), d = Math.sqrt(ex * ex + ey * ey + ez * ez); if (d < 1) { x /= d; y = 3.2 + (y - 3.2) / d; z = -3 + (z + 3) / d; hit = true; }
        const keep = 8.7 + g * 0.35; if (z > -3 && y < 9 && y > -13 && x * sg < keep) { x = lerp(x, sg * keep, 0.5); hit = true; }
        if (w.hr > 0) { const dx = x - w.hx, dy = y - w.hy, dz = z - w.hz, r = Math.hypot(dx, dy, dz); if (r < w.hr) { const f = (w.hr - r) / (r || 1) * 0.35; x += dx * f; y += dy * f; z += dz * f - 0.1; hit = true; } }
        if (hit) { P[b] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[b + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[b + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
      }
    }
    for (let i = 0, a = 0, b = 0; i < n * NP; i++, a += 3, b += 4) { const X = P[a], Y = P[a + 1], Z = P[a + 2]; L[b] = v[0] * X + v[4] * Y + v[8] * Z + v[12]; L[b + 1] = v[1] * X + v[5] * Y + v[9] * Z + v[13]; L[b + 2] = v[2] * X + v[6] * Y + v[10] * Z + v[14]; }
    this.tex.needsUpdate = true;
  }
  /** Place and direction at u = 0..1 along branch s, in head space. */
  at(s: number, u: number, p: THREE.Vector3, d: THREE.Vector3) { const x = clamp(u, 0, 0.999) * (NP - 1), i = Math.floor(x), f = x - i, a = (s * NP + i) * 4, L = this.L; d.set(L[a + 4] - L[a], L[a + 5] - L[a + 1], L[a + 6] - L[a + 2]); p.set(L[a] + d.x * f, L[a + 1] + d.y * f, L[a + 2] + d.z * f); d.normalize(); }
}
const STRAND = `uniform sampler2D tP;
  vec3 pt(int i,int r){ return texelFetch(tP,ivec2(clamp(i,0,${NP - 1}),r),0).xyz; }
  void strand(float row,float u,out vec3 p,out vec3 t){ int r=int(row+0.5); float x=clamp(u,0.0,0.9999)*${(NP - 1).toFixed(1)}; int i=int(x); float f=x-float(i); vec3 a=pt(i-1,r),b=pt(i,r),c=pt(i+1,r),d=pt(i+2,r);
    p=0.5*(2.0*b+(c-a)*f+(2.0*a-5.0*b+4.0*c-d)*f*f+(3.0*b-a-3.0*c+d)*f*f*f); t=normalize((c-a)*(1.0-f)+(d-b)*f+vec3(0.0,-1e-4,0.0)); }\n`;
/** The change of season runs from the crown (k = 0) to the tips (k = 1). */
const SEASON = `uniform float uSA,uSB,uW,uT,uR,uGust; uniform vec3 uDown;
  float waveQ(float k){ return clamp((uW*1.4-k)/0.4,0.0,1.0); }
  float winterAt(float q){ return (uSA>2.5?1.0-q:0.0)+(uSB>2.5?q:0.0); }
  float grown(float at){ float x=clamp((uR-at)/0.4,0.0,1.0)-1.0; return uR<=at?0.0:max(0.0,1.0+2.7*x*x*x+1.7*x*x); }\n`;
const LEAFY = `varying vec4 vLf; varying vec3 vQ; uniform float uSA,uSB,uT; uniform vec3 uSun;
  vec3 leafCol(float se,vec4 l,float e){ float kind=l.w;
    if(se<0.5) return mix(mix(vec3(0.09,0.27,0.02),vec3(0.27,0.46,0.045),l.x),vec3(0.42,0.56,0.12),(1.0-e)*0.35);
    if(se<1.5) return mix(vec3(0.018,0.125,0.022),vec3(0.13,0.34,0.035),l.x*l.x)*(0.85+0.35*l.y)+vec3(0.05,0.07,0.0)*(1.0-e);
    if(se<2.5){ float x=l.x*1.25-0.12+(0.5-e)*0.55; vec3 c=mix(vec3(0.95,0.52,0.03),vec3(0.86,0.19,0.012),smoothstep(0.15,0.5,x)); c=mix(c,vec3(0.50,0.018,0.012),smoothstep(0.55,0.95,x)); return mix(c,vec3(0.34,0.42,0.04),smoothstep(0.5,1.0,e)*step(0.62,l.y)*0.7); }
    if(kind<5.5&&kind>4.5) return mix(vec3(0.50,0.72,1.0),vec3(0.95,0.98,1.0),0.35+0.65*l.x);
    return mix(vec3(0.82,0.90,1.0),mix(vec3(0.20,0.075,0.028),vec3(0.42,0.17,0.05),l.x),smoothstep(0.05,0.30,e)); }\n`;

const def: VibeDef = {
  id: 'mavka',
  colors: ['#4f9a3c', '#f1ead6'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), between = (a: number, b: number) => a + rnd() * (b - a);
    const U = { uSA: { value: 0 }, uSB: { value: 0 }, uW: { value: 9 }, uT: { value: 0 }, uR: { value: 0 }, uGust: { value: 0 }, uDown: { value: V(0, -1, 0) }, uSun: { value: new THREE.Color(1, 0.9, 0.6) }, uWin: { value: 0 }, uPerk: { value: 0 } };
    const sheet = leafSheet(rnd), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(), v = V(), d = V(), E = new THREE.Euler();

    // --- the branches: where they lie on the head and how long they hang
    const defs: { a: number; e: number; grow: number; len: number; kind: number }[] = [];
    for (const s of [1, -1]) {
      for (const [deg, len, e] of [[70, 21, 0.28], [78, 24, 0.22], [87, 21, 0.17], [96, 25, 0.12], [107, 22, 0.05], [122, 25, 0], [141, 21, 0], [162, 24, 0]] as const) defs.push({ a: s * (deg + between(-3, 3)) * Math.PI / 180, e, grow: 1.7 + rnd() * 0.4, len: len + between(-2, 2), kind: rnd() < 0.5 ? 1 : 0 });
      for (const [deg, len, e, kind] of [[66, 14, 0.40, 0], [75, 20, 0.34, 1], [88, 18, 0.26, 0], [101, 23, 0.2, 1], [128, 19, 0.1, 0]] as const) defs.push({ a: s * (deg + between(-3, 3)) * Math.PI / 180, e, grow: 3.1 + rnd() * 0.5, len: len + between(-2, 2), kind });
    }
    const NS = defs.length, pins = new Float32Array(NS * PIN * 3);
    defs.forEach((b, s) => { for (let j = 0; j < PIN; j++) { const w = j / (PIN - 1); onHead(b.a * lerp(0.8, 1, w), lerp(1.46, b.e, Math.pow(w, 0.9)), b.grow * lerp(0.75, 1.1, w), v).toArray(pins, (s * PIN + j) * 3); } });
    const hair = new Hair(NS, pins, defs.map((b) => b.len), defs.map((b) => Math.sign(b.a)), defs.map((b) => b.grow)), tP = { value: hair.tex };

    // --- twigs: brown and birch-pale, white with frost in winter
    const twigBase = grid(4, 18, (u, k, o) => o.set(u, k, 0)), twigG = new THREE.InstancedBufferGeometry(); twigG.index = twigBase.index; twigG.setAttribute('position', twigBase.attributes.position); twigG.setAttribute('normal', twigBase.attributes.normal); twigG.instanceCount = NS;
    const twigM = patch(new THREE.MeshStandardMaterial({ roughness: 0.75, envMapIntensity: 0.6 }), 'mavkatwig', (s) => {
      Object.assign(s.uniforms, U, { tP });
      s.vertexShader = STRAND + SEASON + 'varying vec3 vTw;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `float u=position.y, an=position.x*6.28318; float id=float(gl_InstanceID); vec3 sp,st; strand(id,u,sp,st); vec3 so=normalize(sp-vec3(0.0,1.0,-3.0)+vec3(0.0,0.0,1e-3)); so=normalize(so-st*dot(so,st)); vec3 ss=cross(st,so); vec3 objectNormal=so*cos(an)+ss*sin(an);
        float win=winterAt(waveQ(u)); float rad=mix(0.23,0.065,pow(u,0.7))*(1.0+0.35*win*(0.6+0.8*sin(u*190.0+an*2.0+id))+0.12*sin(u*70.0+id)); rad*=smoothstep(-0.01,0.10,u)*smoothstep(0.0,0.06,clamp(uR*1.5-0.1,0.0,1.0)-u); vTw=vec3(u,id,win);`)
        .replace('#include <begin_vertex>', 'vec3 transformed=sp+objectNormal*rad;');
      s.fragmentShader = 'varying vec3 vTw;\n' + s.fragmentShader.replace('#include <color_fragment>', `float b=fract(vTw.y*0.37); vec3 bark=b<0.5?mix(vec3(0.62,0.58,0.50),vec3(0.16,0.075,0.04),smoothstep(0.1,0.45,vTw.x)):mix(vec3(0.20,0.16,0.05),vec3(0.42,0.36,0.09),vTw.x); bark*=0.75+0.35*step(0.25,fract(vTw.x*31.0+vTw.y)); diffuseColor.rgb=bark;`).replace('#include <emissivemap_fragment>', 'float rime=vTw.z*clamp(0.30+0.55*normal.y+0.35*normal.x+0.5*fract(sin(floor(vTw.x*160.0)+vTw.y*7.0)*43.7),0.0,1.0); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.78,0.88,1.0),rime);');
    });
    const twigs = new THREE.Mesh(twigG, twigM); twigs.frustumCulled = false; head.add(twigs);

    // --- leaves: one folded blade; the shader seats it on a branch (or takes a fixed place), picks its shape and paints the season
    const blade = (nu: number, nv: number) => grid(nu, nv, (u, k, o) => { const x = u - 0.5; o.set(x, k, 0.34 * Math.abs(x) - 0.30 * k * k + 0.10 * Math.sin(k * 3.1) + 0.05 * Math.sin(k * 9 + Math.sign(x)) * Math.abs(x) * 2); });
    const leafMat = (hang: boolean) => patch(fuzz(new THREE.MeshStandardMaterial({ map: sheet, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.5, envMapIntensity: 0.75 }), 0.22), 'mavkaleaf' + hang, (s) => {
      Object.assign(s.uniforms, U, { tP });
      s.vertexShader = (hang ? STRAND : '') + SEASON + 'attribute vec4 aA,aB; varying vec4 vLf; varying vec3 vQ; uniform float uPerk;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
        float q=waveQ(aB.y); bool cold=uSA>2.5||uSB>2.5; float se=q<0.5?uSA:uSB, cell=aB.x; if(se>2.5&&cell!=2.0) cell=5.0;
        float grow=grown(aB.y*0.55)*aA.w*(cold?abs(2.0*q-1.0):1.0+0.35*sin(q*3.1416))*(se<0.5?0.80:se>2.5?(cell==5.0?0.62:0.9):1.0);
        float asp=cell<0.5?0.80:cell<1.5?0.21:cell<2.5?0.62:cell<3.5?0.62:cell<4.5?0.42:cell<5.5?0.46:cell<6.5?0.95:0.92;
        vLf=vec4(aB.z,aB.w,q,cell); vQ=vec3(uv.x,uv.y,winterAt(q)); vMapUv=vec2((mod(cell,4.0)+0.015+0.97*uv.x)*0.25,(cell<3.5?0.5:0.0)+0.004+0.496*uv.y);
        float ph=aB.w*6.2832, fl=sin(uT*(1.7+aB.z*1.6)+ph)*0.09+uGust*(0.35*sin(uT*23.0+ph*3.0)+0.25);
        ${hang ? `vec3 sp,st; strand(aA.x,aA.y,sp,st); vec3 so=normalize(sp-vec3(0.0,1.0,-3.0)); so=normalize(so-st*dot(so,st)); vec3 ss=cross(st,so);
        vec3 lie=ss*sin(aA.z)+so*cos(aA.z); vec3 Y=normalize(st*(0.62-0.35*uPerk)+lie*0.72+uDown*0.38+ss*fl); vec3 Z=so*0.8+lie*0.35-uDown*0.35; Z=normalize(Z-Y*dot(Y,Z)); mat3 B=mat3(cross(Y,Z),Y,Z);
        vec3 objectNormal=B*normal; vec3 base=sp+so*0.12+lie*0.12; if(uSB>2.5&&q<0.5) base+=uDown*q*q*22.0+ss*sin(ph)*q*6.0;`
        : 'vec3 objectNormal=normal;'}`)
        .replace('#include <begin_vertex>', hang ? 'vec3 transformed=base+B*(position*vec3(asp,1.0,1.0)*grow);' : 'vec3 transformed=position*vec3(asp,1.0,1.0)*grow; transformed.z+=position.y*position.y*grow*(fl*0.7-0.22*uPerk); transformed.x+=position.y*position.y*grow*fl*0.4;');
      s.fragmentShader = LEAFY + s.fragmentShader.replace('#include <map_fragment>', `vec4 L=texture2D(map,vMapUv); diffuseColor.a=L.b; float qq=(uSA>2.5||uSB>2.5)?step(0.5,vLf.z):vLf.z; vec3 lc=mix(leafCol(uSA,vLf,L.g),leafCol(uSB,vLf,L.g),qq); diffuseColor.rgb=lc*(0.22+1.42*L.r)*mix(0.55,1.0,smoothstep(0.0,0.4,vQ.y)); float ice=0.0;`)
        .replace('#include <emissivemap_fragment>', 'float sn=smoothstep(0.35,0.95,normal.y+(L.r-0.5)*0.7)*vQ.z*(vLf.w>1.5&&vLf.w<2.5?0.85:0.2); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.88,0.94,1.0),sn);')
        .replace('#include <opaque_fragment>', `float through=max(0.0,dot(normal,normalize(vec3(-0.45,-0.55,0.35))))+0.25; outgoingLight+=diffuseColor.rgb*uSun*through*(0.42-0.25*vQ.z); float fr=vLf.z>0.0&&vLf.z<1.0?exp(-pow((vLf.z-0.5)*4.0,2.0)):0.0; outgoingLight+=(uSun*0.12+diffuseColor.rgb*0.9)*fr*0.55;\n#include <opaque_fragment>`);
    });
    const plantA: number[] = [], plantB: number[] = [];
    defs.forEach((b, s) => { const n = b.kind ? 26 : 24; for (let i = 0; i < n; i++) { const u = 0.05 + 0.945 * Math.pow((i + rnd() * 0.5) / n, 0.92), side = i % 2 ? 1 : -1, end = i === n - 1, near = Math.abs(b.a) < 1.6 && side * b.a > 0; plantA.push(s, u, near ? side * between(0.1, 0.8) : rnd() < 0.25 ? between(-0.6, 0.6) : side * between(0.6, 1.95), (near ? 0.8 : 1) * (b.kind ? between(3.9, 6.6) : between(2.6, 4.6)) * lerp(1.05, 0.8, u) * (end ? 0.9 : 1)); plantB.push(b.kind, clamp01(0.12 + u * 0.88), rnd(), rnd()); } });
    const leafG = new THREE.InstancedBufferGeometry(), lb = blade(2, 3); leafG.index = lb.index; for (const k of ['position', 'normal', 'uv']) leafG.setAttribute(k, lb.attributes[k]); leafG.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(plantA), 4)); leafG.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(plantB), 4)); leafG.instanceCount = plantA.length / 4;
    const hangM = leafMat(true), leaves = new THREE.Mesh(leafG, hangM); leaves.frustumCulled = false; head.add(leaves);

    // --- the wreath: leaves only, laid from the middle of the forehead to both sides, and tufts of fern and twig that stand up
    type Seat = { m: THREE.Matrix4; cell: number; size: number; k: number };
    const fixedM = leafMat(false), plantFixed = (list: Seat[], to: THREE.Group, nu = 2, nv = 4) => {
      const g = blade(nu, nv), im = new THREE.InstancedMesh(g, fixedM, list.length); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [0, 0, 0, l.size])), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [l.cell, l.k, rnd(), rnd()])), 4));
      list.forEach((l, i) => im.setMatrixAt(i, l.m)); im.frustumCulled = false; to.add(im); return im;
    };
    const ring = (a: number, out = V()) => onHead(a, lerp(0.60, 0.40, (1 - Math.cos(a)) / 2), 1.5, out);
    const seats: Seat[] = [], seat = (a: number, row: number, cell: number, size: number) => {
      const out = V(Math.sin(a), 0, Math.cos(a)), side = V(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(a >= 0 ? 1 : -1), p = ring(a), up = [-0.5, 0.12, 0.72, 1.25][row] + between(-0.18, 0.18);
      p.addScaledVector(out, [0.75, 1.15, 0.7, -0.2][row]).y += [-0.5, 0.1, 0.9, 1.4][row]; const dir = side.multiplyScalar([0.75, 0.9, 0.7, 0.35][row] + between(-0.2, 0.2)).addScaledVector(out, [0.35, 0.5, 0.32, 0.05][row]); dir.y = up;
      const z = out.clone().multiplyScalar(1).add(V(between(-0.3, 0.3), [0.05, 0.35, 0.5, 0.2][row], 0.25)); seats.push({ m: frame(p, dir, z), cell, size, k: clamp01(0.02 + Math.abs(a) * 0.1) });
    };
    const { birch, oak, rowan, fern, wild, linden } = CELL;
    for (let i = 0; i < 30; i++) { const a = ((i + 0.5) / 30 * 2 - 1) * 1.95; seat(a, 0, [oak, birch, linden, oak, wild][i % 5], [3.5, 2.7, 2.7, 3.7, 2.9][i % 5]); seat(a + 0.05, 1, [oak, oak, birch, rowan, linden][(i * 3 + 1) % 5], [4.8, 4.5, 3.4, 5.6, 3.3][(i * 3 + 1) % 5]); }
    for (let i = 0; i < 26; i++) { const a = ((i + 0.5) / 26 * 2 - 1) * 1.95; seat(a, 2, [rowan, oak, fern, oak, birch, linden][i % 6], [6.0, 5.2, 7.0, 4.8, 3.9, 3.8][i % 6]); if (i % 2) { const far = Math.abs(a) > 0.55; seat(a, 3, far ? [fern, rowan, fern, oak][(i >> 1) % 4] : oak, far ? [8.6, 6.6, 7.8, 5.6][(i >> 1) % 4] : 4.2); } }
    for (const [deg, up, cell, size, tw] of [[0, -0.55, oak, 3.6, 0.1], [-5, 0.7, linden, 3.4, -0.5], [6, 0.9, birch, 3.5, 0.5], [-2, 1.5, rowan, 5.2, -0.25], [3, 1.4, oak, 4.6, 0.35], [-9, -0.5, birch, 2.8, -0.5], [9, -0.45, wild, 2.9, 0.5]] as const) { const a = deg * Math.PI / 180, p = ring(a), out = V(Math.sin(a), 0, Math.cos(a)); p.addScaledVector(out, 1.3).y += up * 0.6; seats.push({ m: frame(p, V(tw, up < 0 ? -1 : 1, 0.45), out.add(V(0, 0.2, 0))), cell, size, k: 0.02 }); }
    // some lie on the crown, for when the hedgehog is away
    for (let i = 0; i < 24; i++) { const a = i * 2.4, e = lerp(1.42, 0.86, Math.sqrt((i + 0.5) / 24)), p = onHead(a, e, 1.5 + (i % 3) * 0.2), out = p.clone().sub(V(0, 3.2, -3)).normalize(); seats.push({ m: frame(p, V(Math.sin(a) + between(-0.5, 0.5), -0.25, Math.cos(a) + between(-0.5, 0.5)), out.add(V(between(-0.2, 0.2), 0, 0.3))), cell: [oak, birch, linden, fern, birch, rowan][i % 6], size: [4.6, 3.8, 3.6, 6.0, 4.0, 5.4][i % 6], k: 0.01 }); }
    const wreath = plantFixed(seats, head);

    // --- moss and fine twigs on the skull, parted in the middle
    const moss = canvasTexture(512, 256, (c, w, h) => { c.fillStyle = '#6a6a6a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const x = rnd() * w, g = rnd() < 0.55 ? 30 + rnd() * 50 : 130 + rnd() * 120, y = rnd() * h, l = 20 + rnd() * 90; c.strokeStyle = `rgba(${g},${g},${g},0.6)`; c.lineWidth = 0.7 + rnd() * 2.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + rnd() * 10 - 5, y + l * 0.5, x + rnd() * 16 - 8, y + l); c.stroke(); } });
    const shellG = headShell((a) => { const s = Math.abs(a); return s < 0.6 ? 0.72 : lerp(0.72, 0.50, smooth01((s - 0.6) / 0.8)); }, (a, k) => 0.5 + 0.9 * Math.sin(Math.min(1, k * 2 + 0.2) * Math.PI * 0.5) + 0.10 * Math.sin(a * 31 + Math.sin(a * 11) * 2) * (1 - k), 48, 10);
    const shellM = patch(fuzz(new THREE.MeshStandardMaterial({ map: moss, bumpMap: moss, bumpScale: 3, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }), 0.4), 'mavkamoss', (s) => { Object.assign(s.uniforms, U); s.vertexShader = SEASON + 'varying float vWq;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWq=waveQ((1.0-uv.y)*0.3);'); s.fragmentShader = 'varying float vWq; uniform float uSA,uSB; vec3 mossCol(float se){ return se<0.5?vec3(0.20,0.33,0.05):se<1.5?vec3(0.05,0.15,0.03):se<2.5?vec3(0.30,0.12,0.025):vec3(0.42,0.52,0.66); }\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=mix(mossCol(uSA),mossCol(uSB),vWq)*2.2;'); });
    const shell = new THREE.Mesh(shellG, shellM); head.add(shell);

    // --- what grows on it: birch catkins, bird-cherry blossom, rowan berries, wild strawberries, dew. [branch, place along it] or a fixed place in the wreath
    const deco = (g: THREE.BufferGeometry, n: number, o: THREE.MeshStandardMaterialParameters, soft = 0.2) => { const im = new THREE.InstancedMesh(g, fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, ...o }), soft), n); im.frustumCulled = false; head.add(im); return im; };
    const catkinG = new Bag().add(grid(5, 13, (u, k, o) => { const a = u * TAU, r = 0.29 * Math.pow(Math.sin(Math.PI * clamp(k * 0.92 + 0.06, 0, 1)), 0.45) * (Math.round(k * 13) % 2 ? 1.16 : 0.88); o.set(Math.cos(a) * r, -k * 3.3, Math.sin(a) * r); }, true), (c, u, k) => { mixTo(c, '#8c7f2a', '#dcd570', (Math.round(k * 13) % 2 ? 0.85 : 0.25) + 0.15 * Math.sin(u * TAU * 2 + k * 40)); if (k > 0.93) c.lerp(C('#a8622a'), 0.5); }).geo();
    const petal5 = (b: Bag, at: THREE.Matrix4, r: number) => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; b.add(grid(1, 1, (u, k, o) => { const w = (u - 0.5) * (k ? 1.05 : 0.45), rr = k ? r : 0.05; o.set(Math.cos(a) * rr - Math.sin(a) * w * r, k * r * 0.28, Math.sin(a) * rr + Math.cos(a) * w * r); }).applyMatrix4(at), (c, _u, k) => { mixTo(c, '#d8e0a8', '#ffffff', k); }); } b.add(put(new THREE.OctahedronGeometry(0.13 + r * 0.05), 0, 0.12, 0).applyMatrix4(at), '#ffc83a'); };
    const cherryB = new Bag(); cherryB.add(grid(3, 4, (u, k, o) => o.set(Math.cos(u * TAU) * 0.05, -k * 4.2, Math.sin(u * TAU) * 0.05), true), '#7f9a3c'); for (let i = 0; i < 11; i++) { const k = i / 11, a = i * 2.4, r = lerp(0.85, 0.3, k), out = V(Math.cos(a), -0.35, Math.sin(a)); petal5(cherryB, frame(V(Math.cos(a) * r, -0.5 - k * 4.0, Math.sin(a) * r), out, V(0, 1, 0.1)), lerp(0.62, 0.42, k)); }
    const berryB = new Bag(); for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 1.0 * Math.sqrt((i + 0.4) / 10), s = between(0.38, 0.46); berryB.add(put(new THREE.SphereGeometry(s, 6, 4), Math.cos(a) * r, -1.5 - 0.5 * Math.cos(r * 1.5) + between(-0.15, 0.15), Math.sin(a) * r), (c, _u, _v, p, n) => { mixTo(c, '#a80f04', '#ff5a18', 0.5 + 0.5 * n.y); if (n.y < -0.93) c.set('#2a0a04'); void p; }); berryB.add(taperTube([V(0, 0, 0), V(Math.cos(a) * r * 0.5, -0.7, Math.sin(a) * r * 0.5), V(Math.cos(a) * r, -1.5, Math.sin(a) * r)], () => 0.045, 1, 3), '#8a3a1c'); }
    const strawB = new Bag(); for (const [x, y, z, s, t] of [[0, -1.5, 0.3, 1, 0], [-0.95, -0.9, 0.1, 0.8, -0.35], [0.9, -0.75, -0.1, 0.62, 0.4]] as const) { const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, t)), V(s, s, s)); strawB.add(put(lathe([[0.02, -0.85], [0.3, -0.6], [0.56, -0.1], [0.5, 0.25], [0.1, 0.4]], 9, 1), 0, 0, 0).applyMatrix4(m), (c, u, k) => { mixTo(c, '#8e0508', '#e8170f', 0.35 + 0.65 * k + 0.12 * Math.sin(u * 40 + k * 20)); }, 0, 0.3); if (s > 0.7) for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.6, k = (i + 0.5) / 9, R = 0.60 * Math.sin(0.5 + k * 2.1); strawB.add(put(new THREE.OctahedronGeometry(0.075), Math.cos(a) * R, -0.72 + k * 0.95, Math.sin(a) * R, 0, 0, 0, [0.8, 1.3, 0.8]).applyMatrix4(m), '#ffd46a'); } for (let i = 0; i < 5; i++) strawB.add(feather(0.6, 0.3, 0.4, 0.1, 1).applyMatrix4(new THREE.Matrix4().makeRotationY(i / 5 * TAU).multiply(new THREE.Matrix4().makeRotationX(1.9)).setPosition(0, 0.38, 0)).applyMatrix4(m), '#4f8a24'); strawB.add(taperTube([V(0, 0.9 - y * 0.3, 0).multiplyScalar(0.2), V(x * 0.6, y * 0.4, z), V(x, y + 0.4 * s, z)], () => 0.05, 3, 3), '#7c9a3a'); }
    petal5(strawB, frame(V(0.2, 0.2, 0.9), V(0, 0.2, 1), V(0, 1, 0)), 0.52);
    type Hang = { s: number; u: number; size: number; k: number; at?: THREE.Vector3; p: number };
    const onStrand = (n: number, lo: number, hi: number, size: number): Hang[] => Array.from({ length: n }, (_, i) => { const s = Math.floor((i + rnd() * 0.8) / n * NS) % NS, u = between(lo, hi); return { s, u, size: size * between(0.85, 1.15), k: 0.12 + u * 0.88, p: rnd() * 9 }; });
    const inWreath = (list: number[], up: number, out: number, size: number): Hang[] => list.map((deg) => { const a = deg * Math.PI / 180, p = ring(a); p.addScaledVector(V(Math.sin(a), 0, Math.cos(a)), out).y += up; return { s: -1, u: 0, size: size * between(0.9, 1.1), k: 0.05 + Math.abs(a) * 0.1, at: p, p: rnd() * 9 }; });
    const decos: { im: THREE.InstancedMesh; list: Hang[]; when: number[]; tilt: number }[] = [
      { im: deco(catkinG, 24, { roughness: 0.8 }), list: [...onStrand(17, 0.3, 0.9, 1), ...inWreath([-66, -31, 12, 38, 74, 96, -92], 0.2, 1.7, 0.95)], when: [1, 0, 0, 0], tilt: 0.1 },
      { im: deco(cherryB.geo(), 19, { roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.05 }, 0.35), list: [...onStrand(12, 0.28, 0.85, 1.12), ...inWreath([-52, -14, 26, 58, -78, 84, 5], 0.6, 1.9, 0.95)], when: [1, 0, 0, 0], tilt: 0.35 },
      { im: deco(berryB.geo(), 13, { roughness: 0.22, envMapIntensity: 1.3 }), list: [...onStrand(6, 0.3, 0.8, 1.05), ...inWreath([-60, -34, -9, 20, 47, 70, -88], 0.4, 1.9, 1)], when: [0, 0, 1, 0.8], tilt: 0.1 },
      { im: deco(strawB.geo(), 10, { roughness: 0.3, envMapIntensity: 1.2 }), list: [...onStrand(4, 0.3, 0.75, 1.1), ...inWreath([-44, -17, 14, 41, 68, -72], 0.4, 2.0, 1.05)], when: [0, 1, 0, 0], tilt: 0.1 },
    ];
    const DW = 28, dewL = Array.from({ length: DW }, () => { const s = Math.floor(rnd() * NS), u = between(0.25, 1); return { s, u, p: rnd() * 9, r: between(0.13, 0.27) }; });
    const dew = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), patch(new THREE.MeshStandardMaterial({ color: '#dff4ff', roughness: 0.02, envMapIntensity: 2.2, transparent: true, opacity: 0.55 }), 'mavkadew', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float hl=smoothstep(0.90,0.97,dot(normal,normalize(vec3(-0.4,0.55,0.75)))); outgoingLight+=vec3(1.2)*hl; diffuseColor.a=clamp(0.25+pow(1.0-abs(normal.z),2.0)*0.6+hl,0.0,1.0);\n#include <opaque_fragment>'); }), DW); dew.frustumCulled = false; head.add(dew);

    // --- the animals and mushrooms
    const names = ['hog', 'quills', 'hface', 'heyes', 'hmouth', 'pawL', 'pawR', 'blanket', 'owl', 'ohead', 'lidL', 'lidR', 'snail', 'stalks', 'm0', 'm1', 'm2', 'm3', 'm4', 'm5'] as const, J = Object.fromEntries(names.map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, id = (n: string) => names.indexOf(n as 'hog'), jr = new THREE.Group(), bag = new Bag();
    jr.add(J.hog, J.owl, J.snail, J.m0, J.m1, J.m2, J.m3, J.m4, J.m5); J.hog.add(J.quills, J.hface, J.pawL, J.pawR, J.blanket); J.hface.add(J.heyes, J.hmouth); J.owl.add(J.ohead); J.ohead.add(J.lidL, J.lidR); J.snail.add(J.stalks);
    const quill = grid(3, 2, (u, k, o) => { const a = u * TAU, r = k > 0.9 ? 0.005 : 0.125; o.set(Math.cos(a) * r, k * 1.5, Math.sin(a) * r); }, true), n = V();
    bag.add(put(ball(1, 3), 0, 0, 0, 0, 0, 0, [2.75, 2.65, 2.75]), '#4a2f1c', id('quills'), 0.95);
    for (let i = 0; i < 206; i++) { const y = 1 - (i + 0.5) / 206 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; n.set(Math.cos(a) * r, y, Math.sin(a) * r); if (n.z > 0.62 && n.y < 0.42 && n.y > -0.75) continue; const len = between(0.85, 1.12), dir = n.clone().add(V(between(-0.16, 0.16), 0.18 + between(-0.12, 0.12), -0.32 + between(-0.1, 0.1))); const tone = rnd(); bag.add(quill.clone().applyMatrix4(frame(n.clone().multiplyScalar(2.55), dir, V(0.1, 0.2, 1)).scale(V(1.15, len, 1.15))), (c, _u, k) => { if (k < 0.3) c.set('#2c190d'); else if (k < 0.8) mixTo(c, '#f3dfb0', '#c4935a', tone); else c.set('#3a2010'); }, id('quills'), 0.55); }
    const cream = '#f6dcb4', skin = '#e2b27e';
    bag.add(put(ball(1, 3), 0, 0, 0, 0, 0, 0, [2.0, 1.75, 1.15]), (c, _u, _v, p) => { mixTo(c, cream, '#b98650', clamp01(p.length() * 0.75 - 0.9) + clamp01(p.y * 0.4 - 0.2)); }, id('hface'), 0.9);
    bag.add(put(taperTube([V(0, -0.15, 0.6), V(0, -0.2, 1.5), V(0, 0.05, 2.25)], (k) => lerp(0.95, 0.3, Math.pow(k, 0.8)), 8, 12), 0, 0, 0), (c, _u, k) => { mixTo(c, cream, skin, k * k); }, id('hface'), 0.9); bag.add(put(ball(0.36, 2), 0, 0.1, 2.38, 0, 0, 0, [1.15, 0.95, 0.9]), '#1a0f10', id('hface'), 0.12);
    J.heyes.position.set(0, 0.5, 1.0); J.hmouth.position.set(0, -0.72, 1.42);
    for (const s of [-1, 1]) {
      bag.add(put(ball(0.33, 2), s * 0.78, 0, 0.06, 0, 0, 0, [0.95, 1.1, 0.7]), '#140c0a', id('heyes'), 0.06, 0, 0); bag.add(put(ball(0.11, 1), s * 0.78 + 0.1, 0.15, 0.28), '#ffffff', id('heyes'), 0.1, 0.8, 0); bag.add(put(ball(0.055, 1), s * 0.78 - 0.1, -0.12, 0.28), '#ffffff', id('heyes'), 0.1, 0.5, 0);
      bag.add(put(ball(0.55, 1), s * 1.65, 1.05, 0.15, 0, s * 0.3, 0, [1, 1, 0.4]), (c, _u, _v, p) => { mixTo(c, '#e9a58c', '#a8733f', Math.hypot(p.x - s * 1.65, p.y - 1.05) * 2.2 - 0.35); }, id('hface'), 0.85); bag.add(put(ball(0.36, 1), s * 1.12, -0.35, 0.82, 0, 0, 0, [1, 0.7, 0.4]), '#f29a80', id('hface'), 0.9);
      const paw = id(s > 0 ? 'pawL' : 'pawR'); bag.add(put(ball(0.5, 1), 0, 0, 0, 0, 0, 0, [0.9, 1.15, 0.9]), skin, paw, 0.85); for (let i = -1; i < 2; i++) bag.add(put(ball(0.17, 1), i * 0.24, -0.45, 0.2, 0, 0, 0, [0.9, 1.3, 1]), '#8a5a38', paw, 0.8); (s > 0 ? J.pawL : J.pawR).position.set(s * 1.25, -1.65, 1.75);
    }
    bag.add(put(ball(0.3, 1), 0, 0, 0, 0, 0, 0, [1, 0.9, 0.5]), '#6d1a1c', id('hmouth'), 0.7); bag.add(put(ball(0.2, 1), 0, -0.12, 0.08, 0, 0, 0, [0.9, 0.5, 0.5]), '#f07a78', id('hmouth'), 0.6);
    bag.add(grid(8, 12, (u, k, o) => { const x = u * 2 - 1, w = 3.6 * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.97 + 0.02, 1.15)), 0.55) * (0.64 + 0.36 * Math.pow(Math.abs(Math.sin(Math.PI * k * 4.4)), 0.8)), a = x * w * 0.36, r = 4.1 + 0.12 * Math.sin(k * 9); o.set(Math.sin(a) * r, 0.55 + Math.cos(a) * r * 0.92 - 1.3 * k * k - 1.5 * Math.pow(1 - k, 3), 3.7 - k * 6.5 + Math.abs(x) * 0.3); }), (c, u, k) => { mixTo(c, '#e08a2a', '#9a3d10', Math.abs(u * 2 - 1) * 0.6 + 0.3 * Math.sin(k * 25 + Math.abs(u - 0.5) * 12)); if (Math.abs(u - 0.5) < 0.07) c.set('#f7c878'); }, id('blanket'), 0.7);
    // the owl: barred feathers, a pale face, eyes under heavy lids
    const barred = (c: THREE.Color, k: number, tone: number) => { mixTo(c, tone > 0.5 ? '#7a4c24' : '#5a3518', '#dcb87c', 0.08 + 0.75 * (Math.sin(k * 11) > 0.35 ? 1 : 0)); };
    const coat = (joint: string, c0: THREE.Vector3, r: THREE.Vector3, rows: number, len: number, wid: number, keep: (a: number, e: number) => boolean, col?: (c: THREE.Color, a: number, e: number, k: number, tone: number) => void) => { for (let i = 0; i < rows; i++) { const e = lerp(1.2, -1.15, i / (rows - 1)), m = Math.max(4, Math.round(Math.cos(e) * TAU * r.x / (wid * 0.74))); for (let j = 0; j < m; j++) { const a = (j + i % 2 * 0.5) / m * TAU - Math.PI; if (!keep(a, e)) continue; n.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); const at = n.clone().multiply(r).add(c0), dn = V(Math.sin(e) * Math.sin(a) * r.x, -Math.cos(e) * r.y, Math.sin(e) * Math.cos(a) * r.z).normalize().addScaledVector(n, 0.28), tone = rnd(); bag.add(feather(len, wid, 0.12, 0.2, 3, 0.6).applyMatrix4(frame(at, dn, n)), (c, _u, k) => (col ? col(c, a, e, k, tone) : barred(c, k, tone)), id(joint), 0.85); } } };
    bag.add(put(ball(1, 2), 0, 1.7, 0, 0, 0, 0, [1.75, 2.0, 1.45]), '#6d4826', id('owl'), 0.9); coat('owl', V(0, 1.7, 0), V(1.8, 2.05, 1.5), 6, 1.25, 0.95, (a) => Math.abs(a) < 2.2, (c, a, _e, k, tone) => { if (Math.abs(a) < 0.8) mixTo(c, '#ecd3a0', '#6d3f1c', Math.sin(k * 12 + tone) > 0.5 ? 0.9 : 0.05); else barred(c, k, tone); });
    J.ohead.position.set(0, 3.45, 0.15); bag.add(put(ball(1, 2), 0, 0.55, 0, 0, 0, 0, [1.72, 1.35, 1.35]), '#7a5430', id('ohead'), 0.9); coat('ohead', V(0, 0.55, 0), V(1.75, 1.38, 1.38), 6, 0.85, 0.75, (a, e) => Math.abs(a) > 0.9 || e > 0.5);
    for (const s of [-1, 1]) {
      bag.add(put(grid(12, 3, (u, k, o) => { const a = u * TAU, r = 0.98 * k; o.set(Math.cos(a) * r, Math.sin(a) * r, 0.14 * Math.cos(k * 1.5) + 0.05 * Math.sin(a * 9) * k); }, true), s * 0.76, 0.48, 1.22, 0, s * 0.3, 0), (c, u, k) => { mixTo(c, '#f7dfb0', '#8a5426', k > 0.8 ? 0.9 : 0.12 + 0.2 * Math.sin(u * 60) * k); }, id('ohead'), 0.9);
      bag.add(put(ball(0.62, 2), s * 0.74, 0.48, 1.22, 0, 0, 0, [1, 1, 0.55]), '#ffab1c', id('ohead'), 0.08, 0.35, 0); bag.add(put(ball(0.36, 1), s * 0.72, 0.48, 1.45, 0, 0, 0, [1, 1, 0.45]), '#120a08', id('ohead'), 0.05, 0, 0); bag.add(put(ball(0.12, 1), s * 0.72 + 0.14, 0.66, 1.62), '#ffffff', id('ohead'), 0.1, 0.8, 0);
      const lid = id(s > 0 ? 'lidL' : 'lidR'); (s > 0 ? J.lidL : J.lidR).position.set(s * 0.74, 1.12, 1.25); bag.add(put(ball(0.70, 2), 0, -0.62, 0.02, 0, 0, 0, [1, 1, 0.62]), (c, _u, _v, p) => { mixTo(c, '#c99658', '#9c6430', 0.5 + 0.5 * Math.sin(p.y * 16)); }, lid, 0.9, 0, 0); bag.add(put(taperTube([V(-0.46, -0.72, 0.36), V(0, -0.98, 0.44), V(0.46, -0.72, 0.36)], (k) => 0.05 + 0.03 * Math.sin(k * 3.1), 7, 4), 0, 0, 0), '#2a160c', lid, 0.8, 0, 0);
      for (let i = 0; i < 4; i++) bag.add(put(feather(1.15 - i * 0.14, 0.42, 0.1, 0.2, 3), s * (0.95 + i * 0.13), 1.45 - i * 0.12, 0.3 - i * 0.1, 0.1, 0, -s * (0.25 + i * 0.16)), (c, _u, k) => barred(c, k * 0.7, 0.8), id('ohead'), 0.85);
      for (let i = -1; i < 2; i++) bag.add(put(taperTube([V(0, 0.2, 0), V(0, 0, 0.45), V(0, -0.35, 0.55)], (k) => 0.17 - 0.1 * k, 4, 5), s * 0.62 + i * 0.26, -0.1, 1.05), '#e8a83a', id('owl'), 0.5);
    }
    bag.add(put(taperTube([V(0, 0.2, 0), V(0, 0.02, 0.34), V(0, -0.42, 0.26)], (k) => 0.26 * (1 - k * 0.85), 6, 8), 0, 0.28, 1.4), '#f0a83a', id('ohead'), 0.35);
    // the snail
    { const spiral = Array.from({ length: 34 }, (_, i) => { const k = i / 33, a = k * TAU * 2.4, r = 0.12 + 0.82 * k; return V(0.28 * (1 - k), Math.sin(a) * r, Math.cos(a) * r); }); bag.add(put(taperTube(spiral, (k) => 0.10 + 0.40 * k, 38, 6), 0, 1.35, -0.1), (c, u, k) => { mixTo(c, '#f3cf8a', '#a3531c', 0.5 + 0.5 * Math.sin(k * 60)); c.multiplyScalar(0.75 + 0.35 * Math.sin(u * TAU)); }, id('snail'), 0.25); bag.add(taperTube([V(0, 0.15, -1.9), V(0, 0.2, -0.8), V(0, 0.3, 0.6), V(0, 0.6, 1.5), V(0, 1.0, 1.9)], (k) => 0.14 + 0.34 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.05)), 14, 7), (c, u) => { mixTo(c, '#e8c89a', '#b5905c', 0.5 + 0.5 * Math.cos(u * TAU * 3)); }, id('snail'), 0.35, 0, 0); J.stalks.position.set(0, 1.1, 1.9); for (const s of [-1, 1]) { bag.add(taperTube([V(s * 0.12, 0, 0), V(s * 0.3, 0.55, 0.15), V(s * 0.42, 1.0, 0.2)], (k) => 0.09 - 0.03 * k, 5, 5), '#d9b888', id('stalks'), 0.4, 0, 0); bag.add(put(ball(0.17, 1), s * 0.44, 1.08, 0.22), '#1a100c', id('stalks'), 0.1, 0, 0); } }
    // mushrooms: red with white spots, brown boletes, a honey-coloured pair
    const MUSH = [[-22, 1.6, 1.3, 1.25, 0], [-36, 1.2, 1.5, 0.85, 1], [31, 1.7, 1.2, 1.2, 1], [46, 1.2, 1.6, 0.9, 0], [9, 1.3, 2.1, 0.8, 2], [-7, 1.2, 2.0, 0.7, 2]] as const;
    MUSH.forEach(([deg, up, out, , kind], i) => {
      const j = id('m' + i), a = deg * Math.PI / 180, p = ring(a); p.addScaledVector(V(Math.sin(a), 0, Math.cos(a)), out).y += up; J['m' + i].position.copy(p); J['m' + i].rotation.set(0.12 + between(0, 0.15), 0, -a * 0.45 + between(-0.12, 0.12));
      bag.add(lathe([[kind === 1 ? 0.62 : 0.42, -0.6], [kind === 1 ? 0.6 : 0.34, 0.4], [kind === 1 ? 0.42 : 0.28, 1.5]], 8, 1), (c, u, k) => { mixTo(c, '#e9dcc0', '#fffaf0', k + 0.2 * Math.sin(u * 40)); if (k > 0.99) c.set('#cbb894'); }, j, 0.85); if (kind === 0) bag.add(put(lathe([[0.3, 0.1], [0.62, -0.12], [0.55, -0.16]], 10, 1), 0, 1.0, 0), '#fff3da', j, 0.9);
      const cap = lathe(kind === 1 ? [[0.4, 1.4], [1.3, 1.45], [1.42, 1.75], [1.0, 2.3], [0.02, 2.6]] : kind === 0 ? [[0.25, 1.5], [1.35, 1.32], [1.45, 1.55], [0.95, 2.25], [0.02, 2.55]] : [[0.2, 1.4], [0.95, 1.25], [1.0, 1.4], [0.6, 1.9], [0.02, 2.15]], 14, 2); bag.add(cap, (c, u, k, q) => { const under = k < 0.3; if (under) mixTo(c, '#fff0d2', '#c9a878', 0.5 + 0.5 * Math.sin(u * TAU * 22)); else if (kind === 0) mixTo(c, '#e02414', '#9c0c0a', 0.35 - q.y * 0.15 + 0.3 * k); else if (kind === 1) mixTo(c, '#7a3f16', '#b9702e', 0.4 + 0.5 * noise3(q.x * 2, q.y * 2, q.z * 2)); else mixTo(c, '#d98a2a', '#8a4a14', k * 0.9); }, j, kind === 1 ? 0.35 : 0.22);
      if (kind === 0) for (let w = 0; w < 13; w++) { const y = 0.3 + w / 13 * 0.68, b = w * 2.4, R = 1.42 * Math.sqrt(1 - y * y * 0.92), q = V(Math.cos(b) * R, 1.55 + y * 1.0, Math.sin(b) * R); bag.add(put(ball(0.17 + 0.07 * Math.sin(w * 3), 0), q.x, q.y, q.z, 0, 0, 0, [1.15, 0.65, 1.15]), '#fff8ea', j, 0.9, 0.05); }
    });
    const crew = bag.mesh([...names.map((k) => J[k])], U.uWin); head.add(crew);

    // --- a linen shirt collar with white openwork, leaves growing over it
    const linen = canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#f4f2ea'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const up = rnd() < 0.5; c.fillStyle = rnd() < 0.5 ? 'rgba(110,96,70,0.10)' : 'rgba(255,255,255,0.3)'; c.fillRect(rnd() * w, rnd() * h, up ? 1 : 50, up ? 36 : 1); }
      const hem = (y: number, H: number, n: number) => { c.fillStyle = '#b8ae98'; c.fillRect(0, y, w, H); c.strokeStyle = '#fffdf6'; c.lineWidth = 3.2; c.beginPath(); for (let i = 0; i <= n; i++) { const x = i / n * w; c.moveTo(x - 7, y); c.quadraticCurveTo(x, y + H * 0.5, x - 7, y + H); c.moveTo(x + 7, y); c.quadraticCurveTo(x, y + H * 0.5, x + 7, y + H); } c.stroke(); c.lineWidth = 4; for (const q of [y, y + H]) { c.beginPath(); c.moveTo(0, q); c.lineTo(w, q); c.stroke(); } };
      hem(178, 22, 60); hem(212, 10, 120); c.strokeStyle = '#ffffff'; c.lineWidth = 4; for (let i = 0; i < 36; i++) { const x = (i + 0.5) / 36 * w; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(x, 168); c.quadraticCurveTo(x + s * 10, 158, x + s * 11, 146); c.quadraticCurveTo(x + s * 2, 148, x, 158); } c.moveTo(x, 170); c.lineTo(x, 140); c.stroke(); }
      const g = c.createLinearGradient(0, 0, 0, h * 0.6); g.addColorStop(0, 'rgba(60,66,70,0.30)'); g.addColorStop(1, 'rgba(60,66,70,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    const yokeAt = (a: number, k: number, o: THREE.Vector3) => { const up = clamp01(k / 0.1), q = clamp01((k - 0.1) / 0.9), f = Math.sin(a * 20 + Math.sin(a * 5) * 1.4) * (0.16 + 0.42 * q), r = 7.6 - 0.3 * up + 9.6 * Math.pow(q, 0.82) + f, c = Math.max(0, Math.cos(a)); return o.set(Math.sin(a) * r * 1.14, -13.9 - 1.1 * up - 8.0 * Math.pow(q, 1.3) - 2.4 * c * (0.35 + 0.65 * q), -4.0 + Math.cos(a) * r * (0.84 - 0.1 * q) + 1.8 * (1 - q) * c + f * 0.5); };
    const yokeG = grid(120, 5, (u, k, o) => yokeAt(u * TAU - Math.PI, k, o)); { const uv = yokeG.attributes.uv, col = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) { const a = uv.getX(i) * TAU - Math.PI, k = uv.getY(i), l = (0.80 + 0.26 * Math.sin(a * 20 + Math.sin(a * 5) * 1.4) * clamp01(k * 6 - 0.4)) * lerp(0.72, 1, clamp01(k * 2.2)); col.set([l, l, l * 0.98], i * 3); uv.setY(i, 1 - k); } yokeG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const yoke = new THREE.Mesh(yokeG, mat.cloth('#d3d3cf', { map: linen, bumpScale: 0.35, vertexColors: true, envMapIntensity: 0.35 })), collar = new THREE.Group(); collar.add(yoke); torso.add(collar);
    const vine: Seat[] = [], w0 = V(), w1 = V();
    for (const s of [-1, 1]) for (let i = 0; i < 32; i++) { const k = (i + 0.5) / 32, a = s * (0.36 + k * 1.5) + between(-0.05, 0.05), b = 0.2 + 0.26 * Math.sin(k * 7 + (s > 0 ? 1 : 0)) * Math.sin(k * 3) + (i % 3) * 0.13; yokeAt(a, b, w0); yokeAt(a + s * 0.1, b + 0.05, w1).sub(w0); const out = V(Math.sin(a) * 0.6, 0.75, Math.cos(a) * 0.7); w0.addScaledVector(out, 0.45); w1.normalize().addScaledVector(V(0, i % 2 ? 0.8 : -0.5, 0.15), 0.9); vine.push({ m: frame(w0, w1, out.add(V(between(-0.3, 0.3), 0, 0.3))), cell: [CELL.linden, CELL.birch, CELL.oak, CELL.wild, CELL.birch][i % 5], size: between(2.6, 3.9), k: 0.5 + 0.4 * b + 0.1 * k }); }
    // the hem is all leaves, two rows deep
    for (let i = 0; i < 90; i++) { const row = i % 3, a = ((i + 0.5) / 90 * 2 - 1) * 1.95 + between(-0.03, 0.03); yokeAt(a, [0.80, 0.98, 0.9][row], w0); const out = V(Math.sin(a) * 0.5, 0.35, Math.cos(a)); w0.addScaledVector(out, [0.75, 0.1, 0.4][row]); vine.push({ m: frame(w0, V(Math.sin(a) * 0.55 + between(-0.8, 0.8), -1, 0.15 + 0.2 * Math.cos(a)), out.add(V(between(-0.35, 0.35), 0, 0))), cell: [CELL.oak, CELL.birch, CELL.linden, CELL.rowan, CELL.oak, CELL.fern, CELL.wild][(i * 5 + (i >> 2)) % 7], size: [5.0, 3.9, 4.0, 6.0, 4.6, 6.2, 3.9][(i * 5 + (i >> 2)) % 7] * between(0.85, 1.12), k: 0.86 + 0.05 * row }); }
    plantFixed(vine, collar);

    // --- in the air
    const bits = canvasTexture(512, 256, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.translate(i % 4 * 128 + 64, (i >> 2) * 128 + 64); f(); c.restore(); };
      const leaf = (a: string, b: string, vein: string, w: number, lobes = 0) => { const g = c.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(0.52, a); g.addColorStop(1, b); c.fillStyle = g; c.beginPath(); c.moveTo(0, 56); for (const s of [1, -1]) for (let i = 0; i <= 24; i++) { const k = s > 0 ? i / 24 : 1 - i / 24, W = w * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.98 + 0.01, 0.8)), 0.75) * (lobes ? 0.62 + 0.38 * Math.abs(Math.sin(k * Math.PI * lobes)) : 1 + 0.06 * Math.sin(k * 60)); c.lineTo(s * W, 44 - k * 100); } c.fill(); c.strokeStyle = vein; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 60); c.lineTo(0, -50); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { c.moveTo(0, 34 - i * 17); c.lineTo(s * w * 0.6, 18 - i * 17); } c.stroke(); };
      cell(0, () => { const g = c.createRadialGradient(0, 20, 4, 0, 0, 56); g.addColorStop(0, '#fbe3e6'); g.addColorStop(0.5, '#fffefa'); g.addColorStop(1, '#eef0dc'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 46); c.bezierCurveTo(-52, 20, -46, -44, -8, -44); c.quadraticCurveTo(0, -34, 8, -44); c.bezierCurveTo(46, -44, 52, 20, 0, 46); c.fill(); });
      cell(1, () => leaf('#e8a010', '#ffcf3a', '#a8620a', 38)); cell(2, () => leaf('#b81c0c', '#e8541a', '#6d0c08', 40, 4)); cell(3, () => leaf('#4f9a24', '#8fc83a', '#dcedaa', 36));
      for (const [i, r2] of [[4, 0.62], [5, 0.42]] as const) cell(i, () => { c.strokeStyle = '#ffffff'; c.lineWidth = 7; c.lineCap = 'round'; for (let q = 0; q < 6; q++) { c.save(); c.rotate(q / 6 * TAU); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -54); for (const b of i === 4 ? [0.45, 0.72] : [0.6]) for (const s of [-1, 1]) { c.moveTo(0, -54 * b); c.lineTo(s * 22 * r2 * 1.3, -54 * b - 17); } c.stroke(); c.restore(); } });
      cell(6, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, '#fff'); g.addColorStop(0.55, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); });
      cell(7, () => leaf('#c8560c', '#f08a1c', '#7a2c08', 30));
    });
    const fall = new Particles({ max: Math.round(120 * detail) + 10, map: bits, cols: 4, rows: 2, fadeIn: 0.08, fadeOut: 0.25, update: (p, dt) => { if (p.y < 11 && p.y > -11 && Math.abs(p.x) < 10 && p.z > -2) p.x += (p.x < 0 ? -1 : 1) * 30 * dt; } }), spark = new Particles({ max: Math.round(80 * detail) + 10, blending: 'add', fadeIn: 0.25, fadeOut: 0.5, update: (p, dt) => { if (p.y < 10 && p.y > -11 && Math.abs(p.x) < 10) p.x += (p.x < 0 ? -1 : 1) * 30 * dt; } }); air.add(fall.mesh, spark.mesh);

    // --- on the skin: moving leaf shade, pollen freckles, a green line at the eyes
    const shade = canvasTexture(160, 160, (c) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 160; const b = cv.getContext('2d')!; b.fillStyle = '#fff'; b.fillRect(0, 0, 160, 160);
      for (let i = 0; i < 21; i++) { const x = rnd() * 160, y = rnd() * 160, a = rnd() * TAU, l = 13 + rnd() * 13, g = Math.round(60 + rnd() * 90); for (const dx of [-160, 0, 160]) for (const dy of [-160, 0, 160]) { b.save(); b.translate(x + dx, y + dy); b.rotate(a); b.fillStyle = `rgb(${g},${g},${g})`; b.beginPath(); b.moveTo(0, -l); b.quadraticCurveTo(l * 0.75, 0, 0, l); b.quadraticCurveTo(-l * 0.75, 0, 0, -l); b.fill(); b.restore(); } }
      c.fillStyle = '#fff'; c.fillRect(0, 0, 160, 160); let n = 0; for (let i = 0; i < 3; i++) for (let q = 0; q < 8; q++) { const a = q / 8 * TAU + i, r = 2 + i * 2.6; c.globalAlpha = 1 / ++n; for (const dx of [-160, 0, 160]) for (const dy of [-160, 0, 160]) c.drawImage(cv, Math.cos(a) * r + dx, Math.sin(a) * r + dy); } // out of focus
    }, { linear: true, repeat: [1, 1] }); shade.generateMipmaps = false; shade.minFilter = THREE.LinearFilter;
    const rime = canvasTexture(256, 256, (c) => { // ferns of frost that grow from two edges into the corner
      c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.lineCap = 'round'; const grow = (x: number, y: number, a: number, l: number, w: number, d: number) => { const b = a + (rnd() - 0.5) * 0.5, X = x + Math.cos(b) * l, Y = y + Math.sin(b) * l; c.strokeStyle = `rgba(255,255,255,${[0.95, 0.75, 0.5][d]})`; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, X, Y); c.stroke(); if (d < 2) { const n = Math.round(l / (d ? 6 : 5)); for (let i = 1; i < n; i++) { const k = i / n; for (const s of [-1, 1]) grow(lerp(x, X, k), lerp(y, Y, k), a + s * 0.95, l * 0.34 * (1 - k * 0.8), w * 0.6, d + 1); } } };
      for (let i = 0; i < 15; i++) { const k = i / 14, l = lerp(150, 34, Math.pow(k, 0.6)) * (0.7 + rnd() * 0.5); grow(k * 250, 0, 1.2 + rnd() * 0.5, l, 3, 0); grow(0, k * 250, 0.1 + rnd() * 0.5, l, 3, 0); }
      const g = c.createRadialGradient(0, 0, 10, 0, 0, 120); g.addColorStop(0, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    }, { linear: true }); rime.generateMipmaps = false; rime.minFilter = THREE.LinearFilter;
    const skinU = { tShade: { value: shade }, uSun: U.uSun, uDap: { value: 0 }, uWin: U.uWin, uGlit: { value: new THREE.Color(1, 0.85, 0.3) } };
    const paint = new FacePaint(`uniform sampler2D tShade; uniform vec3 uSun,uGlit; uniform float uDap,uWin; float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 w=vec2(sin(uTime*0.8),cos(uTime*0.63))*0.014; float s=texture2D(tShade,uv*1.35+w).r*0.65+texture2D(tShade,uv*2.1-w*1.6+0.37).r*0.35; float low=smoothstep(0.15,0.75,uv.y);
        col*=1.0-(1.0-s)*uDap*amount*(0.2+0.6*low); col+=skin*uSun*smoothstep(0.72,1.0,s)*uDap*0.34*amount;
        float g=texture2D(tFx,uv).b; vec2 q=uv*150.0,i=floor(q),f=fract(q)-0.5; float h=gh(i), r=mix(0.14,0.34,gh(i+9.0)); float dot_=smoothstep(r,r*0.55,length(f-(vec2(gh(i+3.0),gh(i+5.0))-0.5)*0.35))*step(0.70,h)*g; float tw=0.35+0.65*smoothstep(0.75,0.98,fract(h*7.0+uTime*0.13+n.x*(h-0.5)*6.0));
        col=mix(col,uGlit*(0.45+0.75*luma(skin)+0.8*tw),dot_*0.62*amount);
        return col+vec3(0.05,0.10,0.20)*uWin*smoothstep(0.3,1.0,1.0-abs(n.z))*amount; }`, skinU);
    paint.shadeTop(0.12, 0.62); const mk = paint.make;
    for (const [ck, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(ck), e = new Path2D(); e.ellipse(x + s * 30, y - 66, 92, 52, -s * 0.35, 0, TAU); paint.soft(paint.fx, e, 'rgb(0,0,255)', 34); paint.soft(mk, e, 'rgba(236,112,92,0.20)', 34); } { const [x, y] = paint.at(6), e = new Path2D(); e.ellipse(x, y + 62, 60, 40, 0, 0, TAU); paint.soft(paint.fx, e, 'rgb(0,0,210)', 26); }
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      const lid = e.slice(0, 9).map((i) => paint.at(i)), [ox, oy] = lid[0]; paint.soft(mk, paint.path(e, { grow: 1.5, dy: -7 }), 'rgba(86,150,70,0.20)', 15);
      mk.save(); mk.lineCap = mk.lineJoin = 'round'; mk.strokeStyle = 'rgba(32,96,46,0.85)'; const line = [[ox + s * 34, oy - 26], [ox + s * 17, oy - 11], [ox, oy - 3], ...lid.slice(1, 7).map(([x, y]) => [x, y - 2])]; for (let i = 1; i < line.length; i++) { mk.lineWidth = lerp(4.2, 0.8, i / (line.length - 1)); mk.beginPath(); mk.moveTo(line[i - 1][0], line[i - 1][1]); mk.lineTo(line[i][0], line[i][1]); mk.stroke(); }
      for (const [dx, dy, a, l] of [[34, -26, 0.9, 27], [27, -21, 0.05, 21], [30, -20, 1.9, 21]] as const) { mk.save(); mk.translate(ox + s * dx, oy + dy); mk.rotate(s * a); const g = mk.createLinearGradient(0, 0, 0, -l); g.addColorStop(0, '#2c7a34'); g.addColorStop(1, '#8fce4c'); mk.fillStyle = g; mk.beginPath(); mk.moveTo(0, 0); mk.quadraticCurveTo(l * 0.42, -l * 0.5, 0, -l); mk.quadraticCurveTo(-l * 0.42, -l * 0.5, 0, 0); mk.fill(); mk.restore(); } mk.restore();
    }

    // --- the light of each season over the whole picture
    const oU = { tShade: { value: shade }, tRime: { value: rime }, uSun: U.uSun, uCan: { value: new THREE.Color() }, uRay: { value: 0 }, uWin: U.uWin, uWv: { value: -1 }, uGust: U.uGust, uDim: { value: 0.5 } };
    const light = new Overlay(`vec2 s=vec2((1.04-uv.x)*uAspect,1.08-uv.y); float r=length(s), an=atan(s.y,s.x); float keep=smoothstep(uFaceR*0.8,uFaceR*2.0,length(p));
      float ray=noise(vec2(an*9.0+uTime*0.11,3.0))*noise(vec2(an*22.0-uTime*0.16,9.0+r)); float sun=(exp(-r*r*7.0)*0.34+smoothstep(0.12,0.60,ray)*exp(-r*1.9)*0.55*(0.12+0.88*keep))*uRay*(1.0+uBeat*0.12);
      vec2 q=vec2(uv.x*uAspect,uv.y); vec2 sw=vec2(sin(uTime*0.6+uv.y*3.0)*0.012+uGust*0.03*sin(uTime*9.0),0.0); float can=texture2D(tShade,q*1.25+sw).r*texture2D(tShade,q*0.8-sw+0.4).r; float top=smoothstep(0.66,1.08,uv.y+abs(uv.x-0.5)*0.42);
      float dark=clamp((1.0-can)*1.25,0.0,1.0)*top*uDim;
      vec2 m=min(uv,1.0-uv)*vec2(uAspect,1.0)/vec2(0.30,0.34); if(uv.x>0.5) m=m.yx*vec2(0.92,1.1); if(uv.y<0.5) m*=1.12; float fr=0.0; if(uWin>0.01&&max(m.x,m.y)<1.0) fr=texture2D(tRime,vec2(m.x,1.0-m.y)).r*smoothstep(1.0,0.55,max(m.x,m.y)*(1.7-0.7*uWin))*uWin;
      float w=exp(-pow((uv.y-(1.15-uWv*1.5))*6.5,2.0))*step(0.0,uWv)*(0.35+0.65*keep)*0.42; sun=min(sun,0.62);
      float A=1.0-(1.0-dark*0.9)*(1.0-sun*0.8)*(1.0-w)*(1.0-fr*0.8); vec3 c=(uCan*dark*0.9*(1.0-sun*0.8)+uSun*sun+(uSun*0.6+0.4)*w+vec3(0.86,0.93,1.0)*fr*0.8); a=max(A,0.004)*uAmount; col=c/max(A,0.004);`, { uniforms: oU, head: 'uniform sampler2D tShade,tRime; uniform vec3 uSun,uCan; uniform float uRay,uWin,uWv,uGust,uDim;' });

    const LOOK = [
      { ex: 0.92, co: 1.08, sa: 1.08, sh: '#2f4f4a', hi: '#fff2d6', to: 0.18, vi: 0.3, vc: '#26463a', sun: '#ffe7a4', ray: 0.75, can: '#3f6a1c', dim: 0.6, dap: 0.17, gl: '#ffe07a' },
      { ex: 0.86, co: 1.12, sa: 1.12, sh: '#0f3a2a', hi: '#fff0ae', to: 0.26, vi: 0.5, vc: '#07251a', sun: '#ffe08a', ray: 0.95, can: '#0b2a12', dim: 0.9, dap: 0.23, gl: '#ffd23c' },
      { ex: 0.88, co: 1.12, sa: 1.08, sh: '#4c2436', hi: '#ffcf86', to: 0.32, vi: 0.5, vc: '#3a1408', sun: '#ffb04a', ray: 0.8, can: '#6a220a', dim: 0.8, dap: 0.2, gl: '#ff9a2c' },
      { ex: 0.92, co: 1.08, sa: 0.74, sh: '#1b3766', hi: '#eaf4ff', to: 0.32, vi: 0.5, vc: '#16305e', sun: '#cfe6ff', ray: 0.55, can: '#3a5c8c', dim: 0.4, dap: 0.12, gl: '#eef8ff' },
    ].map((l) => ({ ...l, sh: new THREE.Color(l.sh), hi: new THREE.Color(l.hi), vc: new THREE.Color(l.vc), sun: new THREE.Color(l.sun), can: new THREE.Color(l.can), gl: new THREE.Color(l.gl) }));
    const grade = { exposure: 1, contrast: 1, saturation: 1, shadows: new THREE.Color(), highlights: new THREE.Color(), toning: 0.2, vignette: 0.4, vignetteColor: new THREE.Color(), bloom: 0.25 };

    // --- life
    const wob = new Wobble(1.9, 0.3, 0.6), perk = new Spring(0, 3.2, 0.3), hop = new Spring(0, 3.6, 0.28), bristle = new Spring(0, 5, 0.35), mush = [0, 1, 2, 3, 4, 5].map((i) => new Spring(0, 2.6 + i * 0.25, 0.32)), lids = [new Spring(1, 4, 0.55), new Spring(1, 4, 0.55)], I = new THREE.Matrix4(), P = V(), D = V(), qd = new THREE.Quaternion(), qi = new THREE.Quaternion(), up = V(0, 1, 0), wind = { x: 0, y: 0, z: 0, out: 0, hx: 0, hy: 0, hz: 0, hr: 0, beat: 0 };
    let A = 0, B = 0, w = 9, last = 1e9, gust = 0, held = 0, idle = 0, roll = -1, rs = 1, rest = 3, blink = 0, snailU = 0.8, slide = 0, gone = true;
    const waveQ = (k: number) => clamp01((w * 1.4 - k) / 0.4), now = (when: number[], k: number) => { const q = waveQ(k); return when[A] * (1 - q) + when[B] * q; };
    /** The hedgehog's way: from the top down over the hair, off the last twig like off a springboard, back up in a big arc. */
    const TOP = V(1.6, 17.0, 1.2), WAY = [V(1.6, 17.0, 1.2), V(6.0, 15.2, 2.6), V(10.0, 11.0, 4.2), V(12.0, 5.0, 4.8), V(12.6, -2.0, 4.6), V(13.0, -8.5, 4.2)], way = (k: number, s: number, o: THREE.Vector3) => { const x = clamp(k, 0, 0.9999) * (WAY.length - 1), i = Math.floor(x), f = x - i, a = WAY[Math.max(0, i - 1)], b = WAY[i], c = WAY[i + 1], e = WAY[Math.min(WAY.length - 1, i + 2)], h = (p: number, q: number, r: number, y: number) => 0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - y) * f * f + (3 * q - p - 3 * r + y) * f * f * f); o.set(h(a.x, b.x, c.x, e.x), h(a.y, b.y, c.y, e.y), h(a.z, b.z, c.z, e.z)); if (s < 0) o.x = lerp(o.x, -o.x, clamp01((o.x - 1.4) / 3)); return o; };
    return {
      head, torso, air, paint, grade, overlays: [light],
      update(f, dt, t, reveal, beat) {
        if (t < last || gone) { A = B = 0; w = 9; gust = held = idle = slide = blink = 0; roll = -1; rest = 3; hair.fresh = true; snailU = 0.8; fall.list.length = spark.list.length = 0; for (const m of mush) m.x = m.v = 0; for (const l of lids) { l.x = 1; l.v = 0; } } last = t; gone = reveal <= 0.001;
        const e = f.expr; wob.step(f, dt); qi.copy(f.quat).invert(); U.uDown.value.set(0, -1, 0).applyQuaternion(qi);

        // the seasons: one breath, one step; holding the mouth open lets time race; left alone the year goes on by itself
        held = e.mouthOpen > 0.4 ? held + dt : 0; idle += dt; let next = f.on.mouthOpen && reveal > 0.5 && w > 0.55; if (held > 2.1 && w > 1.1) next = true; if (idle > 11 && w > 1.3) next = true;
        if (next) { A = B; B = (B + 1) % 4; w = 0; idle = 0; gust = f.on.mouthOpen || held > 0 ? 1 : 0.45; hop.kick(gust * 14); slide = 1; if (B === 0) hop.kick(8); }
        w += dt / 1.45; gust = damp(gust, e.mouthOpen > 0.4 ? 0.45 : 0, e.mouthOpen > 0.4 ? 1.2 : 2.2, dt); const win = now([0, 0, 0, 1], 0.1);
        U.uSA.value = A; U.uSB.value = B; U.uW.value = w; U.uT.value = t; U.uR.value = clamp01(reveal * 1.02); U.uGust.value = gust; U.uWin.value = win; U.uPerk.value = clamp(perk.step(e.browUp * 0.9 + beat.pulse * 0.12, dt), -0.3, 1.5);
        const q = waveQ(0.45), a = LOOK[A], b = LOOK[B]; grade.exposure = lerp(a.ex, b.ex, q); grade.contrast = lerp(a.co, b.co, q); grade.saturation = lerp(a.sa, b.sa, q); grade.toning = lerp(a.to, b.to, q); grade.vignette = lerp(a.vi, b.vi, q); grade.shadows.copy(a.sh).lerp(b.sh, q); grade.highlights.copy(a.hi).lerp(b.hi, q); grade.vignetteColor.copy(a.vc).lerp(b.vc, q);
        U.uSun.value.copy(a.sun).lerp(b.sun, q); oU.uCan.value.copy(a.can).lerp(b.can, q); oU.uRay.value = lerp(a.ray, b.ray, q); oU.uDim.value = lerp(a.dim, b.dim, q); oU.uWv.value = w < 1.4 ? w : -1; skinU.uDap.value = lerp(a.dap, b.dap, q); skinU.uGlit.value.copy(a.gl).lerp(b.gl, q);

        // branches
        const blow = gust * gust; wind.x = Math.sin(t * 0.7) * 26 + Math.sin(beat.pos * Math.PI) * 30 + blow * 200 * Math.sin(t * 5.5); wind.y = blow * 290; wind.z = Math.cos(t * 0.9) * 18 - blow * 60; wind.out = blow * 560 + e.smile * 40; wind.beat = beat.pulse;
        I.copy(f.matrix).invert(); hair.step(f.matrix, I, dt, t, wind); const on = reveal > 0.004; twigs.visible = leaves.visible = wreath.visible = crew.visible = on; shell.visible = reveal > 0.02; shell.scale.setScalar(lerp(0.72, 1, clamp01(pop(reveal, 0, 0.35, 0.6)))); shell.position.y = 3.2 * (1 - shell.scale.x);
        for (const { im, list, when, tilt } of decos) {
          let n = 0;
          for (let i = 0; i < list.length; i++) { const h = list[i], s = now(when, h.k) * h.size * pop(reveal, 0.35 + h.k * 0.35, 0.3); if (s < 0.01) continue; if (h.at) P.copy(h.at); else hair.at(h.s, h.u, P, D); D.copy(U.uDown.value).multiplyScalar(-1); D.x += Math.sin(t * 1.7 + h.p) * (tilt + 0.05) * 0.6 + wob.rz * 0.5 + gust * 0.8 * Math.sin(t * 9 + h.p); D.z += Math.cos(t * 1.4 + h.p) * 0.08; D.normalize(); qd.setFromUnitVectors(up, D); if (h.at && tilt > 0.3) { Q.setFromAxisAngle(v.set(1, 0, 0), -0.4); qd.multiply(Q); } im.setMatrixAt(n++, M.compose(P, qd, S.setScalar(s))); }
          im.count = n; im.visible = n > 0 && reveal > 0.3; im.instanceMatrix.needsUpdate = true;
        }
        for (let i = 0; i < DW; i++) { const h = dewL[i], c = (t * 0.10 + h.p) % 1, s = h.r * clamp01(c * 5) * now([1, 0.9, 0.35, 0], 0.1 + h.u * 0.9) * pop(reveal, 0.6, 0.3); hair.at(h.s, h.u, P, D); P.addScaledVector(U.uDown.value, 0.5 + c * c * 1.2); P.z += 0.5; dew.setMatrixAt(i, M.compose(P, qi, S.set(s, s * (1 + c * 0.4), s).addScalar(1e-4))); } dew.instanceMatrix.needsUpdate = true; dew.visible = reveal > 0.5 && win < 0.95;

        // the hedgehog: sits, blinks, copies the mouth; a tilt of the head (or boredom) and he rolls down as a comb
        const sleep = smooth01(win * 1.4 - 0.2), h = hop.step(0, dt), br = bristle.step(clamp01(Math.max(e.browUp, e.eyesWide * 0.7) * 1.3), dt), ph = pop(reveal, 0.45, 0.4, 2); rest -= dt * (sleep > 0.5 ? 0.35 : 1);
        if (roll < 0 && reveal > 0.95 && w > 1.2 && (Math.abs(f.roll) > 0.17 && rest < 1.6 || rest < 0)) { roll = 0; rs = Math.abs(f.roll) > 0.08 ? (f.roll > 0 ? -1 : 1) : -rs; }
        let curl = 0, spin = 0; wind.hr = 0; J.hog.position.copy(TOP); J.hog.position.y += Math.max(-0.5, h * 0.55) + beat.pulse * 0.18 * (1 - sleep);
        if (roll >= 0) { roll += dt / 1.9; const down = clamp01(roll / 0.62), back = clamp01((roll - 0.62) / 0.38); if (back <= 0) { way(Math.pow(down, 1.5), rs, J.hog.position); wind.hx = J.hog.position.x - rs * 2.5; wind.hy = J.hog.position.y; wind.hz = J.hog.position.z - 2.2; wind.hr = 4.4; } else { way(1, rs, P); J.hog.position.set(lerp(P.x, TOP.x, back) + rs * 5 * Math.sin(back * Math.PI) * (1 - back), lerp(P.y, TOP.y, back) + 34 * back * (1 - back) , lerp(P.z, TOP.z, back)); } curl = clamp01(Math.min(roll * 9, (1 - roll) * 12)); spin = -rs * (Math.pow(down, 1.5) * 9.5 + back * 5.5); if (roll >= 1) { roll = -1; rest = 5 + Math.random() * 3; hop.kick(-9); curl = 0; spin = 0; } }
        const face = 1 - curl; J.hog.rotation.set(-0.05 + wob.rx * 0.3, 0.05 + Math.sin(t * 0.6) * 0.16 * (1 - sleep) * face, spin * (roll >= 0 ? 1 : 0) + wob.rz * 0.35 + (roll < 0 ? Math.sin(beat.pos * Math.PI) * 0.07 * (1 - sleep) : 0)); J.hog.scale.setScalar(ph * 1.12);
        const breath = 1 + 0.03 * Math.sin(t * (sleep > 0.5 ? 1.5 : 3)); J.quills.scale.set((1.06 + br * 0.13) * lerp(1, 0.94, curl) * breath, (0.98 + br * 0.15 - Math.max(-0.2, Math.min(0.2, h * 0.1))) * breath, 1 + br * 0.13); J.hface.position.set(0, -0.35 - 0.55 * sleep * face, lerp(1.75, 1.95, curl)); J.hface.scale.setScalar(lerp(1, 0.95, curl)); J.hface.rotation.set(sleep * 0.22 - e.mouthOpen * 0.2 * face, 0, sleep * 0.12);
        blink = blink <= 0 ? (Math.random() < dt * 0.35 ? 0.14 : 0) : blink - dt; J.heyes.scale.set(1 + br * 0.2, Math.max(0.09, (blink > 0 ? 0.1 : 1) * (1 - sleep) * (1 - 0.8 * curl) * (1 - 0.45 * e.smile) * (1 + br * 0.25)), 1); J.hmouth.scale.set(0.6 + e.smile * 0.7 + 0.3 * e.mouthOpen, (0.18 + 1.35 * Math.max(e.mouthOpen, curl * (1 - sleep)) + 0.25 * e.smile) * (1 - 0.7 * sleep), 1);
        for (const [j, s] of [[J.pawL, 1], [J.pawR, -1]] as const) { const wave = Math.max(gust, 0.0) * (1 - sleep); j.position.set(s * lerp(1.25, 1.9, wave), lerp(-1.65, 0.9, wave) + 0.12 * Math.sin(beat.pos * Math.PI + s) * (1 - sleep), 1.75 - curl * 1.2); j.scale.setScalar(Math.max(0.01, 1 - curl * 1.1)); }
        J.blanket.scale.setScalar(Math.max(0.001, pop(clamp01(sleep), 0.15, 0.8))); J.blanket.rotation.x = 0.40 + 0.03 * Math.sin(t * 1.5);

        // the owl opens the eye that winks, and only that one
        const wk = [e.blinkL, e.blinkR], one = e.wink > 0.3; J.owl.position.set(-7.6, 10.7 + beat.pulse * 0.12 + h * 0.15, 3.0); J.owl.rotation.set(0.04, -0.22, 0.20 + wob.rz * 0.25); J.owl.scale.setScalar(1.2 * pop(reveal, 0.52, 0.4, 1.8));
        lids.forEach((l, i) => { const open = one && wk[i] > wk[1 - i] ? 1 : e.browUp > 0.65 ? 0.30 : 0, y = l.step(1 - open, dt); (i ? J.lidR : J.lidL).scale.set(1, clamp(y, 0.04, 1.08), clamp(0.4 + 0.6 * y, 0.4, 1.05)); });
        J.ohead.rotation.set(0.08 + 0.05 * Math.sin(t * 1.1) - 0.1 * (one ? 1 : 0), 0.22 + f.yaw * -0.5 + (e.browDown > 0.5 ? 0.35 * Math.sin(t * 6) : 0), 0.10 * Math.sin(beat.pos * Math.PI * 0.5) + (one ? 0.22 : 0)); J.owl.children[0].position.y = 3.45 + 0.08 * Math.sin(t * 1.1);

        // the snail takes the lift, one beat at a time, and slides down again when the wind comes
        { const s = 9; if (slide > 0) { slide -= dt * 0.7; snailU = damp(snailU, 0.92, 5, dt); } else { snailU -= dt * 0.075 * (0.2 + 2.2 * beat.pulse); if (snailU < 0.36) slide = 1; } hair.at(s, snailU, P, D); const st = 1 + 0.18 * Math.sin(beat.phase * TAU) * (slide > 0 ? 0 : 1); n.copy(P).setY(0).normalize(); n.z += 0.75; n.normalize(); const y = n.addScaledVector(D, -n.dot(D)).normalize(), z = D.multiplyScalar(-1), x = v.crossVectors(y, z); M.makeBasis(x, y, z); J.snail.quaternion.setFromRotationMatrix(M); J.snail.position.copy(P).addScaledVector(y, 0.25); J.snail.scale.set(1, 1, st).multiplyScalar(0.98 * pop(reveal, 0.7, 0.3) * (1 - 0.4 * sleep)); J.stalks.scale.setScalar(Math.max(0.05, (1 - sleep) * (slide > 0 ? 0.55 : 1))); J.stalks.rotation.set(0.1 * Math.sin(t * 2), 0.3 * Math.sin(t * 1.3), 0); }

        // mushrooms: a smile makes them pop
        const joy = clamp01(e.smile * 1.6 - 0.2), aut = now([0, 0.0, 1, 0.55], 0.1); mush.forEach((m, i) => { const base = i < 2 ? aut * 0.8 : aut * 0.45 * (i % 2), y = Math.max(0, m.step(Math.max(joy, base), dt)), k = MUSH[i][3] * pop(reveal, 0.55, 0.3); J['m' + i].scale.set(k * clamp(y * 1.3, 0.001, 1.1), k * Math.max(0.001, y * (1 + beat.pulse * 0.08)), k * clamp(y * 1.3, 0.001, 1.1)); });
        jr.updateMatrixWorld(true);

        // linen and its leaves
        const pt = pop(reveal, 0.12, 0.45, 0.8); collar.visible = reveal > 0.13; collar.scale.set(lerp(0.6, 1, pt), pt, lerp(0.6, 1, pt)); collar.position.y = -13.6 * (1 - pt);

        // the air: petals, leaves or snow; pollen, fireflies or frost glitter
        const g4 = [0, 1, 2, 3].map((s) => (A === s ? 1 - q : 0) + (B === s ? q : 0)), mix = (r: number) => { let i = 0; while (i < 3 && (r -= g4[i]) > 0) i++; return i; }, R = Math.random;
        const drop = (blown: boolean) => { const s = mix(R()), back = R() < 0.62, x = back ? (R() - 0.5) * 46 : (R() < 0.5 ? -1 : 1) * (11 + R() * 8), big = s === 2 ? 1.6 : s === 3 ? 0.75 : s === 0 ? 0.85 : 1.1; return { x, y: blown ? -4 + R() * 26 : 24 + R() * 6, z: back ? -9 - R() * 12 : R() * 9, vx: blown ? (x < 0 ? -1 : 1) * (14 + R() * 26) : R() * 3 - 1, vy: blown ? 6 + R() * 18 : s === 3 ? -5 - R() * 3 : -4 - R() * 3, gravity: s === 3 ? 0.5 : 2.5, drag: blown ? 1.1 : 0.2, life: blown ? 2.4 + R() : 5, s0: big * (0.7 + R() * 0.75), s1: big, rot: R() * TAU, vr: R() * 3 - 1.5, sway: s === 3 ? 4 : 8, tumble: s === 3 ? 0 : 0.75, frame: s === 0 ? 0 : s === 1 ? 3 : s === 2 ? [1, 2, 7][Math.floor(R() * 3)] : [4, 5, 6, 6][Math.floor(R() * 4)] }; };
        if (reveal > 0.3) { fall.stream((1.6 * g4[0] + 0.7 * g4[1] + 6.5 * g4[2] + 17 * g4[3]) * detail, dt, () => drop(false)); if (next || (gust > 0.3 && w < 1)) { let k = Math.ceil((next ? 400 : 46) * dt * detail); while (k-- > 0) fall.emit(drop(true)); } }
        fall.opacity = reveal; fall.update(dt);
        spark.stream((7 * g4[0] + 9 * g4[1] + 3 * g4[2] + 10 * g4[3]) * detail, dt, () => { const s = mix(R()), fly = s === 1, sd = R() < 0.5 ? -1 : 1; return { x: sd * (8 + R() * 14), y: -16 + R() * 36, z: -6 + R() * 14, vx: R() * 2 - 1, vy: fly ? R() * 2 - 0.5 : s === 3 ? -1.5 : 0.8, life: fly ? 2.6 + R() * 1.6 : 1.2 + R() * 1.6, s0: fly ? 1.5 + R() * 0.9 : 0.25 + R() * 0.5, s1: fly ? 1.4 : 0.2, sway: fly ? 7 : 2, r: s === 3 ? 0.85 : 1, g: fly ? 0.95 : s === 2 ? 0.72 : s === 3 ? 0.94 : 0.9, b: fly ? 0.35 : s === 3 ? 1 : 0.45, a: fly ? 0.95 : 0.8 }; });
        for (const p of spark.list) if (p.s0 > 1.3) p.a = 0.35 + 0.65 * Math.max(0, Math.sin(p.age * 3.4 + p.seed)); spark.opacity = reveal; spark.update(dt); 
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); for (const x of [sheet, moss, linen, bits, shade, rime, hair.tex]) x.dispose(); paint.dispose(); light.dispose(); },
    };
  },
};
export default def;
